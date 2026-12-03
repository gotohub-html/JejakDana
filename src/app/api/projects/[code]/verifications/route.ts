import { NextResponse } from "next/server";
import { findDemoUserByRole, getSessionUser } from "@/lib/auth";
import { verificationSubmitSchema } from "@/lib/schemas";
import { submitCitizenVerification } from "@/lib/store";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ readonly code: string }> },
) {
  const { code } = await context.params;
  const session = await getSessionUser();
  const user = session ?? findDemoUserByRole("warga");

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

  const result = submitCitizenVerification({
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
}
