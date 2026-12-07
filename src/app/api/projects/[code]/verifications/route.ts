import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { verificationSubmitSchema } from "@/lib/schemas";
import { submitCitizenVerification } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      {
        error:
          "Silakan masuk terlebih dahulu sebelum mengirim verifikasi lapangan.",
      },
      { status: 401 },
    );
  }

  if (user.role !== "warga" && user.role !== "warga_baru") {
    return NextResponse.json(
      { error: "Penilaian lapangan hanya untuk akun warga. Petugas desa memakai hak jawab." },
      { status: 403 },
    );
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = verificationSubmitSchema.safeParse(json);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Isian verifikasi tidak valid",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  try {
    const result = await submitCitizenVerification({
      projectCode: code,
      user,
      ...parsed.data,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }

    return NextResponse.json(result.data, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      {
        error:
          "Gagal menyimpan laporan verifikasi lapangan.",
      },
      { status: 500 },
    );
  }
}
