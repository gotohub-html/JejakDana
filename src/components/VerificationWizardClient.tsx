"use client";

import Image from "next/image";
import Link from "next/link";
import { DEMO_TOOLS_ENABLED } from "@/lib/demo-tools";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  FileWarning,
  LocateFixed,
  LogIn,
  MapPin,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  processFieldPhotoFromSource,
  type CapturedFieldPhoto,
} from "@/lib/camera";
import {
  formatCoordPair,
  isWithinGeofence,
  offsetCoordinatesMeters,
} from "@/lib/geo";
import { emitSessionChanged, useSyncedSession } from "@/lib/session-events";
import {
  GEOFENCE_RADIUS_M,
  LOW_GPS_ACCURACY_M,
  MAX_VERIFICATIONS_PER_HOUR,
  MIN_ACCOUNT_AGE_DAYS,
  formatMismatchReason,
  formatPhysicalState,
  type CitizenVerification,
  type CitizenVerdict,
  type ComputedProject,
  type DemoUser,
  type MismatchReason,
  type PhysicalState,
} from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

interface VerificationWizardClientProps {
  readonly project: ComputedProject;
  readonly initialUser: DemoUser | null;
}

type WizardStep = 1 | 2 | 3 | 4;

type DemoScenario =
  | "normal"
  | "s1_denied"
  | "s2_weak_gps"
  | "s3_outside"
  | "s5_rate_limit"
  | "s6_no_camera"
  | "live_gps";

interface GeoSnapshot {
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
}

interface SubmittedResult {
  readonly verification: CitizenVerification;
  readonly project: ComputedProject;
}

const SCENARIO_OPTIONS: readonly {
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

const PHYSICAL_STATE_OPTIONS: readonly {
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

const MISMATCH_OPTIONS: readonly {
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

function buildScenarioGeo(
  project: ComputedProject,
  scenario: Exclude<DemoScenario, "live_gps">,
): GeoSnapshot {
  if (scenario === "s3_outside") {
    const offset = offsetCoordinatesMeters(project.lat, project.lng, 149, 148);
    const check = isWithinGeofence(
      offset.lat,
      offset.lng,
      project.lat,
      project.lng,
    );
    return {
      lat: offset.lat,
      lng: offset.lng,
      gpsAccuracyM: 12,
      distanceM: check.distanceM,
      withinGeofence: check.withinGeofence,
    };
  }

  const offset = offsetCoordinatesMeters(project.lat, project.lng, 12, 13);
  const check = isWithinGeofence(
    offset.lat,
    offset.lng,
    project.lat,
    project.lng,
  );
  return {
    lat: offset.lat,
    lng: offset.lng,
    gpsAccuracyM: scenario === "s2_weak_gps" ? 140 : 9,
    distanceM: check.distanceM,
    withinGeofence: check.withinGeofence,
  };
}

export function VerificationWizardClient({
  project,
  initialUser,
}: VerificationWizardClientProps) {
  const { user, setUser } = useSyncedSession(initialUser);
  const [quickLoginLoading, setQuickLoginLoading] = useState<boolean>(false);
  const [quickLoginError, setQuickLoginError] = useState<string | null>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [scenario, setScenario] = useState<DemoScenario>(
    DEMO_TOOLS_ENABLED ? "normal" : "live_gps",
  );
  const [demoBarOpen, setDemoBarOpen] = useState<boolean>(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);

  const [liveGeo, setLiveGeo] = useState<GeoSnapshot | null>(null);
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [faceBlurEnabled, setFaceBlurEnabled] = useState<boolean>(true);
  const [showTechMeta, setShowTechMeta] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraUnavailableMsg, setCameraUnavailableMsg] = useState<string | null>(
    null,
  );
  const [capturing, setCapturing] = useState<boolean>(false);
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedFieldPhoto | null>(
    null,
  );
  const [detailPhoto, setDetailPhoto] = useState<CapturedFieldPhoto | null>(null);
  const [signPresent, setSignPresent] = useState<boolean | null>(null);
  const [observedVolume, setObservedVolume] = useState<string>("");

  const [physicalState, setPhysicalState] = useState<PhysicalState | null>(null);
  const [verdict, setVerdict] = useState<CitizenVerdict | null>(null);
  const [mismatchReason, setMismatchReason] = useState<MismatchReason | null>(
    null,
  );
  const [note, setNote] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [rateLimitState, setRateLimitState] = useState<{
    readonly active: boolean;
    readonly message: string;
    readonly retrySeconds: number;
  }>({ active: false, message: "", retrySeconds: 0 });
  const [submittedResult, setSubmittedResult] =
    useState<SubmittedResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopWebcamStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      stopWebcamStream();
    };
  }, [stopWebcamStream]);

  useEffect(() => {
    if (!rateLimitState.active || rateLimitState.retrySeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setRateLimitState((prev) => ({
        ...prev,
        retrySeconds: prev.retrySeconds > 0 ? prev.retrySeconds - 1 : 0,
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitState.active, rateLimitState.retrySeconds]);

  const activeGeo: GeoSnapshot = useMemo(() => {
    if (scenario === "live_gps" && liveGeo) {
      return liveGeo;
    }
    const nonLive: Exclude<DemoScenario, "live_gps"> =
      scenario === "live_gps" ? "normal" : scenario;
    return buildScenarioGeo(project, nonLive);
  }, [liveGeo, project, scenario]);

  const isLocationDenied = scenario === "s1_denied";
  // Tanpa alat demo, lokasi wajib dibaca dari GPS HP sebelum bisa lanjut.
  const isGeoPending = scenario === "live_gps" && liveGeo === null;
  const isLowAccuracy =
    !isLocationDenied && !isGeoPending && activeGeo.gpsAccuracyM > LOW_GPS_ACCURACY_M;
  const isOutsideRadius =
    !isLocationDenied && !isGeoPending && !activeGeo.withinGeofence;
  const isCameraUnavailable =
    scenario === "s6_no_camera" || cameraUnavailableMsg !== null;

  const hasUnsavedWork =
    (capturedPhoto !== null || detailPhoto !== null || note.trim().length > 0) && step < 4;

  const isNewAccount = user !== null && user.accountAgeDays < MIN_ACCOUNT_AGE_DAYS;

  const contradictionMessage = useMemo(() => {
    if (
      physicalState === "sudah_selesai" &&
      verdict === "tidak_sesuai" &&
      mismatchReason === "belum_dikerjakan"
    ) {
      return "Pilihan 'Sudah selesai' tidak sejalan dengan alasan 'Belum dikerjakan di lapangan'. Periksa kembali kondisi fisik atau alasan ketidaksesuaian Anda.";
    }
    if (physicalState === "belum_ada" && verdict === "sesuai") {
      return "Pilihan 'Belum ada pekerjaan' bertentangan dengan penilaian 'Sesuai dengan laporan'. Periksa kembali penilaian Anda sebelum mengirim.";
    }
    return null;
  }, [mismatchReason, physicalState, verdict]);

  const isStep3SelectionComplete =
    signPresent !== null &&
    physicalState !== null &&
    verdict !== null &&
    (verdict === "sesuai" || mismatchReason !== null);

  const currentProjectBadge = submittedResult
    ? submittedResult.project.badge
    : project.badge;

  const scenarioTagLabel =
    scenario === "live_gps"
      ? isGeoPending
        ? "GPS belum terbaca"
        : `GPS Asli ${activeGeo.distanceM} m`
      : SCENARIO_OPTIONS.find((s) => s.id === scenario)?.shortTag ??
        "GPS Simulasi 18 m";

  async function handleQuickLoginWarga() {
    setQuickLoginLoading(true);
    setQuickLoginError(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "warga" }),
      });
      const data = (await response.json().catch(() => null)) as {
        readonly user?: DemoUser;
        readonly error?: string;
      } | null;

      if (!response.ok || !data?.user) {
        setQuickLoginError(
          data?.error ?? "Gagal masuk cepat sebagai Warga #701.",
        );
        return;
      }
      setUser(data.user);
      emitSessionChanged(data.user);
    } catch {
      setQuickLoginError("Koneksi terganggu saat mencoba masuk cepat.");
    } finally {
      setQuickLoginLoading(false);
    }
  }

  function handleSelectScenario(next: Exclude<DemoScenario, "live_gps">) {
    setScenario(next);
    setGeoMessage(null);
    setSubmitError(null);
    setRateLimitState({ active: false, message: "", retrySeconds: 0 });
    if (next === "s6_no_camera") {
      stopWebcamStream();
      setCapturedPhoto(null);
      setCameraUnavailableMsg(
        "Simulasi S6 aktif: perangkat tidak mengizinkan akses kamera langsung.",
      );
    } else {
      setCameraUnavailableMsg(null);
    }
  }

  function handleRequestRealGps() {
    setGeoMessage(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setScenario("s1_denied");
      setGeoMessage("Peramban ini tidak mendukung pembacaan GPS perangkat.");
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const check = isWithinGeofence(
          latitude,
          longitude,
          project.lat,
          project.lng,
        );
        setLiveGeo({
          lat: latitude,
          lng: longitude,
          gpsAccuracyM: Math.round(accuracy),
          distanceM: check.distanceM,
          withinGeofence: check.withinGeofence,
        });
        setScenario("live_gps");
        setGeoLoading(false);
        setGeoMessage(
          `GPS perangkat terbaca (${check.distanceM} m dari titik proyek, akurasi ±${Math.round(accuracy)} m).`,
        );
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setScenario("s1_denied");
          setGeoMessage(
            "Izin lokasi ditolak oleh peramban. Aktifkan izin lokasi di pengaturan, lalu coba lagi.",
          );
        } else {
          setGeoMessage(
            "Sinyal GPS belum terkunci. Pindah ke tempat terbuka, lalu coba lagi.",
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 0,
      },
    );
  }

  async function handleStartWebcam() {
    setCameraUnavailableMsg(null);
    if (scenario === "s6_no_camera") {
      setScenario("normal");
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraUnavailableMsg(
        "API kamera peramban tidak tersedia pada perangkat atau konteks ini.",
      );
      return;
    }

    try {
      stopWebcamStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      stopWebcamStream();
      setCameraUnavailableMsg(
        "Kamera tidak dapat dibuka atau izin kamera ditolak oleh pengguna.",
      );
    }
  }

  async function handleCaptureFromWebcam() {
    if (!videoRef.current) {
      return;
    }
    setCapturing(true);
    setCameraUnavailableMsg(null);
    try {
      const processed = await processFieldPhotoFromSource({
        source: videoRef.current,
        projectCode: project.code,
        distanceLabel: `${activeGeo.distanceM} m`,
        faceBlurEnabled,
      });
      if (capturedPhoto) {
        setDetailPhoto(processed);
        stopWebcamStream();
      } else {
        setCapturedPhoto(processed);
      }
    } catch {
      setCameraUnavailableMsg(
        "Gagal memproses tangkapan kamera. Coba ulangi.",
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handleCaptureDemoPhoto() {
    setCapturing(true);
    setCameraUnavailableMsg(null);
    try {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () =>
          reject(new Error("Gagal memuat gambar proyek untuk simulasi kamera."));
        img.src = project.heroImage;
      });

      const processed = await processFieldPhotoFromSource({
        source: img,
        projectCode: project.code,
        distanceLabel: `${activeGeo.distanceM} m`,
        faceBlurEnabled,
      });
      if (capturedPhoto) {
        setDetailPhoto(processed);
      } else {
        setCapturedPhoto(processed);
      }
    } catch {
      setCameraUnavailableMsg(
        "Gagal memproses simulasi foto di kanvas peramban.",
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handleSubmitVerification(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setSubmitError(null);
    setRateLimitState({ active: false, message: "", retrySeconds: 0 });

    if (!capturedPhoto || !detailPhoto) {
      setSubmitError("Ambil dua foto (gambaran luas dan detail pekerjaan) pada Langkah 2.");
      return;
    }

    if (signPresent === null) {
      setSubmitError("Jawab dulu apakah papan proyek terpasang.");
      return;
    }

    if (!physicalState || !verdict) {
      setSubmitError("Pilih kondisi fisik dan penilaian Anda terlebih dahulu.");
      return;
    }

    if (verdict === "tidak_sesuai" && !mismatchReason) {
      setSubmitError("Pilih alasan ketidaksesuaian yang Anda temukan.");
      return;
    }

    if (contradictionMessage) {
      setSubmitError(contradictionMessage);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/projects/${project.code}/verifications`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            physicalState,
            verdict,
            mismatchReason:
              verdict === "tidak_sesuai" ? mismatchReason : undefined,
            note: note.trim(),
            photoDataUrl: capturedPhoto.dataUrl,
            detailPhotoDataUrl: detailPhoto.dataUrl,
            signPresent,
            observedVolume:
              observedVolume.trim() === ""
                ? undefined
                : Number(observedVolume.replace(",", ".")),
            photoHash: capturedPhoto.photoHash,
            lat: activeGeo.lat,
            lng: activeGeo.lng,
            gpsAccuracyM: activeGeo.gpsAccuracyM,
            faceBlurApplied: faceBlurEnabled,
            simulateRateLimit: scenario === "s5_rate_limit" ? true : undefined,
          }),
        },
      );

      const payload = (await response.json()) as {
        readonly error?: string;
        readonly code?: string;
        readonly verification?: CitizenVerification;
        readonly project?: ComputedProject;
      };

      if (response.status === 429 || payload.code === "RATE_LIMIT") {
        setRateLimitState({
          active: true,
          message:
            payload.error ??
            `Batas ${MAX_VERIFICATIONS_PER_HOUR} laporan per jam tercapai.`,
          retrySeconds: 300,
        });
        return;
      }

      if (!response.ok || !payload.verification || !payload.project) {
        setSubmitError(
          payload.error ?? "Gagal mengirim laporan verifikasi lapangan.",
        );
        return;
      }

      setSubmittedResult({
        verification: payload.verification,
        project: payload.project,
      });
      setStep(4);
    } catch {
      setSubmitError("Koneksi terganggu saat mengirim verifikasi.");
    } finally {
      setSubmitting(false);
    }
  }

  const stepItems = [
    { num: 1 as const, label: "1. Lokasi" },
    { num: 2 as const, label: "2. Kamera" },
    { num: 3 as const, label: "3. Penilaian" },
  ] as const;

  const citizenMarkerStyle = useMemo(() => {
    if (isOutsideRadius) {
      return { left: "82%", top: "24%" };
    }
    if (isLowAccuracy) {
      return { left: "66%", top: "38%" };
    }
    return { left: "68%", top: "32%" };
  }, [isLowAccuracy, isOutsideRadius]);

  const submittedPublicRecord = useMemo(() => {
    if (!submittedResult) {
      return null;
    }
    return (
      submittedResult.project.publicVerifications.find(
        (v) => v.id === submittedResult.verification.id,
      ) ?? null
    );
  }, [submittedResult]);

  return (
    <div className="mx-auto w-full max-w-[1040px] px-4 py-4 sm:px-8 sm:py-6">
      <div>
        <header className="relative bg-navy px-4 py-5 text-white sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="border border-white/25 px-2 py-1 text-xs font-bold text-white tabular">
                  {project.code}
                </span>
                <h1 className="text-2xl font-bold leading-tight tracking-tight md:text-4xl">
                  Verifikasi Lapangan
                </h1>
              </div>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-sage">
                <MapPin size={14} className="shrink-0" aria-hidden="true" />
                <span>{project.title} · {project.locationLabel}</span>
              </p>
            </div>
            <StatusBadge badge={currentProjectBadge} />
          </div>
        </header>

        {/* Tahapan pengisian */}
        {step < 4 && (
          <nav aria-label="Tahapan verifikasi lapangan" className="border-b border-sage-border bg-sage px-4 py-3 sm:px-6">
            <p className="mb-2 text-xs font-bold text-navy">Langkah {step} dari {stepItems.length}</p>
            <ol className="grid grid-cols-3 gap-2">
              {stepItems.map((item) => {
                const isCurrent = step === item.num;
                const isCompleted = step > item.num;

                if (isCompleted) {
                  return (
                    <li key={item.num}>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.num !== 2) {
                            stopWebcamStream();
                          }
                          setStep(item.num);
                        }}
                        className="flex min-h-11 w-full items-center justify-between rounded-lg border border-sage-border bg-sage px-2 text-left sm:px-3.5 text-xs font-semibold text-field-green-dark transition-colors hover:border-[#2F6E38] hover:bg-[#d2e2cc]"
                      >
                        <span className="tabular">{item.label}</span>
                        <Check size={13} aria-hidden="true" />
                      </button>
                    </li>
                  );
                }

                return (
                  <li
                    key={item.num}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex min-h-11 items-center rounded-lg border px-2 text-xs font-semibold sm:px-3.5 ${
                      isCurrent
                        ? "border-navy bg-navy text-white"
                        : "border-line bg-white text-muted"
                    }`}
                  >
                    <span className="tabular">{item.label}</span>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {/* Top project summary strip + Breadcrumb + Demo toggle */}
        <div className="border-b border-line px-2 py-3 sm:px-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <nav
                aria-label="Navigasi cek lapangan"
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
                <span aria-current="page" className="font-semibold text-navy">Verifikasi Lapangan</span>
              </nav>

              {hasUnsavedWork ? (
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Kembali ke detail proyek</span>
                </button>
              ) : (
                <Link
                  href={`/proyek/${project.code}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Kembali ke detail proyek</span>
                </Link>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>
                Pelapor:{" "}
                <strong className="font-semibold text-navy">
                  {user ? `${user.name} (${user.roleLabel})` : "Belum masuk"}
                </strong>
              </span>
              <Link
                href={`/masuk?next=/proyek/${project.code}/cek`}
                className="font-semibold text-field-green-dark underline underline-offset-4 hover:text-navy"
              >
                {user ? "Ganti akun" : "Masuk"}
              </Link>

              {DEMO_TOOLS_ENABLED && step < 4 ? (
                <button
                  type="button"
                  aria-expanded={demoBarOpen}
                  onClick={() => setDemoBarOpen((prev) => !prev)}
                  className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-[#CEDECA] bg-[#EEF3EC] px-3 py-1 text-[11px] font-semibold text-[#2F6E38] transition-colors hover:bg-[#DFE9DB]"
                >
                  <SlidersHorizontal size={12} aria-hidden="true" />
                  <span>Mode Uji Demo</span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-navy tabular">
                    {scenarioTagLabel}
                  </span>
                  {demoBarOpen ? (
                    <ChevronUp size={12} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={12} aria-hidden="true" />
                  )}
                </button>
              ) : null}
            </div>
          </div>

          {/* Unsaved work exit confirmation bar */}
          {confirmExitOpen ? (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#EAD39C] bg-[#FDF3D7] px-4 py-2.5 text-xs"
            >
              <p className="font-semibold text-navy">
                Anda memiliki foto atau catatan yang belum dikirim. Tetap keluar dari halaman cek lapangan?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(false)}
                  className="rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-1.5 font-semibold text-navy hover:bg-[#F9F9F5]"
                >
                  Lanjutkan cek lapangan
                </button>
                <Link
                  href={`/proyek/${project.code}`}
                  className="rounded-[8px] bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-soft"
                >
                  Ya, kembali ke detail proyek
                </Link>
              </div>
            </div>
          ) : null}

          {/* Collapsible Demo Scenario Simulator (Hidden by default and hidden on Step 4) */}
          {demoBarOpen && step < 4 ? (
            <div className="mt-3 rounded-[8px] border border-[#D5D5CD] bg-canvas p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-navy">
                  Simulasi Skenario Lapangan (Mode Uji Demo)
                </p>
                <button
                  type="button"
                  disabled={geoLoading}
                  onClick={handleRequestRealGps}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-[#EAEAE3] disabled:opacity-60"
                >
                  <LocateFixed size={12} aria-hidden="true" />
                  <span>
                    {geoLoading
                      ? "Mengunci GPS..."
                      : "Gunakan GPS perangkat asli"}
                  </span>
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SCENARIO_OPTIONS.map((opt) => {
                  const active = scenario === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectScenario(opt.id)}
                      className={`rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors tabular ${
                        active
                          ? "border-navy bg-navy text-white"
                          : "border-[#D5D5CD] bg-white text-navy hover:border-navy"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {geoMessage ? (
                <p className="mt-2 text-xs font-medium text-muted tabular">
                  {geoMessage}
                </p>
              ) : null}
            </div>
          ) : null}

        </div>

        {/* Honest Auth Prompt when not signed in */}
        {user === null && step < 4 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAD39C] bg-[#FDF3D7] px-4 py-3 text-xs text-navy">
            <div className="flex items-start gap-2.5">
              <LogIn
                size={16}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-[#92540C]"
              />
              <div>
                <p className="font-semibold text-navy">
                  Masuk sebelum mengirim verifikasi.
                </p>
                {quickLoginError ? (
                  <p className="mt-1 font-medium text-[#B82323]">
                    {quickLoginError}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={quickLoginLoading}
                onClick={handleQuickLoginWarga}
                className="rounded-[8px] bg-navy inline-flex min-h-10 items-center px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
              >
                {quickLoginLoading
                  ? "Memproses..."
                  : "Masuk Cepat Warga #701"}
              </button>
              <Link
                href={`/masuk?next=/proyek/${project.code}/cek`}
                className="rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-[#F9F9F5]"
              >
                Halaman Masuk
              </Link>
            </div>
          </div>
        ) : null}

        {/* STEP 1: LOKASI & S1 / S2 / S3 */}
        {step === 1 ? (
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
                  onClick={handleRequestRealGps}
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

            {/* Aerial map preview */}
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

                {/* Centered 50 m geofence ring + project pin */}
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

            {/* S1: Permission denied */}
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
                        onClick={handleRequestRealGps}
                        className="inline-flex items-center gap-1.5 rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>Coba izin lokasi ulang</span>
                      </button>
                      {DEMO_TOOLS_ENABLED ? (
                      <button
                        type="button"
                        onClick={() => handleSelectScenario("normal")}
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

            {/* S2: Low GPS accuracy */}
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
                        onClick={() => setStep(2)}
                        className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Lanjut dengan akurasi rendah
                      </button>
                      <button
                        type="button"
                        onClick={handleRequestRealGps}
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

            {/* S3: Outside 50 m radius */}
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
                        onClick={() => setStep(2)}
                        className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Lanjut sebagai catatan luar radius
                      </button>
                      {DEMO_TOOLS_ENABLED ? (
                      <button
                        type="button"
                        onClick={() => handleSelectScenario("normal")}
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
                  onClick={handleRequestRealGps}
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
                  onClick={() => setStep(2)}
                  className="shrink-0 rounded-[8px] bg-field-green-dark px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy"
                >
                  Lanjut ke kamera lapangan
                </button>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* STEP 2: KAMERA LANGSUNG + AUTO-BLUR WAJAH + S6 */}
        {step === 2 ? (
          <section className="mt-5 rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-6">
            <div className="flex flex-col gap-3 border-b border-[#D5D5CD] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-navy">
                  Ambil foto lapangan langsung
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Foto diambil langsung di lokasi (tanpa unggah galeri) untuk menjaga keaslian waktu dan koordinat. Hindari memotret wajah orang.
                </p>
              </div>
              <span className="shrink-0 self-start whitespace-nowrap rounded-[8px] border border-[#D5D5CD] bg-canvas px-3 py-1.5 text-xs font-semibold text-navy tabular sm:self-auto">
                Jarak tercatat {activeGeo.distanceM} m
              </span>
            </div>

            {/* Face blur toggle */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage-border bg-sage px-4 py-3.5">
              <div className="flex items-start gap-2.5">
                <EyeOff
                  size={18}
                  className="mt-0.5 shrink-0 text-field-green-dark"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-navy">
                    Sensor buram wajah otomatis di browser (lokal, tanpa kirim ke server luar)
                  </p>
                  <p className="mt-0.5 text-xs text-field-green-dark">
                    Diproses langsung pada perangkat Anda sebelum foto dikompresi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={faceBlurEnabled}
                onClick={() => setFaceBlurEnabled((prev) => !prev)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[8px] border border-[#CEDECA] bg-white px-3 py-1.5 text-xs font-bold text-navy transition-colors hover:border-[#4E9A47]"
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    faceBlurEnabled ? "bg-[#4E9A47]" : "bg-[#CBD2D9]"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      faceBlurEnabled ? "translate-x-[22px]" : "translate-x-[2px]"
                    }`}
                  />
                </span>
                <span className={faceBlurEnabled ? "text-[#256B28]" : "text-muted"}>
                  {faceBlurEnabled ? "Aktif" : "Nonaktif"}
                </span>
              </button>
            </div>

            {/* S6 Camera unavailable view */}
            {isCameraUnavailable && !detailPhoto ? (
              <div className="mt-5 rounded-xl border border-[#EAD39C] bg-status-amber-bg p-5">
                <div className="flex items-start gap-3">
                  <FileWarning
                    size={20}
                    className="mt-0.5 shrink-0 text-status-amber"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-base font-bold text-status-amber">
                      Kamera tidak tersedia di perangkat ini
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-navy">
                      {cameraUnavailableMsg ??
                        "Peramban tidak dapat mengakses kamera perangkat."}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      Unggah berkas dari galeri dinonaktifkan agar foto lapangan selalu memiliki waktu dan jarak aktual. Beri izin kamera pada pengaturan peramban, atau buka halaman ini lewat HP.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleStartWebcam}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2.5 text-xs font-semibold text-navy hover:bg-canvas"
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>Coba buka kamera lagi</span>
                      </button>
                      {DEMO_TOOLS_ENABLED ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCameraUnavailableMsg(null);
                          if (scenario === "s6_no_camera") {
                            setScenario("normal");
                          }
                        }}
                        className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Gunakan Foto Simulasi Demo
                      </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Camera controls or captured preview */}
            {capturedPhoto ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  { label: "Foto 1 · gambaran luas", photo: capturedPhoto },
                  { label: "Foto 2 · detail pekerjaan", photo: detailPhoto },
                ].map((slot) => (
                  <figure key={slot.label} className="overflow-hidden rounded-lg border border-[#D5D5CD] bg-canvas">
                    {slot.photo ? (
                      <img
                        src={slot.photo.dataUrl}
                        alt={`${slot.label}, proyek ${project.code}`}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[4/3] items-center justify-center px-4 text-center text-sm text-muted">
                        Belum diambil
                      </div>
                    )}
                    <figcaption className="border-t border-[#D5D5CD] bg-white px-3 py-2 text-xs font-semibold text-navy">
                      {slot.label}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : null}

            {!isCameraUnavailable && !detailPhoto ? (
              <div className="mt-5 space-y-4">
                <p className="text-sm font-semibold text-navy">
                  {capturedPhoto
                    ? "Foto 2 dari 2: dekatkan kamera ke detail pekerjaan, misalnya permukaan cor, sambungan, atau ukuran."
                    : "Foto 1 dari 2: ambil gambaran luas lokasi proyek. Foto papan proyek saja tidak dihitung sebagai bukti."}
                </p>
                {cameraActive ? (
                  <div className="overflow-hidden rounded-xl border border-[#D5D5CD] bg-navy">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="max-h-[380px] w-full object-cover"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2D4566] bg-navy p-4">
                      <button
                        type="button"
                        onClick={stopWebcamStream}
                        className="rounded-[8px] border border-[#2D4566] px-4 py-2 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Tutup kamera
                      </button>
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={handleCaptureFromWebcam}
                        className="inline-flex items-center gap-2 rounded-[8px] bg-field-green-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy disabled:opacity-60"
                      >
                        <Camera size={16} aria-hidden="true" />
                        <span>
                          {capturing
                            ? "Memproses foto..."
                            : "Ambil foto dari kamera"}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D5D5CD] bg-canvas p-6 text-center">
                    <Camera
                      size={28}
                      className="mx-auto text-navy"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm font-bold text-navy">
                      Pilih sumber pengambilan foto bukti lapangan
                    </p>
                    <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-muted">
                      Foto diambil langsung dari kamera HP di lokasi. Pilihan dari galeri sengaja tidak tersedia.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={handleStartWebcam}
                        className="inline-flex items-center gap-2 rounded-[8px] bg-navy px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
                      >
                        <Camera size={16} aria-hidden="true" />
                        <span>Buka Kamera Perangkat</span>
                      </button>
                      {DEMO_TOOLS_ENABLED ? (
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={handleCaptureDemoPhoto}
                        className="inline-flex items-center gap-2 rounded-[8px] border border-[#CEDECA] bg-[#EEF3EC] px-5 py-2.5 text-sm font-semibold text-[#2F6E38] transition-colors hover:bg-[#DFE9DB] disabled:opacity-60"
                      >
                        <span>
                          {capturing
                            ? "Memproses kanvas..."
                            : "Gunakan Foto Simulasi Demo"}
                        </span>
                      </button>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {capturedPhoto && detailPhoto ? (
              <div className="mt-5 space-y-4">
                <div className="overflow-hidden rounded-xl border border-[#D5D5CD] bg-canvas">
                  <div className="border-t border-[#D5D5CD] bg-white px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={showTechMeta}
                      onClick={() => setShowTechMeta((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:text-field-green-dark"
                    >
                      {showTechMeta ? (
                        <ChevronUp size={14} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={14} aria-hidden="true" />
                      )}
                      <span>Lihat rincian teknis foto (dHash &amp; privasi)</span>
                    </button>

                    {showTechMeta ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#D5D5CD] pt-3 text-xs sm:grid-cols-3">
                        <div>
                          <p className="text-muted">Ukuran kompresi JPEG</p>
                          <p className="mt-0.5 text-sm font-bold text-navy tabular">
                            {capturedPhoto.sizeKb} KB ({capturedPhoto.width}x
                            {capturedPhoto.height})
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">Sidik 64-bit dHash</p>
                          <p className="mt-0.5 text-sm font-bold text-navy tabular">
                            {capturedPhoto.photoHash}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">Privasi blur wajah</p>
                          <p className="mt-0.5 text-sm font-bold text-field-green-dark">
                            {capturedPhoto.faceBlur.method === "off"
                              ? "Sensor buram dimatikan"
                              : `Aktif (${capturedPhoto.faceBlur.facesBlurred} area disensor)`}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCapturedPhoto(null);
                      setDetailPhoto(null);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-4 text-sm font-semibold text-navy hover:bg-canvas"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Ulangi kedua foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-[8px] bg-field-green-dark px-5 py-3 text-sm font-semibold text-white hover:bg-navy"
                  >
                    Lanjut ke penilaian
                  </button>
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex items-center justify-between border-t border-[#D5D5CD] pt-4">
              <button
                type="button"
                onClick={() => {
                  stopWebcamStream();
                  setStep(1);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Kembali ke cek lokasi</span>
              </button>
            </div>
          </section>
        ) : null}

        {/* STEP 3: FORM PENILAIAN + S4 KONTRADIKSI + S5 RATE LIMIT */}
        {step === 3 ? (
          <form
            onSubmit={handleSubmitVerification}
            className="mt-5 rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-6"
          >
            <div className="border-b border-[#D5D5CD] pb-4">
              <h2 className="text-xl font-bold tracking-tight text-navy">
                Penilaian kondisi lapangan
              </h2>
              <p className="mt-1 text-sm text-muted">
                Cocokkan kondisi fisik yang Anda lihat dengan laporan progres terakhir perangkat desa ({project.latestProgressPct ?? 0}%).
              </p>
            </div>

            {/* Question 1: physicalState */}
            <fieldset className="mt-6">
              <legend className="text-sm font-bold text-navy">
                1. Bagaimana kondisi fisik pekerjaan yang terlihat saat ini?
              </legend>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {PHYSICAL_STATE_OPTIONS.map((option) => {
                  const selected = physicalState === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`cursor-pointer rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                        selected
                          ? "border-navy bg-sage"
                          : "border-[#D5D5CD] bg-canvas hover:border-navy"
                      }`}
                    >
                      <input
                        type="radio"
                        name="physicalState"
                        value={option.value}
                        checked={selected}
                        onChange={() => setPhysicalState(option.value)}
                        className="sr-only"
                      />
                      <span className="block text-sm font-bold text-navy">
                        {option.title}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">
                        {option.hint}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="text-sm font-bold text-navy">
                Apakah papan proyek terpasang di lokasi?
              </legend>
              <div className="mt-3 flex flex-wrap gap-3">
                {[
                  { value: true, label: "Ya, terpasang" },
                  { value: false, label: "Tidak ada papan" },
                ].map((option) => (
                  <label
                    key={option.label}
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-4 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                      signPresent === option.value
                        ? "border-navy bg-sage text-navy"
                        : "border-[#D5D5CD] bg-canvas text-navy hover:border-navy"
                    }`}
                  >
                    <input
                      type="radio"
                      name="signPresent"
                      checked={signPresent === option.value}
                      onChange={() => setSignPresent(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-6">
              <label htmlFor="observed-volume" className="text-sm font-bold text-navy">
                Volume yang terlihat (opsional)
              </label>
              <p className="mt-1 text-xs text-muted">
                Perkiraan kasar saja, dalam {project.targetUnit ?? "satuan proyek"}. Target proyek{" "}
                {project.targetVolume ?? "-"} {project.targetUnit ?? "satuan proyek"}.
              </p>
              <input
                id="observed-volume"
                inputMode="decimal"
                value={observedVolume}
                onChange={(e) => setObservedVolume(e.target.value.replace(/[^0-9.,]/g, ""))}
                className="mt-2 min-h-11 w-40 rounded-lg border border-[#D5D5CD] bg-white px-3 text-sm text-navy tabular"
              />
            </div>

            {/* Question 2: verdict */}
            <fieldset className="mt-6">
              <legend className="text-sm font-bold text-navy">
                2. Apakah kondisi lapangan sesuai dengan laporan progres dan dana cair ({project.disbursedPct}%)?
              </legend>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label
                  className={`cursor-pointer rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                    verdict === "sesuai"
                      ? "border-field-green bg-sage"
                      : "border-[#D5D5CD] bg-canvas hover:border-navy"
                  }`}
                >
                  <input
                    type="radio"
                    name="verdict"
                    value="sesuai"
                    checked={verdict === "sesuai"}
                    onChange={() => {
                      setVerdict("sesuai");
                      setMismatchReason(null);
                    }}
                    className="sr-only"
                  />
                  <span className="block text-sm font-bold text-navy">
                    Sesuai laporan desa
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    Progres fisik di lokasi wajar dan sebanding dengan laporan desa.
                  </span>
                </label>

                <label
                  className={`cursor-pointer rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                    verdict === "tidak_sesuai"
                      ? "border-status-red bg-status-red-bg"
                      : "border-[#D5D5CD] bg-canvas hover:border-navy"
                  }`}
                >
                  <input
                    type="radio"
                    name="verdict"
                    value="tidak_sesuai"
                    checked={verdict === "tidak_sesuai"}
                    onChange={() => setVerdict("tidak_sesuai")}
                    className="sr-only"
                  />
                  <span className="block text-sm font-bold text-navy">
                    Tidak sesuai laporan
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    Ada selisih nyata antara kondisi di lapangan dan catatan laporan.
                  </span>
                </label>
              </div>
            </fieldset>

            {/* Question 3: conditional mismatchReason */}
            {verdict === "tidak_sesuai" ? (
              <fieldset className="mt-6">
                <legend className="text-sm font-bold text-navy">
                  3. Apa alasan utama ketidaksesuaian yang Anda temukan?
                </legend>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {MISMATCH_OPTIONS.map((option) => {
                    const selected = mismatchReason === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-center gap-3 rounded-[8px] border px-4 py-3 text-sm font-medium transition-colors ${
                          selected
                            ? "border-navy bg-sage font-semibold text-navy"
                            : "border-[#D5D5CD] bg-canvas text-navy hover:border-navy"
                        }`}
                      >
                        <input
                          type="radio"
                          name="mismatchReason"
                          value={option.value}
                          checked={selected}
                          onChange={() => setMismatchReason(option.value)}
                          className="accent-navy"
                        />
                        <span>{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {/* S4 Contradiction Warning */}
            {contradictionMessage ? (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-[#F1C1C1] bg-status-red-bg p-4"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    size={18}
                    className="mt-0.5 shrink-0 text-status-red"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-bold text-status-red">
                      Peringatan konsistensi laporan
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-navy">
                      {contradictionMessage}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Optional note */}
            <div className="mt-6">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="verification-note"
                  className="text-sm font-bold text-navy"
                >
                  Catatan singkat lapangan (opsional)
                </label>
                <span className="text-xs text-muted tabular">
                  {note.length}/400
                </span>
              </div>
              <textarea
                id="verification-note"
                rows={3}
                maxLength={400}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Panjang jalan yang baru dicor sekitar 180 m, bagian ujung timur masih tanah."
                className="mt-2 w-full rounded-[8px] border border-[#D5D5CD] bg-canvas px-3.5 py-2.5 text-sm text-navy placeholder:text-subtle focus:border-field-green focus:outline-none"
              />
            </div>

            {/* S5 Rate limit state */}
            {rateLimitState.active ? (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-[#EAD39C] bg-status-amber-bg p-5"
              >
                <h3 className="text-base font-bold text-status-amber">
                  Batas pengiriman sementara tercapai
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-navy">
                  {rateLimitState.message}
                </p>
                <p className="mt-2 text-xs font-semibold text-navy tabular">
                  Perkiraan jeda aman:{" "}
                  {Math.floor(rateLimitState.retrySeconds / 60)} menit{" "}
                  {String(rateLimitState.retrySeconds % 60).padStart(2, "0")}{" "}
                  detik lagi.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {DEMO_TOOLS_ENABLED ? (
                  <button
                    type="button"
                    onClick={() => handleSelectScenario("normal")}
                    className="rounded-[8px] bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-soft"
                  >
                    Matikan simulasi batas dan uji kirim ulang
                  </button>
                  ) : null}
                  <Link
                    href={`/proyek/${project.code}`}
                    className="rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2 text-xs font-semibold text-navy hover:bg-canvas"
                  >
                    Kembali ke halaman proyek
                  </Link>
                </div>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="mt-5 rounded-[8px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-sm font-medium text-status-red"
              >
                {submitError}
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#D5D5CD] pt-5">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Kembali ke foto lapangan</span>
              </button>

              <div className="flex flex-wrap items-center gap-3">
                {!isStep3SelectionComplete ? (
                  <span className="text-xs font-medium text-muted">
                    Pilih kondisi fisik dan penilaian Anda terlebih dahulu
                  </span>
                ) : null}
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !isStep3SelectionComplete ||
                    contradictionMessage !== null
                  }
                  className="rounded-[8px] bg-field-green-dark px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting
                    ? "Mengirim laporan..."
                    : "Kirim Verifikasi Lapangan"}
                </button>
              </div>
            </div>
          </form>
        ) : null}

        {/* STEP 4: KONFIRMASI TERKIRIM (V4/V5) */}
        {step === 4 && submittedResult ? (
          <section className="mt-5 rounded-xl border border-[#D5D5CD] bg-white p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D5D5CD] pb-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={24}
                  className="mt-0.5 shrink-0 text-field-green-dark"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-navy">
                    Verifikasi lapangan berhasil dikirim
                  </h2>
                  <p className="mt-1 text-sm text-muted tabular">
                    Tercatat pada {submittedResult.verification.createdAtLabel}{" "}
                    pada jarak {submittedResult.verification.distanceM} m dari
                    titik {project.code}.
                  </p>
                </div>
              </div>
              <StatusBadge badge={submittedResult.project.badge} />
            </div>

            <div className="mt-5 rounded-xl border border-sage-border bg-sage p-4 text-sm text-navy">
              <p className="font-bold">Dampak terhadap status proyek</p>
              <p className="mt-1 leading-relaxed">
                {submittedPublicRecord?.countedForRedBadge
                  ? `Laporan Anda dihitung dalam kuorum status merah (${submittedResult.project.validMismatchCount} dari 3 verifikasi valid dalam radius ${GEOFENCE_RADIUS_M} m).`
                  : !submittedResult.verification.withinGeofence
                    ? `Laporan diterbitkan sebagai catatan luar radius (${submittedResult.verification.distanceM} m melebihi batas ${GEOFENCE_RADIUS_M} m), sehingga tidak dihitung ke kuorum status merah.`
                    : submittedResult.verification.lowAccuracy
                      ? `Laporan diterbitkan sebagai catatan akurasi GPS rendah (±${submittedResult.verification.gpsAccuracyM} m melebihi batas ${LOW_GPS_ACCURACY_M} m), sehingga tidak dihitung ke kuorum status merah.`
                      : submittedResult.verification.accountAgeDays <
                          MIN_ACCOUNT_AGE_DAYS
                        ? `Laporan diterbitkan untuk transparansi, namun akun berusia ${submittedResult.verification.accountAgeDays} hari (kurang dari ${MIN_ACCOUNT_AGE_DAYS} hari) sehingga tidak dihitung ke kuorum status merah.`
                        : "Laporan Anda tercatat sebagai konfirmasi bahwa kondisi fisik di lapangan sesuai dengan laporan."}
              </p>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-12">
              <div className="overflow-hidden rounded-xl border border-[#D5D5CD] bg-canvas md:col-span-5">
                <img
                  src={submittedResult.verification.photoUrl}
                  alt={`Foto bukti lapangan ${project.code}`}
                  className="h-48 w-full object-cover"
                />
              </div>

              <div className="space-y-3 rounded-xl border border-[#D5D5CD] bg-canvas p-4 text-sm md:col-span-7">
                <div className="flex flex-wrap justify-between gap-2 border-b border-[#D5D5CD] pb-2.5">
                  <span className="text-muted">Kondisi fisik</span>
                  <span className="font-semibold text-navy">
                    {formatPhysicalState(
                      submittedResult.verification.physicalState,
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-b border-[#D5D5CD] pb-2.5">
                  <span className="text-muted">Penilaian</span>
                  <span className="font-semibold text-navy">
                    {submittedResult.verification.verdict === "sesuai"
                      ? "Sesuai dengan laporan"
                      : "Tidak sesuai dengan laporan"}
                  </span>
                </div>
                {submittedResult.verification.mismatchReason ? (
                  <div className="flex flex-wrap justify-between gap-2 border-b border-[#D5D5CD] pb-2.5">
                    <span className="text-muted">Alasan</span>
                    <span className="font-semibold text-navy">
                      {formatMismatchReason(
                        submittedResult.verification.mismatchReason,
                      )}
                    </span>
                  </div>
                ) : null}
                <div className="flex flex-wrap justify-between gap-2 border-b border-[#D5D5CD] pb-2.5">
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

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#D5D5CD] pt-5">
              <Link
                href={`/proyek/${project.code}#verifikasi-warga`}
                className="inline-flex items-center rounded-[8px] bg-navy px-5 py-3 text-sm font-semibold text-white hover:bg-navy-soft"
              >
                Lihat laporan Anda di halaman proyek
              </Link>

              <Link
                href={`/proyek/${project.code}/lapor`}
                className={`inline-flex items-center rounded-[8px] border px-5 py-3 text-sm font-semibold ${
                  submittedResult.project.badge === "perlu_tindak_lanjut"
                    ? "border-[#F1C1C1] bg-status-red-bg text-status-red hover:bg-[#fbd5d5]"
                    : "border-[#D5D5CD] bg-canvas text-navy hover:bg-sage"
                }`}
              >
                Buat draf SP4N-LAPOR!
              </Link>

              <Link
                href="/#daftar-proyek"
                className="inline-flex items-center rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-3 text-sm font-semibold text-navy hover:bg-canvas"
              >
                Cek proyek lain
              </Link>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
