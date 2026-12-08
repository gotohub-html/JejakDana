import crypto from "node:crypto";
import { computeProjectSummary, detectDuplicatePhoto } from "./anomaly";
import { isWithinGeofence, offsetCoordinatesMeters } from "./geo";
import {
  DEMO_USERS,
  SEED_HISTORICAL_CITIZENS,
  SEED_PROJECTS,
  SEED_VILLAGE,
} from "./seed-data";
import { getSupabaseAdmin } from "./supabase/admin";
import { createSupabaseServerClient } from "./supabase/server";
import {
  clearUploadedStorageFiles,
  uploadEvidencePhoto,
} from "./supabase/storage";
import {
  LOW_GPS_ACCURACY_M,
  MAX_VERIFICATIONS_PER_HOUR,
  formatBadgeLabel,
  formatTimestampId,
  type BadgeKind,
  type CitizenVerification,
  type ComputedProject,
  type DemoUser,
  type DisbursementStage,
  type MismatchReason,
  type ModerationStatus,
  type OfficialResponse,
  type PhysicalState,
  type ProgressUpdate,
  type ProjectRecord,
  type PublicCitizenVerification,
  type VillageField,
  type VillageFieldKey,
  type VillageInfo,
} from "./types";

const MS_PER_DAY = 86_400_000;

interface VillageRow {
  readonly id: string;
  readonly name: string;
  readonly district: string;
  readonly regency: string;
  readonly fiscal_year: number;
  readonly total_budget_million: number | string;
  readonly is_demo: boolean;
  readonly last_updated_label: string;
}

interface BudgetFieldRow {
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

interface ProjectRow {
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

interface DisbursementRow {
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

interface ProgressUpdateRow {
  readonly id: string;
  readonly project_id: string;
  readonly progress_pct: number;
  readonly caption: string;
  readonly decrease_reason: string | null;
  readonly photo_url: string;
  readonly photo_hash: string;
  readonly captured_at: string;
  readonly captured_at_label: string;
  readonly lat: number;
  readonly lng: number;
  readonly distance_m: number;
  readonly within_geofence: boolean;
  readonly gps_accuracy_m: number;
  readonly face_blur_applied: boolean;
}

interface PublicVerificationRow {
  readonly id: string;
  readonly project_id: string;
  readonly project_code: string;
  readonly user_label: string;
  readonly account_age_days: number;
  readonly physical_state: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatch_reason: MismatchReason | null;
  readonly note: string;
  readonly photo_url: string;
  readonly sign_present: boolean | null;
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

interface AdminVerificationRow {
  readonly id: string;
  readonly project_id: string;
  readonly user_id: string;
  readonly user_label: string;
  readonly physical_state: PhysicalState;
  readonly verdict: "sesuai" | "tidak_sesuai";
  readonly mismatch_reason: MismatchReason | null;
  readonly note: string;
  readonly photo_url: string;
  readonly sign_present: boolean | null;
  readonly observed_volume: number | string | null;
  readonly detail_photo_url: string | null;
  readonly photo_hash: string;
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

interface ProjectSummaryViewRow {
  readonly project_id: string;
  readonly n_tidak_sesuai_valid: number;
  readonly needs_follow_up: boolean;
}

interface ResponseRow {
  readonly id: string;
  readonly project_id: string;
  readonly author_name: string;
  readonly author_role: string;
  readonly message: string;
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
  readonly includeHidden?: boolean;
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

/**
 * Menghitung umur akun dalam hari berdasarkan timestamp pembuatan profil.
 */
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
  if (validMismatchCount >= 3) {
    return "perlu_tindak_lanjut";
  }
  const latestOutsideGeofence =
    computed.latestPhoto !== null && !computed.latestPhoto.withinGeofence;
  const hasHighGap = computed.gapPoints !== null && computed.gapPoints > 20;
  const hasDuplicateLocation = computed.anomalies.some(
    (a) => a.kind === "titik_ganda",
  );
  const hasDuplicatePhoto = computed.anomalies.some(
    (a) => a.kind === "foto_duplikat",
  );

  if (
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

async function ensureProfileExists(user: DemoUser): Promise<void> {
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
    village_id: SEED_VILLAGE.id,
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

async function fetchProjectRowByCode(code: string): Promise<ProjectRow | null> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("projects")
    .select("*")
    .ilike("code", code.trim())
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
let publicSnapshotCache:
  | { readonly expiresAt: number; readonly data: VillageSnapshot }
  | null = null;
let inflightPublicSnapshot: Promise<VillageSnapshot> | null = null;

export function invalidatePublicSnapshotCache(): void {
  publicSnapshotCache = null;
  inflightPublicSnapshot = null;
}

async function fetchVillageSnapshot(
  includeHidden: boolean,
): Promise<VillageSnapshot> {
  const supabase = includeHidden
    ? getSupabaseAdmin()
    : await createSupabaseServerClient();

  const [
    villagesRes,
    fieldsRes,
    projectsRes,
    disbursementsRes,
    progressRes,
    responsesRes,
    summaryRes,
    verificationsRes,
  ] = await Promise.all([
    supabase.from("villages").select("*").limit(1).maybeSingle(),
    supabase
      .from("budget_fields")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase.from("projects").select("*").order("code", { ascending: true }),
    supabase
      .from("disbursements")
      .select("*")
      .order("stage_number", { ascending: true }),
    supabase
      .from("progress_updates")
      .select("*")
      .order("captured_at", { ascending: false }),
    supabase
      .from("responses")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("project_summary")
      .select("project_id, n_tidak_sesuai_valid, needs_follow_up"),
    includeHidden
      ? supabase
          .from("verifications")
          .select(
            "id, project_id, user_id, user_label, physical_state, verdict, mismatch_reason, note, photo_url, sign_present, observed_volume, detail_photo_url, photo_hash, distance_m, within_geofence, gps_accuracy_m, low_accuracy, face_blur_applied, moderation, moderation_reason, created_at, created_at_label, profiles(created_at)",
          )
          .order("created_at", { ascending: false })
      : supabase
          .from("public_verifications")
          .select("*")
          .order("created_at", { ascending: false }),
  ]);

  if (villagesRes.error) {
    throw new Error(`Gagal memuat data desa: ${villagesRes.error.message}`);
  }
  if (fieldsRes.error) {
    throw new Error(`Gagal memuat bidang APBDes: ${fieldsRes.error.message}`);
  }
  if (projectsRes.error) {
    throw new Error(`Gagal memuat daftar proyek: ${projectsRes.error.message}`);
  }
  if (disbursementsRes.error) {
    throw new Error(`Gagal memuat data termin: ${disbursementsRes.error.message}`);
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

  const villageRow = villagesRes.data as VillageRow | null;
  if (!villageRow) {
    return buildEmptySnapshot();
  }

  const fieldRows = (fieldsRes.data ?? []) as BudgetFieldRow[];
  const totalFieldBudget = fieldRows.reduce((sum, f) => sum + toNumber(f.budget_million), 0);
  const fields: VillageField[] = fieldRows.map((f) => ({
    key: f.field_key,
    label: f.label,
    budgetMillion: toNumber(f.budget_million),
    // Persentase dihitung dari anggaran agar tidak bisa bertentangan dengan angka rupiahnya.
    sharePct: totalFieldBudget > 0 ? (100 * toNumber(f.budget_million)) / totalFieldBudget : 0,
    projectCount: f.project_count,
    note: f.note,
  }));

  const village: VillageInfo = {
    id: villageRow.id,
    name: villageRow.name,
    district: villageRow.district,
    regency: villageRow.regency,
    fiscalYear: villageRow.fiscal_year,
    totalBudgetMillion: toNumber(villageRow.total_budget_million),
    isDemo: villageRow.is_demo,
    lastUpdatedLabel: villageRow.last_updated_label,
    fields,
  };

  const projectRows = (projectsRes.data ?? []) as ProjectRow[];
  const projectCodeById = new Map<string, string>();
  for (const p of projectRows) {
    projectCodeById.set(p.id, p.code);
  }

  const disbursementsByProject = new Map<string, DisbursementStage[]>();
  for (const d of (disbursementsRes.data ?? []) as DisbursementRow[]) {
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
  for (const u of (progressRes.data ?? []) as ProgressUpdateRow[]) {
    const projectCode = projectCodeById.get(u.project_id);
    if (!projectCode) {
      continue;
    }
    const list = progressByProject.get(u.project_id) ?? [];
    list.push({
      id: u.id,
      projectCode,
      progressPct: u.progress_pct,
      photoUrl: normalizeStaticSeedPhotoUrl(u.photo_url),
      photoHash: u.photo_hash,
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
  for (const r of (responsesRes.data ?? []) as ResponseRow[]) {
    const projectCode = projectCodeById.get(r.project_id);
    if (!projectCode) {
      continue;
    }
    const list = responsesByProject.get(r.project_id) ?? [];
    list.push({
      id: r.id,
      projectCode,
      authorName: r.author_name,
      authorRole: r.author_role,
      message: r.message,
      createdAtIso: r.created_at,
      createdAtLabel: r.created_at_label,
    });
    responsesByProject.set(r.project_id, list);
  }

  const verificationsByProject = new Map<string, CitizenVerification[]>();
  if (includeHidden) {
    for (const v of (verificationsRes.data ?? []) as AdminVerificationRow[]) {
      const projectCode = projectCodeById.get(v.project_id);
      if (!projectCode) {
        continue;
      }
      const profileCreatedAt = extractProfileCreatedAt(v.profiles);
      const accountAgeDays = profileCreatedAt
        ? computeAccountAgeDays(profileCreatedAt)
        : 0;
      const list = verificationsByProject.get(v.project_id) ?? [];
      list.push({
        id: v.id,
        projectCode,
        userId: v.user_id,
        userLabel: v.user_label,
        accountAgeDays,
        physicalState: v.physical_state,
        verdict: v.verdict,
        mismatchReason: v.mismatch_reason ?? undefined,
        note: v.note,
        photoUrl: normalizeStaticSeedPhotoUrl(v.photo_url),
        signPresent: v.sign_present ?? undefined,
        observedVolume: v.observed_volume == null ? undefined : toNumber(v.observed_volume),
        detailPhotoUrl: v.detail_photo_url
          ? normalizeStaticSeedPhotoUrl(v.detail_photo_url)
          : undefined,
        photoHash: v.photo_hash,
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
    for (const v of (verificationsRes.data ?? []) as PublicVerificationRow[]) {
      const list = verificationsByProject.get(v.project_id) ?? [];
      list.push({
        id: v.id,
        projectCode: v.project_code,
        userId: v.id,
        userLabel: v.user_label,
        accountAgeDays: v.account_age_days,
        physicalState: v.physical_state,
        verdict: v.verdict,
        mismatchReason: v.mismatch_reason ?? undefined,
        note: v.note,
        photoUrl: normalizeStaticSeedPhotoUrl(v.photo_url),
        signPresent: v.sign_present ?? undefined,
        observedVolume: v.observed_volume == null ? undefined : toNumber(v.observed_volume),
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
  if (!summaryRes.error && summaryRes.data) {
    for (const row of summaryRes.data as ProjectSummaryViewRow[]) {
      summaryByProjectId.set(row.project_id, row);
    }
  }

  const rawRecords: ProjectRecord[] = projectRows.map((p) => ({
    code: p.code,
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

  const idByCode = new Map<string, string>();
  for (const p of projectRows) {
    idByCode.set(p.code, p.id);
  }

  const computed: ComputedProject[] = rawRecords.map((record) => {
    const baseComputed = computeProjectSummary(record, rawRecords);
    const projectId = idByCode.get(record.code);
    const summaryRow = projectId ? summaryByProjectId.get(projectId) : undefined;

    if (!includeHidden && summaryRow) {
      const validMismatchCount = summaryRow.n_tidak_sesuai_valid;
      const badge = resolveBadgeFromValidMismatch(baseComputed, validMismatchCount);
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

/**
 * Mengambil snapshot desa beserta seluruh proyek terkomputasi dari Supabase.
 * Mode publik (`includeHidden: false`) memakai anon client + view `public_verifications`
 * dan `project_summary` sehingga `user_id` serta koordinat bukti warga tidak pernah diakses.
 */
export async function getVillageSnapshot(
  options?: SnapshotOptions,
): Promise<VillageSnapshot> {
  const includeHidden = options?.includeHidden ?? false;
  if (includeHidden) {
    return fetchVillageSnapshot(true);
  }
  if (publicSnapshotCache && Date.now() < publicSnapshotCache.expiresAt) {
    return publicSnapshotCache.data;
  }
  if (inflightPublicSnapshot) {
    return inflightPublicSnapshot;
  }
  const promise = fetchVillageSnapshot(false)
    .then((data) => {
      publicSnapshotCache = {
        expiresAt: Date.now() + PUBLIC_SNAPSHOT_TTL_MS,
        data,
      };
      return data;
    })
    .finally(() => {
      if (inflightPublicSnapshot === promise) {
        inflightPublicSnapshot = null;
      }
    });
  inflightPublicSnapshot = promise;
  return promise;
}

export async function getProjectSnapshot(
  code: string,
  options?: SnapshotOptions,
): Promise<ComputedProject | null> {
  const snap = await getVillageSnapshot(options);
  const upper = code.trim().toUpperCase();
  return snap.projects.find((p) => p.code.toUpperCase() === upper) ?? null;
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
  readonly photoHash: string;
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

  await ensureProfileExists(params.user);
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
    .select("id")
    .eq("project_id", target.id)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (progressErr) {
    throw new Error(`Gagal memeriksa klaim progres terbaru: ${progressErr.message}`);
  }

  const latestProgressUpdateId =
    (latestProgressRow as { readonly id: string } | null)?.id ?? null;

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

  const { distanceM, withinGeofence } = isWithinGeofence(
    params.lat,
    params.lng,
    target.lat,
    target.lng,
  );
  const lowAccuracy = params.gpsAccuracyM > LOW_GPS_ACCURACY_M;
  const nowIso = new Date().toISOString();
  const createdAtLabel = formatTimestampId(nowIso);
  const userLabel = params.user.name.split(" (")[0] ?? "Warga";

  const uploaded = await uploadEvidencePhoto({
    input: params.photoDataUrl,
    folder: "verifications",
    projectCode: target.code,
  });
  const uploadedDetail = await uploadEvidencePhoto({
    input: params.detailPhotoDataUrl,
    folder: "verifications",
    projectCode: target.code,
  });

  const verificationId = `ver-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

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
    photo_url: uploaded.publicUrl,
    detail_photo_url: uploadedDetail.publicUrl,
    sign_present: params.signPresent,
    observed_volume: params.observedVolume ?? null,
    photo_hash: params.photoHash,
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
    if (insertError.code === "23505") {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_VERIFICATION",
        error:
          "Anda sudah mengirim verifikasi untuk klaim progres terbaru proyek ini.",
      };
    }
    throw new Error(`Gagal menyimpan verifikasi warga: ${insertError.message}`);
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code);
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const matchedPublic: PublicCitizenVerification | undefined =
    updatedProject.publicVerifications.find((v) => v.id === verificationId);

  const verification: SafeCitizenVerification = {
    id: verificationId,
    projectCode: target.code,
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
    photoHash: params.photoHash,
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
  readonly progressPct: number;
  readonly caption: string;
  readonly photoDataUrl: string;
  readonly photoHash: string;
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

  const currentSnapshot = await getVillageSnapshot();
  const currentProject = currentSnapshot.projects.find(
    (p) => p.code.toUpperCase() === target.code.toUpperCase(),
  );

  if (
    currentProject &&
    currentProject.latestProgressPct !== null &&
    params.progressPct < currentProject.latestProgressPct &&
    (!params.decreaseReason || params.decreaseReason.trim().length < 8)
  ) {
    return {
      ok: false,
      status: 422,
      code: "PROGRESS_DECREASE_REASON_REQUIRED",
      error: `Progres baru (${params.progressPct}%) lebih rendah dari laporan sebelumnya (${currentProject.latestProgressPct}%). Sertakan alasan koreksi minimal 8 karakter.`,
    };
  }

  await ensureProfileExists(params.uploadedBy);
  const admin = getSupabaseAdmin();

  const { distanceM, withinGeofence } = isWithinGeofence(
    params.lat,
    params.lng,
    target.lat,
    target.lng,
  );
  const duplicateWarning = detectDuplicatePhoto(
    params.photoHash,
    target.code,
    currentSnapshot.projects,
  );
  const nowIso = new Date().toISOString();
  const capturedAtLabel = formatTimestampId(nowIso);

  const uploaded = await uploadEvidencePhoto({
    input: params.photoDataUrl,
    folder: "progress",
    projectCode: target.code,
  });

  const progressId = `prog-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

  const { error: insertError } = await admin.from("progress_updates").insert({
    id: progressId,
    project_id: target.id,
    uploaded_by: params.uploadedBy.id,
    progress_pct: params.progressPct,
    caption: params.caption,
    decrease_reason: params.decreaseReason ?? null,
    photo_url: uploaded.publicUrl,
    photo_hash: params.photoHash,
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
    throw new Error(`Gagal menyimpan progres proyek: ${insertError.message}`);
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code);
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const progress: ProgressUpdate = {
    id: progressId,
    projectCode: target.code,
    progressPct: params.progressPct,
    photoUrl: uploaded.publicUrl,
    photoHash: params.photoHash,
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
}): Promise<StoreResult<ComputedProject>> {
  const target = await fetchProjectRowByCode(params.projectCode);
  if (!target) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const admin = getSupabaseAdmin();
  const { data: stageRow, error: findErr } = await admin
    .from("disbursements")
    .select("id")
    .eq("id", params.stageId)
    .eq("project_id", target.id)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Gagal memeriksa termin proyek: ${findErr.message}`);
  }
  if (!stageRow) {
    return { ok: false, status: 404, error: "Termin pencairan tidak ditemukan" };
  }

  // Tanggal cair memakai jam server agar tidak bisa dimundurkan dari browser.
  const nowIso = new Date().toISOString();
  const dateLabel = formatTimestampId(nowIso).split(" ").slice(0, 3).join(" ");

  const { error: updateErr } = await admin
    .from("disbursements")
    .update({
      status: "cair",
      disbursed_at: nowIso,
      date_label: dateLabel,
    })
    .eq("id", params.stageId)
    .eq("project_id", target.id);

  if (updateErr) {
    throw new Error(`Gagal memperbarui status termin: ${updateErr.message}`);
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code);
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  return { ok: true, data: updatedProject };
}

export async function addOfficialResponse(params: {
  readonly projectCode: string;
  readonly uploadedBy: DemoUser;
  readonly authorName: string;
  readonly authorRole: string;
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

  await ensureProfileExists(params.uploadedBy);
  const admin = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const createdAtLabel = formatTimestampId(nowIso);
  const responseId = `resp-${target.code.toLowerCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

  let photoUrl: string | null = null;
  if (params.photoDataUrl) {
    const uploaded = await uploadEvidencePhoto({
      input: params.photoDataUrl,
      folder: "responses",
      projectCode: target.code,
    });
    photoUrl = uploaded.publicUrl;
  }

  const { error: insertError } = await admin.from("responses").insert({
    id: responseId,
    project_id: target.id,
    uploaded_by: params.uploadedBy.id,
    author_name: params.authorName,
    author_role: params.authorRole,
    message: params.message,
    photo_url: photoUrl,
    created_at: nowIso,
    created_at_label: createdAtLabel,
  });

  if (insertError) {
    throw new Error(`Gagal menyimpan hak jawab resmi: ${insertError.message}`);
  }

  invalidatePublicSnapshotCache();

  const updatedProject = await getProjectSnapshot(target.code);
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const response: OfficialResponse = {
    id: responseId,
    projectCode: target.code,
    authorName: params.authorName,
    authorRole: params.authorRole,
    message: params.message,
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
  const moderationReason =
    params.moderation === "disembunyikan"
      ? params.moderationReason || "Disembunyikan oleh admin moderasi"
      : null;

  const { error: updateErr } = await admin
    .from("verifications")
    .update({
      moderation: params.moderation,
      moderation_reason: moderationReason,
    })
    .eq("id", params.verificationId);

  if (updateErr) {
    throw new Error(`Gagal memperbarui moderasi laporan: ${updateErr.message}`);
  }

  invalidatePublicSnapshotCache();

  const { data: projRow, error: projErr } = await admin
    .from("projects")
    .select("code")
    .eq("id", projectId)
    .maybeSingle();

  if (projErr || !projRow) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  const updatedProject = await getProjectSnapshot(
    (projRow as { readonly code: string }).code,
    { includeHidden: true },
  );
  if (!updatedProject) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan" };
  }

  return {
    ok: true,
    data: { project: updatedProject },
  };
}

/**
 * Mengembalikan database Supabase dan foto upload di Storage ke kondisi seed awal
 * (`Desa Contoh Makmur` beserta 12 proyek `CM-01` s.d. `CM-12`).
 */
export async function resetDemoDatabase(): Promise<VillageSnapshot> {
  const admin = getSupabaseAdmin();
  const allSeedUsers = [...DEMO_USERS, ...SEED_HISTORICAL_CITIZENS];

  const tablesToClear = [
    "verifications",
    "responses",
    "progress_updates",
    "disbursements",
    "projects",
    "budget_fields",
  ] as const;

  for (const table of tablesToClear) {
    const { error } = await admin.from(table).delete().neq("id", "");
    if (error) {
      throw new Error(`Gagal mengosongkan tabel ${table}: ${error.message}`);
    }
  }

  const { error: villageErr } = await admin.from("villages").upsert(
    {
      id: SEED_VILLAGE.id,
      name: SEED_VILLAGE.name,
      district: SEED_VILLAGE.district,
      regency: SEED_VILLAGE.regency,
      fiscal_year: SEED_VILLAGE.fiscalYear,
      total_budget_million: SEED_VILLAGE.totalBudgetMillion,
      total_apbdes_idr: Math.round(SEED_VILLAGE.totalBudgetMillion * 1_000_000),
      is_demo: SEED_VILLAGE.isDemo,
      last_updated_label: SEED_VILLAGE.lastUpdatedLabel,
    },
    { onConflict: "id" },
  );
  if (villageErr) {
    throw new Error(`Gagal mereset data desa: ${villageErr.message}`);
  }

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

  const { error: profileErr } = await admin
    .from("profiles")
    .upsert(profilePayloads, { onConflict: "id" });
  if (profileErr) {
    throw new Error(`Gagal mereset profil demo: ${profileErr.message}`);
  }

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

  const { error: fieldsErr } = await admin
    .from("budget_fields")
    .insert(fieldPayloads);
  if (fieldsErr) {
    throw new Error(`Gagal mengisi ulang bidang APBDes: ${fieldsErr.message}`);
  }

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

  const { error: projectsErr } = await admin
    .from("projects")
    .insert(projectPayloads);
  if (projectsErr) {
    throw new Error(`Gagal mengisi ulang proyek seed: ${projectsErr.message}`);
  }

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
        photo_url: null,
        created_at: r.createdAtIso,
        created_at_label: r.createdAtLabel,
      });
    }
  }

  if (disbursementPayloads.length > 0) {
    const { error } = await admin
      .from("disbursements")
      .insert(disbursementPayloads);
    if (error) {
      throw new Error(`Gagal mengisi ulang termin seed: ${error.message}`);
    }
  }

  if (progressPayloads.length > 0) {
    const { error } = await admin
      .from("progress_updates")
      .insert(progressPayloads);
    if (error) {
      throw new Error(`Gagal mengisi ulang progres seed: ${error.message}`);
    }
  }

  if (verificationPayloads.length > 0) {
    const { error } = await admin
      .from("verifications")
      .insert(verificationPayloads);
    if (error) {
      throw new Error(`Gagal mengisi ulang verifikasi seed: ${error.message}`);
    }
  }

  if (responsePayloads.length > 0) {
    const { error } = await admin.from("responses").insert(responsePayloads);
    if (error) {
      throw new Error(`Gagal mengisi ulang tanggapan seed: ${error.message}`);
    }
  }

  await clearUploadedStorageFiles();
  invalidatePublicSnapshotCache();
  return getVillageSnapshot();
}
