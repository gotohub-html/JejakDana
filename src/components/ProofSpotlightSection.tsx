import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  Circle,
  FileText,
  MapPin,
} from "lucide-react";
import {
  formatCompactMillion,
  formatMismatchReason,
  type ComputedProject,
} from "@/lib/types";
import { ProofPixelBlocks } from "./PixelBlocks";
import { StatusBadge } from "./StatusBadge";

function formatFullRupiah(million: number): string {
  const amount = Math.round(million * 1_000_000);
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function getShortDate(label: string): string {
  return label.split(" ").slice(0, 3).join(" ");
}

export function ProofSpotlightSection({
  project,
}: {
  readonly project: ComputedProject;
}) {
  const sortedResponses = [...project.responses].sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso),
  );
  const latestResponse = sortedResponses[0] ?? null;
  const responseDate = latestResponse
    ? getShortDate(latestResponse.createdAtLabel)
    : null;

  const latestPhotoDate = project.latestPhoto
    ? getShortDate(project.latestPhoto.capturedAtLabel)
    : "Belum ada foto";

  const mainPhotoUrl = project.latestPhoto?.photoUrl ?? project.heroImage;
  const distanceM = project.latestPhoto?.distanceM ?? null;

  const sortedVerifications = [...project.publicVerifications]
    .filter((v) => v.moderation === "terbit")
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  const latestVerification = sortedVerifications[0] ?? null;
  const latestVerificationDate = latestVerification
    ? getShortDate(latestVerification.createdAtLabel)
    : null;

  // Build up to 2 secondary thumbnails from project records
  const candidateThumbs: { readonly url: string; readonly alt: string }[] = [];
  const seenUrls = new Set<string>([mainPhotoUrl]);

  for (const update of project.progressUpdates) {
    if (!seenUrls.has(update.photoUrl)) {
      seenUrls.add(update.photoUrl);
      candidateThumbs.push({
        url: update.photoUrl,
        alt: update.caption || `Progres ${update.progressPct}% ${project.title}`,
      });
    }
  }
  for (const verification of sortedVerifications) {
    if (!seenUrls.has(verification.photoUrl)) {
      seenUrls.add(verification.photoUrl);
      candidateThumbs.push({
        url: verification.photoUrl,
        alt: `Bukti lapangan ${verification.userLabel} untuk ${project.title}`,
      });
    }
  }
  if (!seenUrls.has(project.heroImage)) {
    seenUrls.add(project.heroImage);
    candidateThumbs.push({
      url: project.heroImage,
      alt: `Dokumentasi utama ${project.title}`,
    });
  }

  const fallbackGalleryPhotos: readonly {
    readonly url: string;
    readonly alt: string;
  }[] = [
    {
      url: "/images/road-concrete.png",
      alt: `Dokumentasi jalan rabat beton ${project.title}`,
    },
    {
      url: "/images/field-treemap.png",
      alt: `Dokumentasi area proyek ${project.title}`,
    },
    {
      url: "/images/drainage.png",
      alt: `Dokumentasi saluran dan infrastruktur ${project.title}`,
    },
  ];

  for (const fallback of fallbackGalleryPhotos) {
    if (candidateThumbs.length >= 2) {
      break;
    }
    if (!seenUrls.has(fallback.url)) {
      seenUrls.add(fallback.url);
      candidateThumbs.push(fallback);
    }
  }
  const secondaryThumbs = candidateThumbs.slice(0, 2);

  const highGap = (project.gapPoints ?? 0) > 20;
  const mismatchDetail = latestVerification?.mismatchReason
    ? ` (${formatMismatchReason(latestVerification.mismatchReason).toLowerCase()})`
    : "";
  const dateDetail = latestVerificationDate
    ? ` pada ${latestVerificationDate}`
    : "";

  const totalStepperCount = project.disbursements.length + 1;
  const stepperGridColsClass =
    totalStepperCount === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4";

  const verdictCard =
    project.badge === "perlu_tindak_lanjut"
      ? {
          title: "Tidak Sesuai",
          accentText: "text-[#B82323]",
          accentBg: "bg-[#B82323]",
          decorBg: "bg-[#FDE8E8]/85",
          decorBgSoft: "bg-[#FDE8E8]/55",
          iconKind: "alert" as const,
          summary: `${project.validMismatchCount} dari ${project.totalPublishedVerifications} penilaian warga sah menyatakan tidak sesuai${mismatchDetail}${dateDetail}.`,
        }
      : project.badge === "perlu_dicek"
        ? {
            title: "Perlu Dicek",
            accentText: "text-[#92540C]",
            accentBg: "bg-[#D97706]",
            decorBg: "bg-[#FDF3D7]/85",
            decorBgSoft: "bg-[#FDF3D7]/55",
            iconKind: "alert" as const,
            summary:
              project.totalPublishedVerifications > 0
                ? `${project.totalPublishedVerifications} laporan warga tercatat${dateDetail}; perlu pemeriksaan lanjutan di lokasi.`
                : "Terdapat penanda selisih dana cair terhadap progres fisik di lokasi.",
          }
        : project.badge === "terverifikasi_lokasi"
          ? {
              title: "Sesuai Lapangan",
              accentText: "text-[#256B28]",
              accentBg: "bg-[#256B28]",
              decorBg: "bg-[#DCEFD8]/85",
              decorBgSoft: "bg-[#DCEFD8]/55",
              iconKind: "check" as const,
              summary: `${project.sesuaiCount} dari ${project.totalPublishedVerifications} penilaian warga menyatakan kondisi fisik sesuai${dateDetail}.`,
            }
          : {
              title: "Belum Ada Bukti",
              accentText: "text-[#475569]",
              accentBg: "bg-[#475569]",
              decorBg: "bg-[#EAECEB]/85",
              decorBgSoft: "bg-[#EAECEB]/55",
              iconKind: "dot" as const,
              summary:
                "Belum ada laporan verifikasi warga yang diterbitkan pada proyek ini.",
            };

  return (
    <section
      id="bukti-lapangan"
      className="relative w-full scroll-mt-24 overflow-hidden border-t border-[#D5D5CD] bg-[#F2F2ED] py-14 sm:py-16 lg:py-24"
    >
      {/* Subtle right-side surface tint & hairline extending to right viewport edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[39%] right-0 hidden bg-[#ECECE6]/55 lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[39%] hidden w-px bg-[#DFDFD7]/80 lg:block"
      />

      <div className="relative z-20 w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
        <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-12">
          {/* Left 4 columns */}
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Bukti lapangan dari setiap proyek desa.
            </h2>
            <p className="mt-5 max-w-[340px] text-[15px] leading-relaxed text-[#4F5A69]">
              Lihat progres, foto lapangan, dan hasil verifikasi untuk
              memastikan proyek berjalan sesuai rencana.
            </p>
            <Link
              href={`/proyek/${project.code}`}
              className="mt-7 inline-flex items-center gap-2.5 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
            >
              <span>Buka Detail {project.code}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {/* Right 8 columns */}
          <div className="lg:col-span-8 lg:min-w-0">
            {/* Project header + Soft Sage Total Anggaran card */}
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative h-[82px] w-[128px] shrink-0 overflow-hidden rounded-xl bg-[#EAEAE3]">
                  <Image
                    src={mainPhotoUrl}
                    alt={project.title}
                    fill
                    className="object-cover"
                  />
                </div>
                <div>
                  <h3 className="text-xl font-bold tracking-tight text-navy lg:text-[22px]">
                    {project.title}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#576271] tabular">
                    <MapPin size={12} aria-hidden="true" />
                    <span>
                      {project.locationLabel}, {project.code}
                      {distanceM !== null ? ` (± ${distanceM} m)` : ""}
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#DCEFD8] px-3 py-0.5 text-[11px] font-semibold text-[#256B28]">
                      {project.fieldLabel}
                    </span>
                    <StatusBadge badge={project.badge} compact />
                  </div>
                </div>
              </div>

              <Link
                href={`/proyek/${project.code}`}
                className="group w-fit min-w-[210px] shrink-0 rounded-xl border border-[#D5D5CD] bg-[#DFE9DB] px-5 py-4 transition-colors hover:bg-[#D5E3CF]"
              >
                <p className="text-xs font-medium text-[#425243]">
                  Total Anggaran
                </p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="font-kpi text-[22px] font-bold tracking-tight text-navy tabular">
                    {formatFullRupiah(project.budgetMillion)}
                  </p>
                  <ArrowUpRight
                    size={16}
                    aria-hidden="true"
                    className="text-navy/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </div>
              </Link>
            </div>

            {/* Horizontal connecting line Stepper */}
            <div className="relative mt-9">
              <div className={`grid grid-cols-2 gap-6 ${stepperGridColsClass} sm:gap-4`}>
                {project.disbursements.map((stage) => {
                  const isPaid = stage.status === "cair";
                  return (
                    <div key={stage.id} className="relative">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-4 left-6 top-3 hidden h-[1.5px] bg-[#0B1F3B]/75 sm:block"
                      />
                      <div className="flex items-center">
                        {isPaid ? (
                          <span className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[#3E8E3B] text-white">
                            <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                          </span>
                        ) : (
                          <span className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1F3B]" />
                        )}
                      </div>
                      <p className="mt-3 text-xs font-bold text-navy">
                        Termin {stage.stageNumber}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#4F5A69] tabular">
                        ({stage.pct}%) {formatCompactMillion(stage.amountMillion)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#576271] tabular">
                        {isPaid
                          ? `Dicairkan ${stage.dateLabel.replace(` ${project.fiscalYear}`, "")}`
                          : stage.dateLabel}
                      </p>
                    </div>
                  );
                })}

                <div className="relative">
                  <div className="flex items-center">
                    <span
                      className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 bg-[#F2F2ED] ${
                        highGap ? "border-[#B82323]" : "border-[#256B28]"
                      }`}
                    />
                  </div>
                  <p className="mt-3 text-xs font-bold text-navy">
                    Progres Fisik
                  </p>
                  <p
                    className={`mt-0.5 text-xs font-semibold tabular ${
                      highGap ? "text-[#B82323]" : "text-[#256B28]"
                    }`}
                  >
                    {project.latestProgressPct ?? 0}% (Selisih{" "}
                    {project.gapPoints ?? 0})
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#576271] tabular">
                    {project.latestPhoto
                      ? `Foto ${latestPhotoDate}`
                      : latestPhotoDate}
                  </p>
                </div>
              </div>
            </div>

            {/* Galeri Bukti + Floating White Hasil Verifikasi Card */}
            <div className="mt-8 grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-navy">Galeri Bukti</h4>
                  <Link
                    href={`/proyek/${project.code}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:text-field-green-dark"
                  >
                    <span>Lihat Semua Foto</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-3 grid grid-cols-12 gap-3">
                  <div className="relative col-span-12 h-[220px] overflow-hidden rounded-xl bg-[#EAEAE3] sm:col-span-8 sm:h-[250px]">
                    <Image
                      src={mainPhotoUrl}
                      alt={`Foto lokasi ${project.title}`}
                      fill
                      className="object-cover"
                    />
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B1F3B]/92 px-3 py-1.5 text-[11px] font-medium text-white shadow-sm tabular">
                      <Camera size={12} aria-hidden="true" />
                      {distanceM !== null
                        ? `Foto lokasi (${distanceM} m)`
                        : `Dokumentasi ${project.code}`}
                    </span>
                  </div>

                  <div className="col-span-12 grid grid-cols-2 gap-3 sm:col-span-4 sm:grid-cols-1">
                    {secondaryThumbs.map((thumb, idx) => (
                      <div
                        key={`${thumb.url}-${idx}`}
                        className="relative h-[108px] overflow-hidden rounded-xl bg-[#EAEAE3] sm:h-[119px]"
                      >
                        <Image
                          src={thumb.url}
                          alt={thumb.alt}
                          fill
                          className="object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Floating white Hasil Verifikasi card */}
              <div className="flex flex-col lg:col-span-4 lg:pt-8">
                <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-[#D5D5CD] bg-white p-5 shadow-[0_12px_32px_rgba(11,31,59,0.08)]">
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -bottom-7 -right-5 h-24 w-24 rounded-full ${verdictCard.decorBg}`}
                  />
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -bottom-5 right-9 h-14 w-14 rounded-full ${verdictCard.decorBgSoft}`}
                  />

                  <div className="relative z-10">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-white ${verdictCard.accentBg}`}
                      >
                        {verdictCard.iconKind === "alert" ? (
                          <AlertCircle size={13} aria-hidden="true" />
                        ) : verdictCard.iconKind === "check" ? (
                          <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                        ) : (
                          <Circle size={10} aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-xs font-semibold text-navy">
                        Hasil Verifikasi
                      </span>
                    </div>

                    <p
                      className={`mt-4 text-2xl font-bold tracking-tight ${verdictCard.accentText}`}
                    >
                      {verdictCard.title}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#4F5A69] tabular">
                      {verdictCard.summary}
                    </p>
                  </div>

                  <div className="relative z-10 mt-6">
                    <Link
                      href={`/proyek/${project.code}#verifikasi-warga`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-navy hover:text-field-green-dark"
                    >
                      <span>Lihat Detail Verifikasi</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Soft Gray Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D5D5CD] bg-[#EAEAE3]/85 px-5 py-4">
              <div className="flex items-center gap-3.5">
                <FileText
                  size={20}
                  aria-hidden="true"
                  className="shrink-0 text-navy"
                />
                <div>
                  <p className="text-sm font-bold text-navy">
                    Tanggapan Desa &amp; Draf LAPOR!
                  </p>
                  <p className="mt-0.5 text-xs text-[#576271]">
                    {responseDate
                      ? `Hak jawab perangkat desa (${responseDate}) dan draf laporan terbuka siap disalin.`
                      : "Belum ada tanggapan resmi perangkat desa; draf laporan terbuka siap disalin."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/proyek/${project.code}#hak-jawab`}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-3.5 py-2 text-xs font-semibold text-navy transition-colors hover:bg-[#F9F9F5]"
                >
                  <span>Lihat Detail &amp; Hak Jawab</span>
                </Link>
                <Link
                  href={`/proyek/${project.code}/lapor`}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0B1F3B] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
                >
                  <span>Buat Draf LAPOR!</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ProofPixelBlocks />
    </section>
  );
}
