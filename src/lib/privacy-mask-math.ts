export interface NormalizedFaceBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly score?: number;
}

export interface ManualBlackoutPoint {
  readonly x: number;
  readonly y: number;
}

export interface ManualBlackoutStroke {
  readonly points: readonly ManualBlackoutPoint[];
  readonly radiusRatio: number;
}

export interface MaskGrid {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export interface MaskStats {
  readonly coveredPixels: number;
  readonly coveragePct: number;
  readonly regionCount: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function extractDeepLabPersonMask(params: {
  readonly categoryMask?: Uint8Array;
  readonly personConfidence?: Float32Array;
  readonly srcW: number;
  readonly srcH: number;
  readonly dstW: number;
  readonly dstH: number;
  readonly personCategoryIndex: number;
  readonly confidenceThreshold?: number;
}): Uint8Array {
  const {
    categoryMask,
    personConfidence,
    srcW,
    srcH,
    dstW,
    dstH,
    personCategoryIndex,
    confidenceThreshold = 0.24,
  } = params;

  const out = new Uint8Array(dstW * dstH);
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) {
    return out;
  }

  for (let y = 0; y < dstH; y += 1) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    const srcRow = sy * srcW;
    const dstRow = y * dstW;
    for (let x = 0; x < dstW; x += 1) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      const idx = srcRow + sx;
      const byCategory =
        categoryMask !== undefined &&
        (categoryMask[idx] ?? -1) === personCategoryIndex;
      const byConf =
        personConfidence !== undefined &&
        (personConfidence[idx] ?? 0) >= confidenceThreshold;
      if (byCategory || byConf) {
        out[dstRow + x] = 1;
      }
    }
  }

  return out;
}

/**
 * A face box locates the face, not the shoulders or limbs. Keep the segmenter's
 * outline wherever it already covers the face. A missed face gets a local oval.
 */
export function coverMissedFaces(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  faces: readonly NormalizedFaceBox[],
): number {
  let added = 0;
  for (const face of faces) {
    const w = face.width * gridW;
    const h = face.height * gridH;
    if (!(w > 0 && h > 0)) continue;
    const cx = face.x * gridW + w / 2;
    const cy = face.y * gridH + h / 2;
    const rx = Math.max(2, w * 0.64);
    const ry = Math.max(2, h * 0.78);
    const left = Math.max(0, Math.floor(cx - rx));
    const right = Math.min(gridW, Math.ceil(cx + rx));
    const top = Math.max(0, Math.floor(cy - ry));
    const bottom = Math.min(gridH, Math.ceil(cy + ry));

    let inside = 0;
    let missing = 0;
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 0.4) {
          inside++;
          if (!mask[y * gridW + x]) missing++;
        }
      }
    }
    if (!missing) continue;
    // Weak face boxes can be much wider than a reflection. Fill the core
    // when the body mask already covers most of it, retaining a full oval
    // for confident detections and for faces missed by the body model.
    const weak = face.score !== undefined && face.score < 0.6;
    const fallback = missing > inside * (weak ? 0.5 : 0.12);
    if (fallback) added++;
    for (let y = top; y < bottom; y++) {
      const dy = (y + 0.5 - cy) / ry;
      const extent = (fallback ? 1 : 0.4) - dy * dy;
      if (extent <= 0) continue;
      const halfWidth = rx * Math.sqrt(extent);
      const start = clamp(Math.floor(cx - halfWidth), 0, gridW);
      const end = clamp(Math.ceil(cx + halfWidth), 0, gridW);
      mask.fill(1, y * gridW + start, y * gridW + end);
    }
  }
  return added;
}

export function mergeGatedSelfieMask(params: {
  readonly baseMask: Uint8Array;
  readonly selfieConfidence: Float32Array;
  readonly srcW: number;
  readonly srcH: number;
  readonly gridW: number;
  readonly gridH: number;
  readonly threshold?: number;
  readonly faces?: readonly NormalizedFaceBox[];
  readonly requireAgreement?: boolean;
}): Uint8Array {
  const {
    baseMask,
    selfieConfidence,
    srcW,
    srcH,
    gridW,
    gridH,
    threshold = 0.38,
  } = params;

  const result = params.requireAgreement
    ? new Uint8Array(baseMask.length)
    : new Uint8Array(baseMask);
  const totalPixels = gridW * gridH;
  if (
    srcW <= 0 ||
    srcH <= 0 ||
    gridW <= 0 ||
    gridH <= 0 ||
    selfieConfidence.length === 0
  ) {
    return result;
  }

  const selfieBinary = new Uint8Array(totalPixels);
  const resampledConf = new Float32Array(totalPixels);
  for (let y = 0; y < gridH; y += 1) {
    const sy = Math.min(srcH - 1, Math.floor((y / gridH) * srcH));
    const srcRow = sy * srcW;
    const dstRow = y * gridW;
    for (let x = 0; x < gridW; x += 1) {
      const sx = Math.min(srcW - 1, Math.floor((x / gridW) * srcW));
      const conf = selfieConfidence[srcRow + sx] ?? 0;
      resampledConf[dstRow + x] = conf;
      if (conf >= threshold) {
        selfieBinary[dstRow + x] = 1;
      }
    }
  }

  const portraitArea = selfieBinary.reduce((sum, bit) => sum + bit, 0);
  const closePortrait = portraitArea > totalPixels * 0.25 && portraitArea < totalPixels * 0.88;
  if (!params.requireAgreement && closePortrait) {
    // Tighten only the matching portrait, retaining separate people in the scene.
    forEachRegion(baseMask, gridW, gridH, (pixels) => {
      let shared = 0;
      for (const i of pixels) shared += selfieBinary[i]!;
      if (shared > portraitArea * 0.85 &&
          (shared > pixels.length * 0.85 || pixels.length > totalPixels * 0.92)) {
        for (const i of pixels) result[i] = selfieBinary[i]!;
      }
    });
  }

  // A face can anchor a real silhouette even when DeepLab misses the torso.
  const centers = new Set<number>();
  for (const face of params.faces ?? []) {
    const x = Math.floor((face.x + face.width / 2) * gridW);
    const y = Math.floor((face.y + face.height / 2) * gridH);
    if (x >= 0 && x < gridW && y >= 0 && y < gridH) centers.add(y * gridW + x);
  }
  forEachRegion(selfieBinary, gridW, gridH, (pixels) => {
    let containsFace = false;
    let overlapPixels = 0;
    let confSum = 0;
    let touchesBottom = false;
    for (const idx of pixels) {
      if (centers.size && centers.has(idx)) containsFace = true;
      overlapPixels += baseMask[idx]!;
      confSum += resampledConf[idx]!;
      if (idx >= totalPixels - 2 * gridW) touchesBottom = true;
    }
    const compSize = pixels.length;
    const meanConf = compSize > 0 ? confSum / compSize : 0;
    const areaRatio = totalPixels > 0 ? compSize / totalPixels : 0;
    const isHighConfidenceRearPortrait =
      meanConf >= 0.88 &&
      areaRatio >= 0.06 &&
      areaRatio <= 0.88 &&
      touchesBottom;

    // A single touching pixel should never turn the whole background black.
    const supported = containsFace || overlapPixels >= compSize * 0.06;
    const keep = params.requireAgreement
      ? supported && meanConf >= 0.6
      : supported || isHighConfidenceRearPortrait;
    if (areaRatio <= 0.88 && keep) {
      for (const i of pixels) result[i] = 1;
    }
  });
  return result;
}

function forEachRegion(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  visit: (pixels: Int32Array) => void,
) {
  const totalPixels = gridW * gridH;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);

  for (let start = 0; start < totalPixels; start += 1) {
    if (mask[start] !== 1 || visited[start] === 1) {
      continue;
    }

    let head = 0;
    let tail = 0;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    while (head < tail) {
      const idx = queue[head]!;
      head += 1;
      const y = Math.floor(idx / gridW);
      const x = idx - y * gridW;
      if (x > 0) {
        const left = idx - 1;
        if (mask[left] === 1 && visited[left] === 0) {
          visited[left] = 1;
          queue[tail] = left;
          tail += 1;
        }
      }
      if (x + 1 < gridW) {
        const right = idx + 1;
        if (mask[right] === 1 && visited[right] === 0) {
          visited[right] = 1;
          queue[tail] = right;
          tail += 1;
        }
      }
      if (y > 0) {
        const up = idx - gridW;
        if (mask[up] === 1 && visited[up] === 0) {
          visited[up] = 1;
          queue[tail] = up;
          tail += 1;
        }
      }
      if (y + 1 < gridH) {
        const down = idx + gridW;
        if (mask[down] === 1 && visited[down] === 0) {
          visited[down] = 1;
          queue[tail] = down;
          tail += 1;
        }
      }
    }

    visit(queue.subarray(0, tail));
  }
}

// Compare each candidate against the original full-frame mask, not against
// previous tiles. A large person must not suppress a separate reflection.
export function addDistantRegions(
  grid: MaskGrid,
  original: Uint8Array,
  tile: MaskGrid,
  x: number,
  y: number,
): void {
  const offset = (i: number) =>
    (y + Math.floor(i / tile.width)) * grid.width + x + (i % tile.width);
  forEachRegion(tile.data, tile.width, tile.height, (pixels) => {
    if (pixels.length < 5 || pixels.length > tile.data.length * 0.55) return;
    let shared = 0;
    for (const i of pixels) shared += original[offset(i)]!;
    // Ignore a second, coarser outline of the foreground subject.
    if (shared >= pixels.length * 0.5) return;
    for (const i of pixels) grid.data[offset(i)] = 1;
  });
}

export function dilateMask(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  radiusPx: number,
): Uint8Array {
  const out = new Uint8Array(mask);
  const r = Math.max(0, Math.round(radiusPx));
  if (r === 0 || gridW <= 0 || gridH <= 0) {
    return out;
  }

  const offsets: number[] = [];
  const rSq = r * r;
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy <= rSq) {
        offsets.push(dx, dy);
      }
    }
  }

  for (let y = 0; y < gridH; y += 1) {
    const rowOffset = y * gridW;
    for (let x = 0; x < gridW; x += 1) {
      if (mask[rowOffset + x] !== 1) {
        continue;
      }
      for (let i = 0; i < offsets.length; i += 2) {
        const nx = x + offsets[i]!;
        const ny = y + offsets[i + 1]!;
        if (nx >= 0 && nx < gridW && ny >= 0 && ny < gridH) {
          out[ny * gridW + nx] = 1;
        }
      }
    }
  }

  return out;
}

export function analyzeMaskStats(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
): MaskStats {
  const totalPixels = gridW * gridH;
  if (totalPixels <= 0 || mask.length === 0) {
    return { coveredPixels: 0, coveragePct: 0, regionCount: 0 };
  }

  const minRegionPixels = Math.max(4, Math.floor(totalPixels * 0.0015));
  let coveredPixels = 0;
  let regionCount = 0;
  forEachRegion(mask, gridW, gridH, (pixels) => {
    coveredPixels += pixels.length;
    if (pixels.length >= minRegionPixels) regionCount++;
  });

  return {
    coveredPixels,
    coveragePct: Math.round((coveredPixels / totalPixels) * 1000) / 10,
    regionCount,
  };
}
