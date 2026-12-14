import { distanceMeters } from "./geo";
import {
  DUPLICATE_LOCATION_RADIUS_M,
  DUPLICATE_PHOTO_THRESHOLD_PCT,
  GAP_WARN_POINTS,
  MIN_ACCOUNT_AGE_DAYS,
  LOW_GPS_ACCURACY_M,
  type ProjectFinding,
  RED_FLAG_QUORUM,
  UNIT_PRICE_MIN_GROUP_SIZE,
  UNIT_PRICE_OUTLIER_RATIO,
  formatBadgeLabel,
  formatCompactMillion,
  isValidPerceptualDHash,
  type AnomalySignal,
  type BadgeKind,
  type CitizenVerification,
  type ComputedProject,
  type ProjectRecord,
  type PublicCitizenVerification,
} from "./types";

export function hammingDistanceHex(hashA: string, hashB: string): number {
  const a = hashA.trim().toLowerCase();
  const b = hashB.trim().toLowerCase();
  if (a.length !== b.length || a.length === 0) {
    return 64;
  }
  let distance = 0;
  for (let i = 0; i < a.length; i += 1) {
    const na = Number.parseInt(a[i] ?? "0", 16);
    const nb = Number.parseInt(b[i] ?? "0", 16);
    if (Number.isNaN(na) || Number.isNaN(nb)) {
      return 64;
    }
    let xor = na ^ nb;
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
}

export function dhashSimilarityPct(hashA: string, hashB: string): number {
  const bits = Math.max(hashA.length * 4, 64);
  const diff = hammingDistanceHex(hashA, hashB);
  return Math.max(0, Math.round(((bits - diff) / bits) * 100));
}

export interface DuplicatePhotoMatch {
  readonly matchedCode: string;
  readonly matchedTitle: string;
  readonly matchedYear: number;
  readonly similarityPct: number;
  readonly matchKind: "exact_file" | "visual_dhash";
}

export function detectDuplicatePhoto(
  candidateHash: string,
  currentCode: string,
  allProjects: readonly ProjectRecord[],
  candidateContentHash?: string,
  currentUpdateId?: string,
): DuplicatePhotoMatch | null {
  const normalizedContentHash = candidateContentHash?.trim().toLowerCase() || "";
  if (normalizedContentHash) {
    for (const project of allProjects) {
      for (const update of project.progressUpdates) {
        if (update.id === currentUpdateId) continue;
        const updateContentHash = update.contentHash?.trim().toLowerCase() || "";
        if (updateContentHash && updateContentHash === normalizedContentHash) {
          return {
            matchedCode: project.code,
            matchedTitle: project.title,
            matchedYear: project.fiscalYear,
            similarityPct: 100,
            matchKind: "exact_file",
          };
        }
      }
    }
  }

  if (!isValidPerceptualDHash(candidateHash)) {
    return null;
  }

  let bestMatch: DuplicatePhotoMatch | null = null;

  for (const project of allProjects) {
    for (const update of project.progressUpdates) {
      if (update.id === currentUpdateId) continue;
      if (!isValidPerceptualDHash(update.photoHash)) {
        continue;
      }
      const similarityPct = dhashSimilarityPct(candidateHash, update.photoHash);
      if (
        similarityPct >= (project.code === currentCode ? 100 : DUPLICATE_PHOTO_THRESHOLD_PCT) &&
        (!bestMatch || similarityPct > bestMatch.similarityPct)
      ) {
        bestMatch = {
          matchedCode: project.code,
          matchedTitle: project.title,
          matchedYear: project.fiscalYear,
          similarityPct,
          matchKind: "visual_dhash",
        };
      }
    }
  }
  return bestMatch;
}

function titleTokenSet(title: string): Set<string> {
  const stopWords = new Set(["ta", "rt", "rw", "di", "dan", "desa", "dusun"]);
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  return new Set(words);
}

function titleJaccard(a: string, b: string): number {
  const setA = titleTokenSet(a);
  const setB = titleTokenSet(b);
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const word of setA) {
    if (setB.has(word)) {
      shared += 1;
    }
  }
  const union = setA.size + setB.size - shared;
  return union === 0 ? 0 : shared / union;
}

export function detectDuplicateLocation(
  project: ProjectRecord,
  allProjects: readonly ProjectRecord[],
): AnomalySignal | null {
  for (const other of allProjects) {
    if (other.code === project.code || other.fiscalYear === project.fiscalYear) {
      continue;
    }
    const distM = distanceMeters(
      project.lat,
      project.lng,
      other.lat,
      other.lng,
    );
    const similarity = titleJaccard(project.title, other.title);
    if (distM <= DUPLICATE_LOCATION_RADIUS_M && similarity >= 0.4) {
      return {
        kind: "titik_ganda",
        label: "Titik ganda",
        severity: "kuning",
        summary: `Jarak ${distM} m dari ${other.code} (TA ${other.fiscalYear})`,
        detail: `Koordinat proyek ini berjarak ${distM} m dari proyek serupa "${other.title}" (${other.code}, TA ${other.fiscalYear}). Perlu pengecekan apakah ini segmen lanjutan atau tumpang tindih anggaran.`,
        relatedCode: other.code,
      };
    }
  }
  return null;
}

export function detectUnitPriceOutlier(
  project: ProjectRecord,
  allProjects: readonly ProjectRecord[],
): { readonly unitPriceMillion: number | null; readonly signal: AnomalySignal | null } {
  if (!project.targetVolume || project.targetVolume <= 0 || !project.targetUnit) {
    return { unitPriceMillion: null, signal: null };
  }
  const unitPrice = Number((project.budgetMillion / project.targetVolume).toFixed(2));
  const peerPrices = allProjects
    .filter(
      (p) =>
        p.workType === project.workType &&
        p.targetVolume !== null &&
        p.targetVolume > 0 &&
        p.targetUnit === project.targetUnit,
    )
    .map((p) => p.budgetMillion / (p.targetVolume ?? 1))
    .sort((a, b) => a - b);

  if (peerPrices.length < UNIT_PRICE_MIN_GROUP_SIZE) {
    return { unitPriceMillion: unitPrice, signal: null };
  }
  const mid = Math.floor(peerPrices.length / 2);
  const median =
    peerPrices.length % 2 === 1
      ? (peerPrices[mid] ?? unitPrice)
      : ((peerPrices[mid - 1] ?? unitPrice) + (peerPrices[mid] ?? unitPrice)) / 2;

  if (median > 0 && unitPrice / median >= UNIT_PRICE_OUTLIER_RATIO) {
    const pctAbove = Math.round(((unitPrice - median) / median) * 100);
    return {
      unitPriceMillion: unitPrice,
      signal: {
        kind: "harga_satuan_tinggi",
        label: "Harga per satuan tinggi",
        severity: "kuning",
        summary: `${formatCompactMillion(unitPrice)}/${project.targetUnit} (+${pctAbove}% dari median ${formatCompactMillion(Number(median.toFixed(2)))}/${project.targetUnit})`,
        detail: `Biaya per satuan proyek ini dibandingkan terhadap ${peerPrices.length} proyek jenis "${project.workType}" di desa yang sama. Penanda ini bersifat informatif dan perlu dicek terhadap spesifikasi lebar, ketebalan, dan medan lokasi.`,
      },
    };
  }
  return { unitPriceMillion: unitPrice, signal: null };
}

export function isVerificationForLatestClaim(
  v: Pick<CitizenVerification, "progressUpdateId">,
  latestProgressId: string | null,
): boolean {
  if (v.progressUpdateId === undefined) {
    return true;
  }
  return (v.progressUpdateId ?? null) === latestProgressId;
}

export function isValidRedVote(v: CitizenVerification): boolean {
  return !!v.detailPhotoUrl && v.detailPhotoUrl !== v.photoUrl && eligibleMismatch(v);
}

function eligibleMismatch(v: CitizenVerification): boolean {
  return (
    v.verdict === "tidak_sesuai" &&
    v.moderation === "terbit" &&
    v.withinGeofence &&
    !v.lowAccuracy &&
    v.accountAgeDays >= MIN_ACCOUNT_AGE_DAYS
  );
}

export function detectVotingAnomalies(
  verifications: readonly CitizenVerification[],
): AnomalySignal | null {
  const newAccountVotes = verifications.filter(
    (v) => v.moderation === "terbit" && v.accountAgeDays < MIN_ACCOUNT_AGE_DAYS,
  );
  if (newAccountVotes.length >= 2) {
    return {
      kind: "pola_suara_tidak_wajar",
      label: "Pola suara akun baru",
      severity: "kuning",
      summary: `${newAccountVotes.length} suara berasal dari akun berusia di bawah ${MIN_ACCOUNT_AGE_DAYS} hari`,
      detail: `Suara dari akun baru tetap ditampilkan untuk transparansi, tetapi otomatis dikeluarkan dari penghitungan status merah guna mencegah koordinasi akun massal.`,
    };
  }
  return null;
}

// Group by the original round, including observations before the first claim.
// Never merge votes from separate rounds or expose evidence removed by moderation.
function projectFindings(project: ProjectRecord, latestId: string | null): ProjectFinding[] {
  const origins = new Map((project.findingOrigins ?? []).map(f => [f.claimId, f]));
  const rounds = new Map<string | null, Map<string, CitizenVerification>>();
  const updates = new Map(project.progressUpdates.map(p => [p.id, p]));
  for (const v of project.verifications) {
    if (!eligibleMismatch(v)) continue;
    const claimId = v.progressUpdateId === undefined ? latestId : v.progressUpdateId;
    if (claimId !== null && !updates.has(claimId)) continue;
    const accounts = rounds.get(claimId) ?? new Map<string, CitizenVerification>();
    accounts.set(v.userId, v);
    rounds.set(claimId, accounts);
  }
  // Also support in-memory fixtures and reads while a migration is rolling out.
  for (const [claimId, accounts] of rounds) {
    const valid = Array.from(accounts.values()).filter(isValidRedVote);
    if (valid.length < RED_FLAG_QUORUM || origins.has(claimId)) continue;
    const dates = valid.map(v => v.createdAtIso).sort();
    origins.set(claimId, { id: "", claimId, openedAt: dates[RED_FLAG_QUORUM - 1]! });
  }
  return Array.from(origins.values(), (origin): ProjectFinding => {
    const evidence = Array.from(rounds.get(origin.claimId)?.values() ?? []);
    const update = origin.claimId && updates.get(origin.claimId);
    const legacyCount = evidence.filter(v => !isValidRedVote(v)).length;
    const underReview = Math.max(legacyCount, evidence.length - legacyCount) < RED_FLAG_QUORUM;
    const replies = project.responses.filter(r => origin.id && r.findingId === origin.id);
    const latest = latestId ? updates.get(latestId) : undefined;
    const closed = !underReview && !!origin.closedAt && origin.covered === true &&
      (origin.confirmations ?? 0) >= RED_FLAG_QUORUM && !origin.objections && !origin.disputed;
    const reviewHint = closed ? "Perbaikan dikonfirmasi warga."
      : underReview ? "Bukti asal sedang ditinjau."
      : !replies.some(r => r.photoUrl && Date.parse(r.createdAtIso) >= Date.parse(origin.openedAt))
        ? "Menunggu jawaban desa dengan foto perbaikan."
      : !latest || latest.id === origin.claimId || Date.parse(latest.capturedAtIso) <= Date.parse(origin.openedAt)
        ? "Menunggu laporan progres baru setelah temuan dibuka."
      : !latest.withinGeofence || latest.gpsAccuracyM > LOW_GPS_ACCURACY_M
        ? "Menunggu foto progres baru dengan lokasi yang valid."
      : origin.reviewClaimId === latestId && (origin.disputed || origin.objections)
        ? "Hasil berbeda. Temuan tetap terbuka sampai ada putaran perbaikan baru."
      : "";
    return {
      ...origin,
      claimLabel: update ? update.progressPct + "% · " + update.capturedAtLabel : "Sebelum laporan pertama",
      status: closed ? "selesai" : underReview ? "ditinjau" : replies.length ? "dijawab" : "terbuka",
      reviewReady: !!origin.id && !reviewHint,
      reviewHint,
      evidenceIds: evidence.map(v => v.id),
      legacyCount,
    };
  }).sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
}

export function computeProjectSummary(
  project: ProjectRecord,
  allProjects: readonly ProjectRecord[],
): ComputedProject {
  const disbursedMillion = project.disbursements
    .filter((d) => d.status === "cair")
    .reduce((sum, d) => sum + d.amountMillion, 0);
  const disbursedPct =
    project.budgetMillion > 0
      ? Math.round((disbursedMillion / project.budgetMillion) * 100)
      : 0;

  const sortedProgress = [...project.progressUpdates].sort((a, b) =>
    b.capturedAtIso.localeCompare(a.capturedAtIso),
  );
  const latestPhoto = sortedProgress[0] ?? null;
  const latestProgressId = latestPhoto ? latestPhoto.id : null;
  const latestProgressPct = latestPhoto ? latestPhoto.progressPct : null;
  const gapPoints =
    latestProgressPct !== null ? disbursedPct - latestProgressPct : null;

  const latestClaimVerifications = project.verifications.filter((v) =>
    isVerificationForLatestClaim(v, latestProgressId),
  );

  const validRedAccounts = new Set<string>();
  for (const v of latestClaimVerifications) {
    if (isValidRedVote(v)) {
      validRedAccounts.add(v.userId);
    }
  }
  const validMismatchCount = validRedAccounts.size;
  const findings = projectFindings(project, latestProgressId);

  const publishedVerifications = latestClaimVerifications.filter(
    (v) => v.moderation === "terbit",
  );
  const sesuaiCount = publishedVerifications.filter(
    (v) => v.verdict === "sesuai",
  ).length;

  const anomalies: AnomalySignal[] = [];

  if (latestPhoto) {
    const dupPhoto = detectDuplicatePhoto(
      latestPhoto.photoHash,
      project.code,
      allProjects,
      latestPhoto.contentHash,
      latestPhoto.id,
    );
    if (dupPhoto) {
      const isExactFile = dupPhoto.matchKind === "exact_file";
      anomalies.push({
        kind: "foto_duplikat",
        label: isExactFile
          ? "Berkas foto identik dengan arsip lain"
          : "Foto mirip arsip lain",
        severity: "merah",
        summary: isExactFile
          ? `Berkas foto identik (100%) dengan foto ${dupPhoto.matchedCode} (TA ${dupPhoto.matchedYear})`
          : `Kemiripan ${dupPhoto.similarityPct}% dengan foto ${dupPhoto.matchedCode} (TA ${dupPhoto.matchedYear})`,
        detail: isExactFile
          ? `Hash SHA-256 berkas foto sama persis dengan foto arsip "${dupPhoto.matchedTitle}" (${dupPhoto.matchedCode}). Perlu konfirmasi foto lapangan terbaru.`
          : `Sidik gambar 64-bit (dHash) mendeteksi kemiripan tinggi dengan foto arsip "${dupPhoto.matchedTitle}" (${dupPhoto.matchedCode}). Perlu konfirmasi foto lapangan terbaru.`,
        relatedCode: dupPhoto.matchedCode === project.code ? undefined : dupPhoto.matchedCode,
      });
    }
  }

  const dupLocation = detectDuplicateLocation(project, allProjects);
  if (dupLocation) {
    anomalies.push(dupLocation);
  }

  const { unitPriceMillion, signal: priceSignal } = detectUnitPriceOutlier(
    project,
    allProjects,
  );
  if (priceSignal) {
    anomalies.push(priceSignal);
  }

  if (gapPoints !== null && gapPoints > GAP_WARN_POINTS) {
    anomalies.push({
      kind: "selisih_cair_fisik",
      label: `Selisih ${gapPoints} poin`,
      severity: "kuning",
      summary: `Dana cair ${disbursedPct}%, progres fisik ${latestProgressPct}%`,
      detail: `Selisih realisasi pencairan terhadap laporan progres fisik melebihi ambang ${GAP_WARN_POINTS} poin. Perlu verifikasi lapangan atau penjelasan perangkat desa.`,
    });
  }

  const voteSignal = detectVotingAnomalies(latestClaimVerifications);
  if (voteSignal) {
    anomalies.push(voteSignal);
  }

  const hasDuplicateLocation = dupLocation !== null;
  const hasDuplicatePhoto = anomalies.some((a) => a.kind === "foto_duplikat");
  const latestOutsideGeofence = latestPhoto !== null && !latestPhoto.withinGeofence;
  const hasHighGap = gapPoints !== null && gapPoints > GAP_WARN_POINTS;

  let badge: BadgeKind;
  if (validMismatchCount >= RED_FLAG_QUORUM || findings.some(f => f.status === "terbuka" || f.status === "dijawab")) {
    badge = "perlu_tindak_lanjut";
  } else if (
    findings.some(f => f.status === "ditinjau") ||
    (latestPhoto && latestPhoto.gpsAccuracyM > LOW_GPS_ACCURACY_M) ||
    latestOutsideGeofence ||
    hasHighGap ||
    hasDuplicateLocation ||
    hasDuplicatePhoto
  ) {
    badge = "perlu_dicek";
  } else if (latestPhoto !== null) {
    badge = "terverifikasi_lokasi";
  } else {
    badge = "belum_ada_bukti";
  }

  const publicVerifications: PublicCitizenVerification[] = project.verifications.map(
    (v) => ({
      id: v.id,
      projectCode: v.projectCode,
      progressUpdateId: v.progressUpdateId,
      userLabel: v.userLabel,
      accountAgeDays: v.accountAgeDays,
      physicalState: v.physicalState,
      verdict: v.verdict,
      mismatchReason: v.mismatchReason,
      note: v.note,
      photoUrl: v.photoUrl,
      signPresent: v.signPresent,
      observedVolume: v.observedVolume,
      peerVerificationId: v.peerVerificationId,
      peerVerdict: v.peerVerdict,
      isPeer: v.isPeer ?? !!v.peerVerificationId,
      detailPhotoUrl: v.detailPhotoUrl,
      distanceM: v.distanceM,
      withinGeofence: v.withinGeofence,
      lowAccuracy: v.lowAccuracy,
      faceBlurApplied: v.faceBlurApplied,
      createdAtIso: v.createdAtIso,
      createdAtLabel: v.createdAtLabel,
      moderation: v.moderation,
      moderationReason: v.moderationReason,
      countedForRedBadge:
        isVerificationForLatestClaim(v, latestProgressId) && isValidRedVote(v),
    }),
  );

  return {
    ...project,
    disbursedMillion,
    disbursedPct,
    latestProgressPct,
    gapPoints,
    latestPhoto,
    badge,
    badgeLabel: formatBadgeLabel(badge),
    validMismatchCount,
    findings,
    openFindingCount: findings.filter(f => f.status !== "selesai").length,
    totalPublishedVerifications: publishedVerifications.length,
    sesuaiCount,
    anomalies,
    unitPriceMillion,
    publicVerifications,
  };
}

export function buildLaporDraft(project: ComputedProject, originUrl: string): string {
  const latestLine = project.latestPhoto
    ? `${project.latestProgressPct}% (diunggah ${project.latestPhoto.capturedAtLabel}, jarak ${project.latestPhoto.distanceM} m dari lokasi pekerjaan)`
    : "Belum ada foto progres";

  const anomalyLines =
    project.anomalies.length > 0
      ? project.anomalies.map((a) => `- ${a.label}: ${a.summary}`).join("\n")
      : "- Tidak ada penanda tambahan";
  const hasMismatch = project.badge === "perlu_tindak_lanjut";
  const findingLines = project.findings.map(f => {
    const status = f.status === "selesai" ? "selesai setelah cek ulang warga"
      : f.status === "ditinjau" ? "dasar bukti sedang ditinjau"
      : f.status === "dijawab" ? "desa sudah menjawab, menunggu cek ulang" : "menunggu jawaban desa";
    const link = f.id ? "#temuan-warga-" + f.id : "#tindak-lanjut";
    const legacy = f.legacyCount > 0
      ? " " + f.legacyCount + " laporan lama memakai satu foto dan tidak masuk hitungan dua foto." : "";
    return "- " + f.claimLabel + " · " + f.evidenceIds.length + " laporan pendukung, " + status + "." + legacy
      + "\n  " + originUrl + "/proyek/" + project.code + link;
  });
  const citizenSummary = project.totalPublishedVerifications === 0
    ? "Belum ada penilaian warga yang diterbitkan."
    : `${project.totalPublishedVerifications} penilaian terbit, ${project.sesuaiCount} menyatakan sesuai, dan ${project.validMismatchCount} penilaian tidak sesuai memenuhi syarat kuorum.`;

  return [
    hasMismatch ? "LAPORAN DUGAAN KETIDAKSESUAIAN PROYEK DANA DESA" : "DRAF PERMINTAAN KLARIFIKASI PROYEK DANA DESA",
    project.villageLabel ?? "Identitas desa perlu dikonfirmasi",
    ``,
    `Kode Proyek: ${project.code}`,
    `Nama Proyek: ${project.title}`,
    `Bidang dan Tahun: ${project.fieldLabel}, TA ${project.fiscalYear}`,
    `Lokasi: ${project.locationLabel} (${project.lat.toFixed(5)}, ${project.lng.toFixed(5)})`,
    `Pagu Anggaran: ${formatCompactMillion(project.budgetMillion)}`,
    `Dana Cair: ${formatCompactMillion(project.disbursedMillion)} (${project.disbursedPct}%)`,
    `Progres Fisik Terakhir: ${latestLine}`,
    `Penilaian pada putaran terbaru: ${citizenSummary}`,
    ...findingLines,
    ``,
    `Penanda Otomatis Sistem:`,
    anomalyLines,
    ``,
    `Ringkasan Temuan Warga:`,
    hasMismatch
      ? "Terdapat penilaian warga yang menyatakan tidak sesuai. Mohon klarifikasi dan peninjauan berdasarkan bukti yang tercatat."
      : "Mohon klarifikasi atas realisasi pekerjaan dan pencairan berdasarkan data yang tersedia.",
    ``,
    `Tautan Bukti Publik JejakDana:`,
    `${originUrl}/proyek/${project.code}`,
  ].join("\n");
}
