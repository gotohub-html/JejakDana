import crypto from "node:crypto";
import { cookies } from "next/headers";
import { DEMO_USERS } from "./seed-data";
import { getSupabaseAdmin } from "./supabase/admin";
import type { DemoUser, UserRole } from "./types";

const SESSION_COOKIE = "jejakdana_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const DEV_ONLY_SECRET = crypto.randomBytes(32).toString("hex");

export interface VerifiedSessionToken {
  readonly userId: string;
  readonly sessionId: string;
  readonly expUnixSec: number;
}

export interface SessionCookieStore {
  get(name: string): { readonly value: string } | undefined;
  set(
    name: string,
    value: string,
    options: {
      readonly httpOnly: boolean;
      readonly sameSite: "lax";
      readonly path: string;
      readonly maxAge: number;
      readonly secure: boolean;
    },
  ): void;
}

export interface RevocationPersistenceAdapter {
  persist(sessionId: string, expiresAtIso: string): Promise<void>;
  exists(sessionId: string): Promise<boolean>;
}

export interface SessionCookieOptions {
  readonly secure?: boolean;
  readonly store?: SessionCookieStore;
  readonly revocationAdapter?: RevocationPersistenceAdapter;
}

export interface GetSessionUserOptions {
  readonly store?: Pick<SessionCookieStore, "get">;
  readonly revocationAdapter?: RevocationPersistenceAdapter;
  readonly nowMs?: number;
}

export type SessionRevocationCheckResult =
  | { readonly status: "active" }
  | { readonly status: "revoked" }
  | { readonly status: "unavailable"; readonly reason: string };

export type SessionCheckResult =
  | { readonly status: "authenticated"; readonly user: DemoUser; readonly sessionId: string }
  | { readonly status: "unauthenticated" }
  | { readonly status: "unavailable"; readonly error: string };

export type VerifiedSessionResult =
  | { readonly ok: true; readonly user: DemoUser; readonly sessionId: string }
  | {
      readonly ok: false;
      readonly status: 401 | 503;
      readonly code: "UNAUTHENTICATED" | "SESSION_CHECK_UNAVAILABLE";
      readonly error: string;
    };

export interface ClearSessionResult {
  readonly revokedPersisted: boolean;
  readonly error?: string;
}

export interface PendingRevocationFlushResult {
  readonly flushed: number;
  readonly remaining: number;
}

const globalRevocationStore = globalThis as typeof globalThis & {
  __jejakdanaRevokedSessions?: Map<string, number>;
  __jejakdanaPendingRevocations?: Map<string, number>;
};

function getRevokedSessionMap(): Map<string, number> {
  if (!globalRevocationStore.__jejakdanaRevokedSessions) {
    globalRevocationStore.__jejakdanaRevokedSessions = new Map<string, number>();
  }
  return globalRevocationStore.__jejakdanaRevokedSessions;
}

function getPendingRevocationMap(): Map<string, number> {
  if (!globalRevocationStore.__jejakdanaPendingRevocations) {
    globalRevocationStore.__jejakdanaPendingRevocations = new Map<string, number>();
  }
  return globalRevocationStore.__jejakdanaPendingRevocations;
}

function pruneRevokedSessions(nowMs = Date.now()): void {
  const map = getRevokedSessionMap();
  for (const [sessionId, expiresAtMs] of map.entries()) {
    if (expiresAtMs <= nowMs) {
      map.delete(sessionId);
    }
  }
}

function prunePendingRevocations(nowMs = Date.now()): void {
  const map = getPendingRevocationMap();
  for (const [sessionId, expiresAtMs] of map.entries()) {
    if (expiresAtMs <= nowMs) {
      map.delete(sessionId);
    }
  }
}

export function isSessionRevoked(sessionId: string, nowMs = Date.now()): boolean {
  pruneRevokedSessions(nowMs);
  const expiresAtMs = getRevokedSessionMap().get(sessionId);
  return expiresAtMs !== undefined && expiresAtMs > nowMs;
}

export function getPendingRevocationCountForTests(): number {
  prunePendingRevocations();
  return getPendingRevocationMap().size;
}

export function resetMemorySessionRevocationsForTests(): void {
  getRevokedSessionMap().clear();
  getPendingRevocationMap().clear();
}

export async function flushPendingSessionRevocations(options?: {
  readonly nowMs?: number;
  readonly revocationAdapter?: RevocationPersistenceAdapter;
}): Promise<PendingRevocationFlushResult> {
  const nowMs = options?.nowMs ?? Date.now();
  prunePendingRevocations(nowMs);
  const pendingMap = getPendingRevocationMap();
  if (pendingMap.size === 0) {
    return { flushed: 0, remaining: 0 };
  }
  const adapter = options?.revocationAdapter ?? defaultRevocationAdapter;
  let flushed = 0;
  for (const [sessionId, expiresAtMs] of Array.from(pendingMap.entries())) {
    try {
      await adapter.persist(sessionId, new Date(expiresAtMs).toISOString());
      pendingMap.delete(sessionId);
      flushed += 1;
    } catch (err) {
      console.warn(
        "[JejakDana auth fallback] Gagal menyinkronkan pencabutan sesi tertunda:",
        formatErrorForLog(err),
      );
    }
  }
  return { flushed, remaining: pendingMap.size };
}

function hasSupabaseAdminEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

/** Memformat galat (Error, objek PostgREST, atau nilai lain) agar tidak pernah mencetak `{}`. */
export function formatErrorForLog(err: unknown): string {
  if (err instanceof Error) {
    const code =
      "code" in err && (err as { code?: unknown }).code != null
        ? String((err as { code?: unknown }).code).trim()
        : "";
    const msg = err.message.trim() || err.name || "Error";
    return code ? `[${code}] ${msg}` : msg;
  }
  if (typeof err === "object" && err !== null) {
    const record = err as {
      message?: unknown;
      code?: unknown;
      details?: unknown;
    };
    const code = record.code != null ? String(record.code).trim() : "";
    const msg = record.message != null ? String(record.message).trim() : "";
    const details = record.details != null ? String(record.details).trim() : "";
    const parts: string[] = [];
    if (code) {
      parts.push(`[${code}]`);
    }
    if (msg) {
      parts.push(msg);
    } else if (details) {
      parts.push(details);
    }
    if (parts.length > 0) {
      return parts.join(" ");
    }
    try {
      const serialized = JSON.stringify(err);
      if (serialized && serialized !== "{}") {
        return serialized;
      }
    } catch {
      // Abaikan galat serialisasi objek sirkular.
    }
    return "Galat objek tanpa pesan";
  }
  const str = String(err).trim();
  return str || "Galat tidak diketahui";
}

const defaultRevocationAdapter: RevocationPersistenceAdapter = {
  async persist(sessionId: string, expiresAtIso: string): Promise<void> {
    if (!hasSupabaseAdminEnv()) {
      return;
    }
    let admin: ReturnType<typeof getSupabaseAdmin>;
    try {
      admin = getSupabaseAdmin();
      const { error: upsertError } = await admin
        .from("revoked_sessions")
        .upsert({ session_id: sessionId, expires_at: expiresAtIso }, { onConflict: "session_id" });
      if (upsertError) {
        throw new Error(formatErrorForLog(upsertError));
      }
    } catch (err) {
      throw new Error(formatErrorForLog(err));
    }
    try {
      const { error: pruneError } = await admin
        .from("revoked_sessions")
        .delete()
        .lt("expires_at", new Date().toISOString());
      if (pruneError) {
        console.warn(
          "[JejakDana auth fallback] Gagal membersihkan sesi kedaluwarsa di DB:",
          formatErrorForLog(pruneError),
        );
      }
    } catch (pruneErr) {
      console.warn(
        "[JejakDana auth fallback] Pengecualian saat membersihkan sesi kedaluwarsa di DB:",
        formatErrorForLog(pruneErr),
      );
    }
  },
  async exists(sessionId: string): Promise<boolean> {
    if (!hasSupabaseAdminEnv()) {
      return false;
    }
    try {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from("revoked_sessions")
        .select("session_id")
        .eq("session_id", sessionId)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (error) {
        throw new Error(formatErrorForLog(error));
      }
      return Boolean(data);
    } catch (err) {
      throw new Error(formatErrorForLog(err));
    }
  },
};

export async function checkSessionRevocationStatus(
  sessionId: string,
  nowMs = Date.now(),
  adapter: RevocationPersistenceAdapter = defaultRevocationAdapter,
  expiresAtMs?: number,
): Promise<SessionRevocationCheckResult> {
  if (isSessionRevoked(sessionId, nowMs)) {
    return { status: "revoked" };
  }
  let revokedInDb = false;
  try {
    revokedInDb = await adapter.exists(sessionId);
  } catch (err) {
    const reason = formatErrorForLog(err);
    console.warn(
      "[JejakDana auth fallback] Pemeriksaan pencabutan sesi gagal (fail-closed):",
      reason,
    );
    return { status: "unavailable", reason };
  }
  if (getPendingRevocationMap().size > 0) {
    void flushPendingSessionRevocations({ nowMs, revocationAdapter: adapter }).catch(() => {});
  }
  if (revokedInDb) {
    getRevokedSessionMap().set(
      sessionId,
      expiresAtMs ?? nowMs + SESSION_TTL_SECONDS * 1000,
    );
    return { status: "revoked" };
  }
  return { status: "active" };
}

export async function isSessionRevokedPersistent(
  sessionId: string,
  nowMs = Date.now(),
  adapter: RevocationPersistenceAdapter = defaultRevocationAdapter,
  expiresAtMs?: number,
): Promise<boolean> {
  const result = await checkSessionRevocationStatus(sessionId, nowMs, adapter, expiresAtMs);
  return result.status !== "active";
}

function getSessionSecret(): string {
  const configured = process.env.JEJAKDANA_SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("JEJAKDANA_SESSION_SECRET wajib diisi (minimal 32 karakter) di produksi.");
  }
  // Sesi lokal hilang tiap server dimulai ulang; disengaja agar tidak ada rahasia tetap di repo.
  return DEV_ONLY_SECRET;
}

/** Peran petugas hanya bisa dibuka dengan kode akses dari server, bukan pilihan bebas di UI. */
export function isStaffRole(role: UserRole): boolean {
  return role === "perangkat_desa" || role === "admin";
}

function constantTimeSha256Equal(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyStaffAccessCode(
  code: string | undefined,
  role: UserRole,
): boolean {
  if (!code || !isStaffRole(role)) {
    return false;
  }
  const trimmedCode = code.trim();
  if (!trimmedCode) {
    return false;
  }
  const officialCode = process.env.JEJAKDANA_OFFICIAL_CODE?.trim() ?? "";
  const adminCode = process.env.JEJAKDANA_ADMIN_CODE?.trim() ?? "";
  if (officialCode && adminCode && constantTimeSha256Equal(officialCode, adminCode)) {
    return false;
  }
  const expected = role === "admin" ? adminCode : officialCode;
  if (!expected) {
    return false;
  }
  return constantTimeSha256Equal(trimmedCode, expected);
}

function computeSessionHmac(payload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");
}

export function createSessionToken(
  userId: string,
  nowMs = Date.now(),
  ttlSeconds = SESSION_TTL_SECONDS,
): string {
  if (!userId || userId.includes(".")) {
    throw new Error("ID pengguna sesi tidak valid.");
  }
  const sessionId = crypto.randomUUID();
  const expUnixSec = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = `${userId}.${sessionId}.${expUnixSec}`;
  const hmacSig = computeSessionHmac(payload);
  return `${payload}.${hmacSig}`;
}

function verifyTokenSignatureAndExpiry(
  token: string,
  nowMs = Date.now(),
): VerifiedSessionToken | null {
  const parts = token.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const [userId, sessionId, expStr, hmacSig] = parts;
  if (!userId || !sessionId || !expStr || !hmacSig || !/^\d+$/.test(expStr)) {
    return null;
  }
  const expUnixSec = Number(expStr);
  if (!Number.isSafeInteger(expUnixSec) || expUnixSec <= 0) {
    return null;
  }
  const expectedSig = computeSessionHmac(`${userId}.${sessionId}.${expStr}`);
  const actualBuf = Buffer.from(hmacSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }
  if (!(nowMs < expUnixSec * 1000)) {
    return null;
  }
  return { userId, sessionId, expUnixSec };
}

export function revokeSessionToken(token: string, nowMs = Date.now()): boolean {
  pruneRevokedSessions(nowMs);
  const verified = verifyTokenSignatureAndExpiry(token, nowMs);
  if (!verified) {
    return false;
  }
  getRevokedSessionMap().set(verified.sessionId, verified.expUnixSec * 1000);
  return true;
}

export function verifySessionToken(
  token: string,
  nowMs = Date.now(),
): VerifiedSessionToken | null {
  const verified = verifyTokenSignatureAndExpiry(token, nowMs);
  if (!verified) {
    return null;
  }
  if (isSessionRevoked(verified.sessionId, nowMs)) {
    return null;
  }
  return verified;
}

/** Mode demo aktif HANYA jika JEJAKDANA_ALLOW_DEMO_LOGIN secara eksplisit bernilai "true". */
export function isDemoLoginEnabled(): boolean {
  return process.env.JEJAKDANA_ALLOW_DEMO_LOGIN?.trim() === "true";
}

export function findDemoUserByRole(role: UserRole): DemoUser {
  const found = DEMO_USERS.find((u) => u.role === role);
  if (found) {
    return found;
  }
  return DEMO_USERS[0] as DemoUser;
}

export function isDemoUserId(userId: string): boolean {
  return DEMO_USERS.some((u) => u.id === userId);
}

export function findDemoUserById(userId: string): DemoUser | null {
  return DEMO_USERS.find((u) => u.id === userId) ?? null;
}

export async function getSessionCheckResult(
  options?: GetSessionUserOptions,
): Promise<SessionCheckResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const store = options?.store ?? (await cookies());
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) {
    return { status: "unauthenticated" };
  }
  const verified = verifySessionToken(token, nowMs);
  if (!verified) {
    return { status: "unauthenticated" };
  }
  const revocation = await checkSessionRevocationStatus(
    verified.sessionId,
    nowMs,
    options?.revocationAdapter,
    verified.expUnixSec * 1000,
  );
  if (revocation.status === "revoked") {
    return { status: "unauthenticated" };
  }
  if (revocation.status === "unavailable") {
    return {
      status: "unavailable",
      error: "Status sesi tidak dapat diverifikasi saat ini. Coba lagi beberapa saat.",
    };
  }
  const demoUser = findDemoUserById(verified.userId);
  if (demoUser) {
    if (!isDemoLoginEnabled()) {
      return { status: "unauthenticated" };
    }
    return {
      status: "authenticated",
      user: demoUser,
      sessionId: verified.sessionId,
    };
  }
  const profileResult = await findProfileUserById(verified.userId);
  if (profileResult.error) {
    return {
      status: "unavailable",
      error: "Profil sesi tidak dapat diverifikasi saat ini. Coba lagi beberapa saat.",
    };
  }
  if (!profileResult.user) {
    return { status: "unauthenticated" };
  }
  return {
    status: "authenticated",
    user: profileResult.user,
    sessionId: verified.sessionId,
  };
}

export async function requireVerifiedSession(
  options?: GetSessionUserOptions,
): Promise<VerifiedSessionResult> {
  const check = await getSessionCheckResult(options);
  if (check.status === "authenticated") {
    return { ok: true, user: check.user, sessionId: check.sessionId };
  }
  if (check.status === "unavailable") {
    return {
      ok: false,
      status: 503,
      code: "SESSION_CHECK_UNAVAILABLE",
      error: check.error,
    };
  }
  return {
    ok: false,
    status: 401,
    code: "UNAUTHENTICATED",
    error: "Silakan masuk terlebih dahulu.",
  };
}

export async function getSessionUser(
  storeOrOptions?: Pick<SessionCookieStore, "get"> | GetSessionUserOptions,
  options?: Omit<GetSessionUserOptions, "store">,
): Promise<DemoUser | null> {
  const isStore =
    storeOrOptions !== undefined &&
    "get" in storeOrOptions &&
    typeof storeOrOptions.get === "function";
  const resolvedOptions: GetSessionUserOptions | undefined = isStore
    ? { ...options, store: storeOrOptions }
    : (storeOrOptions as GetSessionUserOptions | undefined);
  const result = await getSessionCheckResult(resolvedOptions);
  return result.status === "authenticated" ? result.user : null;
}

const MS_PER_DAY = 86_400_000;

export interface ProfileRow {
  readonly id: string;
  readonly village_id?: string | null;
  readonly role?: UserRole;
  readonly display_name: string;
  readonly role_label: string;
  readonly email: string | null;
  readonly created_at: string;
}

function normalizeProfileRole(role: unknown): UserRole {
  if (
    role === "warga" ||
    role === "warga_baru" ||
    role === "perangkat_desa" ||
    role === "admin"
  ) {
    return role;
  }
  return "warga";
}

export function profileRowToUser(row: ProfileRow, nowMs = Date.now()): DemoUser {
  return {
    id: row.id,
    name: row.display_name,
    email: row.email ?? "",
    role: normalizeProfileRole(row.role),
    roleLabel: row.role_label,
    accountAgeDays: Math.max(0, Math.floor((nowMs - Date.parse(row.created_at)) / MS_PER_DAY)),
    villageId: row.village_id ?? null,
  };
}

async function findProfileUserById(
  userId: string,
): Promise<{ readonly user: DemoUser | null; readonly error?: string }> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id, village_id, role, display_name, role_label, email, created_at")
      .eq("id", userId)
      .maybeSingle();
    if (error) {
      const message = formatErrorForLog(error);
      console.warn("[JejakDana auth] Gagal membaca profil pengguna:", message);
      return { user: null, error: message };
    }
    return { user: data ? profileRowToUser(data as ProfileRow) : null };
  } catch (err) {
    const message = formatErrorForLog(err);
    console.warn("[JejakDana auth] Pengecualian saat membaca profil pengguna:", message);
    return { user: null, error: message };
  }
}

/** Label anonim dari id akun Supabase; nama dan email tidak pernah tampil ke publik. */
export function anonymousCitizenLabel(authUserId: string): string {
  return `Warga #${authUserId.replace(/-/g, "").slice(0, 5).toUpperCase()}`;
}

/** Hanya izinkan redirect ke path internal agar tautan masuk tidak bisa dipakai untuk open redirect. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  return next;
}

export function resolveCitizenRegistrationVillageId(params: {
  readonly configuredDefaultVillageId?: string | null;
  readonly villages: readonly { readonly id: string; readonly is_demo: boolean }[];
}): string | null {
  const configured = params.configuredDefaultVillageId?.trim();
  if (configured) {
    const matched = params.villages.find((v) => v.id === configured);
    if (matched) {
      return matched.id;
    }
  }
  const realVillages = params.villages.filter((v) => !v.is_demo);
  if (realVillages.length === 1) {
    return realVillages[0]!.id;
  }
  if (realVillages.length === 0 && params.villages.length === 1) {
    return params.villages[0]!.id;
  }
  return null;
}

/** Mengambil profil akun terdaftar (termasuk perangkat desa/admin) atau membuat profil warga baru. */
export async function upsertEmailCitizen(authUserId: string, email: string): Promise<DemoUser> {
  const admin = getSupabaseAdmin();
  const existing = await findProfileUserById(authUserId);
  if (existing.error) {
    throw new Error(`Gagal membaca profil akun: ${existing.error}`);
  }
  if (existing.user) {
    return existing.user;
  }
  const { data: villageRows, error: villageError } = await admin
    .from("villages")
    .select("id, is_demo");
  if (villageError) {
    throw new Error(`Gagal membaca daftar desa: ${formatErrorForLog(villageError)}`);
  }
  const villageId = resolveCitizenRegistrationVillageId({
    configuredDefaultVillageId: process.env.JEJAKDANA_DEFAULT_VILLAGE_ID,
    villages: (villageRows ?? []) as readonly { readonly id: string; readonly is_demo: boolean }[],
  });
  const { data, error } = await admin
    .from("profiles")
    .insert({
      id: authUserId,
      village_id: villageId,
      role: "warga",
      display_name: anonymousCitizenLabel(authUserId),
      role_label: "Warga",
      email,
    })
    .select("id, village_id, role, display_name, role_label, email, created_at")
    .single();
  if (error) {
    throw new Error(`Gagal membuat profil warga: ${error.message}`);
  }
  return profileRowToUser(data as ProfileRow);
}

export function resolveCookieSecure(request?: Request): boolean {
  if (request) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto === "https") {
      return true;
    }
    try {
      if (new URL(request.url).protocol === "https:") {
        return true;
      }
    } catch {
      // Abaikan URL tidak valid dan lanjutkan ke pemeriksaan env.
    }
  }
  return process.env.VERCEL === "1";
}

export async function setSessionUser(
  user: DemoUser,
  options?: SessionCookieOptions,
): Promise<void> {
  const store = options?.store ?? (await cookies());
  const secure = options?.secure ?? resolveCookieSecure();
  store.set(SESSION_COOKIE, createSessionToken(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure,
  });
}

export async function clearSessionCookie(
  options?: SessionCookieOptions,
): Promise<ClearSessionResult> {
  const store = options?.store ?? (await cookies());
  const existingToken = store.get(SESSION_COOKIE)?.value;
  let revokedPersisted = true;
  let persistError: string | undefined;

  if (existingToken) {
    const verified = verifyTokenSignatureAndExpiry(existingToken);
    if (verified) {
      revokeSessionToken(existingToken);
      const adapter = options?.revocationAdapter ?? defaultRevocationAdapter;
      const expiresAtMs = verified.expUnixSec * 1000;
      try {
        await adapter.persist(
          verified.sessionId,
          new Date(expiresAtMs).toISOString(),
        );
        getPendingRevocationMap().delete(verified.sessionId);
      } catch (err) {
        const msg = formatErrorForLog(err);
        console.warn(
          "[JejakDana auth fallback] Gagal mencabut sesi persisten saat logout:",
          msg,
        );
        getPendingRevocationMap().set(verified.sessionId, expiresAtMs);
        revokedPersisted = false;
        persistError = msg;
      }
    }
  }
  const secure = options?.secure ?? resolveCookieSecure();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure,
  });
  return persistError !== undefined
    ? { revokedPersisted, error: persistError }
    : { revokedPersisted };
}
