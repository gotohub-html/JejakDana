import { describe, expect, test } from "bun:test";
import {
  addDistantRegions,
  analyzeMaskStats,
  dilateMask,
  extractDeepLabPersonMask,
  mergeGatedSelfieMask,
  coverMissedFaces,
} from "../privacy-mask-math";

describe("privacy-mask-math full-body blackout geometry & fusion", () => {
  test("extractDeepLabPersonMask marks person category 15 and low-confidence reflections while ignoring background/door categories", () => {
    const srcW = 4;
    const srcH = 4;
    const categoryMask = new Uint8Array([
      0, 0, 11, 11, // 0=bg, 11=door/furniture-like non-person
      0, 15, 15, 0, // 15=person
      0, 15, 15, 0,
      0, 0, 0, 0,
    ]);
    const personConfidence = new Float32Array([
      0.01, 0.02, 0.05, 0.08,
      0.02, 0.91, 0.88, 0.03,
      0.02, 0.86, 0.27, 0.04, // pixel (2,2) reflection score 0.27 >= 0.24
      0.01, 0.02, 0.03, 0.21, // below threshold 0.24
    ]);

    const mask = extractDeepLabPersonMask({
      categoryMask,
      personConfidence,
      srcW,
      srcH,
      dstW: 4,
      dstH: 4,
      personCategoryIndex: 15,
      confidenceThreshold: 0.24,
    });

    expect(Array.from(mask).join("")).toBe("0000011001100000");
  });

  test("a missed face gets a local oval, with no invented shoulders or torso", () => {
    const mask = new Uint8Array(100 * 100);
    const face = { x: 0.35, y: 0.12, width: 0.12, height: 0.14 };
    expect(coverMissedFaces(mask, 100, 100, [face])).toBe(1);
    expect(mask[18 * 100 + 41]).toBe(1);
    expect(mask[9 * 100 + 41]).toBe(1);
    expect(mask[9 * 100 + 34]).toBe(0);
    expect(mask[35 * 100 + 41]).toBe(0);
    expect(mask[65 * 100 + 41]).toBe(0);
    expect(coverMissedFaces(mask, 100, 100, [face])).toBe(0);
  });

  test("a covered face preserves the segmented outline and space between legs", () => {
    const mask = new Uint8Array(100 * 100);
    for (let y = 5; y < 90; y++) {
      if (y < 52) mask.fill(1, y * 100 + 39, y * 100 + 61);
      else {
        mask.fill(1, y * 100 + 37, y * 100 + 45);
        mask.fill(1, y * 100 + 55, y * 100 + 63);
      }
    }
    const original = mask.slice();
    const face = { x: 0.4, y: 0.10, width: 0.20, height: 0.20 };
    expect(coverMissedFaces(mask, 100, 100, [face])).toBe(0);
    expect(mask.every((bit, i) => bit === original[i])).toBe(true);
    const result = dilateMask(mask, 100, 100, 2);
    expect(result[70 * 100 + 50]).toBe(0);
    expect(result[70 * 100 + 40]).toBe(1);
  });

  test("a face anchors the actual selfie pixels even when DeepLab missed the person", () => {
    const selfieConfidence = new Float32Array(400);
    for (let y = 4; y < 15; y++) selfieConfidence.fill(0.8, y * 20 + 7, y * 20 + 12);
    selfieConfidence.fill(0.8, 8 * 20 + 4, 8 * 20 + 17);
    const mask = mergeGatedSelfieMask({
      baseMask: new Uint8Array(400),
      selfieConfidence, srcW: 20, srcH: 20, gridW: 20, gridH: 20,
      faces: [{ x: 0.35, y: 0.2, width: 0.2, height: 0.2 }],
    });
    expect(mask[8 * 20 + 15]).toBe(1);
    expect(mask[13 * 20 + 10]).toBe(1);
    expect(mask[13 * 20 + 15]).toBe(0);
    expect(mask[17 * 20 + 10]).toBe(0);
  });

  test("a saturated selfie mask cannot cover the entire project photo", () => {
    const baseMask = new Uint8Array(400);
    baseMask.fill(1, 160, 220);
    const merged = mergeGatedSelfieMask({
      baseMask,
      selfieConfidence: new Float32Array(400).fill(1),
      srcW: 20, srcH: 20, gridW: 20, gridH: 20,
    });
    expect(merged.every((bit, i) => bit === baseMask[i])).toBe(true);
  });

  test("a close portrait keeps a finer outline and an independent second person", () => {
    const baseMask = new Uint8Array(400);
    const selfieConfidence = new Float32Array(400);
    for (let y = 4; y < 20; y++) {
      baseMask.fill(1, y * 20 + 2, y * 20 + 13);
      selfieConfidence.fill(0.98, y * 20 + 2, y * 20 + 12);
      baseMask[y * 20 + 18] = 1;
    }
    const result = mergeGatedSelfieMask({
      baseMask, selfieConfidence, srcW: 20, srcH: 20, gridW: 20, gridH: 20,
    });
    expect(result[10 * 20 + 12]).toBe(0);
    expect(result[10 * 20 + 11]).toBe(1);
    expect(result[10 * 20 + 18]).toBe(1);
  });

  test("mergeGatedSelfieMask keeps selfie component overlapping DeepLab/face and rejects spurious wood-door false positives", () => {
    const gridW = 20;
    const gridH = 20;
    const baseMask = new Uint8Array(gridW * gridH);
    // Orang terdeteksi di sisi kanan (x 13..16, y 4..14)
    for (let y = 4; y <= 14; y += 1) {
      for (let x = 13; x <= 16; x += 1) {
        baseMask[y * gridW + x] = 1;
      }
    }

    const selfieConfidence = new Float32Array(gridW * gridH);
    // Komponen A di kiri (seperti pintu cokelat): tidak sentuh baseMask dan tidak memenuhi ambang ekstrem
    for (let y = 3; y <= 10; y += 1) {
      for (let x = 1; x <= 4; x += 1) {
        selfieConfidence[y * gridW + x] = 0.52;
      }
    }
    // Komponen B di kanan (tubuh orang + tepi tangan yang agak terpotong DeepLab)
    for (let y = 3; y <= 16; y += 1) {
      for (let x = 11; x <= 17; x += 1) {
        selfieConfidence[y * gridW + x] = 0.72;
      }
    }

    const merged = mergeGatedSelfieMask({
      baseMask,
      selfieConfidence,
      srcW: gridW,
      srcH: gridH,
      gridW,
      gridH,
      threshold: 0.38,
    });

    // Komponen B di kanan menyatu (termasuk ekspansi x=11, y=16)
    expect(merged[16 * gridW + 11]).toBe(1);
    // Komponen A palsu di kiri ditolak
    expect(merged[6 * gridW + 2]).toBe(0);
  });

  test("a large foreground silhouette does not hide a second person in a mirror", () => {
    const width = 40;
    const height = 20;
    const data = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) data.fill(1, y * width + 2, y * width + 19);
    const original = data.slice();
    const tile = new Uint8Array(20 * 14);
    for (let y = 2; y < 12; y++) {
      tile.fill(1, y * 20, y * 20 + 6); // Coarser crop of the existing person.
      tile.fill(1, y * 20 + 13, y * 20 + 16); // Separate reflection.
    }
    addDistantRegions({ width, height, data }, original,
      { width: 20, height: 14, data: tile }, 15, 3);
    expect(data[8 * width + 10]).toBe(1);
    expect(data[8 * width + 20]).toBe(0);
    expect(data[5 * width + 29]).toBe(1);
    expect(data[14 * width + 29]).toBe(1);
    expect(data[8 * width + 34]).toBe(0);
    expect(original[5 * width + 29]).toBe(0);
  });

  test("background refinement requires both models to support a new silhouette", () => {
    const baseMask = new Uint8Array(400);
    const selfieConfidence = new Float32Array(400);
    for (let y = 4; y < 16; y++) {
      baseMask.fill(1, y * 20 + 2, y * 20 + 6);
      selfieConfidence.fill(0.97, y * 20 + 10, y * 20 + 16);
    }
    const params = {
      baseMask, selfieConfidence, srcW: 20, srcH: 20, gridW: 20, gridH: 20,
      requireAgreement: true,
    };
    expect(mergeGatedSelfieMask(params).some(Boolean)).toBe(false);
    baseMask.fill(1, 7 * 20 + 10, 7 * 20 + 16);
    const mask = mergeGatedSelfieMask(params);
    expect(mask[9 * 20 + 12]).toBe(1);
    expect(mask[9 * 20 + 3]).toBe(0);
  });

  test("dilateMask expands silhouette edges outward by radius", () => {
    const w = 11;
    const h = 11;
    const mask = new Uint8Array(w * h);
    mask[5 * w + 5] = 1;

    const dilated = dilateMask(mask, w, h, 2);
    expect(dilated[5 * w + 7]).toBe(1); // dx=2, dy=0 -> 4 <= 4
    expect(dilated[6 * w + 6]).toBe(1); // dx=1, dy=1 -> 2 <= 4
    expect(dilated[7 * w + 7]).toBe(0); // dx=2, dy=2 -> 8 > 4
  });

  test("analyzeMaskStats reports connected regions and exact coveragePct", () => {
    const w = 40;
    const h = 25;
    const mask = new Uint8Array(w * h);
    // Dua wilayah besar masing-masing 4x5 = 20 px
    for (let y = 2; y < 7; y += 1) {
      for (let x = 2; x < 6; x += 1) {
        mask[y * w + x] = 1;
      }
      for (let x = 20; x < 24; x += 1) {
        mask[y * w + x] = 1;
      }
    }
    // Noise 1 px diabaikan pada regionCount
    mask[20 * w + 10] = 1;

    const stats = analyzeMaskStats(mask, w, h);
    expect(stats.coveredPixels).toBe(41);
    expect(stats.coveragePct).toBe(4.1);
    expect(stats.regionCount).toBe(2);
  });
});
