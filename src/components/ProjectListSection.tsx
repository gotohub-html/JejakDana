"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { filterProjects, type Filters, type ProjectSummary } from "@/lib/project-index";
import { formatCompactMillion, formatBadgeLabel, type BadgeKind, type VillageInfo } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";
import { Meteran } from "./Meteran";

interface Props {
  projects: readonly ProjectSummary[];
  village: VillageInfo;
  activeField: Filters["field"];
  selectedStatus: Filters["status"];
  searchQuery: string;
  yearFilter: Filters["year"];
  onChangeField: (field: Filters["field"]) => void;
  onStatusChange: (status: Filters["status"]) => void;
  onSearchChange: (query: string) => void;
  onYearChange: (year: Filters["year"]) => void;
}

const statuses: BadgeKind[] = ["perlu_tindak_lanjut", "perlu_dicek", "terverifikasi_lokasi", "belum_ada_bukti"];

export function ProjectListSection({
  projects, village, activeField, selectedStatus, searchQuery, yearFilter,
  onChangeField, onStatusChange, onSearchChange, onYearChange,
}: Props) {
  const [sort, setSort] = useState("selisih");
  const [expanded, setExpanded] = useState(false);
  const years = [...new Set([village.fiscalYear, ...projects.map(p => p.fiscalYear)])].sort((a,b) => b-a);
  const field = village.fields.find(f => f.key === activeField);
  const matches = filterProjects(projects, { year: yearFilter, status: selectedStatus, field: activeField, query: searchQuery });
  const other = !matches.length && yearFilter !== "semua"
    ? projects.find(p => p.fiscalYear !== yearFilter && p.code.toLowerCase() === searchQuery.trim().toLowerCase()) : null;
  const applied = [field?.label, selectedStatus !== "semua" && formatBadgeLabel(selectedStatus),
    yearFilter === "semua" ? "Semua tahun" : "TA " + yearFilter,
    sort === "kode" ? "Kode proyek" : sort === "pagu" ? "Pagu terbesar" : "Selisih terbesar"].filter(Boolean);
  matches.sort((a,b) => {
    if (sort === "kode") return a.code.localeCompare(b.code);
    if (sort === "selisih") {
      const gap = (b.gapPoints ?? -Infinity) - (a.gapPoints ?? -Infinity);
      if (gap) return gap;
    }
    return b.budgetMillion - a.budgetMillion;
  });
  function reset() {
    onChangeField("semua");
    onStatusChange("semua");
    onYearChange(village.fiscalYear);
    onSearchChange("");
    setSort("selisih");
  }
  const filtered = activeField !== "semua" || selectedStatus !== "semua" || yearFilter !== village.fiscalYear || searchQuery || sort !== "selisih";
  return (
    <section id="daftar-proyek" tabIndex={-1} className="mx-auto max-w-[1440px] px-4 py-9 sm:px-6 lg:px-10 lg:py-16 xl:px-12">
      <div className="grid items-center gap-4 lg:grid-cols-[1fr_minmax(24rem,44%)]">
        <h2 className="text-2xl font-bold tracking-tight sm:text-4xl">Daftar proyek desa</h2>
        <div className="flex min-w-0 items-end gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="mb-2 block text-sm font-semibold">Cari proyek</span>
            <Search aria-hidden size={17} className="absolute bottom-3.5 left-3 text-muted"/>
            <input type="search" id="daftar-cari-proyek" className="jd-input" placeholder="Nama atau kode" value={searchQuery} onChange={e => onSearchChange(e.target.value)} />
          </label>
          <button type="button" className="jd-secondary h-[46px]" aria-expanded={expanded} aria-controls="filter-proyek" onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={16} aria-hidden />Filter
          </button>
        </div>
      </div>
      <div hidden={!expanded} id="filter-proyek">
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="jd-label">Bidang
            <select className="jd-input" value={activeField} onChange={e => onChangeField(e.target.value as Filters["field"])}>
              <option value="semua">Semua bidang</option>
              {village.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          </label>
          <label className="jd-label">Status
            <select className="jd-input" value={selectedStatus} onChange={e => onStatusChange(e.target.value as Filters["status"])}>
              <option value="semua">Semua status</option>
              {statuses.map(s => <option key={s} value={s}>{formatBadgeLabel(s)}</option>)}
            </select>
          </label>
          <label className="jd-label">Tahun anggaran
            <select className="jd-input" value={yearFilter} onChange={e => onYearChange(e.target.value === "semua" ? "semua" : Number(e.target.value))}>
              {years.map(y => <option key={y} value={y}>TA {y}</option>)}<option value="semua">Semua tahun</option>
            </select>
          </label>
          <label className="jd-label">Urutkan
            <select className="jd-input" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="selisih">Selisih terbesar</option><option value="pagu">Pagu terbesar</option><option value="kode">Kode proyek</option>
            </select>
          </label>
        </div>
      </div>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-2 text-sm text-muted">
        <p role="status">{matches.length} proyek · {applied.join(" · ")}</p>
        {filtered && <button type="button" className="jd-link" onClick={reset}>Atur ulang</button>}
      </div>
      {!matches.length && (
        <div className="border-t border-line py-8">
          {other ? <Link className="jd-link" href={"/proyek/" + other.code}>Buka {other.code} · {other.title}{!other.title.includes(`(TA ${other.fiscalYear})`) && ` (TA ${other.fiscalYear})`}</Link>
            : field?.key === "pemerintahan" && field.projectCount === 0
              ? <p>{formatCompactMillion(field.budgetMillion)} untuk operasional desa. Tidak ada lokasi proyek di bidang ini.</p>
              : <p>Proyek belum ditemukan. Coba nama dusun atau ubah tahun anggaran.</p>}
          <button className="jd-secondary mt-3 block" type="button" onClick={reset}>Kembali ke daftar TA {village.fiscalYear}</button>
        </div>
      )}
      <div className="divide-y divide-line border-y border-line">
        {matches.map(p => (
          <article key={p.code} className="grid min-w-0 items-center gap-2 py-4 md:grid-cols-[1fr_minmax(16rem,35%)_auto] md:gap-6 md:py-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                <span>{p.code} · {p.fiscalYear}</span><StatusBadge badge={p.badge} compact />
              </div>
              <h3 className="text-lg font-bold leading-snug tracking-tight">
                <Link href={"/proyek/" + p.code} className="inline-flex min-h-11 items-center hover:text-field-green-dark hover:underline">{p.title}</Link>
              </h3>
              <p className="text-sm text-muted">{p.locationLabel} · Pagu {formatCompactMillion(p.budgetMillion)}</p>
              {p.signals.length > 0 && <p className="mt-1 text-xs font-medium text-status-amber">{p.signals.map(s => s.label).join(" · ")}</p>}
            </div>
            <Meteran disbursedPct={p.disbursedPct} progressPct={p.latestProgressPct}/>
            <div className="flex flex-wrap items-center justify-between gap-x-4 md:flex-col md:items-end">
              <Link href={"/proyek/" + p.code + (p.openFindingCount ? "#tindak-lanjut" : "")} className="jd-link">
                {p.openFindingCount ? p.openFindingCount + " temuan terbuka" : "Lihat detail"}
              </Link>
              <Link href={"/proyek/" + p.code + "/cek"} className="jd-secondary" aria-label={"Cek lapangan " + p.code}>Cek lapangan</Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
