import { NextResponse } from "next/server";
import { moderationPatchSchema } from "@/lib/schemas";
import { moderateCitizenVerification } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { readonly params: Promise<{ readonly id: string }> },
) {
  const { id } = await context.params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = moderationPatchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Status moderasi tidak valid" },
      { status: 400 },
    );
  }

  const result = moderateCitizenVerification({
    verificationId: id,
    moderation: parsed.data.moderation,
    moderationReason: parsed.data.moderationReason,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data);
}
