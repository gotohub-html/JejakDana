import { describe, expect, test } from "bun:test";
import {
  buildLaporDraft,
  computeProjectSummary,
  detectDuplicatePhoto,
  dhashSimilarityPct,
  isVerificationForLatestClaim,
} from "../anomaly";
import { distanceMeters, isWithinGeofence } from "../geo";
import { verificationSubmitSchema } from "../schemas";
import { ARCHIVE_ROAD_CM02_DHASH, SEED_PROJECTS, SEED_VILLAGE } from "../seed-data";
import { computeServerContentHash, computeServerPhotoHash } from "../server-image";
import {
  assembleScopedVillageSnapshot,
  assertDemoResetScope,
  canAccessHiddenEvidenceVillages,
  checkDemoVillageIsolation,
  checkDisbursementTransition,
  checkDistinctVerificationPhotos,
  checkVillageStaffAccess,
  computeAccountAgeDays,
  filterVillagesForAdmin,
  isDemoUserAccountId,
  selectPublicVillageRow,
  type AdminVerificationRow,
  type BudgetFieldRow,
  type DisbursementRow,
  type ProgressUpdateRow,
  type ProjectRow,
  type PublicVerificationRow,
  type ResponseRow,
  type VillageRow,
} from "../store";

describe("JejakDana deterministic badge & anomaly rules", () => {
  test("CM-01 preserves historical red badge with 3 legacy votes, 40-point gap, and Titik ganda", () => {
    const cm01Raw = SEED_PROJECTS.find((p) => p.code === "CM-01");
    expect(cm01Raw).toBeDefined();
    const cm01 = computeProjectSummary(cm01Raw!, SEED_PROJECTS);

    expect(cm01.disbursedMillion).toBe(294);
    expect(cm01.disbursedPct).toBe(70);
    expect(cm01.latestProgressPct).toBe(30);
    expect(cm01.gapPoints).toBe(40);
    expect(cm01.validMismatchCount).toBe(0);
    expect(cm01.findings[0]?.legacyCount).toBe(3);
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

  test("S4 schema rejects contradiction: sudah_selesai + belum_dikerjakan and requires progressUpdateId", () => {
    const baseValid = {
      physicalState: "sudah_selesai",
      verdict: "tidak_sesuai",
      mismatchReason: "belum_dikerjakan",
      note: "Catatan faktual panjang minimal sepuluh karakter.",
      photoDataUrl: "data:image/jpeg;base64,AAAA1234567890",
      detailPhotoDataUrl: "data:image/jpeg;base64,BBBB1234567890",
      signPresent: true,
      photoHash: "1122334455667788",
      progressUpdateId: "prog-cm01-2",
      lat: -7.0512,
      lng: 110.4381,
      gpsAccuracyM: 10,
      faceBlurApplied: true,
    };
    expect(verificationSubmitSchema.safeParse(baseValid).success).toBe(false);

    const validClaim = {
      ...baseValid,
      physicalState: "masih_dikerjakan",
    };
    expect(verificationSubmitSchema.safeParse(validClaim).success).toBe(true);
    expect(
      verificationSubmitSchema.safeParse({ ...validClaim, progressUpdateId: null }).success,
    ).toBe(true);

    const { progressUpdateId: _omitted, ...withoutClaim } = validClaim;
    expect(verificationSubmitSchema.safeParse(withoutClaim).success).toBe(false);
  });

  test("LAPOR! draft contains neutral factual language with zero banned terms", () => {
    const cm01 = computeProjectSummary(SEED_PROJECTS[0]!, SEED_PROJECTS);
    const draft = buildLaporDraft(cm01, "https://jejakdana.id");
    expect(draft).toContain("Desa Contoh Makmur, Kec. Contoh, Kab. Contoh");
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

  test("demo user accounts are rejected on non-demo villages and allowed on demo villages", () => {
    expect(isDemoUserAccountId("usr-warga-701")).toBe(true);
    expect(isDemoUserAccountId("usr-warga-baru-815")).toBe(true);
    expect(isDemoUserAccountId("usr-perangkat-01")).toBe(true);
    expect(isDemoUserAccountId("usr-admin-01")).toBe(true);
    expect(isDemoUserAccountId("3f9a2c10-0000-4000-8000-000000000000")).toBe(false);

    const blocked = checkDemoVillageIsolation("usr-warga-701", false);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(403);
    }

    expect(checkDemoVillageIsolation("usr-perangkat-01", false).ok).toBe(false);
    expect(checkDemoVillageIsolation("usr-admin-01", false).ok).toBe(false);
    expect(checkDemoVillageIsolation("usr-warga-701", true).ok).toBe(true);
    expect(checkDemoVillageIsolation("3f9a2c10-0000-4000-8000-000000000000", false).ok).toBe(true);
  });

  test("quorum account age is anchored to submission date rather than current wall-clock time", () => {
    const profileCreatedAt = "2026-11-20T08:00:00Z";
    const submittedAt = "2026-11-23T08:00:00Z";
    const ageAtSubmission = computeAccountAgeDays(
      profileCreatedAt,
      Date.parse(submittedAt),
    );
    const ageWeeksLater = computeAccountAgeDays(
      profileCreatedAt,
      Date.parse("2026-12-20T08:00:00Z"),
    );

    expect(ageAtSubmission).toBe(3);
    expect(ageWeeksLater).toBe(30);
  });

  test("server photo hash detects identical re-uploaded evidence across projects", () => {
    const serverHash = computeServerPhotoHash(Buffer.from("sample-stripped-jpeg-bytes"));
    const cm02 = SEED_PROJECTS.find((p) => p.code === "CM-02")!;
    const projectsWithServerHash = SEED_PROJECTS.map((p) =>
      p.code === "CM-02"
        ? {
            ...cm02,
            progressUpdates: [
              {
                ...cm02.progressUpdates[0]!,
                photoHash: serverHash,
              },
            ],
          }
        : p,
    );

    const match = detectDuplicatePhoto(serverHash, "CM-01", projectsWithServerHash);
    expect(match).not.toBeNull();
    expect(match?.matchedCode).toBe("CM-02");
    expect(match?.similarityPct).toBe(100);
  });

  test("SHA-256 contentHash and perceptual dHash are separated cleanly", () => {
    const shaA = computeServerContentHash(Buffer.from("exact-image-bytes-a"));
    const shaB = computeServerContentHash(Buffer.from("exact-image-bytes-b"));
    const cm02 = SEED_PROJECTS.find((p) => p.code === "CM-02")!;
    const cm03 = SEED_PROJECTS.find((p) => p.code === "CM-03")!;

    const projects = SEED_PROJECTS.map((p) => {
      if (p.code === "CM-02") {
        return {
          ...cm02,
          progressUpdates: [
            {
              ...cm02.progressUpdates[0]!,
              photoHash: "0000000000000000",
              contentHash: shaA,
            },
          ],
        };
      }
      if (p.code === "CM-03") {
        return {
          ...cm03,
          progressUpdates: [
            {
              ...cm03.progressUpdates[0]!,
              photoHash: "0000000000000000",
              contentHash: shaB,
            },
          ],
        };
      }
      return p;
    });

    // Placeholder all-zero dHashes must never match visually
    expect(detectDuplicatePhoto("0000000000000000", "CM-01", projects)).toBeNull();

    // Exact SHA-256 match succeeds even when dHash is placeholder
    const exactMatch = detectDuplicatePhoto("0000000000000000", "CM-01", projects, shaA);
    expect(exactMatch).not.toBeNull();
    expect(exactMatch?.matchKind).toBe("exact_file");
    expect(exactMatch?.matchedCode).toBe("CM-02");
    expect(exactMatch?.similarityPct).toBe(100);

    // computeProjectSummary reports distinct label for exact file match
    const cm01WithExactCopy = {
      ...SEED_PROJECTS.find((p) => p.code === "CM-01")!,
      progressUpdates: [
        {
          ...SEED_PROJECTS.find((p) => p.code === "CM-01")!.progressUpdates[0]!,
          photoHash: "0000000000000000",
          contentHash: shaA,
        },
      ],
    };
    const summary = computeProjectSummary(cm01WithExactCopy, projects);
    const dupAnomaly = summary.anomalies.find((a) => a.kind === "foto_duplikat");
    expect(dupAnomaly?.label).toBe("Berkas foto identik dengan arsip lain");
  });

  test("checkDistinctVerificationPhotos rejects identical bytes or near-identical dHash", () => {
    const shaA = computeServerContentHash(Buffer.from("photo-main"));
    const shaB = computeServerContentHash(Buffer.from("photo-detail"));

    const sameBytes = checkDistinctVerificationPhotos({
      mainContentHash: shaA,
      detailContentHash: shaA,
      mainDHash: "8e9c9c8c8e86c6c4",
      detailDHash: "1122334455667788",
    });
    expect(sameBytes.ok).toBe(false);
    if (!sameBytes.ok) {
      expect(sameBytes.status).toBe(400);
      expect(sameBytes.code).toBe("DUPLICATE_PAIR_PHOTOS");
    }

    const nearVisual = checkDistinctVerificationPhotos({
      mainContentHash: shaA,
      detailContentHash: shaB,
      mainDHash: "8e9c9c8c8e86c6c4",
      detailDHash: "8e9c9c8c8e86c6c5",
    });
    expect(nearVisual.ok).toBe(false);

    const distinctPhotos = checkDistinctVerificationPhotos({
      mainContentHash: shaA,
      detailContentHash: shaB,
      mainDHash: "8e9c9c8c8e86c6c4",
      detailDHash: "0f1e2d3c4b5a6978",
    });
    expect(distinctPhotos.ok).toBe(true);
  });

  test("checkDisbursementTransition blocks repeated disbursement with 409 ALREADY_DISBURSED", () => {
    expect(checkDisbursementTransition("rencana").ok).toBe(true);
    const blocked = checkDisbursementTransition("cair");
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(409);
      expect(blocked.code).toBe("ALREADY_DISBURSED");
    }
  });

  test("computeProjectSummary scopes votes to latest progress claim and deduplicates by userId", () => {
    const cm03 = SEED_PROJECTS.find((p) => p.code === "CM-03")!;
    const latestProgress = cm03.progressUpdates[0]!;
    const baseVote = {
      projectCode: "CM-03",
      userLabel: "Warga",
      accountAgeDays: 30,
      physicalState: "masih_dikerjakan" as const,
      verdict: "tidak_sesuai" as const,
      mismatchReason: "kualitas_kurang_baik" as const,
      note: "Kualitas campuran beton tipis di ujung barat.",
      photoUrl: "/images/road-concrete.webp",
      photoHash: "1122334455667788",
      detailPhotoUrl: "/images/detail.webp",
      distanceM: 12,
      withinGeofence: true,
      gpsAccuracyM: 8,
      lowAccuracy: false,
      faceBlurApplied: true,
      createdAtIso: "2026-12-01T10:00:00Z",
      createdAtLabel: "1 Des 2026 10:00 WIB",
      moderation: "terbit" as const,
    };

    expect(isVerificationForLatestClaim({ progressUpdateId: "old-id" }, latestProgress.id)).toBe(false);
    expect(isVerificationForLatestClaim({ progressUpdateId: latestProgress.id }, latestProgress.id)).toBe(true);
    expect(isVerificationForLatestClaim({ progressUpdateId: undefined }, latestProgress.id)).toBe(true);

    const project = {
      ...cm03,
      verifications: [
        // Stale claim votes (must be excluded from counts and red badge)
        { ...baseVote, id: "v-old-1", userId: "tok-old-1", progressUpdateId: "old-prog" },
        { ...baseVote, id: "v-old-2", userId: "tok-old-2", progressUpdateId: "old-prog" },
        { ...baseVote, id: "v-old-3", userId: "tok-old-3", progressUpdateId: "old-prog" },
        // Duplicate votes from same userId on latest claim (count as 1)
        { ...baseVote, id: "v-cur-1a", userId: "tok-dup", progressUpdateId: latestProgress.id },
        { ...baseVote, id: "v-cur-1b", userId: "tok-dup", progressUpdateId: latestProgress.id },
        // Second distinct valid vote on latest claim
        { ...baseVote, id: "v-cur-2", userId: "tok-other", progressUpdateId: latestProgress.id },
      ],
    };

    const summary = computeProjectSummary(project, SEED_PROJECTS);
    expect(summary.validMismatchCount).toBe(2);
    expect(summary.totalPublishedVerifications).toBe(3);
    expect(summary.badge).toBe("terverifikasi_lokasi");
    expect(summary.publicVerifications.find((v) => v.id === "v-old-1")?.countedForRedBadge).toBe(false);
    expect(summary.publicVerifications.find((v) => v.id === "v-cur-2")?.countedForRedBadge).toBe(true);
  });

  test("checkVillageStaffAccess enforces strict role, demo isolation, and per-village staff scope", () => {
    const staffVillageA = {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Perangkat Desa A",
      email: "perangkat-a@desa.id",
      role: "perangkat_desa" as const,
      roleLabel: "Perangkat desa",
      accountAgeDays: 120,
      villageId: "desa-nyata-a",
    };
    const staffNoVillage = {
      ...staffVillageA,
      villageId: null,
    };
    const scopedAdminA = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Admin Desa A",
      email: "admin-a@desa.id",
      role: "admin" as const,
      roleLabel: "Admin moderasi",
      accountAgeDays: 200,
      villageId: "desa-nyata-a",
    };
    const globalAdmin = {
      ...scopedAdminA,
      id: "33333333-3333-4333-8333-333333333333",
      villageId: null,
    };
    const demoAdmin = {
      id: "usr-admin-01",
      name: "Admin Demo",
      email: "admin@jejakdana.id",
      role: "admin" as const,
      roleLabel: "Admin moderasi",
      accountAgeDays: 400,
      villageId: SEED_VILLAGE.id,
    };

    // Lintas peran ditolak
    const adminAsOfficial = checkVillageStaffAccess({
      user: globalAdmin,
      targetVillageId: "desa-nyata-a",
      targetVillageIsDemo: false,
      requiredRole: "perangkat_desa",
    });
    expect(adminAsOfficial.ok).toBe(false);
    if (!adminAsOfficial.ok) {
      expect(adminAsOfficial.status).toBe(403);
      expect(adminAsOfficial.code).toBe("ROLE_FORBIDDEN");
    }

    const officialAsAdmin = checkVillageStaffAccess({
      user: staffVillageA,
      targetVillageId: "desa-nyata-a",
      targetVillageIsDemo: false,
      requiredRole: "admin",
    });
    expect(officialAsAdmin.ok).toBe(false);
    if (!officialAsAdmin.ok) {
      expect(officialAsAdmin.code).toBe("ROLE_FORBIDDEN");
    }

    // Akun demo ditolak di desa non-demo
    const demoOnProd = checkVillageStaffAccess({
      user: demoAdmin,
      targetVillageId: "desa-nyata-a",
      targetVillageIsDemo: false,
      requiredRole: "admin",
    });
    expect(demoOnProd.ok).toBe(false);
    if (!demoOnProd.ok) {
      expect(demoOnProd.code).toBe("DEMO_USER_FORBIDDEN");
    }

    // Perangkat desa lintas desa atau tanpa villageId ditolak
    const staffCrossVillage = checkVillageStaffAccess({
      user: staffVillageA,
      targetVillageId: "desa-nyata-b",
      targetVillageIsDemo: false,
      requiredRole: "perangkat_desa",
    });
    expect(staffCrossVillage.ok).toBe(false);
    if (!staffCrossVillage.ok) {
      expect(staffCrossVillage.code).toBe("VILLAGE_SCOPE_FORBIDDEN");
    }

    expect(
      checkVillageStaffAccess({
        user: staffNoVillage,
        targetVillageId: "desa-nyata-a",
        targetVillageIsDemo: false,
        requiredRole: "perangkat_desa",
      }).ok,
    ).toBe(false);

    expect(
      checkVillageStaffAccess({
        user: staffVillageA,
        targetVillageId: "desa-nyata-a",
        targetVillageIsDemo: false,
        requiredRole: "perangkat_desa",
      }).ok,
    ).toBe(true);

    // Admin global (villageId null) diizinkan lintas desa; admin ber-villageId hanya untuk desanya
    expect(
      checkVillageStaffAccess({
        user: globalAdmin,
        targetVillageId: "desa-nyata-b",
        targetVillageIsDemo: false,
        requiredRole: "admin",
      }).ok,
    ).toBe(true);

    const scopedAdminCross = checkVillageStaffAccess({
      user: scopedAdminA,
      targetVillageId: "desa-nyata-b",
      targetVillageIsDemo: false,
      requiredRole: "admin",
    });
    expect(scopedAdminCross.ok).toBe(false);
    if (!scopedAdminCross.ok) {
      expect(scopedAdminCross.code).toBe("VILLAGE_SCOPE_FORBIDDEN");
    }
  });

  test("assertDemoResetScope rejects non-demo villages and invalid target village IDs", () => {
    const onlyDemo = [{ id: SEED_VILLAGE.id, is_demo: true }];
    expect(assertDemoResetScope(onlyDemo, SEED_VILLAGE.id).ok).toBe(true);
    expect(assertDemoResetScope([], SEED_VILLAGE.id).ok).toBe(true);

    const invalidTarget = assertDemoResetScope(onlyDemo, "desa-lain");
    expect(invalidTarget.ok).toBe(false);
    if (!invalidTarget.ok) {
      expect(invalidTarget.status).toBe(403);
      expect(invalidTarget.code).toBe("DEMO_RESET_INVALID_VILLAGE");
    }

    const withRealVillage = [
      { id: SEED_VILLAGE.id, is_demo: true },
      { id: "desa-nyata-01", is_demo: false },
    ];
    const blocked = assertDemoResetScope(withRealVillage, SEED_VILLAGE.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(403);
      expect(blocked.code).toBe("NON_DEMO_DATA_PRESENT");
    }
  });

  test("2-village synthetic isolation: selectPublicVillageRow, filterVillagesForAdmin, assembleScopedVillageSnapshot, and canAccessHiddenEvidenceVillages", () => {
    const villageA: VillageRow = {
      id: "desa-nyata-a",
      name: "Desa Nyata A",
      district: "Kec. Satu",
      regency: "Kab. Uji",
      fiscal_year: 2026,
      total_budget_million: 500,
      is_demo: false,
      last_updated_label: "12 Des 2026",
    };
    const villageB: VillageRow = {
      id: "desa-nyata-b",
      name: "Desa Nyata B",
      district: "Kec. Dua",
      regency: "Kab. Uji",
      fiscal_year: 2026,
      total_budget_million: 900,
      is_demo: false,
      last_updated_label: "12 Des 2026",
    };
    const villageDemo: VillageRow = {
      id: "desa-contoh-makmur",
      name: "Desa Contoh Makmur",
      district: "Kec. Contoh",
      regency: "Kab. Contoh",
      fiscal_year: 2026,
      total_budget_million: 1850,
      is_demo: true,
      last_updated_label: "12 Des 2026",
    };
    const allVillages = [villageDemo, villageB, villageA];

    // selectPublicVillageRow memilih non-demo deterministik, requestedVillageId, atau defaultVillageId
    expect(selectPublicVillageRow(allVillages)?.id).toBe("desa-nyata-a");
    expect(
      selectPublicVillageRow(allVillages, { requestedVillageId: "desa-nyata-b" })?.id,
    ).toBe("desa-nyata-b");
    expect(
      selectPublicVillageRow(allVillages, { defaultVillageId: "desa-nyata-b" })?.id,
    ).toBe("desa-nyata-b");
    expect(
      selectPublicVillageRow(allVillages, { requestedVillageId: "desa-tidak-ada" }),
    ).toBeNull();
    expect(selectPublicVillageRow([villageDemo])?.id).toBe("desa-contoh-makmur");

    const fieldRows: BudgetFieldRow[] = [
      {
        id: "bf-a",
        village_id: "desa-nyata-a",
        field_key: "pembangunan",
        label: "Pembangunan Desa A",
        budget_million: 500,
        share_pct: 100,
        project_count: 1,
        note: "Bidang Desa A",
        sort_order: 1,
      },
      {
        id: "bf-b",
        village_id: "desa-nyata-b",
        field_key: "pembangunan",
        label: "Pembangunan Desa B",
        budget_million: 900,
        share_pct: 100,
        project_count: 1,
        note: "Bidang Desa B",
        sort_order: 1,
      },
    ];
    const projectRows: ProjectRow[] = [
      {
        id: "proj-a1",
        code: "DA-01",
        village_id: "desa-nyata-a",
        budget_field_id: "bf-a",
        field_key: "pembangunan",
        field_label: "Pembangunan Desa A",
        title: "Jalan Usaha Tani A",
        location_label: "Dusun A",
        fiscal_year: 2026,
        budget_million: 500,
        target_volume: 200,
        target_unit: "m",
        work_type: "rabat_beton",
        lat: -7.05,
        lng: 110.43,
        map_x: 30,
        map_y: 40,
        hero_image: "/images/road-concrete.webp",
      },
      {
        id: "proj-b1",
        code: "DB-01",
        village_id: "desa-nyata-b",
        budget_field_id: "bf-b",
        field_key: "pembangunan",
        field_label: "Pembangunan Desa B",
        title: "Jembatan Desa B",
        location_label: "Dusun B",
        fiscal_year: 2026,
        budget_million: 900,
        target_volume: 30,
        target_unit: "m",
        work_type: "jembatan",
        lat: -7.15,
        lng: 110.53,
        map_x: 60,
        map_y: 70,
        hero_image: "/images/road-concrete.webp",
      },
      {
        id: "proj-demo-1",
        code: "CM-01",
        village_id: "desa-contoh-makmur",
        budget_field_id: "bf-pembangunan",
        field_key: "pembangunan",
        field_label: "Pembangunan Demo",
        title: "Proyek Demo",
        location_label: "Dusun Demo",
        fiscal_year: 2026,
        budget_million: 420,
        target_volume: 100,
        target_unit: "m",
        work_type: "rabat_beton",
        lat: -7.051,
        lng: 110.438,
        map_x: 50,
        map_y: 50,
        hero_image: "/images/road-concrete.webp",
      },
    ];
    const disbursementRows: DisbursementRow[] = [
      {
        id: "disb-a1",
        project_id: "proj-a1",
        stage_number: 1,
        label: "Tahap 1 A",
        pct: 50,
        amount_million: 250,
        status: "cair",
        disbursed_at: "2026-04-01T00:00:00Z",
        date_label: "1 Apr 2026",
      },
      {
        id: "disb-b1",
        project_id: "proj-b1",
        stage_number: 1,
        label: "Tahap 1 B",
        pct: 100,
        amount_million: 900,
        status: "cair",
        disbursed_at: "2026-04-02T00:00:00Z",
        date_label: "2 Apr 2026",
      },
    ];
    const progressRows: ProgressUpdateRow[] = [
      {
        id: "prog-a1",
        project_id: "proj-a1",
        progress_pct: 50,
        caption: "Progres A",
        decrease_reason: null,
        photo_url: "/api/evidence?path=progress%2Fda-01%2F1.jpg",
        photo_hash: "8e9c9c8c8e86c6c4",
        captured_at: "2026-05-01T08:00:00Z",
        captured_at_label: "1 Mei 2026 08:00 WIB",
        lat: -7.05,
        lng: 110.43,
        distance_m: 5,
        within_geofence: true,
        gps_accuracy_m: 8,
        face_blur_applied: true,
      },
      {
        id: "prog-b1",
        project_id: "proj-b1",
        progress_pct: 80,
        caption: "Progres B",
        decrease_reason: null,
        photo_url: "/api/evidence?path=progress%2Fdb-01%2F1.jpg",
        photo_hash: "1122334455667788",
        captured_at: "2026-05-02T08:00:00Z",
        captured_at_label: "2 Mei 2026 08:00 WIB",
        lat: -7.15,
        lng: 110.53,
        distance_m: 5,
        within_geofence: true,
        gps_accuracy_m: 8,
        face_blur_applied: true,
      },
    ];
    const publicVerRows: PublicVerificationRow[] = [
      {
        id: "ver-pub-a",
        project_id: "proj-a1",
        project_code: "DA-01",
        progress_update_id: "prog-a1",
        voter_token: "tok-a",
        user_label: "Warga A",
        account_age_days: 30,
        physical_state: "masih_dikerjakan",
        verdict: "sesuai",
        mismatch_reason: null,
        note: "Sesuai di Desa A",
        photo_url: "/api/evidence?path=verifications%2Fda-01%2F1.jpg",
        sign_present: true,
        observed_volume: 100,
        detail_photo_url: "/api/evidence?path=verifications%2Fda-01%2F2.jpg",
        distance_m: 10,
        within_geofence: true,
        low_accuracy: false,
        face_blur_applied: true,
        moderation: "terbit",
        moderation_reason: null,
        created_at: "2026-05-03T08:00:00Z",
        created_at_label: "3 Mei 2026 08:00 WIB",
      },
      {
        id: "ver-pub-b",
        project_id: "proj-b1",
        project_code: "DB-01",
        progress_update_id: "prog-b1",
        voter_token: "tok-b",
        user_label: "Warga B",
        account_age_days: 40,
        physical_state: "masih_dikerjakan",
        verdict: "tidak_sesuai",
        mismatch_reason: "progres_lebih_rendah",
        note: "Ketidaksesuaian di Desa B",
        photo_url: "/api/evidence?path=verifications%2Fdb-01%2F1.jpg",
        sign_present: true,
        observed_volume: 20,
        detail_photo_url: "/api/evidence?path=verifications%2Fdb-01%2F2.jpg",
        distance_m: 12,
        within_geofence: true,
        low_accuracy: false,
        face_blur_applied: true,
        moderation: "terbit",
        moderation_reason: null,
        created_at: "2026-05-04T08:00:00Z",
        created_at_label: "4 Mei 2026 08:00 WIB",
      },
    ];
    const adminVerRows: AdminVerificationRow[] = [
      {
        id: "ver-hid-a",
        project_id: "proj-a1",
        progress_update_id: "prog-a1",
        user_id: "usr-real-a",
        user_label: "Warga Tersembunyi A",
        physical_state: "masih_dikerjakan",
        verdict: "tidak_sesuai",
        mismatch_reason: "kualitas_kurang_baik",
        note: "Laporan tersembunyi desa A",
        photo_url: "/api/evidence?path=verifications%2Fda-01%2Fhid1.jpg",
        sign_present: true,
        observed_volume: 50,
        detail_photo_url: "/api/evidence?path=verifications%2Fda-01%2Fhid2.jpg",
        photo_hash: "8e9c9c8c8e86c6c4",
        distance_m: 14,
        within_geofence: true,
        gps_accuracy_m: 9,
        low_accuracy: false,
        face_blur_applied: true,
        moderation: "disembunyikan",
        moderation_reason: "Duplikat",
        created_at: "2026-05-05T08:00:00Z",
        created_at_label: "5 Mei 2026 08:00 WIB",
      },
      {
        id: "ver-hid-b",
        project_id: "proj-b1",
        progress_update_id: "prog-b1",
        user_id: "usr-real-b",
        user_label: "Warga Tersembunyi B",
        physical_state: "belum_ada",
        verdict: "tidak_sesuai",
        mismatch_reason: "belum_dikerjakan",
        note: "Laporan tersembunyi desa B",
        photo_url: "/api/evidence?path=verifications%2Fdb-01%2Fhid1.jpg",
        sign_present: false,
        observed_volume: 0,
        detail_photo_url: "/api/evidence?path=verifications%2Fdb-01%2Fhid2.jpg",
        photo_hash: "1122334455667788",
        distance_m: 16,
        within_geofence: true,
        gps_accuracy_m: 10,
        low_accuracy: false,
        face_blur_applied: true,
        moderation: "disembunyikan",
        moderation_reason: "Spam",
        created_at: "2026-05-06T08:00:00Z",
        created_at_label: "6 Mei 2026 08:00 WIB",
      },
    ];
    const responseRows: ResponseRow[] = [
      {
        id: "resp-a1",
        project_id: "proj-a1",
        author_name: "Sekdes A",
        author_role: "Pemerintah Desa Nyata A",
        message: "Tanggapan resmi Desa A",
        photo_url: null,
        created_at: "2026-05-07T08:00:00Z",
        created_at_label: "7 Mei 2026 08:00 WIB",
      },
      {
        id: "resp-b1",
        project_id: "proj-b1",
        author_name: "Sekdes B",
        author_role: "Pemerintah Desa Nyata B",
        message: "Tanggapan resmi Desa B",
        photo_url: null,
        created_at: "2026-05-08T08:00:00Z",
        created_at_label: "8 Mei 2026 08:00 WIB",
      },
    ];

    // Jalur publik desa A tidak boleh bocor proyek, anggaran, realisasi, atau verifikasi desa B
    const publicSnapA = assembleScopedVillageSnapshot({
      villageRow: villageA,
      fieldRows,
      projectRows,
      disbursementRows,
      progressRows,
      responseRows,
      publicVerificationRows: publicVerRows,
      includeHidden: false,
    });
    expect(publicSnapA.village.id).toBe("desa-nyata-a");
    expect(publicSnapA.projects.map((p) => p.code).join(",")).toBe("DA-01");
    expect(publicSnapA.summary2026.projectCount).toBe(1);
    expect(publicSnapA.summary2026.totalBudgetMillion).toBe(500);
    expect(publicSnapA.summary2026.totalDisbursedMillion).toBe(250);
    expect(publicSnapA.summary2026.realizationPct).toBe(50);
    expect(publicSnapA.projects[0]?.publicVerifications.map((v) => v.id).join(",")).toBe(
      "ver-pub-a",
    );

    const publicSnapB = assembleScopedVillageSnapshot({
      villageRow: villageB,
      fieldRows,
      projectRows,
      disbursementRows,
      progressRows,
      responseRows,
      publicVerificationRows: publicVerRows,
      includeHidden: false,
    });
    expect(publicSnapB.village.id).toBe("desa-nyata-b");
    expect(publicSnapB.projects.map((p) => p.code).join(",")).toBe("DB-01");
    expect(publicSnapB.summary2026.totalBudgetMillion).toBe(900);
    expect(publicSnapB.summary2026.totalDisbursedMillion).toBe(900);

    // Filter admin & moderasi terisolasi per peran dan desa
    const adminDesaA = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Admin Desa A",
      email: "admin-a@desa.id",
      role: "admin" as const,
      roleLabel: "Admin moderasi",
      accountAgeDays: 200,
      villageId: "desa-nyata-a",
    };
    const globalNonDemoAdmin = {
      ...adminDesaA,
      id: "33333333-3333-4333-8333-333333333333",
      villageId: null,
    };
    const demoAdmin = {
      id: "usr-admin-01",
      name: "Admin Demo",
      email: "admin@jejakdana.id",
      role: "admin" as const,
      roleLabel: "Admin moderasi",
      accountAgeDays: 400,
      villageId: "desa-contoh-makmur",
    };

    const allowedForA = filterVillagesForAdmin(allVillages, adminDesaA);
    expect(allowedForA.map((v) => v.id).join(",")).toBe("desa-nyata-a");
    const modSnapA = assembleScopedVillageSnapshot({
      villageRow: allowedForA[0]!,
      allowedVillageIds: allowedForA.map((v) => v.id),
      fieldRows,
      projectRows,
      disbursementRows,
      progressRows,
      responseRows,
      adminVerificationRows: adminVerRows,
      includeHidden: true,
    });
    expect(modSnapA.projects.map((p) => p.code).join(",")).toBe("DA-01");
    expect(modSnapA.projects[0]?.publicVerifications.map((v) => v.id).join(",")).toBe(
      "ver-hid-a",
    );

    const allowedForDemo = filterVillagesForAdmin(allVillages, demoAdmin);
    expect(allowedForDemo.map((v) => v.id).join(",")).toBe("desa-contoh-makmur");

    const allowedForGlobal = filterVillagesForAdmin(allVillages, globalNonDemoAdmin);
    expect(allowedForGlobal.map((v) => v.id).sort().join(",")).toBe(
      "desa-nyata-a,desa-nyata-b",
    );
    const modSnapGlobal = assembleScopedVillageSnapshot({
      villageRow: allowedForGlobal[0]!,
      allowedVillageIds: allowedForGlobal.map((v) => v.id),
      fieldRows,
      projectRows,
      disbursementRows,
      progressRows,
      responseRows,
      adminVerificationRows: adminVerRows,
      includeHidden: true,
    });
    expect(modSnapGlobal.projects.map((p) => p.code).join(",")).toBe("DA-01,DB-01");

    // canAccessHiddenEvidenceVillages untuk /api/evidence
    expect(canAccessHiddenEvidenceVillages(adminDesaA, [villageA])).toBe(true);
    expect(canAccessHiddenEvidenceVillages(adminDesaA, [villageB])).toBe(false);
    expect(
      canAccessHiddenEvidenceVillages(adminDesaA, [villageA, villageB]),
    ).toBe(false);
    expect(canAccessHiddenEvidenceVillages(demoAdmin, [villageA])).toBe(false);
    expect(canAccessHiddenEvidenceVillages(demoAdmin, [villageDemo])).toBe(true);
    expect(canAccessHiddenEvidenceVillages(globalNonDemoAdmin, [villageDemo])).toBe(false);
    expect(
      canAccessHiddenEvidenceVillages(globalNonDemoAdmin, [villageA, villageB]),
    ).toBe(true);
    expect(canAccessHiddenEvidenceVillages(adminDesaA, [])).toBe(false);
  });
});
