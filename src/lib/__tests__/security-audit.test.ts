import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { NextRequest, NextResponse } from "next/server";
import {
  checkSessionRevocationStatus,
  clearSessionCookie,
  createSessionToken,
  flushPendingSessionRevocations,
  formatErrorForLog,
  getPendingRevocationCountForTests,
  getSessionCheckResult,
  getSessionUser,
  isDemoLoginEnabled,
  isDemoResetEnabled,
  isDemoUserId,
  isSessionRevoked,
  isSessionRevokedPersistent,
  profileRowToUser,
  requireVerifiedSession,
  resetMemorySessionRevocationsForTests,
  resolveCitizenRegistrationVillageId,
  resolveCookieSecure,
  revokeSessionToken,
  setSessionUser,
  verifySessionToken,
  verifyStaffAccessCode,
  type RevocationPersistenceAdapter,
  type SessionCookieStore,
} from "../auth";
import {
  attachDeviceCookie,
  consumeDeviceUploadQuota,
  DEVICE_COOKIE_NAME,
  resetMemoryDeviceRateLimitForTests,
} from "../rate-limit";
import { DEMO_USERS } from "../seed-data";
import { moderationPatchSchema } from "../schemas";

interface StoredCookie {
  readonly value: string;
  readonly options?: {
    readonly httpOnly: boolean;
    readonly sameSite: "lax";
    readonly path: string;
    readonly maxAge: number;
    readonly secure: boolean;
  };
}

function createMemoryCookieStore(): {
  readonly store: SessionCookieStore;
  readonly map: Map<string, StoredCookie>;
} {
  const map = new Map<string, StoredCookie>();
  const store: SessionCookieStore = {
    get(name) {
      const entry = map.get(name);
      return entry ? { value: entry.value } : undefined;
    },
    set(name, value, options) {
      map.set(name, { value, options });
    },
  };
  return { store, map };
}

const ENV_KEYS = [
  "ALLOW_DEMO_RESET",
  "VERCEL_ENV",
  "JEJAKDANA_OFFICIAL_CODE",
  "JEJAKDANA_ADMIN_CODE",
  "JEJAKDANA_ALLOW_DEMO_LOGIN",
  "JEJAKDANA_DEFAULT_VILLAGE_ID",
  "VERCEL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

type EnvOverrides = Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>;

// Jangan baca atau tulis sesi dan kuota ke Supabase dari mesin pengembang.
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
beforeEach(() => { delete process.env.SUPABASE_SERVICE_ROLE_KEY; });
afterEach(() => {
  if (serviceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
});

async function withEnv(
  overrides: EnvOverrides,
  fn: () => void | Promise<void>,
): Promise<void> {
  const saved: EnvOverrides = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    if (key in overrides) {
      const nextVal = overrides[key];
      if (nextVal === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = nextVal;
      }
    }
  }
  try {
    await fn();
  } finally {
    for (const key of ENV_KEYS) {
      const prevVal = saved[key];
      if (prevVal === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = prevVal;
      }
    }
  }
}

describe("isolasi kode akses per peran", () => {
  test("menolak jika env var belum diatur atau kode kosong", async () => {
    await withEnv(
      { JEJAKDANA_OFFICIAL_CODE: undefined, JEJAKDANA_ADMIN_CODE: undefined },
      () => {
        expect(verifyStaffAccessCode("rahasia", "perangkat_desa")).toBe(false);
        expect(verifyStaffAccessCode("rahasia", "admin")).toBe(false);
      },
    );

    await withEnv(
      { JEJAKDANA_OFFICIAL_CODE: "kode-desa-123", JEJAKDANA_ADMIN_CODE: "kode-admin-456" },
      () => {
        expect(verifyStaffAccessCode(undefined, "perangkat_desa")).toBe(false);
        expect(verifyStaffAccessCode("   ", "admin")).toBe(false);
      },
    );
  });

  test("memisahkan kode perangkat_desa dan admin secara ketat", async () => {
    await withEnv(
      { JEJAKDANA_OFFICIAL_CODE: "kode-desa-123", JEJAKDANA_ADMIN_CODE: "kode-admin-456" },
      () => {
        expect(verifyStaffAccessCode("kode-desa-123", "perangkat_desa")).toBe(true);
        expect(verifyStaffAccessCode("kode-desa-123", "admin")).toBe(false);
        expect(verifyStaffAccessCode("kode-admin-456", "admin")).toBe(true);
        expect(verifyStaffAccessCode("kode-admin-456", "perangkat_desa")).toBe(false);
        expect(verifyStaffAccessCode("kode-desa-123", "warga")).toBe(false);
        expect(verifyStaffAccessCode("kode-admin-456", "warga_baru")).toBe(false);
      },
    );
  });

  test("menolak kedua peran jika JEJAKDANA_OFFICIAL_CODE dan JEJAKDANA_ADMIN_CODE identik", async () => {
    await withEnv(
      {
        JEJAKDANA_OFFICIAL_CODE: "kode-sama-persis",
        JEJAKDANA_ADMIN_CODE: "  kode-sama-persis  ",
      },
      () => {
        expect(verifyStaffAccessCode("kode-sama-persis", "perangkat_desa")).toBe(false);
        expect(verifyStaffAccessCode("kode-sama-persis", "admin")).toBe(false);
      },
    );
  });
});

describe("format token, kedaluwarsa, dan pencabutan sesi", () => {
  test("membuat token 4 segmen dengan UUID dan masa berlaku 7 hari", () => {
    const nowMs = Date.parse("2026-12-11T10:00:00Z");
    const tokenA = createSessionToken("usr-warga-701", nowMs);
    const tokenB = createSessionToken("usr-warga-701", nowMs);
    const parts = tokenA.split(".");

    expect(parts.length).toBe(4);
    const [userId, sessionId, expStr, sig] = parts;
    expect(userId).toBe("usr-warga-701");
    expect(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        sessionId ?? "",
      ),
    ).toBe(true);
    expect(Number(expStr)).toBe(Math.floor(nowMs / 1000) + 60 * 60 * 24 * 7);
    expect((sig ?? "").length).toBeGreaterThanOrEqual(24);
    expect(tokenA === tokenB).toBe(false);

    const verified = verifySessionToken(tokenA, nowMs + 1000);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe("usr-warga-701");
    expect(verified?.sessionId).toBe(sessionId);
  });

  test("menolak token kedaluwarsa, termodifikasi, atau format lama 2 segmen", () => {
    const nowMs = Date.parse("2026-12-11T10:00:00Z");
    const token = createSessionToken("usr-warga-701", nowMs);
    const parts = token.split(".");
    const expMs = Number(parts[2]) * 1000;

    expect(verifySessionToken(token, expMs - 1)).not.toBeNull();
    expect(verifySessionToken(token, expMs)).toBeNull();
    expect(verifySessionToken(token, expMs + 60_000)).toBeNull();

    const tamperedExp = `${parts[0]}.${parts[1]}.${Number(parts[2]) + 3600}.${parts[3]}`;
    expect(verifySessionToken(tamperedExp, nowMs)).toBeNull();
    expect(verifySessionToken(`${parts[0]}.${parts[3]}`, nowMs)).toBeNull();
  });

  test("mencabut token saat logout dan memangkas entri kedaluwarsa otomatis", async () => {
    const nowMs = Date.now();
    const token = createSessionToken("usr-warga-701", nowMs);
    const verified = verifySessionToken(token, nowMs);
    expect(verified).not.toBeNull();
    const sessionId = verified?.sessionId ?? "";
    const expMs = (verified?.expUnixSec ?? 0) * 1000;

    expect(isSessionRevoked(sessionId, nowMs)).toBe(false);
    expect(revokeSessionToken(token, nowMs)).toBe(true);
    expect(isSessionRevoked(sessionId, nowMs)).toBe(true);
    expect(verifySessionToken(token, nowMs + 1000)).toBeNull();

    // Setelah melewati masa kedaluwarsa token, entri pencabutan dipangkas otomatis.
    expect(isSessionRevoked(sessionId, expMs + 1)).toBe(false);

    // Simulasi siklus cookie logout: salinan token pra-logout langsung ditolak.
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, async () => {
      const { store, map } = createMemoryCookieStore();
      const warga = DEMO_USERS[0];
      if (!warga) throw new Error("DEMO_USERS kosong");

      await setSessionUser(warga, { secure: true, store });
      const issued = map.get("jejakdana_session");
      expect(issued?.options?.secure).toBe(true);
      const copiedToken = issued?.value ?? "";
      expect(copiedToken.split(".").length).toBe(4);
      expect((await getSessionUser(store))?.id).toBe(warga.id);

      await clearSessionCookie({ secure: true, store });
      const cleared = map.get("jejakdana_session");
      expect(cleared?.value).toBe("");
      expect(cleared?.options?.maxAge).toBe(0);
      expect(cleared?.options?.secure).toBe(true);

      // Pasang ulang salinan token pra-logout ke cookie dan verifikasi ditolak.
      map.set("jejakdana_session", { value: copiedToken });
      expect(await getSessionUser(store)).toBeNull();
    });
  });
});

describe("profil staf non-demo dan fail-closed session revocation", () => {
  test("profileRowToUser mempertahankan role server dan villageId dengan kompatibilitas fixture lama", () => {
    const nowMs = Date.parse("2026-12-12T00:00:00Z");

    const official = profileRowToUser(
      {
        id: "staff-sekdes-1",
        village_id: "desa-sukamaju",
        role: "perangkat_desa",
        display_name: "Sekretaris Desa Sukamaju",
        role_label: "Perangkat desa",
        email: "sekdes@sukamaju.desa.id",
        created_at: "2026-10-01T00:00:00Z",
      },
      nowMs,
    );
    expect(official.role).toBe("perangkat_desa");
    expect(official.villageId).toBe("desa-sukamaju");

    const globalAdmin = profileRowToUser(
      {
        id: "staff-admin-1",
        village_id: null,
        role: "admin",
        display_name: "Moderator Provinsi",
        role_label: "Admin moderasi",
        email: "mod@jejakdana.id",
        created_at: "2026-09-01T00:00:00Z",
      },
      nowMs,
    );
    expect(globalAdmin.role).toBe("admin");
    expect(globalAdmin.villageId).toBeNull();

    const legacyFixture = profileRowToUser(
      {
        id: "warga-legacy-1",
        display_name: "Warga #LEGACY",
        role_label: "Warga",
        email: "warga@example.id",
        created_at: "2026-11-01T00:00:00Z",
      },
      nowMs,
    );
    expect(legacyFixture.role).toBe("warga");
    expect(legacyFixture.villageId).toBeNull();
  });

  test("checkSessionRevocationStatus, getSessionUser, dan requireVerifiedSession fail-closed saat adapter error", async () => {
    resetMemorySessionRevocationsForTests();
    const origWarn = console.warn;
    console.warn = () => {};

    try {
      const failingAdapter: RevocationPersistenceAdapter = {
        async persist() {
          throw new Error("DB penulisan padam");
        },
        async exists() {
          throw { code: "57P01", message: "terminating connection" };
        },
      };

      const revStatus = await checkSessionRevocationStatus(
        "sid-unavailable",
        Date.now(),
        failingAdapter,
      );
      expect(revStatus.status).toBe("unavailable");
      if (revStatus.status === "unavailable") {
        expect(revStatus.reason).toContain("[57P01]");
      }

      const { store } = createMemoryCookieStore();
      const warga = DEMO_USERS[0]!;
      await setSessionUser(warga, { secure: true, store });

      const checkResult = await getSessionCheckResult({
        store,
        revocationAdapter: failingAdapter,
      });
      expect(checkResult.status).toBe("unavailable");
      expect(await getSessionUser(store, { revocationAdapter: failingAdapter })).toBeNull();

      const verifiedFailClosed = await requireVerifiedSession({
        store,
        revocationAdapter: failingAdapter,
      });
      expect(verifiedFailClosed.ok).toBe(false);
      if (!verifiedFailClosed.ok) {
        expect(verifiedFailClosed.status).toBe(503);
        expect(verifiedFailClosed.code).toBe("SESSION_CHECK_UNAVAILABLE");
      }

      const emptyStore = createMemoryCookieStore().store;
      const unauth = await requireVerifiedSession({ store: emptyStore });
      expect(unauth.ok).toBe(false);
      if (!unauth.ok) {
        expect(unauth.status).toBe(401);
        expect(unauth.code).toBe("UNAUTHENTICATED");
      }

      const clearFailed = await clearSessionCookie({
        secure: true,
        store,
        revocationAdapter: failingAdapter,
      });
      expect(clearFailed.revokedPersisted).toBe(false);
      expect(clearFailed.error).toContain("DB penulisan padam");
    } finally {
      console.warn = origWarn;
    }
  });

  test("DELETE /api/auth/session mengembalikan 503 LOGOUT_PERSISTENCE_FAILED saat persist pencabutan gagal", async () => {
    resetMemorySessionRevocationsForTests();
    const { mock } = (await import("bun:test")) as unknown as {
      mock: { module: (specifier: string, factory: () => unknown) => void };
    };
    const origNextHeaders = { ...(await import("next/headers")) };
    const origSupabaseServer = { ...(await import("../supabase/server")) };
    const origSupabaseAdmin = { ...(await import("../supabase/admin")) };
    const origWarn = console.warn;
    console.warn = () => {};

    const token = createSessionToken("usr-warga-701");
    const clearedCookies: Array<{ name: string; value: string; maxAge?: unknown }> = [];

    try {
      mock.module("next/headers", () => ({
        ...origNextHeaders,
        async cookies() {
          return {
            get(name: string) {
              return name === "jejakdana_session" ? { value: token } : undefined;
            },
            getAll() {
              return [{ name: "jejakdana_session", value: token }];
            },
            set(name: string, value: string, options?: Record<string, unknown>) {
              clearedCookies.push({ name, value, maxAge: options?.maxAge });
            },
          };
        },
      }));

      mock.module("@/lib/supabase/server", () => ({
        async createSupabaseServerClient() {
          return {
            auth: {
              async signOut() {
                return { error: null };
              },
            },
          };
        },
      }));

      mock.module("@/lib/supabase/admin", () => ({
        getSupabaseAdmin() {
          return {
            from() {
              return {
                async upsert() {
                  return { error: { code: "57P01", message: "db down" } };
                },
              };
            },
          };
        },
      }));

      await withEnv(
        {
          NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "service-role-uji",
        },
        async () => {
          const { DELETE } = await import("../../app/api/auth/session/route");
          const res = await DELETE(new Request("https://jejakdana.id/api/auth/session", { method: "DELETE" }));
          expect(res.status).toBe(503);
          const body = (await res.json()) as { ok: boolean; code: string };
          expect(body.ok).toBe(false);
          expect(body.code).toBe("LOGOUT_PERSISTENCE_FAILED");
          const cleared = clearedCookies.find((c) => c.name === "jejakdana_session");
          expect(cleared?.value).toBe("");
          expect(cleared?.maxAge).toBe(0);
        },
      );
    } finally {
      console.warn = origWarn;
      mock.module("next/headers", () => origNextHeaders);
      mock.module("@/lib/supabase/server", () => origSupabaseServer);
      mock.module("@/lib/supabase/admin", () => origSupabaseAdmin);
    }
  });
});

describe("resolveCookieSecure", () => {
  test("mengembalikan true untuk HTTPS, x-forwarded-proto https, atau VERCEL=1", async () => {
    await withEnv({ VERCEL: undefined }, () => {
      expect(
        resolveCookieSecure(new Request("https://jejakdana.id/api/auth/session")),
      ).toBe(true);
      expect(
        resolveCookieSecure(
          new Request("http://internal.local/api/auth/session", {
            headers: { "x-forwarded-proto": "https, http" },
          }),
        ),
      ).toBe(true);
      expect(
        resolveCookieSecure(new Request("http://localhost:3000/api/auth/session")),
      ).toBe(false);
      expect(resolveCookieSecure()).toBe(false);
    });

    await withEnv({ VERCEL: "1" }, () => {
      expect(
        resolveCookieSecure(new Request("http://localhost:3000/api/auth/session")),
      ).toBe(true);
      expect(resolveCookieSecure()).toBe(true);
    });
  });
});

describe("kunci login demo dan rute POST /api/auth/session", () => {
  test("isDemoUserId mengenali akun demo dan mengabaikan ID warga email", () => {
    for (const user of DEMO_USERS) {
      expect(isDemoUserId(user.id)).toBe(true);
    }
    expect(isDemoUserId("3f9a2c10-0000-4000-8000-000000000000")).toBe(false);
    expect(isDemoUserId("")).toBe(false);
  });

  test("POST /api/auth/session menolak SEMUA login demo saat JEJAKDANA_ALLOW_DEMO_LOGIN=false termasuk perangkat_desa dan admin", async () => {
    const { POST } = await import("../../app/api/auth/session/route");

    await withEnv(
      {
        JEJAKDANA_ALLOW_DEMO_LOGIN: "false",
        JEJAKDANA_OFFICIAL_CODE: "desa-rahasia",
        JEJAKDANA_ADMIN_CODE: "admin-rahasia",
      },
      async () => {
        const blockedCitizen = await POST(
          new Request("https://jejakdana.id/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "warga" }),
          }),
        );
        expect(blockedCitizen.status).toBe(403);

        const blockedNewCitizen = await POST(
          new Request("https://jejakdana.id/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "warga_baru" }),
          }),
        );
        expect(blockedNewCitizen.status).toBe(403);

        const blockedOfficialEvenWithValidCode = await POST(
          new Request("https://jejakdana.id/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "perangkat_desa", accessCode: "desa-rahasia" }),
          }),
        );
        expect(blockedOfficialEvenWithValidCode.status).toBe(403);

        const blockedAdminEvenWithValidCode = await POST(
          new Request("https://jejakdana.id/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "admin", accessCode: "admin-rahasia" }),
          }),
        );
        expect(blockedAdminEvenWithValidCode.status).toBe(403);
      },
    );

    await withEnv(
      {
        JEJAKDANA_ALLOW_DEMO_LOGIN: "true",
        JEJAKDANA_OFFICIAL_CODE: "desa-rahasia",
        JEJAKDANA_ADMIN_CODE: "admin-rahasia",
      },
      async () => {
        const wrongAdminCode = await POST(
          new Request("https://jejakdana.id/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "admin", accessCode: "desa-rahasia" }),
          }),
        );
        expect(wrongAdminCode.status).toBe(403);
      },
    );
  });
});

describe("pencabutan sesi persisten lintas instans", () => {
  test("instans baru dengan memori kosong tetap menolak token yang dicabut melalui adapter DB", async () => {
    resetMemorySessionRevocationsForTests();
    const persisted = new Map<string, string>();
    const sharedAdapter: RevocationPersistenceAdapter = {
      async persist(sessionId, expiresAtIso) {
        persisted.set(sessionId, expiresAtIso);
      },
      async exists(sessionId) {
        const expIso = persisted.get(sessionId);
        return expIso !== undefined && Date.parse(expIso) > Date.now();
      },
    };

    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, async () => {
      const { store, map } = createMemoryCookieStore();
      const warga = DEMO_USERS[0];
      if (!warga) throw new Error("DEMO_USERS kosong");

      // Instans A membuat sesi dan melakukan logout.
      await setSessionUser(warga, { secure: true, store });
      const issued = map.get("jejakdana_session")?.value ?? "";
      const verified = verifySessionToken(issued);
      expect(verified).not.toBeNull();
      expect(
        (await getSessionUser(store, { revocationAdapter: sharedAdapter }))?.id,
      ).toBe(warga.id);

      await clearSessionCookie({
        secure: true,
        store,
        revocationAdapter: sharedAdapter,
      });
      expect(persisted.has(verified?.sessionId ?? "")).toBe(true);

      // Simulasikan Instans B: peta pencabutan in-memory kosong (proses baru / server lain).
      resetMemorySessionRevocationsForTests();
      expect(isSessionRevoked(verified?.sessionId ?? "")).toBe(false);

      // Pasang ulang token pra-logout ke cookie dan pastikan ditolak lewat adapter DB.
      map.set("jejakdana_session", { value: issued });
      expect(await getSessionUser(store, { revocationAdapter: sharedAdapter })).toBeNull();
      // Setelah terdeteksi dari DB, cache memori lokal juga langsung menandainya dicabut.
      expect(isSessionRevoked(verified?.sessionId ?? "")).toBe(true);
    });
  });
});

describe("/auth/callback menetapkan cookie secure pada HTTPS", () => {
  test("GET /auth/callback meneruskan resolveCookieSecure(request) ke cookie sesi", async () => {
    const { mock } = (await import("bun:test")) as unknown as {
      mock: { module: (specifier: string, factory: () => unknown) => void };
    };
    const origNextHeaders = { ...(await import("next/headers")) };
    const origSupabaseServer = { ...(await import("../supabase/server")) };
    const origSupabaseAdmin = { ...(await import("../supabase/admin")) };

    const capturedCookies: Array<{
      readonly name: string;
      readonly value: string;
      readonly options?: Record<string, unknown>;
    }> = [];

    try {
      mock.module("next/headers", () => ({
        ...origNextHeaders,
        async cookies() {
          return {
            get() {
              return undefined;
            },
            getAll() {
              return [];
            },
            set(name: string, value: string, options?: Record<string, unknown>) {
              capturedCookies.push({ name, value, options });
            },
          };
        },
      }));

      let activeProfileRow: Record<string, unknown> = {
        id: "3f9a2c10-0000-4000-8000-000000000001",
        village_id: "desa-contoh-makmur",
        role: "warga",
        display_name: "Warga #3F9A2",
        role_label: "Warga",
        email: "warga.uji@example.id",
        created_at: "2026-11-01T00:00:00Z",
      };

      mock.module("@/lib/supabase/server", () => ({
        async createSupabaseServerClient() {
          return {
            auth: {
              async exchangeCodeForSession() {
                return {
                  data: {
                    user: {
                      id: activeProfileRow.id,
                      email: activeProfileRow.email,
                    },
                  },
                  error: null,
                };
              },
            },
          };
        },
      }));

      mock.module("@/lib/supabase/admin", () => ({
        getSupabaseAdmin() {
          return {
            from() {
              return {
                select() {
                  return {
                    eq() {
                      return {
                        async maybeSingle() {
                          return { data: activeProfileRow, error: null };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      }));

      const { GET } = await import("../../app/auth/callback/route");

      await withEnv({ VERCEL: undefined }, async () => {
        capturedCookies.length = 0;
        const httpsReq = new NextRequest(
          "https://jejakdana.id/auth/callback?code=kode-valid&next=/proyek/CM-01/cek",
        );
        const httpsRes = await GET(httpsReq);
        expect(httpsRes.status).toBe(307);
        expect(httpsRes.headers.get("location")).toBe("https://jejakdana.id/proyek/CM-01/cek");
        const httpsCookie = capturedCookies.find((c) => c.name === "jejakdana_session");
        expect(httpsCookie?.options?.secure).toBe(true);
        expect(httpsCookie?.options?.httpOnly).toBe(true);

        capturedCookies.length = 0;
        const proxiedReq = new NextRequest(
          "http://internal.local/auth/callback?code=kode-valid&next=/",
          { headers: { "x-forwarded-proto": "https" } },
        );
        const proxiedRes = await GET(proxiedReq);
        expect(proxiedRes.status).toBe(307);
        const proxiedCookie = capturedCookies.find((c) => c.name === "jejakdana_session");
        expect(proxiedCookie?.options?.secure).toBe(true);

        capturedCookies.length = 0;
        const localHttpReq = new NextRequest(
          "http://localhost:3000/auth/callback?code=kode-valid&next=/",
        );
        const localHttpRes = await GET(localHttpReq);
        expect(localHttpRes.status).toBe(307);
        const localHttpCookie = capturedCookies.find((c) => c.name === "jejakdana_session");
        expect(localHttpCookie?.options?.secure).toBe(false);

        // Profil non-demo perangkat_desa diarahkan ke /kelola saat next=/
        activeProfileRow = {
          id: "4f9a2c10-0000-4000-8000-000000000002",
          village_id: "desa-sukamaju",
          role: "perangkat_desa",
          display_name: "Sekdes Sukamaju",
          role_label: "Perangkat desa",
          email: "sekdes@sukamaju.desa.id",
          created_at: "2026-10-01T00:00:00Z",
        };
        const officialRes = await GET(
          new NextRequest("https://jejakdana.id/auth/callback?code=kode-valid&next=/"),
        );
        expect(officialRes.status).toBe(307);
        expect(officialRes.headers.get("location")).toBe("https://jejakdana.id/kelola");

        // Profil non-demo admin diarahkan ke /admin/moderasi saat next=/
        activeProfileRow = {
          id: "5f9a2c10-0000-4000-8000-000000000003",
          village_id: null,
          role: "admin",
          display_name: "Admin Provinsi",
          role_label: "Admin moderasi",
          email: "admin@jejakdana.id",
          created_at: "2026-09-01T00:00:00Z",
        };
        const adminRes = await GET(
          new NextRequest("https://jejakdana.id/auth/callback?code=kode-valid&next=/"),
        );
        expect(adminRes.status).toBe(307);
        expect(adminRes.headers.get("location")).toBe("https://jejakdana.id/admin/moderasi");
      });
    } finally {
      mock.module("next/headers", () => origNextHeaders);
      mock.module("@/lib/supabase/server", () => origSupabaseServer);
      mock.module("@/lib/supabase/admin", () => origSupabaseAdmin);
    }
  });
});

describe("pembatasan kuota unggahan per perangkat", () => {
  test("menegakkan maxPerHour, mencegah bypass hapus cookie via fallback IP+UA, dan melampirkan cookie aman", async () => {
    resetMemoryDeviceRateLimitForTests();
    const baseNow = Date.parse("2026-12-11T12:00:00Z");
    const mkAnonReq = (ip = "203.0.113.10", ua = "Mozilla/5.0 Uji") =>
      new Request("https://jejakdana.id/api/projects/CM-01/verifications", {
        method: "POST",
        headers: {
          "x-forwarded-for": ip,
          "user-agent": ua,
        },
      });

    // Tanpa cookie: 3 unggahan pertama diizinkan, ke-4 ditolak meskipun cookie terus dihapus.
    const r1 = await consumeDeviceUploadQuota({
      request: mkAnonReq(),
      endpoint: "verifications",
      maxPerHour: 3,
      nowMs: baseNow,
    });
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r1.limit).toBe(3);
    expect(r1.newCookieId).not.toBeNull();

    const r2 = await consumeDeviceUploadQuota({
      request: mkAnonReq(),
      endpoint: "progress",
      maxPerHour: 3,
      nowMs: baseNow + 10_000,
    });
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);
    expect(r2.newCookieId).not.toBeNull();
    expect(r2.deviceKey === r1.deviceKey).toBe(false);

    const r3 = await consumeDeviceUploadQuota({
      request: mkAnonReq(),
      endpoint: "responses",
      maxPerHour: 3,
      nowMs: baseNow + 20_000,
    });
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    const r4Blocked = await consumeDeviceUploadQuota({
      request: mkAnonReq(),
      endpoint: "verifications",
      maxPerHour: 3,
      nowMs: baseNow + 30_000,
    });
    expect(r4Blocked.allowed).toBe(false);
    expect(r4Blocked.remaining).toBe(0);

    // Setelah melewati jendela 1 jam sejak r3 (baseNow + 20_000), seluruh entri lama kedaluwarsa.
    const r5AfterWindow = await consumeDeviceUploadQuota({
      request: mkAnonReq(),
      endpoint: "verifications",
      maxPerHour: 3,
      nowMs: baseNow + 60 * 60 * 1000 + 20_001,
    });
    expect(r5AfterWindow.allowed).toBe(true);
    expect(r5AfterWindow.remaining).toBe(2);

    // Cookie valid dipakai langsung tanpa menerbitkan newCookieId baru.
    const deviceId = crypto.randomUUID();
    const mkCookieReq = () =>
      new Request("https://jejakdana.id/api/projects/CM-01/verifications", {
        method: "POST",
        headers: {
          cookie: `${DEVICE_COOKIE_NAME}=${deviceId}`,
          "x-forwarded-for": "203.0.113.10",
          "user-agent": "Mozilla/5.0 Uji",
        },
      });
    const c1 = await consumeDeviceUploadQuota({
      request: mkCookieReq(),
      endpoint: "verifications",
      maxPerHour: 1,
      nowMs: baseNow,
    });
    expect(c1.allowed).toBe(true);
    expect(c1.newCookieId).toBeNull();
    expect(c1.deviceKey === r1.deviceKey).toBe(false);

    const c2Blocked = await consumeDeviceUploadQuota({
      request: mkCookieReq(),
      endpoint: "verifications",
      maxPerHour: 1,
      nowMs: baseNow + 1000,
    });
    expect(c2Blocked.allowed).toBe(false);

    // attachDeviceCookie memasang HttpOnly dan Secure pada HTTPS.
    await withEnv({ VERCEL: undefined }, () => {
      const httpsRes = attachDeviceCookie(
        NextResponse.json({ ok: true }),
        mkAnonReq(),
        r1.newCookieId,
      );
      const cookie = httpsRes.cookies.get(DEVICE_COOKIE_NAME);
      expect(cookie?.value).toBe(r1.newCookieId ?? "");
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.secure).toBe(true);
      expect(cookie?.sameSite).toBe("lax");
      expect(cookie?.path).toBe("/");

      const unchangedRes = attachDeviceCookie(
        NextResponse.json({ ok: true }),
        mkCookieReq(),
        null,
      );
      expect(unchangedRes.cookies.get(DEVICE_COOKIE_NAME)).toBe(undefined);
    });

    // Jalur dbConsume harus FAIL-CLOSED saat RPC melempar error atau mengembalikan null.
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      const failThrowRes = await consumeDeviceUploadQuota({
        request: new Request("https://jejakdana.id/api/projects/CM-01/progress", {
          headers: { "x-forwarded-for": "198.51.100.5", "user-agent": "BotUji/1.0" },
        }),
        endpoint: "progress",
        maxPerHour: 15,
        nowMs: baseNow,
        dbConsume: async () => {
          throw new Error("DB tidak tersedia");
        },
      });
      expect(failThrowRes.allowed).toBe(false);
      expect(failThrowRes.unavailable).toBe(true);
      expect(failThrowRes.remaining).toBe(0);

      const failNullRes = await consumeDeviceUploadQuota({
        request: new Request("https://jejakdana.id/api/projects/CM-01/progress", {
          headers: {
            cookie: `${DEVICE_COOKIE_NAME}=${crypto.randomUUID()}`,
            "x-forwarded-for": "198.51.100.6",
            "user-agent": "BotUji/1.0",
          },
        }),
        endpoint: "progress",
        maxPerHour: 15,
        nowMs: baseNow,
        dbConsume: async () => null,
      });
      expect(failNullRes.allowed).toBe(false);
      expect(failNullRes.unavailable).toBe(true);
      expect(failNullRes.remaining).toBe(0);
    } finally {
      console.warn = origWarn;
    }
  });

  test("kuota 15/jam bebas off-by-one untuk browser penyimpan cookie, klien tanpa cookie, dan RPC bersama", async () => {
    resetMemoryDeviceRateLimitForTests();
    const baseNow = Date.parse("2026-12-12T10:00:00Z");

    // 1. Browser normal: menerima cookie pada Request #1 lalu mengirimnya pada #2..#16 (memori).
    const firstBrowserReq = new Request("https://jejakdana.id/api/projects/CM-01/verifications", {
      method: "POST",
      headers: {
        "x-forwarded-for": "203.0.113.50",
        "user-agent": "Mozilla/5.0 BrowserNormal",
      },
    });
    const req1 = await consumeDeviceUploadQuota({
      request: firstBrowserReq,
      endpoint: "verifications",
      nowMs: baseNow,
    });
    expect(req1.allowed).toBe(true);
    expect(req1.remaining).toBe(14);
    expect(req1.limit).toBe(15);
    expect(req1.newCookieId).not.toBeNull();

    const browserCookie = req1.newCookieId!;
    for (let i = 2; i <= 15; i += 1) {
      const res = await consumeDeviceUploadQuota({
        request: new Request("https://jejakdana.id/api/projects/CM-01/verifications", {
          method: "POST",
          headers: {
            cookie: `${DEVICE_COOKIE_NAME}=${browserCookie}`,
            "x-forwarded-for": "203.0.113.50",
            "user-agent": "Mozilla/5.0 BrowserNormal",
          },
        }),
        endpoint: "verifications",
        nowMs: baseNow + i * 1000,
      });
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(15 - i);
      expect(res.newCookieId).toBeNull();
    }

    const req16BrowserBlocked = await consumeDeviceUploadQuota({
      request: new Request("https://jejakdana.id/api/projects/CM-01/verifications", {
        method: "POST",
        headers: {
          cookie: `${DEVICE_COOKIE_NAME}=${browserCookie}`,
          "x-forwarded-for": "203.0.113.50",
          "user-agent": "Mozilla/5.0 BrowserNormal",
        },
      }),
      endpoint: "verifications",
      nowMs: baseNow + 16_000,
    });
    expect(req16BrowserBlocked.allowed).toBe(false);
    expect(req16BrowserBlocked.remaining).toBe(0);

    // 2. Klien yang selalu menghapus cookie pada #1..#16 tetap diblokir tepat di #16.
    for (let i = 1; i <= 15; i += 1) {
      const res = await consumeDeviceUploadQuota({
        request: new Request("https://jejakdana.id/api/projects/CM-01/responses", {
          method: "POST",
          headers: {
            "x-forwarded-for": "203.0.113.51",
            "user-agent": "Mozilla/5.0 HapusCookie",
          },
        }),
        endpoint: "responses",
        nowMs: baseNow + i * 1000,
      });
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(15 - i);
    }
    const req16NoCookieBlocked = await consumeDeviceUploadQuota({
      request: new Request("https://jejakdana.id/api/projects/CM-01/responses", {
        method: "POST",
        headers: {
          "x-forwarded-for": "203.0.113.51",
          "user-agent": "Mozilla/5.0 HapusCookie",
        },
      }),
      endpoint: "responses",
      nowMs: baseNow + 16_000,
    });
    expect(req16NoCookieBlocked.allowed).toBe(false);
    expect(req16NoCookieBlocked.remaining).toBe(0);

    // 3. Simulasi RPC DB bersama: Request #1 mencatat baik fallbackKey maupun cookieKey.
    const rpcCounts = new Map<string, number>();
    const dbConsume = async (deviceKey: string, _endpoint: string, maxPerHour: number) => {
      const cnt = rpcCounts.get(deviceKey) ?? 0;
      if (cnt < maxPerHour) {
        rpcCounts.set(deviceKey, cnt + 1);
        return { allowed: true, currentCount: cnt + 1 };
      }
      return { allowed: false, currentCount: cnt };
    };

    const dbReq1 = await consumeDeviceUploadQuota({
      request: new Request("https://jejakdana.id/api/projects/CM-01/progress", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.52", "user-agent": "Mozilla/5.0 DbBrowser" },
      }),
      endpoint: "progress",
      dbConsume,
    });
    expect(dbReq1.allowed).toBe(true);
    expect(dbReq1.remaining).toBe(14);
    const dbCookie = dbReq1.newCookieId!;
    for (let i = 2; i <= 15; i += 1) {
      const res = await consumeDeviceUploadQuota({
        request: new Request("https://jejakdana.id/api/projects/CM-01/progress", {
          method: "POST",
          headers: {
            cookie: `${DEVICE_COOKIE_NAME}=${dbCookie}`,
            "x-forwarded-for": "203.0.113.52",
            "user-agent": "Mozilla/5.0 DbBrowser",
          },
        }),
        endpoint: "progress",
        dbConsume,
      });
      expect(res.allowed).toBe(true);
    }
    const dbReq16 = await consumeDeviceUploadQuota({
      request: new Request("https://jejakdana.id/api/projects/CM-01/progress", {
        method: "POST",
        headers: {
          cookie: `${DEVICE_COOKIE_NAME}=${dbCookie}`,
          "x-forwarded-for": "203.0.113.52",
          "user-agent": "Mozilla/5.0 DbBrowser",
        },
      }),
      endpoint: "progress",
      dbConsume,
    });
    expect(dbReq16.allowed).toBe(false);
    expect(dbReq16.remaining).toBe(0);
  });
});

describe("formatErrorForLog dan logging fallback bebas console.error", () => {
  test("formatErrorForLog selalu menghasilkan teks terbaca manusia dan tidak pernah {}", () => {
    expect(formatErrorForLog(new Error("koneksi putus"))).toBe("koneksi putus");
    expect(
      formatErrorForLog(Object.assign(new Error("permission denied"), { code: "42501" })),
    ).toBe("[42501] permission denied");
    expect(
      formatErrorForLog({ code: "42501", message: "permission denied for table revoked_sessions" }),
    ).toBe("[42501] permission denied for table revoked_sessions");
    expect(formatErrorForLog({})).toBe("Galat objek tanpa pesan");
    expect(formatErrorForLog("timeout")).toBe("timeout");
  });

  test("isSessionRevokedPersistent memakai console.warn (bukan console.error) saat adapter gagal", async () => {
    resetMemorySessionRevocationsForTests();
    const origError = console.error;
    const origWarn = console.warn;
    const errorCalls: unknown[][] = [];
    const warnCalls: unknown[][] = [];
    console.error = (...args: unknown[]) => {
      errorCalls.push(args);
    };
    console.warn = (...args: unknown[]) => {
      warnCalls.push(args);
    };

    try {
      const revoked = await isSessionRevokedPersistent("sid-uji-fallback", Date.now(), {
        async persist() {},
        async exists() {
          throw { code: "42501", message: "permission denied for table revoked_sessions" };
        },
      });
      expect(revoked).toBe(true);
      expect(errorCalls.length).toBe(0);
      expect(warnCalls.length).toBe(1);
      expect(String(warnCalls[0]?.[0] ?? "")).toContain("[JejakDana auth fallback]");
      expect(String(warnCalls[0]?.[1] ?? "")).toBe(
        "[42501] permission denied for table revoked_sessions",
      );
    } finally {
      console.error = origError;
      console.warn = origWarn;
    }
  });
});

describe("Temuan #1: resolusi desa pendaftaran warga tanpa seed", () => {
  test("resolveCitizenRegistrationVillageId menangani 1 desa nyata, demo+nyata, multi-desa, default env, dan 0 desa", () => {
    expect(
      resolveCitizenRegistrationVillageId({
        villages: [{ id: "desa-sukamaju", is_demo: false }],
      }),
    ).toBe("desa-sukamaju");

    expect(
      resolveCitizenRegistrationVillageId({
        villages: [
          { id: "desa-contoh-makmur", is_demo: true },
          { id: "desa-sukamaju", is_demo: false },
        ],
      }),
    ).toBe("desa-sukamaju");

    expect(
      resolveCitizenRegistrationVillageId({
        villages: [
          { id: "desa-sukamaju", is_demo: false },
          { id: "desa-harapan", is_demo: false },
        ],
      }),
    ).toBeNull();

    expect(
      resolveCitizenRegistrationVillageId({
        configuredDefaultVillageId: "desa-harapan",
        villages: [
          { id: "desa-sukamaju", is_demo: false },
          { id: "desa-harapan", is_demo: false },
        ],
      }),
    ).toBe("desa-harapan");

    expect(
      resolveCitizenRegistrationVillageId({
        configuredDefaultVillageId: "desa-tidak-ada",
        villages: [
          { id: "desa-sukamaju", is_demo: false },
          { id: "desa-harapan", is_demo: false },
        ],
      }),
    ).toBeNull();

    expect(
      resolveCitizenRegistrationVillageId({
        villages: [],
      }),
    ).toBeNull();

    expect(
      resolveCitizenRegistrationVillageId({
        villages: [{ id: "desa-contoh-makmur", is_demo: true }],
      }),
    ).toBe("desa-contoh-makmur");
  });
});

describe("Temuan #4: mode demo opt-in eksplisit dan transisi aktif ke nonaktif", () => {
  test("reset perlu izin eksplisit dan login demo, serta selalu mati di produksi", async () => {
    const demo = { ALLOW_DEMO_RESET: "true", JEJAKDANA_ALLOW_DEMO_LOGIN: "true", VERCEL_ENV: undefined };
    await withEnv(demo, () => { expect(isDemoResetEnabled()).toBe(true); });
    await withEnv({ ...demo, VERCEL_ENV: "production" }, () => { expect(isDemoResetEnabled()).toBe(false); });
    await withEnv({ ...demo, ALLOW_DEMO_RESET: undefined }, () => { expect(isDemoResetEnabled()).toBe(false); });
    await withEnv({ ...demo, JEJAKDANA_ALLOW_DEMO_LOGIN: undefined }, () => { expect(isDemoResetEnabled()).toBe(false); });
  });

  test("moderasi mewajibkan alasan saat menyembunyikan laporan", () => {
    const hide = { moderation: "disembunyikan" };
    expect(moderationPatchSchema.safeParse(hide).success).toBe(false);
    expect(moderationPatchSchema.safeParse({ ...hide, moderationReason: "   " }).success).toBe(false);
    expect(moderationPatchSchema.safeParse({ ...hide, moderationReason: "Nomor kendaraan terlihat" }).success).toBe(true);
    expect(moderationPatchSchema.safeParse({ moderation: "terbit" }).success).toBe(true);
  });

  test("isDemoLoginEnabled hanya aktif jika JEJAKDANA_ALLOW_DEMO_LOGIN === 'true'", async () => {
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: undefined }, () => {
      expect(isDemoLoginEnabled()).toBe(false);
    });
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "" }, () => {
      expect(isDemoLoginEnabled()).toBe(false);
    });
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "false" }, () => {
      expect(isDemoLoginEnabled()).toBe(false);
    });
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "1" }, () => {
      expect(isDemoLoginEnabled()).toBe(false);
    });
    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, () => {
      expect(isDemoLoginEnabled()).toBe(true);
    });
  });

  test("GET /api/auth/session menyembunyikan availableUsers saat non-true dan menampilkannya saat 'true'", async () => {
    const { mock } = (await import("bun:test")) as unknown as {
      mock: { module: (specifier: string, factory: () => unknown) => void };
    };
    const origNextHeaders = { ...(await import("next/headers")) };
    try {
      mock.module("next/headers", () => ({
        ...origNextHeaders,
        async cookies() {
          return {
            get() {
              return undefined;
            },
            getAll() {
              return [];
            },
            set() {},
          };
        },
      }));

      const { GET } = await import("../../app/api/auth/session/route");

      await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: undefined }, async () => {
        const res = await GET();
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          readonly demoLoginEnabled: boolean;
          readonly availableUsers: readonly unknown[];
        };
        expect(body.demoLoginEnabled).toBe(false);
        expect(body.availableUsers.length).toBe(0);
      });

      await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "1" }, async () => {
        const res = await GET();
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          readonly demoLoginEnabled: boolean;
          readonly availableUsers: readonly unknown[];
        };
        expect(body.demoLoginEnabled).toBe(false);
        expect(body.availableUsers.length).toBe(0);
      });

      await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, async () => {
        const res = await GET();
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          readonly demoLoginEnabled: boolean;
          readonly availableUsers: readonly unknown[];
        };
        expect(body.demoLoginEnabled).toBe(true);
        expect(body.availableUsers.length).toBe(DEMO_USERS.length);
      });
    } finally {
      mock.module("next/headers", () => origNextHeaders);
    }
  });

  test("transisi aktif ke nonaktif langsung menolak token sesi demo lama dan POST /api/auth/session", async () => {
    resetMemorySessionRevocationsForTests();
    const { POST } = await import("../../app/api/auth/session/route");
    const { store } = createMemoryCookieStore();
    const warga = DEMO_USERS[0]!;

    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, async () => {
      await setSessionUser(warga, { secure: true, store });
      expect((await getSessionUser(store))?.id).toBe(warga.id);
      const verified = await requireVerifiedSession({ store });
      expect(verified.ok).toBe(true);
    });

    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "false" }, async () => {
      expect(await getSessionUser(store)).toBeNull();
      const verified = await requireVerifiedSession({ store });
      expect(verified.ok).toBe(false);
      if (!verified.ok) {
        expect(verified.status).toBe(401);
      }

      const postRes = await POST(
        new Request("https://jejakdana.id/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "warga" }),
        }),
      );
      expect(postRes.status).toBe(403);
    });

    await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: undefined }, async () => {
      expect(await getSessionUser(store)).toBeNull();
      const verified = await requireVerifiedSession({ store });
      expect(verified.ok).toBe(false);
      if (!verified.ok) {
        expect(verified.status).toBe(401);
      }

      const postRes = await POST(
        new Request("https://jejakdana.id/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "warga" }),
        }),
      );
      expect(postRes.status).toBe(403);
    });
  });
});

describe("Temuan #5: antrean pemulihan pencabutan sesi dan sinkronisasi logout", () => {
  test("pemulihan logout 2 instans saat DB gagal sementara lalu pulih", async () => {
    resetMemorySessionRevocationsForTests();
    const origWarn = console.warn;
    console.warn = () => {};

    let dbDown = true;
    const persisted = new Map<string, string>();
    const sharedAdapter: RevocationPersistenceAdapter = {
      async persist(sessionId, expiresAtIso) {
        if (dbDown) {
          throw new Error("DB sementara padam");
        }
        persisted.set(sessionId, expiresAtIso);
      },
      async exists(sessionId) {
        const expIso = persisted.get(sessionId);
        return expIso !== undefined && Date.parse(expIso) > Date.now();
      },
    };

    try {
      await withEnv({ JEJAKDANA_ALLOW_DEMO_LOGIN: "true" }, async () => {
        const { store, map } = createMemoryCookieStore();
        const warga = DEMO_USERS[0]!;

        // Instans A login dan menerima token.
        await setSessionUser(warga, { secure: true, store });
        const copiedToken = map.get("jejakdana_session")?.value ?? "";
        const verified = verifySessionToken(copiedToken);
        expect(verified).not.toBeNull();
        const sessionId = verified!.sessionId;

        // Instans A logout saat DB padam -> cookie terhapus, revokedPersisted false, antrean = 1.
        const clearRes = await clearSessionCookie({
          secure: true,
          store,
          revocationAdapter: sharedAdapter,
        });
        expect(clearRes.revokedPersisted).toBe(false);
        expect(map.get("jejakdana_session")?.value).toBe("");
        expect(map.get("jejakdana_session")?.options?.maxAge).toBe(0);
        expect(getPendingRevocationCountForTests()).toBe(1);

        // Sebelum DB pulih, DB bersama (yang dibaca Instans B) belum mencatat pencabutan.
        expect(await sharedAdapter.exists(sessionId)).toBe(false);

        // DB pulih -> Instans A memanggil flushPendingSessionRevocations tanpa cookie!
        dbDown = false;
        const flushRes = await flushPendingSessionRevocations({
          revocationAdapter: sharedAdapter,
        });
        expect(flushRes.flushed).toBe(1);
        expect(flushRes.remaining).toBe(0);
        expect(getPendingRevocationCountForTests()).toBe(0);
        expect(await sharedAdapter.exists(sessionId)).toBe(true);

        // Simulasikan Instans B dengan map memori kosong menolak token pra-logout.
        resetMemorySessionRevocationsForTests();
        map.set("jejakdana_session", { value: copiedToken });
        expect(
          await getSessionUser(store, { revocationAdapter: sharedAdapter }),
        ).toBeNull();
      });
    } finally {
      console.warn = origWarn;
    }
  });

  test("DELETE /api/auth/session memulihkan pencabutan tertunda meski request pemulihan tidak membawa cookie", async () => {
    resetMemorySessionRevocationsForTests();
    const { mock } = (await import("bun:test")) as unknown as {
      mock: { module: (specifier: string, factory: () => unknown) => void };
    };
    const origNextHeaders = { ...(await import("next/headers")) };
    const origSupabaseServer = { ...(await import("../supabase/server")) };
    const origSupabaseAdmin = { ...(await import("../supabase/admin")) };
    const origWarn = console.warn;
    console.warn = () => {};

    let cookieToken: string | undefined = createSessionToken("usr-warga-701");
    let dbDown = true;
    const persisted = new Map<string, string>();

    try {
      mock.module("next/headers", () => ({
        ...origNextHeaders,
        async cookies() {
          return {
            get(name: string) {
              return name === "jejakdana_session" && cookieToken
                ? { value: cookieToken }
                : undefined;
            },
            getAll() {
              return cookieToken
                ? [{ name: "jejakdana_session", value: cookieToken }]
                : [];
            },
            set(name: string, value: string, options?: Record<string, unknown>) {
              if (name === "jejakdana_session" && options?.maxAge === 0) {
                cookieToken = undefined;
              } else if (name === "jejakdana_session") {
                cookieToken = value;
              }
            },
          };
        },
      }));

      mock.module("@/lib/supabase/server", () => ({
        async createSupabaseServerClient() {
          return {
            auth: {
              async signOut() {
                return { error: null };
              },
            },
          };
        },
      }));

      mock.module("@/lib/supabase/admin", () => ({
        getSupabaseAdmin() {
          return {
            from() {
              return {
                async upsert(row: { readonly session_id: string; readonly expires_at: string }) {
                  if (dbDown) {
                    return { error: { code: "57P01", message: "db down" } };
                  }
                  persisted.set(row.session_id, row.expires_at);
                  return { error: null };
                },
                delete() {
                  return {
                    async lt() {
                      return { error: null };
                    },
                  };
                },
              };
            },
          };
        },
      }));

      await withEnv(
        {
          NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "service-role-uji",
        },
        async () => {
          const { DELETE } = await import("../../app/api/auth/session/route");

          // Percobaan pertama gagal persist -> 503, cookie dihapus, antrean = 1.
          const firstRes = await DELETE(
            new Request("https://jejakdana.id/api/auth/session", { method: "DELETE" }),
          );
          expect(firstRes.status).toBe(503);
          const firstBody = (await firstRes.json()) as {
            ok: boolean;
            cookieCleared: boolean;
            revokedPersisted: boolean;
            code: string;
          };
          expect(firstBody.ok).toBe(false);
          expect(firstBody.cookieCleared).toBe(true);
          expect(firstBody.revokedPersisted).toBe(false);
          expect(firstBody.code).toBe("LOGOUT_PERSISTENCE_FAILED");
          expect(cookieToken).toBe(undefined);
          expect(getPendingRevocationCountForTests()).toBe(1);

          // DB pulih; klien klik Sinkronkan pencabutan tanpa cookie -> 200 recovered: 1.
          dbDown = false;
          const retryRes = await DELETE(
            new Request("https://jejakdana.id/api/auth/session", { method: "DELETE" }),
          );
          expect(retryRes.status).toBe(200);
          const retryBody = (await retryRes.json()) as {
            ok: boolean;
            cookieCleared: boolean;
            revokedPersisted: boolean;
            recovered: number;
          };
          expect(retryBody.ok).toBe(true);
          expect(retryBody.cookieCleared).toBe(true);
          expect(retryBody.revokedPersisted).toBe(true);
          expect(retryBody.recovered).toBe(1);
          expect(getPendingRevocationCountForTests()).toBe(0);
          expect(persisted.size).toBe(1);
        },
      );
    } finally {
      console.warn = origWarn;
      mock.module("next/headers", () => origNextHeaders);
      mock.module("@/lib/supabase/server", () => origSupabaseServer);
      mock.module("@/lib/supabase/admin", () => origSupabaseAdmin);
    }
  });
});
