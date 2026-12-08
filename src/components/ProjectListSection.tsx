"use client";

import { ArrowUpRight, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  formatCompactMillion,
  type BadgeKind,
  type ComputedProject,
  type VillageFieldKey,
} from "@/lib/types";
import { Meteran } from "./Meteran";
import { PillSelect, type PillSelectOption } from "./PillSelect";
import { SignalChip, StatusBadge } from "./StatusBadge";

interface ProjectListSectionProps {
  readonly projects: readonly ComputedProject[];
  readonly activeField: VillageFieldKey | "semua";
  readonly onChangeField: (field: VillageFieldKey | "semua") => void;
  readonly selectedStatus?: BadgeKind | "semua";
  readonly onStatusChange?: (status: BadgeKind | "semua") => void;
  readonly searchQuery?: string;
  readonly onSearchChange?: (q: string) => void;
  readonly yearFilter?: "2026" | "semua";
  readonly onYearChange?: (y: "2026" | "semua") => void;
}

type SortKey = "selisih" | "pagu" | "kode";

const BADGE_FILTERS: readonly PillSelectOption<BadgeKind | "semua">[] = [
  { value: "semua", label: "Semua Status" },
  { value: "perlu_tindak_lanjut", label: "Perlu tindak lanjut" },
  { value: "perlu_dicek", label: "Perlu dicek" },
  { value: "terverifikasi_lokasi", label: "Terverifikasi lokasi" },
  { value: "belum_ada_bukti", label: "Belum ada bukti" },
];

const FIELD_FILTERS: readonly PillSelectOption<VillageFieldKey | "semua">[] = [
  { value: "semua", label: "Semua Bidang" },
  { value: "pembangunan", label: "Pembangunan" },
  { value: "pemberdayaan", label: "Pemberdayaan" },
  { value: "bencana", label: "Bencana" },
  { value: "pembinaan", label: "Pembinaan" },
];

const YEAR_FILTERS: readonly PillSelectOption<"2026" | "semua">[] = [
  { value: "2026", label: "TA 2026" },
  { value: "semua", label: "Semua Tahun" },
];

const SORT_OPTIONS: readonly PillSelectOption<SortKey>[] = [
  { value: "selisih", label: "Urutkan: Selisih Terbesar" },
  { value: "pagu", label: "Urutkan: Pagu Terbesar" },
  { value: "kode", label: "Urutkan: Kode Proyek" },
];

export function ProjectListSection({
  projects,
  activeField,
  onChangeField,
  selectedStatus,
  onStatusChange,
  searchQuery: controlledSearch,
  onSearchChange,
  yearFilter: controlledYear,
  onYearChange,
}: ProjectListSectionProps) {
  const [internalStatus, setInternalStatus] = useState<BadgeKind | "semua">(
    selectedStatus ?? "semua",
  );
  const [internalYear, setInternalYear] = useState<"2026" | "semua">("2026");
  const [sortBy, setSortBy] = useState<SortKey>("selisih");
  const [internalSearch, setInternalSearch] = useState<string>("");

  useEffect(() => {
    if (selectedStatus !== undefined) {
      setInternalStatus(selectedStatus);
    }
  }, [selectedStatus]);

  const badgeFilter = selectedStatus ?? internalStatus;
  const searchQuery = controlledSearch ?? internalSearch;
  const yearFilter = controlledYear ?? internalYear;

  function setBadgeFilter(next: BadgeKind | "semua") {
    setInternalStatus(next);
    onStatusChange?.(next);
  }

  function setSearchQuery(next: string) {
    setInternalSearch(next);
    onSearchChange?.(next);
  }

  function setYearFilter(next: "2026" | "semua") {
    setInternalYear(next);
    onYearChange?.(next);
  }

  const yearScopedTotal = useMemo(
    () =>
      projects.filter((p) =>
        yearFilter === "2026" ? p.fiscalYear === 2026 : true,
      ).length,
    [projects, yearFilter],
  );

  const filtered = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (yearFilter === "2026" && p.fiscalYear !== 2026) {
        return false;
      }
      if (activeField !== "semua" && p.field !== activeField) {
        return false;
      }
      if (badgeFilter !== "semua" && p.badge !== badgeFilter) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack =
          `${p.code} ${p.title} ${p.locationLabel}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "selisih") {
        const gapA = a.gapPoints ?? -1;
        const gapB = b.gapPoints ?? -1;
        if (gapB !== gapA) {
          return gapB - gapA;
        }
        return b.budgetMillion - a.budgetMillion;
      }
      if (sortBy === "pagu") {
        return b.budgetMillion - a.budgetMillion;
      }
      return a.code.localeCompare(b.code);
    });
  }, [projects, yearFilter, activeField, badgeFilter, searchQuery, sortBy]);

  const visibleProjects = filtered;
  const resultSummaryText =
    filtered.length !== yearScopedTotal
      ? `Menampilkan ${filtered.length} dari ${yearScopedTotal} proyek`
      : `Menampilkan ${filtered.length} proyek`;

  const activeFieldLabel =
    FIELD_FILTERS.find((f) => f.value === activeField)?.label ?? activeField;
  const activeBadgeLabel =
    BADGE_FILTERS.find((b) => b.value === badgeFilter)?.label ?? badgeFilter;
  const trimmedSearch = searchQuery.trim();
  const hasActiveFilters =
    activeField !== "semua" ||
    badgeFilter !== "semua" ||
    yearFilter !== "2026" ||
    trimmedSearch.length > 0;

  function resetFilters() {
    onChangeField("semua");
    setBadgeFilter("semua");
    setYearFilter("2026");
    setSearchQuery("");
    setSortBy("selisih");
  }

  return (
    <section id="daftar-proyek" className="bg-white jejak-ambient-surface py-12 lg:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Mana yang perlu dicek?
            </h2>
            <p className="mt-3 max-w-[480px] text-[15px] leading-relaxed text-[#556270]">
              Temukan proyek dengan indikasi ketidaksesuaian antara dana cair
              dan progres di lapangan.
            </p>
          </div>

          <p className="text-sm font-semibold text-navy tabular">
            {resultSummaryText}
          </p>
        </div>

        <div className="mt-8 space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-sm">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-[#556270]"
              />
              <input
                type="text"
                role="searchbox"
                aria-label="Cari proyek berdasarkan kode, nama, atau lokasi"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama proyek, atau RT/Dusun..."
                className="min-h-11 w-full rounded-full border border-[#DCE4DF] bg-white/92 pl-10 pr-12 text-sm font-medium text-navy placeholder:text-[#556270] focus:border-navy focus:bg-white"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-0.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#556270] transition-colors hover:bg-[#EBF3EA] hover:text-navy"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <PillSelect
                ariaLabel="Filter bidang"
                value={activeField}
                options={FIELD_FILTERS}
                onChange={onChangeField}
                variant="outline"
                size="md"
              />

              <PillSelect
                ariaLabel="Filter status"
                value={badgeFilter}
                options={BADGE_FILTERS}
                onChange={setBadgeFilter}
                variant="outline"
                size="md"
              />

              <PillSelect
                ariaLabel="Filter tahun anggaran"
                value={yearFilter}
                options={YEAR_FILTERS}
                onChange={setYearFilter}
                variant="outline"
                size="md"
              />

              <PillSelect
                ariaLabel="Urutkan proyek"
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={setSortBy}
                variant="outline"
                size="md"
                align="right"
              />
            </div>
          </div>

          {hasActiveFilters ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[20px] px-4 py-2.5 text-xs jejak-glass-card">
              {activeField !== "semua" ? (
                <button
                  type="button"
                  onClick={() => onChangeField("semua")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#CEDECA] bg-white px-3.5 text-xs font-semibold text-navy hover:bg-[#FDE8E8]"
                >
                  <span>Bidang: {activeFieldLabel}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}

              {badgeFilter !== "semua" ? (
                <button
                  type="button"
                  onClick={() => setBadgeFilter("semua")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#CEDECA] bg-white px-3.5 text-xs font-semibold text-navy hover:bg-[#FDE8E8]"
                >
                  <span>Status: {activeBadgeLabel}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}

              {yearFilter !== "2026" ? (
                <button
                  type="button"
                  onClick={() => setYearFilter("2026")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#CEDECA] bg-white px-3.5 text-xs font-semibold text-navy hover:bg-[#FDE8E8]"
                >
                  <span>Tahun: Semua Tahun</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}

              {trimmedSearch.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#CEDECA] bg-white px-3.5 text-xs font-semibold text-navy hover:bg-[#FDE8E8]"
                >
                  <span>Pencarian: &ldquo;{trimmedSearch}&rdquo;</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-xs font-semibold text-[#256B28] underline underline-offset-2 hover:text-navy"
              >
                Reset semua filter
              </button>
            </div>
          ) : null}
        </div>

        {visibleProjects.length === 0 ? (
          <div className="mt-8 rounded-[24px] p-10 text-center jejak-glass-card">
            <p className="text-base font-bold text-navy">
              Tidak ada proyek yang cocok dengan saringan ini
            </p>
            <p className="mt-1.5 text-sm text-[#556270]">
              Atur ulang saringan untuk menampilkan seluruh proyek Desa Contoh
              Makmur.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 min-h-11 rounded-full bg-[#0B1F3B] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
            >
              Atur Ulang Saringan
            </button>
          </div>
        ) : (
          <div
            data-motion="cards"
            className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
          >
            {visibleProjects.map((project) => {
              const extraSignals = project.anomalies.filter(
                (a) =>
                  a.kind === "titik_ganda" || a.kind === "harga_satuan_tinggi",
              );

              return (
                <article
                  key={project.code}
                  className="group relative flex flex-col justify-between rounded-[24px] p-3.5 transition-all duration-300 hover:-translate-y-1 hover:border-[#256B28]/45 hover:shadow-[0_18px_40px_rgba(11,31,59,0.08)] jejak-glass-card"
                >
                  <Link
                    href={`/proyek/${project.code}`}
                    aria-label={`Lihat detail ${project.code} ${project.title}`}
                    className="absolute inset-0 z-10 rounded-[24px]"
                  />

                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-[#EEF2EF]">
                      {project.latestPhoto ? (
                        <Image
                          src={project.latestPhoto.photoUrl}
                          alt={project.title}
                          fill
                          sizes="(min-width: 1280px) 30vw, (min-width: 768px) 45vw, 100vw"
                          className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-[#EEF2EF] px-4 pt-8 text-center">
                          <span className="text-xs font-semibold text-[#556270]">
                            Belum ada foto lapangan
                          </span>
                          <span className="mt-0.5 text-[11px] text-[#76808F]">
                            {project.code}
                          </span>
                        </div>
                      )}

                      <div className="pointer-events-none absolute left-3 top-3 z-20">
                        <StatusBadge badge={project.badge} compact />
                      </div>

                      <span className="pointer-events-none absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/90 bg-white/92 text-navy shadow-sm transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </span>
                    </div>

                    <div className="px-1.5 pt-4">
                      <h3 className="break-words text-base font-bold leading-snug text-navy transition-colors group-hover:text-[#256B28]">
                        {project.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#556270] tabular">
                        {project.code}, {project.locationLabel}, Pagu{" "}
                        {formatCompactMillion(project.budgetMillion)}
                      </p>

                      {extraSignals.length > 0 ? (
                        <div className="relative z-20 mt-2.5 flex flex-wrap gap-1.5">
                          {extraSignals.slice(0, 2).map((signal) => (
                            <SignalChip
                              key={`${project.code}-${signal.kind}`}
                              signal={signal}
                            />
                          ))}
                        </div>
                      ) : null}

                      <div className="mt-4">
                        <Meteran
                          disbursedPct={project.disbursedPct}
                          progressPct={project.latestProgressPct}
                        />
                      </div>

                      {project.badge === "perlu_tindak_lanjut" &&
                      project.validMismatchCount > 0 ? (
                        <p className="mt-2.5 text-xs font-medium text-[#B82323] tabular">
                          {project.validMismatchCount} dari{" "}
                          {project.totalPublishedVerifications} warga tidak
                          sesuai
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#ECEFEC] px-1.5 pt-3">
                    <span className="text-xs font-semibold text-navy underline-offset-4 group-hover:underline">
                      Lihat detail
                    </span>
                    <Link
                      href={`/proyek/${project.code}/cek`}
                      className="relative z-20 inline-flex min-h-11 items-center rounded-full bg-[#EBF3EA] px-4 text-xs font-semibold text-[#256B28] transition-colors hover:bg-[#D8E9D6]"
                    >
                      Cek Lapangan
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
