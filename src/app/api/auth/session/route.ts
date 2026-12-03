import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  findDemoUserByRole,
  getSessionUser,
  setSessionUser,
} from "@/lib/auth";
import { sessionPostSchema } from "@/lib/schemas";
import { DEMO_USERS } from "@/lib/seed-data";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    availableUsers: DEMO_USERS,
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

  const targetUser = parsed.data.role
    ? findDemoUserByRole(parsed.data.role)
    : findDemoUserByRole("warga");

  const resolved = parsed.data.email
    ? { ...targetUser, email: parsed.data.email }
    : targetUser;

  await setSessionUser(resolved);
  return NextResponse.json({ user: resolved });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
