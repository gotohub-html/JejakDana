import { NextResponse } from "next/server";
import { disbursementUpdateSchema } from "@/lib/schemas";
import { markDisbursementPaid } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = disbursementUpdateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data termin tidak valid" },
      { status: 400 },
    );
  }

  const result = markDisbursementPaid({
    projectCode: code,
    stageId: parsed.data.stageId,
    dateIso: parsed.data.dateIso,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ project: result.data });
}
