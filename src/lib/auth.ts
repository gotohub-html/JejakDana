import crypto from "node:crypto";
import { cookies } from "next/headers";
import { DEMO_USERS } from "./seed-data";
import type { DemoUser, UserRole } from "./types";

const SESSION_COOKIE = "jejakdana_session";
const DEV_ONLY_SECRET = crypto.randomBytes(32).toString("hex");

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

export function verifyStaffAccessCode(code: string | undefined): boolean {
  const expected = process.env.JEJAKDANA_STAFF_CODE?.trim();
  if (!expected || !code) {
    return false;
  }
  const a = Buffer.from(crypto.createHash("sha256").update(code.trim()).digest("hex"));
  const b = Buffer.from(crypto.createHash("sha256").update(expected).digest("hex"));
  return crypto.timingSafeEqual(a, b);
}

function signUserId(userId: string): string {
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(userId)
    .digest("hex")
    .slice(0, 24);
  return `${userId}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [userId, sig] = parts;
  if (!userId || !sig) {
    return null;
  }
  const expected = signUserId(userId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return userId;
}

export function findDemoUserByRole(role: UserRole): DemoUser {
  const found = DEMO_USERS.find((u) => u.role === role);
  if (found) {
    return found;
  }
  return DEMO_USERS[0] as DemoUser;
}

export function findDemoUserById(userId: string): DemoUser | null {
  return DEMO_USERS.find((u) => u.id === userId) ?? null;
}

export async function getSessionUser(): Promise<DemoUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  const userId = verifyToken(token);
  if (!userId) {
    return null;
  }
  return findDemoUserById(userId);
}

export async function setSessionUser(user: DemoUser): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, signUserId(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
