import Image from "next/image";
import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useMemo } from "react";
import { DEMO_TOOLS_ENABLED } from "@/lib/demo-tools";
import { formatCoordPair } from "@/lib/geo";
import {
  GEOFENCE_RADIUS_M,
  LOW_GPS_ACCURACY_M,
  MIN_ACCOUNT_AGE_DAYS,
  type ComputedProject,
  type DemoUser,
} from "@/lib/types";
import type { GeoSnapshot } from "./wizard-options";

interface LangkahLokasiProps {
  readonly project: ComputedProject;
  readonly user: DemoUser | null;
  readonly activeGeo: GeoSnapshot;
  readonly geoLoading: boolean;
  readonly geoMessage: string | null;
  readonly isGeoPending: boolean;
  readonly isLocationDenied: boolean;
  readonly isLowAccuracy: boolean;
  readonly isOutsideRadius: boolean;
  readonly isNewAccount: boolean;
  readonly onRequestGps: () => void;
  readonly onSimulateInside: () => void;
  readonly onContinue: () => void;
}

export function LangkahLokasi({
  project,
  user,
  activeGeo,
  geoLoading,
  geoMessage,
  isGeoPending,
  isLocationDenied,
  isLowAccuracy,
  isOutsideRadius,
  isNewAccount,
  onRequestGps,
  onSimulateInside,
  onContinue,
}: LangkahLokasiProps) {
  const citizenMarkerStyle = useMemo(() => {
    if (isOutsideRadius) {
      return { left: "82%", top: "24%" };
    }
    if (isLowAccuracy) {
      return { left: "66%", top: "38%" };
    }
    return { left: "68%", top: "32%" };
  }, [isLowAccuracy, isOutsideRadius]);

  return (
    <section className="mt-3 rounded-lg border border-line bg-white p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D5D5CD] pb-3.5">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-navy md:text-xl">
            Cek radius lokasi proyek
          </h2>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            Sistem mengecek jarak posisi Anda ke titik rencana proyek (syarat kuorum radius {GEOFENCE_RADIUS_M} m). Riwayat perjalanan Anda tidak disimpan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={geoLoading}
            onClick={onRequestGps}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 text-sm font-semibold text-navy hover:bg-[#EAEAE3] disabled:opacity-60"
          >
            <LocateFixed size={13} aria-hidden="true" />
            <span>{geoLoading ? "Mengunci GPS..." : "Baca GPS Asli"}</span>
          </button>
          <span className="rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 py-1.5 text-xs font-semibold text-navy tabular">
            Batas kuorum {GEOFENCE_RADIUS_M} m
          </span>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-[#D5D5CD] bg-canvas">
        <div className="relative h-[210px] w-full sm:h-[235px]">
          <Image
            src="/images/map-village.webp"
            alt={`Peta lokasi proyek ${project.title}`}
            fill
            priority
            sizes="(min-width: 1024px) 900px, 100vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#0B1F3B]/20"
          />

          <div
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-surface bg-[#4E9A47]/15"
          />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="flex flex-col items-center">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-navy text-xs font-bold text-white shadow-sm">
                P
              </span>
              <span className="mt-1 whitespace-nowrap rounded-[4px] bg-navy/90 px-2 py-0.5 text-[11px] font-semibold text-white tabular">
                Titik {project.code} (radius {GEOFENCE_RADIUS_M} m)
              </span>
            </div>
          </div>

          {!isLocationDenied && !isGeoPending ? (
            <div
              style={citizenMarkerStyle}
              className="absolute -translate-x-1/2 -translate-y-1/2"
            >
              {isLowAccuracy ? (
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#EAD39C] bg-[#FDF3D7]/45"
                />
              ) : null}
              <div className="relative flex flex-col items-center">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full border-2 border-white shadow-sm ${
                    isOutsideRadius
                      ? "bg-status-amber"
                      : isLowAccuracy
                        ? "bg-status-amber"
                        : "bg-field-green"
                  }`}
                />
                <span className="mt-1 whitespace-nowrap rounded-[4px] bg-white/95 px-2 py-0.5 text-[11px] font-bold text-navy shadow-sm tabular">
                  Posisi Anda ({activeGeo.distanceM} m)
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#D5D5CD] bg-canvas p-3.5 text-xs sm:grid-cols-4">
          <div>
            <p className="text-muted">Jarak ke titik</p>
            <p className="mt-0.5 text-sm font-bold text-navy tabular">
              {isLocationDenied || isGeoPending
                ? "Belum terbaca"
                : `${activeGeo.distanceM} m`}
            </p>
          </div>
          <div>
            <p className="text-muted">Akurasi GPS</p>
            <p className="mt-0.5 text-sm font-bold text-navy tabular">
              {isLocationDenied || isGeoPending
                ? "Belum terbaca"
                : `±${activeGeo.gpsAccuracyM} m`}
            </p>
          </div>
          <div>
            <p className="text-muted">Syarat radius</p>
            <p className="mt-0.5 text-sm font-bold text-navy tabular">
              Maks. {GEOFENCE_RADIUS_M} m
            </p>
          </div>
          <div>
            <p className="text-muted">Koordinat proyek</p>
            <p className="mt-0.5 text-sm font-semibold text-navy tabular">
              {formatCoordPair(project.lat, project.lng)}
            </p>
          </div>
        </div>
      </div>

      {isLocationDenied ? (
        <div className="mt-4 rounded-xl border border-[#F1C1C1] bg-status-red-bg p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert
              size={20}
              className="mt-0.5 shrink-0 text-status-red"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-status-red">
                Izin lokasi belum diaktifkan
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-navy">
                JejakDana memerlukan lokasi sekali saat pengecekan untuk menghitung jarak Anda dari proyek. Koordinat hanya dipakai untuk pengecekan jarak dan tidak melacak riwayat perjalanan Anda.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Coba izin lokasi ulang</span>
                </button>
                {DEMO_TOOLS_ENABLED ? (
                <button
                  type="button"
                  onClick={onSimulateInside}
                  className="rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2.5 text-xs font-semibold text-navy hover:bg-canvas"
                >
                  Kembali ke simulasi di lokasi
                </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isLowAccuracy ? (
        <div className="mt-4 rounded-xl border border-[#EAD39C] bg-status-amber-bg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={20}
              className="mt-0.5 shrink-0 text-status-amber"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-status-amber">
                Sinyal GPS lemah (akurasi ±{activeGeo.gpsAccuracyM} m)
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-navy">
                Akurasi GPS di atas batas {LOW_GPS_ACCURACY_M} m. Anda tetap dapat melanjutkan untuk mengirim catatan dan foto lapangan, namun laporan ini tidak dihitung ke kuorum status merah.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onContinue}
                  className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  Lanjut dengan akurasi rendah
                </button>
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2.5 text-xs font-semibold text-navy hover:bg-canvas"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Coba kunci ulang GPS</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {!isLowAccuracy && isOutsideRadius ? (
        <div className="mt-4 rounded-xl border border-[#EAD39C] bg-status-amber-bg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={20}
              className="mt-0.5 shrink-0 text-status-amber"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-status-amber">
                Posisi Anda berjarak {activeGeo.distanceM} m di luar radius {GEOFENCE_RADIUS_M} m
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-navy">
                Anda berada di luar area geofence {GEOFENCE_RADIUS_M} m dari titik proyek. Laporan tetap dapat dikirim sebagai catatan warga luar radius, tetapi tidak dihitung ke kuorum status merah.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onContinue}
                  className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  Lanjut sebagai catatan luar radius
                </button>
                {DEMO_TOOLS_ENABLED ? (
                <button
                  type="button"
                  onClick={onSimulateInside}
                  className="rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2.5 text-xs font-semibold text-navy hover:bg-canvas"
                >
                  Uji simulasi dalam radius 18 m
                </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isGeoPending ? (
        <div className="mt-4 rounded-xl border border-[#D5D5CD] bg-canvas p-4">
          <h3 className="text-base font-bold text-navy">Baca lokasi HP kamu dulu</h3>
          <p className="mt-1 text-sm leading-relaxed text-navy">
            Berdirilah di dekat lokasi proyek, lalu izinkan peramban membaca lokasi sekali. Jarak ke titik proyek dihitung dari sini.
          </p>
          {geoMessage ? (
            <p role="status" className="mt-2 text-sm font-medium text-status-red">
              {geoMessage}
            </p>
          ) : null}
          <button
            type="button"
            disabled={geoLoading}
            onClick={onRequestGps}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-[8px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy-soft disabled:opacity-60"
          >
            <LocateFixed size={16} aria-hidden="true" />
            <span>{geoLoading ? "Membaca lokasi..." : "Baca lokasi saya"}</span>
          </button>
        </div>
      ) : null}

      {!isGeoPending && !isLocationDenied && !isLowAccuracy && !isOutsideRadius ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 rounded-[8px] border border-sage-border bg-sage px-4 py-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-field-green-dark"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-bold text-navy">
                  Lokasi terkonfirmasi di dalam radius {GEOFENCE_RADIUS_M} m
                </h3>
                <p className="mt-0.5 text-xs text-field-green-dark tabular">
                  Jarak {activeGeo.distanceM} m dari titik proyek, akurasi GPS ±{activeGeo.gpsAccuracyM} m.
                  {user === null
                    ? " Masuk sebagai warga agar usia akun dicek untuk kuorum."
                    : isNewAccount
                      ? ` Akun berusia ${user.accountAgeDays} hari (< ${MIN_ACCOUNT_AGE_DAYS} hari): laporan tetap terbit, belum dihitung ke kuorum merah.`
                      : ` Usia akun ${user.accountAgeDays} hari (memenuhi syarat kuorum).`}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="shrink-0 rounded-[8px] bg-field-green-dark px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy"
          >
            Lanjut ke kamera lapangan
          </button>
        </div>
      ) : null}
    </section>
  );
}
