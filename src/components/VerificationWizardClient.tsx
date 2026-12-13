"use client";

import { WritingHelp } from "./WritingHelp";

import { VolumeInput } from "./VolumeInput";
import { readDeviceLocation } from "@/lib/device-location";
import { parseVolume, peerLabels, volumePct, claimTarget } from "@/lib/work-progress";
import type { PeerVerdict } from "@/lib/types";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEMO_TOOLS_ENABLED } from "@/lib/demo-tools";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  FileWarning,
  LocateFixed,
  LogIn,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyManualBlackoutToPhoto,
  processFieldPhotoFromSource,
  type CapturedFieldPhoto,
} from "@/lib/camera";
import { warmupPersonPrivacyEngine } from "@/lib/person-privacy";
import {
  projectGeofence,
} from "@/lib/geo";
import { emitSessionChanged, useSyncedSession } from "@/lib/session-events";
import {
  LOW_GPS_ACCURACY_M,
  MAX_VERIFICATIONS_PER_HOUR,
  MIN_ACCOUNT_AGE_DAYS,
  type CitizenVerification,
  type CitizenVerdict,
  type ComputedProject,
  type DemoUser,
  type MismatchReason,
  type PhysicalState,
} from "@/lib/types";
import { PhotoPrivacyEditor } from "./PhotoPrivacyEditor";
import { StatusBadge } from "./StatusBadge";
import { HasilTerkirim } from "./cek/HasilTerkirim";
import { LangkahLokasi } from "./cek/LangkahLokasi";
import {
  type WizardStep,
  type DemoScenario,
  type GeoSnapshot,
  type SubmittedResult,
  SCENARIO_OPTIONS,
  PHYSICAL_STATE_OPTIONS,
  MISMATCH_OPTIONS,
  buildScenarioGeo,
} from "./cek/wizard-options";

interface VerificationWizardClientProps {
  readonly aiEnabled?: boolean;
  readonly peerId?: string;
  readonly resolutionId?: string;
  readonly blockedReason?: string;
  readonly project: ComputedProject;
  readonly initialUser: DemoUser | null;
}

export function VerificationWizardClient({
  aiEnabled,
  project,
  initialUser,
  peerId,
  resolutionId,
  blockedReason,
}: VerificationWizardClientProps) {
  const router = useRouter();
  const { user, setUser, demoLoginEnabled } = useSyncedSession(initialUser);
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

  const [checkedPhotos, setCheckedPhotos] = useState(false);
  const [faceBlurEnabled, setFaceBlurEnabled] = useState<boolean>(true);
  const [showTechMeta, setShowTechMeta] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [cameraUnavailableMsg, setCameraUnavailableMsg] = useState<string | null>(
    null,
  );
  const [capturing, setCapturing] = useState<boolean>(false);
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedFieldPhoto | null>(
    null,
  );
  const [detailPhoto, setDetailPhoto] = useState<CapturedFieldPhoto | null>(null);
  const [signPresent, setSignPresent] = useState<boolean | null>(null);
  const peer = peerId ? project.publicVerifications.find(v => v.id === peerId) : undefined;
  const [peerVerdict, setPeerVerdict] = useState<PeerVerdict | null>(null);
  const resolution = project.findings.find(f => f.id === resolutionId);
  const [resolutionVerdict, setResolutionVerdict] = useState<"teratasi" | "masih_ada" | null>(null);
  const checkPath = "/proyek/" + project.code + "/cek" + (resolutionId ? "?perbaikan=" + resolutionId : peerId ? "?temuan=" + encodeURIComponent(peerId) : "");
  const [observedVolume, setObservedVolume] = useState<string>("");

  const [physicalState, setPhysicalState] = useState<PhysicalState | null>(null);
  const [verdict, setVerdict] = useState<CitizenVerdict | null>(null);
  const [mismatchReason, setMismatchReason] = useState<MismatchReason | null>(
    null,
  );
  const [note, setNote] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [staleClaimError, setStaleClaimError] = useState<string | null>(null);
  const [rateLimitState, setRateLimitState] = useState<{
    readonly active: boolean;
    readonly message: string;
    readonly retrySeconds: number;
  }>({ active: false, message: "", retrySeconds: 0 });
  const [submittedResult, setSubmittedResult] =
    useState<SubmittedResult | null>(null);
  const targetProgressUpdateId = project.latestPhoto?.id ?? null;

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
    if (physicalState === "belum_ada" && verdict === "sesuai" &&
        (project.latestProgressPct !== 0 || (project.latestPhoto?.completedVolume ?? 0) > 0)) {
      return "Pilihan 'Belum ada pekerjaan' bertentangan dengan penilaian 'Sesuai dengan laporan'. Periksa kembali penilaian Anda sebelum mengirim.";
    }
    return null;
  }, [mismatchReason, physicalState, verdict, project.latestProgressPct, project.latestPhoto]);

  const trimmedNoteLength = note.trim().length;
  const isNoteValid =
    trimmedNoteLength <= 280 &&
    (verdict !== "tidak_sesuai" || trimmedNoteLength >= 10);

  const measurement = claimTarget(project);
  const observed = parseVolume(observedVolume);
  const invalidVolume = !!measurement && observedVolume.trim() !== "" &&
    (volumePct(measurement, observed) === null || (physicalState === "belum_ada" && observed !== 0) ||
      (physicalState === "sudah_selesai" && observed === 0));
  useEffect(() => setCheckedPhotos(false), [capturedPhoto, detailPhoto]);
  const isStep3SelectionComplete =
    checkedPhotos &&
    (!resolution || resolutionVerdict === "masih_ada" ||
      (resolutionVerdict === "teratasi" && verdict === "sesuai" && physicalState !== "belum_ada")) &&
    !invalidVolume && (!peer || peerVerdict !== null) &&
    signPresent !== null &&
    physicalState !== null &&
    verdict !== null &&
    (verdict === "sesuai" || mismatchReason !== null) &&
    isNoteValid;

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
      router.refresh();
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
        const check = projectGeofence(latitude, longitude, project);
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
    warmupPersonPrivacyEngine();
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
    setCaptureError(null);
    setCameraUnavailableMsg(null);
    try {
      let captureGeo = activeGeo;
      if (scenario === "live_gps") {
        const location = await readDeviceLocation();
        const check = projectGeofence(location.lat, location.lng, project);
        captureGeo = { ...check, lat: location.lat, lng: location.lng, gpsAccuracyM: location.accuracyM };
        setLiveGeo(captureGeo);
        if ((peer || resolution) && (!check.withinGeofence || location.accuracyM > LOW_GPS_ACCURACY_M)) {
          throw new Error("Lokasi berubah atau GPS belum akurat. Kembali ke lokasi proyek dan coba lagi.");
        }
      }
      if (!videoRef.current) return;
      const processed = await processFieldPhotoFromSource({
        source: videoRef.current,
        projectCode: project.code,
        distanceLabel: captureGeo.distanceM + " m",
        faceBlurEnabled,
      });
      if (capturedPhoto) {
        setDetailPhoto(processed);
        stopWebcamStream();
      } else {
        setCapturedPhoto(processed);
      }
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : "Gagal memproses tangkapan kamera. Coba ulangi.",
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handleCaptureDemoPhoto() {
    setCapturing(true);
    setCaptureError(null);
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

      const isSecondPhoto = capturedPhoto !== null;
      const processed = await processFieldPhotoFromSource({
        source: img,
        projectCode: project.code,
        distanceLabel: `${activeGeo.distanceM} m`,
        faceBlurEnabled,
        cropRegion: isSecondPhoto
          ? { sx: 0.22, sy: 0.22, sw: 0.56, sh: 0.56 }
          : undefined,
      });
      if (capturedPhoto) {
        setDetailPhoto(processed);
      } else {
        setCapturedPhoto(processed);
      }
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : "Gagal memproses simulasi foto di kanvas peramban.",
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
    setStaleClaimError(null);
    setRateLimitState({ active: false, message: "", retrySeconds: 0 });

    if (!capturedPhoto || !detailPhoto || !checkedPhotos) {
      setSubmitError("Ambil dua foto (gambaran luas dan detail pekerjaan) pada Langkah 2.");
      return;
    }

    if (signPresent === null) {
      setSubmitError("Jawab dulu apakah papan proyek terpasang.");
      return;
    }

    if (resolution && (!resolutionVerdict ||
        (resolutionVerdict === "teratasi" && (verdict !== "sesuai" || physicalState === "belum_ada")))) {
      setSubmitError("Periksa hasil cek perbaikan dan kondisi pekerjaan.");
      return;
    }
    if (invalidVolume || (peer && !peerVerdict)) {
      setSubmitError(invalidVolume ? "Periksa volume pekerjaan." : "Pilih hasil cek ulang temuan warga.");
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

    const trimmedNote = note.trim();
    if (trimmedNote.length > 280) {
      setSubmitError("Catatan lapangan maksimal 280 karakter.");
      return;
    }

    if (verdict === "tidak_sesuai" && trimmedNote.length < 10) {
      setSubmitError(
        "Tulis catatan faktual minimal 10 karakter untuk penilaian tidak sesuai.",
      );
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
            note: trimmedNote,
            photoDataUrl: capturedPhoto.dataUrl,
            detailPhotoDataUrl: detailPhoto.dataUrl,
            detailPhotoHash: detailPhoto.photoHash,
            progressUpdateId: targetProgressUpdateId,
            signPresent,
            observedVolume: measurement ? observed : undefined,
            resolutionFindingId: resolutionId,
            resolutionVerdict: resolution ? resolutionVerdict : undefined,
            peerVerificationId: peer?.id,
            peerVerdict: peer ? peerVerdict : undefined,
            photoHash: capturedPhoto.photoHash,
            lat: activeGeo.lat,
            lng: activeGeo.lng,
            gpsAccuracyM: activeGeo.gpsAccuracyM,
            faceBlurApplied:
              faceBlurEnabled ||
              capturedPhoto.faceBlur.method !== "off" ||
              capturedPhoto.faceBlur.manualStrokes > 0 ||
              detailPhoto.faceBlur.method !== "off" ||
              detailPhoto.faceBlur.manualStrokes > 0,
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

      if (
        response.status === 429 ||
        payload.code === "RATE_LIMIT" ||
        payload.code === "DEVICE_RATE_LIMIT"
      ) {
        setRateLimitState({
          active: true,
          message:
            payload.error ??
            `Batas ${MAX_VERIFICATIONS_PER_HOUR} laporan per jam tercapai.`,
          retrySeconds: 300,
        });
        return;
      }

      if (
        response.status === 409 ||
        payload.code === "STALE_PROGRESS_CLAIM"
      ) {
        setStaleClaimError(
          payload.error ??
            "Klaim progres terbaru proyek berubah saat Anda mengambil foto. Muat ulang agar penilaian terikat pada klaim terbaru.",
        );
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

  const blocked = blockedReason ?? (resolution && isNewAccount ? "Cek perbaikan memerlukan akun warga berusia minimal 7 hari." : undefined);
  if (blocked && !submittedResult) {
    return (
      <section className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-bold">Penilaian {project.code}</h1>
        <p className="my-4 text-sm">{blocked}</p>
        <Link className="inline-flex min-h-11 items-center font-semibold text-field-green-dark underline" href={"/proyek/" + project.code + "#verifikasi-warga"}>
          Kembali ke penilaian warga
        </Link>
      </section>
    );
  }

  return (
    <div className="w-full bg-white py-5 sm:py-8">
      <div className="mx-auto w-full max-w-[1040px] px-4 sm:px-8">
        <header className="relative rounded-[28px] bg-[#0B1F3B] px-5 py-6 text-white sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full border border-white/25 px-3 py-1 text-xs font-bold text-white tabular">
                  {project.code}
                </span>
                <h1 className="text-2xl font-bold leading-tight tracking-tight md:text-4xl">
                  {resolution ? "Cek perbaikan temuan" : peer ? "Cek ulang temuan warga" : "Verifikasi Lapangan"}
                </h1>
              </div>
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#DCE8DA]">
                <MapPin size={14} className="shrink-0" aria-hidden="true" />
                <span>{project.title}, {project.locationLabel}</span>
              </p>
            </div>
            <StatusBadge badge={currentProjectBadge} />
          </div>
          {resolution && step < 4 && (
            <p className="mt-3 border-t border-white/20 pt-3 text-sm text-white">
              Temuan {resolution.claimLabel}. Ambil dua foto baru di bagian yang dilaporkan, maksimal 50 m dari bukti asal.
              Cek ini sekaligus menjadi penilaian Anda pada progres terbaru.
            </p>
          )}
          {peer && step < 4 && (
            <p className="mt-3 border-t border-white/20 pt-3 text-sm text-white">
              Temuan {peer.userLabel} · {peer.createdAtLabel}. Ambil dua foto baru di lokasi, lalu bandingkan hasilnya.
            </p>
          )}
        </header>

        {user !== null && step < 4 && (
          <nav aria-label="Tahapan verifikasi lapangan" className="mt-4 rounded-[24px] border border-[#DCE8DA] bg-[#EBF3EA]/75 px-4 py-4 sm:px-6">
            <p className="mb-2.5 text-xs font-bold text-navy">Langkah {step} dari {stepItems.length}</p>
            <ol className="grid grid-cols-3 gap-2.5">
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
                        className="flex min-h-11 w-full items-center justify-between rounded-full border border-[#DCE8DA] bg-white px-3 text-left text-xs font-semibold text-field-green-dark transition-colors hover:border-[#2F6E38] hover:bg-[#EBF3EA] sm:px-4"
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
                    className={`flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold sm:px-4 ${
                      isCurrent
                        ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                        : "border-[#E2E8E4] bg-white text-muted"
                    }`}
                  >
                    <span className="tabular">{item.label}</span>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <div className="mt-3 border-b border-[#E6ECE8] px-1 py-3 sm:px-2">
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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted hover:text-navy"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Kembali ke detail proyek</span>
                </button>
              ) : (
                <Link
                  href={`/proyek/${project.code}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted hover:text-navy"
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
              {user ? (
                <Link
                  href={`/masuk?next=${encodeURIComponent(checkPath)}`}
                  className="inline-flex min-h-11 items-center px-1.5 font-semibold text-field-green-dark underline underline-offset-4 hover:text-navy"
                >
                  Ganti akun
                </Link>
              ) : null}

              {user !== null && DEMO_TOOLS_ENABLED && step < 4 ? (
                <button
                  type="button"
                  aria-expanded={demoBarOpen}
                  onClick={() => setDemoBarOpen((prev) => !prev)}
                  className="ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-3.5 text-xs font-semibold text-[#256B28] transition-colors hover:bg-[#DCE8DA]"
                >
                  <SlidersHorizontal size={12} aria-hidden="true" />
                  <span>Mode Uji Demo</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-navy tabular">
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

          {confirmExitOpen ? (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#EAD39C] bg-[#FDF3D7] px-4 py-3 text-xs"
            >
              <p className="font-semibold text-navy">
                Anda memiliki foto atau catatan yang belum dikirim. Tetap keluar dari halaman cek lapangan?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(false)}
                  className="min-h-11 rounded-full border border-[#DCE3DF] bg-white px-4 font-semibold text-navy hover:bg-[#F4F7F5]"
                >
                  Lanjutkan cek lapangan
                </button>
                <Link
                  href={`/proyek/${project.code}`}
                  className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 font-semibold text-white hover:bg-navy-soft"
                >
                  Ya, kembali ke detail proyek
                </Link>
              </div>
            </div>
          ) : null}

          {user !== null && DEMO_TOOLS_ENABLED && demoBarOpen && step < 4 ? (
            <div className="mt-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-navy">
                  Simulasi Skenario Lapangan (Mode Uji Demo)
                </p>
                <button
                  type="button"
                  disabled={geoLoading}
                  onClick={handleRequestRealGps}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-3.5 text-xs font-semibold text-navy hover:bg-[#EBF3EA] disabled:opacity-60"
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
                      className={`min-h-11 rounded-full border px-4 text-xs font-semibold transition-colors tabular ${
                        active
                          ? "border-navy bg-navy text-white"
                          : "border-[#DCE3DF] bg-white text-navy hover:border-navy"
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

        {user === null ? (
          <section
            aria-labelledby="gate-login-heading"
            className="mt-5 rounded-[28px] border border-[#E4EAE6] bg-white p-6 shadow-[0_14px_40px_rgba(11,31,59,0.05)] sm:p-8"
          >
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-3.5 py-1.5 text-xs font-bold text-field-green-dark">
                <LogIn size={14} aria-hidden="true" />
                <span>Masuk diperlukan sebelum mulai</span>
              </div>
              <h2
                id="gate-login-heading"
                className="mt-4 text-xl font-bold tracking-tight text-navy sm:text-2xl"
              >
                Masuk dulu sebelum mengambil bukti lapangan
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Verifikasi lokasi GPS dan dua foto kamera hanya dapat dikirim dengan akun warga yang aktif. Masuk di awal agar foto yang Anda ambil tidak hilang saat berpindah halaman.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href={`/masuk?next=${encodeURIComponent(checkPath)}`}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  <LogIn size={16} aria-hidden="true" />
                  <span>Masuk untuk tambah bukti</span>
                </Link>
                <Link
                  href={`/proyek/${project.code}/lapor`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-5 text-sm font-semibold text-[#256B28] transition-colors hover:bg-[#DCE8DA]"
                >
                  Buka draf LAPOR! tanpa masuk
                </Link>
                <Link
                  href={`/proyek/${project.code}`}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-5 text-sm font-semibold text-navy transition-colors hover:bg-[#F4F7F5]"
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Kembali ke detail {project.code}</span>
                </Link>
              </div>

              {DEMO_TOOLS_ENABLED && demoLoginEnabled ? (
                <div className="mt-6 border-t border-[#E6ECE8] pt-4">
                  <p className="text-xs font-medium text-muted">
                    Alat demo lokal aktif: Anda dapat memakai akun contoh untuk uji coba cepat.
                  </p>
                  <button
                    type="button"
                    disabled={quickLoginLoading}
                    onClick={handleQuickLoginWarga}
                    className="mt-2.5 inline-flex min-h-11 items-center rounded-full border border-[#DCE3DF] bg-[#F4F7F5] px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA] disabled:opacity-60"
                  >
                    {quickLoginLoading
                      ? "Memproses..."
                      : "Masuk Cepat Warga #701"}
                  </button>
                  {quickLoginError ? (
                    <p className="mt-2 text-xs font-medium text-[#B82323]">
                      {quickLoginError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {!resolution && !peer && step === 1 && project.findings.some(f => f.reviewReady) && (
          <aside className="mt-5 rounded-xl border border-line bg-surface p-4 text-sm leading-relaxed text-navy">
            <h2 className="font-bold">Ingin memeriksa perbaikan yang dilaporkan desa?</h2>
            <p>Setiap akun hanya bisa menilai sekali per putaran. Pilih temuan sebelum mengambil foto agar hasil cek ikut menentukan penyelesaiannya.</p>
            <Link href={"/proyek/" + project.code + "#tindak-lanjut"}
              className="inline-flex min-h-11 items-center font-semibold text-field-green-dark underline underline-offset-4">
              Pilih temuan warga
            </Link>
          </aside>
        )}
        {user !== null && step === 1 ? (
          <LangkahLokasi
            project={project}
            user={user}
            activeGeo={activeGeo}
            geoLoading={geoLoading}
            geoMessage={geoMessage}
            isGeoPending={isGeoPending}
            isLocationDenied={isLocationDenied}
            requireAccurateLocation={!!peer || !!resolution}
            isLowAccuracy={isLowAccuracy}
            isOutsideRadius={isOutsideRadius}
            isNewAccount={isNewAccount}
            onRequestGps={handleRequestRealGps}
            onSimulateInside={() => handleSelectScenario("normal")}
            onContinue={() => setStep(2)}
          />
        ) : null}

        {user !== null && step === 2 ? (
          <section className="mt-5 rounded-[28px] border border-[#E4EAE6] bg-white p-5 shadow-[0_14px_40px_rgba(11,31,59,0.05)] sm:p-8">
            <div className="flex flex-col gap-3 border-b border-[#E6ECE8] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-navy">
                  Ambil foto lapangan langsung
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Foto diambil langsung di lokasi (tanpa unggah galeri) untuk menjaga keaslian waktu dan koordinat. Hindari memotret wajah orang.
                </p>
              </div>
              <span className="shrink-0 self-start whitespace-nowrap rounded-full border border-[#E6ECE8] bg-[#F4F7F5] px-4 py-2 text-xs font-semibold text-navy tabular sm:self-auto">
                Jarak tercatat {activeGeo.distanceM} m
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#DCE8DA] bg-[#EBF3EA] px-4 py-3.5">
              <div className="flex items-start gap-2.5">
                <EyeOff
                  size={18}
                  className="mt-0.5 shrink-0 text-field-green-dark"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-navy">
                    Sensor tubuh dan wajah otomatis
                  </p>
                  <p className="mt-0.5 text-xs text-field-green-dark">
                    Orang yang terdeteksi ditutup dengan siluet hitam di perangkat Anda. Periksa kedua foto dan gunakan kuas jika ada bagian yang terlewat.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={faceBlurEnabled}
                onClick={() => setFaceBlurEnabled((prev) => !prev)}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border border-[#DCE8DA] bg-white px-3.5 text-xs font-bold text-navy transition-colors hover:border-[#4E9A47]"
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

            {isCameraUnavailable && !detailPhoto ? (
              <div className="mt-5 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-5">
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
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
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
                        className="min-h-11 rounded-full bg-navy px-4 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Gunakan Foto Simulasi Demo
                      </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {capturedPhoto ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <PhotoPrivacyEditor
                  photo={capturedPhoto}
                  label="Foto 1, gambaran luas"
                  alt={`Foto 1, gambaran luas, proyek ${project.code}`}
                  applyStrokes={applyManualBlackoutToPhoto}
                  onChange={setCapturedPhoto}
                />
                {detailPhoto ? (
                  <PhotoPrivacyEditor
                    photo={detailPhoto}
                    label="Foto 2, detail pekerjaan"
                    alt={`Foto 2, detail pekerjaan, proyek ${project.code}`}
                    applyStrokes={applyManualBlackoutToPhoto}
                    onChange={setDetailPhoto}
                  />
                ) : (
                  <figure className="overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5]">
                    <div className="flex aspect-[4/3] items-center justify-center px-4 text-center text-sm text-muted">
                      Belum diambil
                    </div>
                    <figcaption className="border-t border-[#E6ECE8] bg-white px-3.5 py-3 text-xs font-semibold text-navy">
                      Foto 2, detail pekerjaan
                    </figcaption>
                  </figure>
                )}
              </div>
            ) : null}

            {!isCameraUnavailable && !detailPhoto ? (
              <div className="mt-5 space-y-4">
                <p className="text-sm font-semibold text-navy">
                  {capturedPhoto
                    ? "Foto 2 dari 2: dekatkan kamera ke detail pekerjaan, misalnya permukaan cor, sambungan, atau ukuran."
                    : "Foto 1 dari 2: ambil gambaran luas lokasi proyek. Foto papan proyek saja tidak dihitung sebagai bukti."}
                </p>
                {captureError ? (
                  <p role="alert" className="text-sm font-semibold text-status-red">
                    {captureError}
                  </p>
                ) : null}
                {cameraActive ? (
                  <div className="overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-navy">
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
                        className="min-h-11 rounded-full border border-[#2D4566] px-4 text-xs font-semibold text-white hover:bg-navy-soft"
                      >
                        Tutup kamera
                      </button>
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={handleCaptureFromWebcam}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-field-green-dark px-5 text-sm font-semibold text-white hover:bg-navy disabled:opacity-60"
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
                  <div className="rounded-[20px] border border-dashed border-[#DCE3DF] bg-[#F4F7F5] p-6 text-center">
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
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
                      >
                        <Camera size={16} aria-hidden="true" />
                        <span>Buka Kamera Perangkat</span>
                      </button>
                      {DEMO_TOOLS_ENABLED ? (
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={handleCaptureDemoPhoto}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-5 text-sm font-semibold text-[#256B28] transition-colors hover:bg-[#DCE8DA] disabled:opacity-60"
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
                <div className="overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5]">
                  <div className="px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={showTechMeta}
                      onClick={() => setShowTechMeta((prev) => !prev)}
                      className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-navy hover:text-field-green-dark"
                    >
                      {showTechMeta ? (
                        <ChevronUp size={14} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={14} aria-hidden="true" />
                      )}
                      <span>Lihat rincian teknis foto (dHash &amp; privasi)</span>
                    </button>

                    {showTechMeta ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#E2E8E4] pt-3 text-xs sm:grid-cols-3">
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
                          <p className="text-muted">Privasi sensor tubuh</p>
                          <p className="mt-0.5 text-sm font-bold text-field-green-dark">
                            {capturedPhoto.faceBlur.method === "off" &&
                            capturedPhoto.faceBlur.manualStrokes === 0
                              ? "Sensor dimatikan"
                              : capturedPhoto.faceBlur.method === "unavailable" &&
                                  capturedPhoto.faceBlur.manualStrokes === 0
                                ? "Sensor otomatis tidak siap"
                                : capturedPhoto.faceBlur.facesBlurred > 0
                                  ? `${capturedPhoto.faceBlur.facesBlurred} area orang/sapuan ditutup blok hitam`
                                  : "Tidak ada orang yang terdeteksi"}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-surface p-4 text-sm leading-relaxed text-navy">
                  <input type="checkbox" checked={checkedPhotos} onChange={e => setCheckedPhotos(e.target.checked)}
                    className="mt-1 size-4 shrink-0 accent-field-green-dark" />
                  Saya sudah memeriksa kedua foto, termasuk wajah, pantulan dan informasi pribadi yang perlu ditutup.
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCapturedPhoto(null);
                      setDetailPhoto(null);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-5 text-sm font-semibold text-navy hover:bg-[#F4F7F5]"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Ulangi kedua foto</span>
                  </button>
                  <button
                    type="button"
                    disabled={!checkedPhotos}
                    onClick={() => setStep(3)}
                    className="disabled:cursor-not-allowed disabled:opacity-50 min-h-11 rounded-full bg-field-green-dark px-6 text-sm font-semibold text-white transition-colors hover:bg-navy"
                  >
                    Lanjut ke penilaian
                  </button>
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex items-center justify-between border-t border-[#E6ECE8] pt-4">
              <button
                type="button"
                onClick={() => {
                  stopWebcamStream();
                  setStep(1);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:text-navy"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Kembali ke cek lokasi</span>
              </button>
            </div>
          </section>
        ) : null}

        {user !== null && step === 3 ? (
          <form
            onSubmit={handleSubmitVerification}
            className="mt-5 rounded-[28px] border border-[#E4EAE6] bg-white p-5 shadow-[0_14px_40px_rgba(11,31,59,0.05)] sm:p-8"
          >
            <div className="border-b border-[#E6ECE8] pb-4">
              <h2 className="text-xl font-bold tracking-tight text-navy">
                Penilaian kondisi lapangan
              </h2>
              <p className="mt-1 text-sm text-muted">
                {project.latestProgressPct === null ? "Belum ada laporan progres desa. Catat kondisi di lokasi."
                  : "Desa melaporkan progres fisik " + project.latestProgressPct + "%. Bandingkan dengan kondisi di lokasi."}
              </p>
            </div>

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
                      className={`cursor-pointer rounded-[20px] border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                        selected
                          ? "border-navy bg-[#EBF3EA]"
                          : "border-[#E6ECE8] bg-[#F4F7F5] hover:border-navy"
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
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                      signPresent === option.value
                        ? "border-navy bg-[#EBF3EA] text-navy"
                        : "border-[#E6ECE8] bg-[#F4F7F5] text-navy hover:border-navy"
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

            {measurement && (
              <>
                <VolumeInput target={measurement} optional value={observedVolume} onChange={setObservedVolume} />
                {invalidVolume && physicalState === "sudah_selesai" && observed === 0 && (
                  <p role="alert" className="mt-2 text-xs text-status-red">Pekerjaan selesai tidak bisa berjumlah nol. Kosongkan jika belum bisa mengukur.</p>
                )}
                {invalidVolume && physicalState === "belum_ada" && (
                  <p className="mt-2 text-xs text-status-red">Jika pekerjaan belum ada, isi 0 atau kosongkan volume.</p>
                )}
              </>
            )}

            <fieldset className="mt-6">
              <legend className="text-sm font-bold text-navy">
                2. {project.latestProgressPct === null ? "Apakah pekerjaan sesuai rencana proyek?" : "Apakah kondisi lapangan sesuai dengan laporan desa?"}
              </legend>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label
                  className={`cursor-pointer rounded-[20px] border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                    verdict === "sesuai"
                      ? "border-field-green bg-[#EBF3EA]"
                      : "border-[#E6ECE8] bg-[#F4F7F5] hover:border-navy"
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
                  className={`cursor-pointer rounded-[20px] border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy ${
                    verdict === "tidak_sesuai"
                      ? "border-status-red bg-status-red-bg"
                      : "border-[#E6ECE8] bg-[#F4F7F5] hover:border-navy"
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
                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[20px] border px-4 py-3 text-sm font-medium transition-colors ${
                          selected
                            ? "border-navy bg-[#EBF3EA] font-semibold text-navy"
                            : "border-[#E6ECE8] bg-[#F4F7F5] text-navy hover:border-navy"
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

            {contradictionMessage ? (
              <div
                role="alert"
                className="mt-6 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg p-4"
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

            {resolution && (
              <fieldset className="mt-6">
                <legend className="text-sm font-bold text-navy">Apakah masalah yang dilaporkan sudah teratasi?</legend>
                <ul className="my-3 space-y-2 border-l-2 border-field-green pl-3 text-sm text-muted">
                  {project.publicVerifications.filter(v => resolution.evidenceIds.includes(v.id)).map(v => (
                    <li key={v.id} className="break-words">{v.note || v.createdAtLabel}</li>
                  ))}
                </ul>
                {(["teratasi", "masih_ada"] as const).map(value => (
                  <label key={value} className="mt-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm font-semibold has-[:checked]:border-field-green has-[:checked]:bg-sage">
                    <input type="radio" name="resolutionVerdict" required value={value} className="accent-field-green-dark"
                      checked={resolutionVerdict === value} onChange={() => setResolutionVerdict(value)} />
                    {value === "teratasi" ? "Sudah teratasi di lokasi yang saya periksa" : "Masalah masih ada"}
                  </label>
                ))}
                {resolutionVerdict === "teratasi" && (verdict !== "sesuai" || physicalState === "belum_ada") &&
                  <p role="alert" className="mt-2 text-sm text-status-red">Konfirmasi perlu kondisi fisik yang terlihat dan sesuai dengan progres terbaru.</p>}
              </fieldset>
            )}
            {peer && (
              <fieldset className="mt-6">
                <legend className="text-sm font-bold text-navy">3. Bagaimana hasil cek ulang temuan {peer.userLabel}?</legend>
                <div className="my-3 border-l-2 border-field-green pl-3 text-sm leading-relaxed">
                  <p className="text-xs text-muted">{peer.createdAtLabel}</p>
                  <p className="break-words">{peer.note || (peer.verdict === "sesuai" ? "Sesuai dengan laporan desa" : "Tidak sesuai dengan laporan desa")}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(peerLabels) as PeerVerdict[]).map(option => (
                    <label key={option} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-semibold has-[:checked]:border-field-green has-[:checked]:bg-sage">
                      <input type="radio" name="peerVerdict" required value={option} className="accent-field-green-dark"
                        checked={peerVerdict === option} onChange={() => setPeerVerdict(option)} />
                      {peerLabels[option]}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">Pilih “Ada perkembangan” jika kondisi berubah sejak temuan itu dikirim. Penilaian ini memakai dua foto yang baru Anda ambil.</p>
              </fieldset>
            )}

            <div className="mt-6">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="verification-note"
                  className="text-sm font-bold text-navy"
                >
                  {verdict === "tidak_sesuai"
                    ? "Catatan faktual lapangan (wajib)"
                    : "Catatan singkat lapangan (opsional)"}
                </label>
                <span className="text-xs text-muted tabular">
                  {note.length}/280
                </span>
              </div>
              {verdict === "tidak_sesuai" ? (
                <p id="verification-note-help" className="mt-1 text-xs text-muted">
                  Tulis fakta yang kamu lihat, tanpa nama orang. Minimal 10 karakter, maksimal 280 karakter.
                </p>
              ) : null}
              <textarea
                id="verification-note"
                rows={3}
                maxLength={280}
                aria-describedby={
                  verdict === "tidak_sesuai" ? "verification-note-help" : undefined
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  verdict === "tidak_sesuai"
                    ? "Tulis fakta yang kamu lihat, tanpa nama orang. Contoh: Panjang jalan dicor sekitar 180 m, ujung timur masih tanah."
                    : "Tulis fakta yang kamu lihat, tanpa nama orang."
                }
                className="mt-2 w-full rounded-[20px] border border-[#DCE3DF] bg-[#F4F7F5] px-4 py-3 text-sm text-navy placeholder:text-subtle focus:border-field-green"
              />
            </div>

            {aiEnabled && <WritingHelp kind="note" project={project} value={note} volume={observed} change={setNote} />}

            {staleClaimError ? (
              <div
                role="alert"
                className="mt-6 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-5"
              >
                <h3 className="text-base font-bold text-status-amber">
                  Klaim progres proyek telah berubah
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-navy">
                  {staleClaimError}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Muat ulang klaim terbaru</span>
                  </button>
                </div>
              </div>
            ) : null}

            {rateLimitState.active ? (
              <div
                role="alert"
                className="mt-6 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-5"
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
                    className="min-h-11 rounded-full bg-navy px-4 text-xs font-semibold text-white hover:bg-navy-soft"
                  >
                    Matikan simulasi batas dan uji kirim ulang
                  </button>
                  ) : null}
                  <Link
                    href={`/proyek/${project.code}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
                  >
                    Kembali ke halaman proyek
                  </Link>
                </div>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="mt-5 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-sm font-medium text-status-red"
              >
                {submitError}
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECE8] pt-5">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:text-navy"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Kembali ke foto lapangan</span>
              </button>

              <div className="flex flex-wrap items-center gap-3">
                {!isStep3SelectionComplete ? (
                  <span className="text-xs font-medium text-muted">
                    {verdict === "tidak_sesuai" &&
                    mismatchReason !== null &&
                    trimmedNoteLength < 10
                      ? "Tulis catatan faktual minimal 10 karakter sebelum mengirim"
                      : resolution && !resolutionVerdict ? "Pilih hasil cek perbaikan" : invalidVolume ? "Periksa volume pekerjaan" : peer && !peerVerdict ? "Pilih hasil cek ulang" : "Pilih kondisi fisik dan penilaian Anda terlebih dahulu"}
                  </span>
                ) : null}
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !isStep3SelectionComplete ||
                    contradictionMessage !== null
                  }
                  className="min-h-11 rounded-full bg-field-green-dark px-6 text-sm font-semibold text-white transition-colors hover:bg-navy disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting
                    ? "Mengirim laporan..."
                    : resolution ? "Kirim cek perbaikan" : peer ? "Kirim hasil cek ulang" : "Kirim Verifikasi Lapangan"}
                </button>
              </div>
            </div>
          </form>
        ) : null}

        {user !== null && step === 4 && submittedResult ? (
          <HasilTerkirim
            project={project}
            result={submittedResult}
            publicRecord={submittedPublicRecord}
          />
        ) : null}
      </div>
    </div>
  );
}
