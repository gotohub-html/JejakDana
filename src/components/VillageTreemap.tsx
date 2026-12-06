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

const FIELD_SEGMENT: Record<VillageFieldKey, string> = {
  pembangunan: "bg-navy",
  pemerintahan: "bg-field-green-dark",
  pemberdayaan: "bg-[#609467]",
  bencana: "bg-[#8DB48D]",
  pembinaan: "bg-[#B7D0B5]",
};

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
  }

  return (
    <section
      id="alokasi-apbdes"
      className="relative w-full overflow-hidden bg-[#F1F1EC] py-14 sm:py-16 lg:py-24"
    >
      <TreemapHairlines />

      {/* Grayscale village photo stage extending cleanly to true right viewport edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:absolute lg:inset-y-8 lg:right-0 lg:block lg:w-[52%]"
      >
        <Image
          src="/images/field-treemap.webp"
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
              Pilih bidang APBDes untuk menyaring peta dan daftar proyek Desa
              Contoh Makmur.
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
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <a href="#peta-desa" className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4">
                  Lihat bidang ini di peta
                </a>
                <button
                  type="button"
                  onClick={() => onSelectField("semua")}
                  className="min-h-11 rounded-lg border border-line bg-white px-3.5 text-xs font-semibold text-navy transition-colors hover:bg-sage"
                >
                  Tampilkan semua bidang
                </button>
              </div>
            ) : null}
          </div>

          {/* Right 8 columns: pixel blocks + rounded treemap card */}
          <div className="relative min-w-0 lg:col-span-8">
            <TreemapPixelBlocks />

            <div className="relative z-10 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_14px_32px_rgba(11,31,59,0.1)]">
              <div className="border-b border-line px-4 py-3.5 sm:px-5">
                <p className="mb-2 text-xs font-semibold text-navy">
                  Proporsi anggaran menurut bidang
                </p>
                <div data-motion="photo" aria-hidden="true" className="flex h-2.5 gap-px overflow-hidden rounded-full bg-line">
                  {fields.filter((field) => field.budgetMillion > 0).map((field) => (
                    <span
                      key={field.key}
                      className={FIELD_SEGMENT[field.key]}
                      style={{ flex: field.budgetMillion }}
                    />
                  ))}
                </div>
              </div>

              {/* Mobile (< md): clean stacked proportional sector list */}
              <div className="md:hidden">
                {pembangunan ? (
                  <button
                    type="button"
                    aria-pressed={activeField === pembangunan.key}
                    onClick={() => handleSelect(pembangunan.key)}
                    className={`flex w-full items-center justify-between gap-4 bg-[#0B1F3B] p-4 text-left text-white transition-colors hover:bg-navy-soft focus-visible:-outline-offset-4 ${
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
                  <div className="bg-sage p-4 text-navy">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-navy">
                          <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-[2px] bg-field-green-dark" />
                          {pemerintahan.label}
                        </p>
                        <p className="mt-1 text-xs font-medium text-muted tabular">
                          {formatCompactMillion(pemerintahan.budgetMillion)}
                        </p>
                      </div>
                      <span className="font-kpi shrink-0 text-2xl font-bold leading-none text-navy tabular">
                        {pemerintahan.sharePct.toFixed(1).replace(".", ",")}%
                      </span>
                    </div>
                    <p className="mt-2 border-t border-field-green-dark/25 pt-2 text-xs leading-relaxed text-muted">
                      Operasional rutin pemerintahan desa, bukan proyek fisik
                      lapangan
                    </p>
                  </div>
                ) : null}

                <div className="divide-y divide-line border-t border-line">
                  {smallFields.map((field) => {
                    const selected = activeField === field.key;
                    const countText =
                      field.projectCount > 0
                        ? `${field.projectCount} proyek`
                        : field.note;
                    return (
                      <button
                        key={field.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelect(field.key)}
                        className={`flex w-full items-center justify-between gap-4 p-4 text-left bg-surface transition-colors hover:bg-sage/60 focus-visible:-outline-offset-4 ${
                          selected ? "ring-2 ring-inset ring-[#256B28]" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-navy">
                            <span aria-hidden="true" className={"mr-1.5 inline-block size-2 rounded-[2px] " + FIELD_SEGMENT[field.key]} />
                            {field.label}{selected ? " (dipilih)" : ""}
                          </p>
                          <p className="mt-1 text-xs text-[#576271] tabular">
                            {formatCompactMillion(field.budgetMillion)} (
                            {countText})
                          </p>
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
              <div className="hidden md:block">
                {/* Top row: Pembangunan (8 cols) + Pemerintahan (4 cols) */}
                <div className="relative z-10 grid grid-cols-12">
                  {pembangunan ? (
                    <button
                      type="button"
                      aria-pressed={activeField === pembangunan.key}
                      onClick={() => handleSelect(pembangunan.key)}
                      className={`group relative col-span-8 flex min-h-[190px] flex-col justify-between bg-[#0B1F3B] p-6 text-left text-white transition-colors hover:bg-navy-soft focus-visible:-outline-offset-4 lg:p-7 ${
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

                      <div className="mt-5 flex justify-end">
                        <ArrowUpRight
                          size={16}
                          aria-hidden="true"
                          className="text-white/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </div>
                    </button>
                  ) : null}

                  {pemerintahan ? (
                    <div className="relative col-span-4 flex min-h-[190px] flex-col justify-between bg-sage p-6 text-navy lg:p-7">
                      <div>
                        <p className="text-sm font-medium text-navy">
                          <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-[2px] bg-field-green-dark" />
                          Pemerintahan
                        </p>
                        <p className="font-kpi mt-2 text-3xl font-bold leading-none tracking-tight text-navy tabular lg:text-[40px]">
                          {pemerintahan.sharePct.toFixed(1).replace(".", ",")}%
                        </p>
                        <p className="mt-2.5 text-xs font-medium text-muted tabular">
                          {formatCompactMillion(pemerintahan.budgetMillion)}
                        </p>
                      </div>
                      <p className="mt-3 border-t border-field-green-dark/25 pt-2 text-xs leading-relaxed text-muted">
                        Operasional rutin pemerintahan desa, bukan proyek fisik
                        lapangan
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* Bottom row: 3 smaller sage-stepped fields */}
                <div className="relative grid grid-cols-3 divide-x divide-line border-t border-line">
                  {smallFields.map((field) => {
                    const selected = activeField === field.key;
                    const countText =
                      field.projectCount > 0
                        ? `(${field.projectCount} proyek)`
                        : `(${field.note})`;
                    return (
                      <button
                        key={field.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelect(field.key)}
                        className={`group relative flex min-h-[132px] flex-col justify-between p-5 text-left bg-surface transition-colors hover:bg-sage/60 focus-visible:-outline-offset-4 ${
                          selected ? "ring-2 ring-inset ring-[#256B28]" : ""
                        }`}
                      >
                        <div>
                          <p className="text-[13px] font-medium leading-snug text-navy">
                            <span aria-hidden="true" className={"mr-1.5 inline-block size-2 rounded-[2px] " + FIELD_SEGMENT[field.key]} />
                            {field.label}{selected ? " (dipilih)" : ""}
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
      </div>
    </section>
  );
}
