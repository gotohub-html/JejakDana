"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildLaporDraft } from "@/lib/anomaly";
import {
  formatCompactMillion,
  type ComputedProject,
} from "@/lib/types";
import { SignalChip, StatusBadge } from "./StatusBadge";

interface LaporClientProps {
  readonly project: ComputedProject;
  readonly origin: string;
}

export function LaporClient({ project, origin }: LaporClientProps) {
  const initialDraft = buildLaporDraft(project, origin);
  const [draft, setDraft] = useState<string>(initialDraft);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const isLocalOrigin =
    origin.includes("localhost") || origin.includes("127.0.0.1");
  const draftStillHasLocalUrl =
    draft.includes("http://localhost") ||
    draft.includes("https://localhost") ||
    draft.includes("127.0.0.1");

  async function handleCopy() {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(draft);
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

  function handleDownloadTxt() {
    const blob = new Blob([draft], { type: "text/plain;charset=utf-8" });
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
    setDraft(initialDraft);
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
      label: "Verifikasi warga valid dalam radius 50 m",
      value: `${project.validMismatchCount} dari ${project.totalPublishedVerifications} verifikasi menyatakan tidak sesuai`,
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

  const submissionSteps = [
    "Salin atau unduh draf di atas.",
    "Buka lapor.go.id, pilih klasifikasi Pengaduan, lalu tempel teks draf.",
    "Lampirkan foto bukti dari halaman proyek atau unduhan warga.",
  ] as const;

  return (
    <div className="w-full space-y-6 px-5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
      {/* Header & Breadcrumb Card */}
      <div className="rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <nav
              aria-label="Navigasi draf laporan"
              className="flex flex-wrap items-center text-xs font-medium text-muted tabular"
            >
              <Link href="/" className="hover:text-navy">
                Beranda
              </Link>
              <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                /
              </span>
              <Link href="/#daftar-proyek" className="hover:text-navy">
                Proyek
              </Link>
              <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                /
              </span>
              <Link
                href={`/proyek/${project.code}`}
                className="font-semibold text-navy hover:underline"
              >
                {project.code}
              </Link>
              <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
                /
              </span>
              <span className="font-semibold text-navy">Draf LAPOR!</span>
            </nav>

            <Link
              href={`/proyek/${project.code}`}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 py-1.5 text-xs font-semibold text-navy transition-colors hover:bg-[#EAEAE3]"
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

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-navy md:text-3xl">
          Siapkan Draf Pengaduan SP4N-LAPOR!
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted md:text-base">
          Draf di bawah disusun otomatis dari data anggaran, bukti progres
          lapangan, dan verifikasi warga untuk proyek{" "}
          <span className="font-semibold text-navy">{project.title}</span>.
          Anda dapat menyunting isinya sebelum menyalin atau mengunduhnya untuk
          dikirim ke kanal pengaduan resmi.
        </p>

        {project.badge !== "perlu_tindak_lanjut" ? (
          <div className="mt-4 rounded-xl border border-sage-border bg-sage p-4 text-sm text-navy">
            <p className="font-semibold text-field-green-dark">
              Informasi status proyek saat ini
            </p>
            <p className="mt-1 leading-relaxed text-muted">
              Proyek ini belum berstatus merah. Draf pengaduan LAPOR! tetap
              tersedia untuk disiapkan lebih awal, sementara status merah aktif
              setelah minimal 3 akun berbeda berusia 7 hari atau lebih
              mengonfirmasi ketidaksesuaian di dalam radius 50 meter.
            </p>
          </div>
        ) : null}
      </div>

      {/* 2-Column Balanced Layout */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Editable Draft + Localhost Warning + Compact Evidence Summary */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="lapor-draft-textarea"
                className="text-base font-bold text-navy"
              >
                Isi Draf Pengaduan (Dapat Disunting)
              </label>
              <span className="text-xs font-medium text-muted tabular">
                {draft.length.toLocaleString("id-ID")} karakter
              </span>
            </div>

            {isLocalOrigin && draftStillHasLocalUrl ? (
              <div
                role="status"
                className="mt-3 flex items-start gap-2.5 rounded-[8px] border border-[#EAD39C] bg-[#FDF3D7] px-3.5 py-2.5 text-xs text-navy"
              >
                <AlertTriangle
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[#92540C]"
                />
                <p className="leading-relaxed">
                  Tautan bukti pada bagian bawah draf masih memakai alamat lokal (
                  <span className="font-semibold">{origin}</span>). Saat aplikasi sudah terpasang di domain publik, ganti dengan URL publik agar petugas SP4N-LAPOR! dapat membukanya.
                </p>
              </div>
            ) : null}

            <textarea
              id="lapor-draft-textarea"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={18}
              className="mt-3 w-full rounded-[8px] border border-[#D5D5CD] bg-canvas p-4 text-sm leading-relaxed text-navy tabular focus:border-field-green focus:outline-none"
            />

            {copyError ? (
              <p className="mt-2 text-xs font-medium text-status-red">
                {copyError}
              </p>
            ) : null}
          </section>

          {/* Compact Evidence Summary */}
          <section className="rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-6">
            <h2 className="text-base font-bold text-navy">
              Ringkasan Bukti yang Disertakan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Komponen data yang otomatis dirangkum ke dalam draf pengaduan di atas.
            </p>

            <ul className="mt-4 divide-y divide-[#D5D5CD]">
              {evidenceItems.map((item) => (
                <li key={item.label} className="py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-sage text-field-green-dark">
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
        </div>

        {/* Right Column: Sticky Action & Submission Guide Card */}
        <aside className="lg:sticky lg:top-24 lg:col-span-5">
          <section className="rounded-xl border border-[#CEDECA] bg-white p-5 shadow-[0_8px_24px_rgba(11,31,59,0.05)] md:p-6">
            <h2 className="text-base font-bold text-navy">
              Kirim ke SP4N-LAPOR!
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Salin atau unduh berkas draf, lalu tempelkan pada formulir pengaduan resmi pemerintah.
            </p>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className={`flex w-full items-center justify-center gap-2 rounded-[8px] px-4 py-3 text-sm font-semibold text-white transition-colors ${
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

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 py-2.5 text-xs font-semibold text-navy transition-colors hover:bg-[#EEF3EC]"
                >
                  <Download size={14} aria-hidden="true" />
                  <span>
                    {downloaded ? "Terunduh (.txt)" : "Unduh berkas .txt"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 py-2.5 text-xs font-semibold text-navy transition-colors hover:bg-[#EAEAE3]"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset draf</span>
                </button>
              </div>

              <a
                href="https://www.lapor.go.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-[8px] border border-sage-border bg-[#EEF3EC] px-4 py-2.5 text-sm font-semibold text-[#2F6E38] transition-colors hover:bg-[#DFE9DB]"
              >
                <span>Buka situs resmi lapor.go.id</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            </div>

            <div className="mt-6 border-t border-[#D5D5CD] pt-5">
              <h3 className="text-xs font-bold tracking-wide text-navy">
                3 Langkah Cara Kirim ke SP4N-LAPOR!
              </h3>
              <ol className="mt-3 space-y-3">
                {submissionSteps.map((text, index) => (
                  <li key={text} className="flex items-start gap-3">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF3EC] text-xs font-bold text-[#2F6E38] tabular">
                      {index + 1}
                    </span>
                    <p className="pt-0.5 text-xs leading-relaxed text-navy/90">
                      {text}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
