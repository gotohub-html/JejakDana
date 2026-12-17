"use client";

import { WritingHelp } from "./WritingHelp";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildLaporDraft } from "@/lib/anomaly";
import { loadDraft, resetDraft, restoreDraft, type DraftEditor } from "@/lib/lapor-draft";
import {
  formatCompactMillion,
  type ComputedProject,
} from "@/lib/types";
import { SignalChip, StatusBadge } from "./StatusBadge";

interface LaporClientProps {
  readonly aiEnabled?: boolean;
  readonly project: ComputedProject;
  readonly origin: string;
}

export function LaporClient({ project, origin, aiEnabled }: LaporClientProps) {
  const practice = project.villageInfo?.isDemo !== false;
  const storageKey = `jejakdana_lapor_draft_${project.code}`;
  const initialDraft = buildLaporDraft(project, origin);
  const [editor, setEditor] = useState<DraftEditor>({ text: initialDraft, stale: false });
  const { text: draft, stale } = editor;
  const [checking, setChecking] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      setEditor(loadDraft(initialDraft, window.sessionStorage.getItem(storageKey),
        window.sessionStorage.getItem(storageKey + "_source")));
    } catch {
      setEditor({ text: initialDraft, stale: false });
    }
  }, [storageKey, initialDraft]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      if (downloadTimerRef.current) {
        clearTimeout(downloadTimerRef.current);
      }
    };
  }, []);

  function updateEditor(next: DraftEditor) {
    setEditor(next);
    setCopied(false);
    setDownloaded(false);
    setCopyError(null);
    try {
      window.sessionStorage.setItem(storageKey, next.text);
      if (!next.stale) window.sessionStorage.setItem(storageKey + "_source", initialDraft);
      else window.sessionStorage.removeItem(storageKey + "_source");
    } catch {
      // Saat penyimpanan tab diblokir, suntingan hanya bertahan selama halaman terbuka.
    }
  }

  function handleDraftChange(nextValue: string) {
    updateEditor({ text: nextValue, stale });
  }

  const isLocalOrigin =
    origin.includes("localhost") || origin.includes("127.0.0.1");
  const draftStillHasLocalUrl =
    draft.includes("http://localhost") ||
    draft.includes("https://localhost") ||
    draft.includes("127.0.0.1");

  async function verifyDraftSource() {
    if (stale || checking || !draft.trim()) return false;
    setChecking(true);
    try {
      const res = await fetch("/api/projects/" + encodeURIComponent(project.code), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json() as { project: ComputedProject };
      if (buildLaporDraft(data.project, origin) !== initialDraft || data.project.latestPhoto?.id !== project.latestPhoto?.id) {
        updateEditor({ ...editor, stale: true });
        setCopyError("Data berubah sejak halaman dibuka. Muat ulang untuk melihat ringkasan terbaru.");
        return false;
      }
      return true;
    } catch {
      setCopyError("Data terbaru belum dapat diperiksa. Periksa koneksi lalu coba lagi.");
      return false;
    } finally {
      setChecking(false);
    }
  }

  async function handleCopy() {
    if (!await verifyDraftSource()) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setCopied(false);
      }, 3000);
    } catch {
      setCopyError(
        "Gagal menyalin otomatis. Pilih teks pada kotak draf lalu salin secara manual.",
      );
    }
  }

  async function handleDownloadTxt() {
    if (!await verifyDraftSource()) return;
    setCopyError(null);
    const blob = new Blob([exportText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `draf-lapor-${project.code}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    setDownloaded(true);
    if (downloadTimerRef.current) {
      clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = setTimeout(() => {
      setDownloaded(false);
    }, 3000);
  }

  function handleReset() {
    updateEditor(resetDraft(editor, initialDraft));
  }

  function handleUndoReset() {
    updateEditor(restoreDraft(editor));
    editorRef.current?.focus();
  }

  const evidenceItems = [
    {
      label: "Kode dan nama proyek",
      value: `${project.code} (${project.title})`,
    },
    {
      label: "Dana cair terhadap progres fisik",
      value: `${project.disbursedPct}% cair (${formatCompactMillion(project.disbursedMillion)}) dibandingkan ${
        project.latestProgressPct !== null
          ? `${project.latestProgressPct}% progres fisik`
          : "belum ada foto progres"
      }`,
    },
    {
      label: "Tindak lanjut warga",
      value: project.openFindingCount + " temuan belum selesai. " +
        (project.totalPublishedVerifications === 0 ? "Belum ada penilaian pada putaran terbaru."
          : project.validMismatchCount + " laporan tidak sesuai memenuhi syarat pada putaran terbaru."),
    },
    {
      label: "Penanda otomatis aktif",
      value:
        project.anomalies.length > 0
          ? project.anomalies.map((a) => a.label).join(", ")
          : "Tidak ada penanda aktif",
    },
    {
      label: "Tautan halaman bukti publik",
      value: `${origin}/proyek/${project.code}`,
    },
  ] as const;

  const exportText = practice ? "SIMULASI JEJAKDANA · Jangan kirim ke kanal resmi.\n\n" + draft : draft;
  const submissionSteps = practice ? [
    "Cocokkan nama proyek dan tahun dengan halaman bukti.",
    "Periksa tanggal foto dan bedakan laporan desa dari pengamatan warga.",
    "Simpan contoh untuk latihan. Jangan kirim ke kanal resmi.",
  ] : [
    "Salin atau unduh draf di atas.",
    "Buka lapor.go.id, pilih klasifikasi Pengaduan, lalu tempel teks draf.",
    "Lampirkan foto bukti dari halaman proyek atau unduhan warga.",
  ] as const;

  return (
    <div className="jd-task -my-8 bg-white py-8 md:-my-12 md:py-12">
      <div className="mx-auto w-full max-w-[960px] space-y-3 px-5 sm:px-8 lg:px-12">
        <div>
          <Link href={`/proyek/${project.code}`} className="jd-link gap-2">
            <ArrowLeft size={16} aria-hidden="true" />
            Kembali ke proyek {project.code}
          </Link>
          <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-navy md:text-4xl">
            Draf pengaduan
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted md:text-base">
            <strong className="text-navy">{project.title}</strong> · TA {project.fiscalYear}
          </p>
          {practice && <p role="note" className="mt-4 border-l-4 border-status-amber bg-status-amber-bg p-3 text-sm font-semibold">Latihan dengan data contoh. Jangan kirim draf ini ke kanal pengaduan resmi.</p>}
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-navy">Dasar pengaduan</summary>
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <StatusBadge badge={project.badge} compact />
              {project.anomalies.map(signal => (
                <SignalChip key={`${signal.kind}-${signal.relatedCode ?? ""}`} signal={signal} />
              ))}
            </div>
            <p className="max-w-prose text-sm leading-relaxed text-muted">Periksa termin pembayaran dan bukti lapangan. Selisih angka saja belum membuktikan pelanggaran.</p>
          </details>
        </div>

        <section className="rounded-[24px] border border-line bg-white px-5 py-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
            <label
              htmlFor="lapor-draft-textarea"
              className="text-base font-bold text-navy"
            >
              {practice ? "Isi pengaduan latihan" : "Isi pengaduan SP4N-LAPOR!"}
            </label>
            <span className="text-sm text-muted tabular">
              {draft.length.toLocaleString("id-ID")} karakter
            </span>
          </div>

          {stale && (
            <div role="alert" className="my-3 rounded-xl bg-status-amber-bg p-4 text-sm leading-relaxed text-navy">
              <strong>Periksa kembali draf tersimpan.</strong> Sumber laporan berubah atau belum dapat dicocokkan.
              Suntingan Anda tetap ada. Bandingkan dengan data proyek sebelum menyalin.
              <details className="mt-2">
                <summary className="min-h-11 py-3 font-semibold">Ringkasan saat halaman dibuka</summary>
                <p className="whitespace-pre-wrap break-words">{initialDraft}</p>
              </details>
              <button type="button" className="min-h-11 font-semibold underline"
                onClick={() => updateEditor({ ...editor, stale: false })}>
                Saya sudah memeriksa draf
              </button>
            </div>
          )}
          <textarea
            ref={editorRef}
            readOnly={checking}
            id="lapor-draft-textarea"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            rows={11}
            className="mt-4 w-full resize-y rounded-xl border border-muted bg-white p-4 text-base leading-relaxed text-navy tabular focus-visible:outline-field-green-dark sm:p-5"
          />

          {aiEnabled && !stale && !checking && <WritingHelp kind="draft" project={project} value={draft} original={initialDraft} change={handleDraftChange} />}

          {!draft.trim() && <p role="status" className="mt-2 text-sm text-muted">Isi draf atau pilih Reset draf sebelum menyalin atau mengunduh.</p>}
          {copyError ? (
            <p role="alert" className="mt-2 text-sm font-medium text-status-red">
              {copyError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-line-soft pt-4">
            <button
              type="button"
              disabled={checking || stale || !draft.trim()}
              onClick={handleCopy}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                copied
                  ? "bg-field-green-dark"
                  : "bg-navy hover:bg-navy-soft"
              }`}
            >
              {copied ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span>Tersalin ke papan klip</span>
                </>
              ) : (
                <>
                  <Copy size={16} aria-hidden="true" />
                  <span>Salin draf pengaduan</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={checking || stale || !draft.trim()}
              onClick={handleDownloadTxt}
              className="jd-secondary disabled:opacity-60"
            >
              <Download size={14} aria-hidden="true" />
              <span>
                {downloaded ? "Terunduh (.txt)" : "Unduh .txt"}
              </span>
            </button>

            <button
              type="button"
              disabled={checking}
              onClick={handleReset}
              className="jd-secondary disabled:opacity-60"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset draf</span>
            </button>

            {editor.undo && (
              <button
                type="button"
                disabled={checking}
                onClick={handleUndoReset}
                className="jd-link disabled:opacity-60"
              >
                <Undo2 size={14} aria-hidden="true" />
                <span>Pulihkan suntingan</span>
              </button>
            )}

            {!practice && !stale && <a
              href="https://www.lapor.go.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-sage-deep bg-sage px-5 text-sm font-semibold text-field-green-dark transition-colors hover:bg-sage-deep sm:ml-auto"
            >
              <span>Buka SP4N-LAPOR! di tab baru</span>
              <ExternalLink size={15} aria-hidden="true" />
            </a>}
          </div>
        </section>

        {!practice && isLocalOrigin && draftStillHasLocalUrl ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[20px] border border-status-amber-border bg-status-amber-bg px-4 py-3 text-sm text-navy"
          >
            <AlertTriangle
              size={15}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-status-amber"
            />
            <p className="leading-relaxed">
              Tautan bukti memakai alamat lokal. Ganti dengan URL publik sebelum mengirim draf.
            </p>
          </div>
        ) : null}

        {project.badge !== "perlu_tindak_lanjut" ? (
          <div className="rounded-[20px] border border-sage-deep bg-sage p-4 text-sm text-navy">
            <p className="font-semibold text-field-green-dark">
              Informasi status proyek saat ini
            </p>
            <p className="mt-1 leading-relaxed text-muted">
              Status saat ini “{project.badgeLabel}”. Anda bisa meminta klarifikasi
              tentang pekerjaan yang terlihat atau rincian pencairan dana.
            </p>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
          <section className="rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] md:p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-navy">
              Ringkasan Bukti yang Disertakan
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Komponen data yang otomatis dirangkum ke dalam draf pengaduan di atas.
            </p>

            <ul className="mt-4 divide-y divide-line-soft">
              {evidenceItems.map((item) => (
                <li key={item.label} className="py-3 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage text-field-green-dark">
                      <Check size={13} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy">
                        {item.label}
                      </p>
                      <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-muted tabular">
                        {item.value}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] md:p-6 lg:col-span-5">
            <h2 className="text-base font-bold text-navy">
              {practice ? "Periksa draf latihan" : "Cara mengirim draf"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {practice ? "Draf ini hanya untuk simulasi." : "Draf belum dikirim. Lengkapi formulir di layanan pengaduan resmi."}
            </p>
            <ol className="mt-4 space-y-3">
              {submissionSteps.map((text, index) => (
                <li key={text} className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage text-xs font-bold text-field-green-dark tabular">
                    {index + 1}
                  </span>
                  <p className="pt-0.5 text-sm leading-relaxed text-navy/90">
                    {text}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
