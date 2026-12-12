import crypto from "node:crypto";
import {
  computeServerContentHash,
  computeServerPhotoHash,
  decodeAndComputeServerDHash,
  detectImageFormat,
  stripImageMetadata,
  type ServerImageDecodeResult,
} from "../server-image";
import { getSupabaseAdmin } from "./admin";

const DEFAULT_STORAGE_BUCKET = "evidence-photos";
const STORAGE_PREFIXES = ["progress", "verifications", "responses"] as const;

export type EvidenceFolder = (typeof STORAGE_PREFIXES)[number];

export class EvidenceImageInvalidError extends Error {
  readonly status = 400;
  readonly code = "INVALID_EVIDENCE_IMAGE";

  constructor(
    message = "Isi berkas foto tidak valid atau gagal didekode sebagai gambar JPEG, PNG, atau WebP.",
  ) {
    super(message);
    this.name = "EvidenceImageInvalidError";
  }
}

export class EvidenceProcessingUnavailableError extends Error {
  readonly status = 503;
  readonly code = "IMAGE_PROCESSOR_UNAVAILABLE";

  constructor(
    message = "Layanan pemroses gambar server sedang tidak tersedia. Coba lagi beberapa saat.",
  ) {
    super(message);
    this.name = "EvidenceProcessingUnavailableError";
  }
}

export interface ParsedImageData {
  readonly buffer: Buffer;
  readonly contentType: string;
  readonly extension: string;
}

export interface UploadEvidenceResult {
  readonly publicUrl: string;
  readonly storagePath: string | null;
  readonly photoHash: string;
  readonly contentHash: string;
  readonly perceptualDHash: string | null;
}

export interface StorageBucketClient {
  upload(
    path: string,
    fileBody: Buffer,
    options: { readonly contentType: string; readonly upsert: boolean },
  ): Promise<{ readonly error: { readonly message: string } | null }>;
  remove(
    paths: string[],
  ): Promise<{ readonly error: { readonly message: string } | null }>;
}

export interface UploadEvidenceOptions {
  readonly allowSeedReference?: boolean;
  readonly storageBucketClient?: StorageBucketClient;
  readonly decodeImage?: (buffer: Buffer) => Promise<ServerImageDecodeResult>;
}

interface ResolvedUploadPayload {
  readonly buffer: Buffer;
  readonly declaredContentType: string | null;
}

export function getStorageBucketName(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_STORAGE_BUCKET;
}

/**
 * Memvalidasi dan mengekstrak Data URL gambar base64 menjadi Buffer biner.
 */
export function parseImageDataUrl(dataUrl: string): ParsedImageData | null {
  const trimmed = dataUrl.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    trimmed,
  );
  if (!match) {
    return null;
  }

  const rawMime = (match[1] ?? "image/jpeg").toLowerCase();
  const contentType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const extension =
    contentType === "image/png"
      ? "png"
      : contentType === "image/webp"
        ? "webp"
        : "jpg";
  const base64Body = match[2] ?? "";
  if (!base64Body) {
    return null;
  }

  return {
    buffer: Buffer.from(base64Body, "base64"),
    contentType,
    extension,
  };
}

function isStaticOrExternalUrl(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  );
}

function normalizeDeclaredMime(mime: string | undefined): string | null {
  if (!mime) {
    return null;
  }
  const normalized = mime.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  return normalized === "image/jpg" ? "image/jpeg" : normalized;
}

async function resolveUploadPayload(
  input: string | File | Buffer,
): Promise<ResolvedUploadPayload> {
  if (typeof input === "string") {
    const parsed = parseImageDataUrl(input);
    if (!parsed) {
      throw new EvidenceImageInvalidError(
        "Format foto tidak didukung. Gunakan kamera JPEG/PNG/WebP yang valid.",
      );
    }
    return {
      buffer: parsed.buffer,
      declaredContentType: parsed.contentType,
    };
  }

  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      declaredContentType: null,
    };
  }

  const arrayBuffer = await input.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    declaredContentType: normalizeDeclaredMime(input.type),
  };
}

/**
 * Mengunggah foto bukti lapangan ke bucket privat Supabase Storage setelah memvalidasi
 * magic bytes, mendekode citra secara penuh di server, menghapus metadata EXIF/teks,
 * dan menghitung sidik hash server.
 * URL statis/eksternal (`/images/...` atau `http(s)://...`) ditolak kecuali
 * `allowSeedReference === true`.
 */
export async function uploadEvidencePhoto(
  params: {
    readonly input: string | File | Buffer;
    readonly folder: EvidenceFolder;
    readonly projectCode: string;
    readonly allowSeedReference?: boolean;
  },
  options?: UploadEvidenceOptions,
): Promise<UploadEvidenceResult> {
  const allowSeedReference =
    options?.allowSeedReference ?? params.allowSeedReference ?? false;

  if (typeof params.input === "string" && isStaticOrExternalUrl(params.input)) {
    if (!allowSeedReference) {
      throw new Error(
        "Referensi gambar statis atau eksternal tidak diizinkan untuk unggahan bukti.",
      );
    }
    const normalizedUrl = params.input.trim();
    const urlBuffer = Buffer.from(normalizedUrl, "utf8");
    return {
      publicUrl: normalizedUrl,
      storagePath: null,
      photoHash: computeServerPhotoHash(urlBuffer),
      contentHash: computeServerContentHash(urlBuffer),
      perceptualDHash: null,
    };
  }

  const payload = await resolveUploadPayload(params.input);
  const detected = detectImageFormat(payload.buffer);
  if (!detected) {
    throw new EvidenceImageInvalidError(
      "Isi berkas foto tidak valid atau bukan gambar JPEG, PNG, atau WebP.",
    );
  }
  if (
    payload.declaredContentType !== null &&
    payload.declaredContentType !== detected.mime
  ) {
    throw new EvidenceImageInvalidError(
      "Tipe MIME foto tidak sesuai dengan isi berkas gambar sebenarnya.",
    );
  }

  const cleanBuffer = stripImageMetadata(payload.buffer, detected.mime);
  const decodeFn = options?.decodeImage ?? decodeAndComputeServerDHash;
  const decodeRes = await decodeFn(cleanBuffer);
  if (!decodeRes.ok) {
    if (decodeRes.reason === "decoder_unavailable") {
      throw new EvidenceProcessingUnavailableError(decodeRes.message);
    }
    throw new EvidenceImageInvalidError(decodeRes.message);
  }

  const photoHash = computeServerPhotoHash(cleanBuffer);
  const contentHash = computeServerContentHash(cleanBuffer);
  const perceptualDHash = decodeRes.dhash;

  const bucket = getStorageBucketName();
  const safeCode = params.projectCode.toLowerCase().replace(/[^a-z0-9-_]/g, "");
  const storagePath = `${params.folder}/${safeCode}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${detected.extension}`;

  const bucketClient: StorageBucketClient =
    options?.storageBucketClient ?? getSupabaseAdmin().storage.from(bucket);

  const { error: uploadError } = await bucketClient.upload(
    storagePath,
    cleanBuffer,
    {
      contentType: detected.mime,
      upsert: false,
    },
  );

  if (uploadError) {
    throw new Error(
      `Gagal mengunggah foto ke Supabase Storage (${bucket}): ${uploadError.message}`,
    );
  }

  return {
    publicUrl: `/api/evidence?path=${encodeURIComponent(storagePath)}`,
    storagePath,
    photoHash,
    contentHash,
    perceptualDHash,
  };
}

/**
 * Menghapus daftar path objek di bucket Storage untuk pembersihan rollback
 * apabila unggahan lanjutan atau penyimpanan baris database gagal.
 */
export async function deleteUploadedStoragePaths(
  paths: readonly string[],
  options?: { readonly storageBucketClient?: StorageBucketClient },
): Promise<void> {
  const targets = paths.map((p) => p.trim()).filter((p) => p.length > 0);
  if (targets.length === 0) {
    return;
  }

  try {
    const bucketClient: StorageBucketClient =
      options?.storageBucketClient ??
      getSupabaseAdmin().storage.from(getStorageBucketName());
    await bucketClient.remove(targets);
  } catch {
    // Pembersihan bersifat best-effort agar tidak menutupi galat transaksi utama
  }
}

/**
 * Menghapus berkas foto unggahan baru di Storage saat reset data demo.
 * Bersifat best-effort agar tidak menggagalkan reset database bila bucket kosong.
 */
export async function clearUploadedStorageFiles(): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const bucket = getStorageBucketName();
    const pathsToDelete: string[] = [];

    for (const prefix of STORAGE_PREFIXES) {
      const { data: folders } = await supabase.storage
        .from(bucket)
        .list(prefix, { limit: 100 });
      if (!folders || folders.length === 0) {
        continue;
      }

      for (const item of folders) {
        if (item.id === null) {
          const subPrefix = `${prefix}/${item.name}`;
          const { data: files } = await supabase.storage
            .from(bucket)
            .list(subPrefix, { limit: 200 });
          if (files) {
            for (const file of files) {
              if (file.name) {
                pathsToDelete.push(`${subPrefix}/${file.name}`);
              }
            }
          }
        } else if (item.name) {
          pathsToDelete.push(`${prefix}/${item.name}`);
        }
      }
    }

    if (pathsToDelete.length > 0) {
      await supabase.storage.from(bucket).remove(pathsToDelete);
    }
  } catch {
    // Best-effort cleanup saat reset demo
  }
}
