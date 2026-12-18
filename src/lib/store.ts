import { workTarget, progressDecreased, volumePct } from "./work-progress";
import crypto from "node:crypto";
import {
  computeProjectSummary,
  detectDuplicatePhoto,
  dhashSimilarityPct,
} from "./anomaly";
import { projectGeofence, offsetCoordinatesMeters } from "./geo";
import {
  extractStoragePathFromEvidenceUrl,
  isValidPerceptualDHash,
} from "./server-image";
import {
  DEMO_USERS,
  SEED_HISTORICAL_CITIZENS,
  SEED_PROJECTS,
  SEED_VILLAGE,
} from "./seed-data";
import { getSupabaseAdmin } from "./supabase/admin";
import { createPublicClient } from "./supabase/server";
import {
  EvidenceImageInvalidError,
  EvidenceProcessingUnavailableError,
  deleteUploadedStoragePaths,
  uploadEvidencePhoto,
  type UploadEvidenceResult,
} from "./supabase/storage";
import {
  LOW_GPS_ACCURACY_M,
  MIN_ACCOUNT_AGE_DAYS,
  MAX_VERIFICATIONS_PER_HOUR,
  formatBadgeLabel,
  formatTimestampId,
  type BadgeKind,
  type CitizenVerification,
  type ComputedProject,
  type DemoUser,
  type FindingOrigin,
  RED_FLAG_QUORUM,
  GAP_WARN_POINTS,
  type DisbursementStage,
  type MismatchReason,
  type ModerationStatus,
  type OfficialResponse,
  type PeerVerdict,
  type PhysicalState,
  type ProgressUpdate,
  type ProjectRecord,
  type PublicCitizenVerification,
  type VillageField,
  type VillageFieldKey,
  type VillageInfo,
} from "./types";

const MS_PER_DAY = 86_400_000;

export interface VillageRow {
  readonly id: string;
  readonly name: string;
  readonly district: string;
  readonly regency: string;
  readonly fiscal_year: number;
  readonly total_budget_million: number | string;
  readonly is_demo: boolean;
  readonly last_updated_label: string;
}

export interface BudgetFieldRow {
  readonly id: string;
  readonly village_id: string;
  readonly field_key: VillageFieldKey;
  readonly label: string;
  readonly budget_million: number | string;
  readonly share_pct: number | string;
  readonly project_count: number;
  readonly note: string;
  readonly sort_order: number;
}

export interface ProjectRow {
  readonly route_points?: import("./types").RoutePoint[] | null;
  readonly demo_route?: boolean;
  readonly id: string;
  readonly code: string;
  readonly village_id: string;
  readonly budget_field_id: string;
  readonly field_key: VillageFieldKey;
  readonly field_label: string;
  readonly title: string;
  readonly location_label: string;
  readonly fiscal_year: number;
  readonly budget_million: number | string;
  readonly target_volume: number | string | null;
  readonly target_unit: string | null;
  readonly work_type: string;
  readonly lat: number;
  readonly lng: number;
  readonly map_x: number | string;
  readonly map_y: number | string;
  readonly hero_image: string;
}

export interface DisbursementRow {
  readonly id: string;
  readonly project_id: string;
  readonly stage_number: number;
  readonly label: string;
  readonly pct: number | string;
  readonly amount_million: number | string;
  readonly status: "cair" | "rencana";
  readonly disbursed_at: string | null;
  readonly date_label: string;
}

export interface ProgressUpdateRow {
  readonly id: string;
  readonly project_id: string;
  readonly progress_pct: number;
  readonly completed_volume?: number | string | null;
  readonly target_volume_snapshot?: number | string | null;
  readonly target_unit_snapshot?: string | null;
  readonly caption: string;
  readonly decrease_reason: string | null;
  readonly photo_url: string;
  readonly photo_hash: string;
  readonly content_hash?: string | null;
  readonly captured_at: string;
  readonly captured_at_label: string;
  readonly lat: number;
  readonly lng: number;
  readonly distance_m: number;
  readonly within_geofence: boolean;
  readonly gps_accuracy_m: number;
  readonly face_blur_applied: boolean;
}

export interface PublicVerificationRow {
  readonly id: string;
  readonly project_id: string;
  readonly project_code: string;
  readonly progress_update_id?: string | null;
  readonly voter_token?: string | null;
  readonly is_peer?: boolean;
  readonly user_label: string;
  readonly account_age_days: number;
  readonly physical_state: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatch_reason: MismatchReason | null;
  readonly note: string;
  readonly photo_url: string;
  readonly sign_present: boolean | null;
  readonly peer_verification_id?: string | null;
  readonly peer_verdict?: PeerVerdict | null;
  readonly observed_volume: number | string | null;
  readonly detail_photo_url: string | null;
  readonly distance_m: number;
  readonly within_geofence: boolean;
  readonly low_accuracy: boolean;
  readonly face_blur_applied: boolean;
  readonly moderation: ModerationStatus;
  readonly moderation_reason: string | null;
  readonly created_at: string;
  readonly created_at_label: string;
}

export interface AdminVerificationRow {
  readonly id: string;
  readonly project_id: string;
  readonly progress_update_id?: string | null;
  readonly user_id: string;
  readonly user_label: string;
  readonly physical_state: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatch_reason: MismatchReason | null;
  readonly note: string;
  readonly photo_url: string;
  readonly sign_present: boolean | null;
  readonly peer_verification_id?: string | null;
  readonly peer_verdict?: PeerVerdict | null;
  readonly observed_volume: number | string | null;
  readonly detail_photo_url: string | null;
  readonly photo_hash: string;
  readonly content_hash?: string | null;
  readonly distance_m: number;
  readonly within_geofence: boolean;
  readonly gps_accuracy_m: number;
  readonly low_accuracy: boolean;
  readonly face_blur_applied: boolean;
  readonly moderation: ModerationStatus;
  readonly moderation_reason: string | null;
  readonly created_at: string;
  readonly created_at_label: string;
  readonly profiles?:
    | { readonly created_at: string }
    | readonly { readonly created_at: string }[]
    | null;
}

export interface ProjectSummaryViewRow {
  readonly findings?: readonly FindingOrigin[];
  readonly project_id: string;
  readonly n_tidak_sesuai_valid: number;
  readonly needs_follow_up: boolean;
}

export interface ResponseRow {
  readonly finding_id?: string | null;
  readonly id: string;
  readonly project_id: string;
  readonly author_name: string;
  readonly author_role: string;
  readonly message: string;
  readonly photo_url: string | null;
  readonly created_at: string;
  readonly created_at_label: string;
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

export interface SnapshotOptions {
  readonly fresh?: boolean;
  readonly includeHidden?: boolean;
  readonly villageId?: string | null;
  readonly actor?: DemoUser | null;
}

export type SafeCitizenVerification = Omit<CitizenVerification, "userId">;

export type StoreResult<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly status: number;
      readonly error: string;
      readonly code?: string;
    };

export function computeAccountAgeDays(
  createdAtIso: string,
  nowMs: number = Date.now(),
): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (Number.isNaN(createdMs)) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - createdMs) / MS_PER_DAY));
}

/**
 * Menghapus field privat (`verifications` yang memuat `userId`) dari objek
 * proyek yang dikembalikan ke RSC atau API publik, serta menyaring laporan
 * tersembunyi bila bukan mode moderasi admin.
 */
export function sanitizeComputedProject(
  project: ComputedProject,
  options?: SnapshotOptions,
): ComputedProject {
  const includeHidden = options?.includeHidden ?? false;
  const filteredPublic = includeHidden
    ? project.publicVerifications
    : project.publicVerifications.filter((v) => v.moderation === "terbit");

  return {
    ...project,
    verifications: [],
    publicVerifications: filteredPublic,
  };
}

function toNumber(val: number | string | null | undefined, fallback = 0): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : fallback;
  }
  if (typeof val === "string") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function extractProfileCreatedAt(
  profilesField: AdminVerificationRow["profiles"],
): string | null {
  if (!profilesField) {
    return null;
  }
  if (Array.isArray(profilesField)) {
    return profilesField[0]?.created_at ?? null;
  }
  if (typeof profilesField === "object" && "created_at" in profilesField) {
    return (profilesField as { readonly created_at: string }).created_at;
  }
  return null;
}

function resolveBadgeFromValidMismatch(
  computed: ComputedProject,
  validMismatchCount: number,
): BadgeKind {
  if (validMismatchCount >= RED_FLAG_QUORUM || computed.findings.some(f => f.status === "terbuka" || f.status === "dijawab")) {
    return "perlu_tindak_lanjut";
  }
  const latestOutsideGeofence =
    computed.latestPhoto !== null && !computed.latestPhoto.withinGeofence;
  const hasHighGap = computed.gapPoints !== null && computed.gapPoints > GAP_WARN_POINTS;
  const hasDuplicateLocation = computed.anomalies.some(
    (a) => a.kind === "titik_ganda",
  );
  const hasDuplicatePhoto = computed.anomalies.some(
    (a) => a.kind === "foto_duplikat",
  );

  if (
    computed.openFindingCount > 0 ||
    (computed.latestPhoto && computed.latestPhoto.gpsAccuracyM > LOW_GPS_ACCURACY_M) ||
    latestOutsideGeofence ||
    hasHighGap ||
    hasDuplicateLocation ||
    hasDuplicatePhoto
  ) {
    return "perlu_dicek";
  }
  if (computed.latestPhoto !== null) {
    return "terverifikasi_lokasi";
  }
  return "belum_ada_bukti";
}

function buildEmptySnapshot(village?: VillageInfo): VillageSnapshot {
  const resolvedVillage = village ?? SEED_VILLAGE;
  return {
    village: resolvedVillage,
    projects: [],
    summary2026: {
      projectCount: 0,
      totalBudgetMillion: 0,
      totalDisbursedMillion: 0,
      realizationPct: 0,
      badgeCounts: {
        perlu_tindak_lanjut: 0,
        perlu_dicek: 0,
        terverifikasi_lokasi: 0,
        belum_ada_bukti: 0,
      },
    },
  };
}

async function ensureProfileExists(
  user: DemoUser,
  fallbackVillageId?: string | null,
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: existing, error: selectError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (selectError) {
    throw new Error(`Gagal memeriksa profil pengguna: ${selectError.message}`);
  }
  if (existing) {
    return;
  }

  const createdAt = new Date(
    Date.now() - Math.max(0, user.accountAgeDays) * MS_PER_DAY,
  ).toISOString();

  const { error: insertError } = await admin.from("profiles").insert({
    id: user.id,
    village_id: user.villageId ?? fallbackVillageId ?? null,
    role: user.role,
    display_name: user.name,
    role_label: user.roleLabel,
    email: user.email,
    created_at: createdAt,
  });

  if (insertError && insertError.code !== "23505") {
    throw new Error(`Gagal menyimpan profil pengguna: ${insertError.message}`);
  }
}

class UpdateConflictError extends Error {}
class MeasurementUnavailableError extends Error {}
class DuplicateVerificationError extends Error {}
class DuplicatePairPhotosError extends Error {}
class AccountRateLimitError extends Error {}

export class NonDemoResetForbiddenError extends Error {
  readonly code: string;

  constructor(message: string, code = "NON_DEMO_DATA_PRESENT") {
    super(message);
    this.name = "NonDemoResetForbiddenError";
    this.code = code;
  }
}

export function checkDistinctVerificationPhotos(params: {
  readonly mainContentHash: string;
  readonly detailContentHash: string;
  readonly mainDHash?: string | null;
  readonly detailDHash?: string | null;
}): StoreResult<true> {
  const mainSha = params.mainContentHash.trim().toLowerCase();
  const detailSha = params.detailContentHash.trim().toLowerCase();
  if (mainSha && detailSha && mainSha === detailSha) {
    return {
      ok: false,
      status: 400,
      code: "DUPLICATE_PAIR_PHOTOS",
      error:
        "Foto gambaran luas dan foto detail tidak boleh sama. Ambil dua sudut foto yang berbeda.",
    };
  }
  if (
    isValidPerceptualDHash(params.mainDHash) &&
    isValidPerceptualDHash(params.detailDHash)
  ) {
    const similarity = dhashSimilarityPct(
      params.mainDHash.trim().toLowerCase(),
      params.detailDHash.trim().toLowerCase(),
    );
    if (similarity >= 96) {
      return {
        ok: false,
        status: 400,
        code: "DUPLICATE_PAIR_PHOTOS",
        error:
          "Foto gambaran luas dan foto detail terlalu mirip. Ambil foto detail dari sudut atau jarak yang berbeda.",
      };
    }
  }
  return { ok: true, data: true };
}

export function checkDisbursementTransition(
  currentStatus: DisbursementStage["status"],
): StoreResult<true> {
  if (currentStatus === "cair") {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_DISBURSED",
      error:
        "Termin pencairan ini sudah berstatus cair dan tidak dapat dicairkan ulang.",
    };
  }
  return { ok: true, data: true };
}

export function isDemoUserAccountId(userId: string): boolean {
  return (
    userId.startsWith("usr-warga-") ||
    userId.startsWith("usr-perangkat-") ||
    userId.startsWith("usr-admin-")
  );
}

export function checkDemoVillageIsolation(
  userId: string,
  isDemoVillage: boolean,
): StoreResult<true> {
  if (isDemoUserAccountId(userId) && !isDemoVillage) {
    return {
      ok: false,
      status: 403,
      code: "DEMO_USER_FORBIDDEN",
      error: "Akun demo tidak diizinkan menulis ke data desa non-demo.",
    };
  }
  return { ok: true, data: true };
}

export function checkVillageStaffAccess(params: {
  readonly user: DemoUser;
  readonly targetVillageId: string;
  readonly targetVillageIsDemo: boolean;
  readonly requiredRole: "perangkat_desa" | "admin";
}): StoreResult<true> {
  if (params.user.role !== params.requiredRole) {
    return {
      ok: false,
      status: 403,
      code: "ROLE_FORBIDDEN",
      error:
        params.requiredRole === "admin"
          ? "Moderasi laporan warga hanya tersedia untuk akun admin."
          : "Operasi perangkat desa hanya tersedia untuk akun perangkat desa.",
    };
  }

  const demoCheck = checkDemoVillageIsolation(
    params.user.id,
    params.targetVillageIsDemo,
  );
  if (!demoCheck.ok) {
    return demoCheck;
  }

  if (params.requiredRole === "admin" && params.targetVillageIsDemo && !isDemoUserAccountId(params.user.id)) {
    return {
      ok: false,
      status: 403,
      code: "VILLAGE_SCOPE_FORBIDDEN",
      error: "Moderasi desa contoh hanya tersedia bagi admin demo.",
    };
  }
  const userVillageId = params.user.villageId?.trim() || null;
  if (params.requiredRole === "perangkat_desa") {
    if (!userVillageId || userVillageId !== params.targetVillageId) {
      return {
        ok: false,
        status: 403,
        code: "VILLAGE_SCOPE_FORBIDDEN",
        error:
          "Akun perangkat desa hanya dapat mengelola proyek pada desa yang ditugaskan.",
      };
    }
    return { ok: true, data: true };
  }

  if (userVillageId && userVillageId !== params.targetVillageId) {
    return {
      ok: false,
      status: 403,
      code: "VILLAGE_SCOPE_FORBIDDEN",
      error:
        "Akun admin hanya dapat memoderasi proyek pada desa yang ditugaskan.",
    };
  }

  return { ok: true, data: true };
}

export function assertDemoResetScope(
  villages: readonly { readonly id: string; readonly is_demo: boolean }[],
  targetVillageId: string = SEED_VILLAGE.id,
): StoreResult<true> {
  if (targetVillageId !== SEED_VILLAGE.id) {
    return {
      ok: false,
      status: 403,
      code: "DEMO_RESET_INVALID_VILLAGE",
      error: "Reset data hanya diizinkan untuk desa demo standar.",
    };
  }

  if (villages.some((v) => v.is_demo !== true)) {
    return {
      ok: false,
      status: 403,
      code: "NON_DEMO_DATA_PRESENT",
      error:
        "Reset data demo ditolak karena terdapat data desa non-demo di basis data.",
    };
  }

  return { ok: true, data: true };
}

export async function runWithStorageRollback<T>(
  work: (trackPath: (path: string | null) => void) => Promise<T>,
  cleanup: (paths: readonly string[]) => Promise<void> = deleteUploadedStoragePaths,
): Promise<T> {
  const uploadedPaths: string[] = [];
  const trackPath = (path: string | null): void => {
    if (path) {
      uploadedPaths.push(path);
    }
  };

  try {
    return await work(trackPath);
  } catch (err) {
    await cleanup(uploadedPaths);
    throw err;
  }
}

interface VillageScopeRow {
  readonly id: string;
  readonly name: string;
  readonly is_demo: boolean;
}

async function fetchVillageScope(
  villageId: string,
): Promise<VillageScopeRow | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("villages")
    .select("id, name, is_demo")
    .eq("id", villageId)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal memeriksa data desa: ${error.message}`);
  }
  return (data as VillageScopeRow | null) ?? null;
}

async function ensureDemoWriteAllowed(
  userId: string,
  villageId: string,
): Promise<StoreResult<true>> {
  if (!isDemoUserAccountId(userId)) {
    return { ok: true, data: true };
  }
  const village = await fetchVillageScope(villageId);
  return checkDemoVillageIsolation(userId, village?.is_demo === true);
}

async function ensureStaffAccess(
  user: DemoUser,
  villageId: string,
  requiredRole: "perangkat_desa" | "admin",
): Promise<StoreResult<VillageScopeRow>> {
  const village = await fetchVillageScope(villageId);
  if (!village) {
    return {
      ok: false,
      status: 404,
      error: "Data desa proyek tidak ditemukan.",
    };
  }
  const accessCheck = checkVillageStaffAccess({
    user,
    targetVillageId: village.id,
    targetVillageIsDemo: village.is_demo === true,
    requiredRole,
  });
  if (!accessCheck.ok) {
    return accessCheck;
  }
  return { ok: true, data: village };
}

async function fetchProjectRowByCode(code: string): Promise<ProjectRow | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("projects")
    .select("*")
    .eq("code", code.trim().toUpperCase())
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal mengambil data proyek ${code}: ${error.message}`);
  }
  return (data as ProjectRow | null) ?? null;
}

const SEED_WEBP_OVERRIDES: Record<string, string> = {
  "/images/field-treemap.png": "/images/field-treemap.webp",
  "/images/road-concrete.png": "/images/road-concrete.webp",
  "/images/map-village.png": "/images/map-village.webp",
};

function normalizeStaticSeedPhotoUrl(url: string): string {
  return SEED_WEBP_OVERRIDES[url] ?? url;
}

const PUBLIC_SNAPSHOT_TTL_MS = 15_000;
const publicSnapshotCache = new Map<
  string,
  { readonly expiresAt: number; readonly data: VillageSnapshot }
>();
const inflightPublicSnapshots = new Map<string, Promise<VillageSnapshot>>();
const pendingProjectReads = new Map<string, Promise<VillageSnapshot | null>>();

export function invalidatePublicSnapshotCache(): void {
  pendingProjectReads.clear();
  publicSnapshotCache.clear();
  inflightPublicSnapshots.clear();
}

export function selectPublicVillageRow<
  T extends { readonly id: string; readonly is_demo: boolean },
>(
  villages: readonly T[],
  options?: {
    readonly requestedVillageId?: string | null;
    readonly defaultVillageId?: string | null;
  },
): T | null {
  if (villages.length === 0) {
    return null;
  }

  const requestedId = options?.requestedVillageId?.trim() || null;
  if (requestedId) {
    return villages.find((v) => v.id === requestedId) ?? null;
  }

  const defaultId = options?.defaultVillageId?.trim() || null;
  if (defaultId) {
    const matchedDefault = villages.find((v) => v.id === defaultId);
    if (matchedDefault) {
      return matchedDefault;
    }
  }

  const nonDemoSorted = [...villages]
    .filter((v) => v.is_demo !== true)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (nonDemoSorted.length > 0) {
    return nonDemoSorted[0] ?? null;
  }

  return villages[0] ?? null;
}

export function filterVillagesForAdmin<
  T extends { readonly id: string; readonly is_demo: boolean },
>(
  villages: readonly T[],
  actor: DemoUser | null | undefined,
  requestedVillageId?: string | null,
): readonly T[] {
  if (!actor || actor.role !== "admin") {
    return [];
  }

  const requestedId = requestedVillageId?.trim() || null;
  return villages.filter(v => (!requestedId || v.id === requestedId) &&
    checkVillageStaffAccess({
      user: actor,
      targetVillageId: v.id,
      targetVillageIsDemo: v.is_demo,
      requiredRole: "admin",
    }).ok);
}

export function canAccessHiddenEvidenceVillages(
  user: DemoUser,
  targetVillages: readonly { readonly id: string; readonly is_demo: boolean }[],
): boolean {
  if (targetVillages.length === 0) {
    return false;
  }
  return targetVillages.every(
    (v) =>
      checkVillageStaffAccess({
        user,
        targetVillageId: v.id,
        targetVillageIsDemo: v.is_demo === true,
        requiredRole: "admin",
      }).ok,
  );
}

export interface AssembleScopedVillageSnapshotInput {
  readonly villageRow: VillageRow;
  readonly villageRows?: readonly VillageRow[];
  readonly allowedVillageIds?: readonly string[];
  readonly fieldRows: readonly BudgetFieldRow[];
  readonly projectRows: readonly ProjectRow[];
  readonly disbursementRows: readonly DisbursementRow[];
  readonly progressRows: readonly ProgressUpdateRow[];
  readonly responseRows: readonly ResponseRow[];
  readonly summaryRows?: readonly ProjectSummaryViewRow[];
  readonly adminVerificationRows?: readonly AdminVerificationRow[];
  readonly publicVerificationRows?: readonly PublicVerificationRow[];
  readonly includeHidden?: boolean;
}

export function assembleScopedVillageSnapshot(
  input: AssembleScopedVillageSnapshotInput,
): VillageSnapshot {
  const includeHidden = input.includeHidden ?? false;
  const allowedVillageIdSet = new Set(
    input.allowedVillageIds && input.allowedVillageIds.length > 0
      ? input.allowedVillageIds
      : [input.villageRow.id],
  );

  const scopedFieldRows = input.fieldRows.filter(
    (f) => f.village_id === input.villageRow.id,
  );
  const totalFieldBudget = scopedFieldRows.reduce(
    (sum, f) => sum + toNumber(f.budget_million),
    0,
  );
  const fields: VillageField[] = scopedFieldRows.map((f) => ({
    key: f.field_key,
    label: f.label,
    budgetMillion: toNumber(f.budget_million),
    // Persentase dihitung dari anggaran agar tidak bisa bertentangan dengan angka rupiahnya.
    sharePct:
      totalFieldBudget > 0
        ? (100 * toNumber(f.budget_million)) / totalFieldBudget
        : 0,
    projectCount: f.project_count,
    note: f.note,
  }));

  const village: VillageInfo = {
    id: input.villageRow.id,
    name: input.villageRow.name,
    district: input.villageRow.district,
    regency: input.villageRow.regency,
    fiscalYear: input.villageRow.fiscal_year,
    totalBudgetMillion: toNumber(input.villageRow.total_budget_million),
    isDemo: input.villageRow.is_demo,
    lastUpdatedLabel: input.villageRow.last_updated_label,
    fields,
  };

  const scopedProjectRows = input.projectRows.filter((p) =>
    allowedVillageIdSet.has(p.village_id),
  );
  const projectCodeById = new Map<string, string>();
  const idByCode = new Map<string, string>();
  for (const p of scopedProjectRows) {
    projectCodeById.set(p.id, p.code);
    idByCode.set(p.code, p.id);
  }

  const disbursementsByProject = new Map<string, DisbursementStage[]>();
  for (const d of input.disbursementRows) {
    if (!projectCodeById.has(d.project_id)) {
      continue;
    }
    const list = disbursementsByProject.get(d.project_id) ?? [];
    list.push({
      id: d.id,
      stageNumber: d.stage_number,
      label: d.label,
      pct: toNumber(d.pct),
      amountMillion: toNumber(d.amount_million),
      dateIso: d.disbursed_at,
      dateLabel: d.date_label,
      status: d.status,
    });
    disbursementsByProject.set(d.project_id, list);
  }

  const progressByProject = new Map<string, ProgressUpdate[]>();
  for (const u of input.progressRows) {
    const projectCode = projectCodeById.get(u.project_id);
    if (!projectCode) {
      continue;
    }
    const list = progressByProject.get(u.project_id) ?? [];
    list.push({
      id: u.id,
      projectCode,
      progressPct: u.progress_pct,
      completedVolume: u.completed_volume == null ? undefined : toNumber(u.completed_volume),
      targetVolumeSnapshot: u.target_volume_snapshot == null ? undefined : toNumber(u.target_volume_snapshot),
      targetUnitSnapshot: u.target_unit_snapshot ?? undefined,
      photoUrl: normalizeStaticSeedPhotoUrl(u.photo_url),
      photoHash: u.photo_hash,
      contentHash: u.content_hash ?? undefined,
      caption: u.caption,
      capturedAtIso: u.captured_at,
      capturedAtLabel: u.captured_at_label,
      distanceM: Math.round(u.distance_m),
      withinGeofence: u.within_geofence,
      lat: u.lat,
      lng: u.lng,
      gpsAccuracyM: Math.round(u.gps_accuracy_m),
      faceBlurApplied: u.face_blur_applied,
      decreaseReason: u.decrease_reason ?? undefined,
    });
    progressByProject.set(u.project_id, list);
  }

  const responsesByProject = new Map<string, OfficialResponse[]>();
  for (const r of input.responseRows) {
    const projectCode = projectCodeById.get(r.project_id);
    if (!projectCode) {
      continue;
    }
    const list = responsesByProject.get(r.project_id) ?? [];
    list.push({
      id: r.id,
      projectCode,
      findingId: r.finding_id ?? undefined,
      authorName: r.author_name,
      authorRole: r.author_role,
      message: r.message,
      photoUrl: r.photo_url ? normalizeStaticSeedPhotoUrl(r.photo_url) : undefined,
      createdAtIso: r.created_at,
      createdAtLabel: r.created_at_label,
    });
    responsesByProject.set(r.project_id, list);
  }

  const verificationsByProject = new Map<string, CitizenVerification[]>();
  if (includeHidden) {
    for (const v of input.adminVerificationRows ?? []) {
      const projectCode = projectCodeById.get(v.project_id);
      if (!projectCode) {
        continue;
      }
      const profileCreatedAt = extractProfileCreatedAt(v.profiles);
      const submittedAtMs = Date.parse(v.created_at);
      const accountAgeDays =
        profileCreatedAt && Number.isFinite(submittedAtMs)
          ? computeAccountAgeDays(profileCreatedAt, submittedAtMs)
          : 0;
      const list = verificationsByProject.get(v.project_id) ?? [];
      list.push({
        id: v.id,
        projectCode,
        progressUpdateId: v.progress_update_id ?? null,
        userId: v.user_id,
        userLabel: v.user_label,
        accountAgeDays,
        physicalState: v.physical_state,
        verdict: v.verdict,
        mismatchReason: v.mismatch_reason ?? undefined,
        note: v.note,
        photoUrl: normalizeStaticSeedPhotoUrl(v.photo_url),
        signPresent: v.sign_present ?? undefined,
        peerVerificationId: v.peer_verification_id ?? undefined,
        peerVerdict: v.peer_verdict ?? undefined,
        observedVolume:
          v.observed_volume == null ? undefined : toNumber(v.observed_volume),
        detailPhotoUrl: v.detail_photo_url
          ? normalizeStaticSeedPhotoUrl(v.detail_photo_url)
          : undefined,
        photoHash: v.photo_hash,
        contentHash: v.content_hash ?? undefined,
        distanceM: Math.round(v.distance_m),
        withinGeofence: v.within_geofence,
        gpsAccuracyM: Math.round(v.gps_accuracy_m),
        lowAccuracy: v.low_accuracy,
        faceBlurApplied: v.face_blur_applied,
        createdAtIso: v.created_at,
        createdAtLabel: v.created_at_label,
        moderation: v.moderation,
        moderationReason: v.moderation_reason ?? undefined,
      });
      verificationsByProject.set(v.project_id, list);
    }
  } else {
    for (const v of input.publicVerificationRows ?? []) {
      const projectCode = projectCodeById.get(v.project_id);
      if (!projectCode) {
        continue;
      }
      const list = verificationsByProject.get(v.project_id) ?? [];
      list.push({
        id: v.id,
        projectCode,
        progressUpdateId: v.progress_update_id ?? null,
        isPeer: v.is_peer,
        userId: v.voter_token || v.user_label,
        userLabel: v.user_label,
        accountAgeDays: v.account_age_days,
        physicalState: v.physical_state,
        verdict: v.verdict,
        mismatchReason: v.mismatch_reason ?? undefined,
        note: v.note,
        photoUrl: normalizeStaticSeedPhotoUrl(v.photo_url),
        signPresent: v.sign_present ?? undefined,
        peerVerificationId: v.peer_verification_id ?? undefined,
        peerVerdict: v.peer_verdict ?? undefined,
        observedVolume:
          v.observed_volume == null ? undefined : toNumber(v.observed_volume),
        detailPhotoUrl: v.detail_photo_url
          ? normalizeStaticSeedPhotoUrl(v.detail_photo_url)
          : undefined,
        photoHash: "0000000000000000",
        distanceM: Math.round(v.distance_m),
        withinGeofence: v.within_geofence,
        gpsAccuracyM: v.low_accuracy ? LOW_GPS_ACCURACY_M + 1 : 12,
        lowAccuracy: v.low_accuracy,
        faceBlurApplied: v.face_blur_applied,
        createdAtIso: v.created_at,
        createdAtLabel: v.created_at_label,
        moderation: v.moderation,
        moderationReason: v.moderation_reason ?? undefined,
      });
      verificationsByProject.set(v.project_id, list);
    }
  }

  const summaryByProjectId = new Map<string, ProjectSummaryViewRow>();
  for (const row of input.summaryRows ?? []) {
    if (projectCodeById.has(row.project_id)) {
      summaryByProjectId.set(row.project_id, row);
    }
  }

  // Satu antrean moderasi bisa memuat proyek dari beberapa desa.
  const owners = new Map((input.villageRows ?? [input.villageRow]).map(v => [v.id, v]));
  function projectIdentity(id: string) {
    const owner = owners.get(id);
    if (!owner) return {};
    return {
      villageInfo: { name: owner.name, fiscalYear: owner.fiscal_year, isDemo: owner.is_demo },
      villageLabel: [owner.name, owner.district, owner.regency].filter(Boolean).join(", ") +
        (owner.is_demo ? " (Data demo JejakDana)" : ""),
    };
  }
  const rawRecords: ProjectRecord[] = scopedProjectRows.map((p) => ({
    code: p.code,
    ...projectIdentity(p.village_id),
    route: p.route_points ?? undefined,
    routeDemo: p.demo_route,
    findingOrigins: summaryByProjectId.get(p.id)?.findings,
    title: p.title,
    locationLabel: p.location_label,
    field: p.field_key,
    fieldLabel: p.field_label,
    fiscalYear: p.fiscal_year,
    budgetMillion: toNumber(p.budget_million),
    targetVolume:
      p.target_volume !== null && p.target_volume !== undefined
        ? toNumber(p.target_volume)
        : null,
    targetUnit: p.target_unit,
    workType: p.work_type,
    lat: p.lat,
    lng: p.lng,
    mapX: toNumber(p.map_x, 50),
    mapY: toNumber(p.map_y, 50),
    heroImage: normalizeStaticSeedPhotoUrl(p.hero_image),
    disbursements: disbursementsByProject.get(p.id) ?? [],
    progressUpdates: progressByProject.get(p.id) ?? [],
    verifications: verificationsByProject.get(p.id) ?? [],
    responses: responsesByProject.get(p.id) ?? [],
  }));

  const computed: ComputedProject[] = rawRecords.map((record) => {
    const baseComputed = computeProjectSummary(record, rawRecords);
    const projectId = idByCode.get(record.code);
    const summaryRow = projectId ? summaryByProjectId.get(projectId) : undefined;

    if (!includeHidden && summaryRow) {
      const validMismatchCount = summaryRow.n_tidak_sesuai_valid;
      const badge = summaryRow.needs_follow_up ? "perlu_tindak_lanjut"
        : resolveBadgeFromValidMismatch(baseComputed, validMismatchCount);
      return sanitizeComputedProject(
        {
          ...baseComputed,
          validMismatchCount,
          badge,
          badgeLabel: formatBadgeLabel(badge),
        },
        { includeHidden: false },
      );
    }

    return sanitizeComputedProject(baseComputed, { includeHidden });
  });

  const projects2026 = computed.filter((p) => p.fiscalYear === village.fiscalYear);
  const totalBudgetMillion = projects2026.reduce(
    (s, p) => s + p.budgetMillion,
    0,
  );
  const totalDisbursedMillion = projects2026.reduce(
    (s, p) => s + p.disbursedMillion,
    0,
  );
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
    village,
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

async function fetchVillageSnapshot(
  options: SnapshotOptions,
  owner?: VillageRow,
): Promise<VillageSnapshot> {
  const includeHidden = options.includeHidden ?? false;
  const supabase = includeHidden
    ? getSupabaseAdmin()
    : createPublicClient();

  const { data: villagesData, error: villagesError } = owner
    ? { data: [owner], error: null }
    : await supabase.from("villages").select("*");
  if (villagesError) {
    throw new Error(`Gagal memuat data desa: ${villagesError.message}`);
  }

  const allVillages = (villagesData ?? []) as VillageRow[];
  if (allVillages.length === 0) throw new Error("Data desa belum tersedia.");

  let primaryVillage: VillageRow;
  let targetVillageIds: readonly string[];

  if (includeHidden) {
    const allowedVillages = filterVillagesForAdmin(
      allVillages,
      options.actor,
      options.villageId,
    );
    if (allowedVillages.length === 0) {
      return buildEmptySnapshot();
    }
    primaryVillage = allowedVillages[0]!;
    targetVillageIds = allowedVillages.map((v) => v.id);
  } else {
    const selected = selectPublicVillageRow(allVillages, {
      requestedVillageId: options.villageId,
      defaultVillageId: process.env.JEJAKDANA_DEFAULT_VILLAGE_ID?.trim() || null,
    });
    if (!selected) {
      throw new Error("Data desa yang diminta belum tersedia.");
    }
    primaryVillage = selected;
    targetVillageIds = [selected.id];
  }

  const [fieldsRes, projectsRes] = await Promise.all([
    supabase
      .from("budget_fields")
      .select("*")
      .eq("village_id", primaryVillage.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("projects")
      .select("*")
      .in("village_id", targetVillageIds)
      .order("code", { ascending: true }),
  ]);

  if (fieldsRes.error) {
    throw new Error(`Gagal memuat bidang APBDes: ${fieldsRes.error.message}`);
  }
  if (projectsRes.error) {
    throw new Error(`Gagal memuat daftar proyek: ${projectsRes.error.message}`);
  }

  const fieldRows = (fieldsRes.data ?? []) as BudgetFieldRow[];
  const projectRows = (projectsRes.data ?? []) as ProjectRow[];
  const projectIds = projectRows.map((p) => p.id);

  if (projectIds.length === 0) {
    return assembleScopedVillageSnapshot({
      villageRow: primaryVillage,
      allowedVillageIds: targetVillageIds,
      fieldRows,
      projectRows: [],
      disbursementRows: [],
      progressRows: [],
      responseRows: [],
      summaryRows: [],
      adminVerificationRows: [],
      publicVerificationRows: [],
      includeHidden,
    });
  }

  const [
    disbursementsRes,
    progressRes,
    responsesRes,
    summaryRes,
    verificationsRes,
  ] = await Promise.all([
    supabase
      .from("disbursements")
      .select("*")
      .in("project_id", projectIds)
      .order("stage_number", { ascending: true }),
    supabase
      .from("progress_updates")
      .select("*")
      .in("project_id", projectIds)
      .order("captured_at", { ascending: false }),
    supabase
      .from("responses")
      .select("*")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false }),
    supabase
      .from("project_summary")
      .select("*")
      .in("project_id", projectIds),
    includeHidden
      ? supabase
          .from("verifications")
          .select(
            "*, profiles(created_at)",
          )
          .in("project_id", projectIds)
          .order("created_at", { ascending: false })
      : supabase
          .from("public_verifications")
          .select("*")
          .in("project_id", projectIds)
          .order("created_at", { ascending: false }),
  ]);

  if (disbursementsRes.error) {
    throw new Error(`Gagal memuat data termin: ${disbursementsRes.error.message}`);
  }
  // Riwayat satu foto dan penutupan temuan tidak bisa direkonstruksi dari suara terbaru.
  if (summaryRes.error || !summaryRes.data) {
    throw new Error("Riwayat temuan belum dapat diperiksa. Muat ulang sebelum melanjutkan.");
  }
  const summarized = new Set(summaryRes.data.map((row: { project_id: string }) => row.project_id));
  if (projectIds.some(id => !summarized.has(id))) {
    throw new Error("Ringkasan proyek belum lengkap. Muat ulang sebelum melanjutkan.");
  }
  if (progressRes.error) {
    throw new Error(`Gagal memuat progres proyek: ${progressRes.error.message}`);
  }
  if (responsesRes.error) {
    throw new Error(`Gagal memuat hak jawab: ${responsesRes.error.message}`);
  }
  if (verificationsRes.error) {
    throw new Error(
      `Gagal memuat verifikasi warga: ${verificationsRes.error.message}`,
    );
  }

  return assembleScopedVillageSnapshot({
    villageRow: primaryVillage,
    villageRows: allVillages,
    allowedVillageIds: targetVillageIds,
    fieldRows,
    projectRows,
    disbursementRows: (disbursementsRes.data ?? []) as DisbursementRow[],
    progressRows: (progressRes.data ?? []) as ProgressUpdateRow[],
    responseRows: (responsesRes.data ?? []) as ResponseRow[],
    summaryRows: summaryRes.data as ProjectSummaryViewRow[],
    adminVerificationRows: includeHidden
      ? ((verificationsRes.data ?? []) as AdminVerificationRow[])
      : [],
    publicVerificationRows: includeHidden
      ? []
      : ((verificationsRes.data ?? []) as PublicVerificationRow[]),
    includeHidden,
  });
}

/**
 * Mengambil snapshot desa beserta seluruh proyek terkomputasi dari Supabase.
 * Mode publik (`includeHidden: false`) memakai anon client + view `public_verifications`
 * dan `project_summary` sehingga `user_id` serta koordinat bukti warga tidak pernah diakses.
 */
export async function getVillageSnapshot(options: SnapshotOptions = {}): Promise<VillageSnapshot> {
  if (options.includeHidden) return fetchVillageSnapshot(options);
  return publicVillageSnapshot(options);
}

async function publicVillageSnapshot(options: SnapshotOptions, owner?: VillageRow) {
  if (options.fresh) return fetchVillageSnapshot(options, owner);
  const cacheKey = options.villageId?.trim() || "__default__";
  const cached = publicSnapshotCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  const inflight = inflightPublicSnapshots.get(cacheKey);
  if (inflight) {
    return inflight;
  }
  const promise = fetchVillageSnapshot(options, owner)
    .then((data) => {
      if (inflightPublicSnapshots.get(cacheKey) !== promise) return data;
      publicSnapshotCache.set(cacheKey, {
        expiresAt: Date.now() + PUBLIC_SNAPSHOT_TTL_MS,
        data,
      });
      return data;
    })
    .finally(() => {
      if (inflightPublicSnapshots.get(cacheKey) === promise) {
        inflightPublicSnapshots.delete(cacheKey);
      }
    });
  inflightPublicSnapshots.set(cacheKey, promise);
  return promise;
}

export async function getProjectContext(code: string) {
  const { data, error } = await createPublicClient().from("projects")
    .select("title, villages(*)")
    .eq("code", code.trim().toUpperCase())
    .maybeSingle<{ title: string; villages: VillageRow | null }>();
  if (error) throw new Error("Desa pemilik proyek belum bisa diperiksa.");
  if (data && !data.villages) throw new Error("Data desa yang diminta belum tersedia.");
  return data?.villages ? { title: data.title, village: data.villages } : null;
}

export async function getProjectVillage(code: string, options: SnapshotOptions = {}) {
  if (options.villageId || options.includeHidden) return getVillageSnapshot(options);
  const normalized = code.trim().toUpperCase();
  if (!options.fresh) {
    const cached = publicSnapshotCache.get("__default__");
    if (cached && Date.now() < cached.expiresAt && cached.data.projects.some(p => p.code === normalized)) {
      return cached.data;
    }
  }
  // Hanya gabungkan pembacaan publik yang masih berjalan. Permintaan baru tetap melewati cache jika fresh.
  const key = (options.fresh ? "fresh:" : "public:") + normalized;
  const pending = pendingProjectReads.get(key);
  if (pending) return pending;
  const read = getProjectContext(normalized).then(project => {
    if (!project) return null;
    return publicVillageSnapshot({ fresh: options.fresh, villageId: project.village.id }, project.village);
  }).finally(() => {
    if (pendingProjectReads.get(key) === read) pendingProjectReads.delete(key);
  });
  pendingProjectReads.set(key, read);
  return read;
}

export async function getProjectSnapshot(
  code: string,
  options?: SnapshotOptions,
): Promise<ComputedProject | null> {
  const snap = await getProjectVillage(code, options);
  if (!snap) return null;
  const upper = code.trim().toUpperCase();
  return snap.projects.find((p) => p.code.toUpperCase() === upper) ?? null;
}

function projectTarget(row: ProjectRow) {
  return workTarget({ targetVolume: toNumber(row.target_volume), targetUnit: row.target_unit, workType: row.work_type });
}

export async function hasSubmittedClaim(code: string, claim: string | null, userId: string) {
  const query = getSupabaseAdmin().from("verifications")
    .select("id, projects!inner(code)").eq("projects.code", code).eq("user_id", userId);
  const { data, error } = await (claim ? query.eq("progress_update_id", claim) : query.is("progress_update_id", null)).limit(1);
  if (error) throw new Error("Gagal memeriksa riwayat penilaian warga.");
  return !!data?.length;
}

// Satu kueri untuk semua kandidat. Riwayat lama tidak mengunci progres yang baru.
export async function nextUnratedProject(projects: readonly ComputedProject[], userId: string) {
  if (!projects.length) return;
  const { data, error } = await getSupabaseAdmin().from("verifications")
    .select("progress_update_id, projects!inner(code)")
    .eq("user_id", userId)
    .in("projects.code", projects.map(p => p.code))
    .returns<{ progress_update_id: string | null; projects: { code: string } }[]>();
  if (error) return;
  const available = projects.find(p => !data.some(row =>
    row.projects.code === p.code && row.progress_update_id === (p.latestPhoto?.id ?? null)));
  if (available) return { code: available.code, title: available.title };
}

export async function reportedOriginalMismatch(code: string, claim: string | null, userId: string) {
  const query = getSupabaseAdmin().from("verifications")
    .select("id, projects!inner(code)").eq("projects.code", code).eq("user_id", userId).eq("verdict","tidak_sesuai");
  const { data, error } = await (claim ? query.eq("progress_update_id", claim) : query.is("progress_update_id", null)).limit(1);
  if (error) throw new Error("Gagal memeriksa pelapor asal.");
  return !!data?.length;
}

export async function submitCitizenVerification(params: {
  readonly projectCode: string;
  readonly user: DemoUser;
  readonly physicalState: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatchReason?: MismatchReason;
  readonly note: string;
  readonly photoDataUrl: string;
  readonly detailPhotoDataUrl: string;
  readonly signPresent: boolean;
  readonly observedVolume?: number;
  readonly resolutionFindingId?: string;
  readonly resolutionVerdict?: "teratasi" | "masih_ada";
  readonly peerVerificationId?: string;
  readonly peerVerdict?: PeerVerdict;
  readonly photoHash?: string;
  readonly detailPhotoHash?: string;
  readonly progressUpdateId: string | null;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly faceBlurApplied: boolean;
  readonly simulateRateLimit?: boolean;
}): Promise<
  StoreResult<{
    readonly verification: SafeCitizenVerification;
    readonly project: ComputedProject;
  }>
> {
  const target = await fetchProjectRowByCode(params.projectCode);
  if (!target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const demoCheck = await ensureDemoWriteAllowed(params.user.id, target.village_id);
  if (!demoCheck.ok) {
    return demoCheck;
  }

  await ensureProfileExists(params.user, target.village_id);
  const admin = getSupabaseAdmin();

  const oneHourAgoIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: recentCount, error: rateError } = await admin
    .from("verifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", params.user.id)
    .gte("created_at", oneHourAgoIso);

  if (rateError) {
    throw new Error(`Gagal memeriksa batas kirim verifikasi: ${rateError.message}`);
  }

  const simulated = params.simulateRateLimit === true && process.env.NEXT_PUBLIC_DEMO_TOOLS === "true";
  if (simulated || (recentCount ?? 0) >= MAX_VERIFICATIONS_PER_HOUR) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMIT",
      error: `Batas ${MAX_VERIFICATIONS_PER_HOUR} verifikasi per jam tercapai. Tunggu beberapa saat sebelum mengirim laporan baru.`,
    };
  }

  const { data: latestProgressRow, error: progressErr } = await admin
    .from("progress_updates")
    .select("*")
    .eq("project_id", target.id)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (progressErr) {
    throw new Error(`Gagal memeriksa klaim progres terbaru: ${progressErr.message}`);
  }

  const latestProgressUpdateId =
    (latestProgressRow as { readonly id: string } | null)?.id ?? null;

  if (params.progressUpdateId !== latestProgressUpdateId) {
    return {
      ok: false,
      status: 409,
      code: "STALE_PROGRESS_CLAIM",
      error:
        "Progres proyek baru saja diperbarui oleh perangkat desa. Muat ulang halaman agar penilaian mengacu ke klaim terbaru.",
    };
  }

  if (params.physicalState === "belum_ada" && params.verdict === "sesuai" &&
      (latestProgressRow?.progress_pct !== 0 || toNumber(latestProgressRow?.completed_volume) !== 0)) {
    return { ok: false, status: 422, error: "Konfirmasi belum ada pekerjaan hanya berlaku untuk laporan desa 0%." };
  }
  const measurement = latestProgressRow?.target_volume_snapshot && latestProgressRow?.target_unit_snapshot
    ? workTarget({ targetVolume: toNumber(latestProgressRow.target_volume_snapshot), targetUnit: latestProgressRow.target_unit_snapshot })
    : projectTarget(target);
  if (params.observedVolume !== undefined &&
      (!measurement || volumePct(measurement, params.observedVolume) === null ||
        (params.physicalState === "sudah_selesai" && params.observedVolume === 0) ||
        (params.physicalState === "belum_ada" && params.observedVolume !== 0))) {
    return { ok: false, status: 422, error: "Periksa volume yang terlihat, satuan, dan kondisi pekerjaan." };
  }

  const duplicateQuery = admin
    .from("verifications")
    .select("id")
    .eq("user_id", params.user.id);

  const { data: existingVote, error: dupVoteError } = latestProgressUpdateId
    ? await duplicateQuery
        .eq("progress_update_id", latestProgressUpdateId)
        .maybeSingle()
    : await duplicateQuery
        .eq("project_id", target.id)
        .is("progress_update_id", null)
        .maybeSingle();

  if (dupVoteError) {
    throw new Error(`Gagal memeriksa riwayat verifikasi: ${dupVoteError.message}`);
  }

  if (existingVote) {
    return {
      ok: false,
      status: 409,
      code: "DUPLICATE_VERIFICATION",
      error:
        "Anda sudah mengirim verifikasi untuk klaim progres terbaru proyek ini. Penilaian baru dibuka saat perangkat desa mengunggah pembaruan progres berikutnya.",
    };
  }

  const { distanceM, withinGeofence } = projectGeofence(params.lat, params.lng, { ...target, route: target.route_points ?? undefined });
  const lowAccuracy = params.gpsAccuracyM > LOW_GPS_ACCURACY_M;
  if (params.resolutionFindingId) {
    if (!withinGeofence || lowAccuracy || params.user.accountAgeDays < MIN_ACCOUNT_AGE_DAYS) {
      return { ok: false, status: 422, error: "Gunakan GPS akurat di lokasi dan akun warga berusia minimal 7 hari." };
    }
    const snapshot = await getProjectSnapshot(target.code, { villageId: target.village_id, fresh: true });
    const finding = snapshot?.findings.find(f => f.id === params.resolutionFindingId);
    if (!finding?.reviewReady) return { ok: false, status: 409, error: "Cek perbaikan belum tersedia. Periksa status temuan terbaru." };
  }
  if (params.peerVerificationId) {
    if (!withinGeofence || lowAccuracy) {
      return { ok: false, status: 422, error: "Cek ulang temuan memerlukan GPS yang akurat di lokasi proyek." };
    }
    const { data: parent, error } = await admin.from("verifications")
      .select("user_id, progress_update_id, peer_verification_id")
      .eq("project_id", target.id).eq("moderation", "terbit").eq("id", params.peerVerificationId).maybeSingle();
    if (error) return { ok: false, status: 503, error: "Pengecekan antarwarga belum tersedia. Coba lagi nanti." };
    if (!parent || parent.user_id === params.user.id || parent.progress_update_id !== latestProgressUpdateId || parent.peer_verification_id) {
      return { ok: false, status: 409, error: "Pilih temuan warga lain yang masih terbit untuk progres terbaru." };
    }
  }
  const nowIso = new Date().toISOString();
  const createdAtLabel = formatTimestampId(nowIso);
  const userLabel = params.user.name.split(" (")[0] ?? "Warga";

  const verificationId = `ver-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  let uploaded: UploadEvidenceResult;
  let uploadedDetail: UploadEvidenceResult;

  try {
    const persisted = await runWithStorageRollback(async (trackPath) => {
      const mainUpload = await uploadEvidencePhoto(
        {
          input: params.photoDataUrl,
          folder: "verifications",
          projectCode: target.code,
        },
        { allowSeedReference: false },
      );
      trackPath(mainUpload.storagePath);

      const detailUpload = await uploadEvidencePhoto(
        {
          input: params.detailPhotoDataUrl,
          folder: "verifications",
          projectCode: target.code,
        },
        { allowSeedReference: false },
      );
      trackPath(detailUpload.storagePath);

      const pairCheck = checkDistinctVerificationPhotos({
        mainContentHash: mainUpload.contentHash,
        detailContentHash: detailUpload.contentHash,
        mainDHash: mainUpload.perceptualDHash,
        detailDHash: detailUpload.perceptualDHash,
      });
      if (!pairCheck.ok) {
        throw new DuplicatePairPhotosError(pairCheck.error);
      }

      if (!mainUpload.perceptualDHash) {
        throw new EvidenceImageInvalidError(
          "Sidik visual foto bukti utama gagal dihitung di server.",
        );
      }
      const serverPhotoHash = mainUpload.perceptualDHash;

      const { error: insertError } = await admin.from("verifications").insert({
        id: verificationId,
        project_id: target.id,
        progress_update_id: latestProgressUpdateId,
        user_id: params.user.id,
        user_label: userLabel,
        physical_state: params.physicalState,
        verdict: params.verdict,
        mismatch_reason: params.mismatchReason ?? null,
        note: params.note,
        photo_url: mainUpload.publicUrl,
        detail_photo_url: detailUpload.publicUrl,
        sign_present: params.signPresent,
        observed_volume: params.observedVolume ?? null,
        ...(params.resolutionFindingId && {
          resolution_finding_id: params.resolutionFindingId,
          resolution_verdict: params.resolutionVerdict,
        }),
        ...(params.peerVerificationId && {
          peer_verification_id: params.peerVerificationId,
          peer_verdict: params.peerVerdict,
        }),
        photo_hash: serverPhotoHash,
        content_hash: mainUpload.contentHash,
        detail_content_hash: detailUpload.contentHash,
        evidence_lat: params.lat,
        evidence_lng: params.lng,
        distance_m: distanceM,
        within_geofence: withinGeofence,
        gps_accuracy_m: Math.round(params.gpsAccuracyM),
        low_accuracy: lowAccuracy,
        face_blur_applied: params.faceBlurApplied,
        moderation: "terbit",
        created_at: nowIso,
        created_at_label: createdAtLabel,
      });

      if (insertError) {
        if (insertError.message.includes("INDEPENDENT_REVIEW_REQUIRED")) {
          throw new UpdateConflictError("Cek perbaikan memerlukan warga lain di luar pelapor asal dengan usia akun minimal 7 hari.");
        }
        if (insertError.message.includes("INVALID_RESOLUTION_EVIDENCE")) {
          throw new UpdateConflictError("Ambil dua foto baru dalam jarak 50 m dari bagian yang dilaporkan warga.");
        }
        if (insertError.message.includes("REUSED_EVIDENCE")) {
          throw new DuplicatePairPhotosError("Foto ini sudah dipakai dalam laporan lain. Ambil bukti baru di lokasi.");
        }
        if (insertError.code === "23514") {
          throw new UpdateConflictError("Temuan atau progres sudah berubah. Muat ulang halaman proyek.");
        }
        if (insertError.code === "23505") {
          throw new DuplicateVerificationError(
            "Anda sudah mengirim verifikasi untuk klaim progres terbaru proyek ini.",
          );
        }
        if (
          insertError.code === "P0001" ||
          insertError.message.includes("RATE_LIMIT_ACCOUNT")
        ) {
          throw new AccountRateLimitError(
            `Batas ${MAX_VERIFICATIONS_PER_HOUR} verifikasi per jam tercapai. Tunggu beberapa saat sebelum mengirim laporan baru.`,
          );
        }
        throw new Error(`Gagal menyimpan verifikasi warga: ${insertError.message}`);
      }

      return { mainUpload, detailUpload };
    });

    uploaded = persisted.mainUpload;
    uploadedDetail = persisted.detailUpload;
  } catch (err) {
    if (err instanceof UpdateConflictError) return { ok: false, status: 409, error: err.message };
    if (err instanceof EvidenceImageInvalidError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    if (err instanceof EvidenceProcessingUnavailableError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    if (err instanceof DuplicateVerificationError) {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_VERIFICATION",
        error: err.message,
      };
    }
    if (err instanceof DuplicatePairPhotosError) {
      return {
        ok: false,
        status: 400,
        code: "DUPLICATE_PAIR_PHOTOS",
        error: err.message,
      };
    }
    if (err instanceof AccountRateLimitError) {
      return {
        ok: false,
        status: 429,
        code: "RATE_LIMIT",
        error: err.message,
      };
    }
    throw err;
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code, {
    villageId: target.village_id,
  });
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const matchedPublic: PublicCitizenVerification | undefined =
    updatedProject.publicVerifications.find((v) => v.id === verificationId);

  const verification: SafeCitizenVerification = {
    id: verificationId,
    projectCode: target.code,
    progressUpdateId: latestProgressUpdateId,
    userLabel,
    accountAgeDays: matchedPublic?.accountAgeDays ?? params.user.accountAgeDays,
    physicalState: params.physicalState,
    verdict: params.verdict,
    mismatchReason: params.mismatchReason,
    note: params.note,
    photoUrl: uploaded.publicUrl,
    detailPhotoUrl: uploadedDetail.publicUrl,
    signPresent: params.signPresent,
    observedVolume: params.observedVolume,
    peerVerificationId: params.peerVerificationId,
    peerVerdict: params.peerVerdict,
    photoHash: uploaded.perceptualDHash!,
    contentHash: uploaded.contentHash,
    distanceM,
    withinGeofence,
    gpsAccuracyM: Math.round(params.gpsAccuracyM),
    lowAccuracy,
    faceBlurApplied: params.faceBlurApplied,
    createdAtIso: nowIso,
    createdAtLabel,
    moderation: "terbit",
  };

  return {
    ok: true,
    data: {
      verification,
      project: updatedProject,
    },
  };
}

export async function submitOfficialProgress(params: {
  readonly projectCode: string;
  readonly uploadedBy: DemoUser;
  readonly progressPct?: number;
  readonly completedVolume?: number;
  readonly caption: string;
  readonly photoDataUrl: string;
  readonly photoHash?: string;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly faceBlurApplied: boolean;
  readonly decreaseReason?: string;
}): Promise<
  StoreResult<{
    readonly progress: ProgressUpdate;
    readonly project: ComputedProject;
    readonly duplicateWarning: ReturnType<typeof detectDuplicatePhoto>;
  }>
> {
  const target = await fetchProjectRowByCode(params.projectCode);
  if (!target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const staffCheck = await ensureStaffAccess(
    params.uploadedBy,
    target.village_id,
    "perangkat_desa",
  );
  if (!staffCheck.ok) {
    return staffCheck;
  }

  const measurement = projectTarget(target);
  const progressPct = measurement ? volumePct(measurement, params.completedVolume) : params.progressPct;
  if (progressPct == null || (measurement ? params.progressPct !== undefined : params.completedVolume !== undefined)) {
    return { ok: false, status: 422, error: measurement
      ? "Masukkan volume selesai sesuai satuan dan target proyek."
      : "Proyek ini memerlukan persentase progres manual." };
  }

  const currentSnapshot = await getVillageSnapshot({
    villageId: target.village_id,
  });
  const currentProject = currentSnapshot.projects.find(
    (p) => p.code.toUpperCase() === target.code.toUpperCase(),
  );

  if (
    currentProject &&
    currentProject.latestProgressPct !== null &&
    progressDecreased(currentProject.latestPhoto, progressPct, params.completedVolume) &&
    (!params.decreaseReason || params.decreaseReason.trim().length < 8)
  ) {
    return {
      ok: false,
      status: 422,
      code: "PROGRESS_DECREASE_REASON_REQUIRED",
      error: "Progres atau volume pekerjaan turun. Sertakan alasan koreksi minimal 8 karakter.",
    };
  }

  await ensureProfileExists(params.uploadedBy, target.village_id);
  const admin = getSupabaseAdmin();

  const { distanceM, withinGeofence } = projectGeofence(params.lat, params.lng, { ...target, route: target.route_points ?? undefined });
  const nowIso = new Date().toISOString();
  const capturedAtLabel = formatTimestampId(nowIso);
  const progressId = `prog-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

  let uploaded: UploadEvidenceResult;
  let serverPhotoHash: string;
  let duplicateWarning: ReturnType<typeof detectDuplicatePhoto>;

  try {
    const persisted = await runWithStorageRollback(async (trackPath) => {
      const uploadedResult = await uploadEvidencePhoto(
        {
          input: params.photoDataUrl,
          folder: "progress",
          projectCode: target.code,
        },
        { allowSeedReference: false },
      );
      trackPath(uploadedResult.storagePath);

      if (!uploadedResult.perceptualDHash) {
        throw new EvidenceImageInvalidError(
          "Sidik visual foto progres gagal dihitung di server.",
        );
      }
      const resolvedDHash = uploadedResult.perceptualDHash;

      const dup = detectDuplicatePhoto(
        resolvedDHash,
        target.code,
        currentSnapshot.projects,
        uploadedResult.contentHash,
      );

      const { error: insertError } = await admin.from("progress_updates").insert({
        id: progressId,
        project_id: target.id,
        uploaded_by: params.uploadedBy.id,
        progress_pct: progressPct,
        ...(measurement && {
          completed_volume: params.completedVolume,
          target_volume_snapshot: measurement.total,
          target_unit_snapshot: measurement.unit,
        }),
        caption: params.caption,
        decrease_reason: params.decreaseReason ?? null,
        photo_url: uploadedResult.publicUrl,
        photo_hash: resolvedDHash,
        content_hash: uploadedResult.contentHash,
        captured_at: nowIso,
        captured_at_label: capturedAtLabel,
        lat: params.lat,
        lng: params.lng,
        distance_m: distanceM,
        within_geofence: withinGeofence,
        gps_accuracy_m: Math.round(params.gpsAccuracyM),
        face_blur_applied: params.faceBlurApplied,
      });

      if (insertError) {
        if (insertError.code === "23514") throw new UpdateConflictError("Target atau volume berubah. Muat ulang halaman dan periksa pengukuran.");
        if (insertError.code === "PGRST204") throw new MeasurementUnavailableError();
        throw new Error(`Gagal menyimpan progres proyek: ${insertError.message}`);
      }

      return {
        uploaded: uploadedResult,
        serverPhotoHash: resolvedDHash,
        duplicateWarning: dup,
      };
    });
    uploaded = persisted.uploaded;
    serverPhotoHash = persisted.serverPhotoHash;
    duplicateWarning = persisted.duplicateWarning;
  } catch (err) {
    if (err instanceof MeasurementUnavailableError) {
      return { ok: false, status: 503, error: "Penyimpanan volume belum aktif. Pengelola perlu menerapkan migrasi 0008." };
    }
    if (err instanceof UpdateConflictError) return { ok: false, status: 409, error: err.message };
    if (err instanceof EvidenceImageInvalidError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    if (err instanceof EvidenceProcessingUnavailableError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    throw err;
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code, {
    villageId: target.village_id,
  });
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const progress: ProgressUpdate = {
    id: progressId,
    projectCode: target.code,
    progressPct,
    completedVolume: params.completedVolume,
    targetVolumeSnapshot: measurement?.total,
    targetUnitSnapshot: measurement?.unit,
    photoUrl: uploaded.publicUrl,
    photoHash: serverPhotoHash,
    contentHash: uploaded.contentHash,
    caption: params.caption,
    capturedAtIso: nowIso,
    capturedAtLabel,
    distanceM,
    withinGeofence,
    lat: params.lat,
    lng: params.lng,
    gpsAccuracyM: Math.round(params.gpsAccuracyM),
    faceBlurApplied: params.faceBlurApplied,
    decreaseReason: params.decreaseReason,
  };

  return {
    ok: true,
    data: {
      progress,
      project: updatedProject,
      duplicateWarning,
    },
  };
}

export async function markDisbursementPaid(params: {
  readonly projectCode: string;
  readonly stageId: string;
  readonly actedBy: DemoUser;
}): Promise<StoreResult<ComputedProject>> {
  const target = await fetchProjectRowByCode(params.projectCode);
  if (!target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const staffCheck = await ensureStaffAccess(
    params.actedBy,
    target.village_id,
    "perangkat_desa",
  );
  if (!staffCheck.ok) {
    return staffCheck;
  }

  const admin = getSupabaseAdmin();
  const { data: stageRow, error: findErr } = await admin
    .from("disbursements")
    .select("id, status")
    .eq("id", params.stageId)
    .eq("project_id", target.id)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Gagal memeriksa termin proyek: ${findErr.message}`);
  }
  if (!stageRow) {
    return { ok: false, status: 404, error: "Termin pencairan tidak ditemukan" };
  }

  const transitionCheck = checkDisbursementTransition(
    (stageRow as { readonly id: string; readonly status: DisbursementStage["status"] })
      .status,
  );
  if (!transitionCheck.ok) {
    return transitionCheck;
  }

  // Tanggal cair memakai jam server agar tidak bisa dimundurkan dari browser.
  const nowIso = new Date().toISOString();
  const dateLabel = formatTimestampId(nowIso).split(" ").slice(0, 3).join(" ");

  const { data: updatedRows, error: updateErr } = await admin
    .from("disbursements")
    .update({
      status: "cair",
      disbursed_at: nowIso,
      date_label: dateLabel,
    })
    .eq("id", params.stageId)
    .eq("project_id", target.id)
    .eq("status", "rencana")
    .select("id");

  if (updateErr) {
    throw new Error(`Gagal memperbarui status termin: ${updateErr.message}`);
  }
  if (!updatedRows || updatedRows.length === 0) {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_DISBURSED",
      error:
        "Termin pencairan ini sudah berstatus cair dan tidak dapat dicairkan ulang.",
    };
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code, {
    villageId: target.village_id,
  });
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  return { ok: true, data: updatedProject };
}

export async function addOfficialResponse(params: {
  readonly findingId?: string;
  readonly projectCode: string;
  readonly uploadedBy: DemoUser;
  readonly authorName: string;
  readonly authorRole?: string;
  readonly message: string;
  readonly photoDataUrl?: string;
}): Promise<
  StoreResult<{
    readonly response: OfficialResponse;
    readonly project: ComputedProject;
  }>
> {
  const target = await fetchProjectRowByCode(params.projectCode);
  if (!target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const staffCheck = await ensureStaffAccess(
    params.uploadedBy,
    target.village_id,
    "perangkat_desa",
  );
  if (!staffCheck.ok) {
    return staffCheck;
  }

  if (params.findingId) {
    const { data, error } = await getSupabaseAdmin().from("project_findings").select("id")
      .eq("project_id", target.id).eq("id", params.findingId).maybeSingle();
    if (error || !data) return { ok: false, status: 409, error: "Temuan tidak tersedia untuk proyek ini. Muat ulang halaman." };
  }

  const resolvedAuthorRole = `Pemerintah ${staffCheck.data.name}`;

  await ensureProfileExists(params.uploadedBy, target.village_id);
  const admin = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const createdAtLabel = formatTimestampId(nowIso);
  const responseId = `resp-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

  let persistedPhotoUrl: string | null;
  try {
    persistedPhotoUrl = await runWithStorageRollback(async (trackPath) => {
      let photoUrl: string | null = null;
      if (params.photoDataUrl) {
        const uploaded = await uploadEvidencePhoto(
          {
            input: params.photoDataUrl,
            folder: "responses",
            projectCode: target.code,
          },
          { allowSeedReference: false },
        );
        trackPath(uploaded.storagePath);
        photoUrl = uploaded.publicUrl;
      }

      const { error: insertError } = await admin.from("responses").insert({
        id: responseId,
        ...(params.findingId && { finding_id: params.findingId }),
        project_id: target.id,
        uploaded_by: params.uploadedBy.id,
        author_name: params.authorName,
        author_role: resolvedAuthorRole,
        message: params.message,
        photo_url: photoUrl,
        created_at: nowIso,
        created_at_label: createdAtLabel,
      });

      if (insertError) {
        throw new Error(`Gagal menyimpan hak jawab resmi: ${insertError.message}`);
      }

      return photoUrl;
    });
  } catch (err) {
    if (err instanceof EvidenceImageInvalidError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    if (err instanceof EvidenceProcessingUnavailableError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    throw err;
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code, {
    villageId: target.village_id,
  });
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const response: OfficialResponse = {
    findingId: params.findingId,
    id: responseId,
    projectCode: target.code,
    authorName: params.authorName,
    authorRole: resolvedAuthorRole,
    message: params.message,
    photoUrl: persistedPhotoUrl ?? undefined,
    createdAtIso: nowIso,
    createdAtLabel,
  };

  return {
    ok: true,
    data: {
      response,
      project: updatedProject,
    },
  };
}

export async function moderateCitizenVerification(params: {
  readonly verificationId: string;
  readonly actedBy: DemoUser;
  readonly moderation: ModerationStatus;
  readonly moderationReason?: string;
}): Promise<StoreResult<{ readonly project: ComputedProject }>> {
  const admin = getSupabaseAdmin();
  const { data: existing, error: findErr } = await admin
    .from("verifications")
    .select("id, project_id")
    .eq("id", params.verificationId)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Gagal memeriksa laporan warga: ${findErr.message}`);
  }
  if (!existing) {
    return { ok: false, status: 404, error: "Laporan warga tidak ditemukan" };
  }

  const projectId = (existing as { readonly project_id: string }).project_id;
  const { data: projRow, error: projErr } = await admin
    .from("projects")
    .select("code, village_id")
    .eq("id", projectId)
    .maybeSingle();

  if (projErr) {
    throw new Error(`Gagal memeriksa proyek laporan: ${projErr.message}`);
  }
  if (!projRow) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const typedProject = projRow as {
    readonly code: string;
    readonly village_id: string;
  };
  const staffCheck = await ensureStaffAccess(
    params.actedBy,
    typedProject.village_id,
    "admin",
  );
  if (!staffCheck.ok) {
    return staffCheck;
  }

  const moderationReason =
    params.moderation === "disembunyikan"
      ? params.moderationReason || "Disembunyikan oleh admin moderasi"
      : null;

  const { data: changed, error: updateErr } = await admin
    .from("verifications")
    .update({
      moderation: params.moderation,
      moderation_reason: moderationReason,
    })
    .eq("id", params.verificationId)
    .eq("moderation", params.moderation === "terbit" ? "disembunyikan" : "terbit")
    .select("id");

  if (updateErr) {
    throw new Error(`Gagal memperbarui moderasi laporan: ${updateErr.message}`);
  }
  if (!changed?.length) {
    return { ok: false, status: 409, error: "Status laporan sudah berubah. Periksa daftar terbaru." };
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(typedProject.code, {
    includeHidden: true,
    actor: params.actedBy,
    villageId: typedProject.village_id,
  });
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  return {
    ok: true,
    data: { project: updatedProject },
  };
}

/**
 * Mengembalikan database Supabase dan foto upload di Storage milik desa demo
 * ke kondisi seed awal (`Desa Contoh Makmur` beserta 12 proyek `CM-01` s.d. `CM-12`)
 * dalam satu transaksi PostgreSQL atomik.
 */
export async function resetDemoDatabase(): Promise<VillageSnapshot> {
  const admin = getSupabaseAdmin();
  const allSeedUsers = [...DEMO_USERS, ...SEED_HISTORICAL_CITIZENS];

  const { data: villageRows, error: listVillagesErr } = await admin
    .from("villages")
    .select("id, is_demo");
  if (listVillagesErr) {
    throw new Error(`Gagal memeriksa cakupan desa sebelum reset: ${listVillagesErr.message}`);
  }

  const scopeCheck = assertDemoResetScope(
    (villageRows ?? []) as readonly { readonly id: string; readonly is_demo: boolean }[],
    SEED_VILLAGE.id,
  );
  if (!scopeCheck.ok) {
    throw new NonDemoResetForbiddenError(
      scopeCheck.error,
      scopeCheck.code ?? "NON_DEMO_DATA_PRESENT",
    );
  }

  const { data: demoProjectRows, error: demoProjectsErr } = await admin
    .from("projects")
    .select("id")
    .eq("village_id", SEED_VILLAGE.id);
  if (demoProjectsErr) {
    throw new Error(`Gagal membaca daftar proyek desa demo: ${demoProjectsErr.message}`);
  }

  const demoProjectIds = ((demoProjectRows ?? []) as readonly { readonly id: string }[]).map(
    (row) => row.id,
  );
  const demoStoragePathSet = new Set<string>();

  if (demoProjectIds.length > 0) {
    const [progressUrlsRes, verUrlsRes, responseUrlsRes] = await Promise.all([
      admin
        .from("progress_updates")
        .select("photo_url")
        .in("project_id", demoProjectIds),
      admin
        .from("verifications")
        .select("photo_url, detail_photo_url")
        .in("project_id", demoProjectIds),
      admin
        .from("responses")
        .select("photo_url")
        .in("project_id", demoProjectIds),
    ]);

    if (progressUrlsRes.error || verUrlsRes.error || responseUrlsRes.error) {
      throw new Error("Gagal mengumpulkan daftar foto unggahan desa demo sebelum reset.");
    }

    for (const row of (progressUrlsRes.data ?? []) as readonly { readonly photo_url: string | null }[]) {
      const storagePath = extractStoragePathFromEvidenceUrl(row.photo_url);
      if (storagePath) {
        demoStoragePathSet.add(storagePath);
      }
    }
    for (const row of (verUrlsRes.data ?? []) as readonly {
      readonly photo_url: string | null;
      readonly detail_photo_url: string | null;
    }[]) {
      const mainPath = extractStoragePathFromEvidenceUrl(row.photo_url);
      if (mainPath) {
        demoStoragePathSet.add(mainPath);
      }
      const detailPath = extractStoragePathFromEvidenceUrl(row.detail_photo_url);
      if (detailPath) {
        demoStoragePathSet.add(detailPath);
      }
    }
    for (const row of (responseUrlsRes.data ?? []) as readonly { readonly photo_url: string | null }[]) {
      const respPath = extractStoragePathFromEvidenceUrl(row.photo_url);
      if (respPath) {
        demoStoragePathSet.add(respPath);
      }
    }
  }

  const villagePayload = {
    id: SEED_VILLAGE.id,
    name: SEED_VILLAGE.name,
    district: SEED_VILLAGE.district,
    regency: SEED_VILLAGE.regency,
    fiscal_year: SEED_VILLAGE.fiscalYear,
    total_budget_million: SEED_VILLAGE.totalBudgetMillion,
    total_apbdes_idr: Math.round(SEED_VILLAGE.totalBudgetMillion * 1_000_000),
    is_demo: SEED_VILLAGE.isDemo,
    last_updated_label: SEED_VILLAGE.lastUpdatedLabel,
  };

  const nowMs = Date.now();
  const profilePayloads = allSeedUsers.map((u) => ({
    id: u.id,
    village_id: SEED_VILLAGE.id,
    role: u.role,
    display_name: u.name,
    role_label: u.roleLabel,
    email: u.email,
    created_at: new Date(nowMs - u.accountAgeDays * MS_PER_DAY).toISOString(),
  }));

  const fieldIdByKey = new Map<VillageFieldKey, string>();
  const fieldPayloads = SEED_VILLAGE.fields.map((f, idx) => {
    const id = `bf-${f.key}`;
    fieldIdByKey.set(f.key, id);
    return {
      id,
      village_id: SEED_VILLAGE.id,
      field_key: f.key,
      label: f.label,
      budget_million: f.budgetMillion,
      budget_idr: Math.round(f.budgetMillion * 1_000_000),
      share_pct: f.sharePct,
      project_count: f.projectCount,
      note: f.note,
      sort_order: idx + 1,
    };
  });

  const projectIdByCode = new Map<string, string>();
  const projectPayloads = SEED_PROJECTS.map((p) => {
    const id = `proj-${p.code.toLowerCase()}`;
    projectIdByCode.set(p.code, id);
    return {
      id,
      code: p.code,
      village_id: SEED_VILLAGE.id,
      budget_field_id: fieldIdByKey.get(p.field) ?? "bf-pembangunan",
      field_key: p.field,
      field_label: p.fieldLabel,
      title: p.title,
      location_label: p.locationLabel,
      fiscal_year: p.fiscalYear,
      budget_million: p.budgetMillion,
      budget_idr: Math.round(p.budgetMillion * 1_000_000),
      work_type: p.workType,
      target_volume: p.targetVolume,
      target_unit: p.targetUnit,
      lat: p.lat,
      lng: p.lng,
      map_x: p.mapX,
      map_y: p.mapY,
      hero_image: p.heroImage,
    };
  });

  const disbursementPayloads: Record<string, unknown>[] = [];
  const progressPayloads: Record<string, unknown>[] = [];
  const verificationPayloads: Record<string, unknown>[] = [];
  const responsePayloads: Record<string, unknown>[] = [];

  for (const p of SEED_PROJECTS) {
    const projectId = projectIdByCode.get(p.code)!;

    for (const d of p.disbursements) {
      disbursementPayloads.push({
        id: d.id,
        project_id: projectId,
        stage_number: d.stageNumber,
        label: d.label,
        pct: d.pct,
        amount_million: d.amountMillion,
        amount_idr: Math.round(d.amountMillion * 1_000_000),
        status: d.status,
        disbursed_at: d.dateIso,
        date_label: d.dateLabel,
      });
    }

    const sortedUpdates = [...p.progressUpdates].sort((a, b) =>
      b.capturedAtIso.localeCompare(a.capturedAtIso),
    );
    const latestProgressId = sortedUpdates[0]?.id ?? null;

    for (const u of p.progressUpdates) {
      progressPayloads.push({
        id: u.id,
        project_id: projectId,
        uploaded_by: "usr-perangkat-01",
        progress_pct: u.progressPct,
        caption: u.caption,
        decrease_reason: u.decreaseReason ?? null,
        photo_url: u.photoUrl,
        photo_hash: u.photoHash,
        captured_at: u.capturedAtIso,
        captured_at_label: u.capturedAtLabel,
        lat: u.lat,
        lng: u.lng,
        distance_m: u.distanceM,
        within_geofence: u.withinGeofence,
        gps_accuracy_m: u.gpsAccuracyM,
        face_blur_applied: u.faceBlurApplied,
      });
    }

    for (const v of p.verifications) {
      const approxCoords = offsetCoordinatesMeters(
        p.lat,
        p.lng,
        Math.round(v.distanceM * 0.7),
        Math.round(v.distanceM * 0.7),
      );
      verificationPayloads.push({
        id: v.id,
        project_id: projectId,
        progress_update_id: latestProgressId,
        user_id: v.userId,
        user_label: v.userLabel,
        physical_state: v.physicalState,
        verdict: v.verdict,
        mismatch_reason: v.mismatchReason ?? null,
        note: v.note,
        photo_url: v.photoUrl,
        detail_photo_url: v.detailPhotoUrl ?? null,
        sign_present: v.signPresent ?? null,
        observed_volume: v.observedVolume ?? null,
        photo_hash: v.photoHash,
        evidence_lat: approxCoords.lat,
        evidence_lng: approxCoords.lng,
        distance_m: v.distanceM,
        within_geofence: v.withinGeofence,
        gps_accuracy_m: v.gpsAccuracyM,
        low_accuracy: v.lowAccuracy,
        face_blur_applied: v.faceBlurApplied,
        moderation: v.moderation,
        moderation_reason: v.moderationReason ?? null,
        created_at: v.createdAtIso,
        created_at_label: v.createdAtLabel,
      });
    }

    for (const r of p.responses) {
      responsePayloads.push({
        id: r.id,
        project_id: projectId,
        uploaded_by: "usr-perangkat-01",
        author_name: r.authorName,
        author_role: r.authorRole,
        message: r.message,
        photo_url: r.photoUrl ?? null,
        created_at: r.createdAtIso,
        created_at_label: r.createdAtLabel,
      });
    }
  }

  const { error: rpcError } = await admin.rpc("reset_demo_village_atomic", {
    p_village_id: SEED_VILLAGE.id,
    p_payload: {
      village: villagePayload,
      profiles: profilePayloads,
      budget_fields: fieldPayloads,
      projects: projectPayloads,
      disbursements: disbursementPayloads,
      progress_updates: progressPayloads,
      verifications: verificationPayloads,
      responses: responsePayloads,
    },
  });

  if (rpcError) {
    if (
      rpcError.message.includes("NON_DEMO_DATA_PRESENT") ||
      rpcError.message.includes("DEMO_RESET_INVALID_VILLAGE")
    ) {
      throw new NonDemoResetForbiddenError(
        "Reset data demo ditolak karena terdapat data desa non-demo di basis data.",
        rpcError.message.includes("DEMO_RESET_INVALID_VILLAGE")
          ? "DEMO_RESET_INVALID_VILLAGE"
          : "NON_DEMO_DATA_PRESENT",
      );
    }
    throw new Error(`Gagal mereset data demo secara atomik: ${rpcError.message}`);
  }

  await deleteUploadedStoragePaths(Array.from(demoStoragePathSet));
  invalidatePublicSnapshotCache();
  return getVillageSnapshot();
}
