import { NextResponse } from "next/server";
import { getProjectSnapshot } from "@/lib/store";

export async function GET(
  _request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  try {
    const project = await getProjectSnapshot(code);
    if (!project) {
      return NextResponse.json(
        { error: `Proyek ${code} tidak ditemukan` },
        { status: 404 },
      );
    }
    return NextResponse.json({ project });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal memuat detail proyek",
      },
      { status: 500 },
    );
  }
}
