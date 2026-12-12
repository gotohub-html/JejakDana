import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import {
  attachDeviceCookie,
  consumeDeviceUploadQuota,
} from "@/lib/rate-limit";
import { progressSubmitSchema } from "@/lib/schemas";
import { submitOfficialProgress } from "@/lib/store";
import {
  EvidenceImageInvalidError,
  EvidenceProcessingUnavailableError,
} from "@/lib/supabase/storage";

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
        error: "Unggah progres resmi hanya untuk akun perangkat desa",
        code: "ROLE_FORBIDDEN",
      },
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

  const quota = await consumeDeviceUploadQuota({
    request,
    endpoint: "progress",
  });
  const withDeviceCookie = <T extends NextResponse>(response: T): T =>
    attachDeviceCookie(response, request, quota.newCookieId);

  if (quota.unavailable) {
    return withDeviceCookie(
      NextResponse.json(
        {
          error: "Layanan pembatas unggahan sedang tidak tersedia. Coba lagi beberapa saat.",
          code: "RATE_LIMIT_UNAVAILABLE",
        },
        { status: 503 },
      ),
    );
  }

  if (!quota.allowed) {
    return withDeviceCookie(
      NextResponse.json(
        {
          error:
            "Batas unggahan progres dari perangkat ini tercapai. Tunggu beberapa saat sebelum mencoba lagi.",
          code: "DEVICE_RATE_LIMIT",
        },
        { status: 429 },
      ),
    );
  }

  try {
    const result = await submitOfficialProgress({
      projectCode: code,
      uploadedBy: user,
      ...parsed.data,
    });

    if (!result.ok) {
      return withDeviceCookie(
        NextResponse.json(
          { error: result.error, code: result.code },
          { status: result.status },
        ),
      );
    }

    return withDeviceCookie(NextResponse.json(result.data, { status: 201 }));
  } catch (err) {
    if (err instanceof EvidenceImageInvalidError) {
      return withDeviceCookie(
        NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status },
        ),
      );
    }
    if (err instanceof EvidenceProcessingUnavailableError) {
      return withDeviceCookie(
        NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status },
        ),
      );
    }
    console.error(err);
    return withDeviceCookie(
      NextResponse.json(
        {
          error:
            "Gagal menyimpan progres proyek.",
        },
        { status: 500 },
      ),
    );
  }
}
