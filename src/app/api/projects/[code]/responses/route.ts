import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { officialResponseSchema } from "@/lib/schemas";
import { addOfficialResponse } from "@/lib/store";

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
      { error: "Hak jawab resmi hanya dapat diterbitkan oleh akun perangkat desa" },
      { status: 403 },
    );
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = officialResponseSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Isian hak jawab tidak valid" },
      { status: 400 },
    );
  }

  try {
    const result = await addOfficialResponse({
      projectCode: code,
      uploadedBy: user,
      authorName: user.name.split(" (")[0] ?? "Budi Santoso",
      authorRole: "Kasi Kesejahteraan Desa Contoh Makmur",
      message: parsed.data.message,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal menyimpan hak jawab resmi.",
      },
      { status: 500 },
    );
  }
}
