"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  formatCompactMillion,
  type BadgeKind,
  type ComputedProject,
  type VillageField,
} from "@/lib/types";
import { MapPixelBlocks } from "./PixelBlocks";
import { StatusBadge } from "./StatusBadge";

interface VillageMapProps {
  readonly projects: readonly ComputedProject[];
  readonly activeField?: VillageField;
  readonly onResetField: () => void;
  readonly onJumpToStatus?: (status: BadgeKind | "semua") => void;
}

const STATUS_FILTER_OPTIONS: readonly {
  readonly badge: BadgeKind;
  readonly label: string;
  readonly dotColor: string;
}[] = [
  {
    badge: "terverifikasi_lokasi",
    label: "Terverifikasi",
    dotColor: "#256B28",
  },
  {
    badge: "perlu_dicek",
    label: "Perlu Dicek",
    dotColor: "#D97706",
  },
  {
    badge: "perlu_tindak_lanjut",
    label: "Perlu Tindak Lanjut",
    dotColor: "#B82323",
  },
  {
    badge: "belum_ada_bukti",
    label: "Belum Ada Bukti",
    dotColor: "#475569",
  },
];

function getPinFill(badge: BadgeKind): string {
  switch (badge) {
    case "terverifikasi_lokasi":
      return "#256B28";
    case "perlu_dicek":
      return "#D97706";
    case "perlu_tindak_lanjut":
      return "#B82323";
    case "belum_ada_bukti":
      return "#475569";
  }
}

function ProjectPopupCard({
  project,
  onClose,
}: {
  readonly project: ComputedProject;
  readonly onClose: () => void;
}) {
  const physicalPct = project.latestProgressPct;
  const distanceM = project.latestPhoto?.distanceM;
  const highGap = (project.gapPoints ?? 0) > 20;

  return (
    <div className="relative w-full rounded-xl border border-[#D5D5CD] bg-white p-3.5 text-navy shadow-[0_18px_38px_rgba(11,31,59,0.22)]">
      <button
        type="button"
        aria-label="Tutup ringkasan"
        onClick={onClose}
        className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[#576271] transition-colors hover:bg-[#EEF3EC] hover:text-navy"
      >
        <X size={14} aria-hidden="true" />
      </button>

      <div className="flex items-start gap-3 pr-7">
        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-[#EAEAE3]">
          <Image
            src={project.latestPhoto?.photoUrl ?? project.heroImage}
            alt={project.latestPhoto ? project.title : ""}
            fill
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge badge={project.badge} compact />
          </div>
          <p className="mt-1.5 wrap-break-word text-[15px] font-bold leading-snug text-navy">
            {project.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#576271] tabular">
            <MapPin size={11} className="shrink-0" aria-hidden="true" />
            <span className="truncate">
              {project.code}, Pagu {formatCompactMillion(project.budgetMillion)}{" "}
              {distanceM != null ? `(± ${distanceM} m)` : null}
            </span>
          </p>
        </div>
      </div>

      {/* Mini dual progress bar */}
      <div className="mt-3 rounded-lg border border-[#E5EAE2] bg-[#F4F6F3] px-3 py-2">
        <div className="flex items-center justify-between text-[11px] font-semibold tabular">
          <span className="text-navy">Cair {project.disbursedPct}%</span>
          <span className={highGap ? "text-[#B82323]" : "text-[#256B28]"}>
            Fisik {physicalPct == null ? "belum dilaporkan" : `${physicalPct}%`}
          </span>
        </div>
        <div className="mt-1.5 space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE4D9]">
            <div
              className="h-full rounded-full bg-[#0B1F3B]"
              style={{ width: `${project.disbursedPct}%` }}
            />
          </div>
          {physicalPct != null ? (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE4D9]">
              <div
                className={`h-full rounded-full ${
                  highGap ? "bg-status-red" : "bg-field-green"
                }`}
                style={{ width: `${physicalPct}%` }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Link
          href={`/proyek/${project.code}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#0B1F3B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
        >
          <span>Lihat Detail</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link
          href={`/proyek/${project.code}/cek`}
          className="inline-flex flex-1 items-center justify-center rounded-[8px] border border-[#CEDECA] bg-[#EEF3EC] px-3 py-2 text-xs font-semibold text-[#256B28] transition-colors hover:bg-[#DFE9DB]"
        >
          Cek Lapangan
        </Link>
      </div>
    </div>
  );
}

interface InteractiveMapCanvasProps {
  readonly projects: readonly ComputedProject[];
  readonly selected: ComputedProject | null;
  readonly onSelectCode: (code: string | null) => void;
  readonly mapFailed: boolean;
  readonly onMapError: () => void;
  readonly onRetryMap: () => void;
  readonly showFeather?: boolean;
  readonly zoomControlBottomClass?: string;
}

function InteractiveMapCanvas({
  projects,
  selected,
  onSelectCode,
  mapFailed,
  onMapError,
  onRetryMap,
  showFeather = false,
  zoomControlBottomClass = "bottom-6 right-4 lg:bottom-36 lg:right-10",
}: InteractiveMapCanvasProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });
  const [isDragging, setIsDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    readonly pointerX: number;
    readonly pointerY: number;
    readonly startPanX: number;
    readonly startPanY: number;
  } | null>(null);

  function clampPan(nextX: number, nextY: number, currentZoom: number) {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || currentZoom <= 1) {
      return { x: 0, y: 0 };
    }
    const maxX = (rect.width * (currentZoom - 1)) / 2;
    const maxY = (rect.height * (currentZoom - 1)) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  }

  function handleZoomIn() {
    setZoom((prev) => {
      const next = Math.min(2, Number((prev + 0.25).toFixed(2)));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  }

  function handleZoomOut() {
    setZoom((prev) => {
      const next = Math.max(1, Number((prev - 0.25).toFixed(2)));
      setPan((p) => (next <= 1 ? { x: 0, y: 0 } : clampPan(p.x, p.y, next)));
      return next;
    });
  }

  function handleResetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (zoom <= 1) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a")) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !dragOriginRef.current || zoom <= 1) {
      return;
    }
    const dx = event.clientX - dragOriginRef.current.pointerX;
    const dy = event.clientY - dragOriginRef.current.pointerY;
    setPan(
      clampPan(
        dragOriginRef.current.startPanX + dx,
        dragOriginRef.current.startPanY + dy,
        zoom,
      ),
    );
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (isDragging) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      setIsDragging(false);
      dragOriginRef.current = null;
    }
  }

  if (mapFailed) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[#EAEAE3] p-8 text-center">
        <p className="text-base font-bold text-navy">
          Peta tidak dapat dimuat saat ini
        </p>
        <p className="mt-2 max-w-md text-sm text-[#576271]">
          Seluruh data proyek tetap dapat diperiksa melalui daftar proyek di
          bawah.
        </p>
        <button
          type="button"
          onClick={onRetryMap}
          className="mt-4 rounded-[8px] bg-[#0B1F3B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
        >
          Muat ulang peta
        </button>
      </div>
    );
  }

  const isZoomedOrPanned = zoom > 1 || pan.x !== 0 || pan.y !== 0;

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative h-full w-full select-none overflow-hidden ${
        zoom > 1 ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
    >
      {/* Base map image layer (z-0, transformed with zoom/pan) */}
      <div
        className={`relative z-0 h-full w-full ${
          isDragging ? "" : "motion-safe:transition-transform duration-200 ease-out"
        }`}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        <Image
          src="/images/map-village.webp"
          alt="Peta udara wilayah Desa Contoh Makmur beserta titik proyek APBDes 2026"
          fill
          priority={false}
          draggable={false}
          onError={onMapError}
          className="object-cover"
        />
      </div>

      {/* Subtle edge fades strictly on the map image layer (z-10, below pins z-20 & popup z-30) */}
      {showFeather ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-10 bg-gradient-to-r from-[#F1F1EC] to-transparent lg:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-gradient-to-b from-[#F1F1EC]/80 to-transparent"
          />
        </>
      ) : null}

      {/* Pins layer (z-20, transformed in lockstep with map image, above top/left fade) */}
      <div
        className={`pointer-events-none absolute inset-0 z-20 ${
          isDragging ? "" : "motion-safe:transition-transform duration-200 ease-out"
        }`}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        {projects.map((project) => {
          const isSelected = selected?.code === project.code;
          const fillHex = getPinFill(project.badge);
          return (
            <button
              key={project.code}
              type="button"
              onClick={() => onSelectCode(project.code)}
              aria-label={`Pilih proyek ${project.code} ${project.title}`}
              aria-pressed={isSelected}
              style={{
                left: `${project.mapX}%`,
                top: `${project.mapY}%`,
              }}
              className={`pointer-events-auto group absolute -translate-x-1/2 -translate-y-full focus-visible:z-40 focus-visible:outline-white ${
                isSelected ? "z-30" : "z-20"
              }`}
            >
              {isSelected ? (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-full h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/75 bg-white/10"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-full h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30"
                  />
                </>
              ) : null}

              <span className="relative flex flex-col items-center">
                <svg
                  width={isSelected ? 36 : 30}
                  height={isSelected ? 44 : 36}
                  viewBox="0 0 32 38"
                  fill="none"
                  aria-hidden="true"
                  className="max-sm:h-8 drop-shadow-[0_6px_12px_rgba(11,31,59,0.28)] motion-safe:transition-transform motion-safe:group-hover:scale-105"
                >
                  <path
                    d="M16 1C7.716 1 1 7.716 1 16C1 26.2 16 37 16 37C16 37 31 26.2 31 16C31 7.716 24.284 1 16 1Z"
                    fill={fillHex}
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  {project.badge === "perlu_tindak_lanjut" ||
                  project.badge === "perlu_dicek" ? (
                    <>
                      <rect
                        x="14.75"
                        y="9.5"
                        width="2.5"
                        height="8"
                        rx="1.25"
                        fill="#FFFFFF"
                      />
                      <circle cx="16" cy="20.5" r="1.4" fill="#FFFFFF" />
                    </>
                  ) : project.badge === "belum_ada_bukti" ? (
                    <rect
                      x="12"
                      y="11"
                      width="8"
                      height="8"
                      rx="1.5"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                  ) : (
                    <path
                      d="M11.5 15.5L14.5 18.5L20.5 12.5"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </svg>
                <span className={`absolute top-full mt-0.5 whitespace-nowrap rounded bg-navy px-1.5 py-0.5 text-xs font-bold leading-none text-white tabular ${isSelected ? "" : "hidden group-focus-visible:block md:block"}`}>
                  {project.code}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Unscaled docked popup card in top-right corner on md+ (z-30) */}
      {selected && !showFeather ? (
        <div className="pointer-events-auto absolute right-4 top-4 z-30 hidden w-[340px] md:block lg:w-[376px]">
          <ProjectPopupCard
            project={selected}
            onClose={() => onSelectCode(null)}
          />
        </div>
      ) : null}

      {zoom > 1 ? (
        <div className="pointer-events-none absolute left-4 top-4 z-30 rounded-full bg-[#0B1F3B]/85 px-3 py-1 text-[11px] font-semibold text-white shadow-sm">
          Seret peta untuk menggeser ({Math.round(zoom * 100)}%)
        </div>
      ) : null}

      {/* Zoom + Reset control stack */}
      <div
        className={`absolute z-30 flex flex-col gap-1.5 ${zoomControlBottomClass}`}
      >
        <button
          type="button"
          aria-label="Perbesar peta"
          onClick={handleZoomIn}
          className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#D5D5CD] bg-white text-navy shadow-md transition-colors hover:bg-[#EEF3EC]"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          aria-label="Perkecil peta"
          onClick={handleZoomOut}
          className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#D5D5CD] bg-white text-navy shadow-md transition-colors hover:bg-[#EEF3EC]"
        >
          <Minus size={16} />
        </button>
        {isZoomedOrPanned ? (
          <button
            type="button"
            aria-label="Reset zoom dan posisi peta"
            onClick={handleResetView}
            className="flex h-9 items-center justify-center gap-1 rounded-[8px] bg-[#0B1F3B] px-2.5 text-[11px] font-semibold text-white shadow-md transition-colors hover:bg-[#173052]"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : (
          <button
            type="button"
            aria-label="Atur ulang posisi peta"
            onClick={handleResetView}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#D5D5CD] bg-white text-navy shadow-md transition-colors hover:bg-[#EEF3EC]"
          >
            <LocateFixed size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export function VillageMap({
  projects,
  activeField,
  onResetField,
  onJumpToStatus,
}: VillageMapProps) {
  const projects2026 = projects.filter((project) => project.fiscalYear === 2026);
  const fieldProjects = activeField
    ? projects2026.filter((project) => project.field === activeField.key)
    : projects2026;
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [selectedCode, setSelectedCode] = useState<string | null>(
    projects2026[0]?.code ?? null,
  );
  const [mapFailed, setMapFailed] = useState<boolean>(false);
  const [fullscreenOpen, setFullscreenOpen] = useState<boolean>(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const badgeCounts: Record<BadgeKind, number> = {
    terverifikasi_lokasi: 0,
    perlu_dicek: 0,
    perlu_tindak_lanjut: 0,
    belum_ada_bukti: 0,
  };
  for (const project of fieldProjects) {
    badgeCounts[project.badge] += 1;
  }
  const visibleProjects = statusFilter === "semua"
    ? fieldProjects
    : fieldProjects.filter((project) => project.badge === statusFilter);
  const selected = selectedCode === null
    ? null
    : (visibleProjects.find((project) => project.code === selectedCode) ??
      visibleProjects[0] ??
      null);

  useEffect(() => {
    if (!fullscreenOpen) {
      return;
    }
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [fullscreenOpen]);

  function handleToggleStatus(badge: BadgeKind) {
    const next = statusFilter === badge ? "semua" : badge;
    setStatusFilter(next);
    if (selectedCode === null) {
      setSelectedCode(fieldProjects.find((project) => next === "semua" || project.badge === next)?.code ?? null);
    }
  }

  function handleJumpToList() {
    if (onJumpToStatus) {
      onJumpToStatus(statusFilter);
    }
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <section
        id="peta-desa"
        className="relative grid w-full overflow-hidden bg-[#F1F1EC] lg:block lg:min-h-[580px]"
      >
        <div className="relative row-start-2 h-[280px] w-full overflow-hidden sm:h-[460px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[60%]">
          <InteractiveMapCanvas
            projects={visibleProjects}
            selected={selected}
            onSelectCode={setSelectedCode}
            mapFailed={mapFailed}
            onMapError={() => setMapFailed(true)}
            onRetryMap={() => setMapFailed(false)}
            showFeather
          />
        </div>

        {/* Mobile docked selected project card (< md) */}
        {selected ? (
          <div className="row-start-3 mx-5 mt-3 sm:mx-8 lg:hidden">
            <ProjectPopupCard
              project={selected}
              onClose={() => setSelectedCode(null)}
            />
          </div>
        ) : null}

        {/* Map heading and filter controls */}
        <div className="pointer-events-none relative z-20 contents lg:flex lg:min-h-[580px] lg:w-full lg:flex-col lg:justify-between lg:px-16 lg:py-14 xl:px-20 2xl:px-28">
          <div className="pointer-events-auto row-start-1 mx-5 mb-5 mt-11 max-w-[440px] sm:mx-8 lg:m-0 lg:max-w-[min(31vw,480px)]">
            <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Lihat di mana uang itu menjadi proyek.
            </h2>
            <p className="mt-5 text-[15px] leading-relaxed text-[#4F5A69]">
              Pilih pin untuk membuka bukti proyek. Gunakan status di bawah
              untuk menyaring lokasi.
            </p>
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="mt-7 inline-flex items-center gap-2.5 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
            >
              <Maximize2 size={15} aria-hidden="true" />
              <span>Buka Peta Lengkap</span>
            </button>
          </div>

          {selected && (
            <div className="pointer-events-auto mt-6 hidden w-[min(31vw,480px)] lg:block">
              <ProjectPopupCard project={selected} onClose={() => setSelectedCode(null)} />
            </div>
          )}

          <div className="pointer-events-auto row-start-4 mx-5 mb-11 mt-4 w-auto rounded-xl border border-line bg-white p-4 sm:mx-8 sm:px-5 lg:mx-0 lg:mb-0 lg:mt-8 lg:w-[min(31vw,480px)]">
            <div className="mb-3 border-b border-line pb-2.5">
              <p role="status" className="text-sm font-semibold text-navy tabular">
                {visibleProjects.length === 0
                  ? "Tidak ada proyek untuk filter ini"
                  : `${visibleProjects.length} dari ${fieldProjects.length} proyek di peta`}
              </p>
              <p className="mt-1 text-xs text-muted">
                {activeField?.label ?? "Semua bidang"} · TA 2026
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                {STATUS_FILTER_OPTIONS.map((item) => {
                  const isActive = statusFilter === item.badge;
                  return (
                    <button
                      key={item.badge}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleToggleStatus(item.badge)}
                      className={`min-h-11 rounded-lg px-3 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-[#EEF3EC] ring-2 ring-[#0B1F3B]"
                          : "bg-[#F4F6F3]/60 hover:bg-[#EEF3EC]"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#576271]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.dotColor }}
                        />
                        <span>{item.label}</span>
                      </span>
                      <span className="font-kpi mt-1 block text-lg font-bold leading-none text-navy tabular">
                        {badgeCounts[item.badge]}
                      </span>
                    </button>
                  );
                })}
            </div>

            {statusFilter !== "semua" || activeField ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAE2] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("semua");
                    onResetField();
                  }}
                  className="rounded-full border border-[#CEDECA] bg-[#EEF3EC] px-3 py-1 text-xs font-semibold text-navy transition-colors hover:bg-[#DFE9DB]"
                >
                  Reset filter peta
                </button>
                <button
                  type="button"
                  onClick={handleJumpToList}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#256B28] hover:text-navy"
                >
                  <span>Lihat di daftar</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <MapPixelBlocks />
      </section>

      {/* Fullscreen Interactive Map Modal */}
      {fullscreenOpen ? (
        <dialog
          data-lenis-prevent
          ref={dialogRef}
          aria-label="Peta lengkap proyek Desa Contoh Makmur"
          onClose={() => setFullscreenOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              event.currentTarget.close();
            }
          }}
          className="fixed inset-0 m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 backdrop:bg-navy/75"
        >
          <div className="flex h-[84vh] w-[92vw] max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-[#D5D5CD] bg-[#F4F6F3] shadow-2xl">
            {/* Modal Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5D5CD] bg-white px-4 py-3 sm:px-6">
              <div>
                <h3 className="text-base font-bold text-navy sm:text-lg">
                  Peta Lengkap Proyek APBDes 2026
                </h3>
                <p role="status" className="text-xs text-muted tabular">
                  {visibleProjects.length} dari {fieldProjects.length} proyek
                  {" · "}{activeField?.label ?? "Semua bidang"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={statusFilter === "semua"}
                  onClick={() => setStatusFilter("semua")}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === "semua"
                      ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                      : "border-[#D8E1D5] bg-[#F4F6F3] text-navy hover:bg-[#EEF3EC]"
                  }`}
                >
                  Semua status ({fieldProjects.length})
                </button>
                {STATUS_FILTER_OPTIONS.map((item) => {
                  const active = statusFilter === item.badge;
                  return (
                    <button
                      key={item.badge}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleStatus(item.badge)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#0B1F3B] bg-[#EEF3EC] text-navy ring-1 ring-[#0B1F3B]"
                          : "border-[#D8E1D5] bg-white text-[#576271] hover:bg-[#F4F6F3]"
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.dotColor }}
                      />
                      <span>
                        {item.label} ({badgeCounts[item.badge]})
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="Tutup peta lengkap"
                  onClick={() => dialogRef.current?.close()}
                  className="ml-1 inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-1.5 text-xs font-semibold text-navy transition-colors hover:bg-[#FDE8E8] hover:text-[#B82323]"
                >
                  <X size={14} aria-hidden="true" />
                  <span>Tutup</span>
                </button>
              </div>
            </div>

            {/* Modal Map Body */}
            <div className="relative flex-1 overflow-hidden">
              <InteractiveMapCanvas
                projects={visibleProjects}
                selected={selected}
                onSelectCode={setSelectedCode}
                mapFailed={mapFailed}
                onMapError={() => setMapFailed(true)}
                onRetryMap={() => setMapFailed(false)}
                zoomControlBottomClass="bottom-5 right-4 sm:right-6"
              />
            </div>

            {/* Mobile docked card inside modal (< md) */}
            {selected ? (
              <div className="border-t border-[#D5D5CD] bg-[#F4F6F3] p-3 md:hidden">
                <ProjectPopupCard
                  project={selected}
                  onClose={() => setSelectedCode(null)}
                />
              </div>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}
