import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { moderationPatchSchema } from "@/lib/schemas";
import { moderateCitizenVerification } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { readonly params: Promise<{ readonly id: string }> },
) {
  const { id } = await context.params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk sebagai admin moderasi terlebih dahulu." },
      { status: 401 },
    );
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Moderasi laporan warga hanya tersedia untuk akun admin" },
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
      moderation: parsed.data.moderation,
      moderationReason: parsed.data.moderationReason,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui status moderasi.",
      },
      { status: 500 },
    );
  }
}
