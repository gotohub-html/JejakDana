import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { progressSubmitSchema } from "@/lib/schemas";
import { submitOfficialProgress } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const user = await getSessionUser();
  if (user && user.role !== "perangkat_desa" && user.role !== "admin") {
    return NextResponse.json(
      { error: "Unggah progres resmi hanya untuk akun perangkat desa" },
      { status: 403 },
    );
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = progressSubmitSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Isian progres tidak valid",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const result = submitOfficialProgress({
    projectCode: code,
    ...parsed.data,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status },
    );
  }

  return NextResponse.json(result.data, { status: 201 });
}
