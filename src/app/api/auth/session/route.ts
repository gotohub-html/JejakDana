import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  findDemoUserByRole,
  flushPendingSessionRevocations,
  getPendingRevocationCountForTests,
  getSessionUser,
  isDemoLoginEnabled,
  isStaffRole,
  resolveCookieSecure,
  setSessionUser,
  verifyStaffAccessCode,
} from "@/lib/auth";
import { sessionPostSchema } from "@/lib/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_USERS } from "@/lib/seed-data";

export async function GET() {
  const user = await getSessionUser();
  const demoLoginEnabled = isDemoLoginEnabled();
  return NextResponse.json({
    user,
    demoLoginEnabled,
    availableUsers: demoLoginEnabled
      ? DEMO_USERS.map(({ id, name, role, roleLabel, accountAgeDays }) => ({
          id,
          name,
          role,
          roleLabel,
          accountAgeDays,
        }))
      : [],
  });
}

export async function POST(request: Request) {
  const json: unknown = await request.json().catch(() => null);
  const parsed = sessionPostSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan masuk tidak valid" },
      { status: 400 },
    );
  }

  const role = parsed.data.role ?? "warga";
  if (!isDemoLoginEnabled()) {
    return NextResponse.json(
      {
        error:
          "Mode login demo tidak aktif di server ini. Gunakan tautan masuk email individu.",
      },
      { status: 403 },
    );
  }
  if (isStaffRole(role) && !verifyStaffAccessCode(parsed.data.accessCode, role)) {
    return NextResponse.json(
      { error: "Kode akses petugas salah atau belum diatur di server." },
      { status: 403 },
    );
  }

  const targetUser = findDemoUserByRole(role);

  const resolved = parsed.data.email
    ? { ...targetUser, email: parsed.data.email }
    : targetUser;

  try {
    await setSessionUser(resolved, { secure: resolveCookieSecure(request) });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Gagal menyiapkan sesi masuk. Coba lagi nanti." },
      { status: 500 },
    );
  }
  return NextResponse.json({ user: resolved });
}

export async function DELETE(request: Request) {
  const preFlush = await flushPendingSessionRevocations();
  const clearResult = await clearSessionCookie({
    secure: resolveCookieSecure(request),
  });
  const flushAfterRemaining = getPendingRevocationCountForTests();
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch (err) {
    console.warn(err);
  }
  if (!clearResult.revokedPersisted || flushAfterRemaining > 0) {
    return NextResponse.json(
      {
        ok: false,
        cookieCleared: true,
        revokedPersisted: false,
        code: "LOGOUT_PERSISTENCE_FAILED",
        error:
          "Sesi di perangkat ini sudah dihapus, tetapi pencabutan sesi di server belum tersimpan. Klik Sinkronkan pencabutan saat koneksi pulih.",
      },
      { status: 503 },
    );
  }
  return NextResponse.json({
    ok: true,
    cookieCleared: true,
    revokedPersisted: true,
    recovered: preFlush.flushed,
  });
}
