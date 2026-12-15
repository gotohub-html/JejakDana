"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { IllustrationTag } from "@/components/IllustrationTag";
import { isIllustrationPhoto } from "@/lib/illustration";
import type { VillageSnapshot } from "@/lib/store";
import type { Filters, ProjectSummary } from "@/lib/project-index";
import {
  formatRupiahMillion,
  formatCompactMillion,
  type BadgeKind,
  type VillageFieldKey,
} from "@/lib/types";
import { ProjectListSection } from "./ProjectListSection";
import { useHomeMotion } from "./useHomeMotion";
import { VillageMap } from "./VillageMap";
import { VillageTreemap } from "./VillageTreemap";

interface HomeClientProps {
  readonly snapshot: Omit<VillageSnapshot, "projects"> & { projects: readonly ProjectSummary[] };
}

const VERIFICATION_STEPS: readonly string[] = [
  "Masuk sebagai warga dengan nama samaran, tanpa KTP.",
  "Berdiri dekat lokasi proyek. HP mengecek jarak Anda, maksimal 50 m.",
  "Potret lokasi secara luas, lalu ambil satu foto detail pekerjaan. Tutupi wajah dan informasi pribadi.",
  "Bandingkan dengan laporan desa. Catat yang Anda lihat, periksa jawaban, lalu kirim.",
];

export function HomeClient({ snapshot }: HomeClientProps) {
  const [activeField, setActiveField] = useState<VillageFieldKey | "semua">(
    "semua",
  );
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const { fiscalYear } = snapshot.village;
  const [yearFilter, setYearFilter] = useState<Filters["year"]>(fiscalYear);
  const current = snapshot.projects.filter(p => p.fiscalYear === fiscalYear);

  useHomeMotion();

  function handleJumpToFlaggedProjects() {
    setSearchQuery("");
    setActiveField("semua");
    setYearFilter(fiscalYear);
    setStatusFilter("perlu_tindak_lanjut");
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    }
  }

  const spotlightProject =
    current.find((p) => p.badge === "perlu_tindak_lanjut") ??
    current[0] ??
    null;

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
        className="relative z-20 bg-canvas pt-3 pb-10 sm:pt-4 lg:pb-12"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-navy px-5 py-6 sm:min-h-[420px] sm:p-10 lg:min-h-[480px] lg:p-14">
            <Image
              src="/images/field-treemap.webp"
              alt={
                isIllustrationPhoto("/images/field-treemap.webp")
                  ? "Foto ilustrasi, bukan foto proyek ini"
                  : "Jalan desa yang sedang dicor"
              }
              fill
              sizes="100vw"
              priority
              loading="eager"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-navy/70 md:bg-gradient-to-r md:from-navy/95 md:to-navy/20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-56 bg-gradient-to-t from-navy/90 to-transparent"
            />

            <IllustrationTag src="/images/field-treemap.webp" position="top-right" />

            <div className="relative z-20 my-auto flex flex-col justify-between gap-6 pt-8 sm:py-6 md:flex-row md:items-end">
              <div className="max-w-[600px]">
                <h1 className="text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px] xl:text-[62px]">
                  Dari angka di baliho ke bukti di lapangan.
                </h1>

                <p className="mt-4 max-w-[500px] text-base leading-relaxed text-white">
                  {snapshot.village.name} · APBDes {fiscalYear}. Bandingkan dana yang
                  sudah cair dengan foto pekerjaan dan catatan warga.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#daftar-proyek"
                    className="inline-flex min-h-12 items-center rounded-xl bg-canvas px-5 text-sm font-semibold text-navy transition hover:bg-sage"
                  >
                    Lihat proyek desa
                  </a>

                  <a
                    href="#cara-mengecek"
                    className="inline-flex min-h-12 items-center px-1 text-sm font-semibold text-white underline underline-offset-4"
                  >
                    Cara mengecek
                  </a>
                </div>
              </div>

              {spotlightProject ? (
                <div className="relative z-20 border-t border-white/40 pt-4 md:w-72 md:shrink-0 md:self-end">
                  <Link
                    href={`/proyek/${spotlightProject.code}`}
                    className="group block text-white"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm tabular">
                        {spotlightProject.code}
                        {heroPhotoDate ? `, ${heroPhotoDate}` : ""}
                      </p>
                      <p className="mt-1 text-base font-semibold underline underline-offset-4">
                        {spotlightProject.title}
                      </p>
                      <p className="mt-1 text-sm tabular">
                        Cair {spotlightProject.disbursedPct}% · Fisik{" "}
                        {spotlightProject.latestProgressPct === null ? "belum dilaporkan" : spotlightProject.latestProgressPct + "%"}
                      </p>
                    </div>
                  </Link>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mx-auto mt-5 max-w-[760px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setActiveField("semua");
                setStatusFilter("semua");
                setYearFilter("semua");
                const list = document.getElementById("daftar-proyek");
                list?.focus({ preventScroll: true });
                list?.scrollIntoView({ block: "start" });
              }}
              className="bg-canvas"
            >
              <label
                htmlFor="hero-quick-search"
                className="mb-2 block text-sm font-semibold text-navy"
              >
                Cari proyek desa
              </label>
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted"
                  />
                  <input
                    id="hero-quick-search"
                    type="search"
                    role="searchbox"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Kode atau nama"
                    className="jd-input pl-10"
                  />
                </div>

                <button
                  type="submit"
                  className="jd-primary shrink-0"
                >
                  Cari
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <section className="relative z-10 bg-canvas">
        <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-16 xl:px-12">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <p className="text-xs font-semibold text-muted">
                APBDes {snapshot.village.fiscalYear}
              </p>
              <p className="mt-1 text-sm font-semibold text-navy">
                {snapshot.village.name}
              </p>
            </div>

            <div className="lg:col-span-9">
              <h2 className="text-2xl font-bold leading-[1.24] tracking-[-0.02em] text-navy sm:text-3xl lg:text-[36px]">
                Berapa dana yang sudah sampai ke proyek?
              </h2>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-line pt-8 lg:grid-cols-4 lg:gap-8">
            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {formatRupiahMillion(snapshot.village.totalBudgetMillion)}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Total pagu anggaran desa
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-field-green-dark sm:text-4xl tabular">
                {realizationLabel}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Cair {formatCompactMillion(snapshot.summary2026.totalDisbursedMillion)} dari pagu proyek {formatCompactMillion(snapshot.summary2026.totalBudgetMillion)}
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {snapshot.summary2026.projectCount} proyek
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Terpetakan pada tahun anggaran {fiscalYear}
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={handleJumpToFlaggedProjects}
                className="font-kpi inline-flex min-h-11 items-center text-left text-3xl font-bold tracking-tight text-status-red underline decoration-status-red/45 underline-offset-4 transition-colors hover:text-status-red-hover sm:text-4xl tabular"
              >
                {snapshot.summary2026.badgeCounts.perlu_tindak_lanjut} proyek
              </button>
              <p className="mt-0.5 text-sm text-muted">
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
        onSelectField={field => {
          setActiveField(field);
          setSearchQuery("");
          setYearFilter(fiscalYear);
          setStatusFilter("semua");
        }}
      />

      <VillageMap
        key={activeField}
        fiscalYear={fiscalYear}
        projects={snapshot.projects}
        activeField={snapshot.village.fields.find(
          (field) => field.key === activeField,
        )}
        onResetField={() => setActiveField("semua")}
        onJumpToStatus={status => {
          setStatusFilter(status);
          setYearFilter(fiscalYear);
          setSearchQuery("");
        }}
      />

      <ProjectListSection
        village={snapshot.village}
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

      <section id="cara-mengecek" className="border-t border-line bg-canvas py-10 lg:py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 md:grid-cols-[2fr_3fr] md:gap-12">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-navy sm:text-3xl">Cara mengecek proyek di lapangan</h2>
            <a href="#daftar-proyek" className="jd-link mt-3" onClick={() => {
              setSearchQuery("");
              setActiveField("semua");
              setYearFilter(fiscalYear);
              setStatusFilter("semua");
            }}>Pilih proyek untuk dicek</a>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {VERIFICATION_STEPS.map((step, index) => (
              <li key={step} className="grid grid-cols-[2rem_1fr] py-3 leading-relaxed">
                <span aria-hidden="true" className="font-kpi font-bold text-field-green-dark">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
