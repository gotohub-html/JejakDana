"use client";

import { useRef, useState } from "react";
import { PenLine, X } from "lucide-react";
import { category, explanationFacts, noteWarning, projectVersion, replaceRequest, type Assistance } from "@/lib/ai-text";
import type { ComputedProject } from "@/lib/types";

const labels = { explain: "Jelaskan kondisi proyek ini", draft: "Bantu susun klarifikasi", note: "Rapikan catatan saya" };
const button = "inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors hover:bg-sage focus-visible:outline-field-green-dark disabled:opacity-50";
const fallback = "Usulan belum tersedia. Kamu tetap bisa melanjutkan sendiri.";

type Props = {
  project: ComputedProject;
  kind: Assistance;
  value?: string;
  original?: string;
  volume?: number;
  change?: (value: string) => void;
};

export function WritingHelp({ project, kind, value = "", original = "", volume, change }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [undo, setUndo] = useState<{before:string; after:string} | null>(null);
  const [source, setSource] = useState("");
  const current = useRef(value);
  current.current = value;
  const liveWarning = useRef("");
  const trigger = useRef<HTMLButtonElement>(null);
  const note = kind === "note";
  const explain = kind === "explain";
  const warning = note ? noteWarning(value, volume) : "";
  liveWarning.current = warning;
  const edited = source !== value;
  const url = "/api/projects/" + encodeURIComponent(project.code);
  const version = projectVersion(project);
  const replacement = kind === "draft" ? replaceRequest(value, original, result) : result;

  function close() {
    setOpen(false);
    setResult("");
    setMessage("");
    trigger.current?.focus();
  }

  async function fresh() {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error();
    return version === projectVersion((await r.json()).project);
  }

  function expired() {
    setResult("");
    setMessage("Data proyek berubah. Muat ulang halaman sebelum meminta usulan baru.");
  }

  async function generate() {
    if (busy || warning) return;
    setBusy(true);
    setResult("");
    setMessage("");
    setSource(value);
    try {
      const response = await fetch(url + "/ai", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, consent: true, note: note ? value.trim() : undefined }),
        signal: AbortSignal.timeout(23000),
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? "Batas bantuan AI tercapai. Coba lagi nanti." : fallback);
        return;
      }
      const data = await response.json();
      if (data.version !== version || !(await fresh())) return expired();
      if (current.current !== value) return setMessage("Tulisan berubah. Periksa kembali sebelum memproses.");
      setResult(data.text);
    } catch { setMessage(fallback); }
    finally { setBusy(false); }
  }

  async function apply() {
    if (edited || !change || !replacement || busy || warning) return;
    setBusy(true);
    try {
      if (!(await fresh())) return expired();
      if (current.current !== value || liveWarning.current) return;
      setUndo({ before: value, after: replacement });
      change(replacement);
      close();
    } catch { setMessage("Data terbaru belum dapat diperiksa. Tulisanmu tetap tersimpan di editor."); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-2 text-sm leading-relaxed">
      <button type="button" ref={trigger} aria-expanded={open} disabled={busy || (note && !value.trim())}
        onClick={() => open ? close() : setOpen(true)}
        className={"inline-flex min-h-11 items-center gap-2 text-left font-semibold underline-offset-4 hover:underline disabled:opacity-60 " + (explain ? "text-white" : "text-field-green-dark")}>
        <PenLine size={16} aria-hidden />{labels[kind]}
      </button>
      {undo && value === undo.after && !open && (
        <button type="button" className={button} onClick={() => { change?.(undo.before); setUndo(null); }}>Urungkan</button>
      )}
      {open && <div className="rounded-xl border border-line bg-white p-4 text-left font-normal text-navy">
        <div className="flex items-center justify-between gap-2">
          <strong>{result ? (explain ? "Penjelasan AI" : "Usulan AI") : "Bantuan AI lewat AISubs"}</strong>
          <button type="button" disabled={busy} aria-label="Tutup bantuan AI" className={button} onClick={close}><X size={16}/></button>
        </div>
        {!result && <p className="text-muted">{note
          ? "Hanya teks di bawah yang dikirim ke AISubs. Hapus nama, kontak, alamat dan identitas pribadi sebelum menyetujui."
          : "Hanya kategori berikut yang dikirim ke AISubs. Foto, angka proyek dan isi draf tetap di JejakDana."}</p>}
        {note && result && <strong>Tulisan asli</strong>}
        {(note || !result) && <p className="my-2 break-words border-l-2 border-field-green pl-3">{note ? value : category(project)}</p>}
        <div role="status" aria-live="polite">
          {busy ? "Memeriksa usulan…" : result && !edited ? <>
            {explain && <p className="mt-2 font-semibold">{explanationFacts(project)}</p>}
            {note && <strong>Versi yang dirapikan</strong>}
            <p className="my-2 break-words">{result}</p>
            {explain && project.findings.some(f => f.legacyCount > 0) && (
              <p className="mb-2 text-muted">Temuan lama tetap tercatat. Laporan satu foto tidak masuk hitungan dua foto.</p>
            )}
            {explain && <p className="text-muted">{project.openFindingCount} temuan terbuka · {project.validMismatchCount} laporan tidak sesuai memenuhi syarat dua foto pada putaran terbaru.</p>}
            {!explain && <p className="text-muted">{replacement ? "Periksa kembali maknanya sebelum digunakan." : "Paragraf permohonan sudah berubah. Salin usulan untuk menempatkannya sendiri."}</p>}
          </> : result && edited ? "Tulisan berubah. Proses ulang jika diperlukan." : null}
          <p className="text-status-amber">{warning || message}</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {result && !edited && !explain && (replacement
            ? <button type="button" disabled={busy || !!warning} className={button + " bg-navy text-white hover:bg-navy-soft"} onClick={apply}>{note ? "Gunakan catatan" : "Gunakan paragraf"}</button>
            : <button type="button" className={button} onClick={async () => {
              try {
                if (!(await fresh())) return expired();
                await navigator.clipboard.writeText(result);
                setMessage("Usulan disalin.");
              } catch { setMessage("Gagal menyalin. Periksa koneksi dan izin papan klip."); }
            }}>Salin usulan</button>)}
          {result && explain && <a className={button} href={project.findings.length ? "#tindak-lanjut" : "#verifikasi-warga"}>Lihat bukti</a>}
          {(!result || !explain) && <button type="button" className={button + " text-field-green-dark"} disabled={busy || !!warning} onClick={generate}>
            {result ? "Buat ulang" : note ? "Proses teks" : explain ? "Jelaskan" : "Susun klarifikasi"}
          </button>}
          <button type="button" disabled={busy} className={button} onClick={close}>{!result ? "Batal" : explain ? "Tutup" : "Abaikan"}</button>
        </div>
      </div>}
    </div>
  );
}
