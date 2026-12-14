import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { ProjectLocationMap } from "@/components/ProjectLocationMap";
import { DEMO_TOOLS_ENABLED as demoConfigured } from "@/lib/demo-tools";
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
  readonly simulated: boolean;
  readonly project: ComputedProject;
  readonly user: DemoUser | null;
  readonly activeGeo: GeoSnapshot;
  readonly geoLoading: boolean;
  readonly geoMessage: string | null;
  readonly isGeoPending: boolean;
  readonly isLocationDenied: boolean;
  readonly requireAccurateLocation?: boolean;
  readonly isLowAccuracy: boolean;
  readonly isOutsideRadius: boolean;
  readonly isNewAccount: boolean;
  readonly onRequestGps: () => void;
  readonly onSimulateInside: () => void;
  readonly onContinue: () => void;
}

export function LangkahLokasi({
  simulated,
  project,
  user,
  activeGeo,
  geoLoading,
  geoMessage,
  isGeoPending,
  isLocationDenied,
  requireAccurateLocation,
  isLowAccuracy,
  isOutsideRadius,
  isNewAccount,
  onRequestGps,
  onSimulateInside,
  onContinue,
}: LangkahLokasiProps) {
  const DEMO_TOOLS_ENABLED = demoConfigured && project.villageInfo?.isDemo === true;
  const ready = !isGeoPending && !isLocationDenied && !isLowAccuracy && !isOutsideRadius;
  return (
    <section className="mt-5 rounded-[28px] border border-[#E4EAE6] bg-white p-5 shadow-[0_14px_40px_rgba(11,31,59,0.05)] sm:p-8">
      <div className="border-b border-[#E6ECE8] pb-4">
        <h2 className="text-lg font-bold tracking-tight text-navy md:text-xl">
          Periksa lokasi Anda
        </h2>
        <p className="mt-1 text-xs text-muted sm:text-sm">
          Jarak dihitung dari {project.route ? "bagian ruas terdekat" : "titik proyek"} dengan batas {GEOFENCE_RADIUS_M} m. {project.routeDemo && "Jalur ini simulasi 600 m."} Riwayat perjalanan Anda tidak disimpan.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {ready && <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <strong className="text-sm text-field-green-dark">
              {simulated ? "Simulasi lokasi" : "Dalam radius"} · {activeGeo.distanceM} m
            </strong>
            <button type="button" onClick={onContinue} disabled={geoLoading} className="jd-primary">Lanjut ke kamera</button>
          </div>}
          <button
            type="button"
            disabled={geoLoading}
            onClick={onRequestGps}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
          >
            <LocateFixed size={16} aria-hidden="true" />
            <span>{geoLoading ? "Mengunci GPS..." : "Gunakan lokasi saya"}</span>
          </button>
          <span className="inline-flex min-h-11 items-center rounded-full border border-[#E6ECE8] bg-[#F4F7F5] px-4 text-xs font-semibold text-navy tabular">
            Batas kuorum {GEOFENCE_RADIUS_M} m
          </span>
        </div>
        {isGeoPending && geoMessage ? (
          <p role="status" className="mt-2.5 text-sm font-medium text-status-red">
            {geoMessage}
          </p>
        ) : null}
      </div>

      <div className="mt-4 overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5]">
        <ProjectLocationMap
          route={project.route}
          projectLat={project.lat}
          projectLng={project.lng}
          projectCode={project.code}
          projectTitle={project.title}
          pinColorHex="#0B1F3B"
          radiusM={GEOFENCE_RADIUS_M}
          heightClass="h-[240px] sm:h-[270px]"
          userPoint={
            !isLocationDenied && !isGeoPending
              ? {
                  lat: activeGeo.lat,
                  lng: activeGeo.lng,
                  label: `Posisi Anda (${activeGeo.distanceM} m)`,
                  colorHex:
                    isOutsideRadius || isLowAccuracy ? "#D97706" : "#256B28",
                  accuracyRadiusM: isLowAccuracy
                    ? activeGeo.gpsAccuracyM
                    : undefined,
                }
              : null
          }
        />

        <div className="grid grid-cols-2 gap-3 border-t border-[#E6ECE8] bg-[#F4F7F5] p-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-muted">{project.route ? "Jarak ke ruas" : "Jarak ke titik"}</p>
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
            <p className="text-muted">{project.route ? "Awal ruas" : "Koordinat proyek"}</p>
            <p className="mt-0.5 text-sm font-semibold text-navy tabular">
              {formatCoordPair(project.lat, project.lng)}
            </p>
          </div>
        </div>
      </div>

      {isLocationDenied ? (
        <div className="mt-4 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg p-4">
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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Coba izin lokasi ulang</span>
                </button>
                {DEMO_TOOLS_ENABLED ? (
                <button
                  type="button"
                  onClick={onSimulateInside}
                  className="min-h-11 rounded-full border border-[#DCE3DF] bg-white px-5 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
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
        <div className="mt-4 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-4">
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
                {requireAccurateLocation ? "Untuk cek ulang temuan, aktifkan GPS akurat dan pastikan Anda berada dalam radius proyek." : <>Akurasi GPS di atas batas {LOW_GPS_ACCURACY_M} m. Anda tetap dapat melanjutkan untuk mengirim catatan dan foto lapangan, namun laporan ini tidak dihitung ke kuorum status merah.</>}
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                {!requireAccurateLocation && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="min-h-11 rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  Lanjut dengan akurasi rendah
                </button>
                )}
                <button
                  type="button"
                  onClick={onRequestGps}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-5 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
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
        <div className="mt-4 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={20}
              className="mt-0.5 shrink-0 text-status-amber"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-status-amber">
                {activeGeo.distanceM === GEOFENCE_RADIUS_M ? "Sedikit di luar batas" : "Jarak " + activeGeo.distanceM + " m dari proyek"} · Batas {GEOFENCE_RADIUS_M} m
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-navy">
                {requireAccurateLocation ? "Untuk cek ulang temuan, aktifkan GPS akurat dan pastikan Anda berada dalam radius proyek." : <>Anda berada di luar area geofence {GEOFENCE_RADIUS_M} m dari lokasi pekerjaan. Laporan tetap dapat dikirim sebagai catatan warga luar radius, tetapi tidak dihitung ke kuorum status merah.</>}
              </p>
              <div className="mt-3.5 flex flex-wrap gap-3">
                {!requireAccurateLocation && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="min-h-11 rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                >
                  Lanjut sebagai catatan luar radius
                </button>
                )}
                {DEMO_TOOLS_ENABLED ? (
                <button
                  type="button"
                  onClick={onSimulateInside}
                  className="min-h-11 rounded-full border border-[#DCE3DF] bg-white px-5 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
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
        <div className="mt-4 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4 sm:p-5">
          <h3 className="text-sm font-bold text-navy sm:text-base">
            Menunggu pembacaan lokasi perangkat
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
            Berdirilah di dekat lokasi proyek, lalu ketuk tombol <strong className="font-semibold text-navy">Gunakan lokasi saya</strong> di atas untuk menghitung jarak Anda ke lokasi pekerjaan.
          </p>
        </div>
      ) : null}

      {!isGeoPending && !isLocationDenied && !isLowAccuracy && !isOutsideRadius ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 rounded-[20px] border border-[#DCE8DA] bg-[#EBF3EA] px-4 py-3.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-field-green-dark"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-bold text-navy">
                  {simulated ? "Simulasi di dalam radius" : "Lokasi di dalam radius"} {GEOFENCE_RADIUS_M} m
                </h3>
                <p className="mt-0.5 text-xs text-field-green-dark tabular">
                  Jarak {activeGeo.distanceM} m dari {project.route ? "ruas" : "titik proyek"}, akurasi GPS ±{activeGeo.gpsAccuracyM} m.
                  {user === null
                    ? " Masuk sebagai warga agar usia akun dicek untuk kuorum."
                    : isNewAccount
                      ? ` Akun berusia ${user.accountAgeDays} hari (< ${MIN_ACCOUNT_AGE_DAYS} hari): laporan tetap terbit, belum dihitung ke kuorum merah.`
                      : ` Usia akun ${user.accountAgeDays} hari (memenuhi syarat kuorum).`}
                </p>
              </div>
            </div>
          </div>

        </div>
      ) : null}
    </section>
  );
}
