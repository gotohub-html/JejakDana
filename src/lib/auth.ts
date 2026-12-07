import crypto from "node:crypto";
import { cookies } from "next/headers";
import { DEMO_USERS, SEED_VILLAGE } from "./seed-data";
import { getSupabaseAdmin } from "./supabase/admin";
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
  return findDemoUserById(userId) ?? (await findEmailCitizenById(userId));
}

const MS_PER_DAY = 86_400_000;

interface ProfileRow {
  readonly id: string;
  readonly display_name: string;
  readonly role_label: string;
  readonly email: string | null;
  readonly created_at: string;
}

export function profileRowToUser(row: ProfileRow, nowMs = Date.now()): DemoUser {
  return {
    id: row.id,
    name: row.display_name,
    email: row.email ?? "",
    // Akun email selalu warga; peran petugas hanya lewat kode akses.
    role: "warga",
    roleLabel: row.role_label,
    accountAgeDays: Math.max(0, Math.floor((nowMs - Date.parse(row.created_at)) / MS_PER_DAY)),
  };
}

async function findEmailCitizenById(userId: string): Promise<DemoUser | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("profiles")
    .select("id, display_name, role_label, email, created_at")
    .eq("id", userId)
    .eq("role", "warga")
    .maybeSingle();
  if (error) {
    console.error(error);
    return null;
  }
  return data ? profileRowToUser(data as ProfileRow) : null;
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

/** Membuat profil warga untuk akun email baru, atau memakai yang sudah ada. */
export async function upsertEmailCitizen(authUserId: string, email: string): Promise<DemoUser> {
  const admin = getSupabaseAdmin();
  const existing = await findEmailCitizenById(authUserId);
  if (existing) {
    return existing;
  }
  const { data, error } = await admin
    .from("profiles")
    .insert({
      id: authUserId,
      village_id: SEED_VILLAGE.id,
      role: "warga",
      display_name: anonymousCitizenLabel(authUserId),
      role_label: "Warga",
      email,
    })
    .select("id, display_name, role_label, email, created_at")
    .single();
  if (error) {
    throw new Error(`Gagal membuat profil warga: ${error.message}`);
  }
  return profileRowToUser(data as ProfileRow);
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
