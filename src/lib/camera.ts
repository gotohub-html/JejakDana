"use client";

export interface FaceBlurResult {
  readonly facesBlurred: number;
  readonly method: "native_detector" | "privacy_filter" | "off";
}

export interface CapturedFieldPhoto {
  readonly dataUrl: string;
  readonly photoHash: string;
  readonly width: number;
  readonly height: number;
  readonly sizeKb: number;
  readonly faceBlur: FaceBlurResult;
}

interface NativeDetectedFace {
  readonly boundingBox: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

interface NativeFaceDetector {
  detect(source: CanvasImageSource): Promise<readonly NativeDetectedFace[]>;
}

declare global {
  interface Window {
    readonly FaceDetector?: new (opts?: {
      readonly fastMode?: boolean;
      readonly maxDetectedFaces?: number;
    }) => NativeFaceDetector;
  }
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

function blurRegion(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const padX = Math.round(w * 0.12);
  const padY = Math.round(h * 0.15);
  const rx = Math.max(0, Math.round(x - padX));
  const ry = Math.max(0, Math.round(y - padY));
  const rw = Math.min(source.width - rx, Math.round(w + padX * 2));
  const rh = Math.min(source.height - ry, Math.round(h + padY * 2));
  if (rw <= 2 || rh <= 2) {
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, Math.min(rw, rh) * 0.25);
  ctx.clip();
  ctx.filter = "blur(14px)";
  ctx.drawImage(source, rx, ry, rw, rh, rx, ry, rw, rh);
  ctx.filter = "none";
  ctx.fillStyle = "rgba(11, 31, 59, 0.14)";
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();
}

function detectSkinClusters(
  canvas: HTMLCanvasElement,
): readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] {
  const probeW = 80;
  const probeH = Math.max(45, Math.round((canvas.height / canvas.width) * 80));
  const probe = document.createElement("canvas");
  probe.width = probeW;
  probe.height = probeH;
  const pCtx = probe.getContext("2d");
  if (!pCtx) {
    return [];
  }
  pCtx.drawImage(canvas, 0, 0, probeW, probeH);
  const { data } = pCtx.getImageData(0, 0, probeW, probeH);

  const scaleX = canvas.width / probeW;
  const scaleY = canvas.height / probeH;
  const boxes: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[] = [];

  const cellW = 10;
  const cellH = 10;
  for (let cy = 0; cy < Math.floor(probeH * 0.65); cy += cellH) {
    for (let cx = 0; cx < probeW - cellW; cx += cellW) {
      let skinPixels = 0;
      let total = 0;
      for (let y = cy; y < Math.min(cy + cellH, probeH); y += 1) {
        for (let x = cx; x < Math.min(cx + cellW, probeW); x += 1) {
          const i = (y * probeW + x) * 4;
          const r = data[i] ?? 0;
          const g = data[i + 1] ?? 0;
          const b = data[i + 2] ?? 0;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const isSkin =
            r > 95 &&
            g > 45 &&
            b > 25 &&
            max - min > 15 &&
            r > g &&
            r > b &&
            Math.abs(r - g) > 12;
          if (isSkin) {
            skinPixels += 1;
          }
          total += 1;
        }
      }
      if (total > 0 && skinPixels / total > 0.58) {
        boxes.push({
          x: cx * scaleX,
          y: cy * scaleY,
          w: cellW * scaleX * 1.4,
          h: cellH * scaleY * 1.5,
        });
      }
    }
  }
  return boxes.slice(0, 4);
}

export async function applyClientFacePrivacyBlur(
  canvas: HTMLCanvasElement,
  enabled: boolean,
): Promise<FaceBlurResult> {
  if (!enabled) {
    return { facesBlurred: 0, method: "off" };
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { facesBlurred: 0, method: "off" };
  }

  const snapshot = document.createElement("canvas");
  snapshot.width = canvas.width;
  snapshot.height = canvas.height;
  snapshot.getContext("2d")?.drawImage(canvas, 0, 0);

  if (typeof window !== "undefined" && typeof window.FaceDetector === "function") {
    try {
      const detector = new window.FaceDetector({
        fastMode: true,
        maxDetectedFaces: 8,
      });
      const faces = await detector.detect(snapshot);
      for (const face of faces) {
        const b = face.boundingBox;
        blurRegion(ctx, snapshot, b.x, b.y, b.width, b.height);
      }
      return { facesBlurred: faces.length, method: "native_detector" };
    } catch {
    }
  }

  const regions = detectSkinClusters(snapshot);
  for (const box of regions) {
    blurRegion(ctx, snapshot, box.x, box.y, box.w, box.h);
  }
  return { facesBlurred: regions.length, method: "privacy_filter" };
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

  // dHash dihitung sebelum cap waktu ditambahkan agar perbandingan dengan arsip tetap andal.
  const photoHash = params.overrideHash ?? computeCanvasDHash(canvas);

  const faceBlur = await applyClientFacePrivacyBlur(
    canvas,
    params.faceBlurEnabled,
  );

  const stampHeight = Math.max(38, Math.round(height * 0.08));
  ctx.fillStyle = "rgba(11, 31, 59, 0.78)";
  ctx.fillRect(0, height - stampHeight, width, stampHeight);
  ctx.fillStyle = "#F9F9F5";

  const stampText = formatFieldWatermarkText({
    projectCode: params.projectCode,
    distanceLabel: params.distanceLabel,
    coordinates: params.coordinates,
  });
  const padX = 16;
  const maxTextWidth = Math.max(100, width - padX * 2);
  let fontSize = Math.max(13, Math.round(stampHeight * 0.38));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  while (fontSize > 11 && ctx.measureText(stampText).width > maxTextWidth) {
    fontSize -= 1;
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.textBaseline = "middle";
  ctx.fillText(stampText, padX, height - Math.round(stampHeight / 2), maxTextWidth);

  let quality = 0.84;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length * 0.75 > 480_000 && quality > 0.45) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }

  return {
    dataUrl,
    photoHash,
    width,
    height,
    sizeKb: Math.round((dataUrl.length * 0.75) / 1024),
    faceBlur,
  };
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

export async function compressOfficialResponsePhoto(
  source: HTMLVideoElement | HTMLImageElement | File,
): Promise<{
  readonly dataUrl: string;
  readonly width: number;
  readonly height: number;
  readonly sizeKb: number;
}> {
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

  let quality = 0.84;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length * 0.75 > 480_000 && quality > 0.25) {
    quality = Math.max(0.25, quality - 0.1);
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (quality === 0.25) {
      break;
    }
  }

  return {
    dataUrl,
    width,
    height,
    sizeKb: Math.round((dataUrl.length * 0.75) / 1024),
  };
}
