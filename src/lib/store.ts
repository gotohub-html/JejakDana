import fs from "node:fs";
import path from "node:path";
import { computeProjectSummary, detectDuplicatePhoto } from "./anomaly";
import { isWithinGeofence } from "./geo";
import { createSeedDatabase } from "./seed-data";
import {
  LOW_GPS_ACCURACY_M,
  MAX_VERIFICATIONS_PER_HOUR,
  formatTimestampId,
  type BadgeKind,
  type CitizenVerification,
  type ComputedProject,
  type DemoDatabase,
  type DemoUser,
  type MismatchReason,
  type ModerationStatus,
  type OfficialResponse,
  type PhysicalState,
  type ProgressUpdate,
  type VillageInfo,
} from "./types";

const DB_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DB_DIR, "demo-db.json");

function readDbFromDisk(): DemoDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as DemoDatabase;
      if (parsed && Array.isArray(parsed.projects) && parsed.village) {
        return parsed;
      }
    }
  } catch {
    // Fall back to clean seed if file cannot be read
  }
  const seed = createSeedDatabase();
  writeDbToDisk(seed);
  return seed;
}

function writeDbToDisk(db: DemoDatabase): void {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem edge case in serverless hosts
  }
}

export function resetDemoDatabase(): DemoDatabase {
  const seed = createSeedDatabase();
  writeDbToDisk(seed);
  return seed;
}

export interface VillageSnapshot {
  readonly village: VillageInfo;
  readonly projects: readonly ComputedProject[];
  readonly summary2026: {
    readonly projectCount: number;
    readonly totalBudgetMillion: number;
    readonly totalDisbursedMillion: number;
    readonly realizationPct: number;
    readonly badgeCounts: Record<BadgeKind, number>;
  };
}

export function getVillageSnapshot(): VillageSnapshot {
  const db = readDbFromDisk();
  const computed = db.projects.map((p) => computeProjectSummary(p, db.projects));
  const projects2026 = computed.filter((p) => p.fiscalYear === db.village.fiscalYear);

  const totalBudgetMillion = projects2026.reduce((s, p) => s + p.budgetMillion, 0);
  const totalDisbursedMillion = projects2026.reduce((s, p) => s + p.disbursedMillion, 0);
  const realizationPct =
    totalBudgetMillion > 0
      ? Number(((totalDisbursedMillion / totalBudgetMillion) * 100).toFixed(1))
      : 0;

  const badgeCounts: Record<BadgeKind, number> = {
    perlu_tindak_lanjut: 0,
    perlu_dicek: 0,
    terverifikasi_lokasi: 0,
    belum_ada_bukti: 0,
  };
  for (const p of projects2026) {
    badgeCounts[p.badge] += 1;
  }

  return {
    village: db.village,
    projects: computed,
    summary2026: {
      projectCount: projects2026.length,
      totalBudgetMillion,
      totalDisbursedMillion,
      realizationPct,
      badgeCounts,
    },
  };
}

export function getProjectSnapshot(code: string): ComputedProject | null {
  const snap = getVillageSnapshot();
  const upper = code.toUpperCase();
  return snap.projects.find((p) => p.code.toUpperCase() === upper) ?? null;
}

export type StoreResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly error: string; readonly code?: string };

export function submitCitizenVerification(params: {
  readonly projectCode: string;
  readonly user: DemoUser;
  readonly physicalState: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatchReason?: MismatchReason;
  readonly note: string;
  readonly photoDataUrl: string;
  readonly photoHash: string;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly faceBlurApplied: boolean;
  readonly simulateRateLimit?: boolean;
}): StoreResult<{
  readonly verification: CitizenVerification;
  readonly project: ComputedProject;
}> {
  const db = readDbFromDisk();
  const idx = db.projects.findIndex(
    (p) => p.code.toUpperCase() === params.projectCode.toUpperCase(),
  );
  const target = db.projects[idx];
  if (idx < 0 || !target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  let recentCount = 0;
  for (const project of db.projects) {
    for (const v of project.verifications) {
      if (
        v.userId === params.user.id &&
        new Date(v.createdAtIso).getTime() >= oneHourAgo
      ) {
        recentCount += 1;
      }
    }
  }
  if (params.simulateRateLimit || recentCount >= MAX_VERIFICATIONS_PER_HOUR) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMIT",
      error: `Batas ${MAX_VERIFICATIONS_PER_HOUR} verifikasi per jam tercapai. Tunggu beberapa saat sebelum mengirim laporan baru.`,
    };
  }

  const { distanceM, withinGeofence } = isWithinGeofence(
    params.lat,
    params.lng,
    target.lat,
    target.lng,
  );
  const lowAccuracy = params.gpsAccuracyM > LOW_GPS_ACCURACY_M;
  const nowIso = new Date().toISOString();

  const verification: CitizenVerification = {
    id: `ver-${target.code.toLowerCase()}-${Date.now()}`,
    projectCode: target.code,
    userId: params.user.id,
    userLabel: params.user.name.split(" (")[0] ?? "Warga",
    accountAgeDays: params.user.accountAgeDays,
    physicalState: params.physicalState,
    verdict: params.verdict,
    mismatchReason: params.mismatchReason,
    note: params.note,
    photoUrl: params.photoDataUrl,
    photoHash: params.photoHash,
    distanceM,
    withinGeofence,
    gpsAccuracyM: Math.round(params.gpsAccuracyM),
    lowAccuracy,
    faceBlurApplied: params.faceBlurApplied,
    createdAtIso: nowIso,
    createdAtLabel: formatTimestampId(nowIso),
    moderation: "terbit",
  };

  const updatedProjects = db.projects.map((p, i) =>
    i === idx
      ? {
          ...p,
          verifications: [verification, ...p.verifications],
        }
      : p,
  );

  writeDbToDisk({ ...db, projects: updatedProjects });
  const savedTarget = updatedProjects[idx] ?? target;
  const updatedProject = computeProjectSummary(savedTarget, updatedProjects);
  return { ok: true, data: { verification, project: updatedProject } };
}

export function submitOfficialProgress(params: {
  readonly projectCode: string;
  readonly progressPct: number;
  readonly caption: string;
  readonly photoDataUrl: string;
  readonly photoHash: string;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly faceBlurApplied: boolean;
  readonly decreaseReason?: string;
}): StoreResult<{
  readonly progress: ProgressUpdate;
  readonly project: ComputedProject;
  readonly duplicateWarning: ReturnType<typeof detectDuplicatePhoto>;
}> {
  const db = readDbFromDisk();
  const idx = db.projects.findIndex(
    (p) => p.code.toUpperCase() === params.projectCode.toUpperCase(),
  );
  const target = db.projects[idx];
  if (idx < 0 || !target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const currentComputed = computeProjectSummary(target, db.projects);
  if (
    currentComputed.latestProgressPct !== null &&
    params.progressPct < currentComputed.latestProgressPct &&
    (!params.decreaseReason || params.decreaseReason.trim().length < 8)
  ) {
    return {
      ok: false,
      status: 422,
      code: "PROGRESS_DECREASE_REASON_REQUIRED",
      error: `Progres baru (${params.progressPct}%) lebih rendah dari laporan sebelumnya (${currentComputed.latestProgressPct}%). Sertakan alasan koreksi minimal 8 karakter.`,
    };
  }

  const { distanceM, withinGeofence } = isWithinGeofence(
    params.lat,
    params.lng,
    target.lat,
    target.lng,
  );
  const duplicateWarning = detectDuplicatePhoto(
    params.photoHash,
    target.code,
    db.projects,
  );
  const nowIso = new Date().toISOString();

  const progress: ProgressUpdate = {
    id: `prog-${target.code.toLowerCase()}-${Date.now()}`,
    projectCode: target.code,
    progressPct: params.progressPct,
    photoUrl: params.photoDataUrl,
    photoHash: params.photoHash,
    caption: params.caption,
    capturedAtIso: nowIso,
    capturedAtLabel: formatTimestampId(nowIso),
    distanceM,
    withinGeofence,
    lat: params.lat,
    lng: params.lng,
    gpsAccuracyM: Math.round(params.gpsAccuracyM),
    faceBlurApplied: params.faceBlurApplied,
    decreaseReason: params.decreaseReason,
  };

  const updatedProjects = db.projects.map((p, i) =>
    i === idx
      ? {
          ...p,
          progressUpdates: [progress, ...p.progressUpdates],
        }
      : p,
  );

  writeDbToDisk({ ...db, projects: updatedProjects });
  const savedTarget = updatedProjects[idx] ?? target;
  const updatedProject = computeProjectSummary(savedTarget, updatedProjects);
  return {
    ok: true,
    data: { progress, project: updatedProject, duplicateWarning },
  };
}

export function markDisbursementPaid(params: {
  readonly projectCode: string;
  readonly stageId: string;
  readonly dateIso?: string;
}): StoreResult<ComputedProject> {
  const db = readDbFromDisk();
  const idx = db.projects.findIndex(
    (p) => p.code.toUpperCase() === params.projectCode.toUpperCase(),
  );
  const target = db.projects[idx];
  if (idx < 0 || !target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }
  const nowIso = params.dateIso ?? new Date().toISOString();
  const dateLabel = formatTimestampId(nowIso).split(" ").slice(0, 3).join(" ");

  const updatedProjects = db.projects.map((p, i) =>
    i === idx
      ? {
          ...p,
          disbursements: p.disbursements.map((d) =>
            d.id === params.stageId
              ? { ...d, status: "cair" as const, dateIso: nowIso, dateLabel }
              : d,
          ),
        }
      : p,
  );
  writeDbToDisk({ ...db, projects: updatedProjects });
  const savedTarget = updatedProjects[idx] ?? target;
  return {
    ok: true,
    data: computeProjectSummary(savedTarget, updatedProjects),
  };
}

export function addOfficialResponse(params: {
  readonly projectCode: string;
  readonly authorName: string;
  readonly authorRole: string;
  readonly message: string;
}): StoreResult<{ readonly response: OfficialResponse; readonly project: ComputedProject }> {
  const db = readDbFromDisk();
  const idx = db.projects.findIndex(
    (p) => p.code.toUpperCase() === params.projectCode.toUpperCase(),
  );
  const target = db.projects[idx];
  if (idx < 0 || !target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }
  const nowIso = new Date().toISOString();
  const response: OfficialResponse = {
    id: `resp-${target.code.toLowerCase()}-${Date.now()}`,
    projectCode: target.code,
    authorName: params.authorName,
    authorRole: params.authorRole,
    message: params.message,
    createdAtIso: nowIso,
    createdAtLabel: formatTimestampId(nowIso),
  };
  const updatedProjects = db.projects.map((p, i) =>
    i === idx ? { ...p, responses: [response, ...p.responses] } : p,
  );
  writeDbToDisk({ ...db, projects: updatedProjects });
  const savedTarget = updatedProjects[idx] ?? target;
  return {
    ok: true,
    data: {
      response,
      project: computeProjectSummary(savedTarget, updatedProjects),
    },
  };
}

export function moderateCitizenVerification(params: {
  readonly verificationId: string;
  readonly moderation: ModerationStatus;
  readonly moderationReason?: string;
}): StoreResult<{ readonly project: ComputedProject }> {
  const db = readDbFromDisk();
  let targetIdx = -1;
  const updatedProjects = db.projects.map((p, idx) => {
    const hasMatch = p.verifications.some((v) => v.id === params.verificationId);
    if (!hasMatch) {
      return p;
    }
    targetIdx = idx;
    return {
      ...p,
      verifications: p.verifications.map((v) =>
        v.id === params.verificationId
          ? {
              ...v,
              moderation: params.moderation,
              moderationReason:
                params.moderation === "disembunyikan"
                  ? params.moderationReason || "Disembunyikan oleh admin moderasi"
                  : undefined,
            }
          : v,
      ),
    };
  });

  const savedTarget = updatedProjects[targetIdx];
  if (!savedTarget) {
    return { ok: false, status: 404, error: "Laporan warga tidak ditemukan" };
  }
  writeDbToDisk({ ...db, projects: updatedProjects });
  return {
    ok: true,
    data: {
      project: computeProjectSummary(savedTarget, updatedProjects),
    },
  };
}
