import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import {
  attachDeviceCookie,
  consumeDeviceUploadQuota,
} from "@/lib/rate-limit";
import { officialResponseSchema } from "@/lib/schemas";
import { addOfficialResponse } from "@/lib/store";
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
        error: "Hak jawab resmi hanya dapat diterbitkan oleh akun perangkat desa",
        code: "ROLE_FORBIDDEN",
      },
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

  let newDeviceCookieId: string | null = null;
  if (parsed.data.photoDataUrl) {
    const quota = await consumeDeviceUploadQuota({
      request,
      endpoint: "responses",
    });
    newDeviceCookieId = quota.newCookieId;
    if (quota.unavailable) {
      return attachDeviceCookie(
        NextResponse.json(
          {
            error: "Layanan pembatas unggahan sedang tidak tersedia. Coba lagi beberapa saat.",
            code: "RATE_LIMIT_UNAVAILABLE",
          },
          { status: 503 },
        ),
        request,
        newDeviceCookieId,
      );
    }
    if (!quota.allowed) {
      return attachDeviceCookie(
        NextResponse.json(
          {
            error:
              "Batas unggahan foto dari perangkat ini tercapai. Tunggu beberapa saat sebelum mencoba lagi.",
            code: "DEVICE_RATE_LIMIT",
          },
          { status: 429 },
        ),
        request,
        newDeviceCookieId,
      );
    }
  }

  const withDeviceCookie = <T extends NextResponse>(response: T): T =>
    attachDeviceCookie(response, request, newDeviceCookieId);

  try {
    const result = await addOfficialResponse({
      projectCode: code,
      uploadedBy: user,
      authorName: user.name.split(" (")[0] || "Perangkat Desa",
      findingId: parsed.data.findingId,
      message: parsed.data.message,
      photoDataUrl: parsed.data.photoDataUrl,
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
            "Gagal menyimpan hak jawab resmi.",
        },
        { status: 500 },
      ),
    );
  }
}
