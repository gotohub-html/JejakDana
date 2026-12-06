"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  formatCompactMillion,
  type BadgeKind,
  type ComputedProject,
  type VillageFieldKey,
} from "@/lib/types";
import { ListPixelBlocks } from "./PixelBlocks";
import { SignalChip, StatusBadge } from "./StatusBadge";

interface ProjectListSectionProps {
  readonly projects: readonly ComputedProject[];
  readonly activeField: VillageFieldKey | "semua";
  readonly onChangeField: (field: VillageFieldKey | "semua") => void;
  readonly selectedStatus?: BadgeKind | "semua";
  readonly onStatusChange?: (status: BadgeKind | "semua") => void;
}

type SortKey = "selisih" | "pagu" | "kode";

const PAGE_SIZE = 4;

const BADGE_FILTERS: readonly {
  readonly value: BadgeKind | "semua";
  readonly label: string;
}[] = [
  { value: "semua", label: "Semua Status" },
  { value: "perlu_tindak_lanjut", label: "Perlu tindak lanjut" },
  { value: "perlu_dicek", label: "Perlu dicek" },
  { value: "terverifikasi_lokasi", label: "Terverifikasi lokasi" },
  { value: "belum_ada_bukti", label: "Belum ada bukti" },
];

const FIELD_FILTERS: readonly {
  readonly value: VillageFieldKey | "semua";
  readonly label: string;
}[] = [
  { value: "semua", label: "Semua Bidang" },
  { value: "pembangunan", label: "Pembangunan" },
  { value: "pemberdayaan", label: "Pemberdayaan" },
  { value: "bencana", label: "Bencana" },
  { value: "pembinaan", label: "Pembinaan" },
];

export function ProjectListSection({
  projects,
  activeField,
  onChangeField,
  selectedStatus,
  onStatusChange,
}: ProjectListSectionProps) {
  const [internalStatus, setInternalStatus] = useState<BadgeKind | "semua">(
    selectedStatus ?? "semua",
  );
  const [yearFilter, setYearFilter] = useState<"2026" | "semua">("2026");
  const [sortBy, setSortBy] = useState<SortKey>("selisih");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showAll, setShowAll] = useState<boolean>(false);

  useEffect(() => {
    if (selectedStatus !== undefined) {
      setInternalStatus(selectedStatus);
    }
  }, [selectedStatus]);

  const badgeFilter = selectedStatus ?? internalStatus;

  function setBadgeFilter(next: BadgeKind | "semua") {
    setInternalStatus(next);
    onStatusChange?.(next);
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
        const haystack = `${p.code} ${p.title} ${p.locationLabel}`.toLowerCase();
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

  useEffect(() => {
    setCurrentPage(1);
  }, [activeField, badgeFilter, yearFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const visibleProjects = showAll
    ? filtered
    : filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const isPaginated = !showAll && filtered.length > PAGE_SIZE;
  const rangeStart = (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filtered.length);
  const resultSummaryText = isPaginated
    ? `Menampilkan ${rangeStart}-${rangeEnd} dari ${filtered.length} proyek`
    : filtered.length !== yearScopedTotal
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
    setCurrentPage(1);
  }

  return (
    <section
      id="daftar-proyek"
      className="relative w-full overflow-hidden border-t border-[#E4E4DC] bg-[#F2F2ED] py-14 sm:py-16 lg:py-24"
    >
      <div className="relative z-20 w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left 4 columns */}
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Mana yang perlu dicek?
            </h2>
            <p className="mt-5 max-w-[340px] text-[15px] leading-relaxed text-[#4F5A69]">
              Temukan proyek dengan indikasi ketidaksesuaian antara dana cair
              dan progres di lapangan.
            </p>
            {filtered.length > PAGE_SIZE ? (
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="mt-7 inline-flex items-center gap-2.5 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                <span>
                  {showAll
                    ? "Tampilkan 4 per Halaman"
                    : `Lihat Semua Proyek (${filtered.length})`}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Right 8 columns */}
          <div className="relative z-10 min-w-0 lg:col-span-8">
            {/* Search & Filter Toolbar */}
            <div className="space-y-3">
              <div className="relative">
                <Search
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#576271]"
                />
                <input
                  type="text"
                  role="searchbox"
                  aria-label="Cari proyek berdasarkan kode, nama, atau lokasi"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode, nama proyek, atau RT/Dusun..."
                  className="w-full rounded-full border border-[#D5D5CD] bg-white py-2.5 pl-10 pr-10 text-xs font-medium text-navy shadow-[0_2px_8px_rgba(11,31,59,0.04)] placeholder:text-[#576271] focus:border-[#4E9A47] focus:outline-none"
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#576271] transition-colors hover:bg-[#EEF3EC] hover:text-navy"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <select
                      aria-label="Filter bidang"
                      value={activeField}
                      onChange={(e) =>
                        onChangeField(
                          e.target.value as VillageFieldKey | "semua",
                        )
                      }
                      className="jejak-select appearance-none rounded-full border border-[#D5D5CD] bg-white py-2 pl-4 pr-9 text-xs font-semibold text-navy shadow-[0_2px_8px_rgba(11,31,59,0.04)] hover:border-navy/35"
                    >
                      {FIELD_FILTERS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                    />
                  </div>

                  <div className="relative">
                    <select
                      aria-label="Filter status"
                      value={badgeFilter}
                      onChange={(e) =>
                        setBadgeFilter(e.target.value as BadgeKind | "semua")
                      }
                      className="jejak-select appearance-none rounded-full border border-[#D5D5CD] bg-white py-2 pl-4 pr-9 text-xs font-semibold text-navy shadow-[0_2px_8px_rgba(11,31,59,0.04)] hover:border-navy/35"
                    >
                      {BADGE_FILTERS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                    />
                  </div>

                  <div className="relative">
                    <select
                      aria-label="Filter tahun anggaran"
                      value={yearFilter}
                      onChange={(e) =>
                        setYearFilter(e.target.value as "2026" | "semua")
                      }
                      className="jejak-select appearance-none rounded-full border border-[#D5D5CD] bg-white py-2 pl-4 pr-9 text-xs font-semibold text-navy shadow-[0_2px_8px_rgba(11,31,59,0.04)] hover:border-navy/35"
                    >
                      <option value="2026">TA 2026</option>
                      <option value="semua">Semua Tahun</option>
                    </select>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                    />
                  </div>
                </div>

                <div className="relative">
                  <select
                    aria-label="Urutkan proyek"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="jejak-select appearance-none rounded-full border border-[#D5D5CD] bg-white py-2 pl-4 pr-9 text-xs font-semibold text-navy shadow-[0_2px_8px_rgba(11,31,59,0.04)] hover:border-navy/35"
                  >
                    <option value="selisih">Urutkan: Selisih Terbesar</option>
                    <option value="pagu">Urutkan: Pagu Terbesar</option>
                    <option value="kode">Urutkan: Kode Proyek</option>
                  </select>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                  />
                </div>
              </div>

              {/* Result Summary & Active Filter Chips Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE4D9] bg-[#EEF3EC]/75 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-navy tabular">
                  {resultSummaryText}
                </p>

                {hasActiveFilters ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeField !== "semua" ? (
                      <button
                        type="button"
                        onClick={() => onChangeField("semua")}
                        className="inline-flex items-center gap-1 rounded-full border border-[#CEDECA] bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-[#FDE8E8]"
                      >
                        <span>Bidang: {activeFieldLabel}</span>
                        <X size={11} aria-hidden="true" />
                      </button>
                    ) : null}

                    {badgeFilter !== "semua" ? (
                      <button
                        type="button"
                        onClick={() => setBadgeFilter("semua")}
                        className="inline-flex items-center gap-1 rounded-full border border-[#CEDECA] bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-[#FDE8E8]"
                      >
                        <span>Status: {activeBadgeLabel}</span>
                        <X size={11} aria-hidden="true" />
                      </button>
                    ) : null}

                    {yearFilter !== "2026" ? (
                      <button
                        type="button"
                        onClick={() => setYearFilter("2026")}
                        className="inline-flex items-center gap-1 rounded-full border border-[#CEDECA] bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-[#FDE8E8]"
                      >
                        <span>Tahun: Semua Tahun</span>
                        <X size={11} aria-hidden="true" />
                      </button>
                    ) : null}

                    {trimmedSearch.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="inline-flex items-center gap-1 rounded-full border border-[#CEDECA] bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-[#FDE8E8]"
                      >
                        <span>Pencarian: &ldquo;{trimmedSearch}&rdquo;</span>
                        <X size={11} aria-hidden="true" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-full px-2 py-1 text-[11px] font-semibold text-[#256B28] underline underline-offset-2 hover:text-navy"
                    >
                      Reset semua filter
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {visibleProjects.length === 0 ? (
              <div className="mt-5 rounded-xl border border-[#D5D5CD] bg-white p-10 text-center">
                <p className="text-base font-bold text-navy">
                  Tidak ada proyek yang cocok dengan saringan ini
                </p>
                <p className="mt-1.5 text-sm text-[#576271]">
                  Atur ulang saringan untuk menampilkan seluruh proyek Desa
                  Contoh Makmur.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-[8px] bg-[#0B1F3B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
                >
                  Atur Ulang Saringan
                </button>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-3">
                {visibleProjects.map((project) => {
                  const physicalPct = project.latestProgressPct ?? 0;
                  const highGap = (project.gapPoints ?? 0) > 20;
                  const extraSignals = project.anomalies.filter(
                    (a) =>
                      a.kind === "titik_ganda" ||
                      a.kind === "harga_satuan_tinggi",
                  );

                  return (
                    <article
                      key={project.code}
                      className="group relative flex flex-col justify-between gap-4 rounded-xl border border-[#D5D5CD] bg-white px-4 py-3.5 transition-colors hover:border-[#4E9A47] hover:shadow-[0_8px_24px_rgba(11,31,59,0.06)] xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center"
                    >
                      {/* Stretched card link */}
                      <Link
                        href={`/proyek/${project.code}`}
                        aria-label={`Lihat detail ${project.code} ${project.title}`}
                        className="absolute inset-0 z-10 rounded-xl"
                      />

                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        {project.latestPhoto ? (
                          <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-[#EAEAE3] sm:h-[68px] sm:w-[106px]">
                            <Image
                              src={project.latestPhoto.photoUrl}
                              alt={project.title}
                              fill
                              className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                            />
                          </div>
                        ) : (
                          <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-[#EAEAE3] px-2 text-center text-[11px] font-medium text-[#576271] sm:h-[68px] sm:w-[106px]">
                            Belum ada foto
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-[15px] font-bold text-navy transition-colors group-hover:text-[#256B28]">
                            {project.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#576271] tabular">
                            {project.code}, {project.locationLabel}, Pagu{" "}
                            {formatCompactMillion(project.budgetMillion)}
                          </p>
                          {extraSignals.length > 0 ? (
                            <div className="relative z-20 mt-1.5 flex flex-wrap gap-1.5">
                              {extraSignals.slice(0, 2).map((signal) => (
                                <SignalChip
                                  key={`${project.code}-${signal.kind}`}
                                  signal={signal}
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 border-t border-line/70 pt-3 sm:flex-row sm:items-center sm:justify-between xl:border-0 xl:pt-0">
                        {/* Explicit Dual Progress Bars: Cair + Fisik */}
                        <div className="min-w-[168px] space-y-1.5 tabular">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-navy">
                              Cair {project.disbursedPct}%
                            </span>
                            <span
                              className={
                                highGap
                                  ? "font-bold text-[#B82323]"
                                  : "font-semibold text-[#256B28]"
                              }
                            >
                              Fisik {physicalPct}%
                            </span>
                          </div>
                          <div data-motion="compare" className="space-y-1">
                            <div
                              aria-label={`Dana cair ${project.disbursedPct}%`}
                              className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EBE2]"
                            >
                              <div
                                className="h-full rounded-full bg-[#0B1F3B]"
                                data-fill
                                style={{ width: `${project.disbursedPct}%` }}
                              />
                            </div>
                            <div
                              aria-label={`Progres fisik ${physicalPct}%`}
                              className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EBE2]"
                            >
                              <div
                                className={`h-full rounded-full ${
                                  highGap ? "bg-[#B82323]" : "bg-[#4E9A47]"
                                }`}
                                data-fill
                                style={{ width: `${physicalPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Status + Card Footer Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                          <StatusBadge badge={project.badge} compact />
                          {project.badge === "perlu_tindak_lanjut" &&
                          project.validMismatchCount > 0 ? (
                            <p className="text-[11px] font-medium text-[#B82323] tabular">
                              {project.validMismatchCount} dari{" "}
                              {project.totalPublishedVerifications} warga tidak
                              sesuai
                            </p>
                          ) : null}
                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy group-hover:text-[#256B28]">
                              <span>Lihat Detail</span>
                              <ArrowRight
                                size={14}
                                aria-hidden="true"
                                className="transition-transform group-hover:translate-x-0.5"
                              />
                            </span>
                            <Link
                              href={`/proyek/${project.code}/cek`}
                              className="relative z-20 rounded-[8px] border border-[#CEDECA] bg-[#EEF3EC] px-2.5 py-1 text-[11px] font-semibold text-[#256B28] transition-colors hover:bg-[#DFE9DB]"
                            >
                              Cek
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Bottom circular pagination */}
            {!showAll && totalPages > 1 ? (
              <div className="mt-7 flex items-center justify-end gap-2">
                <button
                  type="button"
                  aria-label="Halaman sebelumnya"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D5D5CD] bg-white text-navy transition-colors hover:bg-[#EAEAE3] disabled:opacity-45"
                >
                  <ChevronLeft size={15} />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (page) => (
                    <button
                      key={page}
                      type="button"
                      aria-label={`Halaman ${page}`}
                      aria-current={page === safePage ? "page" : undefined}
                      onClick={() => setCurrentPage(page)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold tabular transition-colors ${
                        page === safePage
                          ? "bg-[#0B1F3B] text-white"
                          : "border border-[#D5D5CD] bg-white text-navy hover:bg-[#EAEAE3]"
                      }`}
                    >
                      {page}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  aria-label="Halaman berikutnya"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D5D5CD] bg-white text-navy transition-colors hover:bg-[#EAEAE3] disabled:opacity-45"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <ListPixelBlocks />
    </section>
  );
}
