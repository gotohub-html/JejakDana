"use client";

import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { IllustrationTag } from "@/components/IllustrationTag";
import {
  formatCompactMillion,
  type ComputedProject,
  type VillageField,
  type VillageFieldKey,
} from "@/lib/types";
import { Meteran } from "./Meteran";

interface VillageTreemapProps {
  readonly fields: readonly VillageField[];
  readonly totalBudgetMillion: number;
  readonly activeField: VillageFieldKey | "semua";
  readonly onSelectField: (field: VillageFieldKey | "semua") => void;
  readonly spotlightProject?: ComputedProject | null;
}

function formatTreemapAmount(million: number): string {
  if (million >= 1000) {
    const roundedMiliar = Math.round(million / 10) / 100;
    return `Rp${roundedMiliar.toFixed(2).replace(".", ",")} miliar`;
  }
  return formatCompactMillion(million);
}

const FIELD_DOT: Record<VillageFieldKey, string> = {
  pembangunan: "bg-[#0B1F3B]",
  pemerintahan: "bg-[#256B28]",
  pemberdayaan: "bg-[#4E9A47]",
  bencana: "bg-[#7CAF77]",
  pembinaan: "bg-[#A9CCA4]",
};

const FIELD_SHORT_LABEL: Record<VillageFieldKey, string> = {
  pembangunan: "Bangun",
  pemerintahan: "Pem",
  pemberdayaan: "Daya",
  bencana: "Bnc",
  pembinaan: "Bina",
};

export function VillageTreemap({
  fields,
  totalBudgetMillion,
  activeField,
  onSelectField,
  spotlightProject,
}: VillageTreemapProps) {
  function handleSelect(key: VillageFieldKey) {
    onSelectField(activeField === key ? "semua" : key);
  }

  const spotlightImg =
    spotlightProject?.latestPhoto?.photoUrl ??
    spotlightProject?.heroImage ??
    "/images/road-concrete.webp";
  const spotlightCode = spotlightProject?.code ?? "CM-01";
  const spotlightTitle = spotlightProject?.title ?? "Jalan Rabat Beton RT 03";

  const highlightedField =
    (activeField !== "semua"
      ? fields.find((f) => f.key === activeField)
      : fields.find((f) => f.key === "pembangunan")) ?? fields[0];

  const maxShare = Math.max(...fields.map((f) => f.sharePct), 1);

  return (
    <section id="alokasi-apbdes" className="bg-white jejak-ambient-surface py-12 lg:py-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="max-w-[560px] text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
            Ke mana APBDes {formatTreemapAmount(totalBudgetMillion)}{" "}
            dialokasikan?
          </h2>

          <div className="max-w-[420px]">
            <p className="text-[15px] leading-relaxed text-[#556270]">
              Ketuk satu bidang untuk menyaring peta dan daftar proyek di bawah.
            </p>
            {activeField !== "semua" ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <a
                  href="#peta-desa"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4"
                >
                  Lihat bidang ini di peta
                </a>
                <button
                  type="button"
                  onClick={() => onSelectField("semua")}
                  className="inline-flex min-h-11 items-center rounded-full border border-[#DCE4DF] bg-[#F4F7F5] px-4 text-sm font-semibold text-navy transition-colors hover:bg-[#EBF3EA]"
                >
                  Tampilkan semua bidang
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div
          data-motion="bento"
          className="mt-8 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
        >
          <div className="flex flex-col justify-between rounded-[24px] p-6 lg:col-span-4 jejak-glass-card">
            <div>
              <p className="text-sm font-bold text-navy">
                Rincian Alokasi Bidang
              </p>

              <div className="mt-4 space-y-2">
                {fields.map((field) => {
                  const selected = activeField === field.key;
                  const subLabel =
                    field.key === "pemerintahan" || field.projectCount === 0
                      ? "Operasional desa"
                      : `${field.projectCount} proyek`;

                  return (
                    <button
                      key={field.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelect(field.key)}
                      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? "bg-[#0B1F3B] text-white"
                          : "bg-white/80 text-navy backdrop-blur-sm hover:bg-white"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-semibold">
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              selected ? "bg-[#A7E39F]" : FIELD_DOT[field.key]
                            }`}
                          />
                          <span className="truncate">{field.label}</span>
                        </p>
                        <p
                          className={`mt-0.5 pl-4 text-xs tabular ${
                            selected ? "text-[#CBD6E4]" : "text-[#556270]"
                          }`}
                        >
                          {subLabel}, {formatCompactMillion(field.budgetMillion)}
                        </p>
                      </div>

                      <span className="font-kpi shrink-0 text-base font-bold tabular">
                        {field.sharePct.toFixed(1).replace(".", ",")}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 border-t border-[#DCE4DF] pt-5">
              <p className="font-kpi text-3xl font-bold text-navy tabular">
                {formatTreemapAmount(totalBudgetMillion)}
              </p>
              <p className="mt-1 text-xs font-medium text-[#556270]">
                Ketuk bidang untuk menyaring proyek
              </p>
            </div>
          </div>

          <div className="relative flex min-h-[360px] flex-col justify-between overflow-hidden rounded-[24px] bg-[#0B1F3B] p-6 text-white lg:col-span-4">
            <Image
              src={spotlightImg}
              alt={`Foto lapangan ${spotlightTitle}`}
              fill
              sizes="(min-width: 1024px) 33vw, 100vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#0B1F3B]/92 via-[#0B1F3B]/65 to-[#0B1F3B]/55"
            />

            <IllustrationTag src={spotlightImg} position="top-right" />

            <div className="relative z-20 mt-8 rounded-[20px] p-4 jejak-glass-dark">
              <p className="text-xs font-semibold text-white/80 tabular">
                Sorotan proyek lapangan
              </p>
              <h3 className="mt-1.5 text-xl font-bold leading-snug text-white">
                {spotlightCode} {spotlightTitle}
              </h3>

              <div className="mt-4">
                <Meteran
                  disbursedPct={spotlightProject?.disbursedPct ?? 70}
                  progressPct={spotlightProject?.latestProgressPct ?? 30}
                  tone="dark"
                />
              </div>
            </div>

            <div className="relative z-20 mt-6">
              <Link
                href={`/proyek/${spotlightCode}`}
                className="inline-flex min-h-11 items-center gap-3 rounded-full bg-white/92 py-1.5 pl-4 pr-1.5 text-sm font-semibold text-[#0B1F3B] shadow-md backdrop-blur-md transition hover:bg-white"
              >
                <span>Lihat bukti proyek</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1F3B] text-white">
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[24px] border border-white/15 bg-[#0B1F3B] p-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_20px_48px_rgba(11,31,59,0.18)] lg:col-span-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                {activeField !== "semua" ? "Bidang dipilih" : "Porsi terbesar"}
              </p>
              <p className="font-kpi mt-2 text-5xl font-bold leading-none tracking-tight text-white tabular">
                {highlightedField
                  ? `${highlightedField.sharePct.toFixed(1).replace(".", ",")}%`
                  : "0%"}
              </p>
              <p className="mt-2.5 text-base font-semibold text-white">
                {highlightedField?.label ?? ""}
              </p>
              <p className="mt-1 text-sm text-[#BFD0E4] tabular">
                {highlightedField
                  ? formatTreemapAmount(highlightedField.budgetMillion)
                  : ""}
              </p>
            </div>

            <div
              data-motion="bars"
              className="mt-6 grid grid-cols-5 items-end gap-2.5 pt-4"
            >
              {fields.map((field) => {
                const isBarActive =
                  activeField === "semua"
                    ? field.key === highlightedField?.key
                    : activeField === field.key;
                const barHeightPx = Math.max(
                  24,
                  Math.round(Math.sqrt(field.sharePct / maxShare) * 136),
                );
                const pctLabel = field.sharePct.toFixed(1).replace(".", ",");

                return (
                  <button
                    key={field.key}
                    type="button"
                    aria-pressed={activeField === field.key}
                    aria-label={`${field.label} ${pctLabel}%`}
                    onClick={() => handleSelect(field.key)}
                    className="group flex min-h-11 flex-col items-center justify-end gap-1.5 text-center"
                  >
                    <div className="relative flex h-36 w-full items-end">
                      <span
                        data-bar
                        className={`block w-full rounded-2xl transition-all duration-300 ${
                          isBarActive
                            ? "bg-white"
                            : "bg-white/25 group-hover:bg-white/45"
                        }`}
                        style={{ height: `${barHeightPx}px` }}
                      />
                    </div>
                    <span
                      className={`block w-full truncate text-[11px] font-semibold ${
                        isBarActive ? "text-white" : "text-white/90"
                      }`}
                    >
                      {FIELD_SHORT_LABEL[field.key]}
                    </span>
                    <span
                      className={`font-kpi block text-[11px] font-semibold tabular ${
                        isBarActive ? "text-[#A7E39F]" : "text-[#BFD0E4]"
                      }`}
                    >
                      {Math.round(field.sharePct)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
