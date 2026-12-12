"use client";

import type {
  FaceDetector as MediaPipeFaceDetector,
  ImageSegmenter,
} from "@mediapipe/tasks-vision";
import {
  analyzeMaskStats,
  dilateMask,
  extractDeepLabPersonMask,
  mergeGatedSelfieMask,
  paintFaceExpandedBodyMask,
  type NormalizedFaceBox,
} from "./privacy-mask-math";

export interface PersonBlackoutResult {
  readonly method: "ai_full_body" | "native_detector" | "unavailable";
  readonly peopleRegions: number;
  readonly facesDetected: number;
  readonly coveragePct: number;
}

interface PrivacyEngine {
  readonly deeplab: ImageSegmenter;
  readonly personCategoryIndex: number;
  readonly selfie: ImageSegmenter;
  readonly selfiePersonMaskIndex: number;
  readonly faceDetector: MediaPipeFaceDetector;
}

export const PRIVACY_BLACKOUT_HEX = "#080C12";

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
      minDetectionConfidence: 0.25,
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
  if (!ctx) {
    return;
  }

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = gridW;
  maskCanvas.height = gridH;
  const mCtx = maskCanvas.getContext("2d");
  if (!mCtx) {
    return;
  }

  const imageData = mCtx.createImageData(gridW, gridH);
  const data = imageData.data;
  for (let i = 0; i < mask.length; i += 1) {
    const offset = i * 4;
    if (mask[i] === 1) {
      data[offset] = 8;
      data[offset + 1] = 12;
      data[offset + 2] = 18;
      data[offset + 3] = 255;
    } else {
      data[offset + 3] = 0;
    }
  }
  mCtx.putImageData(imageData, 0, 0);

  // Tahap upsample + threshold alpha menjaga tepi tetap halus namun 100% solid (#080C12)
  const scaledCanvas = document.createElement("canvas");
  scaledCanvas.width = canvas.width;
  scaledCanvas.height = canvas.height;
  const sCtx = scaledCanvas.getContext("2d");
  if (sCtx) {
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = "high";
    sCtx.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
    const fullImage = sCtx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = fullImage.data;
    for (let i = 0; i < pixels.length; i += 4) {
      if ((pixels[i + 3] ?? 0) >= 85) {
        pixels[i] = 8;
        pixels[i + 1] = 12;
        pixels[i + 2] = 18;
        pixels[i + 3] = 255;
      } else {
        pixels[i + 3] = 0;
      }
    }
    sCtx.putImageData(fullImage, 0, 0);
    ctx.drawImage(scaledCanvas, 0, 0);
    return;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export async function applyFullBodyBlackout(
  canvas: HTMLCanvasElement,
): Promise<PersonBlackoutResult> {
  const maxGridSide = 256;
  const scale = Math.min(1, maxGridSide / Math.max(canvas.width, canvas.height));
  const gridW = Math.max(32, Math.round(canvas.width * scale));
  const gridH = Math.max(32, Math.round(canvas.height * scale));

  try {
    const engine = await getPrivacyEngine();
    const deeplabResult = engine.deeplab.segment(canvas);
    const selfieResult = engine.selfie.segment(canvas);

    try {
      const catMask = deeplabResult.categoryMask;
      const deepConfMasks = deeplabResult.confidenceMasks ?? [];
      const personConfMask = deepConfMasks[engine.personCategoryIndex];

      const srcW =
        catMask?.width ?? personConfMask?.width ?? canvas.width;
      const srcH =
        catMask?.height ?? personConfMask?.height ?? canvas.height;

      const baseMask = extractDeepLabPersonMask({
        categoryMask: catMask ? catMask.getAsUint8Array() : undefined,
        personConfidence: personConfMask
          ? personConfMask.getAsFloat32Array()
          : undefined,
        srcW,
        srcH,
        dstW: gridW,
        dstH: gridH,
        personCategoryIndex: engine.personCategoryIndex,
        confidenceThreshold: 0.24,
      });

      const faceDetectionResult = engine.faceDetector.detect(canvas);
      const faceBoxes: NormalizedFaceBox[] = [];
      for (const detection of faceDetectionResult.detections) {
        const bbox = detection.boundingBox;
        if (!bbox || bbox.width <= 0 || bbox.height <= 0) {
          continue;
        }
        faceBoxes.push({
          x: bbox.originX / canvas.width,
          y: bbox.originY / canvas.height,
          width: bbox.width / canvas.width,
          height: bbox.height / canvas.height,
          score: detection.categories[0]?.score,
        });
      }
      paintFaceExpandedBodyMask(baseMask, gridW, gridH, faceBoxes);

      const selfieMasks = selfieResult.confidenceMasks ?? [];
      const selectedSelfieMask =
        selfieMasks.length === 1
          ? selfieMasks[0]
          : (selfieMasks[engine.selfiePersonMaskIndex] ??
            selfieMasks[selfieMasks.length - 1]);

      const mergedMask = selectedSelfieMask
        ? mergeGatedSelfieMask({
            baseMask,
            selfieConfidence: selectedSelfieMask.getAsFloat32Array(),
            srcW: selectedSelfieMask.width,
            srcH: selectedSelfieMask.height,
            gridW,
            gridH,
            threshold: 0.38,
          })
        : baseMask;

      const safetyRadius = Math.max(4, Math.round(Math.max(gridW, gridH) * 0.028));
      const finalMask = dilateMask(mergedMask, gridW, gridH, safetyRadius);
      const stats = analyzeMaskStats(finalMask, gridW, gridH);

      if (stats.coveredPixels > 0) {
        renderSolidMaskToCanvas(canvas, finalMask, gridW, gridH);
      }

      return {
        method: "ai_full_body",
        peopleRegions: Math.max(
          stats.regionCount,
          faceBoxes.length > 0 ? 1 : 0,
        ),
        facesDetected: faceBoxes.length,
        coveragePct: stats.coveragePct,
      };
    } finally {
      deeplabResult.close();
      selfieResult.close();
    }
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
        const fallbackMask = new Uint8Array(gridW * gridH);
        paintFaceExpandedBodyMask(fallbackMask, gridW, gridH, faces);
        const safetyRadius = Math.max(
          4,
          Math.round(Math.max(gridW, gridH) * 0.028),
        );
        const dilated = dilateMask(fallbackMask, gridW, gridH, safetyRadius);
        const stats = analyzeMaskStats(dilated, gridW, gridH);
        if (stats.coveredPixels > 0) {
          renderSolidMaskToCanvas(canvas, dilated, gridW, gridH);
        }
        return {
          method: "native_detector",
          peopleRegions: stats.regionCount,
          facesDetected: faces.length,
          coveragePct: stats.coveragePct,
        };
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
