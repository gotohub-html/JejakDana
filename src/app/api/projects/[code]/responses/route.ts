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
  const json: unknown = await request.json().catch(() => null);
  const parsed = officialResponseSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Isian hak jawab tidak valid" },
      { status: 400 },
    );
  }

  const result = addOfficialResponse({
    projectCode: code,
    authorName: user?.name.split(" (")[0] ?? "Budi Santoso",
    authorRole: "Kasi Kesejahteraan Desa Contoh Makmur",
    message: parsed.data.message,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: 201 });
}
