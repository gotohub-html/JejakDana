import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { disbursementUpdateSchema } from "@/lib/schemas";
import { markDisbursementPaid } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk sebagai perangkat desa terlebih dahulu." },
      { status: 401 },
    );
  }
  if (user.role !== "perangkat_desa" && user.role !== "admin") {
    return NextResponse.json(
      { error: "Pencairan termin hanya dapat dicatat oleh akun perangkat desa" },
      { status: 403 },
    );
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = disbursementUpdateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data termin tidak valid" },
      { status: 400 },
    );
  }

  try {
    const result = await markDisbursementPaid({
      projectCode: code,
      stageId: parsed.data.stageId,
      dateIso: parsed.data.dateIso,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ project: result.data });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui status pencairan termin.",
      },
      { status: 500 },
    );
  }
}
