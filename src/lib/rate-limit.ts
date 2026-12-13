import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import { formatErrorForLog, resolveCookieSecure } from "./auth";
import { getSupabaseAdmin } from "./supabase/admin";

export const DEVICE_COOKIE_NAME = "jejakdana_device";
export const MAX_DEVICE_UPLOADS_PER_HOUR = 15;

const WINDOW_MS = 60 * 60 * 1000;
const DEVICE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SAFE_DEVICE_ID_RE =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,64})$/i;

export interface DeviceQuotaResult {
  readonly allowed: boolean;
  readonly unavailable?: boolean;
  readonly remaining: number;
  readonly limit: number;
  readonly deviceKey: string;
  readonly newCookieId: string | null;
}

const globalRateLimitStore = globalThis as typeof globalThis & {
  __jejakdanaDeviceUploadWindow?: Map<string, number[]>;
};

function getMemoryDeviceWindowMap(): Map<string, number[]> {
  if (!globalRateLimitStore.__jejakdanaDeviceUploadWindow) {
    globalRateLimitStore.__jejakdanaDeviceUploadWindow = new Map<string, number[]>();
  }
  return globalRateLimitStore.__jejakdanaDeviceUploadWindow;
}

export function resetMemoryDeviceRateLimitForTests(): void {
  getMemoryDeviceWindowMap().clear();
}

function getDeviceHmacKey(): string {
  return process.env.JEJAKDANA_SESSION_SECRET || "jejakdana-device-fallback";
}

function hmacDeviceKey(rawIdentifier: string): string {
  return crypto
    .createHmac("sha256", getDeviceHmacKey())
    .update(rawIdentifier)
    .digest("hex");
}

function extractCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const key = part.slice(0, eqIndex).trim();
    if (key !== name) {
      continue;
    }
    const rawVal = part.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return null;
}

function extractFallbackFingerprint(request: Request): string {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown-ip";
  const ua = request.headers.get("user-agent")?.trim() || "unknown-ua";
  return `fallback:${ip}|${ua}`;
}

export function resolveDeviceKey(request: Request): {
  readonly deviceKey: string;
  readonly fallbackKey: string | null;
  readonly newCookieId: string | null;
} {
  const cookieVal = extractCookieValue(request, DEVICE_COOKIE_NAME);
  if (cookieVal && SAFE_DEVICE_ID_RE.test(cookieVal)) {
    return {
      deviceKey: hmacDeviceKey(`cookie:${cookieVal}`),
      fallbackKey: null,
      newCookieId: null,
    };
  }
  const newCookieId = crypto.randomUUID();
  return {
    deviceKey: hmacDeviceKey(`cookie:${newCookieId}`),
    fallbackKey: hmacDeviceKey(extractFallbackFingerprint(request)),
    newCookieId,
  };
}

export function attachDeviceCookie<T extends NextResponse>(
  response: T,
  request: Request,
  newCookieId: string | null,
): T {
  if (!newCookieId) {
    return response;
  }
  response.cookies.set(DEVICE_COOKIE_NAME, newCookieId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE_SECONDS,
    secure: resolveCookieSecure(request),
  });
  return response;
}

function hasSupabaseAdminEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

async function defaultDbConsume(
  deviceKey: string,
  endpoint: string,
  maxPerHour: number,
): Promise<{ readonly allowed: boolean; readonly currentCount: number } | null> {
  if (!hasSupabaseAdminEnv()) {
    return null;
  }
  const { data, error } = await getSupabaseAdmin().rpc("consume_device_upload_quota", {
    p_device_key: deviceKey,
    p_endpoint: endpoint,
    p_max_per_hour: maxPerHour,
  });
  if (error) {
    console.warn(
      "[JejakDana auth fallback] Gagal memanggil RPC kuota perangkat:",
      formatErrorForLog(error),
    );
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (
    !row ||
    typeof (row as { allowed?: unknown }).allowed !== "boolean" ||
    typeof (row as { current_count?: unknown }).current_count !== "number"
  ) {
    return null;
  }
  const typed = row as { allowed: boolean; current_count: number };
  return { allowed: typed.allowed, currentCount: typed.current_count };
}

function consumeMemoryDeviceQuota(
  deviceKey: string,
  limit: number,
  nowMs: number,
): { readonly allowed: boolean; readonly remaining: number } {
  const map = getMemoryDeviceWindowMap();
  const windowStart = nowMs - WINDOW_MS;
  const existing = map.get(deviceKey) ?? [];
  const active = existing.filter((ts) => ts >= windowStart && ts <= nowMs + 60_000);

  if (active.length >= limit) {
    map.set(deviceKey, active);
    return { allowed: false, remaining: 0 };
  }

  active.push(nowMs);
  map.set(deviceKey, active);
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
  };
}

type DbQuotaConsumer = (
  deviceKey: string,
  endpoint: string,
  maxPerHour: number,
) => Promise<{ readonly allowed: boolean; readonly currentCount: number } | null>;

async function consumeSingleKey(params: {
  readonly key: string;
  readonly endpoint: string;
  readonly limit: number;
  readonly nowMs: number;
  readonly sharedConsumer: DbQuotaConsumer | null;
}): Promise<
  | { readonly ok: true; readonly allowed: boolean; readonly remaining: number }
  | { readonly ok: false }
> {
  if (params.sharedConsumer) {
    try {
      const dbResult = await params.sharedConsumer(
        params.key,
        params.endpoint,
        params.limit,
      );
      if (!dbResult) {
        console.warn(
          "[JejakDana rate-limit] Penyimpanan kuota bersama mengembalikan hasil kosong (fail-closed).",
        );
        return { ok: false };
      }
      return {
        ok: true,
        allowed: dbResult.allowed,
        remaining: dbResult.allowed
          ? Math.max(0, params.limit - dbResult.currentCount)
          : 0,
      };
    } catch (err) {
      console.warn(
        "[JejakDana rate-limit] Gagal memeriksa kuota unggahan bersama (fail-closed):",
        formatErrorForLog(err),
      );
      return { ok: false };
    }
  }

  const memResult = consumeMemoryDeviceQuota(params.key, params.limit, params.nowMs);
  return {
    ok: true,
    allowed: memResult.allowed,
    remaining: memResult.remaining,
  };
}

export async function consumeDeviceUploadQuota(params: {
  readonly request: Request;
  readonly endpoint: "verifications" | "progress" | "responses" | "ai";
  readonly maxPerHour?: number;
  readonly nowMs?: number;
  readonly dbConsume?: DbQuotaConsumer;
}): Promise<DeviceQuotaResult> {
  const limit = params.maxPerHour ?? MAX_DEVICE_UPLOADS_PER_HOUR;
  const nowMs = params.nowMs ?? Date.now();
  const device = resolveDeviceKey(params.request);
  const { newCookieId } = device;
  // The database counts by key across endpoints. Keep AI separate from evidence uploads.
  const scope = params.endpoint === "ai" ? "ai:" : "";
  const deviceKey = scope + device.deviceKey;
  const fallbackKey = device.fallbackKey && scope + device.fallbackKey;
  const sharedConsumer =
    params.dbConsume ?? (hasSupabaseAdminEnv() ? defaultDbConsume : null);

  if (fallbackKey !== null) {
    const fallbackRes = await consumeSingleKey({
      key: fallbackKey,
      endpoint: params.endpoint,
      limit,
      nowMs,
      sharedConsumer,
    });
    if (!fallbackRes.ok) {
      return {
        allowed: false,
        unavailable: true,
        remaining: 0,
        limit,
        deviceKey,
        newCookieId,
      };
    }
    if (!fallbackRes.allowed) {
      return {
        allowed: false,
        remaining: 0,
        limit,
        deviceKey,
        newCookieId,
      };
    }

    const cookieRes = await consumeSingleKey({
      key: deviceKey,
      endpoint: params.endpoint,
      limit,
      nowMs,
      sharedConsumer,
    });
    if (!cookieRes.ok) {
      return {
        allowed: false,
        unavailable: true,
        remaining: 0,
        limit,
        deviceKey,
        newCookieId,
      };
    }
    return {
      allowed: cookieRes.allowed,
      remaining: cookieRes.allowed
        ? Math.min(fallbackRes.remaining, cookieRes.remaining)
        : 0,
      limit,
      deviceKey,
      newCookieId,
    };
  }

  const cookieRes = await consumeSingleKey({
    key: deviceKey,
    endpoint: params.endpoint,
    limit,
    nowMs,
    sharedConsumer,
  });
  if (!cookieRes.ok) {
    return {
      allowed: false,
      unavailable: true,
      remaining: 0,
      limit,
      deviceKey,
      newCookieId,
    };
  }
  return {
    allowed: cookieRes.allowed,
    remaining: cookieRes.remaining,
    limit,
    deviceKey,
    newCookieId,
  };
}
