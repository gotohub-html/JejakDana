import { describe, expect, test } from "bun:test";
import {
  analyzeMaskStats,
  dilateMask,
  extractDeepLabPersonMask,
  mergeGatedSelfieMask,
  paintFaceExpandedBodyMask,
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

  test("paintFaceExpandedBodyMask expands a small mirror face box into head, shoulders, and torso within bounds", () => {
    const gridW = 100;
    const gridH = 100;
    const mask = new Uint8Array(gridW * gridH);

    // Wajah pantulan di cermin sekitar tengah-kiri atas
    paintFaceExpandedBodyMask(mask, gridW, gridH, [
      { x: 0.35, y: 0.12, width: 0.12, height: 0.14 },
    ]);

    // Titik wajah & rambut tertutup
    expect(mask[18 * gridW + 41]).toBe(1);
    expect(mask[8 * gridW + 41]).toBe(1);
    // Bahu & dada di bawah wajah ikut tertutup
    expect(mask[35 * gridW + 41]).toBe(1);
    expect(mask[65 * gridW + 41]).toBe(1);
    // Area jauh di pojok kanan tidak ikut tertutup
    expect(mask[10 * gridW + 90]).toBe(0);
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
