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

function paintNormalizedRect(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const minX = clamp(Math.floor(x0 * gridW), 0, gridW - 1);
  const minY = clamp(Math.floor(y0 * gridH), 0, gridH - 1);
  const maxX = clamp(Math.ceil(x1 * gridW) - 1, 0, gridW - 1);
  const maxY = clamp(Math.ceil(y1 * gridH) - 1, 0, gridH - 1);

  for (let y = minY; y <= maxY; y += 1) {
    const rowOffset = y * gridW;
    for (let x = minX; x <= maxX; x += 1) {
      mask[rowOffset + x] = 1;
    }
  }
}

export function resampleConfidenceToGrid(
  src: Float32Array | Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  predicate: (value: number) => boolean,
): Uint8Array {
  const out = new Uint8Array(dstW * dstH);
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0 || src.length === 0) {
    return out;
  }

  for (let y = 0; y < dstH; y += 1) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    const srcRow = sy * srcW;
    const dstRow = y * dstW;
    for (let x = 0; x < dstW; x += 1) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      const val = src[srcRow + sx] ?? 0;
      if (predicate(val)) {
        out[dstRow + x] = 1;
      }
    }
  }
  return out;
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
 * Memperluas bounding box wajah (koordinat ternormalisasi 0..1) menjadi
 * blok hitam penuh mencakup kepala, rambut, leher, bahu, dan badan.
 */
export function paintFaceExpandedBodyMask(
  mask: Uint8Array,
  gridW: number,
  gridH: number,
  faces: readonly NormalizedFaceBox[],
): void {
  if (gridW <= 0 || gridH <= 0 || faces.length === 0) {
    return;
  }

  for (const face of faces) {
    if (face.width <= 0 || face.height <= 0) {
      continue;
    }
    const fx = face.x;
    const fy = face.y;
    const fw = face.width;
    const fh = face.height;

    // Blok kepala penuh (termasuk rambut, telinga, dagu, leher)
    paintNormalizedRect(
      mask,
      gridW,
      gridH,
      fx - 0.55 * fw,
      fy - 0.6 * fh,
      fx + 1.55 * fw,
      fy + 1.45 * fh,
    );

    // Blok bahu atas sedikit lebih lebar agar garis leher-bahu tertutup rapat
    paintNormalizedRect(
      mask,
      gridW,
      gridH,
      fx - 0.9 * fw,
      fy + 0.95 * fh,
      fx + 1.9 * fw,
      fy + 2.2 * fh,
    );

    // Ekstensi badan penuh ke bawah (termasuk torso dan tangan memegang ponsel)
    paintNormalizedRect(
      mask,
      gridW,
      gridH,
      fx - 1.15 * fw,
      fy + 1.15 * fh,
      fx + 2.15 * fw,
      Math.min(1, fy + 5.8 * fh),
    );
  }
}

export function mergeGatedSelfieMask(params: {
  readonly baseMask: Uint8Array;
  readonly selfieConfidence: Float32Array;
  readonly srcW: number;
  readonly srcH: number;
  readonly gridW: number;
  readonly gridH: number;
  readonly threshold?: number;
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

  const result = new Uint8Array(baseMask);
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

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);

  for (let start = 0; start < totalPixels; start += 1) {
    if (selfieBinary[start] !== 1 || visited[start] === 1) {
      continue;
    }

    let head = 0;
    let tail = 0;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    let overlapsBase = false;
    let confSum = 0;
    let touchesBottom = false;

    while (head < tail) {
      const idx = queue[head]!;
      head += 1;
      if (baseMask[idx] === 1) {
        overlapsBase = true;
      }
      confSum += resampledConf[idx] ?? 0;
      const y = Math.floor(idx / gridW);
      const x = idx - y * gridW;
      if (y >= gridH - 2) {
        touchesBottom = true;
      }

      if (x > 0) {
        const left = idx - 1;
        if (selfieBinary[left] === 1 && visited[left] === 0) {
          visited[left] = 1;
          queue[tail] = left;
          tail += 1;
        }
      }
      if (x + 1 < gridW) {
        const right = idx + 1;
        if (selfieBinary[right] === 1 && visited[right] === 0) {
          visited[right] = 1;
          queue[tail] = right;
          tail += 1;
        }
      }
      if (y > 0) {
        const up = idx - gridW;
        if (selfieBinary[up] === 1 && visited[up] === 0) {
          visited[up] = 1;
          queue[tail] = up;
          tail += 1;
        }
      }
      if (y + 1 < gridH) {
        const down = idx + gridW;
        if (selfieBinary[down] === 1 && visited[down] === 0) {
          visited[down] = 1;
          queue[tail] = down;
          tail += 1;
        }
      }
    }

    const compSize = tail;
    const meanConf = compSize > 0 ? confSum / compSize : 0;
    const areaRatio = totalPixels > 0 ? compSize / totalPixels : 0;
    const isHighConfidenceRearPortrait =
      meanConf >= 0.88 &&
      areaRatio >= 0.06 &&
      areaRatio <= 0.88 &&
      touchesBottom;

    if (overlapsBase || isHighConfidenceRearPortrait) {
      for (let i = 0; i < tail; i += 1) {
        result[queue[i]!] = 1;
      }
    }
  }

  return result;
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

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const minRegionPixels = Math.max(4, Math.floor(totalPixels * 0.0015));

  let coveredPixels = 0;
  let regionCount = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    if (mask[i] === 1) {
      coveredPixels += 1;
    }
    if (mask[i] !== 1 || visited[i] === 1) {
      continue;
    }

    let head = 0;
    let tail = 0;
    queue[tail] = i;
    tail += 1;
    visited[i] = 1;

    while (head < tail) {
      const idx = queue[head]!;
      head += 1;
      const y = Math.floor(idx / gridW);
      const x = idx - y * gridW;

      if (x > 0) {
        const n = idx - 1;
        if (mask[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail] = n;
          tail += 1;
        }
      }
      if (x + 1 < gridW) {
        const n = idx + 1;
        if (mask[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail] = n;
          tail += 1;
        }
      }
      if (y > 0) {
        const n = idx - gridW;
        if (mask[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail] = n;
          tail += 1;
        }
      }
      if (y + 1 < gridH) {
        const n = idx + gridW;
        if (mask[n] === 1 && visited[n] === 0) {
          visited[n] = 1;
          queue[tail] = n;
          tail += 1;
        }
      }
    }

    if (tail >= minRegionPixels) {
      regionCount += 1;
    }
  }

  return {
    coveredPixels,
    coveragePct: Math.round((coveredPixels / totalPixels) * 1000) / 10,
    regionCount,
  };
}
