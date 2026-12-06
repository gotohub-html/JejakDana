import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle, Check, MapPin } from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import {
  CitizenVerificationList,
  MobileStickyActionBar,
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
import { getProjectSnapshot, getVillageSnapshot } from "@/lib/store";
import {
  GAP_WARN_POINTS,
  GEOFENCE_RADIUS_M,
  MIN_ACCOUNT_AGE_DAYS,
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
  const [project, snapshot, user] = await Promise.all([
    getProjectSnapshot(code),
    getVillageSnapshot(),
    getSessionUser(),
  ]);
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

  const verificationItems: readonly CitizenVerificationDisplayItem[] =
    publishedVerifications.map((v) => ({
      verification: v,
      countLabel: formatVerificationCountLabel(v),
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
  const topMismatch = getTopMismatchReason(publishedVerifications);
  const newAccountVoteCount = publishedVerifications.filter(
    (v) => v.accountAgeDays < MIN_ACCOUNT_AGE_DAYS,
  ).length;

  const paidStageLabels = project.disbursements
    .filter((d) => d.status === "cair")
    .map((d) => d.label.replace(/^Termin\s+/i, ""));

  const timelineFrames: TimelineFrameItem[] = [];
  if (chronologicalUpdates.length > 0) {
    if (chronologicalUpdates.length < 3) {
      const firstUpdate = chronologicalUpdates[0];
      const baselineDate =
        project.disbursements[0]?.dateLabel ??
        (firstUpdate ? formatShortDate(firstUpdate.capturedAtLabel) : "Awal");
      timelineFrames.push({
        id: `${project.code}-baseline`,
        progressPct: 0,
        photoUrl: project.heroImage,
        dateShort: baselineDate,
        capturedAtLabel: baselineDate,
        caption: `Kondisi awal lokasi ${project.title}`,
        distanceM: firstUpdate ? firstUpdate.distanceM : 14,
        withinGeofence: firstUpdate ? firstUpdate.withinGeofence : true,
        isLatest: false,
      });
    }
    const visibleUpdates =
      chronologicalUpdates.length > 3
        ? chronologicalUpdates.slice(-3)
        : chronologicalUpdates;
    visibleUpdates.forEach((update, idx) => {
      const isLast = idx === visibleUpdates.length - 1;
      timelineFrames.push({
        id: update.id,
        progressPct: update.progressPct,
        photoUrl: update.photoUrl,
        dateShort: formatShortDate(update.capturedAtLabel),
        capturedAtLabel: update.capturedAtLabel,
        caption: update.caption,
        distanceM: update.distanceM,
        withinGeofence: update.withinGeofence,
        decreaseReason: update.decreaseReason,
        isLatest: isLast,
      });
    });
  }

  return (
    <div className="pb-20 lg:pb-0">
      <BrandHeader initialUser={user} />

      <main className="relative overflow-x-clip bg-[#F2F2ED] pb-16 pt-4 md:pt-6">
        <div className="relative z-[1] w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
          {/* Band 1: Intro Detail Proyek */}
          <section className="grid gap-4 pb-5 lg:gap-8 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                <nav
                  aria-label="Navigasi detail proyek"
                  className="flex flex-wrap items-center text-xs font-medium text-muted tabular"
                >
                  <Link
                    href="/"
                    className="transition-colors hover:text-navy"
                  >
                    Beranda
                  </Link>
                  <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                    /
                  </span>
                  <Link
                    href="/#daftar-proyek"
                    className="transition-colors hover:text-navy"
                  >
                    Proyek
                  </Link>
                  <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                    /
                  </span>
                  <span aria-current="page" className="font-semibold text-navy">{project.code}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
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
                <span className="inline-flex items-center rounded-[4px] bg-[#DCEFD8] px-2.5 py-1 text-xs font-semibold text-[#256B28]">
                  {project.fieldLabel}
                </span>
                {project.anomalies.map((signal) => (
                  <span
                    key={`${signal.kind}-${signal.relatedCode ?? ""}`}
                    className="inline-flex items-center rounded-[4px] border border-dashed border-[#A8B0A6] bg-white/70 px-2.5 py-1 text-xs font-medium text-navy tabular"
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
              <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#CEDECA] bg-[#DFE9DB] px-3.5 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted sm:text-[11.5px]">
                    Pagu anggaran
                  </p>
                  <p className="font-kpi mt-1 text-base font-bold text-navy sm:text-xl lg:text-2xl">
                    {formatCompactMillion(project.budgetMillion)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted tabular sm:text-[11.5px]">
                    Sudah cair ({project.disbursedPct}%)
                  </p>
                  <p className="font-kpi mt-1 text-base font-bold text-navy sm:text-xl lg:text-2xl">
                    {formatCompactMillion(project.disbursedMillion)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted sm:text-[11.5px]">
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
                <div className="relative min-w-0 border-l-4 border-field-green-bright bg-navy-soft p-4 sm:p-6">
                  <div className="pointer-events-none absolute right-0 top-0 flex" aria-hidden="true">
                    <span className="size-4 bg-field-green-bright" />
                    <span className="size-4 bg-sage-border" />
                  </div>
                  <h2 className="text-base font-bold">Dana cair dan progres fisik</h2>
                  <dl className="mt-3 grid grid-cols-2 gap-3 tabular lg:grid-cols-1">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <dt className="text-sm text-white/85">Dana cair</dt>
                        <dd className="font-kpi text-2xl font-bold leading-none">{project.disbursedPct}%</dd>
                      </div>
                      <div aria-hidden="true" className="mt-1.5 h-1.5 bg-white/20">
                        <div className="h-full bg-white" style={{ width: `${project.disbursedPct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <dt className="text-sm text-white/85">Progres fisik</dt>
                        <dd className="font-kpi text-lg font-bold leading-none text-sage">
                          {project.latestProgressPct === null ? "Belum dilaporkan" : `${project.latestProgressPct}%`}
                        </dd>
                      </div>
                      {project.latestProgressPct !== null && (
                        <div aria-hidden="true" className="mt-2 h-2 bg-white/20">
                          <div className="h-full bg-sage-border" style={{ width: `${project.latestProgressPct}%` }} />
                        </div>
                      )}
                    </div>
                  </dl>
                  {project.gapPoints !== null && (
                    <p className="mt-3 border-t border-white/20 pt-2 text-sm font-semibold">Selisih {project.gapPoints} poin</p>
                  )}
                </div>
            )}
          />
        </section>

        {/* Sticky In-Page Section Jump Bar */}
        <ProjectSectionJumpBar />

        <div className="relative z-[1] w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
          {/* Band 3: Alur Dana, Hak Jawab & Penilaian */}
          <section className="mt-10 grid gap-8 border-t border-[#D5D5CD] pt-10 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 space-y-10 lg:col-span-8">
              {/* 1. Alur pencairan & progres fisik */}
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
                            className="absolute left-6 right-[-1.25rem] top-[11px] hidden h-[2px] bg-[#D5D5CD] sm:block"
                          />
                        ) : null}
                        <div className="relative z-10 inline-flex items-center">
                          {isPaid ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#4E9A47] text-white">
                              <Check
                                size={14}
                                strokeWidth={2.75}
                                aria-hidden="true"
                              />
                            </span>
                          ) : (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-navy bg-[#F1F1EC]" />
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
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E3E3DB]">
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
                        Progres fisik menurut foto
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
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E3E3DB]">
                      <div
                        className="h-full rounded-full bg-[#4E9A47]"
                        style={{
                          width: `${Math.min(100, Math.max(0, project.latestProgressPct ?? 0))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {project.gapPoints !== null &&
                project.gapPoints > GAP_WARN_POINTS ? (
                  <div className="mt-5 rounded-[8px] border border-[#EAD39C] bg-[#FDF3D7] px-4 py-3 text-xs font-medium text-[#92540C] tabular">
                    Selisih {project.gapPoints} poin: dana mendahului pekerjaan. Batas wajar yang kami pakai {GAP_WARN_POINTS} poin.
                  </div>
                ) : null}
              </div>

              {/* 2. Tanggapan perangkat desa (hak jawab) */}
              <div
                id="hak-jawab"
                className="scroll-mt-36 border-t border-[#D5D5CD] pt-8"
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
                      className="font-semibold text-field-green-dark underline decoration-[#CEDECA] underline-offset-4 hover:text-navy"
                    >
                      Tulis hak jawab
                    </Link>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Ditulis oleh akun perangkat desa. Nama pribadi tidak ditampilkan.
                </p>

                {chronologicalResponses.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-[#D5D5CD] bg-white p-5 text-sm text-muted">
                    Belum ada tanggapan resmi perangkat desa untuk proyek ini.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {chronologicalResponses.map((resp) => (
                      <article
                        key={resp.id}
                        className="rounded-xl border border-[#D5D5CD] bg-white p-5"
                      >
                        <p className="text-sm italic leading-relaxed text-navy">
                          &ldquo;{resp.message}&rdquo;
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span className="font-medium text-navy/80">
                            {resp.authorRole}
                          </span>
                          <span className="tabular">{resp.createdAtLabel}</span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Penilaian warga terbaru */}
              <div
                id="verifikasi-warga"
                className="scroll-mt-36 border-t border-[#D5D5CD] pt-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-navy">
                    Penilaian warga terbaru
                  </h2>
                  <Link
                    href={`/proyek/${project.code}/cek`}
                    className="text-xs font-semibold text-field-green-dark underline decoration-[#CEDECA] underline-offset-4 hover:text-navy"
                  >
                    Cek proyek ini
                  </Link>
                </div>

                <CitizenVerificationList
                  projectCode={project.code}
                  items={verificationItems}
                />

                <p className="mt-4 text-xs text-muted">
                  Koordinat dan identitas penilai tidak ditampilkan ke publik.
                </p>
              </div>
            </div>

            {/* Penilaian warga dan bukti pendukung */}
            <aside
              id="peta-anomali"
              className="min-w-0 scroll-mt-36 space-y-5 lg:col-span-4"
            >
              <div className="rounded-xl border border-[#D5D5CD] bg-white p-6 shadow-[0_8px_24px_rgba(11,31,59,0.05)]">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${
                      project.validMismatchCount >= RED_FLAG_QUORUM
                        ? "bg-[#B82323]"
                        : project.validMismatchCount > 0
                          ? "bg-[#92540C]"
                          : "bg-[#4E9A47]"
                    }`}
                  >
                    {project.validMismatchCount === 0 ? (
                      <Check size={14} strokeWidth={2.75} aria-hidden="true" />
                    ) : (
                      <AlertCircle size={14} aria-hidden="true" />
                    )}
                  </span>
                  <h2 className="text-sm font-bold text-navy tabular">
                    Penilaian warga atas klaim {project.latestProgressPct ?? 0}%
                  </h2>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                  <span
                    className={`font-kpi text-4xl font-bold tracking-tight ${
                      project.validMismatchCount >= RED_FLAG_QUORUM
                        ? "text-[#B82323]"
                        : project.validMismatchCount > 0
                          ? "text-[#92540C]"
                          : "text-navy"
                    }`}
                  >
                    {project.validMismatchCount} dari{" "}
                    {project.totalPublishedVerifications}
                  </span>
                  <span className="text-xs font-medium text-muted">
                    menilai tidak sesuai
                  </span>
                </div>

                <dl className="mt-5 divide-y divide-[#ECECE6] border-t border-[#ECECE6] text-xs">
                  <div className="py-3">
                    <dt className="text-muted">Syarat merah</dt>
                    <dd className="mt-1 font-semibold leading-relaxed text-navy tabular">
                      {project.validMismatchCount >= RED_FLAG_QUORUM
                        ? "Terpenuhi: 3 akun berbeda, umur >= 7 hari, foto dalam radius"
                        : "Belum terpenuhi (butuh 3 akun berbeda, umur >= 7 hari, dalam radius 50 m)"}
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

                <p className="mt-2 border-t border-[#ECECE6] pt-4 text-[11.5px] leading-relaxed text-muted">
                  Penilaian &apos;sesuai&apos; tidak membatalkan lencana merah, supaya tidak bisa ditutup dengan suara bayaran.
                </p>
              </div>

              {/* Aerial Map Preview Card */}
              <div className="overflow-hidden rounded-xl border border-[#D5D5CD] bg-white shadow-[0_6px_24px_rgba(11,31,59,0.04)]">
                <div className="relative h-[190px] w-full overflow-hidden bg-[#DFE9DB]">
                  <img
                    src="/images/map-village.png"
                    alt={`Peta lokasi ${project.title}`}
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <div
                      className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed"
                      style={{
                        borderColor: badgeStyle.fillHex,
                        backgroundColor: "rgba(255, 255, 255, 0.22)",
                      }}
                    >
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white shadow-md"
                        style={{ backgroundColor: badgeStyle.fillHex }}
                      >
                        <MapPin size={16} aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </div>
                <p className="border-t border-[#ECECE6] px-4 py-3 text-xs text-muted tabular">
                  {snapshot.village.name}, {project.locationLabel}, radius{" "}
                  {GEOFENCE_RADIUS_M} m
                </p>
              </div>

              {/* 2. Unified Explainable AI Anomaly Screening Panel */}
              <AnomalyScreeningPanel
                anomalies={project.anomalies}
                unitPriceMillion={project.unitPriceMillion}
                targetVolume={project.targetVolume}
                targetUnit={project.targetUnit}
              />

              {/* 3. Soft Sage Draf laporan LAPOR! Card */}
              <section className="rounded-xl border border-[#CEDECA] bg-[#DFE9DB] p-5">
                <h2 className="text-base font-bold tracking-tight text-navy">
                  Draf laporan LAPOR! siap disusun
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-navy/80 tabular">
                  Seluruh angka pencairan, stempel waktu server, dan{" "}
                  {project.validMismatchCount} penilaian sah sudah terangkum untuk disalin ke lapor.go.id.
                </p>
                <Link
                  href={`/proyek/${project.code}/lapor`}
                  className="mt-4 inline-flex items-center justify-center rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Buka Draf Laporan
                </Link>
              </section>
            </aside>
          </section>
        </div>
      </main>

      <Footer />
      <MobileStickyActionBar projectCode={project.code} />
    </div>
  );
}
