import crypto from "node:crypto";
import { getSupabaseAdmin } from "./admin";

const DEFAULT_STORAGE_BUCKET = "evidence-photos";
const STORAGE_PREFIXES = ["progress", "verifications", "responses"] as const;

export type EvidenceFolder = (typeof STORAGE_PREFIXES)[number];

export interface ParsedImageData {
  readonly buffer: Buffer;
  readonly contentType: string;
  readonly extension: string;
}

export interface UploadEvidenceResult {
  readonly publicUrl: string;
  readonly storagePath: string | null;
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

async function resolveUploadPayload(
  input: string | File | Buffer,
): Promise<ParsedImageData> {
  if (typeof input === "string") {
    const parsed = parseImageDataUrl(input);
    if (!parsed) {
      throw new Error(
        "Format foto tidak didukung. Gunakan kamera JPEG/PNG/WebP yang valid.",
      );
    }
    return parsed;
  }

  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      contentType: "image/jpeg",
      extension: "jpg",
    };
  }

  const arrayBuffer = await input.arrayBuffer();
  const contentType = input.type || "image/jpeg";
  const extension =
    contentType === "image/png"
      ? "png"
      : contentType === "image/webp"
        ? "webp"
        : "jpg";

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType,
    extension,
  };
}

/**
 * Mengunggah foto bukti lapangan ke bucket Supabase Storage dan mengembalikan public URL.
 * Jika input berupa URL aset statis seed (`/images/...` atau `http(s)://...`), langsung dikembalikan.
 */
export async function uploadEvidencePhoto(params: {
  readonly input: string | File | Buffer;
  readonly folder: EvidenceFolder;
  readonly projectCode: string;
}): Promise<UploadEvidenceResult> {
  if (typeof params.input === "string" && isStaticOrExternalUrl(params.input)) {
    return {
      publicUrl: params.input.trim(),
      storagePath: null,
    };
  }

  const payload = await resolveUploadPayload(params.input);
  const bucket = getStorageBucketName();
  const safeCode = params.projectCode.toLowerCase().replace(/[^a-z0-9-_]/g, "");
  const storagePath = `${params.folder}/${safeCode}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${payload.extension}`;

  const supabase = getSupabaseAdmin();
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, payload.buffer, {
      contentType: payload.contentType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      `Gagal mengunggah foto ke Supabase Storage (${bucket}): ${uploadError.message}`,
    );
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
  return {
    publicUrl: data.publicUrl,
    storagePath,
  };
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
