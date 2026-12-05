import { NextResponse } from "next/server";
import { getVillageSnapshot, resetDemoDatabase } from "@/lib/store";

export async function GET() {
  try {
    const snapshot = await getVillageSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal memuat snapshot desa",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    readonly action?: string;
  };
  if (body.action === "reset") {
    try {
      const snapshot = await resetDemoDatabase();
      return NextResponse.json({
        reset: true,
        snapshot,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Gagal mereset data demo Supabase",
        },
        { status: 500 },
      );
    }
  }
  return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
}
