import { describe, expect, test } from "bun:test";
import {
  buildLaporDraft,
  computeProjectSummary,
  detectDuplicatePhoto,
  dhashSimilarityPct,
} from "../anomaly";
import { distanceMeters, isWithinGeofence } from "../geo";
import { verificationSubmitSchema } from "../schemas";
import { ARCHIVE_ROAD_CM02_DHASH, SEED_PROJECTS } from "../seed-data";

describe("JejakDana deterministic badge & anomaly rules", () => {
  test("CM-01 seed computes red badge with 3 valid mismatch votes, 40-point gap, and Titik ganda", () => {
    const cm01Raw = SEED_PROJECTS.find((p) => p.code === "CM-01");
    expect(cm01Raw).toBeDefined();
    const cm01 = computeProjectSummary(cm01Raw!, SEED_PROJECTS);

    expect(cm01.disbursedMillion).toBe(294);
    expect(cm01.disbursedPct).toBe(70);
    expect(cm01.latestProgressPct).toBe(30);
    expect(cm01.gapPoints).toBe(40);
    expect(cm01.validMismatchCount).toBe(3);
    expect(cm01.sesuaiCount).toBe(1);
    expect(cm01.badge).toBe("perlu_tindak_lanjut");
    expect(cm01.anomalies.some((a) => a.kind === "titik_ganda")).toBe(true);
    expect(cm01.anomalies.some((a) => a.kind === "selisih_cair_fisik")).toBe(true);
  });

  test("asymmetric red flag: adding many 'sesuai' votes never cancels red badge", () => {
    const cm01Raw = SEED_PROJECTS.find((p) => p.code === "CM-01")!;
    const flooded = {
      ...cm01Raw,
      verifications: [
        ...cm01Raw.verifications,
        ...Array.from({ length: 10 }, (_, idx) => ({
          id: `sesuai-flood-${idx}`,
          projectCode: "CM-01",
          userId: `usr-flood-${idx}`,
          userLabel: `Warga #90${idx}`,
          accountAgeDays: 100,
          physicalState: "masih_dikerjakan" as const,
          verdict: "sesuai" as const,
          note: "Sesuai",
          photoUrl: "/images/road-concrete.png",
          photoHash: "1111222233334444",
          distanceM: 10,
          withinGeofence: true,
          gpsAccuracyM: 8,
          lowAccuracy: false,
          faceBlurApplied: true,
          createdAtIso: "2026-11-25T09:00:00+07:00",
          createdAtLabel: "25 Nov 2026 09:00 WIB",
          moderation: "terbit" as const,
        })),
      ],
    };
    const result = computeProjectSummary(flooded, SEED_PROJECTS);
    expect(result.sesuaiCount).toBe(11);
    expect(result.badge).toBe("perlu_tindak_lanjut");
  });

  test("new accounts (< 7 days) and outside-50m votes do not count toward red quorum", () => {
    const cm03Raw = SEED_PROJECTS.find((p) => p.code === "CM-03")!;
    const mutated = {
      ...cm03Raw,
      verifications: [
        ...cm03Raw.verifications,
        {
          id: "v-new-1",
          projectCode: "CM-03",
          userId: "u-new-1",
          userLabel: "Warga Baru 1",
          accountAgeDays: 2,
          physicalState: "belum_ada" as const,
          verdict: "tidak_sesuai" as const,
          mismatchReason: "belum_dikerjakan" as const,
          note: "Akun baru",
          photoUrl: "/images/drainage.png",
          photoHash: "1234567890abcdef",
          distanceM: 12,
          withinGeofence: true,
          gpsAccuracyM: 10,
          lowAccuracy: false,
          faceBlurApplied: true,
          createdAtIso: "2026-11-26T09:00:00+07:00",
          createdAtLabel: "26 Nov 2026 09:00 WIB",
          moderation: "terbit" as const,
        },
        {
          id: "v-new-2",
          projectCode: "CM-03",
          userId: "u-new-2",
          userLabel: "Warga Baru 2",
          accountAgeDays: 3,
          physicalState: "belum_ada" as const,
          verdict: "tidak_sesuai" as const,
          mismatchReason: "belum_dikerjakan" as const,
          note: "Akun baru 2",
          photoUrl: "/images/drainage.png",
          photoHash: "1234567890abcdee",
          distanceM: 12,
          withinGeofence: true,
          gpsAccuracyM: 10,
          lowAccuracy: false,
          faceBlurApplied: true,
          createdAtIso: "2026-11-26T09:05:00+07:00",
          createdAtLabel: "26 Nov 2026 09:05 WIB",
          moderation: "terbit" as const,
        },
        {
          id: "v-far-1",
          projectCode: "CM-03",
          userId: "u-far-1",
          userLabel: "Warga Jauh",
          accountAgeDays: 60,
          physicalState: "belum_ada" as const,
          verdict: "tidak_sesuai" as const,
          mismatchReason: "lokasi_berbeda" as const,
          note: "Di luar radius",
          photoUrl: "/images/drainage.png",
          photoHash: "1234567890abcded",
          distanceM: 180,
          withinGeofence: false,
          gpsAccuracyM: 10,
          lowAccuracy: false,
          faceBlurApplied: true,
          createdAtIso: "2026-11-26T09:10:00+07:00",
          createdAtLabel: "26 Nov 2026 09:10 WIB",
          moderation: "terbit" as const,
        },
      ],
    };
    const result = computeProjectSummary(mutated, SEED_PROJECTS);
    expect(result.validMismatchCount).toBe(0);
    expect(result.badge).toBe("terverifikasi_lokasi");
    expect(
      result.anomalies.some((a) => a.kind === "pola_suara_tidak_wajar"),
    ).toBe(true);
  });

  test("CM-05 triggers unit price outlier against road peer group (n=3)", () => {
    const cm05Raw = SEED_PROJECTS.find((p) => p.code === "CM-05")!;
    const cm05 = computeProjectSummary(cm05Raw, SEED_PROJECTS);
    expect(cm05.unitPriceMillion).toBe(1.07);
    expect(
      cm05.anomalies.some((a) => a.kind === "harga_satuan_tinggi"),
    ).toBe(true);
  });

  test("dHash similarity detects recycled archive photo from CM-02 TA 2025", () => {
    expect(dhashSimilarityPct(ARCHIVE_ROAD_CM02_DHASH, ARCHIVE_ROAD_CM02_DHASH)).toBe(100);
    const match = detectDuplicatePhoto("8e9c9c8c8e86c6c5", "CM-01", SEED_PROJECTS);
    expect(match).not.toBeNull();
    expect(match?.matchedCode).toBe("CM-02");
    expect(match?.similarityPct).toBeGreaterThanOrEqual(95);
  });

  test("Haversine detects CM-01 and CM-02 within 50 m geofence", () => {
    const cm01 = SEED_PROJECTS.find((p) => p.code === "CM-01")!;
    const cm02 = SEED_PROJECTS.find((p) => p.code === "CM-02")!;
    const dist = distanceMeters(cm01.lat, cm01.lng, cm02.lat, cm02.lng);
    expect(dist).toBeGreaterThanOrEqual(15);
    expect(dist).toBeLessThanOrEqual(22);
    expect(isWithinGeofence(cm01.lat, cm01.lng, cm02.lat, cm02.lng).withinGeofence).toBe(true);
  });

  test("S4 schema rejects contradiction: sudah_selesai + belum_dikerjakan", () => {
    const parsed = verificationSubmitSchema.safeParse({
      physicalState: "sudah_selesai",
      verdict: "tidak_sesuai",
      mismatchReason: "belum_dikerjakan",
      note: "",
      photoDataUrl: "data:image/jpeg;base64,AAAA1234567890",
      photoHash: "1122334455667788",
      lat: -7.0512,
      lng: 110.4381,
      gpsAccuracyM: 10,
      faceBlurApplied: true,
    });
    expect(parsed.success).toBe(false);
  });

  test("LAPOR! draft contains neutral factual language with zero banned terms", () => {
    const cm01 = computeProjectSummary(SEED_PROJECTS[0]!, SEED_PROJECTS);
    const draft = buildLaporDraft(cm01, "https://jejakdana.id");
    expect(draft).toContain("CM-01");
    expect(draft).toContain("dugaan ketidaksesuaian".toUpperCase());
    expect(draft.toLowerCase()).not.toContain("korupsi");
    expect(draft.toLowerCase()).not.toContain("penyelewengan");
  });

  test("LAPOR! uses clarification language for verified projects and projects without photos", () => {
    const verified = computeProjectSummary(SEED_PROJECTS.find((project) => project.code === "CM-03")!, SEED_PROJECTS);
    const undocumented = computeProjectSummary(SEED_PROJECTS.find((project) => project.code === "CM-07")!, SEED_PROJECTS);

    const verifiedDraft = buildLaporDraft(verified, "https://jejakdana.id");
    expect(verifiedDraft).toContain("1 menyatakan sesuai");
    expect(verifiedDraft).not.toContain("LAPORAN DUGAAN KETIDAKSESUAIAN");
    expect(buildLaporDraft(undocumented, "https://jejakdana.id")).toContain("Belum ada foto progres");
  });
});
