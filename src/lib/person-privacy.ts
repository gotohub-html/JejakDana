"use client";

import type {
  FaceDetector as MediaPipeFaceDetector,
  ImageSegmenter,
} from "@mediapipe/tasks-vision";
import {
  addDistantRegions,
  analyzeMaskStats,
  dilateMask,
  extractDeepLabPersonMask,
  mergeGatedSelfieMask,
  coverMissedFaces,
  type MaskGrid,
  type NormalizedFaceBox,
} from "./privacy-mask-math";

export interface PersonBlackoutResult {
  readonly method: "ai_full_body" | "native_detector" | "unavailable";
  readonly peopleRegions: number;
  readonly facesDetected: number;
  readonly coveragePct: number;
  readonly faceFallback?: boolean;
}

interface PrivacyEngine {
  readonly deeplab: ImageSegmenter;
  readonly personCategoryIndex: number;
  readonly selfie: ImageSegmenter;
  readonly selfiePersonMaskIndex: number;
  readonly faceDetector: MediaPipeFaceDetector;
}

export const PRIVACY_BLACKOUT_HEX = "#000000";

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

function getNativeFaceDetectorCtor():
  | (new (opts?: {
      readonly fastMode?: boolean;
      readonly maxDetectedFaces?: number;
    }) => NativeFaceDetector)
  | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  return (
    window as unknown as {
      readonly FaceDetector?: new (opts?: {
        readonly fastMode?: boolean;
        readonly maxDetectedFaces?: number;
      }) => NativeFaceDetector;
    }
  ).FaceDetector;
}

let enginePromise: Promise<PrivacyEngine> | null = null;

async function createPrivacyEngine(): Promise<PrivacyEngine> {
  const visionModule = await import("@mediapipe/tasks-vision");
  const { FilesetResolver, ImageSegmenter: MPSegmenter, FaceDetector } =
    visionModule;

  const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");

  const [deeplab, selfie, faceDetector] = await Promise.all([
    MPSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: "/mediapipe/models/deeplab_v3.tflite",
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      outputCategoryMask: true,
      outputConfidenceMasks: true,
    }),
    MPSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: "/mediapipe/models/selfie_segmenter.tflite",
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    }),
    FaceDetector.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: "/mediapipe/models/blaze_face_short_range.tflite",
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      minDetectionConfidence: 0.45,
      minSuppressionThreshold: 0.3,
    }),
  ]);

  const deeplabLabels = deeplab.getLabels();
  const matchedPersonIndex = deeplabLabels.findIndex(
    (label) => label.toLowerCase() === "person",
  );
  const personCategoryIndex = matchedPersonIndex >= 0 ? matchedPersonIndex : 15;

  const selfieLabels = selfie.getLabels();
  const matchedSelfiePerson = selfieLabels.findIndex((label) => {
    const lower = label.toLowerCase();
    return lower === "person" || lower === "selfie" || lower === "foreground";
  });
  const selfiePersonMaskIndex =
    matchedSelfiePerson >= 0 ? matchedSelfiePerson : 1;

  return {
    deeplab,
    personCategoryIndex,
    selfie,
    selfiePersonMaskIndex,
    faceDetector,
  };
}

async function getPrivacyEngine(): Promise<PrivacyEngine> {
  if (!enginePromise) {
    enginePromise = createPrivacyEngine().catch((err) => {
      enginePromise = null;
      throw err;
    });
  }
  return enginePromise;
}

export function warmupPersonPrivacyEngine(): void {
  if (typeof window === "undefined") {
    return;
  }
  void getPrivacyEngine().catch(() => {});
}

function renderSolidMaskToCanvas(
  canvas: HTMLCanvasElement,
  mask: Uint8Array,
  gridW: number,
  gridH: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Kanvas foto tidak tersedia.");

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = gridW;
  maskCanvas.height = gridH;
  const mCtx = maskCanvas.getContext("2d");
  if (!mCtx) throw new Error("Kanvas sensor tidak tersedia.");

  const imageData = mCtx.createImageData(gridW, gridH);
  for (let i = 0; i < mask.length; i++) {
    imageData.data[i * 4 + 3] = mask[i] ? 255 : 0;
  }
  mCtx.putImageData(imageData, 0, 0);

  // Interpolate the contour, then make the coverage binary before compositing.
  const scaledCanvas = document.createElement("canvas");
  scaledCanvas.width = canvas.width;
  scaledCanvas.height = canvas.height;
  const sCtx = scaledCanvas.getContext("2d");
  if (!sCtx) throw new Error("Kanvas sensor tidak tersedia.");
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";
  sCtx.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
  const scaled = sCtx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < scaled.data.length; i += 4) {
    scaled.data[i] = scaled.data[i]! >= 100 ? 255 : 0;
  }
  sCtx.putImageData(scaled, 0, 0);
  ctx.drawImage(scaledCanvas, 0, 0);
}

// Keep the 21 DeepLab confidence planes at analysis resolution. Only copy
// the person mask before MediaPipe releases each callback's buffers.
function segmentPeople(
  engine: PrivacyEngine,
  input: HTMLCanvasElement,
  faces: readonly NormalizedFaceBox[] = [],
  requireAgreement = false,
): Uint8Array {
  const gridW = input.width;
  const gridH = input.height;
  let mask: Uint8Array = new Uint8Array(gridW * gridH);
  engine.deeplab.segment(input, (result) => {
    const category = result.categoryMask;
    const person = result.confidenceMasks?.[engine.personCategoryIndex];
    const source = category ?? person;
    if (!source) throw new Error("Kontur tubuh tidak tersedia.");
    mask = extractDeepLabPersonMask({
      categoryMask: category?.getAsUint8Array(),
      personConfidence: person?.getAsFloat32Array(),
      srcW: source.width,
      srcH: source.height,
      dstW: gridW,
      dstH: gridH,
      personCategoryIndex: engine.personCategoryIndex,
      confidenceThreshold: 0.38,
    });
  });
  engine.selfie.segment(input, (result) => {
    const masks = result.confidenceMasks ?? [];
    const selfie = masks.length === 1 ? masks[0] : masks[engine.selfiePersonMaskIndex];
    if (!selfie) {
      if (requireAgreement) mask.fill(0);
      return;
    }
    mask = mergeGatedSelfieMask({
      baseMask: mask,
      selfieConfidence: selfie.getAsFloat32Array(),
      srcW: selfie.width,
      srcH: selfie.height,
      gridW,
      gridH,
      threshold: requireAgreement ? 0.40 : 0.28,
      requireAgreement,
      faces,
    });
  });
  return mask;
}

// Workers in wide shots can be too small for a single pass. Overlap crops
// so the model sees whole bodies across seams. Yield between inferences.
async function refineDistantPeople(
  engine: PrivacyEngine,
  canvas: HTMLCanvasElement,
  grid: MaskGrid,
): Promise<void> {
  const { width, height, data } = grid;
  const original = data.slice();
  const hasForeground =
    original.reduce((sum, bit) => sum + bit, 0) >= original.length * 0.045;
  const cols = Math.min(4, Math.max(2, Math.round(2 * width / height)));
  const rows = Math.min(4, Math.max(2, Math.round(2 * height / width)));
  const tile = document.createElement("canvas");
  // Wider overlap on the short axis keeps a reflection near the middle
  // of a mirror in one crop, instead of separating the head and torso.
  const xStep = hasForeground && cols === 2 ? 0.4 : 0.8;
  const yStep = hasForeground && rows === 2 ? 0.4 : 0.8;
  const w = Math.ceil(width / (1 + (cols - 1) * xStep));
  const h = Math.ceil(height / (1 + (rows - 1) * yStep));
  tile.width = w;
  tile.height = h;
  const ctx = tile.getContext("2d");
  if (!ctx) return;
  const sx = canvas.width / width;
  const sy = canvas.height / height;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const x = Math.round((width - w) * col / (cols - 1));
      const y = Math.round((height - h) * row / (rows - 1));
      ctx.drawImage(canvas, x * sx, y * sy, w * sx, h * sy, 0, 0, w, h);
      const part = segmentPeople(engine, tile, [], hasForeground);
      addDistantRegions(grid, original, { width: w, height: h, data: part }, x, y);
    }
  }
}

function renderResult(
  canvas: HTMLCanvasElement,
  grid: MaskGrid,
  faces: readonly NormalizedFaceBox[],
  method: PersonBlackoutResult["method"],
): PersonBlackoutResult {
  const { width, height, data } = grid;
  const missed = coverMissedFaces(data, width, height, faces);
  const finalMask = dilateMask(data, width, height, 2);
  const stats = analyzeMaskStats(finalMask, width, height);
  if (stats.coveredPixels > 0) {
    renderSolidMaskToCanvas(canvas, finalMask, width, height);
  }
  return {
    method,
    peopleRegions: stats.regionCount || (stats.coveredPixels > 0 ? 1 : 0),
    facesDetected: faces.length,
    coveragePct: stats.coveragePct,
    faceFallback: missed > 0,
  };
}

export async function applyFullBodyBlackout(
  canvas: HTMLCanvasElement,
): Promise<PersonBlackoutResult> {
  const maxGridSide = 512;
  const scale = Math.min(1, maxGridSide / Math.max(canvas.width, canvas.height));
  const gridW = Math.max(1, Math.round(canvas.width * scale));
  const gridH = Math.max(1, Math.round(canvas.height * scale));

  try {
    const engine = await getPrivacyEngine();
    const input = document.createElement("canvas");
    input.width = gridW;
    input.height = gridH;
    const inputCtx = input.getContext("2d");
    if (!inputCtx) throw new Error("Kanvas sensor tidak tersedia.");
    inputCtx.drawImage(canvas, 0, 0, gridW, gridH);

    const faceBoxes: NormalizedFaceBox[] = [];
    for (const detection of engine.faceDetector.detect(canvas).detections) {
      const bbox = detection.boundingBox;
      if (!bbox || bbox.width <= 0 || bbox.height <= 0) continue;
      faceBoxes.push({
        x: bbox.originX / canvas.width,
        y: bbox.originY / canvas.height,
        width: bbox.width / canvas.width,
        height: bbox.height / canvas.height,
        score: detection.categories[0]?.score,
      });
    }

    const data = segmentPeople(engine, input, faceBoxes);
    const grid = { width: gridW, height: gridH, data };
    if (Math.max(gridW, gridH) >= 320) {
      await refineDistantPeople(engine, canvas, grid);
    }
    return renderResult(canvas, grid, faceBoxes, "ai_full_body");
  } catch {
    const NativeFaceDetectorCtor = getNativeFaceDetectorCtor();
    if (typeof NativeFaceDetectorCtor === "function") {
      try {
        const detector = new NativeFaceDetectorCtor({
          fastMode: true,
          maxDetectedFaces: 8,
        });
        const detected = await detector.detect(canvas);
        const faces: NormalizedFaceBox[] = detected
          .filter((f) => f.boundingBox.width > 0 && f.boundingBox.height > 0)
          .map((f) => ({
            x: f.boundingBox.x / canvas.width,
            y: f.boundingBox.y / canvas.height,
            width: f.boundingBox.width / canvas.width,
            height: f.boundingBox.height / canvas.height,
          }));
        return renderResult(canvas, {
          width: gridW,
          height: gridH,
          data: new Uint8Array(gridW * gridH),
        }, faces, "native_detector");
      } catch {
      }
    }

    return {
      method: "unavailable",
      peopleRegions: 0,
      facesDetected: 0,
      coveragePct: 0,
    };
  }
}
