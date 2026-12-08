// Motif "meteran": dana cair dan progres fisik diukur di garis yang sama supaya selisihnya terlihat.
interface MeteranProps {
  readonly disbursedPct: number;
  readonly progressPct: number | null;
  readonly tone?: "light" | "dark";
  readonly size?: "sm" | "lg";
}

const TICKS = Array.from({ length: 11 }, (_, i) => i * 10);

export function Meteran({ disbursedPct, progressPct, tone = "light", size = "sm" }: MeteranProps) {
  const dark = tone === "dark";
  const gap = progressPct === null ? null : disbursedPct - progressPct;
  const showGap = gap !== null && gap >= 10;
  const label =
    progressPct === null
      ? `Dana cair ${disbursedPct}%, progres fisik belum dilaporkan`
      : `Dana cair ${disbursedPct}%, progres fisik ${progressPct}%${showGap ? `, selisih ${gap} poin` : ""}`;

  const track = dark ? "bg-white/15" : "bg-[#E6ECE8]";
  const cash = dark ? "bg-white" : "bg-navy";
  const work = gap !== null && gap >= 25 ? "bg-status-red" : dark ? "bg-sage-border" : "bg-field-green-dark";
  const barH = size === "lg" ? "h-2.5" : "h-2";
  const text = dark ? "text-white" : "text-navy";
  const muted = dark ? "text-white/75" : "text-muted";

  return (
    <div role="img" aria-label={label} data-motion="compare" className={`w-full ${text}`}>
      <div className="grid grid-cols-[4.5rem_1fr_2.75rem] items-center gap-x-3 gap-y-2 text-xs sm:text-sm">
        <span className={muted}>Dana cair</span>
        <span className={`relative overflow-hidden rounded-full ${barH} ${track}`}>
          <span data-fill className={`absolute inset-y-0 left-0 rounded-full ${cash}`} style={{ width: `${disbursedPct}%` }} />
        </span>
        <strong className="font-kpi text-right tabular">{disbursedPct}%</strong>

        <span className={muted}>Fisik</span>
        <span className={`relative overflow-hidden rounded-full ${barH} ${track}`}>
          {progressPct !== null ? (
            <span data-fill className={`absolute inset-y-0 left-0 rounded-full ${work}`} style={{ width: `${progressPct}%` }} />
          ) : null}
        </span>
        <strong className="font-kpi text-right tabular">{progressPct === null ? "-" : `${progressPct}%`}</strong>

        <span aria-hidden="true" />
        <span aria-hidden="true" className="relative h-4">
          {TICKS.map((t) => (
            <span
              key={t}
              className={`absolute top-0 w-px ${dark ? "bg-white/40" : "bg-[#BAC4BE]"} ${t % 50 === 0 ? "h-2.5" : "h-1.5"}`}
              style={{ left: `${t}%` }}
            />
          ))}
          {showGap && progressPct !== null ? (
            <span
              data-gap
              className="absolute -top-[1.85rem] h-[1.6rem] border-x-2 border-b-2 border-dashed border-status-red"
              style={{ left: `${progressPct}%`, width: `${gap}%` }}
            />
          ) : null}
        </span>
        <span aria-hidden="true" />
      </div>
      {showGap ? (
        <p className={`mt-0.5 text-xs font-semibold tabular ${dark ? "text-[#FFB4B4]" : "text-status-red"}`}>
          Selisih {gap} poin antara uang dan pekerjaan
        </p>
      ) : null}
    </div>
  );
}
