"use client";

import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import {
  formatCompactMillion,
  type VillageField,
  type VillageFieldKey,
} from "@/lib/types";
import {
  TreemapHairlines,
  TreemapPixelBlocks,
  TreemapSectionEdgeBlocks,
} from "./PixelBlocks";

interface VillageTreemapProps {
  readonly fields: readonly VillageField[];
  readonly totalBudgetMillion: number;
  readonly activeField: VillageFieldKey | "semua";
  readonly onSelectField: (field: VillageFieldKey | "semua") => void;
}

function formatTreemapAmount(million: number): string {
  if (million >= 1000) {
    const roundedMiliar = Math.round(million / 10) / 100;
    return `Rp${roundedMiliar.toFixed(2).replace(".", ",")} miliar`;
  }
  return formatCompactMillion(million);
}

const SMALL_FIELD_BG: readonly string[] = [
  "bg-[#D9EAD7] hover:bg-[#CEE3CC]",
  "bg-[#E7F2E5] hover:bg-[#DCEBD9]",
  "bg-[#F2F7F0] hover:bg-[#E7F1E4]",
];

export function VillageTreemap({
  fields,
  totalBudgetMillion,
  activeField,
  onSelectField,
}: VillageTreemapProps) {
  const pembangunan = fields.find((f) => f.key === "pembangunan");
  const pemerintahan = fields.find((f) => f.key === "pemerintahan");
  const smallFields = fields.filter(
    (f) => f.key !== "pembangunan" && f.key !== "pemerintahan",
  );

  function handleSelect(key: VillageFieldKey) {
    onSelectField(activeField === key ? "semua" : key);
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <section
      id="alokasi-apbdes"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#F1F1EC] py-14 sm:py-16 lg:py-24"
    >
      <TreemapHairlines />

      {/* Grayscale village photo stage extending cleanly to true right viewport edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:absolute lg:inset-y-8 lg:right-0 lg:block lg:w-[52%]"
      >
        <Image
          src="/images/field-treemap.png"
          alt=""
          fill
          className="object-cover opacity-85 grayscale"
        />
        <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-[#F1F1EC] via-[#F1F1EC]/75 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#F1F1EC] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#F1F1EC] to-transparent" />
      </div>

      <TreemapSectionEdgeBlocks />

      <div className="relative z-20 w-full px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
        <div className="grid items-center gap-6 sm:gap-12 lg:grid-cols-12 lg:gap-12">
          {/* Left 4 columns */}
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Ke mana APBDes dialokasikan?
            </h2>

            <p className="mt-5 max-w-[390px] text-[15px] leading-relaxed text-[#4F5A69]">
              Lihat pembagian anggaran Desa Contoh Makmur tahun 2026 berdasarkan
              bidang, dan klik bidang proyek untuk menyaring daftar di bawah.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="h-11 w-px shrink-0 bg-[#0B1F3B]/35"
                />
                <div>
                  <p className="text-xs font-medium text-[#576271]">
                    Total APBDes 2026
                  </p>
                  <p className="font-kpi mt-0.5 text-[24px] font-bold leading-tight tracking-tight text-navy tabular">
                    {formatTreemapAmount(totalBudgetMillion)}
                  </p>
                </div>
              </div>

              <a
                href="#daftar-proyek"
                className="inline-flex items-center gap-2.5 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                <span>Lihat Detail APBDes</span>
                <ArrowRight size={14} aria-hidden="true" />
              </a>
            </div>

            {activeField !== "semua" ? (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => onSelectField("semua")}
                  className="rounded-full border border-[#D5D5CD] bg-white px-3.5 py-1.5 text-xs font-semibold text-navy transition-colors hover:bg-sage"
                >
                  Tampilkan semua bidang
                </button>
              </div>
            ) : null}
          </div>

          {/* Right 8 columns: pixel blocks + rounded treemap card */}
          <div className="relative lg:col-span-8">
            <TreemapPixelBlocks />

            {/* Mobile (< md): clean stacked proportional sector list */}
            <div className="relative z-10 overflow-hidden rounded-xl border border-[#D5D5CD] bg-white shadow-[0_20px_50px_rgba(11,31,59,0.12)] md:hidden">
              {pembangunan ? (
                <button
                  type="button"
                  onClick={() => handleSelect(pembangunan.key)}
                  className={`flex w-full items-center justify-between gap-4 bg-[#0B1F3B] p-4 text-left text-white transition-colors hover:bg-[#173052] ${
                    activeField === pembangunan.key
                      ? "ring-2 ring-inset ring-[#53A647]"
                      : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">
                      {pembangunan.label}{" "}
                      {activeField === pembangunan.key ? "(dipilih)" : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#CBD6E4] tabular">
                      {formatTreemapAmount(pembangunan.budgetMillion)} (
                      {pembangunan.projectCount} proyek)
                    </p>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full rounded-full bg-[#4E9A47]"
                        style={{
                          width: `${Math.min(100, pembangunan.sharePct)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-kpi text-2xl font-bold leading-none tabular">
                      {pembangunan.sharePct.toFixed(1).replace(".", ",")}%
                    </span>
                    <ArrowUpRight
                      size={16}
                      aria-hidden="true"
                      className="text-white/80"
                    />
                  </div>
                </button>
              ) : null}

              {pemerintahan ? (
                <div className="border-t border-white/25 bg-[#256B28] p-4 text-white">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white">
                        {pemerintahan.label}
                      </p>
                      <p className="mt-1 text-xs font-medium text-white/90 tabular">
                        {formatCompactMillion(pemerintahan.budgetMillion)}
                      </p>
                    </div>
                    <span className="font-kpi shrink-0 text-2xl font-bold leading-none text-white tabular">
                      {pemerintahan.sharePct.toFixed(1).replace(".", ",")}%
                    </span>
                  </div>
                  <p className="mt-2 rounded-md border border-white/25 bg-[#1B511E]/70 px-2.5 py-1.5 text-[11px] leading-snug text-white/90">
                    Operasional rutin pemerintahan desa, bukan proyek fisik
                    lapangan
                  </p>
                </div>
              ) : null}

              <div className="divide-y divide-[#DCE7D9]">
                {smallFields.map((field, idx) => {
                  const selected = activeField === field.key;
                  const bgClass = SMALL_FIELD_BG[idx] ?? "bg-[#F2F7F0]";
                  const countText =
                    field.projectCount > 0
                      ? `${field.projectCount} proyek`
                      : field.note;
                  return (
                    <button
                      key={field.key}
                      type="button"
                      onClick={() => handleSelect(field.key)}
                      className={`flex w-full items-center justify-between gap-4 p-4 text-left transition-colors ${bgClass} ${
                        selected ? "ring-2 ring-inset ring-[#256B28]" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-navy">
                          {field.label}
                        </p>
                        <p className="mt-1 text-xs text-[#576271] tabular">
                          {formatCompactMillion(field.budgetMillion)} (
                          {countText})
                        </p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D8E1D5]">
                          <div
                            className="h-full rounded-full bg-[#2F6E38]"
                            style={{
                              width: `${Math.max(8, Math.min(100, field.sharePct * 3))}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="font-kpi text-xl font-bold leading-none text-navy tabular">
                          {field.sharePct.toFixed(1).replace(".", ",")}%
                        </span>
                        <ArrowUpRight
                          size={16}
                          aria-hidden="true"
                          className="text-navy/65"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop & Tablet (md+): Mosaic Treemap layout */}
            <div className="relative z-10 hidden overflow-hidden rounded-xl border border-[#D5D5CD] shadow-[0_20px_50px_rgba(11,31,59,0.14)] md:block">
              {/* Top row: Pembangunan (8 cols) + Pemerintahan (4 cols) */}
              <div className="relative z-10 grid grid-cols-12">
                {pembangunan ? (
                  <button
                    type="button"
                    onClick={() => handleSelect(pembangunan.key)}
                    className={`group relative col-span-8 flex min-h-[190px] flex-col justify-between bg-[#0B1F3B] p-6 text-left text-white transition-colors hover:bg-[#173052] lg:p-7 ${
                      activeField === pembangunan.key
                        ? "ring-2 ring-inset ring-[#53A647]"
                        : ""
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-white/95">
                        Pembangunan{" "}
                        {activeField === pembangunan.key ? "(dipilih)" : ""}
                      </p>
                      <p className="font-kpi mt-2 text-3xl font-bold leading-none tracking-tight text-white tabular lg:text-[40px]">
                        {pembangunan.sharePct.toFixed(1).replace(".", ",")}%
                      </p>
                      <p className="mt-2.5 text-xs font-medium text-[#CBD6E4] tabular">
                        {formatTreemapAmount(pembangunan.budgetMillion)} (
                        {pembangunan.projectCount} proyek)
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#CBD6E4]">
                        Klik untuk saring daftar proyek
                      </span>
                      <ArrowUpRight
                        size={16}
                        aria-hidden="true"
                        className="text-white/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      />
                    </div>
                  </button>
                ) : null}

                {pemerintahan ? (
                  <div className="relative col-span-4 flex min-h-[190px] flex-col justify-between border border-white/25 bg-[#256B28] p-6 text-white lg:p-7">
                    <div>
                      <p className="text-sm font-medium text-white">
                        Pemerintahan
                      </p>
                      <p className="font-kpi mt-2 text-3xl font-bold leading-none tracking-tight text-white tabular lg:text-[40px]">
                        {pemerintahan.sharePct.toFixed(1).replace(".", ",")}%
                      </p>
                      <p className="mt-2.5 text-xs font-medium text-white/90 tabular">
                        {formatCompactMillion(pemerintahan.budgetMillion)}
                      </p>
                    </div>
                    <p className="mt-3 rounded-md border border-white/25 bg-[#1B511E]/70 px-2.5 py-1.5 text-[11px] leading-snug text-white/90">
                      Operasional rutin pemerintahan desa, bukan proyek fisik
                      lapangan
                    </p>
                  </div>
                ) : null}
              </div>

              {/* Bottom row: 3 smaller sage-stepped fields */}
              <div className="relative grid grid-cols-3">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-white/60"
                />
                {smallFields.map((field, idx) => {
                  const selected = activeField === field.key;
                  const bgClass = SMALL_FIELD_BG[idx] ?? "bg-[#F2F7F0]";
                  const countText =
                    field.projectCount > 0
                      ? `(${field.projectCount} proyek)`
                      : `(${field.note})`;
                  return (
                    <button
                      key={field.key}
                      type="button"
                      onClick={() => handleSelect(field.key)}
                      className={`group relative flex min-h-[132px] flex-col justify-between p-5 text-left transition-colors ${bgClass} ${
                        selected ? "ring-2 ring-inset ring-[#256B28]" : ""
                      }`}
                    >
                      <div>
                        <p className="text-[13px] font-medium leading-snug text-navy">
                          {field.label}
                        </p>
                        <p className="font-kpi mt-2 text-2xl font-bold leading-none tracking-tight text-navy tabular">
                          {field.sharePct.toFixed(1).replace(".", ",")}%
                        </p>
                        <p className="mt-2 text-xs font-medium text-[#576271] tabular">
                          {formatCompactMillion(field.budgetMillion)}{" "}
                          {countText}
                        </p>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <ArrowUpRight
                          size={16}
                          aria-hidden="true"
                          className="text-navy/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
