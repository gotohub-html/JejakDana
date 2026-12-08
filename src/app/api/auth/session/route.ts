import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  findDemoUserByRole,
  getSessionUser,
  isStaffRole,
  setSessionUser,
  verifyStaffAccessCode,
} from "@/lib/auth";
import { sessionPostSchema } from "@/lib/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_USERS } from "@/lib/seed-data";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    availableUsers: DEMO_USERS.map(({ id, name, role, roleLabel, accountAgeDays }) => ({
      id,
      name,
      role,
      roleLabel,
      accountAgeDays,
    })),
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
  if (isStaffRole(role) && !verifyStaffAccessCode(parsed.data.accessCode)) {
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
    await setSessionUser(resolved);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyiapkan cookie sesi di server.",
      },
      { status: 500 },
    );
  }
  return NextResponse.json({ user: resolved });
}

export async function DELETE() {
  await clearSessionCookie();
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch (err) {
    console.error(err);
  }
  return NextResponse.json({ ok: true });
}
