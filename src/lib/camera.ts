"use client";

import {
  applyFullBodyBlackout,
  PRIVACY_BLACKOUT_HEX,
} from "./person-privacy";
import type { ManualBlackoutStroke } from "./privacy-mask-math";

export type { ManualBlackoutPoint, ManualBlackoutStroke } from "./privacy-mask-math";

export type PrivacyMaskMethod =
  | "ai_full_body"
  | "native_detector"
  | "manual_only"
  | "unavailable"
  | "off";

export interface FaceBlurResult {
  readonly facesBlurred: number;
  readonly faceFallback?: boolean;
  readonly peopleRegions: number;
  readonly facesDetected: number;
  readonly coveragePct: number;
  readonly manualStrokes: number;
  readonly method: PrivacyMaskMethod;
}

export interface CapturedFieldPhoto {
  readonly dataUrl: string;
  readonly baseDataUrl: string;
  readonly watermarkText: string;
  readonly photoHash: string;
  readonly originalHash: string;
  readonly width: number;
  readonly height: number;
  readonly sizeKb: number;
  readonly faceBlur: FaceBlurResult;
  readonly manualStrokes?: readonly ManualBlackoutStroke[];
}

export function hasPrivacyMask({ faceBlur }: Pick<CapturedFieldPhoto, "faceBlur">) {
  return faceBlur.facesBlurred > 0 || faceBlur.manualStrokes > 0;
}

export interface AttachedResponsePhoto {
  readonly dataUrl: string;
  readonly baseDataUrl: string;
  readonly width: number;
  readonly height: number;
  readonly sizeKb: number;
  readonly faceBlur: FaceBlurResult;
  readonly manualStrokes?: readonly ManualBlackoutStroke[];
}

export function computeCanvasDHash(sourceCanvas: HTMLCanvasElement): string {
  const sample = document.createElement("canvas");
  sample.width = 9;
  sample.height = 8;
  const ctx = sample.getContext("2d");
  if (!ctx) {
    return "0000000000000000";
  }
  ctx.drawImage(sourceCanvas, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);

  const luma = (x: number, y: number): number => {
    const offset = (y * 9 + x) * 4;
    const r = data[offset] ?? 0;
    const g = data[offset + 1] ?? 0;
    const b = data[offset + 2] ?? 0;
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };

  let bits = "";
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      bits += luma(x, y) > luma(x + 1, y) ? "1" : "0";
    }
  }

  let hex = "";
  for (let i = 0; i < 64; i += 4) {
    hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export async function applyClientFacePrivacyBlur(
  canvas: HTMLCanvasElement,
  enabled: boolean,
): Promise<FaceBlurResult> {
  if (!enabled) {
    return {
      facesBlurred: 0,
      peopleRegions: 0,
      facesDetected: 0,
      coveragePct: 0,
      manualStrokes: 0,
      method: "off",
    };
  }

  const outcome = await applyFullBodyBlackout(canvas);
  if (outcome.coveragePct >= 97) {
    throw new Error("Sensor menutupi hampir seluruh foto. Ambil ulang dari jarak lebih jauh agar proyek terlihat.");
  }
  const totalRegions = Math.max(outcome.peopleRegions, outcome.facesDetected);
  return {
    facesBlurred: totalRegions,
    peopleRegions: outcome.peopleRegions,
    facesDetected: outcome.facesDetected,
    coveragePct: outcome.coveragePct,
    manualStrokes: 0,
    method: outcome.method,
    faceFallback: outcome.faceFallback,
  };
}

export function formatFieldWatermarkText(params: {
  readonly projectCode: string;
  readonly distanceLabel: string;
  readonly coordinates?: { readonly lat: number; readonly lng: number };
  readonly timestampLabel?: string;
}): string {
  const ts = params.timestampLabel ?? new Date().toLocaleString("id-ID");
  if (params.coordinates) {
    const latStr = params.coordinates.lat.toFixed(5);
    const lngStr = params.coordinates.lng.toFixed(5);
    return `JejakDana | ${params.projectCode} | ${latStr}, ${lngStr} (${params.distanceLabel}) | ${ts}`;
  }
  return `JejakDana | ${params.projectCode} | ${params.distanceLabel} | ${ts}`;
}

export function drawFieldWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stampText: string,
): void {
  const stampHeight = Math.max(38, Math.round(height * 0.08));
  ctx.fillStyle = "rgba(11, 31, 59, 0.78)";
  ctx.fillRect(0, height - stampHeight, width, stampHeight);
  ctx.fillStyle = "#F9F9F5";

  const padX = 16;
  const maxTextWidth = Math.max(100, width - padX * 2);
  let fontSize = Math.max(13, Math.round(stampHeight * 0.38));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  while (fontSize > 11 && ctx.measureText(stampText).width > maxTextWidth) {
    fontSize -= 1;
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.textBaseline = "middle";
  ctx.fillText(
    stampText,
    padX,
    height - Math.round(stampHeight / 2),
    maxTextWidth,
  );
}

function encodeCompressedJpeg(
  canvas: HTMLCanvasElement,
  maxBytes = 480_000,
  minQuality = 0.45,
): { readonly dataUrl: string; readonly sizeKb: number } {
  let quality = 0.84;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length * 0.75 > maxBytes && quality > minQuality) {
    quality = Math.max(minQuality, quality - 0.1);
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (quality === minQuality) {
      break;
    }
  }
  return {
    dataUrl,
    sizeKb: Math.round((dataUrl.length * 0.75) / 1024),
  };
}

export function paintManualStrokesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly ManualBlackoutStroke[],
): void {
  if (strokes.length === 0) {
    return;
  }

  const baseSide = Math.max(width, height);
  ctx.save();
  ctx.fillStyle = PRIVACY_BLACKOUT_HEX;
  ctx.strokeStyle = PRIVACY_BLACKOUT_HEX;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const stroke of strokes) {
    if (stroke.points.length === 0) {
      continue;
    }
    const radiusPx = Math.max(2, stroke.radiusRatio * baseSide);
    if (stroke.points.length === 1) {
      const pt = stroke.points[0]!;
      ctx.beginPath();
      ctx.arc(pt.x * width, pt.y * height, radiusPx, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.lineWidth = radiusPx * 2;
    ctx.beginPath();
    const first = stroke.points[0]!;
    ctx.moveTo(first.x * width, first.y * height);
    for (let i = 1; i < stroke.points.length; i += 1) {
      const pt = stroke.points[i]!;
      ctx.lineTo(pt.x * width, pt.y * height);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function computeCanvasDarkBlackoutPct(canvas: HTMLCanvasElement): number {
  const sample = document.createElement("canvas");
  sample.width = 96;
  sample.height = Math.max(54, Math.round((canvas.height / canvas.width) * 96));
  const sCtx = sample.getContext("2d");
  if (!sCtx) {
    return 0;
  }
  sCtx.drawImage(canvas, 0, 0, sample.width, sample.height);
  const { data } = sCtx.getImageData(0, 0, sample.width, sample.height);
  let darkPixels = 0;
  const total = sample.width * sample.height;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i] ?? 255) <= 18 && (data[i + 1] ?? 255) <= 20 && (data[i + 2] ?? 255) <= 26) {
      darkPixels += 1;
    }
  }
  return Math.round((darkPixels / Math.max(1, total)) * 1000) / 10;
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Gagal memuat gambar untuk pemrosesan sensor privasi."));
    img.src = src;
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          "Berkas gambar tidak dapat dibaca. Pilih foto JPG, PNG, atau WebP yang valid.",
        ),
      );
    };
    img.src = objectUrl;
  });
}

export async function processFieldPhotoFromSource(params: {
  readonly source: HTMLVideoElement | HTMLImageElement;
  readonly projectCode: string;
  readonly distanceLabel: string;
  readonly faceBlurEnabled: boolean;
  readonly overrideHash?: string;
  readonly coordinates?: { readonly lat: number; readonly lng: number };
  readonly cropRegion?: {
    readonly sx: number;
    readonly sy: number;
    readonly sw: number;
    readonly sh: number;
  };
}): Promise<CapturedFieldPhoto> {
  const srcW =
    params.source instanceof HTMLVideoElement
      ? params.source.videoWidth || 1280
      : params.source.naturalWidth || 1280;
  const srcH =
    params.source instanceof HTMLVideoElement
      ? params.source.videoHeight || 720
      : params.source.naturalHeight || 720;

  const crop = params.cropRegion;
  const cropX = crop ? Math.max(0, Math.round(crop.sx * srcW)) : 0;
  const cropY = crop ? Math.max(0, Math.round(crop.sy * srcH)) : 0;
  const cropW = crop
    ? Math.max(1, Math.min(srcW - cropX, Math.round(crop.sw * srcW)))
    : srcW;
  const cropH = crop
    ? Math.max(1, Math.min(srcH - cropY, Math.round(crop.sh * srcH)))
    : srcH;

  const maxSide = 1280;
  const ratio = Math.min(1, maxSide / Math.max(cropW, cropH));
  const width = Math.max(320, Math.round(cropW * ratio));
  const height = Math.max(240, Math.round(cropH * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Kanvas kamera tidak tersedia di perangkat ini.");
  }

  ctx.drawImage(params.source, cropX, cropY, cropW, cropH, 0, 0, width, height);

  const originalHash = params.overrideHash ?? computeCanvasDHash(canvas);

  const faceBlur = await applyClientFacePrivacyBlur(
    canvas,
    params.faceBlurEnabled,
  );

  // Simpan kanvas bersih (sudah disensor otomatis, sebelum cap waktu) agar kuas manual tidak menimpa watermark.
  const baseDataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const photoHash = params.overrideHash ?? computeCanvasDHash(canvas);

  const stampText = formatFieldWatermarkText({
    projectCode: params.projectCode,
    distanceLabel: params.distanceLabel,
    coordinates: params.coordinates,
  });
  drawFieldWatermark(ctx, width, height, stampText);

  const encoded = encodeCompressedJpeg(canvas, 480_000, 0.45);

  return {
    dataUrl: encoded.dataUrl,
    baseDataUrl,
    watermarkText: stampText,
    photoHash,
    originalHash,
    width,
    height,
    sizeKb: encoded.sizeKb,
    faceBlur,
    manualStrokes: [],
  };
}

export async function applyManualBlackoutToPhoto(
  photo: CapturedFieldPhoto,
  strokes: readonly ManualBlackoutStroke[],
): Promise<CapturedFieldPhoto> {
  const baseImg = await loadImageFromUrl(photo.baseDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Kanvas sensor manual tidak tersedia di perangkat ini.");
  }

  ctx.drawImage(baseImg, 0, 0, photo.width, photo.height);
  paintManualStrokesOnCanvas(ctx, photo.width, photo.height, strokes);

  const photoHash =
    strokes.length === 0
      ? photo.originalHash === photo.photoHash
        ? photo.photoHash
        : computeCanvasDHash(canvas)
      : computeCanvasDHash(canvas);
  const coveragePct =
    strokes.length === 0
      ? photo.faceBlur.coveragePct
      : computeCanvasDarkBlackoutPct(canvas);

  drawFieldWatermark(ctx, photo.width, photo.height, photo.watermarkText);
  const encoded = encodeCompressedJpeg(canvas, 480_000, 0.45);

  const autoRegions = Math.max(
    photo.faceBlur.peopleRegions,
    photo.faceBlur.facesDetected,
  );
  const nextMethod: PrivacyMaskMethod =
    photo.faceBlur.method === "off" && strokes.length > 0
      ? "manual_only"
      : photo.faceBlur.method === "manual_only" && strokes.length === 0
        ? "off"
        : photo.faceBlur.method;

  return {
    ...photo,
    dataUrl: encoded.dataUrl,
    photoHash,
    sizeKb: encoded.sizeKb,
    manualStrokes: strokes,
    faceBlur: {
      ...photo.faceBlur,
      method: nextMethod,
      manualStrokes: strokes.length,
      facesBlurred: autoRegions + strokes.length,
      coveragePct,
    },
  };
}

export async function compressOfficialResponsePhoto(
  source: HTMLVideoElement | HTMLImageElement | File,
  options?: { readonly privacyMaskEnabled?: boolean },
): Promise<AttachedResponsePhoto> {
  const resolvedSource =
    source instanceof File ? await loadImageFromFile(source) : source;

  const srcW =
    resolvedSource instanceof HTMLVideoElement
      ? resolvedSource.videoWidth || 1280
      : resolvedSource.naturalWidth || 1280;
  const srcH =
    resolvedSource instanceof HTMLVideoElement
      ? resolvedSource.videoHeight || 720
      : resolvedSource.naturalHeight || 720;

  const maxSide = 1280;
  const ratio = Math.min(1, maxSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * ratio));
  const height = Math.max(1, Math.round(srcH * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Kanvas kamera tidak tersedia di perangkat ini.");
  }

  ctx.drawImage(resolvedSource, 0, 0, width, height);

  const privacyEnabled = options?.privacyMaskEnabled ?? true;
  const faceBlur = await applyClientFacePrivacyBlur(canvas, privacyEnabled);
  const baseDataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const encoded = encodeCompressedJpeg(canvas, 480_000, 0.25);

  return {
    dataUrl: encoded.dataUrl,
    baseDataUrl,
    width,
    height,
    sizeKb: encoded.sizeKb,
    faceBlur,
    manualStrokes: [],
  };
}

export async function applyManualBlackoutToResponsePhoto(
  photo: AttachedResponsePhoto,
  strokes: readonly ManualBlackoutStroke[],
): Promise<AttachedResponsePhoto> {
  const baseImg = await loadImageFromUrl(photo.baseDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Kanvas sensor manual tidak tersedia di perangkat ini.");
  }

  ctx.drawImage(baseImg, 0, 0, photo.width, photo.height);
  paintManualStrokesOnCanvas(ctx, photo.width, photo.height, strokes);

  const coveragePct =
    strokes.length === 0
      ? photo.faceBlur.coveragePct
      : computeCanvasDarkBlackoutPct(canvas);
  const encoded = encodeCompressedJpeg(canvas, 480_000, 0.25);
  const autoRegions = Math.max(
    photo.faceBlur.peopleRegions,
    photo.faceBlur.facesDetected,
  );
  const nextMethod: PrivacyMaskMethod =
    photo.faceBlur.method === "off" && strokes.length > 0
      ? "manual_only"
      : photo.faceBlur.method === "manual_only" && strokes.length === 0
        ? "off"
        : photo.faceBlur.method;

  return {
    ...photo,
    dataUrl: encoded.dataUrl,
    sizeKb: encoded.sizeKb,
    manualStrokes: strokes,
    faceBlur: {
      ...photo.faceBlur,
      method: nextMethod,
      manualStrokes: strokes.length,
      facesBlurred: autoRegions + strokes.length,
      coveragePct,
    },
  };
}
