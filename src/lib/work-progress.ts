import {
  MIN_ACCOUNT_AGE_DAYS,
  type PeerVerdict,
  type ProjectRecord,
  type PublicCitizenVerification,
  type ProgressUpdate,
} from "./types";

export const MIN_OBSERVATIONS = 3;
export const peerLabels: Record<PeerVerdict, string> = {
  menguatkan: "Menguatkan temuan",
  berbeda: "Bukti berbeda",
  perkembangan: "Ada perkembangan",
};

type ProjectTarget = Pick<ProjectRecord, "targetVolume" | "targetUnit"> & { workType?: string };
export function workTarget(project: ProjectTarget | null | undefined) {
  if (project?.workType === "pelatihan" || project?.workType === "bangunan_gedung") return null;
  const total = project?.targetVolume;
  const unit = project?.targetUnit?.trim().toLowerCase();
  if (!total || total <= 0 || !unit || unit === "paket" || (unit === "unit" && total === 1)) return null;
  return { total, unit, discrete: ["unit", "titik", "peserta", "buah", "orang"].includes(unit) };
}

// Compare observations with the target that applied when the claim was made.
export function claimTarget(project: ProjectTarget & { latestPhoto?: ProgressUpdate | null }) {
  const update = project.latestPhoto;
  return update?.targetVolumeSnapshot && update.targetUnitSnapshot
    ? workTarget({ targetVolume: update.targetVolumeSnapshot, targetUnit: update.targetUnitSnapshot })
    : workTarget(project);
}

type Target = NonNullable<ReturnType<typeof workTarget>>;

export function parseVolume(input: string): number | undefined {
  const value = input.trim();
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(value)) return undefined;
  return /^\d+(?:[.,]\d{1,3})?$/.test(value) ? Number(value.replace(",", ".")) : undefined;
}

function roundedPercentage(amount: number, total: number) {
  // Only an exact match may mark work as finished, even when rounding up.
  return amount === total ? 100 : Math.min(99, Math.round(amount * 100 / total));
}

export function volumePct(target: Target, amount?: number): number | null {
  if (amount === undefined || !Number.isFinite(amount) || amount < 0 || amount > target.total ||
    (target.discrete && !Number.isInteger(amount)) || Number(amount.toFixed(3)) !== amount) return null;
  return roundedPercentage(amount, target.total);
}

export function progressDecreased(previous: ProgressUpdate | null | undefined, pct: number, volume?: number) {
  return !!previous && (pct < previous.progressPct ||
    (previous.completedVolume !== undefined && volume !== undefined && volume < previous.completedVolume));
}

export function volumeText(value: number, unit: string) {
  return value.toLocaleString("id-ID") + " " + unit.replace(/^m([23])$/, (_, n) => n === "2" ? "²" : "³");
}

export function measuredProgress(update: ProgressUpdate) {
  const { completedVolume, targetVolumeSnapshot: total, targetUnitSnapshot: unit } = update;
  return completedVolume !== undefined && total && unit
    ? volumeText(completedVolume, unit) + " dari " + volumeText(total, unit)
    : null;
}

export function isCurrentReport(v: PublicCitizenVerification, claim: string | null) {
  return v.moderation === "terbit" && (v.progressUpdateId ?? null) === claim;
}

export function eligibleEvidence(v: PublicCitizenVerification, claim: string | null) {
  return isCurrentReport(v, claim) && !!v.detailPhotoUrl && v.detailPhotoUrl !== v.photoUrl && v.withinGeofence && !v.lowAccuracy &&
    v.accountAgeDays >= MIN_ACCOUNT_AGE_DAYS;
}

// The database enforces one observation per account and claim, including a null claim.
export function communitySummary(reports: readonly PublicCitizenVerification[], claim: string | null, target: Target | null) {
  const peers = new Map<string, Record<PeerVerdict, number>>();
  const amounts: number[] = [];
  for (const v of reports) {
    if (!eligibleEvidence(v, claim)) continue;
    if (v.peerVerificationId && v.peerVerdict) {
      const counts = peers.get(v.peerVerificationId) ?? { menguatkan: 0, berbeda: 0, perkembangan: 0 };
      counts[v.peerVerdict]++;
      peers.set(v.peerVerificationId, counts);
    }
    if (target && v.observedVolume !== undefined && volumePct(target, v.observedVolume) !== null) {
      amounts.push(v.observedVolume);
    }
  }
  amounts.sort((a, b) => a - b);
  const count = amounts.length;
  const median = count >= MIN_OBSERVATIONS
    ? (amounts[Math.floor((count - 1) / 2)]! + amounts[Math.floor(count / 2)]!) / 2
    : null;
  // The median of two integer counts can be fractional.
  const pct = target && median !== null
    ? roundedPercentage(median, target.total)
    : null;
  return { peers, count, median, pct };
}
