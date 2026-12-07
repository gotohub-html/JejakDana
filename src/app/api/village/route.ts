import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot, resetDemoDatabase } from "@/lib/store";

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
    if (process.env.ALLOW_DEMO_RESET !== "true") {
      return NextResponse.json({ error: "Reset data demo dimatikan di server ini." }, { status: 403 });
    }
    const user = await getSessionUser();
    if (user?.role !== "admin") {
      return NextResponse.json({ error: "Reset hanya untuk admin." }, { status: 403 });
    }
    try {
      const snapshot = await resetDemoDatabase();
      return NextResponse.json({
        reset: true,
        snapshot,
      });
    } catch (err) {
      console.error("POST /api/village reset", err);
      return NextResponse.json({ error: "Gagal mereset data demo." }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
}
