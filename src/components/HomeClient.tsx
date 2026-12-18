"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { IllustrationTag } from "@/components/IllustrationTag";
import { Meteran } from "./Meteran";
import type { VillageSnapshot } from "@/lib/store";
import type { Filters, ProjectSummary } from "@/lib/project-index";
import {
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

  const photo = spotlightProject?.latestPhoto?.photoUrl || spotlightProject?.heroImage;
  const flagged = snapshot.summary2026.badgeCounts.perlu_tindak_lanjut;

  const realizationLabel = `${snapshot.summary2026.realizationPct
    .toFixed(1)
    .replace(".", ",")}%`;

  return (
    <>
      <section
        id="beranda"
        className="mx-auto grid max-w-[1440px] items-center gap-7 px-4 py-6 sm:px-6 sm:py-9 md:grid-cols-2 md:gap-8 lg:gap-16 lg:px-10 lg:py-12 xl:px-12"
      >
        <div className="min-w-0">
          <h1 className="text-balance text-[clamp(2rem,4.2vw,3.75rem)] font-bold leading-[1.1] tracking-[-0.04em]">
            Proyek {snapshot.village.name}
          </h1>
          <p className="mt-3 max-w-lg leading-relaxed text-muted">
            Bandingkan dana yang sudah cair dengan progres yang dilaporkan desa dan foto dari warga.
          </p>
          <div className="mt-5 max-w-lg lg:mt-8">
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
                    placeholder="Kode, nama, lokasi"
                    className="jd-input"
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
            <div className="mt-1 flex flex-wrap gap-x-5">
              <a href="#daftar-proyek" className="jd-link">Lihat proyek desa</a>
              <a href="#cara-mengecek" className="jd-link">Cara mengecek</a>
            </div>
          </div>
        </div>
        {spotlightProject ? (
          <Link href={`/proyek/${spotlightProject.code}`}
            className="group block min-w-0 overflow-hidden rounded-2xl bg-navy text-white">
            {photo && (
              <div className="relative h-32 sm:h-48 xl:h-60">
                <Image src={photo} alt="" fill priority unoptimized={photo.startsWith("/api/")} fetchPriority="high"
                  sizes="(min-width: 768px) 46vw, 100vw" className="object-cover" />
                <IllustrationTag src={photo} position="top-right" />
              </div>
            )}
            <div className="p-4 sm:p-6">
              <p className="text-sm text-on-navy">
                {spotlightProject.code} · {spotlightProject.locationLabel}
              </p>
              <h2 className="mb-4 mt-1 text-xl font-bold underline decoration-white/50 underline-offset-4 group-hover:decoration-white sm:text-2xl">
                {spotlightProject.title}
              </h2>
              <Meteran tone="dark" disbursedPct={spotlightProject.disbursedPct} progressPct={spotlightProject.latestProgressPct} />
            </div>
          </Link>
        ) : <p className="text-muted">Belum ada proyek untuk tahun anggaran {fiscalYear}. Gunakan pencarian untuk melihat tahun lain.</p>}
      </section>

      <section className="mx-auto max-w-[1440px] px-4 pb-7 sm:px-6 lg:px-10 lg:pb-10 xl:px-12">
        <div className="grid items-center gap-2 border-t border-line pt-5 md:grid-cols-[1fr_auto] md:gap-x-8">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Pencairan dana proyek {fiscalYear}</h2>
          <p className="text-sm leading-relaxed text-muted md:col-start-1">
            {snapshot.summary2026.totalBudgetMillion > 0 ? <>
              <strong className="font-kpi text-lg text-field-green-dark">{realizationLabel}</strong> sudah cair
              ({formatCompactMillion(snapshot.summary2026.totalDisbursedMillion)} dari {formatCompactMillion(snapshot.summary2026.totalBudgetMillion)}) untuk {current.length} proyek.
            </> : "Pagu proyek belum tersedia."}
          </p>
          {flagged > 0 && (
            <button type="button" onClick={handleJumpToFlaggedProjects}
              className="min-h-11 justify-self-start text-left font-semibold text-status-red underline underline-offset-4 hover:text-status-red-hover md:col-start-2 md:row-span-2 md:row-start-1">
              {flagged} proyek perlu tindak lanjut
            </button>
          )}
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
