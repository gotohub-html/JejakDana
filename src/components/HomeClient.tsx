"use client";

import { IllustrationTag } from "@/components/IllustrationTag";
import Image from "next/image";
import Link from "next/link";

import { useState } from "react";
import { useHomeMotion } from "./useHomeMotion";
import type { VillageSnapshot } from "@/lib/store";
import {
  formatRupiahMillion,
  type BadgeKind,
  type VillageFieldKey,
} from "@/lib/types";
import { Meteran } from "./Meteran";
import { ProjectListSection } from "./ProjectListSection";
import { VillageMap } from "./VillageMap";
import { VillageTreemap } from "./VillageTreemap";

interface HomeClientProps {
  readonly snapshot: VillageSnapshot;
}

const VERIFICATION_STEPS: readonly string[] = [
  "Masuk sebagai warga dengan nama samaran, tanpa KTP.",
  "Berdiri dekat lokasi proyek. HP mengecek jarak Anda, maksimal 50 m.",
  "Ambil dua foto lewat kamera: gambaran luas dan detail pekerjaan.",
  "Isi fakta yang terlihat, pilih sesuai atau tidak sesuai, lalu laporan terbit.",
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
                className="inline-flex min-h-11 items-center rounded-[8px] bg-[#0B1F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                Lihat proyek desa
              </a>

              <a
                href="#cara-mengecek"
                className="inline-flex min-h-11 items-center underline underline-offset-4 text-sm font-semibold text-navy transition-colors hover:text-field-green-dark"
              >
                Cara mengecek
              </a>
            </div>
          </div>
        </div>

        <div className="relative lg:contents">
          {/* Full-bleed right Hero photo attached to true viewport right edge */}
          <div className="relative h-[236px] w-full overflow-hidden sm:h-[300px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[54%]">
            <IllustrationTag src="/images/field-treemap.webp" />
            <Image
              src="/images/field-treemap.webp"
              alt="Jalan desa yang sedang dicor di tepi sawah"
              fill
            sizes="(min-width: 1024px) 45vw, 100vw"
              priority
              data-motion="photo"
              className="object-cover"
            />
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
            <p className="text-xs font-bold text-navy">
              APBDes {snapshot.village.fiscalYear}
            </p>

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
                <p className="text-lg font-bold leading-tight text-[#256B28] tabular">
                  {realizationLabel}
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
                Lihat rincian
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
              <IllustrationTag src={spotlightProject.latestPhoto?.photoUrl} />
              {spotlightProject.latestPhoto ? (
                <Image
                  src={spotlightProject.latestPhoto.photoUrl}
                  alt={`Foto lapangan ${heroProjectTitle}`}
                  fill
            sizes="(min-width: 1024px) 15vw, 28vw"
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
              </div>
              <p className="mt-1 text-base font-bold leading-tight sm:text-lg xl:text-xl">
                {heroProjectTitle}
              </p>
              <div className="mt-3">
                <Meteran
                  disbursedPct={heroDisbursedPct ?? 0}
                  progressPct={heroProgressPct ?? null}
                  tone="dark"
                />
              </div>
            </div>
          </Link>
        )}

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

      <section
        id="cara-mengecek"
        className="w-full bg-[#0B1F3B] px-5 py-16 text-white sm:px-8 lg:px-16 lg:py-24 xl:px-20 2xl:px-28"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="max-w-[640px] text-3xl font-bold leading-[1.1] tracking-[-0.025em] sm:text-4xl lg:text-[42px]">
            Kalau tidak sesuai, warga bisa menunjukkan buktinya.
          </h2>
          <p className="max-w-[380px] text-[15px] leading-relaxed text-[#B8C7DA]">
            Empat langkah dari pinggir jalan proyek. Nama samaran, tanpa KTP.
          </p>
        </div>

        <ol data-motion="steps" className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
          {VERIFICATION_STEPS.map((step, index) => (
            <li key={step} className="relative lg:pr-8">
              <div aria-hidden="true" className="mb-4 flex items-center gap-3">
                <span className="font-kpi text-3xl font-bold text-sage-border tabular">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="h-px flex-1 border-t border-dashed border-white/30" />
              </div>
              <p className="text-[15px] leading-relaxed text-[#DCE5F0]">{step}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 flex flex-col gap-8 border-t border-white/15 pt-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href={`/proyek/${heroProjectCode}/cek`}
              className="inline-flex min-h-11 items-center rounded-[8px] bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-sage"
            >
              Cek {heroProjectCode} sekarang
            </Link>
            <a
              href="#daftar-proyek"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4 hover:text-sage-border"
            >
              Pilih proyek lain
            </a>
          </div>
          <p className="max-w-[560px] text-xs leading-relaxed text-[#9DB0C9]">
            Batas yang kami akui: GPS bisa dipalsukan dan warga bisa dibayar.
            JejakDana mempersulit kecurangan, tetapi tidak menetapkan vonis.
            Pemeriksaan resmi tetap di Inspektorat, Ombudsman, atau aparat
            berwenang.
          </p>
        </div>
      </section>
    </>
  );
}
