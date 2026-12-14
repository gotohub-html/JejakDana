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
  const [stale, setStale] = useState(false);
  const [checking, setChecking] = useState(false);
  const [draft, setDraft] = useState<string>(initialDraft);
  const [undoDraft, setUndoDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setUndoDraft(null);
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      const changed = saved !== null && window.sessionStorage.getItem(storageKey + "_source") !== initialDraft;
      setStale(changed);
      setDraft(saved ?? initialDraft);
    } catch {
      setDraft(initialDraft);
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

  function persistDraft(nextValue: string, outdated = stale) {
    try {
      window.sessionStorage.setItem(storageKey, nextValue);
      if (!outdated) window.sessionStorage.setItem(storageKey + "_source", initialDraft);
      else window.sessionStorage.removeItem(storageKey + "_source");
    } catch {
      // Saat penyimpanan tab diblokir, suntingan hanya bertahan selama halaman terbuka.
    }
  }

  function handleDraftChange(nextValue: string) {
    setCopied(false);
    setDownloaded(false);
    setDraft(nextValue);
    setUndoDraft(null);
    persistDraft(nextValue);
  }

  const isLocalOrigin =
    origin.includes("localhost") || origin.includes("127.0.0.1");
  const draftStillHasLocalUrl =
    draft.includes("http://localhost") ||
    draft.includes("https://localhost") ||
    draft.includes("127.0.0.1");

  async function verifyDraftSource() {
    if (stale || checking) return false;
    setChecking(true);
    try {
      const res = await fetch("/api/projects/" + encodeURIComponent(project.code), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json() as { project: ComputedProject };
      if (buildLaporDraft(data.project, origin) !== initialDraft || data.project.latestPhoto?.id !== project.latestPhoto?.id) {
        persistDraft(draft, true);
        setStale(true);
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
    if (draft !== initialDraft) {
      setUndoDraft(draft);
    }
    setDraft(initialDraft);
    setStale(false);
    persistDraft(initialDraft, false);
    setCopied(false);
    setDownloaded(false);
    setCopyError(null);
  }

  function handleUndoReset() {
    if (undoDraft === null) {
      return;
    }
    setDraft(undoDraft);
    setStale(true);
    persistDraft(undoDraft, true);
    setUndoDraft(null);
    setCopied(false);
    setDownloaded(false);
    setCopyError(null);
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
      <div className="mx-auto w-full max-w-[1320px] space-y-6 px-5 sm:px-8 lg:px-12">
        <div className="border-b border-[#E6ECE8] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <nav
                aria-label="Navigasi draf laporan"
                className="flex flex-wrap items-center text-xs font-medium text-muted tabular"
              >
                <Link href="/" className="inline-flex min-h-11 items-center hover:text-navy">
                  Beranda
                </Link>
                <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                  /
                </span>
                <Link href="/#daftar-proyek" className="inline-flex min-h-11 items-center hover:text-navy">
                  Proyek
                </Link>
                <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                  /
                </span>
                <Link
                  href={`/proyek/${project.code}`}
                  className="inline-flex min-h-11 items-center font-semibold text-navy hover:underline"
                >
                  {project.code}
                </Link>
                <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                  /
                </span>
                <span aria-current="page" className="font-semibold text-navy">Draf LAPOR!</span>
              </nav>

              <Link
                href={`/proyek/${project.code}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-[#F4F7F5] px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA]"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Kembali ke detail {project.code}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge badge={project.badge} compact />
              {project.anomalies.slice(0, 2).map((signal) => (
                <SignalChip
                  key={`${signal.kind}-${signal.relatedCode ?? ""}`}
                  signal={signal}
                />
              ))}
            </div>
          </div>

          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-navy md:text-5xl">
            Draf Pengaduan
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted md:text-base">
            <strong className="text-navy">{project.title}</strong> · TA {project.fiscalYear}
          </p>
          {practice && <p role="note" className="mt-4 border-l-4 border-status-amber bg-status-amber-bg p-3 text-sm font-semibold">Latihan dengan data contoh. Jangan kirim draf ini ke kanal pengaduan resmi.</p>}
        </div>

        <section className="rounded-[24px] border border-[#E4EAE6] bg-white px-5 py-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] sm:px-8 sm:py-7">
          <p className="mb-2 text-xs font-bold text-field-green-dark tabular">
            {practice ? "Draf latihan" : "SP4N-LAPOR!"} · {project.code}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECE8] pb-3">
            <label
              htmlFor="lapor-draft-textarea"
              className="text-base font-bold text-navy"
            >
              Isi draf
            </label>
            <span className="text-xs font-medium text-muted tabular">
              {draft.length.toLocaleString("id-ID")} karakter
            </span>
          </div>

          {stale && (
            <div role="alert" className="my-3 rounded-xl bg-status-amber-bg p-4 text-sm leading-relaxed text-navy">
              <strong>Periksa kembali draf tersimpan.</strong> Sumber laporan berubah atau belum dapat dicocokkan.
              Suntingan Anda tetap ada. Bandingkan dengan data proyek sebelum menyalin.
              <details className="mt-2">
                <summary className="cursor-pointer py-2 font-semibold">Ringkasan saat halaman dibuka</summary>
                <p className="whitespace-pre-wrap break-words">{initialDraft}</p>
              </details>
              <button type="button" className="min-h-11 font-semibold underline" onClick={() => {
                persistDraft(draft, false);
                setStale(false);
                setCopyError(null);
              }}>Saya sudah memeriksa draf</button>
            </div>
          )}
          <textarea
            readOnly={checking}
            id="lapor-draft-textarea"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            rows={11}
            className="mt-4 w-full resize-y rounded-[20px] border border-[#E2E8E4] bg-[#F4F7F5] p-4 text-base leading-relaxed text-navy tabular focus-visible:outline-field-green-dark sm:p-5"
          />

          {aiEnabled && !stale && !checking && <WritingHelp kind="draft" project={project} value={draft} original={initialDraft} change={handleDraftChange} />}

          {copyError ? (
            <p className="mt-2 text-xs font-medium text-status-red">
              {copyError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#E6ECE8] pt-4">
            <button
              type="button"
              disabled={checking || stale}
              onClick={handleCopy}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors ${
                copied
                  ? "bg-[#2F6E38] hover:bg-[#256B28]"
                  : "bg-[#0B1F3B] hover:bg-[#173052]"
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
              disabled={checking || stale}
              onClick={handleDownloadTxt}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA]"
            >
              <Download size={14} aria-hidden="true" />
              <span>
                {downloaded ? "Terunduh (.txt)" : "Unduh .txt"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA]"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset draf</span>
            </button>

            {undoDraft !== null ? (
              <button
                type="button"
                onClick={handleUndoReset}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-4 text-xs font-semibold text-[#256B28] transition-colors hover:bg-[#DCE8DA]"
              >
                <Undo2 size={14} aria-hidden="true" />
                <span>Pulihkan suntingan</span>
              </button>
            ) : null}

            {!practice && !stale && <a
              href="https://www.lapor.go.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-5 text-sm font-semibold text-[#256B28] transition-colors hover:bg-[#DCE8DA] sm:ml-auto"
            >
              <span>Buka SP4N-LAPOR! di tab baru</span>
              <ExternalLink size={15} aria-hidden="true" />
            </a>}
          </div>
        </section>

        {!practice && isLocalOrigin && draftStillHasLocalUrl ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[20px] border border-[#EAD39C] bg-[#FDF3D7] px-4 py-3 text-xs text-navy"
          >
            <AlertTriangle
              size={15}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-[#92540C]"
            />
            <p className="leading-relaxed">
              Tautan bukti memakai alamat lokal. Ganti dengan URL publik sebelum mengirim draf.
            </p>
          </div>
        ) : null}

        {project.badge !== "perlu_tindak_lanjut" ? (
          <div className="rounded-[20px] border border-[#DCE8DA] bg-[#EBF3EA] p-4 text-sm text-navy">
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
          <section className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] md:p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-navy">
              Ringkasan Bukti yang Disertakan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Komponen data yang otomatis dirangkum ke dalam draf pengaduan di atas.
            </p>

            <ul className="mt-4 divide-y divide-[#E6ECE8]">
              {evidenceItems.map((item) => (
                <li key={item.label} className="py-3 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EBF3EA] text-field-green-dark">
                      <Check size={13} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-navy">
                        {item.label}
                      </p>
                      <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-xs leading-relaxed text-muted tabular">
                        {item.value}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 shadow-[0_8px_24px_rgba(11,31,59,0.04)] md:p-6 lg:col-span-5">
            <h2 className="text-base font-bold text-navy">
              {practice ? "Periksa draf latihan" : "Cara mengirim draf"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {practice ? "Draf ini hanya untuk simulasi." : "Draf belum dikirim. Lengkapi formulir di layanan pengaduan resmi."}
            </p>
            <ol className="mt-4 space-y-3">
              {submissionSteps.map((text, index) => (
                <li key={text} className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EBF3EA] text-xs font-bold text-[#256B28] tabular">
                    {index + 1}
                  </span>
                  <p className="pt-0.5 text-xs leading-relaxed text-navy/90">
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
