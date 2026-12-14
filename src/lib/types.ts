export const GEOFENCE_RADIUS_M = 50;
export const RED_FLAG_QUORUM = 3;
export const MIN_ACCOUNT_AGE_DAYS = 7;
export const GAP_WARN_POINTS = 20;
export const MAX_VERIFICATIONS_PER_HOUR = 5;
export const MAX_VERIFICATION_NOTE_LENGTH = 280;
export const MIN_MISMATCH_NOTE_LENGTH = 10;
export const MAX_DEVICE_UPLOADS_PER_HOUR = 15;
export const LOW_GPS_ACCURACY_M = 100;
export const DUPLICATE_PHOTO_THRESHOLD_PCT = 88;
export const DUPLICATE_LOCATION_RADIUS_M = 50;
export const UNIT_PRICE_OUTLIER_RATIO = 1.3;
export const UNIT_PRICE_MIN_GROUP_SIZE = 3;

export type VillageFieldKey =
  | "pembangunan"
  | "pemerintahan"
  | "pemberdayaan"
  | "bencana"
  | "pembinaan";

export type BadgeKind =
  | "perlu_tindak_lanjut"
  | "perlu_dicek"
  | "terverifikasi_lokasi"
  | "belum_ada_bukti";

export type UserRole = "warga" | "warga_baru" | "perangkat_desa" | "admin";

export type PhysicalState =
  | "belum_ada"
  | "masih_dikerjakan"
  | "sudah_selesai";

export type MismatchReason =
  | "belum_dikerjakan"
  | "progres_lebih_rendah"
  | "lokasi_berbeda"
  | "kualitas_kurang_baik";

export type PeerVerdict = "menguatkan" | "berbeda" | "perkembangan";
export type CitizenVerdict = "sesuai" | "tidak_sesuai";
export type ModerationStatus = "terbit" | "disembunyikan";
export type DisbursementStatus = "cair" | "rencana";

export type AnomalyKind =
  | "foto_duplikat"
  | "titik_ganda"
  | "harga_satuan_tinggi"
  | "selisih_cair_fisik"
  | "pola_suara_tidak_wajar";

export interface AnomalySignal {
  readonly kind: AnomalyKind;
  readonly label: string;
  readonly severity: "merah" | "kuning";
  readonly summary: string;
  readonly detail: string;
  readonly relatedCode?: string;
}

export interface VillageField {
  readonly key: VillageFieldKey;
  readonly label: string;
  readonly budgetMillion: number;
  readonly sharePct: number;
  readonly projectCount: number;
  readonly note: string;
}

export interface VillageInfo {
  readonly id: string;
  readonly name: string;
  readonly district: string;
  readonly regency: string;
  readonly fiscalYear: number;
  readonly totalBudgetMillion: number;
  readonly isDemo: boolean;
  readonly lastUpdatedLabel: string;
  readonly fields: readonly VillageField[];
}

export interface DisbursementStage {
  readonly id: string;
  readonly stageNumber: number;
  readonly label: string;
  readonly pct: number;
  readonly amountMillion: number;
  readonly dateIso: string | null;
  readonly dateLabel: string;
  readonly status: DisbursementStatus;
}

export interface ProgressUpdate {
  readonly id: string;
  readonly projectCode: string;
  readonly progressPct: number;
  readonly completedVolume?: number;
  readonly targetVolumeSnapshot?: number;
  readonly targetUnitSnapshot?: string;
  readonly photoUrl: string;
  readonly photoHash: string;
  readonly contentHash?: string;
  readonly caption: string;
  readonly capturedAtIso: string;
  readonly capturedAtLabel: string;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly faceBlurApplied: boolean;
  readonly decreaseReason?: string;
}

export interface CitizenVerification {
  readonly id: string;
  readonly projectCode: string;
  readonly progressUpdateId?: string | null;
  readonly userId: string;
  readonly userLabel: string;
  readonly accountAgeDays: number;
  readonly physicalState: PhysicalState;
  readonly verdict: CitizenVerdict;
  readonly mismatchReason?: MismatchReason;
  readonly note: string;
  readonly photoUrl: string;
  readonly signPresent?: boolean;
  readonly observedVolume?: number;
  readonly isPeer?: boolean;
  readonly peerVerificationId?: string;
  readonly peerVerdict?: PeerVerdict;
  readonly detailPhotoUrl?: string;
  readonly photoHash: string;
  readonly contentHash?: string;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
  readonly gpsAccuracyM: number;
  readonly lowAccuracy: boolean;
  readonly faceBlurApplied: boolean;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
  readonly moderation: ModerationStatus;
  readonly moderationReason?: string;
}

export interface PublicCitizenVerification {
  readonly id: string;
  readonly projectCode: string;
  readonly progressUpdateId?: string | null;
  readonly userLabel: string;
  readonly accountAgeDays: number;
  readonly physicalState: PhysicalState;
  readonly verdict: CitizenVerdict;
  readonly mismatchReason?: MismatchReason;
  readonly note: string;
  readonly photoUrl: string;
  readonly signPresent?: boolean;
  readonly observedVolume?: number;
  readonly isPeer?: boolean;
  readonly peerVerificationId?: string;
  readonly peerVerdict?: PeerVerdict;
  readonly detailPhotoUrl?: string;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
  readonly lowAccuracy: boolean;
  readonly faceBlurApplied: boolean;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
  readonly moderation: ModerationStatus;
  readonly moderationReason?: string;
  readonly countedForRedBadge: boolean;
}

export interface FindingOrigin {
  readonly id: string;
  readonly claimId: string | null;
  readonly openedAt: string;
  readonly reviewClaimId?: string | null;
  readonly checkIds?: readonly string[];
  readonly confirmations?: number;
  readonly objections?: number;
  readonly disputed?: boolean;
  readonly covered?: boolean;
  readonly closedAt?: string | null;
}

export interface ProjectFinding extends FindingOrigin {
  readonly status: "terbuka" | "dijawab" | "ditinjau" | "selesai";
  readonly reviewReady: boolean;
  readonly reviewHint: string;
  readonly evidenceIds: readonly string[];
  readonly legacyCount: number;
  readonly claimLabel: string;
}

export interface OfficialResponse {
  readonly findingId?: string;
  readonly id: string;
  readonly projectCode: string;
  readonly authorName: string;
  readonly authorRole: string;
  readonly message: string;
  readonly photoUrl?: string;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
}

/**
 * Memvalidasi sidik visual dHash 64-bit (16 karakter hex) dan menolak placeholder
 * nol atau semua `f` agar tidak dibandingkan sebagai citra visual.
 */
export function isValidPerceptualDHash(
  hash: string | null | undefined,
): hash is string {
  if (!hash) {
    return false;
  }
  const normalized = hash.trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(normalized)) {
    return false;
  }
  return (
    normalized !== "0000000000000000" && normalized !== "ffffffffffffffff"
  );
}

export interface RoutePoint { readonly lat: number; readonly lng: number }
export interface ProjectRecord {
  readonly route?: readonly RoutePoint[];
  readonly routeDemo?: boolean;
  readonly findingOrigins?: readonly FindingOrigin[];
  readonly villageLabel?: string;
  readonly villageInfo?: Pick<VillageInfo, "name" | "fiscalYear" | "isDemo">;
  readonly code: string;
  readonly title: string;
  readonly locationLabel: string;
  readonly field: VillageFieldKey;
  readonly fieldLabel: string;
  readonly fiscalYear: number;
  readonly budgetMillion: number;
  readonly targetVolume: number | null;
  readonly targetUnit: string | null;
  readonly workType: string;
  readonly lat: number;
  readonly lng: number;
  readonly mapX: number;
  readonly mapY: number;
  readonly heroImage: string;
  readonly disbursements: readonly DisbursementStage[];
  readonly progressUpdates: readonly ProgressUpdate[];
  readonly verifications: readonly CitizenVerification[];
  readonly responses: readonly OfficialResponse[];
}

export interface ComputedProject extends ProjectRecord {
  readonly findings: readonly ProjectFinding[];
  readonly openFindingCount: number;
  readonly disbursedMillion: number;
  readonly disbursedPct: number;
  readonly latestProgressPct: number | null;
  readonly gapPoints: number | null;
  readonly latestPhoto: ProgressUpdate | null;
  readonly badge: BadgeKind;
  readonly badgeLabel: string;
  readonly validMismatchCount: number;
  readonly totalPublishedVerifications: number;
  readonly sesuaiCount: number;
  readonly anomalies: readonly AnomalySignal[];
  readonly unitPriceMillion: number | null;
  readonly publicVerifications: readonly PublicCitizenVerification[];
}

export interface DemoUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
  readonly roleLabel: string;
  readonly accountAgeDays: number;
  readonly villageId?: string | null;
}

export interface DemoDatabase {
  readonly village: VillageInfo;
  readonly projects: readonly ProjectRecord[];
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${String(value)}`);
}

export function formatRupiahMillion(million: number): string {
  if (million >= 1000) {
    const milyar = million / 1000;
    return `Rp${milyar.toFixed(2).replace(".", ",")} miliar`;
  }
  const rounded = Number.isInteger(million)
    ? million.toLocaleString("id-ID")
    : million.toFixed(2).replace(".", ",");
  return `Rp${rounded} jt`;
}

export function formatCompactMillion(million: number): string {
  const formatted = Number.isInteger(million)
    ? million.toLocaleString("id-ID")
    : million.toFixed(2).replace(".", ",");
  return `Rp${formatted} jt`;
}

export function formatBadgeLabel(badge: BadgeKind): string {
  switch (badge) {
    case "perlu_tindak_lanjut":
      return "Perlu tindak lanjut";
    case "perlu_dicek":
      return "Perlu dicek";
    case "terverifikasi_lokasi":
      return "Terverifikasi lokasi";
    case "belum_ada_bukti":
      return "Belum ada bukti";
    default:
      return assertNever(badge);
  }
}

export function formatPhysicalState(state: PhysicalState): string {
  switch (state) {
    case "belum_ada":
      return "Belum ada pekerjaan";
    case "masih_dikerjakan":
      return "Masih dikerjakan";
    case "sudah_selesai":
      return "Sudah selesai";
    default:
      return assertNever(state);
  }
}

export function formatMismatchReason(reason: MismatchReason): string {
  switch (reason) {
    case "belum_dikerjakan":
      return "Belum dikerjakan di lapangan";
    case "progres_lebih_rendah":
      return "Progres lapangan lebih rendah dari laporan";
    case "lokasi_berbeda":
      return "Lokasi fisik berbeda dengan peta";
    case "kualitas_kurang_baik":
      return "Kualitas pekerjaan kurang baik";
    default:
      return assertNever(reason);
  }
}

export function formatTimestampId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ] as const;
  const day = date.getDate();
  const month = months[date.getMonth()] ?? "Jan";
  const year = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year} ${hh}:${mm} WIB`;
}
