import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import { disbursementUpdateSchema } from "@/lib/schemas";
import { markDisbursementPaid } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const session = await requireVerifiedSession();
  if (!session.ok) {
    return NextResponse.json(
      { error: session.error, code: session.code },
      { status: session.status },
    );
  }
  const user = session.user;
  if (user.role !== "perangkat_desa") {
    return NextResponse.json(
      {
        error: "Pencairan termin hanya dapat dicatat oleh akun perangkat desa",
        code: "ROLE_FORBIDDEN",
      },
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
      actedBy: user,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }

    return NextResponse.json({ project: result.data });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      {
        error:
          "Gagal memperbarui status pencairan termin.",
      },
      { status: 500 },
    );
  }
}
