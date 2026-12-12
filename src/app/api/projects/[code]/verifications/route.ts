import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import {
  attachDeviceCookie,
  consumeDeviceUploadQuota,
} from "@/lib/rate-limit";
import { verificationSubmitSchema } from "@/lib/schemas";
import { submitCitizenVerification } from "@/lib/store";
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

  if (user.role !== "warga" && user.role !== "warga_baru") {
    return NextResponse.json(
      {
        error: "Penilaian lapangan hanya untuk akun warga. Petugas desa memakai hak jawab.",
        code: "ROLE_FORBIDDEN",
      },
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

  const quota = await consumeDeviceUploadQuota({
    request,
    endpoint: "verifications",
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
            "Batas unggahan bukti dari perangkat ini tercapai. Tunggu beberapa saat sebelum mengirim laporan baru.",
          code: "DEVICE_RATE_LIMIT",
        },
        { status: 429 },
      ),
    );
  }

  try {
    const result = await submitCitizenVerification({
      projectCode: code,
      user,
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
            "Gagal menyimpan laporan verifikasi lapangan.",
        },
        { status: 500 },
      ),
    );
  }
}
