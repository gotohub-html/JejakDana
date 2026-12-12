import { describe, expect, test } from "bun:test";
import { computeProjectSummary, buildLaporDraft } from "../anomaly";
import { offsetCoordinatesMeters, projectGeofence } from "../geo";
import { SEED_PROJECTS } from "../seed-data";
import { verificationSubmitSchema } from "../schemas";
import type { FindingOrigin } from "../types";

const road = SEED_PROJECTS[0]!;
const older = road.progressUpdates[1]!;
const origin = { ...road.findingOrigins![0]!, id: "95f632ab-29cc-47ef-8c2a-caf955bc6b6c" };
const updated = { ...older, id: "repair", capturedAtIso: "2026-12-01T00:00:00Z" };
const reply = { ...road.responses[0]!, findingId: origin.id, photoUrl: "repair.jpg", createdAtIso: "2026-12-02T00:00:00Z" };
const closed = { ...origin, reviewClaimId: updated.id, confirmations: 3, covered: true, closedAt: "2026-12-03T00:00:00Z" };
function summary(f: FindingOrigin) {
  const project = { ...road, findingOrigins: [f], progressUpdates: [older, updated], responses: [reply] };
  return computeProjectSummary(project, [project]);
}

describe("Jarak ruas terdekat", () => {
  const point = (north: number, east: number) => offsetCoordinatesMeters(road.lat, road.lng, north, east);
  const inside = (north: number, east: number, project = road) => {
    const p = point(north, east);
    return projectGeofence(p.lat, p.lng, project).withinGeofence;
  };
  test("ruas 600 m memakai batas samping dan kedua ujung", () => {
    expect(inside(250, 49)).toBe(true);
    expect(inside(250, 51)).toBe(false);
    expect(inside(649, 0)).toBe(true);
    expect(inside(651, 0)).toBe(false);
    expect(inside(-51, 0)).toBe(false);
    expect(inside(250, 0, { ...road, route: undefined })).toBe(false);
    expect(inside(250, 0, { ...road, route: [point(250, 0)] })).toBe(false);
  });
  test("tikungan tidak mencakup seluruh kotak atau perpanjangan jalan", () => {
    const bent = { ...road, route: [point(0,0), point(300,0), point(300,0), point(300,300)] };
    expect(inside(320, 240, bent)).toBe(true);
    expect(inside(140, 140, bent)).toBe(false);
    expect(inside(380, 0, bent)).toBe(false);
  });
});
describe("Cek perbaikan warga", () => {
  test("bukti lama terpisah dan dua standar tidak digabung menjadi temuan baru", () => {
    const reports = road.verifications.slice(0,3).map((v,i) => ({ ...v, detailPhotoUrl: i ? "detail-" + i : undefined }));
    const p = { ...road, findingOrigins: [], verifications: reports };
    const s = computeProjectSummary(p, [p]);
    expect(s.validMismatchCount).toBe(2);
    expect(s.findings.length).toBe(0);
    expect(summary(origin).findings[0]?.reviewReady).toBe(true);
    expect(summary(origin).findings[0]?.legacyCount).toBe(3);
  });
  test("status selesai tetap punya riwayat dan tidak menghapus anomali lain", () => {
    const p = summary(closed);
    expect(p.findings[0]?.status).toBe("selesai");
    expect(p.findings[0]?.reviewReady).toBe(false);
    expect(p.openFindingCount).toBe(0);
    expect(p.badge).toBe("perlu_dicek");
    expect(buildLaporDraft(p,"https://example.test")).toContain("selesai setelah cek ulang warga");
    for (const change of [{ confirmations: 2 }, { objections: 1 }, { covered: false }, { disputed: true }]) {
      expect(summary({ ...closed, ...change }).badge).toBe("perlu_tindak_lanjut");
    }
  });
  test("cek perbaikan memerlukan pilihan terpisah dari penilaian biasa", () => {
    const check = { progressUpdateId: updated.id, physicalState: "masih_dikerjakan", verdict: "sesuai",
      photoDataUrl: "data:image/jpeg;base64,AAAA", detailPhotoDataUrl: "data:image/jpeg;base64,BBBB",
      signPresent: true, lat: -7, lng: 110, gpsAccuracyM: 8, resolutionFindingId: origin.id, resolutionVerdict: "teratasi" };
    expect(verificationSubmitSchema.safeParse(check).success).toBe(true);
    for (const change of [{ resolutionFindingId: undefined }, { resolutionVerdict: undefined }, { progressUpdateId: null },
      { physicalState: "belum_ada" }, { peerVerificationId:"v", peerVerdict:"berbeda" }]) {
      expect(verificationSubmitSchema.safeParse({ ...check, ...change }).success).toBe(false);
    }
  });
});
