import { enabledAI } from "@/lib/aisubs";
import { WritingHelp } from "@/components/WritingHelp";
import { FindingHistory } from "@/components/FindingHistory";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { ProjectLocationMap } from "@/components/ProjectLocationMap";
import {
  CitizenVerificationList,
  OfficialResponseList,
  ProjectActionBar,
  ProjectPhotoGallery,
  ProjectQuickSwitcher,
  ProjectSectionJumpBar,
  type CitizenVerificationDisplayItem,
  type ProjectSwitcherItem,
  type TimelineFrameItem,
} from "@/components/ProjectDetailClient";
import {
  AnomalyScreeningPanel,
  StatusBadge,
  getBadgeStyle,
} from "@/components/StatusBadge";
import { getSessionUser } from "@/lib/auth";
import { distanceMeters } from "@/lib/geo";
import { communitySummary, isCurrentReport, measuredProgress, MIN_OBSERVATIONS, volumeText, claimTarget } from "@/lib/work-progress";
import { getVillageSnapshot, hasSubmittedClaim } from "@/lib/store";
import {
  GAP_WARN_POINTS,
  GEOFENCE_RADIUS_M,
  MIN_ACCOUNT_AGE_DAYS,
  LOW_GPS_ACCURACY_M,
  RED_FLAG_QUORUM,
  formatCompactMillion,
  formatMismatchReason,
  type AnomalySignal,
  type MismatchReason,
  type PublicCitizenVerification,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Detail Proyek ${code} | JejakDana` };
}


interface ProjectDetailPageProps {
  readonly params: Promise<{ readonly code: string }>;
}

function formatShortDate(label: string): string {
  const parts = label.trim().split(/\s+/);
  if (parts.length >= 3) {
    return `${parts[0]} ${parts[1]} ${parts[2]}`;
  }
  return label;
}

function formatVerificationCountLabel(v: PublicCitizenVerification): string {
  if (v.countedForRedBadge) {
    return "Dihitung untuk status merah";
  }
  if (!v.detailPhotoUrl || v.detailPhotoUrl === v.photoUrl) return "Riwayat satu foto · di luar hitungan dua foto";
  if (v.verdict === "sesuai") {
    return "Tercatat sebagai suara sesuai (tidak menghapus status merah)";
  }
  const reasons: string[] = [];
  if (v.accountAgeDays < MIN_ACCOUNT_AGE_DAYS) {
    reasons.push("akun < 7 hari");
  }
  if (!v.withinGeofence) {
    reasons.push("di luar 50 m");
  }
  if (v.lowAccuracy) {
    reasons.push("akurasi rendah");
  }
  if (reasons.length === 0) {
    return "Tercatat, belum dihitung";
  }
  return `Tercatat, belum dihitung: ${reasons.join(", ")}`;
}

function getTopMismatchReason(
  verifications: readonly PublicCitizenVerification[],
): { readonly reason: MismatchReason; readonly count: number } | null {
  const counts = new Map<MismatchReason, number>();
  for (const v of verifications) {
    if (v.verdict === "tidak_sesuai" && v.mismatchReason) {
      counts.set(v.mismatchReason, (counts.get(v.mismatchReason) ?? 0) + 1);
    }
  }
  let topReason: MismatchReason | null = null;
  let topCount = 0;
  for (const [reason, count] of counts.entries()) {
    if (count > topCount) {
      topReason = reason;
      topCount = count;
    }
  }
  if (!topReason) {
    return null;
  }
  return { reason: topReason, count: topCount };
}

function formatAnomalyChipText(
  signal: AnomalySignal,
  duplicateDistanceM: number | null,
): string {
  if (
    signal.kind === "titik_ganda" &&
    duplicateDistanceM !== null &&
    signal.relatedCode
  ) {
    return `Titik ganda (${duplicateDistanceM} m dari ${signal.relatedCode})`;
  }
  return signal.label;
}

export default async function ProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { code } = await params;
  const [snapshot, user] = await Promise.all([
    getVillageSnapshot(),
    getSessionUser(),
  ]);
  const normalizedCode = code.trim().toUpperCase();
  const project =
    snapshot.projects.find((p) => p.code.toUpperCase() === normalizedCode) ??
    null;
  if (!project) {
    notFound();
  }

  const switcherProjects: readonly ProjectSwitcherItem[] = snapshot.projects.map(
    (item) => ({
      code: item.code,
      title: item.title,
      badgeLabel: item.badgeLabel,
    }),
  );

  const chronologicalUpdates = [...project.progressUpdates].sort((a, b) =>
    a.capturedAtIso.localeCompare(b.capturedAtIso),
  );
  const chronologicalResponses = [...project.responses].sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso),
  );
  const publishedVerifications = project.publicVerifications
    .filter((v) => v.moderation === "terbit")
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const claim = project.latestPhoto?.id ?? null;
  const target = claimTarget(project);
  const measured = project.latestPhoto && measuredProgress(project.latestPhoto);
  const community = communitySummary(publishedVerifications, claim, target);
  const resident = user && ["warga", "warga_baru"].includes(user.role);
  const submitted = resident && await hasSubmittedClaim(project.code, claim, user.id);
  const canVerify = !user || (resident && !submitted);

  const verificationItems: readonly CitizenVerificationDisplayItem[] =
    publishedVerifications.map((v) => ({
      verification: v,
      countLabel: formatVerificationCountLabel(v),
      current: isCurrentReport(v, claim),
      counts: community.peers.get(v.id),
    }));

  const duplicateLocationSignal = project.anomalies.find(
    (a) => a.kind === "titik_ganda" && Boolean(a.relatedCode),
  );
  const relatedProject = duplicateLocationSignal?.relatedCode
    ? snapshot.projects.find(
        (p) => p.code === duplicateLocationSignal.relatedCode,
      ) ?? null
    : null;
  const duplicateDistanceM = relatedProject
    ? distanceMeters(
        project.lat,
        project.lng,
        relatedProject.lat,
        relatedProject.lng,
      )
    : null;

  const remainingMillion = Math.max(
    0,
    project.budgetMillion - project.disbursedMillion,
  );
  const badgeStyle = getBadgeStyle(project.badge);
  const currentReports = publishedVerifications.filter(v => isCurrentReport(v, claim));
  const mismatchCount = currentReports.filter(v => v.verdict === "tidak_sesuai").length;
  const topMismatch = getTopMismatchReason(currentReports);
  const newAccountVoteCount = currentReports.filter(
    (v) => v.accountAgeDays < MIN_ACCOUNT_AGE_DAYS,
  ).length;

  const paidStageLabels = project.disbursements
    .filter((d) => d.status === "cair")
    .map((d) => d.label.replace(/^Termin\s+/i, ""));

  const timelineFrames: TimelineFrameItem[] = [];
  if (chronologicalUpdates.length > 0) {
    const visibleUpdates = chronologicalUpdates;
    visibleUpdates.forEach((update, idx) => {
      const isLast = idx === visibleUpdates.length - 1;
      timelineFrames.push({
        id: update.id,
        progressPct: update.progressPct,
        photoUrl: update.photoUrl,
        dateShort: formatShortDate(update.capturedAtLabel),
        capturedAtLabel: update.capturedAtLabel,
        caption: [measuredProgress(update), update.caption].filter(Boolean).join(" · "),
        distanceM: update.distanceM,
        withinGeofence: update.withinGeofence,
        decreaseReason: update.decreaseReason,
        isLatest: isLast,
      });
    });
  }

  return (
    <div>
      <BrandHeader initialUser={user} />

      <main className="relative overflow-x-clip bg-white pb-16 pt-4 md:pt-6">
        <div className="relative z-[1] w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
          <section className="grid gap-4 pb-5 lg:gap-8 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                <nav
                  aria-label="Navigasi detail proyek"
                  className="flex flex-wrap items-center text-xs font-medium text-muted tabular"
                >
                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center py-2 transition-colors hover:text-navy"
                  >
                    Beranda
                  </Link>
                  <span aria-hidden="true" className="mx-1.5 text-subtle">
                    /
                  </span>
                  <Link
                    href="/#daftar-proyek"
                    className="inline-flex min-h-11 items-center py-2 transition-colors hover:text-navy"
                  >
                    Proyek
                  </Link>
                  <span aria-hidden="true" className="mx-1.5 text-subtle">
                    /
                  </span>
                  <span aria-current="page" className="font-semibold text-navy">{project.code}</span>
                  <span aria-hidden="true" className="mx-1.5 text-subtle">
                    /
                  </span>
                  <span>{project.fieldLabel}</span>
                </nav>

                <ProjectQuickSwitcher
                  currentCode={project.code}
                  projects={switcherProjects}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <StatusBadge badge={project.badge} />
                <span className="inline-flex items-center rounded-full bg-sage px-3 py-1 text-xs font-semibold text-field-green-dark">
                  {project.fieldLabel}
                </span>
                {project.anomalies.map((signal) => (
                  <span
                    key={`${signal.kind}-${signal.relatedCode ?? ""}`}
                    className="inline-flex items-center rounded-full border border-dashed border-line bg-surface px-3 py-1 text-xs font-medium text-navy tabular"
                  >
                    {formatAnomalyChipText(signal, duplicateDistanceM)}
                  </span>
                ))}
              </div>

              <h1 className="mt-3 text-[clamp(1.7rem,5vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-navy">
                {project.title}
              </h1>

              <p className="mt-2.5 text-sm text-muted tabular">
                {snapshot.village.name}, TA {project.fiscalYear}
                {project.targetVolume !== null && project.targetUnit
                  ? `, target ${project.targetVolume.toLocaleString("id-ID")} ${project.targetUnit}`
                  : ""}
                , lokasi: {project.locationLabel}
              </p>
            </div>

            <div className="min-w-0 lg:col-span-5 lg:pt-6">
              <div className="grid grid-cols-3 gap-2.5 rounded-[24px] p-4 sm:gap-4 sm:p-5 jejak-glass-card">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted">
                    Pagu anggaran
                  </p>
                  <p className="font-kpi mt-1 text-base font-bold text-navy sm:text-xl lg:text-2xl">
                    {formatCompactMillion(project.budgetMillion)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted tabular">
                    Sudah cair ({project.disbursedPct}%)
                  </p>
                  <p className="font-kpi mt-1 text-base font-bold text-navy sm:text-xl lg:text-2xl">
                    {formatCompactMillion(project.disbursedMillion)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted">
                    Sisa dana
                  </p>
                  <p className="font-kpi mt-1 text-base font-bold text-navy sm:text-xl lg:text-2xl">
                    {formatCompactMillion(remainingMillion)}
                  </p>
                </div>
              </div>

              <ProjectActionBar projectCode={project.code} initialUser={user} />
            </div>
          </section>
        </div>

        <section id="bukti-foto" aria-label="Bukti foto dan perbandingan progres">
          <ProjectPhotoGallery
            projectCode={project.code}
            projectTitle={project.title}
            frames={timelineFrames}
            initialUser={user}
            summary={(
                <div className="relative min-w-0 rounded-[20px] border border-white/10 bg-navy p-4 sm:p-6">
                  <h2 className="text-base font-bold text-white">Dana cair dan progres fisik</h2>
                  <dl className="mt-3 grid grid-cols-2 gap-3 tabular lg:grid-cols-1">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <dt className="text-sm text-white/85">Dana cair</dt>
                        <dd className="font-kpi text-2xl font-bold leading-none">{project.disbursedPct}%</dd>
                      </div>
                      <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/20">
                        <div className="h-full rounded-full bg-white" style={{ width: `${project.disbursedPct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <dt className="text-sm text-white/85">Fisik menurut desa</dt>
                        <dd className="font-kpi text-lg font-bold leading-none text-sage">
                          {project.latestProgressPct === null ? "Belum dilaporkan" : `${project.latestProgressPct}%`}
                        </dd>
                      </div>
                      {project.latestProgressPct !== null && (
                        <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
                          <div className="h-full rounded-full bg-field-green" style={{ width: `${project.latestProgressPct}%` }} />
                        </div>
                      )}
                    </div>
                  </dl>
                  {project.findings.length > 0 && (
                    <a href="#tindak-lanjut" className="mt-2 flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4">
                      {project.openFindingCount ? project.openFindingCount + " temuan belum selesai" : "Temuan selesai"} · Lihat bukti
                    </a>
                  )}
                  {project.latestPhoto && project.latestPhoto.gpsAccuracyM > LOW_GPS_ACCURACY_M && (
                    <p className="mt-2 text-sm text-white">
                      Lokasi foto belum pasti. Akurasi GPS {project.latestPhoto.gpsAccuracyM} m melebihi batas {LOW_GPS_ACCURACY_M} m.
                    </p>
                  )}
                  {measured && <p className="mt-2 text-sm text-sage tabular">{measured} selesai</p>}
                  {project.gapPoints !== null && (
                    <p className="mt-3 border-t border-white/20 pt-2 text-sm font-semibold">Selisih {project.gapPoints} poin</p>
                  )}
                  {enabledAI("explain") && <WritingHelp project={project} kind="explain" />}
                </div>
            )}
          />
        </section>

        <ProjectSectionJumpBar />

        <div className="relative z-[1] w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
          <section className="mt-10 grid gap-8 border-t border-line pt-10 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 space-y-10 lg:col-span-8">
              <div id="pencairan-progres" className="scroll-mt-36">
                <h2 className="text-xl font-bold tracking-tight text-navy">
                  Alur pencairan &amp; progres fisik
                </h2>

                <div
                  className={`relative mt-6 grid gap-5 ${
                    project.disbursements.length === 2
                      ? "sm:grid-cols-2"
                      : "sm:grid-cols-3"
                  }`}
                >
                  {project.disbursements.map((stage, idx) => {
                    const isPaid = stage.status === "cair";
                    const hasNext = idx < project.disbursements.length - 1;
                    return (
                      <div key={stage.id} className="relative">
                        {hasNext ? (
                          <div
                            aria-hidden="true"
                            className="absolute left-6 right-[-1.25rem] top-[11px] hidden h-[2px] bg-line sm:block"
                          />
                        ) : null}
                        <div className="relative z-10 inline-flex items-center">
                          {isPaid ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-field-green-dark text-white">
                              <Check
                                size={14}
                                strokeWidth={2.75}
                                aria-hidden="true"
                              />
                            </span>
                          ) : (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-navy bg-surface" />
                          )}
                        </div>
                        <p className="mt-2.5 text-sm font-bold text-navy tabular">
                          {stage.label} ({stage.pct}%)
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-navy/80 tabular">
                          {formatCompactMillion(stage.amountMillion)},{" "}
                          {isPaid ? "Cair" : "Belum cair"}
                        </p>
                        <p className="mt-0.5 text-xs text-muted tabular">
                          {stage.dateLabel}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-7 space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-navy tabular">
                        Dana sudah cair
                        {paidStageLabels.length > 0
                          ? ` (Termin ${paidStageLabels.join(" & ")})`
                          : ""}
                      </span>
                      <span className="font-kpi text-sm font-bold text-navy">
                        {project.disbursedPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-navy"
                        style={{
                          width: `${Math.min(100, Math.max(0, project.disbursedPct))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-navy tabular">
                        Progres fisik dilaporkan desa
                        {project.latestPhoto
                          ? ` ${formatShortDate(project.latestPhoto.capturedAtLabel)}`
                          : ""}
                      </span>
                      <span className="font-kpi text-sm font-bold text-navy">
                        {project.latestProgressPct !== null
                          ? `${project.latestProgressPct}%`
                          : "Belum ada"}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-field-green"
                        style={{
                          width: `${Math.min(100, Math.max(0, project.latestProgressPct ?? 0))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {project.latestPhoto && (
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {measured
                      ? measured + " selesai. Volume selesai dibagi target menghasilkan " + project.latestProgressPct + "%."
                      : target ? "Desa melaporkan persentase ini tanpa rincian volume terukur."
                      : "Estimasi manual dari desa. Lihat keterangan foto untuk dasar penilaian."}
                  </p>
                )}
                {target && (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-navy">Perkiraan warga</h3>
                      <span className="font-kpi text-sm font-bold text-field-green-dark">{community.pct === null
                        ? community.count + " dari " + MIN_OBSERVATIONS + " pengamatan"
                        : community.pct + "%"}</span>
                    </div>
                    {community.pct !== null && (
                      <div aria-hidden="true" className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-line">
                        <div className="h-full bg-field-green-dark" style={{ width: community.pct + "%" }} />
                      </div>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      {community.median === null
                        ? "Perkiraan muncul setelah minimal tiga warga mencatat volume untuk progres terbaru."
                        : "Nilai tengah dari " + community.count + " pengamatan adalah " + volumeText(community.median, target.unit) + " dari target " + volumeText(target.total, target.unit) + "."}
                      {" "}Hanya laporan terbit dari lokasi proyek dengan GPS memadai dan akun berusia minimal {MIN_ACCOUNT_AGE_DAYS} hari yang dihitung.
                    </p>
                  </div>
                )}

                {project.gapPoints !== null &&
                project.gapPoints > GAP_WARN_POINTS ? (
                  <div className="mt-5 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg px-4 py-3.5 text-xs font-medium text-status-amber tabular">
                    Selisih {project.gapPoints} poin: dana mendahului pekerjaan. Batas wajar yang kami pakai {GAP_WARN_POINTS} poin.
                  </div>
                ) : null}
              </div>

              <FindingHistory project={project} />

              <div
                id="hak-jawab"
                className="scroll-mt-36 border-t border-line pt-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-navy">
                    Tanggapan perangkat desa (hak jawab)
                  </h2>
                  <div className="flex items-center gap-3 text-xs">
                    {chronologicalResponses[0] ? (
                      <span className="text-muted tabular">
                        {formatShortDate(chronologicalResponses[0].createdAtLabel)}
                      </span>
                    ) : null}
                    <Link
                      href={`/kelola?proyek=${project.code}&tab=hak_jawab`}
                      className="inline-flex min-h-11 items-center rounded-full border border-sage-border bg-sage px-4 font-semibold text-field-green-dark transition-colors hover:bg-sage-border hover:text-navy"
                    >
                      Tulis hak jawab
                    </Link>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Ditulis oleh akun perangkat desa. Nama pribadi tidak ditampilkan.
                </p>

                <OfficialResponseList
                  projectCode={project.code}
                  responses={chronologicalResponses}
                />
              </div>

              <div
                id="verifikasi-warga"
                className="scroll-mt-36 border-t border-line pt-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-navy">
                    Riwayat penilaian warga
                  </h2>
                  {canVerify && <Link
                    href={`/proyek/${project.code}/cek`}
                    className="inline-flex min-h-11 items-center rounded-full border border-sage-border bg-sage px-4 text-xs font-semibold text-field-green-dark transition-colors hover:bg-sage-border hover:text-navy"
                  >
                    Cek proyek ini
                  </Link>}
                </div>

                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {submitted ? "Anda sudah menilai progres terbaru. Tunggu pembaruan desa untuk menilai lagi."
                    : "Warga dapat mengecek ulang satu temuan dengan dua foto baru di lokasi. Setiap akun hanya bisa menilai sekali per pembaruan desa."}
                </p>
                <CitizenVerificationList
                  canVerify={!!canVerify}
                  unit={target?.unit ?? project.targetUnit}
                  projectCode={project.code}
                  items={verificationItems}
                />

                <p className="mt-4 text-xs text-muted">
                  Koordinat dan identitas penilai tidak ditampilkan ke publik.
                </p>
              </div>
            </div>

            <aside
              id="peta-anomali"
              className="min-w-0 scroll-mt-36 space-y-5 lg:col-span-4"
            >
              <div className="rounded-[24px] p-6 jejak-glass-card">
                <h2 className="text-sm font-bold text-navy tabular">
                  {claim ? "Penilaian atas progres " + project.latestProgressPct + "%" : "Pengamatan awal warga"}
                </h2>
                {currentReports.length === 0 ? (
                  <p className="mt-3 text-sm leading-relaxed text-muted">Belum ada penilaian untuk putaran ini.</p>
                ) : (
                  <>
                    <p className="mt-3 text-sm text-navy">
                      <strong className="font-kpi text-3xl font-bold tabular">{mismatchCount} dari {currentReports.length}</strong>
                      {" "}menilai tidak sesuai
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {project.validMismatchCount} laporan tidak sesuai memenuhi syarat tindak lanjut.
                    </p>
                  </>
                )}

                <dl className="mt-5 divide-y divide-line border-t border-line text-xs">
                  <div className="py-3">
                    <dt className="text-muted">Syarat merah</dt>
                    <dd className="mt-1 font-semibold leading-relaxed text-navy tabular">
                      {project.validMismatchCount >= RED_FLAG_QUORUM
                        ? "Terpenuhi pada putaran ini"
                        : "Dua foto per laporan dari minimal 3 akun berbeda berusia 7 hari, jarak maksimal 50 m dan akurasi GPS maksimal 100 m."}
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="text-muted">Alasan terbanyak</dt>
                    <dd className="mt-1 font-semibold text-navy tabular">
                      {topMismatch
                        ? `${formatMismatchReason(topMismatch.reason)} (${topMismatch.count})`
                        : "Belum ada laporan tidak sesuai"}
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="text-muted">Verifikasi sesuai</dt>
                    <dd className="mt-1 font-semibold text-navy tabular">
                      {project.sesuaiCount} penilaian
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="text-muted">Akun baru (&lt; 7 hari)</dt>
                    <dd className="mt-1 font-semibold text-navy tabular">
                      {newAccountVoteCount} penilaian, tersimpan tetapi tidak dihitung
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                  Hanya laporan dengan dua foto yang masuk hitungan baru. Penilaian biasa tidak menutup temuan.
                </p>
              </div>

              <div className="overflow-hidden rounded-[24px] jejak-glass-card">
                <ProjectLocationMap
                  route={project.route}
                  projectLat={project.lat}
                  projectLng={project.lng}
                  projectCode={project.code}
                  projectTitle={project.title}
                  pinColorHex={badgeStyle.fillHex}
                  radiusM={GEOFENCE_RADIUS_M}
                  heightClass="h-[220px]"
                />
                <p className="border-t border-line bg-surface px-4 py-3 text-xs text-muted tabular">
                  {snapshot.village.name}, {project.locationLabel} · {project.routeDemo ? "Simulasi ruas 600 m" : project.route ? "Ruas proyek" : "Titik proyek"} · batas{" "}
                  {GEOFENCE_RADIUS_M} m
                </p>
              </div>

              <AnomalyScreeningPanel
                anomalies={project.anomalies}
                unitPriceMillion={project.unitPriceMillion}
                targetVolume={project.targetVolume}
                targetUnit={project.targetUnit}
              />

              <section className="rounded-[24px] p-5 jejak-glass-card">
                <h2 className="text-base font-bold tracking-tight text-navy">
                  Draf laporan LAPOR! siap disusun
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-navy/80 tabular">
                  Periksa data pencairan, penilaian terbaru, dan riwayat temuan sebelum menyalin draf.
                </p>
                <Link
                  href={`/proyek/${project.code}/lapor`}
                  className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-navy px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Buka Draf Laporan
                </Link>
              </section>
            </aside>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
