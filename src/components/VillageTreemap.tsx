"use client";

import { allocationWidth } from "@/lib/project-index";
import { formatCompactMillion, formatRupiahMillion, type VillageField, type VillageFieldKey } from "@/lib/types";

interface Props {
  fields: readonly VillageField[];
  totalBudgetMillion: number;
  activeField: VillageFieldKey | "semua";
  onSelectField: (key: VillageFieldKey | "semua") => void;
}

export function VillageTreemap({ fields, totalBudgetMillion, activeField, onSelectField }: Props) {
  const largest = fields.reduce<VillageField | undefined>(
    (best, item) => !best || best.sharePct < item.sharePct ? item : best, undefined,
  );
  const selected = fields.find(field => field.key === activeField);
  const highlight = selected ?? largest;
  return (
    <section id="alokasi-apbdes" className="border-y border-line bg-surface">
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-9 sm:px-6 lg:grid-cols-[2fr_3fr] lg:gap-16 lg:px-10 lg:py-16 xl:px-12">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy sm:text-4xl">Alokasi APBDes</h2>
          <p className="mt-2 text-sm text-muted">Total {formatRupiahMillion(totalBudgetMillion)}. Pilih bidang untuk melihat proyeknya.</p>
          {highlight && (
            <div className="mt-5 border-t border-sage-border pt-4" aria-live="polite">
              <p className="text-sm font-semibold text-navy">{selected ? "Pilihan Anda" : "Porsi terbesar"} · {highlight.label}</p>
              <p className="font-kpi mt-1 text-3xl font-bold text-field-green-dark">{formatCompactMillion(highlight.budgetMillion)}</p>
              {highlight.projectCount === 0 ? (
                <p className="mt-2 text-sm text-muted">{highlight.key === "pemerintahan" ? "Anggaran operasional desa. " : ""}Tidak ada proyek yang dipetakan untuk bidang ini.</p>
              ) : selected && <a className="jd-link" href="#daftar-proyek">Lihat {highlight.projectCount} proyek</a>}
              {selected && <button className="jd-link ml-0 mr-3 block" onClick={() => onSelectField("semua")}>Tampilkan semua bidang</button>}
            </div>
          )}
        </div>
        <div className="divide-y divide-line">
          {!fields.length && <p role="status">Rincian bidang belum tersedia. Periksa daftar proyek di bawah.</p>}
          {fields.map(field => {
            const chosen = selected?.key === field.key;
            return (
              <button key={field.key} type="button" aria-pressed={chosen}
                onClick={() => onSelectField(chosen ? "semua" : field.key)}
                className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg px-2 py-3 text-left text-sm hover:bg-sage aria-pressed:bg-sage aria-pressed:ring-1 aria-pressed:ring-field-green-dark">
                <span className="font-semibold">{field.label}</span>
                <strong className="font-kpi text-base">{field.sharePct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</strong>
                <span className="col-span-2 row-start-3 h-2 overflow-hidden rounded-sm bg-[#d9e2db]" aria-hidden="true">
                  <span className={chosen ? "block h-full bg-field-green-dark" : "block h-full bg-navy"}
                    style={{ width: allocationWidth(field.sharePct, largest?.sharePct ?? 0) + "%" }} />
                </span>
                <span className="col-span-2 row-start-2 text-xs tabular text-muted">{formatCompactMillion(field.budgetMillion)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
