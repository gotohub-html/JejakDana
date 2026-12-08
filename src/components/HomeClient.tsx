"use client";

import { ArrowUpRight, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { IllustrationTag } from "@/components/IllustrationTag";
import type { VillageSnapshot } from "@/lib/store";
import {
  formatRupiahMillion,
  type BadgeKind,
  type VillageFieldKey,
} from "@/lib/types";
import { PillSelect, type PillSelectOption } from "./PillSelect";
import { ProjectListSection } from "./ProjectListSection";
import { useHomeMotion } from "./useHomeMotion";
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

const HERO_FIELD_OPTIONS: readonly PillSelectOption<
  VillageFieldKey | "semua"
>[] = [
  { value: "semua", label: "Semua Bidang" },
  { value: "pembangunan", label: "Pembangunan" },
  { value: "pemberdayaan", label: "Pemberdayaan" },
  { value: "bencana", label: "Bencana" },
  { value: "pembinaan", label: "Pembinaan" },
];

const HERO_STATUS_OPTIONS: readonly PillSelectOption<BadgeKind | "semua">[] = [
  { value: "semua", label: "Semua Status" },
  { value: "perlu_tindak_lanjut", label: "Perlu tindak lanjut" },
  { value: "perlu_dicek", label: "Perlu dicek" },
  { value: "terverifikasi_lokasi", label: "Terverifikasi lokasi" },
  { value: "belum_ada_bukti", label: "Belum ada bukti" },
];

const HERO_YEAR_OPTIONS: readonly PillSelectOption<"2026" | "semua">[] = [
  { value: "2026", label: "TA 2026" },
  { value: "semua", label: "Semua Tahun" },
];

export function HomeClient({ snapshot }: HomeClientProps) {
  const [activeField, setActiveField] = useState<VillageFieldKey | "semua">(
    "semua",
  );
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [yearFilter, setYearFilter] = useState<"2026" | "semua">("2026");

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
      <section
        id="beranda"
        className="relative z-20 bg-white pt-3 pb-10 sm:pt-4 lg:pb-12"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="relative flex min-h-[460px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#0B1F3B] p-6 pb-12 sm:min-h-[520px] sm:p-10 sm:pb-14 lg:min-h-[580px] lg:p-14 lg:pb-16">
            <Image
              data-hero-bg
              src="/images/field-treemap.webp"
              alt="Jalan desa yang sedang dicor di tepi sawah"
              fill
              sizes="100vw"
              priority
              loading="eager"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#0B1F3B]/88 via-[#0B1F3B]/55 to-[#0B1F3B]/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-t from-[#0B1F3B]/65 to-transparent"
            />

            <IllustrationTag src="/images/field-treemap.webp" position="top-right" />

            <div className="relative z-20 my-auto flex flex-col justify-between gap-6 pt-8 pb-4 sm:py-6 md:flex-row md:items-end md:pb-6 lg:pb-8">
              <div className="max-w-[600px]">
                <span
                  data-hero-item
                  className="inline-flex rounded-full px-3.5 py-1 text-xs font-medium text-white/95 jejak-glass-dark"
                >
                  Transparansi APBDes Desa Contoh Makmur 2026
                </span>

                <h1
                  data-hero-item
                  className="mt-4 text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px] xl:text-[62px]"
                >
                  <span className="block">Dari angka di baliho</span>
                  <span className="block">
                    ke bukti{" "}
                    <em className="font-semibold italic text-[#A7E39F]">
                      di lapangan.
                    </em>
                  </span>
                </h1>

                <p
                  data-hero-item
                  className="mt-4 max-w-[460px] text-sm leading-relaxed text-white/85 sm:text-base"
                >
                  Pantau penggunaan APBDes 2026 secara transparan, dari rencana
                  hingga realisasi, lengkap dengan bukti proyek di lapangan.
                </p>

                <div
                  data-hero-item
                  className="mt-7 flex flex-wrap items-center gap-3"
                >
                  <a
                    href="#daftar-proyek"
                    className="inline-flex min-h-12 items-center gap-3 rounded-full bg-white/92 py-1.5 pl-5 pr-2 text-sm font-semibold text-[#0B1F3B] shadow-md ring-1 ring-white/80 backdrop-blur-md transition hover:bg-white"
                  >
                    <span>Lihat proyek desa</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1F3B] text-white">
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                  </a>

                  <a
                    href="#cara-mengecek"
                    className="inline-flex min-h-12 items-center rounded-full px-5 text-sm font-semibold text-white transition jejak-glass-dark hover:bg-[#0B1F3B]/70"
                  >
                    Cara mengecek
                  </a>
                </div>
              </div>

              {spotlightProject ? (
                <div
                  data-hero-card
                  className="relative z-20 mt-4 shrink-0 md:mt-0 md:self-end"
                >
                  <Link
                    href={`/proyek/${heroProjectCode}`}
                    className="group flex w-full max-w-[360px] items-center gap-3.5 rounded-[20px] p-3 text-navy transition jejak-glass-panel hover:bg-white"
                  >
                    <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-[12px] bg-[#EEF2EF]">
                      <Image
                        src={
                          spotlightProject.latestPhoto?.photoUrl ??
                          spotlightProject.heroImage
                        }
                        alt={`Foto lapangan ${heroProjectTitle}`}
                        fill
                        sizes="80px"
                        className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-[#556270] tabular">
                        {heroProjectCode}
                        {heroPhotoDate ? `, ${heroPhotoDate}` : ""}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-navy">
                        {heroProjectTitle}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#256B28] tabular">
                        Cair {heroDisbursedPct ?? 0}% / Fisik{" "}
                        {heroProgressPct ?? 0}%
                      </p>
                    </div>

                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F7F5] text-navy transition-colors group-hover:bg-[#0B1F3B] group-hover:text-white">
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                  </Link>
                </div>
              ) : null}
            </div>
          </div>

          <div
            data-hero-bar
            className="relative z-30 mx-auto -mt-8 max-w-[1080px] px-2 sm:px-6"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                document
                  .getElementById("daftar-proyek")
                  ?.scrollIntoView({ block: "start" });
              }}
              className="rounded-[24px] p-2.5 jejak-glass-dock lg:rounded-full"
            >
              <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_0.85fr_auto]">
                <div className="relative flex items-center sm:col-span-2 lg:col-span-1">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 z-10 text-[#556270]"
                  />
                  <input
                    type="text"
                    role="searchbox"
                    aria-label="Cari kode, nama proyek, atau lokasi"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kode, proyek, atau lokasi..."
                    className="min-h-11 w-full rounded-full bg-white/70 pl-10 pr-4 text-sm font-medium text-navy placeholder:text-[#556270] backdrop-blur-sm focus:bg-white/95"
                  />
                </div>

                <PillSelect
                  ariaLabel="Pilih bidang APBDes"
                  value={activeField}
                  options={HERO_FIELD_OPTIONS}
                  onChange={setActiveField}
                  variant="soft"
                  size="md"
                  className="w-full"
                />

                <PillSelect
                  ariaLabel="Pilih status verifikasi"
                  value={statusFilter}
                  options={HERO_STATUS_OPTIONS}
                  onChange={setStatusFilter}
                  variant="soft"
                  size="md"
                  className="w-full"
                />

                <PillSelect
                  ariaLabel="Pilih tahun anggaran"
                  value={yearFilter}
                  options={HERO_YEAR_OPTIONS}
                  onChange={setYearFilter}
                  variant="soft"
                  size="md"
                  className="w-full"
                />

                <button
                  type="submit"
                  className="min-h-11 w-full rounded-full bg-[#0B1F3B] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#173052] lg:w-auto"
                >
                  Cari Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <section className="relative z-10 bg-white">
        <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-16 xl:px-12">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#556270]">
                APBDes {snapshot.village.fiscalYear}
              </p>
              <p className="mt-1 text-sm font-semibold text-navy">
                {snapshot.village.name}
              </p>
            </div>

            <div className="lg:col-span-9">
              <h2
                data-motion="editorial"
                className="text-2xl font-bold leading-[1.24] tracking-[-0.02em] text-navy sm:text-3xl lg:text-[36px]"
              >
                Catatan anggaran desa yang bisa dibuktikan warga langsung di
                lokasi,{" "}
                <em className="font-semibold italic text-[#256B28]">
                  dari rencana anggaran hingga bukti lapangan yang
                  terverifikasi.
                </em>
              </h2>
            </div>
          </div>

          <div
            data-motion="kpis"
            className="mt-10 grid grid-cols-2 gap-6 border-t border-[#E6ECE8] pt-8 lg:grid-cols-4 lg:gap-8"
          >
            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {formatRupiahMillion(snapshot.village.totalBudgetMillion)}
              </p>
              <p className="mt-1.5 text-sm text-[#556270]">
                Total pagu anggaran desa
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-[#256B28] sm:text-4xl tabular">
                {realizationLabel}
              </p>
              <p className="mt-1.5 text-sm text-[#556270]">
                Dana cair ke {snapshot.summary2026.projectCount} proyek
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {snapshot.summary2026.projectCount} proyek
              </p>
              <p className="mt-1.5 text-sm text-[#556270]">
                Terpetakan pada tahun anggaran 2026
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={handleJumpToFlaggedProjects}
                className="font-kpi inline-flex min-h-11 items-center text-left text-3xl font-bold tracking-tight text-[#B82323] underline decoration-[#B82323]/45 underline-offset-4 transition-colors hover:text-[#8E1919] sm:text-4xl tabular"
              >
                {snapshot.summary2026.badgeCounts.perlu_tindak_lanjut} proyek
              </button>
              <p className="mt-0.5 text-sm text-[#556270]">
                Perlu tindak lanjut, lihat di daftar
              </p>
            </div>
          </div>
        </div>
      </section>

      <VillageTreemap
        fields={snapshot.village.fields}
        totalBudgetMillion={snapshot.village.totalBudgetMillion}
        activeField={activeField}
        onSelectField={setActiveField}
        spotlightProject={spotlightProject}
      />

      <VillageMap
        projects={snapshot.projects}
        activeField={snapshot.village.fields.find(
          (field) => field.key === activeField,
        )}
        onResetField={() => setActiveField("semua")}
        onJumpToStatus={setStatusFilter}
      />

      <ProjectListSection
        projects={snapshot.projects}
        activeField={activeField}
        onChangeField={setActiveField}
        selectedStatus={statusFilter}
        onStatusChange={setStatusFilter}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        yearFilter={yearFilter}
        onYearChange={setYearFilter}
      />

      <section id="cara-mengecek" className="bg-white jejak-ambient-surface py-14 lg:py-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold leading-[1.12] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Kalau tidak sesuai, warga bisa menunjukkan buktinya.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#556270]">
              Empat langkah dari pinggir jalan proyek. Nama samaran, tanpa KTP.
            </p>
          </div>

          <ol
            data-motion="steps"
            className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-stretch"
          >
            {VERIFICATION_STEPS.map((step, index) => {
              const isHighlighted = index === 2;
              return (
                <li
                  key={step}
                  className={
                    isHighlighted
                      ? "flex flex-col justify-between rounded-[24px] border border-white/15 bg-[#0B1F3B] p-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_22px_48px_rgba(11,31,59,0.20)] transition-all duration-300 hover:-translate-y-1 lg:-mt-2 lg:mb-2"
                      : "flex flex-col justify-between rounded-[24px] p-6 text-navy transition-all duration-300 hover:-translate-y-1 jejak-glass-card"
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`font-kpi text-3xl font-bold tabular ${
                        isHighlighted ? "text-[#A7E39F]" : "text-[#256B28]"
                      }`}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isHighlighted
                          ? "bg-white/15 text-white"
                          : "bg-white text-[#556270]"
                      }`}
                    >
                      Langkah {index + 1}
                    </span>
                  </div>

                  <p
                    className={`mt-6 text-[15px] leading-relaxed ${
                      isHighlighted ? "text-[#DCE5F0]" : "text-[#3D4A58]"
                    }`}
                  >
                    {step}
                  </p>
                </li>
              );
            })}
          </ol>

          <div
            data-motion="banner"
            className="mt-12 rounded-[28px] border border-white/15 bg-[#0B1F3B] p-7 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_22px_48px_rgba(11,31,59,0.20)] sm:p-10 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-12"
          >
            <div className="max-w-[620px]">
              <h3 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Siap memeriksa kondisi proyek di lapangan?
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#BFD0E4]">
                Batas yang kami akui: GPS bisa dipalsukan dan warga bisa
                dibayar. JejakDana mempersulit kecurangan, tetapi tidak
                menetapkan vonis. Pemeriksaan resmi tetap di Inspektorat,
                Ombudsman, atau aparat berwenang.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-0 lg:shrink-0">
              <Link
                href={`/proyek/${heroProjectCode}/cek`}
                className="inline-flex min-h-12 items-center gap-3 rounded-full bg-white py-1.5 pl-5 pr-2 text-sm font-semibold text-[#0B1F3B] shadow-md transition hover:bg-[#EBF3EA]"
              >
                <span>Cek {heroProjectCode} sekarang</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1F3B] text-white">
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
              </Link>

              <a
                href="#daftar-proyek"
                className="inline-flex min-h-12 items-center rounded-full px-5 text-sm font-semibold text-white transition jejak-glass-dark hover:bg-[#0B1F3B]/70"
              >
                Pilih proyek lain
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
