import { expect, test } from "bun:test";
import { evidenceLocation } from "../../components/cek/wizard-options";
import { hasPrivacyMask, type FaceBlurResult } from "../camera";

test("jarak di luar batas dan GPS lemah tetap tercatat meski urutan foto berbeda", () => {
  const wide = { lat: 1, lng: 2, distanceM: 50, withinGeofence: false, gpsAccuracyM: 9 };
  const detail = { lat: 3, lng: 4, distanceM: 50, withinGeofence: true, gpsAccuracyM: 101 };
  for (const pair of [evidenceLocation(wide, detail), evidenceLocation(detail, wide)]) {
    expect(pair).toEqual({ ...wide, gpsAccuracyM: 101 });
  }
  const closer = { ...detail, distanceM: 12 };
  expect(evidenceLocation(detail, closer)).toEqual(detail);
});

test("sensor yang gagal atau tidak mendeteksi orang tidak dicatat sebagai blok privasi", () => {
  const empty: FaceBlurResult = { method: "unavailable", peopleRegions: 0, facesDetected: 0,
    coveragePct: 0, facesBlurred: 0, manualStrokes: 0 };
  expect(hasPrivacyMask({ faceBlur: empty })).toBe(false);
  expect(hasPrivacyMask({ faceBlur: { ...empty, method: "ai_full_body" } })).toBe(false);
  expect(hasPrivacyMask({ faceBlur: { ...empty, manualStrokes: 1 } })).toBe(true);
  expect(hasPrivacyMask({ faceBlur: { ...empty, facesBlurred: 1 } })).toBe(true);
});
