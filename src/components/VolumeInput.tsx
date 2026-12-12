import { parseVolume, volumePct, volumeText, type workTarget } from "@/lib/work-progress";

export function VolumeInput({ target, value, onChange, optional = false, disabled = false }: {
  target: NonNullable<ReturnType<typeof workTarget>>;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  disabled?: boolean;
}) {
  const id = optional ? "observed-volume" : "completed-volume";
  const pct = volumePct(target, parseVolume(value));
  const ambiguous = /^[1-9]\d{0,2}\.\d{3}$/.test(value.trim());
  const invalid = value.trim() !== "" && pct === null;
  const total = volumeText(target.total, target.unit);
  return (
    <div className="mt-5 border-y border-line py-4">
      <label htmlFor={id} className="text-sm font-bold text-navy">
        {optional ? "Volume selesai yang terlihat (opsional)" : "Total volume yang sudah selesai"}
      </label>
      <p className="mt-1 text-xs leading-relaxed text-muted" id={id + "-hint"}>
        {optional ? "Isi jika bisa memperkirakan total pekerjaan di lokasi." : "Hitung dari awal proyek, termasuk pekerjaan yang sudah dilaporkan."}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 tabular">
        <input id={id} required={!optional} disabled={disabled}
          inputMode={target.discrete ? "numeric" : "decimal"} value={value}
          aria-describedby={id + "-hint " + id + "-result"} aria-invalid={invalid}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 w-28 rounded-xl border border-sage-border bg-canvas px-3 text-base font-bold text-navy focus-visible:outline-2 focus-visible:outline-navy aria-invalid:border-status-red"
        />
        <span className="text-sm text-muted">dari {total}</span>
        <output htmlFor={id} className="ml-auto text-2xl font-bold text-field-green-dark">
          {pct === null ? "—" : pct + "%"}
        </output>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-field-green-dark" style={{ width: (pct ?? 0) + "%" }} />
      </div>
      <p id={id + "-result"} aria-live="polite" className={invalid ? "mt-2 text-xs text-status-red" : "mt-2 text-xs text-muted"}>
        {ambiguous ? "Tulis ribuan tanpa titik, misalnya 1000. Untuk pecahan gunakan koma, misalnya 1,25."
          : invalid ? `Isi angka 0 sampai ${total}${target.discrete ? " tanpa pecahan" : ", maksimal tiga angka desimal"}.`
          : optional ? "Perkiraan warga ditampilkan terpisah dari laporan desa."
          : "Progres fisik dihitung dari volume selesai dibagi target proyek."}
      </p>
    </div>
  );
}
