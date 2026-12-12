import { NextResponse } from "next/server";
import { isDemoLoginEnabled, requireVerifiedSession } from "@/lib/auth";
import {
  NonDemoResetForbiddenError,
  getVillageSnapshot,
  resetDemoDatabase,
} from "@/lib/store";

export async function GET() {
  try {
    const snapshot = await getVillageSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    console.error("GET /api/village", err);
    return NextResponse.json({ error: "Gagal memuat data desa." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    readonly action?: string;
  };
  if (body.action === "reset") {
    if (
      process.env.ALLOW_DEMO_RESET !== "true" ||
      !isDemoLoginEnabled() ||
      process.env.VERCEL_ENV === "production"
    ) {
      return NextResponse.json(
        {
          error: "Reset data demo dimatikan di server ini.",
          code: "DEMO_RESET_DISABLED",
        },
        { status: 403 },
      );
    }
    const session = await requireVerifiedSession();
    if (!session.ok) {
      return NextResponse.json(
        { error: session.error, code: session.code },
        { status: session.status },
      );
    }
    if (session.user.role !== "admin") {
      return NextResponse.json(
        { error: "Reset hanya untuk admin.", code: "ROLE_FORBIDDEN" },
        { status: 403 },
      );
    }
    try {
      const snapshot = await resetDemoDatabase();
      return NextResponse.json({
        reset: true,
        snapshot,
      });
    } catch (err) {
      if (err instanceof NonDemoResetForbiddenError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: 403 },
        );
      }
      console.error("POST /api/village reset", err);
      return NextResponse.json({ error: "Gagal mereset data demo." }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
}
