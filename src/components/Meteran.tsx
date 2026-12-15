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
  const showGap = gap !== null && gap !== 0;
  const label =
    progressPct === null
      ? `Dana cair ${disbursedPct}%, progres fisik belum dilaporkan`
      : `Dana cair ${disbursedPct}%, progres fisik ${progressPct}%${showGap ? `, selisih ${Math.abs(gap)} poin persentase` : ""}`;

  const track = dark ? "bg-white/15" : "bg-line-soft";
  const cash = dark ? "bg-white" : "bg-navy";
  const work = dark ? "bg-field-green-light" : "bg-field-green-dark";
  const barH = size === "lg" ? "h-2.5" : "h-2";
  const text = dark ? "text-white" : "text-navy";
  const muted = dark ? "text-white/75" : "text-muted";

  return (
    <div role="img" aria-label={label} data-motion="compare" className={`w-full ${text}`}>
      <div className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 ${size === "lg" ? "text-sm sm:text-base" : "text-sm"}`}>
        <span className={muted}>Dana cair</span>
        <span className={`relative overflow-hidden rounded-full ${barH} ${track}`}>
          <span data-fill className={`absolute inset-y-0 left-0 rounded-full ${cash}`} style={{ width: `${disbursedPct}%` }} />
        </span>
        <strong className="font-kpi text-right tabular">{disbursedPct}%</strong>

        <span className={muted}>{size === "lg" ? "Fisik menurut desa" : "Fisik"}</span>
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
              className={`absolute top-0 w-px ${dark ? "bg-white/40" : "bg-meter-tick"} ${t % 50 === 0 ? "h-2.5" : "h-1.5"}`}
              style={{ left: `${t}%` }}
            />
          ))}
          {showGap && gap > 0 && progressPct !== null ? (
            <span
              data-gap
              className="absolute -top-[1.85rem] h-[1.6rem] border-x-2 border-b-2 border-dashed border-current"
              style={{ left: `${progressPct}%`, width: `${gap}%` }}
            />
          ) : null}
        </span>
        <span aria-hidden="true" />
      </div>
      {gap === null ? <p className={`text-sm ${muted}`}>Fisik belum dilaporkan</p> : showGap ? (
        <p className={`text-sm tabular ${muted}`}>
          {size === "lg" ? (gap > 0 ? "Dana cair lebih tinggi" : "Progres fisik lebih tinggi") : "Selisih"} {Math.abs(gap)} poin persentase
        </p>
      ) : null}
    </div>
  );
}
