import crypto from "node:crypto";
import { isValidPerceptualDHash } from "./types";

export { isValidPerceptualDHash };

export type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";
export type SupportedImageExtension = "jpg" | "png" | "webp";

export interface DetectedImageFormat {
  readonly mime: SupportedImageMime;
  readonly extension: SupportedImageExtension;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const STRIPPED_PNG_CHUNKS = new Set(["eXIf", "tEXt", "iTXt", "zTXt"]);
const STRIPPED_WEBP_CHUNKS = new Set(["EXIF", "XMP "]);

/**
 * Memeriksa magic bytes aktual pada buffer untuk memastikan berkas benar-benar
 * JPEG, PNG, atau WebP yang valid.
 */
export function detectImageFormat(
  buffer: Uint8Array,
): DetectedImageFormat | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: "image/jpeg", extension: "jpg" };
  }

  if (
    buffer.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((byte, idx) => buffer[idx] === byte)
  ) {
    return { mime: "image/png", extension: "png" };
  }

  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mime: "image/webp", extension: "webp" };
  }

  return null;
}

function stripJpegMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer;
  }

  const chunks: Buffer[] = [buffer.subarray(0, 2)];
  let pos = 2;

  while (pos < buffer.length) {
    if (buffer[pos] !== 0xff) {
      chunks.push(buffer.subarray(pos));
      break;
    }

    while (pos < buffer.length && buffer[pos] === 0xff) {
      pos += 1;
    }
    if (pos >= buffer.length) {
      break;
    }

    const marker = buffer[pos] ?? 0;
    pos += 1;

    if (marker === 0x00 || marker === 0xd8) {
      continue;
    }
    if (marker === 0xd9) {
      chunks.push(Buffer.from([0xff, 0xd9]));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (marker === 0xda) {
      chunks.push(Buffer.from([0xff, 0xda]), buffer.subarray(pos));
      break;
    }

    if (pos + 2 > buffer.length) {
      chunks.push(Buffer.from([0xff, marker]), buffer.subarray(pos));
      break;
    }

    const segLen = buffer.readUInt16BE(pos);
    if (segLen < 2 || pos + segLen > buffer.length) {
      chunks.push(Buffer.from([0xff, marker]), buffer.subarray(pos));
      break;
    }

    const isMetadataMarker =
      (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadataMarker) {
      chunks.push(
        Buffer.from([0xff, marker]),
        buffer.subarray(pos, pos + segLen),
      );
    }

    pos += segLen;
  }

  return Buffer.concat(chunks);
}

function stripPngMetadata(buffer: Buffer): Buffer {
  if (
    buffer.length < PNG_SIGNATURE.length ||
    !PNG_SIGNATURE.every((byte, idx) => buffer[idx] === byte)
  ) {
    return buffer;
  }

  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const totalLen = 12 + length;

    if (length > 0x7fffffff || offset + totalLen > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }

    if (!STRIPPED_PNG_CHUNKS.has(type)) {
      chunks.push(buffer.subarray(offset, offset + totalLen));
    }

    offset += totalLen;
    if (type === "IEND") {
      break;
    }
  }

  return Buffer.concat(chunks);
}

function stripWebpMetadata(buffer: Buffer): Buffer {
  if (detectImageFormat(buffer)?.mime !== "image/webp") {
    return buffer;
  }

  const bodyChunks: Buffer[] = [];
  let offset = 12;
  let removedAny = false;

  while (offset + 8 <= buffer.length) {
    const fourCc = buffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const paddedSize = chunkSize + (chunkSize % 2);
    const totalLen = 8 + paddedSize;

    if (offset + totalLen > buffer.length) {
      bodyChunks.push(buffer.subarray(offset));
      break;
    }

    if (STRIPPED_WEBP_CHUNKS.has(fourCc)) {
      removedAny = true;
    } else if (fourCc === "VP8X" && chunkSize >= 4) {
      const copy = Buffer.from(buffer.subarray(offset, offset + totalLen));
      copy[8] = (copy[8] ?? 0) & ~0x0c;
      bodyChunks.push(copy);
    } else {
      bodyChunks.push(buffer.subarray(offset, offset + totalLen));
    }

    offset += totalLen;
  }

  if (!removedAny) {
    return buffer;
  }

  const body = Buffer.concat(bodyChunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + body.length, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}

/**
 * Menghapus segmen metadata EXIF/APP1-APP15/COM pada JPEG, chunk teks/EXIF pada PNG,
 * dan chunk EXIF/XMP pada WebP agar foto bukti bebas metadata sensitif.
 */
export function stripImageMetadata(
  buffer: Buffer,
  mime: SupportedImageMime | string,
): Buffer {
  const normalized = mime.trim().toLowerCase();
  if (normalized === "image/jpeg" || normalized === "image/jpg") {
    return stripJpegMetadata(buffer);
  }
  if (normalized === "image/png") {
    return stripPngMetadata(buffer);
  }
  if (normalized === "image/webp") {
    return stripWebpMetadata(buffer);
  }
  return buffer;
}

/**
 * Menghitung sidik hex 64-bit deterministik di server dari byte gambar yang sudah dibersihkan.
 */
export function computeServerPhotoHash(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
}

/**
 * Menghitung hash SHA-256 penuh (64 karakter hex) dari isi berkas gambar yang sudah dibersihkan.
 */
export function computeServerContentHash(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export type ServerImageDecodeResult =
  | {
      readonly ok: true;
      readonly dhash: string;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly ok: false;
      readonly reason: "invalid_image" | "decoder_unavailable";
      readonly message: string;
    };

const INVALID_IMAGE_ERROR_MARKERS = [
  "unsupported",
  "premature",
  "corrupt",
  "truncated",
  "invalid",
  "unexpected end",
  "bad seek",
  "vipsjpeg",
  "vipspng",
  "vipswebp",
  "input buffer",
  "not a",
] as const;

function classifyDecodeError(err: unknown): "invalid_image" | "decoder_unavailable" {
  const message =
    err instanceof Error
      ? `${err.name} ${err.message}`.toLowerCase()
      : String(err).toLowerCase();
  if (INVALID_IMAGE_ERROR_MARKERS.some((marker) => message.includes(marker))) {
    return "invalid_image";
  }
  return "decoder_unavailable";
}

/**
 * Mendekode citra di server dengan `sharp` dan menghitung sidik persepsi visual
 * dHash 64-bit (16 karakter hex huruf kecil) dari gradien horizontal grayscale 9x8.
 * Membedakan kegagalan format/korupsi gambar (`invalid_image`) dari kegagalan
 * layanan/modul pemroses gambar (`decoder_unavailable`).
 */
export async function decodeAndComputeServerDHash(
  buffer: Buffer,
  options?: {
    readonly sharpLoader?: () => Promise<(typeof import("sharp"))["default"]>;
  },
): Promise<ServerImageDecodeResult> {
  if (!buffer || buffer.length < 16 || !detectImageFormat(buffer)) {
    return {
      ok: false,
      reason: "invalid_image",
      message: "Isi berkas gambar tidak valid atau terlalu kecil.",
    };
  }

  let sharpFn: (typeof import("sharp"))["default"];
  try {
    sharpFn = options?.sharpLoader
      ? await options.sharpLoader()
      : (await import("sharp")).default;
  } catch {
    return {
      ok: false,
      reason: "decoder_unavailable",
      message: "Layanan pemroses gambar server sedang tidak tersedia.",
    };
  }

  try {
    const { data, info } = await sharpFn(buffer)
      .rotate()
      .greyscale()
      .resize(9, 8, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const stride = info.channels > 0 ? info.channels : 1;
    if (info.width !== 9 || info.height !== 8 || data.length < 72 * stride) {
      return {
        ok: false,
        reason: "invalid_image",
        message: "Dimensi citra hasil dekode tidak valid.",
      };
    }

    let bits = "";
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const left = data[(y * 9 + x) * stride] ?? 0;
        const right = data[(y * 9 + x + 1) * stride] ?? 0;
        bits += left > right ? "1" : "0";
      }
    }

    let hex = "";
    for (let i = 0; i < 64; i += 4) {
      hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
    }

    return {
      ok: true,
      dhash: hex.toLowerCase(),
      width: info.width,
      height: info.height,
    };
  } catch (err) {
    const reason = classifyDecodeError(err);
    return {
      ok: false,
      reason,
      message:
        reason === "invalid_image"
          ? "Berkas foto bukti rusak atau tidak dapat didekode."
          : "Layanan pemroses gambar server sedang mengalami gangguan.",
    };
  }
}

/**
 * Menghitung sidik persepsi visual dHash 64-bit (16 karakter hex huruf kecil)
 * di server dari citra terdekode menggunakan `sharp` (9x8 grayscale gradien horizontal).
 * Mengembalikan `null` bila input terlalu kecil/stub sintetis atau gagal didekode.
 */
export async function computeServerPerceptualDHash(
  buffer: Buffer,
): Promise<string | null> {
  const res = await decodeAndComputeServerDHash(buffer);
  return res.ok ? res.dhash : null;
}

/**
 * Mengekstrak path objek Storage relatif dari URL `/api/evidence?path=...`
 * setelah memvalidasinya dengan `validateEvidencePath`.
 */
export function extractStoragePathFromEvidenceUrl(
  url: string | null | undefined,
): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.pathname !== "/api/evidence") {
      return null;
    }
    return validateEvidencePath(parsed.searchParams.get("path"));
  } catch {
    return null;
  }
}

/**
 * Memvalidasi path relatif objek bukti agar hanya mengarah ke `progress/`, `verifications/`,
 * atau `responses/` tanpa traversal direktori (`..`) maupun injeksi query/fragmen.
 */
export function validateEvidencePath(rawPath: string | null): string | null {
  if (!rawPath) {
    return null;
  }
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("\\")) {
    return null;
  }
  if (
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    trimmed.includes("&") ||
    trimmed.includes("%") ||
    trimmed.includes("\0")
  ) {
    return null;
  }
  if (!/^(progress|verifications|responses)\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(trimmed)) {
    return null;
  }
  const segments = trimmed.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    return null;
  }
  return trimmed;
}
