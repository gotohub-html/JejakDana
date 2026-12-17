import { projectGeofence, offsetCoordinatesMeters } from "@/lib/geo";
import {
  type CitizenVerification,
  type ComputedProject,
  type MismatchReason,
  type PhysicalState,
} from "@/lib/types";

export type WizardStep = 1 | 2 | 3 | 4;

export type DemoScenario =
  | "normal"
  | "s1_denied"
  | "s2_weak_gps"
  | "s3_outside"
  | "s5_rate_limit"
  | "s6_no_camera"
  | "live_gps";

export interface GeoSnapshot {
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
}

// Satu laporan menyimpan satu lokasi. Gunakan jarak terjauh dan akurasi terburuk dari kedua foto.
export function evidenceLocation(wide: GeoSnapshot, detail: GeoSnapshot): GeoSnapshot {
  const useWide = wide.withinGeofence === detail.withinGeofence
    ? wide.distanceM > detail.distanceM
    : !wide.withinGeofence;
  const farther = useWide ? wide : detail;
  return { ...farther, gpsAccuracyM: Math.max(wide.gpsAccuracyM, detail.gpsAccuracyM) };
}

export interface SubmittedResult {
  readonly verification: CitizenVerification;
  readonly project: ComputedProject;
}

export const SCENARIO_OPTIONS: readonly {
  readonly id: Exclude<DemoScenario, "live_gps">;
  readonly label: string;
  readonly shortTag: string;
}[] = [
  {
    id: "normal",
    label: "Normal: Di lokasi (18 m, akurasi 9 m)",
    shortTag: "GPS Simulasi 18 m",
  },
  {
    id: "s1_denied",
    label: "Izin lokasi ditolak",
    shortTag: "Izin GPS Ditolak",
  },
  {
    id: "s2_weak_gps",
    label: "Sinyal GPS lemah (±140 m)",
    shortTag: "GPS Lemah ±140 m",
  },
  {
    id: "s3_outside",
    label: "Di luar radius proyek (210 m)",
    shortTag: "Luar Radius 210 m",
  },
  {
    id: "s5_rate_limit",
    label: "Batas 5 laporan per jam",
    shortTag: "Simulasi Batas Jam",
  },
  {
    id: "s6_no_camera",
    label: "Kamera tidak tersedia",
    shortTag: "Tanpa Kamera",
  },
];

export const PHYSICAL_STATE_OPTIONS: readonly {
  readonly value: PhysicalState;
  readonly title: string;
  readonly hint: string;
}[] = [
  {
    value: "belum_ada",
    title: "Belum ada pekerjaan",
    hint: "Tidak ditemukan bahan bangunan, galian, atau aktivitas proyek di titik lokasi.",
  },
  {
    value: "masih_dikerjakan",
    title: "Masih dikerjakan",
    hint: "Pekerjaan fisik sedang berjalan atau baru sebagian selesai di lapangan.",
  },
  {
    value: "sudah_selesai",
    title: "Sudah selesai",
    hint: "Pekerjaan fisik di titik lokasi tampak rampung dan dapat digunakan warga.",
  },
];

export const MISMATCH_OPTIONS: readonly {
  readonly value: MismatchReason;
  readonly label: string;
}[] = [
  { value: "belum_dikerjakan", label: "Belum dikerjakan di lapangan" },
  {
    value: "progres_lebih_rendah",
    label: "Progres lapangan lebih rendah dari laporan",
  },
  { value: "lokasi_berbeda", label: "Lokasi fisik berbeda dengan peta" },
  { value: "kualitas_kurang_baik", label: "Kualitas pekerjaan kurang baik" },
];

export function buildScenarioGeo(
  project: ComputedProject,
  scenario: Exclude<DemoScenario, "live_gps">,
): GeoSnapshot {
  if (scenario === "s3_outside") {
    const offset = offsetCoordinatesMeters(project.lat, project.lng, 149, 148);
    const check = projectGeofence(offset.lat, offset.lng, project);
    return {
      lat: offset.lat,
      lng: offset.lng,
      gpsAccuracyM: 12,
      distanceM: check.distanceM,
      withinGeofence: check.withinGeofence,
    };
  }

  const offset = offsetCoordinatesMeters(project.lat, project.lng, 0, 18);
  const check = projectGeofence(offset.lat, offset.lng, project);
  return {
    lat: offset.lat,
    lng: offset.lng,
    gpsAccuracyM: scenario === "s2_weak_gps" ? 140 : 9,
    distanceM: check.distanceM,
    withinGeofence: check.withinGeofence,
  };
}

