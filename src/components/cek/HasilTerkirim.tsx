import { peerLabels, volumeText } from "@/lib/work-progress";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import {
  GEOFENCE_RADIUS_M,
  LOW_GPS_ACCURACY_M,
  MIN_ACCOUNT_AGE_DAYS,
  RED_FLAG_QUORUM,
  formatMismatchReason,
  formatPhysicalState,
  type ComputedProject,
  type PublicCitizenVerification,
} from "@/lib/types";
import { StatusBadge } from "../StatusBadge";
import type { SubmittedResult } from "./wizard-options";

interface HasilTerkirimProps {
  readonly project: ComputedProject;
  readonly result: SubmittedResult;
  readonly publicRecord: PublicCitizenVerification | null;
}

export function HasilTerkirim({ project, result, publicRecord }: HasilTerkirimProps) {
  const submittedResult = result;
  const submittedPublicRecord = publicRecord;
  const review = result.project.findings.find(f => f.checkIds?.includes(result.verification.id));
  return (
    <section className="mt-5 rounded-[28px] border border-line bg-white p-5 shadow-[0_14px_40px_rgba(11,31,59,0.05)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-soft pb-5">
        <div className="flex items-start gap-3">
          <CheckCircle2
            size={24}
            className="mt-0.5 shrink-0 text-field-green-dark"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-xl font-bold tracking-tight text-navy">
              {result.verification.peerVerdict ? "Hasil cek ulang berhasil dikirim" : "Verifikasi lapangan berhasil dikirim"}
            </h2>
            {project.villageInfo?.isDemo && (
              <p className="mt-2 text-sm font-semibold text-status-amber">Simulasi tersimpan di desa contoh.</p>
            )}
            <p className="mt-1 text-sm text-muted tabular">
              Tercatat pada {submittedResult.verification.createdAtLabel}{" "}
              pada jarak {submittedResult.verification.distanceM} m dari
              {project.route ? "ruas" : "titik"} {project.code}.
            </p>
          </div>
        </div>
        <StatusBadge badge={submittedResult.project.badge} />
      </div>

      <div className="mt-5 rounded-[20px] border border-sage-deep bg-sage p-4 sm:p-5 text-sm text-navy">
        <p className="font-bold">Dampak terhadap status proyek</p>
        <p className="mt-1 leading-relaxed">
          {review ? (review.status === "selesai" ? "Temuan selesai setelah cek ulang warga. Riwayatnya tetap tersedia." : "Hasil cek perbaikan tercatat. " + (review.reviewHint || review.confirmations + " dari 3 konfirmasi terkumpul."))
            : submittedPublicRecord?.countedForRedBadge
            ? `Laporan Anda dihitung pada putaran ini. Ada ${submittedResult.project.validMismatchCount} laporan tidak sesuai yang memenuhi syarat. Temuan dibuka saat jumlahnya mencapai ${RED_FLAG_QUORUM}.`
            : !submittedResult.verification.withinGeofence
              ? `Laporan terbit sebagai catatan di luar radius ${GEOFENCE_RADIUS_M} m sehingga tidak dihitung untuk status merah. Jarak yang tampil dibulatkan.`
              : submittedResult.verification.lowAccuracy
                ? `Laporan diterbitkan sebagai catatan akurasi GPS rendah (±${submittedResult.verification.gpsAccuracyM} m melebihi batas ${LOW_GPS_ACCURACY_M} m), sehingga tidak dihitung ke kuorum status merah.`
                : submittedResult.verification.accountAgeDays <
                    MIN_ACCOUNT_AGE_DAYS
                  ? `Laporan diterbitkan untuk transparansi, namun akun berusia ${submittedResult.verification.accountAgeDays} hari (kurang dari ${MIN_ACCOUNT_AGE_DAYS} hari) sehingga tidak dihitung ke kuorum status merah.`
                  : submittedResult.verification.verdict === "tidak_sesuai"
                    ? "Laporan tidak sesuai tercatat. Periksa status terbaru di halaman proyek."
                    : project.latestProgressPct === null
                      ? "Anda menilai pekerjaan sesuai rencana. Desa belum melaporkan progres fisik."
                      : "Anda menilai kondisi fisik di lapangan sesuai dengan laporan desa."}
        </p>
        {submittedResult.project.findings.length > 0 && (
          <Link href={"/proyek/" + project.code + "#tindak-lanjut"}
            className="mt-1 inline-flex min-h-11 items-center font-semibold text-navy underline underline-offset-4">
            Lihat riwayat tindak lanjut
          </Link>
        )}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-12">
        <div className="overflow-hidden rounded-[20px] border border-line-soft bg-surface md:col-span-5">
          <img
            src={submittedResult.verification.photoUrl}
            alt={`Foto bukti lapangan ${project.code}`}
            className="h-48 w-full object-cover"
          />
        </div>

        <div className="space-y-3 rounded-[20px] border border-line-soft bg-surface p-4 text-sm md:col-span-7">
          <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
            <span className="text-muted">Kondisi fisik</span>
            <span className="font-semibold text-navy">
              {formatPhysicalState(
                submittedResult.verification.physicalState,
              )}
            </span>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
            <span className="text-muted">Penilaian atas laporan desa</span>
            <span className="font-semibold text-navy">
              {submittedResult.verification.verdict === "sesuai"
                ? "Sesuai dengan laporan"
                : "Tidak sesuai dengan laporan"}
            </span>
          </div>
          {result.verification.observedVolume !== undefined && project.targetUnit && (
            <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
              <span className="text-muted">Volume yang terlihat</span>
              <strong>{volumeText(result.verification.observedVolume, project.targetUnit)}</strong>
            </div>
          )}
          {result.verification.peerVerdict && (
            <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
              <span className="text-muted">Cek ulang temuan warga</span>
              <strong>{peerLabels[result.verification.peerVerdict]}</strong>
            </div>
          )}
          {submittedResult.verification.mismatchReason ? (
            <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
              <span className="text-muted">Alasan</span>
              <span className="font-semibold text-navy">
                {formatMismatchReason(
                  submittedResult.verification.mismatchReason,
                )}
              </span>
            </div>
          ) : null}
          <div className="flex flex-wrap justify-between gap-2 border-b border-line pb-2.5">
            <span className="text-muted">Jarak dan akurasi</span>
            <span className="font-semibold text-navy tabular">
              {submittedResult.verification.distanceM} m (GPS ±
              {submittedResult.verification.gpsAccuracyM} m)
            </span>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <span className="text-muted">Waktu pencatatan</span>
            <span className="font-semibold text-navy tabular">
              {submittedResult.verification.createdAtLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
        <Link
          href={`/proyek/${project.code}#temuan-${result.verification.id}`}
          className="inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Lihat laporan Anda di halaman proyek
        </Link>

        <Link
          href={`/proyek/${project.code}/lapor`}
          className={`inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold transition-colors ${
            submittedResult.project.badge === "perlu_tindak_lanjut"
              ? "border-status-red-border bg-status-red-bg text-status-red hover:bg-status-red-bg-hover"
              : "border-line-strong bg-surface text-navy hover:bg-sage"
          }`}
        >
          Buat draf SP4N-LAPOR!
        </Link>

        <Link
          href="/#daftar-proyek"
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-surface"
        >
          Cek proyek lain
        </Link>
      </div>
    </section>
  );
}
