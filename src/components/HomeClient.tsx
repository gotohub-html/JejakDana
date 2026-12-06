"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, TrendingUp } from "lucide-react";
import { useState } from "react";
import { useHomeMotion } from "./useHomeMotion";
import type { VillageSnapshot } from "@/lib/store";
import {
  formatRupiahMillion,
  type BadgeKind,
  type VillageFieldKey,
} from "@/lib/types";
import {
  DarkSectionLeftPixelBlocks,
  DarkSectionPixelBlocks,
  HeroArchitecturalOverlays,
} from "./PixelBlocks";
import { ProjectListSection } from "./ProjectListSection";
import { ProofSpotlightSection } from "./ProofSpotlightSection";
import { VillageMap } from "./VillageMap";
import { VillageTreemap } from "./VillageTreemap";

interface HomeClientProps {
  readonly snapshot: VillageSnapshot;
}

const VERIFICATION_STEPS: readonly string[] = [
  "Masuk dengan email atau Google dan pilih nama samaran.",
  "Pilih proyek di lokasi lalu isi fakta lapangan yang Anda lihat.",
  "Ambil foto bukti langsung lewat kamera di lokasi.",
  "Pilih sesuai atau tidak sesuai; pantau hasilnya secara terbuka.",
];

export function HomeClient({ snapshot }: HomeClientProps) {
  const [activeField, setActiveField] = useState<VillageFieldKey | "semua">(
    "semua",
  );
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  useHomeMotion();

  function handleJumpToFlaggedProjects() {
    setStatusFilter("perlu_tindak_lanjut");
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.scrollIntoView({ block: "start" });
    }
  }

  const spotlightProject =
    snapshot.projects.find((p) => p.code === "CM-01") ??
    snapshot.projects[0] ??
    null;

  const heroProjectCode = spotlightProject?.code ?? "CM-01";
  const heroProjectTitle =
    spotlightProject?.title ?? "Jalan Rabat Beton RT 03";
  const heroProgressPct = spotlightProject?.latestProgressPct;
  const heroDisbursedPct = spotlightProject?.disbursedPct;
  const heroPhotoDate = spotlightProject?.latestPhoto
    ? spotlightProject.latestPhoto.capturedAtLabel
        .split(" ")
        .slice(0, 3)
        .join(" ")
    : null;

  const realizationLabel = `${snapshot.summary2026.realizationPct
    .toFixed(1)
    .replace(".", ",")}%`;

  return (
    <>
      {/* Section 01: Hero */}
      <section className="relative w-full overflow-x-clip bg-[#F1F1EC] lg:flex lg:min-h-[calc(100svh-5rem)] lg:flex-col">
        <HeroArchitecturalOverlays />
        {/* Hero Main Headline, Copy, CTA & Floating APBDes Card in natural flex column flow */}
        <div className="z-20 flex flex-1 flex-col justify-center">
          <div className="w-full px-5 py-6 sm:px-8 lg:w-[46%] lg:py-8 lg:pl-16 lg:pr-8 xl:pl-20 xl:pr-10 2xl:pl-28 2xl:pr-12">
            <h1 className="relative z-20 text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-navy sm:text-5xl lg:text-[clamp(2.875rem,min(4.6vw,9svh),6rem)]">
              <span className="block">Dari angka</span>
              <span className="block">di baliho ke bukti</span>
              <em className="block font-bold italic text-[#4E9A47]">
                di lapangan.
              </em>
            </h1>

            <p className="mt-5 max-w-[460px] text-[15px] leading-relaxed text-[#4F5A69] 2xl:text-base">
              Pantau penggunaan APBDes 2026 secara transparan, dari rencana
              hingga realisasi, lengkap dengan bukti proyek di lapangan.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-7">
              <a
                href="#daftar-proyek"
                className="inline-flex items-center gap-3 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                <span>Lihat Proyek Desa</span>
                <ArrowRight size={15} aria-hidden="true" />
              </a>

              <a
                href="#cara-mengecek"
                className="inline-flex min-h-11 items-center underline underline-offset-4 text-sm font-semibold text-navy transition-colors hover:text-field-green-dark"
              >
                Cara Mengecek
              </a>
            </div>
          </div>
        </div>

        <div className="relative lg:contents">
          {/* Full-bleed right Hero photo attached to true viewport right edge */}
          <div className="relative h-[236px] w-full overflow-hidden sm:h-[300px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[54%]">
            <Image
              src="/images/hero-field.webp"
              alt=""
              fill
              priority
              data-motion="photo"
              className="object-cover"
            />
            <div aria-hidden="true" data-motion="tiles" className="absolute left-0 top-0 z-10 grid grid-cols-2 lg:hidden">
              <span className="size-7 bg-field-green-dark" />
              <span className="size-7 bg-field-green/65" />
              <span className="size-7 bg-sage-border/60" />
            </div>
            {/* Top sky veil gradient so right nav stays crisp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-white/85 via-white/45 to-transparent"
            />
            {/* Bottom-right dark scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0B1F3B]/80 via-[#0B1F3B]/35 to-transparent"
            />
          </div>

          {/* Floating White APBDes Card on right photo */}
          <div className="relative z-30 mx-5 mb-4 -mt-24 rounded-xl border border-line bg-white px-4 pt-3 pb-1 shadow-md sm:mx-8 lg:absolute lg:right-16 lg:top-8 lg:m-0 lg:w-[296px] lg:p-5 xl:right-20 2xl:right-28">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-[#4E9A47]"
              />
              <span className="text-xs font-bold text-navy">
                APBDes {snapshot.village.fiscalYear}
              </span>
            </div>

            <div className="mt-2 lg:mt-3.5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#576271]">
                  Total Anggaran
                </p>
                <p className="font-kpi mt-0.5 text-[22px] font-bold leading-tight tracking-tight text-navy tabular">
                  {formatRupiahMillion(snapshot.village.totalBudgetMillion)}
                </p>
              </div>

              <div className="text-right">
                <p className="inline-flex items-center justify-end gap-1 text-lg font-bold leading-tight text-[#256B28] tabular">
                  <TrendingUp size={15} aria-hidden="true" />
                  <span>{realizationLabel}</span>
                </p>
                <p className="mt-0.5 text-xs text-[#576271] tabular">
                  cair ke {snapshot.summary2026.projectCount} proyek
                </p>
              </div>
            </div>

            <div className="mt-2 lg:mt-4 flex items-center justify-between gap-2 border-t border-[#E6E6DF] lg:pt-3 text-xs font-semibold">
              <button
                type="button"
                onClick={handleJumpToFlaggedProjects}
                className="min-h-11 lg:min-h-8 rounded py-0.5 text-left text-[#B82323] transition-colors hover:bg-[#FDE8E8] hover:underline hover:underline-offset-4 tabular"
              >
                ▲ {snapshot.summary2026.badgeCounts.perlu_tindak_lanjut} perlu
                tindak lanjut
              </button>
              <a
                href="#alokasi-apbdes"
                className="inline-flex min-h-11 lg:min-h-8 shrink-0 items-center gap-1 text-navy transition-colors hover:text-field-green-dark"
              >
                <span>Lihat Rincian</span>
                <ArrowRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {spotlightProject && (
          <Link
            href={`/proyek/${heroProjectCode}`}
            className="group relative z-20 grid grid-cols-[28%_1fr] bg-navy text-white lg:w-[46%] lg:grid-cols-[32%_1fr]"
          >
            <div data-motion="photo" className="relative overflow-hidden">
              {spotlightProject.latestPhoto ? (
                <Image
                  src={spotlightProject.latestPhoto.photoUrl}
                  alt={`Foto lapangan ${heroProjectTitle}`}
                  fill
                  className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
                />
              ) : (
                <span className="grid h-full place-items-center bg-navy-soft p-3 text-center text-xs">Belum ada foto</span>
              )}
            </div>

            <div className="min-w-0 p-4 sm:px-6 sm:py-5 2xl:px-8 2xl:py-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-white/80 tabular">
                  {heroProjectCode}{heroPhotoDate && ` · Foto ${heroPhotoDate}`}
                </p>
                <ArrowRight size={18} aria-hidden="true" className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
              </div>
              <p className="mt-1 text-base font-bold leading-tight sm:text-lg xl:text-xl">
                {heroProjectTitle}
              </p>
              <div data-motion="compare" className="mt-3 grid grid-cols-[auto_minmax(1rem,1fr)_auto] items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                <span>Dana cair</span>
                <span aria-hidden="true" className="h-1.5 bg-white/20">
                  <span data-fill className="block h-full bg-white" style={{ width: `${heroDisbursedPct}%` }} />
                </span>
                <strong className="font-kpi text-right text-xl leading-tight xl:text-2xl">{heroDisbursedPct}%</strong>
                <span>Progres fisik</span>
                {heroProgressPct != null ? (
                  <>
                    <span aria-hidden="true" className="h-1.5 bg-white/20">
                      <span data-fill className="block h-full bg-sage-border" style={{ width: `${heroProgressPct}%` }} />
                    </span>
                    <strong className="font-kpi text-right text-xl leading-tight text-sage-border xl:text-2xl">{heroProgressPct}%</strong>
                  </>
                ) : (
                  <span className="col-span-2 text-right">Belum dilaporkan</span>
                )}
              </div>
            </div>
            <span aria-hidden="true" data-motion="tiles" className="pointer-events-none absolute left-full top-0 hidden grid-cols-2 lg:grid">
              <span className="size-10 bg-field-green-dark" />
              <span className="size-10 bg-field-green/65" />
              <span className="size-10 bg-sage-border/60" />
            </span>
          </Link>
        )}

        {/* Bottom-right subtle scroll prompt */}
        <div className="pointer-events-none absolute bottom-6 right-10 z-20 hidden items-center gap-3 lg:right-16 lg:flex xl:right-20 2xl:right-28">
          <p className="shrink-0 text-right text-xs font-medium leading-snug text-white/95">
            Scroll untuk
            <br />
            jelajahi lebih lanjut
          </p>
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="flex flex-col items-center">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              <span className="h-12 w-px bg-white/75" />
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </div>
            <div className="flex h-6 w-4 items-start justify-center rounded-full border border-white/85 pt-1">
              <span className="h-1.5 w-0.5 rounded-full bg-white" />
            </div>
          </div>
        </div>
      </section>

      {/* Section 02: Alokasi APBDes */}
      <VillageTreemap
        fields={snapshot.village.fields}
        totalBudgetMillion={snapshot.village.totalBudgetMillion}
        activeField={activeField}
        onSelectField={setActiveField}
      />

      {/* Section 03: Peta Proyek */}
      <VillageMap
        projects={snapshot.projects}
        activeField={snapshot.village.fields.find((field) => field.key === activeField)}
        onResetField={() => setActiveField("semua")}
        onJumpToStatus={setStatusFilter}
      />

      {/* Section 04: Daftar Proyek */}
      <ProjectListSection
        projects={snapshot.projects}
        activeField={activeField}
        onChangeField={setActiveField}
        selectedStatus={statusFilter}
        onStatusChange={setStatusFilter}
      />

      {/* Section 05: Bukti Proyek */}
      {spotlightProject ? (
        <ProofSpotlightSection project={spotlightProject} />
      ) : null}

      {/* Section 06: Dark Statement */}
      <section
        id="cara-mengecek"
        className="relative w-full overflow-hidden bg-[#0B1F3B] text-white lg:min-h-[460px]"
      >
        <DarkSectionLeftPixelBlocks />
        <div className="relative z-20 w-full px-5 py-16 sm:px-8 lg:px-16 lg:py-24 xl:px-20 2xl:px-28">
          <div className="lg:w-[62%]">
            <div className="flex flex-col justify-between gap-12">
              <div className="grid gap-10 lg:grid-cols-2 lg:gap-10">
                <div>
                  <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-white sm:text-4xl lg:text-[42px]">
                    Kalau tidak sesuai, warga bisa menunjukkan buktinya.
                  </h2>
                  <p className="mt-5 max-w-[350px] text-[14.5px] leading-relaxed text-[#B8C7DA]">
                    Ikuti empat langkah berikut untuk memverifikasi proyek di
                    desa Anda, dengan nama samaran dan tanpa KTP.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-4">
                    <Link
                      href={`/proyek/${heroProjectCode}/cek`}
                      className="inline-flex items-center gap-2.5 rounded-[8px] bg-field-green-dark px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#18412A]"
                    >
                      <span>Cek Proyek Prioritas ({heroProjectCode})</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                    <a
                      href="#daftar-proyek"
                      className="inline-flex min-h-11 items-center underline underline-offset-4 text-sm font-semibold text-white transition-colors hover:border-white hover:text-[#DCEFD8]"
                    >
                      Pilih Proyek Lain
                    </a>
                  </div>
                </div>

                <div className="relative lg:pl-8">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 hidden w-px bg-white/10 lg:block"
                  />
                  <ol className="space-y-5">
                    {VERIFICATION_STEPS.map((step, index) => (
                      <li key={step} className="flex items-start gap-4">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0B1F3B] tabular">
                          {index + 1}
                        </span>
                        <p className="pt-0.5 text-[14px] leading-relaxed text-[#DCE5F0]">
                          {step}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Bottom full-width hairline across left+center */}
              <div className="border-t border-white/15 pt-5">
                <p className="text-xs leading-relaxed text-[#9DB0C9]">
                  Batas yang kami akui: GPS bisa dipalsukan dan warga bisa
                  dibayar. JejakDana memperkuat bukti dan mempersulit
                  kecurangan, tetapi tidak menetapkan vonis. Pemeriksaan resmi
                  tetap di Inspektorat, Ombudsman, atau aparat berwenang.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right ~34%: B&W field photo + green pixel mosaic flush to true right viewport edge */}
        <div className="relative h-[280px] w-full overflow-hidden sm:h-[320px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[34%]">
          <Image
            src="/images/section-dark-bw.png"
            alt="Dokumentasi verifikasi proyek desa di lapangan"
            fill
            className="object-cover grayscale"
          />
          <DarkSectionPixelBlocks />
        </div>
      </section>
    </>
  );
}
