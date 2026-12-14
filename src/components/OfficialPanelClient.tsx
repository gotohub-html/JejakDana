"use client";

import { VolumeInput } from "./VolumeInput";
import { measuredProgress, workTarget, parseVolume, volumePct, progressDecreased, volumeText } from "@/lib/work-progress";
import { LOW_GPS_ACCURACY_M } from "@/lib/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  LogOut,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { detectDuplicatePhoto } from "@/lib/anomaly";
import {
  applyManualBlackoutToPhoto,
  processFieldPhotoFromSource,
  type CapturedFieldPhoto,
} from "@/lib/camera";
import { warmupPersonPrivacyEngine } from "@/lib/person-privacy";
import { DEMO_TOOLS_ENABLED as demoConfigured } from "@/lib/demo-tools";
import { readDeviceLocation } from "@/lib/device-location";
import { projectGeofence, offsetCoordinatesMeters } from "@/lib/geo";
import { ARCHIVE_ROAD_CM02_DHASH } from "@/lib/seed-data";
import { performClientLogout, useSyncedSession } from "@/lib/session-events";
import {
  GEOFENCE_RADIUS_M,
  type BadgeKind,
  type ComputedProject,
  type DemoUser,
  type ProgressUpdate,
} from "@/lib/types";
import { PhotoPrivacyEditor } from "./PhotoPrivacyEditor";
import { ProjectLocationMap } from "./ProjectLocationMap";
import { StatusBadge } from "./StatusBadge";
import { HakJawabTab } from "./kelola/HakJawabTab";
import { TerminTab } from "./kelola/TerminTab";
import { ProjectPicker } from "./kelola/ProjectPicker";

export type OfficialPanelTab = "progres" | "pencairan" | "hak_jawab";

interface OfficialPanelClientProps {
  readonly initialProjects: readonly ComputedProject[];
  readonly initialUser: DemoUser | null;
  readonly initialProjectCode?: string;
  readonly initialTab?: OfficialPanelTab;
}

type GpsSimMode = "within" | "outside";

interface DuplicateMatch {
  readonly matchedCode: string;
  readonly matchedTitle: string;
  readonly matchedYear: number;
  readonly similarityPct: number;
}

interface UploadOutcome {
  readonly progress: ProgressUpdate;
  readonly project: ComputedProject;
  readonly duplicateWarning: DuplicateMatch | null;
}

const URGENCY_ORDER: Record<BadgeKind, number> = {
  perlu_tindak_lanjut: 0,
  belum_ada_bukti: 1,
  perlu_dicek: 2,
  terverifikasi_lokasi: 3,
};

function sortProjectsByUrgency(
  list: readonly ComputedProject[],
): readonly ComputedProject[] {
  return [...list].sort((a, b) => {
    const rankA = URGENCY_ORDER[a.badge];
    const rankB = URGENCY_ORDER[b.badge];
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    if (b.fiscalYear !== a.fiscalYear) {
      return b.fiscalYear - a.fiscalYear;
    }
    const gapA = a.gapPoints ?? -1;
    const gapB = b.gapPoints ?? -1;
    if (gapB !== gapA) {
      return gapB - gapA;
    }
    return a.code.localeCompare(b.code);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Gagal memuat berkas gambar proyek untuk diproses."));
    img.src = src;
  });
}

function syncPanelQueryParams(code: string, tab: OfficialPanelTab): void {
  if (typeof window === "undefined") {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  params.set("proyek", code);
  params.set("tab", tab);
  const nextUrl = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, "", nextUrl);
}

export function OfficialPanelClient({
  initialProjects,
  initialUser,
  initialProjectCode,
  initialTab = "progres",
}: OfficialPanelClientProps) {
  const router = useRouter();
  const [projects, setProjects] =
    useState<readonly ComputedProject[]>(initialProjects);
  const { user, setUser } = useSyncedSession(initialUser);
  const [authLoading, setAuthLoading] = useState(false);
  const [logoutWarning, setLogoutWarning] = useState<{
    readonly message: string;
    readonly pendingSync: boolean;
  } | null>(null);

  const urgencyProjects = useMemo(
    () => sortProjectsByUrgency(projects),
    [projects],
  );

  const defaultSelectedCode = useMemo(() => {
    if (initialProjectCode) {
      const matched = projects.find(
        (p) => p.code.toUpperCase() === initialProjectCode.toUpperCase(),
      );
      if (matched) {
        return matched.code;
      }
    }
    return urgencyProjects[0]?.code ?? "";
  }, [initialProjectCode, projects, urgencyProjects]);

  const [activeTab, setActiveTab] = useState<OfficialPanelTab>(initialTab);
  const [selectedCode, setSelectedCode] = useState<string>(defaultSelectedCode);


  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialProjectCode) {
      const matched = projects.find(
        (p) => p.code.toUpperCase() === initialProjectCode.toUpperCase(),
      );
      if (matched) {
        setSelectedCode(matched.code);
      }
    }
  }, [initialProjectCode, projects]);

  const selectedProject = useMemo(() => {
    return (
      projects.find((p) => p.code === selectedCode) ??
      urgencyProjects[0] ??
      projects[0]
    );
  }, [projects, selectedCode, urgencyProjects]);

  const DEMO_TOOLS_ENABLED = demoConfigured && selectedProject?.villageInfo?.isDemo === true;
  const [showDemoOptions, setShowDemoOptions] = useState<boolean>(false);
  const [gpsMode, setGpsMode] = useState<GpsSimMode>("within");
  const [faceBlurEnabled, setFaceBlurEnabled] = useState<boolean>(true);
  const [deviceGeo, setDeviceGeo] = useState<{
    readonly lat: number;
    readonly lng: number;
    readonly accuracyM: number;
  } | null>(null);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState<boolean>(false);
  const [capturedPhoto, setCapturedPhoto] =
    useState<CapturedFieldPhoto | null>(null);
  const [duplicateAlert, setDuplicateAlert] = useState<DuplicateMatch | null>(
    null,
  );
  const [volumeInput, setVolumeInput] = useState("");
  const [manualPct, setManualPct] = useState<number>(
    selectedProject?.latestProgressPct ?? 0,
  );
  const [caption, setCaption] = useState<string>("");
  const [decreaseReason, setDecreaseReason] = useState<string>("");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgressBar, setUploadProgressBar] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadOutcome, setUploadOutcome] = useState<UploadOutcome | null>(
    null,
  );


  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  function stopCameraStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const simulatedCoords = useMemo(() => {
    if (!selectedProject) {
      return { lat: -7.0512, lng: 110.4381, distanceM: 14, withinGeofence: true };
    }
    const offset =
      gpsMode === "within"
        ? offsetCoordinatesMeters(selectedProject.lat, selectedProject.lng, 10, 10)
        : offsetCoordinatesMeters(selectedProject.lat, selectedProject.lng, 0, 84);
    const check = projectGeofence(offset.lat, offset.lng, selectedProject);
    return {
      lat: offset.lat,
      lng: offset.lng,
      distanceM: check.distanceM,
      withinGeofence: check.withinGeofence,
    };
  }, [selectedProject, gpsMode]);

  const coords = useMemo(() => {
    if (DEMO_TOOLS_ENABLED) {
      return { ...simulatedCoords, accuracyM: 11 };
    }
    if (!deviceGeo || !selectedProject) {
      return null;
    }
    const check = projectGeofence(deviceGeo.lat, deviceGeo.lng, selectedProject);
    return { ...deviceGeo, distanceM: check.distanceM, withinGeofence: check.withinGeofence };
  }, [DEMO_TOOLS_ENABLED, deviceGeo, selectedProject, simulatedCoords]);

  const isOfficialRole = user?.role === "perangkat_desa";

  const prevProgressPct = selectedProject?.latestProgressPct ?? null;
  const measurement = workTarget(selectedProject);
  const completedVolume = parseVolume(volumeInput);
  const progressPct = measurement ? volumePct(measurement, completedVolume) : manualPct;
  const previousVolume = selectedProject?.latestPhoto?.completedVolume;
  const isProgressDecreased = progressPct !== null &&
    progressDecreased(selectedProject?.latestPhoto, progressPct, completedVolume);
  const decreaseReasonValid =
    !isProgressDecreased || decreaseReason.trim().length >= 8;


  function handleTabChange(nextTab: OfficialPanelTab) {
    setActiveTab(nextTab);
    if (selectedProject) {
      syncPanelQueryParams(selectedProject.code, nextTab);
    }
  }

  function handleSelectProject(code: string) {
    stopCameraStream();
    setSelectedCode(code);
    syncPanelQueryParams(code, activeTab);
    const nextProject = projects.find((p) => p.code === code);
    setCapturedPhoto(null);
    setDuplicateAlert(null);
    setUploadOutcome(null);
    setUploadError(null);
    setCameraError(null);
    setCaption("");
    setDecreaseReason("");
    setVolumeInput("");
    setManualPct(nextProject?.latestProgressPct ?? 0);
  }

  async function handleLogout() {
    setAuthLoading(true);
    try {
      const result = await performClientLogout();
      if (result.cookieCleared) {
        setUser(null);
      }
      if (result.ok) {
        setLogoutWarning(null);
        router.refresh();
      } else if (result.cookieCleared && !result.revokedPersisted) {
        setLogoutWarning({
          message:
            result.error ??
            "Sesi di perangkat ini sudah dihapus, tetapi pencabutan sesi di server belum tersimpan. Klik Sinkronkan pencabutan saat koneksi pulih.",
          pendingSync: true,
        });
        router.refresh();
      } else {
        setLogoutWarning({
          message: result.error ?? "Gagal keluar dari sesi di server.",
          pendingSync: false,
        });
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSyncRevocation() {
    setAuthLoading(true);
    try {
      const result = await performClientLogout();
      if (result.ok) {
        setLogoutWarning(null);
        router.refresh();
      } else {
        setLogoutWarning({
          message:
            result.error ??
            "Pencabutan sesi di server belum tersimpan. Coba klik Sinkronkan pencabutan saat koneksi pulih.",
          pendingSync: true,
        });
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleStartCamera() {
    if (!isOfficialRole) {
      return;
    }
    warmupPersonPrivacyEngine();
    if (!DEMO_TOOLS_ENABLED) {
      try {
        setDeviceGeo(await readDeviceLocation());
      } catch (err) {
        setCameraError(err instanceof Error ? err.message : "Lokasi belum terbaca.");
        return;
      }
    }
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraError(
        "Perangkat atau peramban ini tidak mendukung akses kamera langsung. Gunakan tombol ambil foto progres simulasi.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Izin kamera ditolak atau kamera tidak tersedia. Gunakan simulasi foto progres untuk melanjutkan uji.",
      );
    }
  }

  async function handleCaptureFromCamera() {
    if (!videoRef.current || !selectedProject || !isOfficialRole) {
      return;
    }
    setProcessingPhoto(true);
    setCameraError(null);
    setUploadOutcome(null);
    setUploadError(null);
    try {
      const location = DEMO_TOOLS_ENABLED ? coords : await readDeviceLocation();
      if (!location || !videoRef.current) throw new Error("Kamera atau lokasi belum siap.");
      if (!DEMO_TOOLS_ENABLED) setDeviceGeo(location);
      const gps = projectGeofence(location.lat, location.lng, selectedProject);
      const result = await processFieldPhotoFromSource({
        source: videoRef.current,
        projectCode: selectedProject.code,
        distanceLabel: gps.distanceM + " m",
        coordinates: { lat: location.lat, lng: location.lng },
        faceBlurEnabled,
      });
      setCapturedPhoto(result);
      const dup = detectDuplicatePhoto(
        result.photoHash,
        selectedProject.code,
        projects,
      );
      setDuplicateAlert(dup);
      stopCameraStream();
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : "Gagal memproses tangkapan kamera.",
      );
    } finally {
      setProcessingPhoto(false);
    }
  }

  async function handleSimulatePhoto(overrideHash?: string) {
    if (!selectedProject || !isOfficialRole) {
      return;
    }
    stopCameraStream();
    setProcessingPhoto(true);
    setCameraError(null);
    setUploadOutcome(null);
    setUploadError(null);
    try {
      const sourcePath = overrideHash
        ? "/images/road-concrete.webp"
        : selectedProject.heroImage;
      const img = await loadImageElement(sourcePath);
      const result = await processFieldPhotoFromSource({
        source: img,
        projectCode: selectedProject.code,
        distanceLabel: coords ? `${coords.distanceM} m` : "lokasi belum terbaca",
        coordinates: coords ? { lat: coords.lat, lng: coords.lng } : undefined,
        faceBlurEnabled,
        overrideHash,
      });
      setCapturedPhoto(result);
      const dup = detectDuplicatePhoto(
        result.photoHash,
        selectedProject.code,
        projects,
      );
      setDuplicateAlert(dup);
      if (caption.trim().length === 0) {
        setCaption(
          overrideHash
            ? `Pembaruan dokumentasi lapangan ${selectedProject.title} dengan foto uji arsip.`
            : `Pembaruan progres fisik ${selectedProject.title} di ${selectedProject.locationLabel}.`,
        );
      }
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : "Gagal memproses foto simulasi.",
      );
    } finally {
      setProcessingPhoto(false);
    }
  }

  async function handleSubmitProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject || !capturedPhoto || !isOfficialRole || progressPct === null || !decreaseReasonValid) {
      return;
    }
    if (!coords) {
      setUploadError("Lokasi HP belum terbaca. Aktifkan kamera lagi agar lokasi dibaca ulang.");
      return;
    }
    setUploadError(null);
    setIsUploading(true);
    setUploadProgressBar(25);

    const timer = window.setInterval(() => {
      setUploadProgressBar((prev) => (prev < 85 ? prev + 15 : prev));
    }, 120);

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProject.code)}/progress`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(measurement ? { completedVolume } : { progressPct }),
            caption: caption.trim(),
            photoDataUrl: capturedPhoto.dataUrl,
            photoHash: capturedPhoto.photoHash,
            lat: coords.lat,
            lng: coords.lng,
            gpsAccuracyM: coords.accuracyM,
            faceBlurApplied:
              capturedPhoto.faceBlur.method !== "off" ||
              capturedPhoto.faceBlur.manualStrokes > 0,
            decreaseReason: isProgressDecreased
              ? decreaseReason.trim()
              : undefined,
          }),
        },
      );

      const data = (await res.json()) as
        | UploadOutcome
        | { readonly error?: string };

      if (!res.ok) {
        const message =
          "error" in data && data.error
            ? data.error
            : "Gagal mengunggah progres lapangan.";
        setUploadError(message);
        return;
      }

      const outcome = data as UploadOutcome;
      setUploadProgressBar(100);
      setProjects((prev) =>
        prev.map((p) =>
          p.code === outcome.project.code ? outcome.project : p,
        ),
      );
      setUploadOutcome(outcome);
      setVolumeInput("");
      setCapturedPhoto(null);
      setDuplicateAlert(null);
      setCaption("");
      setDecreaseReason("");
      router.refresh();
    } catch {
      setUploadError("Terjadi gangguan jaringan saat mengunggah progres.");
    } finally {
      window.clearInterval(timer);
      setIsUploading(false);
    }
  }

  function handleRetryInsideRadius() {
    setGpsMode("within");
    setUploadOutcome(null);
    setCapturedPhoto(null);
    setDuplicateAlert(null);
    setUploadError(null);
  }

  function replaceProject(updated: ComputedProject) {
    setProjects((prev) => prev.map((p) => (p.code === updated.code ? updated : p)));
  }



  if (!selectedProject) {
    return (
      <div className="w-full bg-white px-5 py-12 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
        <p className="text-sm text-muted">
          Belum ada data proyek desa yang dimuat.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full bg-white px-5 py-8 sm:px-8 lg:px-16 xl:px-20 2xl:px-28 md:py-12">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-y-1 text-xs text-muted"
      >
        <Link href="/" className="hover:text-navy hover:underline">
          Beranda
        </Link>
        <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
          /
        </span>
        <span aria-current="page" className="font-semibold text-navy">Panel Perangkat Desa</span>
      </nav>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy md:text-[34px] md:leading-[1.15]">
          Panel Perangkat Desa
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted md:text-base">
          Kelola bukti progres, pencairan, dan hak jawab untuk proyek yang dipilih.
        </p>
      </div>

      {logoutWarning ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-xs font-medium text-status-red"
        >
          <p>{logoutWarning.message}</p>
          {logoutWarning.pendingSync ? (
            <button
              type="button"
              disabled={authLoading}
              onClick={handleSyncRevocation}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-4 text-xs font-semibold text-status-red transition-colors hover:bg-surface disabled:opacity-60"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>
                {authLoading ? "Menyinkronkan..." : "Sinkronkan pencabutan"}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {!isOfficialRole ? (
        <div
          role="region"
          aria-label="Gerbang akses perangkat desa"
          className="mt-4 flex flex-col justify-between gap-3 rounded-[24px] border border-[#EAD39C] bg-status-amber-bg p-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              size={20}
              className="mt-0.5 shrink-0 text-status-amber"
            />
            <div>
              <p className="text-sm font-bold text-navy">
                Panel ini khusus akun Perangkat Desa
              </p>
              <p className="mt-1 text-xs leading-relaxed text-status-amber">
                {user
                  ? `Akun aktif saat ini adalah ${user.name} (${user.roleLabel}). `
                  : "Anda belum masuk ke sesi aktif. "}
                Masuk sebagai Perangkat Desa untuk mengaktifkan pengunggahan
                progres, pencatatan termin pencairan, dan penerbitan hak jawab.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Link
              href="/masuk?next=/kelola"
              className="inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
            >
              Masuk sebagai perangkat desa
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#E4EAE6] bg-[#F4F7F5] px-4 py-2.5 text-xs font-semibold text-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Sesi aktif: {user.name} ({user.roleLabel})
            </span>
            <span className="rounded-full border border-[#DCE8DA] bg-white px-3 py-0.5 text-xs text-navy tabular">
              {selectedProject.villageInfo?.name} · TA {selectedProject.fiscalYear}
            </span>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={handleLogout}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy hover:bg-[#EBF3EA] disabled:opacity-60"
          >
            <LogOut size={13} />
            <span>{authLoading ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      )}

      {isOfficialRole && <div className="jd-task">
      <div className="relative mt-6 border-t border-line py-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white tabular">
                {selectedProject.code}
              </span>
              <span className="rounded-full border border-[#DCE3DF] bg-white px-3 py-1 text-xs font-semibold text-muted tabular">
                TA {selectedProject.fiscalYear}
              </span>
              <StatusBadge badge={selectedProject.badge} compact />
              {selectedProject.openFindingCount > 0 && (
                <Link href={"/proyek/" + selectedProject.code + "#tindak-lanjut"}
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
                  {selectedProject.openFindingCount} temuan belum selesai
                </Link>
              )}
              {selectedProject.validMismatchCount > 0 ? (
                <span className="rounded-full border border-[#F1C1C1] bg-status-red-bg px-3 py-1 text-xs font-semibold text-status-red tabular">
                  {selectedProject.validMismatchCount} laporan tidak sesuai pada putaran terbaru
                </span>
              ) : null}
              {selectedProject.findings.some(f => f.status === "terbuka") ? (
                <button type="button" className="jd-link" onClick={() => {
                  handleTabChange("hak_jawab");
                  requestAnimationFrame(() => document.getElementById("panel-hak_jawab")?.focus());
                }}>Tanggapi temuan</button>
              ) : null}
            </div>
            <h2 className="mt-2.5 break-words text-2xl font-bold leading-tight tracking-tight text-navy sm:text-3xl">
              {selectedProject.title}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted tabular">
              <span>{selectedProject.locationLabel}</span>
              <span>Cair {selectedProject.disbursedPct}%</span>
              <span>
                Fisik{" "}
                {selectedProject.latestProgressPct !== null
                  ? `${selectedProject.latestProgressPct}%`
                  : "Belum dilaporkan"}
              </span>
              <span>
                Selisih{" "}
                {selectedProject.gapPoints !== null
                  ? `${selectedProject.gapPoints} poin`
                  : "Belum diukur"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ProjectPicker
              projects={urgencyProjects}
              selectedCode={selectedProject.code}
              onSelect={handleSelectProject}
            />

            <Link
              href={`/proyek/${selectedProject.code}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#F4F7F5]"
            >
              <span>Lihat Halaman Publik</span>
              <ExternalLink size={13} />
            </Link>
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label="Menu pengelolaan perangkat desa"
        className="mt-5 grid grid-cols-1 gap-2 rounded-[24px] border border-[#E4EAE6] bg-[#F4F7F5] p-1.5 sm:inline-grid sm:grid-cols-3 sm:rounded-full"
      >
        <button
          type="button"
          aria-pressed={activeTab === "progres"}
          onClick={() => handleTabChange("progres")}
          className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === "progres"
              ? "bg-navy text-white shadow-xs"
              : "text-navy hover:bg-white"
          }`}
        >
          <Camera size={16} />
          <span>Unggah progres</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === "pencairan"}
          onClick={() => handleTabChange("pencairan")}
          className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === "pencairan"
              ? "bg-navy text-white shadow-xs"
              : "text-navy hover:bg-white"
          }`}
        >
          <ClipboardCheck size={16} />
          <span>Termin pencairan</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === "hak_jawab"}
          onClick={() => handleTabChange("hak_jawab")}
          className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-xs font-semibold transition-colors sm:text-sm ${
            activeTab === "hak_jawab"
              ? "bg-navy text-white shadow-xs"
              : "text-navy hover:bg-white"
          }`}
        >
          <MessageSquareText size={16} />
          <span>Hak jawab resmi</span>
        </button>
      </div>

      {activeTab === "progres" ? (
        <section className="mt-6 space-y-6">
          {isUploading ? (
            <div className="rounded-[24px] bg-navy p-6 text-white">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold">
                  Mengunggah bukti progres lapangan
                </h3>
                <span className="text-sm font-semibold tabular">
                  {uploadProgressBar}%
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#DCE9F7]">
                Menyimpan foto bertanda koordinat, waktu, dan sidik gambar
                untuk proyek {selectedProject.code}.
              </p>
              <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#173052]">
                <div
                  className="h-full rounded-full bg-field-green transition-all duration-150"
                  style={{ width: `${uploadProgressBar}%` }}
                />
              </div>
            </div>
          ) : null}

          {uploadOutcome ? (
            uploadOutcome.progress.withinGeofence ? (
              <div className="rounded-[24px] border border-[#DCE8DA] bg-[#EBF3EA] p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      size={22}
                      className="mt-0.5 shrink-0 text-field-green-dark"
                    />
                    <div>
                      <h3 className="text-lg font-bold text-navy">
                        Foto progres tercatat di dalam radius proyek
                      </h3>
                      <p className="mt-1 text-sm text-field-green-dark">
                        Bukti lapangan untuk {uploadOutcome.project.code}{" "}
                        berhasil diterbitkan dengan progres{" "}
                        <strong className="tabular">
                          {uploadOutcome.progress.progressPct}%
                          {measuredProgress(uploadOutcome.progress) && " (" + measuredProgress(uploadOutcome.progress) + ")"}
                        </strong>
                        .
                      </p>
                    </div>
                  </div>
                  <StatusBadge badge={uploadOutcome.project.badge} />
                </div>

                <div className="mt-4 grid gap-3 rounded-[20px] border border-[#DCE8DA] bg-white p-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-muted">Waktu pengambilan</p>
                    <p className="mt-0.5 font-semibold text-navy tabular">
                      {uploadOutcome.progress.capturedAtLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Jarak dari lokasi pekerjaan</p>
                    <p className="mt-0.5 font-semibold text-field-green-dark tabular">
                      {uploadOutcome.progress.distanceM} m (dalam radius 50 m)
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Sidik gambar dHash</p>
                    <p className="mt-0.5 font-semibold text-navy tabular">
                      {uploadOutcome.progress.photoHash}
                    </p>
                  </div>
                </div>

                {uploadOutcome.duplicateWarning ? (
                  <div className="mt-4 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg p-3.5 text-xs text-status-red">
                    Penanda otomatis aktif: foto memiliki kemiripan{" "}
                    <span className="font-bold tabular">
                      {uploadOutcome.duplicateWarning.similarityPct}%
                    </span>{" "}
                    dengan arsip {uploadOutcome.duplicateWarning.matchedCode}{" "}
                    (TA {uploadOutcome.duplicateWarning.matchedYear}).
                  </div>
                ) : null}

                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={`/proyek/${uploadOutcome.project.code}`}
                    className="inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                  >
                    Lihat di halaman publik
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadOutcome(null);
                      setCapturedPhoto(null);
                      setDuplicateAlert(null);
                    }}
                    className="min-h-11 rounded-full border border-[#DCE3DF] bg-white px-5 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
                  >
                    Unggah pembaruan lain
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-[24px] border border-[#EAD39C] bg-status-amber-bg p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      size={22}
                      className="mt-0.5 shrink-0 text-status-amber"
                    />
                    <div>
                      <h3 className="text-lg font-bold text-navy">
                        Lokasi pengambilan berada di luar radius 50 meter
                      </h3>
                      <p className="mt-1 text-sm text-status-amber">
                        Foto tercatat pada jarak{" "}
                        <strong className="tabular">
                          {uploadOutcome.progress.distanceM} m
                        </strong>{" "}
                        dari koordinat proyek dan memicu status{" "}
                        <strong>Perlu dicek</strong> agar publik mengetahui
                        lokasi pengambilan berbeda.
                      </p>
                    </div>
                  </div>
                  <StatusBadge badge={uploadOutcome.project.badge} />
                </div>

                <div className="mt-4 overflow-hidden rounded-[20px] border border-[#EAD39C] bg-white">
                  <ProjectLocationMap
                    route={uploadOutcome.project.route}
                    projectLat={uploadOutcome.project.lat}
                    projectLng={uploadOutcome.project.lng}
                    projectCode={uploadOutcome.project.code}
                    projectTitle={uploadOutcome.project.title}
                    pinColorHex="#256B28"
                    radiusM={GEOFENCE_RADIUS_M}
                    userPoint={{
                      lat: uploadOutcome.progress.lat,
                      lng: uploadOutcome.progress.lng,
                      label: `Titik foto (${uploadOutcome.progress.distanceM} m)`,
                      colorHex: "#D97706",
                    }}
                    heightClass="h-60"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECE8] bg-[#F4F7F5] px-4 py-2.5 text-xs text-muted tabular">
                    <span>
                      Area hijau menunjukkan batas 50 m dari {uploadOutcome.project.route ? "ruas" : "titik proyek"}{" "}
                      {uploadOutcome.project.code}
                    </span>
                    <span>
                      Titik foto: {uploadOutcome.progress.distanceM} m dari
                      lokasi pekerjaan
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleRetryInsideRadius}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
                  >
                    <RefreshCw size={14} />
                    <span>Ambil ulang di dalam radius</span>
                  </button>
                  <Link
                    href={`/proyek/${uploadOutcome.project.code}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-[#DCE3DF] bg-white px-5 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
                  >
                    Lihat di halaman publik
                  </Link>
                </div>
              </div>
            )
          ) : null}

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-navy">
                      Ambil / pilih foto progres lapangan
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Foto diproses di perangkat Anda. Periksa siluet hitam dan
                      tutup bagian yang terlewat dengan kuas sebelum mengunggah.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular ${
                      coords?.withinGeofence
                        ? "bg-[#EBF3EA] text-field-green-dark"
                        : "bg-status-amber-bg text-status-amber"
                    }`}
                  >
                    {coords ? `GPS ${coords.distanceM} m` : "GPS belum terbaca"}
                  </span>
                </div>

                <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] px-4 py-2.5">
                  <span className="text-xs font-semibold text-navy">
                    Sensor tubuh dan wajah otomatis
                  </span>
                  <input
                    type="checkbox"
                    disabled={!isOfficialRole}
                    checked={faceBlurEnabled}
                    onChange={(e) => setFaceBlurEnabled(e.target.checked)}
                    className="h-4 w-4 accent-field-green disabled:cursor-not-allowed"
                  />
                </label>

                <div className={`mt-4 grid gap-2.5 ${DEMO_TOOLS_ENABLED ? "sm:grid-cols-2" : ""}`}>
                  <button
                    type="button"
                    disabled={processingPhoto || !isOfficialRole}
                    onClick={handleStartCamera}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#DCE3DF] bg-[#F4F7F5] px-4 text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Camera size={15} />
                    <span>Aktifkan kamera perangkat</span>
                  </button>

                  {DEMO_TOOLS_ENABLED ? (
                  <button
                    type="button"
                    disabled={processingPhoto || !isOfficialRole}
                    onClick={() => handleSimulatePhoto()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-navy px-4 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload size={15} />
                    <span>
                      {processingPhoto
                        ? "Memproses foto..."
                        : "Ambil foto progres baru (Simulasi)"}
                    </span>
                  </button>
                  ) : null}
                </div>

                {logoutWarning ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-xs font-medium text-status-red"
        >
          <p>{logoutWarning.message}</p>
          {logoutWarning.pendingSync ? (
            <button
              type="button"
              disabled={authLoading}
              onClick={handleSyncRevocation}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-4 text-xs font-semibold text-status-red transition-colors hover:bg-surface disabled:opacity-60"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>
                {authLoading ? "Menyinkronkan..." : "Sinkronkan pencabutan"}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {!isOfficialRole ? (
                  <p className="mt-3 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg px-4 py-2.5 text-xs text-status-amber">
                    Aktifkan sesi Perangkat Desa di atas untuk mengambil dan
                    mengunggah foto progres.
                  </p>
                ) : null}

                {cameraError ? (
                  <p className="mt-3 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-2.5 text-xs text-status-red">
                    {cameraError}
                  </p>
                ) : null}

                {cameraOpen ? (
                  <div className="mt-4 overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-navy p-3.5">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="max-h-72 w-full rounded-xl object-cover"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={processingPhoto || !isOfficialRole}
                        onClick={handleCaptureFromCamera}
                        className="min-h-11 rounded-full bg-field-green-dark px-5 text-xs font-semibold text-white hover:bg-navy disabled:opacity-50"
                      >
                        Ambil foto dari kamera
                      </button>
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="min-h-11 rounded-full border border-[#2D4566] bg-[#162C4B] px-5 text-xs font-semibold text-white"
                      >
                        Tutup kamera
                      </button>
                    </div>
                  </div>
                ) : null}

                {DEMO_TOOLS_ENABLED ? (
                <div className="mt-5 border-t border-[#E6ECE8] pt-4">
                  <button
                    type="button"
                    aria-expanded={showDemoOptions}
                    onClick={() => setShowDemoOptions((prev) => !prev)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-[#DCE3DF] bg-[#F4F7F5] px-4 text-left text-xs font-semibold text-navy hover:bg-[#EBF3EA]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal size={14} className="text-muted" />
                      <span>Opsi simulasi uji (Demo)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted tabular">
                      <span>
                        {gpsMode === "within"
                          ? "GPS dalam radius (14 m)"
                          : "GPS luar radius (84 m)"}
                      </span>
                      {showDemoOptions ? (
                        <ChevronUp size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </span>
                  </button>

                  {showDemoOptions ? (
                    <div className="mt-3 space-y-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4">
                      <div>
                        <p className="text-xs font-bold text-navy">
                          Simulasi posisi GPS perangkat di lokasi
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setGpsMode("within")}
                            className={`min-h-11 rounded-full border px-4 text-left text-xs font-semibold transition-colors ${
                              gpsMode === "within"
                                ? "border-field-green bg-[#EBF3EA] text-field-green-dark"
                                : "border-[#DCE3DF] bg-white text-navy hover:bg-[#F4F7F5]"
                            }`}
                          >
                            Di dalam radius proyek (14 m)
                          </button>
                          <button
                            type="button"
                            onClick={() => setGpsMode("outside")}
                            className={`min-h-11 rounded-full border px-4 text-left text-xs font-semibold transition-colors ${
                              gpsMode === "outside"
                                ? "border-[#EAD39C] bg-status-amber-bg text-status-amber"
                                : "border-[#DCE3DF] bg-white text-navy hover:bg-[#F4F7F5]"
                            }`}
                          >
                            Di luar radius proyek (84 m)
                          </button>
                        </div>
                      </div>

                      <div className="border-t border-[#E2E8E4] pt-3">
                        <p className="text-xs font-bold text-navy">
                          Uji deteksi foto arsip lama (dHash)
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          Mengambil foto berkas arsip CM-02 TA 2025 untuk
                          menguji peringatan deteksi foto daur ulang.
                        </p>
                        <button
                          type="button"
                          disabled={processingPhoto || !isOfficialRole}
                          onClick={() =>
                            handleSimulatePhoto(ARCHIVE_ROAD_CM02_DHASH)
                          }
                          className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#EAD39C] bg-status-amber-bg px-4 text-xs font-semibold text-status-amber hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <AlertTriangle size={14} />
                          <span>Uji foto arsip CM-02 TA 2025</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
                ) : null}
              </div>
            </div>

            <div className="lg:col-span-6">
              {capturedPhoto ? (
                <form
                  onSubmit={handleSubmitProgress}
                  className="rounded-[24px] border border-[#E4EAE6] bg-white p-5 sm:p-6"
                >
                  <h3 className="text-base font-bold text-navy">
                    Pratinjau foto, persentase progres, dan catatan lapangan
                  </h3>

                  <div className="mt-4 space-y-3">
                    <PhotoPrivacyEditor
                      photo={capturedPhoto}
                      label={`Pratinjau progres ${selectedProject.code}`}
                      alt={`Pratinjau progres ${selectedProject.code}`}
                      applyStrokes={applyManualBlackoutToPhoto}
                      onChange={setCapturedPhoto}
                      compact
                    />
                    <div className="grid gap-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4 text-xs sm:grid-cols-4">
                      <div>
                        <p className="text-muted">Ukuran berkas</p>
                        <p className="mt-0.5 font-semibold text-navy tabular">
                          {capturedPhoto.sizeKb} KB
                        </p>
                      </div>
                      <div>
                        <p className="text-muted">Sidik dHash</p>
                        <p className="mt-0.5 font-semibold text-navy tabular">
                          {capturedPhoto.photoHash}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted">Sensor tubuh</p>
                        <p className="mt-0.5 font-semibold text-field-green-dark">
                          {capturedPhoto.faceBlur.method === "off" &&
                          capturedPhoto.faceBlur.manualStrokes === 0
                            ? "Nonaktif"
                            : `${capturedPhoto.faceBlur.facesBlurred} area ditutup blok hitam`}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted">Jarak GPS</p>
                        <p
                          className={`mt-0.5 font-semibold tabular ${
                            coords?.withinGeofence
                              ? "text-field-green-dark"
                              : "text-status-amber"
                          }`}
                        >
                          {coords
                            ? `${coords.distanceM} m (${coords.withinGeofence ? "dalam radius" : "luar radius"})`
                            : "Belum terbaca"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {duplicateAlert ? (
                    <div className="mt-4 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg p-4">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle
                          size={18}
                          className="mt-0.5 shrink-0 text-status-red"
                        />
                        <div>
                          <p className="text-xs font-bold text-status-red">
                            Peringatan Deteksi Foto Daur Ulang (dHash)
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-status-red tabular">
                            Foto mirip arsip {duplicateAlert.matchedCode} (TA{" "}
                            {duplicateAlert.matchedYear}) dengan kemiripan{" "}
                            {duplicateAlert.similarityPct}%. Jika tetap
                            diunggah, proyek akan mendapat penanda otomatis.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {coords && coords.accuracyM > LOW_GPS_ACCURACY_M && (
                    <p role="status" className="mt-3 text-sm text-status-amber">
                      Akurasi GPS ±{coords.accuracyM} m. Lokasi belum pasti. Ambil ulang foto untuk memperbarui lokasi.
                    </p>
                  )}
                  {measurement ? (
                    <>
                      <VolumeInput target={measurement} value={volumeInput} onChange={setVolumeInput} disabled={!isOfficialRole} />
                      {previousVolume !== undefined && (
                        <p className="mt-2 text-xs text-muted">Terakhir dilaporkan {volumeText(previousVolume, measurement.unit)} ({prevProgressPct}%).</p>
                      )}
                    </>
                  ) : (
                    <div className="mt-5">
                      <p className="mb-3 text-xs leading-relaxed text-muted">
                        Gunakan persentase dari tahapan pekerjaan yang disetujui. Jelaskan tahapan yang selesai dalam keterangan foto.
                      </p>
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor="progress-pct-number"
                          className="text-xs font-bold text-navy"
                        >
                          Progres fisik manual (0 sampai 100%)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="progress-pct-number"
                            type="number"
                            min={0}
                            max={100}
                            disabled={!isOfficialRole}
                            value={manualPct}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (!Number.isNaN(val)) {
                                setManualPct(
                                  Math.max(0, Math.min(100, Math.round(val))),
                                );
                              }
                            }}
                            className="min-h-11 w-20 rounded-xl border border-[#DCE3DF] bg-[#F4F7F5] px-2.5 text-right text-sm font-bold text-navy tabular disabled:opacity-60"
                          />
                          <span className="text-sm font-bold text-navy">%</span>
                        </div>
                      </div>
                      <input
                        aria-label="Geser persentase progres fisik"
                        type="range"
                        min={0}
                        max={100}
                        disabled={!isOfficialRole}
                        value={manualPct}
                        onChange={(e) => setManualPct(Number(e.target.value))}
                        className="mt-2.5 w-full accent-field-green disabled:opacity-60"
                      />
                    </div>
                  )}
                  {isProgressDecreased ? (
                    <div className="mt-4 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-4">
                      <p className="text-xs font-bold text-status-amber">
                        Koreksi progres turun terdeteksi{" "}
                        {measurement && previousVolume !== undefined && completedVolume !== undefined
                          ? "dari " + volumeText(previousVolume, measurement.unit) + " menjadi " + volumeText(completedVolume, measurement.unit)
                          : "dari " + prevProgressPct + "% menjadi " + progressPct + "%"}
                      </p>
                      <p className="mt-1 text-xs text-status-amber">
                        Penurunan angka progres wajib disertai alasan koreksi
                        minimal 8 karakter agar riwayat perubahan tetap
                        transparan.
                      </p>
                      <label
                        htmlFor="decrease-reason"
                        className="mt-3 block text-xs font-semibold text-navy"
                      >
                        Alasan koreksi progres turun
                      </label>
                      <textarea
                        id="decrease-reason"
                        rows={2}
                        disabled={!isOfficialRole}
                        value={decreaseReason}
                        onChange={(e) => setDecreaseReason(e.target.value)}
                        placeholder="Contoh: Pengukuran ulang volume cor segmen pertama dikoreksi dari 180 m menjadi 150 m."
                        className="mt-1.5 w-full rounded-xl border border-[#EAD39C] bg-white px-3.5 py-2.5 text-xs text-navy disabled:opacity-60"
                      />
                      <p className="mt-1 text-xs text-status-amber tabular">
                        {decreaseReason.trim().length} / minimal 8 karakter
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-4">
                    <label
                      htmlFor="progress-caption"
                      className="block text-xs font-bold text-navy"
                    >
                      Catatan lapangan (minimal 8 karakter)
                    </label>
                    <textarea
                      id="progress-caption"
                      rows={3}
                      maxLength={320}
                      disabled={!isOfficialRole}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Jelaskan volume pekerjaan yang selesai, material di lokasi, atau kendala lapangan."
                      className="mt-1.5 w-full rounded-xl border border-[#DCE3DF] bg-[#F4F7F5] px-3.5 py-2.5 text-sm text-navy disabled:opacity-60"
                    />
                    <p className="mt-1 text-xs text-muted tabular">
                      {caption.trim().length} / 320 karakter
                    </p>
                  </div>

                  {uploadError ? (
                    <p className="mt-3 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-2.5 text-xs text-status-red">
                      {uploadError}
                    </p>
                  ) : null}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECE8] pt-4">
                    <span className="text-xs text-muted">
                      {selectedProject.openFindingCount
                        ? "Pembaruan membuka penilaian baru. Temuan sebelumnya tetap terbuka."
                        : "Foto dan progres akan tampil di halaman publik proyek."}
                    </span>
                    <button
                      type="submit"
                      disabled={
                        !isOfficialRole ||
                        isUploading ||
                        caption.trim().length < 8 ||
                        progressPct === null ||
                        !decreaseReasonValid
                      }
                      className="min-h-11 rounded-full bg-field-green-dark px-6 text-sm font-semibold text-white transition-colors hover:bg-navy disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isUploading
                        ? "Mengunggah progres..."
                        : "Terbitkan Progres Lapangan"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[#DCE3DF] bg-[#F4F7F5] p-8 text-center">
                  <Camera size={24} className="text-muted" />
                  <p className="mt-3 text-sm font-bold text-navy">
                    Belum ada foto progres dipilih
                  </p>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted">
                    Aktifkan kamera perangkat untuk melihat pratinjau foto,
                    hasil buram wajah, dan mengisi persentase progres fisik.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "pencairan" ? (
        <TerminTab
          key={selectedProject.code}
          project={selectedProject}
          isOfficialRole={isOfficialRole}
          onProjectUpdated={replaceProject}
        />
      ) : null}

      {activeTab === "hak_jawab" ? (
        <div id="panel-hak_jawab" tabIndex={-1}>
        <HakJawabTab
          key={selectedProject.code}
          project={selectedProject}
          isOfficialRole={isOfficialRole}
          onProjectUpdated={replaceProject}
        />
        </div>
      ) : null}
      </div>}

    </div>
  );
}
