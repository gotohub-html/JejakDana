import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import { moderationPatchSchema } from "@/lib/schemas";
import { moderateCitizenVerification } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { readonly params: Promise<{ readonly id: string }> },
) {
  const { id } = await context.params;
  const session = await requireVerifiedSession();
  if (!session.ok) {
    return NextResponse.json(
      { error: session.error, code: session.code },
      { status: session.status },
    );
  }
  const user = session.user;
  if (user.role !== "admin") {
    return NextResponse.json(
      {
        error: "Moderasi laporan warga hanya tersedia untuk akun admin",
        code: "ROLE_FORBIDDEN",
      },
      { status: 403 },
    );
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = moderationPatchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Status moderasi tidak valid" },
      { status: 400 },
    );
  }

  try {
    const result = await moderateCitizenVerification({
      verificationId: id,
      actedBy: user,
      moderation: parsed.data.moderation,
      moderationReason: parsed.data.moderationReason,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }

    return NextResponse.json(result.data);
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      {
        error:
          "Gagal memperbarui status moderasi.",
      },
      { status: 500 },
    );
  }
}
