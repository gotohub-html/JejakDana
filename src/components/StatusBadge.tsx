import Link from "next/link";
import {
  assertNever,
  formatBadgeLabel,
  type AnomalySignal,
  type BadgeKind,
} from "@/lib/types";

interface StatusBadgeProps {
  readonly badge: BadgeKind;
  readonly compact?: boolean;
}

export function StatusBadge({ badge, compact = false }: StatusBadgeProps) {
  const config = getBadgeStyle(badge);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-semibold tracking-tight text-xs ${
        compact ? "px-2.5 py-0.5" : "px-3 py-1"
      } ${config.bg} ${config.text}`}
    >
      <span aria-hidden="true" className="text-xs leading-none">
        {config.glyph}
      </span>
      <span>{formatBadgeLabel(badge)}</span>
    </span>
  );
}

export function getBadgeStyle(badge: BadgeKind): {
  readonly glyph: string;
  readonly bg: string;
  readonly text: string;
  readonly fillHex: string;
} {
  switch (badge) {
    case "perlu_tindak_lanjut":
      return {
        glyph: "▲",
        bg: "bg-status-red-bg",
        text: "text-status-red",
        fillHex: "#B82323",
      };
    case "perlu_dicek":
      return {
        glyph: "◆",
        bg: "bg-status-amber-bg",
        text: "text-status-amber",
        fillHex: "#92540C",
      };
    case "terverifikasi_lokasi":
      return {
        glyph: "●",
        bg: "bg-status-green-bg",
        text: "text-status-green",
        fillHex: "#256B28",
      };
    case "belum_ada_bukti":
      return {
        glyph: "■",
        bg: "bg-status-slate-bg",
        text: "text-status-slate",
        fillHex: "#475569",
      };
    default:
      return assertNever(badge);
  }
}

export function StampChip({
  label,
  tone = "light",
}: {
  readonly label: string;
  readonly tone?: "light" | "dark";
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${
        tone === "dark"
          ? "border-navy-border bg-navy-soft text-on-navy"
          : "border-line-strong bg-canvas text-muted"
      }`}
    >
      {label}
    </span>
  );
}

export function SignalChip({
  signal,
}: {
  readonly signal: AnomalySignal;
}) {
  const isRed = signal.severity === "merah";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isRed
          ? "border-status-red-border bg-status-red-bg text-status-red"
          : "border-status-amber-border bg-status-amber-bg text-status-amber"
      }`}
    >
      <span aria-hidden="true" className="text-xs leading-none">
        {isRed ? "▲" : "◆"}
      </span>
      <span>{signal.label}</span>
    </span>
  );
}

export function AnomalyScreeningPanel({
  anomalies,
  unitPriceMillion,
  targetVolume,
  targetUnit,
}: {
  readonly anomalies: readonly AnomalySignal[];
  readonly unitPriceMillion: number | null;
  readonly targetVolume: number | null;
  readonly targetUnit: string | null;
}) {
  return (
    <section className="jejak-glass-card rounded-[24px] p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
        <div>
          <h2 className="text-base font-bold tracking-tight text-navy">
            Skrining Penanda Otomatis
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Pemeriksaan aturan terbuka pada arsip foto, titik ganda, harga satuan, selisih cair, dan pola suara.
          </p>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-sage-border bg-sage px-3 py-1 text-xs font-semibold text-field-green-dark tabular">
          {anomalies.length === 0
            ? "Tidak ada penanda aktif"
            : `${anomalies.length} penanda aktif`}
        </span>
      </div>

      {unitPriceMillion !== null && targetVolume !== null && targetUnit ? (
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-[16px] border border-line bg-surface px-4 py-3 text-xs">
          <span className="text-muted">Target & biaya satuan</span>
          <span className="font-semibold text-navy tabular">
            {targetVolume.toLocaleString("id-ID")} {targetUnit} (Rp
            {unitPriceMillion.toFixed(2).replace(".", ",")} jt/{targetUnit})
          </span>
        </div>
      ) : null}

      {anomalies.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Tidak ditemukan foto mirip arsip lama, titik ganda lintas tahun, selisih dana di atas 20 poin, ataupun lonjakan harga satuan pada proyek ini.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {anomalies.map((signal) => (
            <li
              key={`${signal.kind}-${signal.relatedCode ?? ""}`}
              className="py-3.5 first:pt-1 last:pb-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <SignalChip signal={signal} />
                {signal.relatedCode ? (
                  <Link
                    href={`/proyek/${signal.relatedCode}`}
                    className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap py-2 text-xs font-semibold text-field-green-dark underline decoration-sage-border underline-offset-4 hover:text-navy"
                  >
                    Bandingkan {signal.relatedCode}
                  </Link>
                ) : null}
              </div>
              <p className="mt-2 text-sm font-semibold text-navy tabular">
                {signal.summary}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {signal.detail}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
