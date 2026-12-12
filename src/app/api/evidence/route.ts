import { NextResponse } from "next/server";
import { requireVerifiedSession } from "@/lib/auth";
import { detectImageFormat, validateEvidencePath } from "@/lib/server-image";
import { canAccessHiddenEvidenceVillages } from "@/lib/store";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getStorageBucketName } from "@/lib/supabase/storage";
import type { ModerationStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;

function notFoundResponse(): NextResponse {
  return NextResponse.json(
    { error: "Bukti foto tidak ditemukan." },
    { status: 404, headers: NO_STORE_HEADERS },
  );
}

interface VerificationModerationRow {
  readonly id: string;
  readonly project_id: string;
  readonly moderation: ModerationStatus;
}

interface ResponsePhotoRow {
  readonly id: string;
}

function escapeSqlLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function buildEvidenceOrFilter(
  column: "photo_url" | "detail_photo_url",
  candidates: readonly string[],
  legacyLikePatterns: readonly string[],
): string {
  const quotedIn = candidates
    .map((candidate) => `"${candidate.replace(/"/g, '\\"')}"`)
    .join(",");
  const likeClauses = legacyLikePatterns.map(
    (pattern) => `${column}.like."${pattern.replace(/"/g, '\\"')}"`,
  );
  return [`${column}.in.(${quotedIn})`, ...likeClauses].join(",");
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const objectPath = validateEvidencePath(url.searchParams.get("path"));
  if (!objectPath) {
    return NextResponse.json(
      { error: "Path bukti foto tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const bucket = getStorageBucketName();
  const legacyPublicSuffix = `/storage/v1/object/public/${bucket}/${objectPath}`;
  const configuredOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(
    /\/+$/,
    "",
  );
  const candidates = [
    `/api/evidence?path=${encodeURIComponent(objectPath)}`,
    `/api/evidence?path=${objectPath}`,
    objectPath,
    ...(configuredOrigin ? [`${configuredOrigin}${legacyPublicSuffix}`] : []),
  ];
  const escapedLegacySuffix = escapeSqlLikePattern(legacyPublicSuffix);
  const legacyLikePatterns = [
    `https://%${escapedLegacySuffix}`,
    `http://%${escapedLegacySuffix}`,
  ];

  const admin = getSupabaseAdmin();

  const [progressRes, verPhotoRes, verDetailRes, responseRes] = await Promise.all([
    admin
      .from("progress_updates")
      .select("id")
      .or(buildEvidenceOrFilter("photo_url", candidates, legacyLikePatterns))
      .limit(1),
    admin
      .from("verifications")
      .select("id, project_id, moderation")
      .or(buildEvidenceOrFilter("photo_url", candidates, legacyLikePatterns)),
    admin
      .from("verifications")
      .select("id, project_id, moderation")
      .or(
        buildEvidenceOrFilter(
          "detail_photo_url",
          candidates,
          legacyLikePatterns,
        ),
      ),
    admin
      .from("responses")
      .select("id")
      .or(buildEvidenceOrFilter("photo_url", candidates, legacyLikePatterns))
      .limit(1),
  ]);

  if (
    progressRes.error ||
    verPhotoRes.error ||
    verDetailRes.error ||
    responseRes.error
  ) {
    console.error("GET /api/evidence lookup error", {
      progressError: progressRes.error?.message,
      verPhotoError: verPhotoRes.error?.message,
      verDetailError: verDetailRes.error?.message,
      responseError: responseRes.error?.message,
    });
    return NextResponse.json(
      { error: "Gagal memeriksa izin akses bukti foto." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const matchedVerifications = [
    ...((verPhotoRes.data ?? []) as VerificationModerationRow[]),
    ...((verDetailRes.data ?? []) as VerificationModerationRow[]),
  ];
  const hasProgressMatch = (progressRes.data ?? []).length > 0;
  const hasResponseMatch =
    ((responseRes.data ?? []) as ResponsePhotoRow[]).length > 0;

  if (
    matchedVerifications.length === 0 &&
    !hasProgressMatch &&
    !hasResponseMatch
  ) {
    return notFoundResponse();
  }

  const hiddenVerifications = matchedVerifications.filter(
    (row) => row.moderation === "disembunyikan",
  );
  const hasHiddenVerification = hiddenVerifications.length > 0;

  if (hasHiddenVerification) {
    const session = await requireVerifiedSession();
    if (!session.ok) {
      if (session.status === 503) {
        return NextResponse.json(
          { error: session.error, code: session.code },
          { status: 503, headers: NO_STORE_HEADERS },
        );
      }
      return notFoundResponse();
    }
    if (session.user.role !== "admin") {
      return notFoundResponse();
    }

    const hiddenProjectIds = Array.from(
      new Set(hiddenVerifications.map((row) => row.project_id).filter(Boolean)),
    );
    if (hiddenProjectIds.length === 0) {
      return notFoundResponse();
    }

    const { data: projectRows, error: projectErr } = await admin
      .from("projects")
      .select("id, village_id")
      .in("id", hiddenProjectIds);

    if (projectErr) {
      console.error("GET /api/evidence project scope lookup error", {
        code: projectErr.code,
      });
      return NextResponse.json(
        { error: "Gagal memeriksa izin akses bukti foto." },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const typedProjects = (projectRows ?? []) as readonly {
      readonly id: string;
      readonly village_id: string;
    }[];
    if (typedProjects.length !== hiddenProjectIds.length) {
      return notFoundResponse();
    }

    const hiddenVillageIds = Array.from(
      new Set(typedProjects.map((row) => row.village_id).filter(Boolean)),
    );
    if (hiddenVillageIds.length === 0) {
      return notFoundResponse();
    }

    const { data: villageRows, error: villageErr } = await admin
      .from("villages")
      .select("id, is_demo")
      .in("id", hiddenVillageIds);

    if (villageErr) {
      console.error("GET /api/evidence village scope lookup error", {
        code: villageErr.code,
      });
      return NextResponse.json(
        { error: "Gagal memeriksa izin akses bukti foto." },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const hiddenVillages = (villageRows ?? []) as readonly {
      readonly id: string;
      readonly is_demo: boolean;
    }[];
    if (
      hiddenVillages.length !== hiddenVillageIds.length ||
      !canAccessHiddenEvidenceVillages(session.user, hiddenVillages)
    ) {
      return notFoundResponse();
    }
  }

  const { data: fileBlob, error: downloadError } = await admin.storage
    .from(bucket)
    .download(objectPath);

  if (downloadError || !fileBlob) {
    return notFoundResponse();
  }

  const bytes = Buffer.from(await fileBlob.arrayBuffer());
  const detected = detectImageFormat(bytes);
  if (!detected) {
    return NextResponse.json(
      { error: "Format berkas bukti tidak valid." },
      { status: 415, headers: NO_STORE_HEADERS },
    );
  }

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": detected.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
