import { NextResponse } from "next/server";
import { getVillageSnapshot, resetDemoDatabase } from "@/lib/store";

export async function GET() {
  return NextResponse.json(getVillageSnapshot());
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    readonly action?: string;
  };
  if (body.action === "reset") {
    resetDemoDatabase();
    return NextResponse.json({
      reset: true,
      snapshot: getVillageSnapshot(),
    });
  }
  return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
}
