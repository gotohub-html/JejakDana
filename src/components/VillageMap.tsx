"use client";

import {
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isIllustrationPhoto } from "@/lib/illustration";
import {
  formatBadgeLabel,
  formatCompactMillion,
  type BadgeKind,
  type VillageField,
} from "@/lib/types";
import { IllustrationTag } from "./IllustrationTag";
import { Meteran } from "./Meteran";
import type { ProjectSummary as ComputedProject } from "@/lib/project-index";
import { StatusBadge } from "./StatusBadge";

function MapLoadingPlaceholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-map-base text-xs font-medium text-muted">
      Memuat peta wilayah desa...
    </div>
  );
}

const LiveVillageMapCanvas = dynamic(
  () =>
    import("./LiveVillageMapCanvas").then((mod) => mod.LiveVillageMapCanvas),
  {
    ssr: false,
    loading: () => <MapLoadingPlaceholder />,
  },
);

interface VillageMapProps {
  readonly fiscalYear: number;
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
    label: "Lokasi terverifikasi",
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
  const popupImgSrc = project.latestPhoto?.photoUrl ?? project.heroImage;

  return (
    <div className="@container relative w-full rounded-[22px] p-3.5 text-navy jejak-glass-panel">
      <button
        type="button"
        aria-label="Tutup ringkasan"
        onClick={onClose}
        className="absolute right-1.5 top-1.5 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-sage hover:text-navy"
      >
        <X size={15} aria-hidden="true" />
      </button>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5">
        <div className="relative row-start-2 h-16 w-24 overflow-hidden rounded-xl bg-surface @min-[292px]:row-span-2 @min-[292px]:row-start-1">
          <Image
            src={popupImgSrc}
            alt={
              isIllustrationPhoto(popupImgSrc)
                ? "Foto ilustrasi, bukan foto proyek ini"
                : project.title
            }
            fill
            sizes="96px"
            className="object-cover"
          />
          <IllustrationTag src={popupImgSrc} position="thumbnail" />
        </div>
        <div className="col-span-2 row-start-1 flex min-h-8 items-center pr-9 @min-[292px]:col-span-1 @min-[292px]:col-start-2">
          <StatusBadge badge={project.badge} compact />
        </div>
        <div className="col-start-2 row-start-2 min-w-0">
          <p className="wrap-break-word text-[15px] font-bold leading-snug text-navy">
            {project.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted tabular">
            <MapPin size={11} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              {project.code}, Pagu {formatCompactMillion(project.budgetMillion)}{" "}
              {distanceM != null && <span className="whitespace-nowrap">(± {distanceM} m)</span>}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-3">
        <Meteran
          disbursedPct={project.disbursedPct}
          progressPct={physicalPct ?? null}
        />
      </div>

      <div className="mt-3 flex flex-col gap-2 text-center @min-[256px]:flex-row">
        <Link
          href={`/proyek/${project.code}`}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-navy px-3 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Lihat detail
        </Link>
        <Link
          href={`/proyek/${project.code}/cek`}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-sage px-3 text-sm font-semibold text-field-green-dark transition-colors hover:bg-sage-deep"
        >
          Cek Lapangan
        </Link>
      </div>
    </div>
  );
}

interface StaticVillageMapFallbackProps {
  readonly projects: readonly ComputedProject[];
  readonly selected: ComputedProject | null;
  readonly onSelectCode: (code: string | null) => void;
  readonly mapFailed: boolean;
  readonly onMapError: () => void;
  readonly onRetryMap: () => void;
  readonly showFeather?: boolean;
  readonly showInlineDesktopPopup?: boolean;
  readonly zoomControlBottomClass?: string;
  readonly eagerMap?: boolean;
}

function StaticVillageMapFallback({
  projects,
  selected,
  onSelectCode,
  mapFailed,
  onMapError,
  onRetryMap,
  showFeather = false,
  showInlineDesktopPopup = true,
  zoomControlBottomClass = "bottom-4 right-4",
  eagerMap = false,
}: StaticVillageMapFallbackProps) {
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
      <div className="flex h-full flex-col items-center justify-center bg-map-base p-8 text-center">
        <p className="text-base font-bold text-navy">
          Peta tidak dapat dimuat saat ini
        </p>
        <p className="mt-2 max-w-md text-sm text-muted">
          Seluruh data proyek tetap dapat diperiksa melalui daftar proyek di
          bawah.
        </p>
        <button
          type="button"
          onClick={onRetryMap}
          className="mt-4 min-h-11 rounded-full bg-navy px-5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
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
      <div
        className={`relative z-0 h-full w-full ${
          isDragging
            ? ""
            : "motion-safe:transition-transform duration-200 ease-out"
        }`}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        <Image
          src="/images/map-village.webp"
          alt="Peta ilustrasi lokasi proyek desa"
          fill
          sizes="100vw"
          priority={eagerMap}
          loading={eagerMap ? "eager" : undefined}
          draggable={false}
          onError={onMapError}
          className="object-cover"
        />
      </div>

      {showFeather ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-10 bg-gradient-to-r from-surface to-transparent lg:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-gradient-to-b from-surface/80 to-transparent"
          />
        </>
      ) : null}

      <div
        className={`pointer-events-none absolute inset-0 z-20 ${
          isDragging
            ? ""
            : "motion-safe:transition-transform duration-200 ease-out"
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
              className={`pointer-events-auto group absolute -translate-x-1/2 -translate-y-full before:absolute before:left-1/2 before:top-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] focus-visible:z-40 focus-visible:outline-white ${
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
                  className="max-sm:h-8 drop-shadow-[0_6px_12px_rgba(11,31,59,0.28)]"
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
                <span
                  className={`absolute top-full mt-0.5 whitespace-nowrap rounded bg-navy px-1.5 py-0.5 text-xs font-bold leading-none text-white tabular transition-colors group-hover:bg-navy-hover ${
                    isSelected ? "" : "hidden group-hover:block group-focus-visible:block md:block"
                  }`}
                >
                  {project.code}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {selected && showInlineDesktopPopup && !showFeather ? (
        <div className="pointer-events-auto absolute right-4 top-4 z-30 hidden w-[340px] md:block lg:w-[376px]">
          <ProjectPopupCard
            project={selected}
            onClose={() => onSelectCode(null)}
          />
        </div>
      ) : null}

      {zoom > 1 ? (
        <div className="pointer-events-none absolute left-4 top-4 z-30 rounded-full bg-navy/85 px-3 py-1 text-xs font-semibold text-white shadow-sm">
          Seret peta untuk menggeser ({Math.round(zoom * 100)}%)
        </div>
      ) : null}

      <div
        className={`absolute z-30 flex flex-col items-end gap-1.5 ${zoomControlBottomClass}`}
      >
        <button
          type="button"
          aria-label="Perbesar peta"
          onClick={handleZoomIn}
          className="flex h-11 w-11 items-center justify-center rounded-full text-navy transition-colors jejak-glass-dock hover:bg-white"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          aria-label="Perkecil peta"
          onClick={handleZoomOut}
          className="flex h-11 w-11 items-center justify-center rounded-full text-navy transition-colors jejak-glass-dock hover:bg-white"
        >
          <Minus size={16} />
        </button>
        {isZoomedOrPanned ? (
          <button
            type="button"
            aria-label="Reset zoom dan posisi peta"
            onClick={handleResetView}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-navy transition-colors jejak-glass-dock hover:bg-white"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : (
          <button
            type="button"
            aria-label="Atur ulang posisi peta"
            onClick={handleResetView}
            className="flex h-11 w-11 items-center justify-center rounded-full text-navy transition-colors jejak-glass-dock hover:bg-white"
          >
            <LocateFixed size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export function VillageMap({
  fiscalYear,
  projects,
  activeField,
  onResetField,
  onJumpToStatus,
}: VillageMapProps) {
  const currentProjects = projects.filter((project) => project.fiscalYear === fiscalYear);
  const fieldProjects = activeField
    ? currentProjects.filter((project) => project.field === activeField.key)
    : currentProjects;
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [selectedCode, setSelectedCode] = useState<string | null>(
    fieldProjects[0]?.code ?? null,
  );
  const [mapFailed, setMapFailed] = useState<boolean>(false);
  const [useStaticFallback, setUseStaticFallback] = useState<boolean>(false);
  const [fullscreenOpen, setFullscreenOpen] = useState<boolean>(false);
  const openMapButtonRef = useRef<HTMLButtonElement>(null);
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
  const visibleProjects =
    statusFilter === "semua"
      ? fieldProjects
      : fieldProjects.filter((project) => project.badge === statusFilter);
  const selected =
    selectedCode === null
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
      setSelectedCode(
        fieldProjects.find(
          (project) => next === "semua" || project.badge === next,
        )?.code ?? null,
      );
    }
  }

  function statusSelect(label: string, className: string) {
    return (
      <select
        aria-label={label}
        className={"jd-input " + className}
        value={statusFilter}
        disabled={!fieldProjects.length}
        onChange={event => {
          const next = event.target.value as BadgeKind | "semua";
          if (next === "semua") setStatusFilter(next);
          else handleToggleStatus(next);
        }}
      >
        <option value="semua">Semua status ({fieldProjects.length})</option>
        {STATUS_FILTER_OPTIONS.map(item => (
          <option key={item.badge} value={item.badge}>{item.label} ({badgeCounts[item.badge]})</option>
        ))}
      </select>
    );
  }

  function handleJumpToList() {
    if (onJumpToStatus) {
      onJumpToStatus(statusFilter);
    }
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <section id="peta-desa" className="border-b border-line bg-white py-8 lg:py-14">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-10">
              <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-navy sm:text-4xl">
                    Peta proyek desa
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {fieldProjects.length ? "Pilih penanda untuk membandingkan dana cair dan progres di lokasi." : "Tidak ada lokasi proyek untuk bidang ini pada TA " + fiscalYear + "."}
                  </p>
                  <button
                    ref={openMapButtonRef}
                    type="button"
                    onClick={() => setFullscreenOpen(true)}
                    disabled={!fieldProjects.length}
                    className="jd-primary mt-3 disabled:opacity-60"
                  >
                    <Maximize2 size={15} aria-hidden="true" />
                    <span>Buka Peta Lengkap</span>
                  </button>
                </div>

                <div className="border-y border-line">
                  <div className="border-b border-line py-3">
                    <p
                      role="status"
                      className="text-sm font-semibold text-navy tabular"
                    >
                      {visibleProjects.length === 0
                        ? "Tidak ada proyek untuk filter ini"
                        : `${visibleProjects.length} dari ${fieldProjects.length} proyek di peta`}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {activeField?.label ?? "Semua bidang"}, TA {fiscalYear}
                    </p>
                  </div>

                  <div className="hidden divide-y divide-line lg:block">
                    {STATUS_FILTER_OPTIONS.map((item) => {
                      const isActive = statusFilter === item.badge;
                      return (
                        <button
                          key={item.badge}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => handleToggleStatus(item.badge)}
                          className={`flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left transition-colors ${
                            isActive
                              ? "text-field-green-dark"
                              : "text-navy hover:text-field-green-dark"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 text-sm font-medium">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.dotColor }}
                            />
                            <span className={isActive ? "font-bold" : ""}>
                              {item.label}
                            </span>
                          </span>
                          <span className="font-kpi text-base font-bold tabular">
                            {badgeCounts[item.badge]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {statusSelect("Saring status di peta desa", "my-3 lg:hidden")}
                  {statusFilter !== "semua" || activeField ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("semua");
                          onResetField();
                        }}
                        className="min-h-11 rounded-xl border border-sage-border bg-sage px-4 text-xs font-semibold text-field-green-dark transition-colors hover:bg-sage-deep"
                      >
                        Tampilkan semua proyek
                      </button>
                      <button
                        type="button"
                        onClick={handleJumpToList}
                        className="inline-flex min-h-11 items-center text-sm font-semibold text-field-green-dark underline underline-offset-4 hover:text-navy"
                      >
                        Lihat di daftar
                      </button>
                    </div>
                  ) : null}
                </div>

                {selected ? (
                  <div className="hidden lg:block">
                    <ProjectPopupCard
                      project={selected}
                      onClose={() => setSelectedCode(null)}
                    />
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-5 lg:col-span-7">
                <div className="relative h-[320px] overflow-hidden rounded-[22px] border border-line-strong bg-white sm:h-[420px] lg:h-full lg:min-h-[560px]">
                  {useStaticFallback ? (
                    <StaticVillageMapFallback
                      projects={visibleProjects}
                      selected={selected}
                      onSelectCode={setSelectedCode}
                      mapFailed={mapFailed}
                      onMapError={() => setMapFailed(true)}
                      onRetryMap={() => setMapFailed(false)}
                      showFeather={false}
                      showInlineDesktopPopup={false}
                      zoomControlBottomClass="bottom-4 right-4"
                    />
                  ) : (
                    <LiveVillageMapCanvas
                      projects={visibleProjects}
                      selected={selected}
                      onSelectCode={setSelectedCode}
                      eagerMap={false}
                      isFullscreen={false}
                      zoomControlBottomClass="bottom-4 right-4"
                      onWebGLFallback={() => setUseStaticFallback(true)}
                    />
                  )}
                </div>

                {selected ? (
                  <div className="lg:hidden">
                    <ProjectPopupCard
                      project={selected}
                      onClose={() => setSelectedCode(null)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {fullscreenOpen ? (
        <dialog
          ref={dialogRef}
          aria-label="Peta lengkap proyek desa"
          onClose={() => {
            setFullscreenOpen(false);
            openMapButtonRef.current?.focus();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              event.currentTarget.close();
            }
          }}
          className="fixed inset-0 m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 backdrop:bg-navy/75"
        >
          <div className="flex h-dvh w-screen max-w-[1440px] flex-col overflow-y-auto bg-white md:h-[92dvh] md:w-[94vw] md:rounded-3xl">
            <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2 sm:px-5">
              <div>
                <h3 className="font-bold text-navy">Peta proyek · {fiscalYear}</h3>
                <p role="status" className="text-xs text-muted">{visibleProjects.length} dari {fieldProjects.length} proyek · {activeField?.label ?? "Semua bidang"}</p>
              </div>
              <button type="button" aria-label="Tutup peta lengkap" className="jd-secondary" onClick={() => dialogRef.current?.close()}>
                <X aria-hidden size={16}/> Tutup
              </button>
              {statusSelect("Status proyek di peta", "col-span-2")}
            </div>
            <div className="flex min-h-[max(50dvh,15rem)] flex-1 gap-4 md:p-3">
              <div className="relative min-w-0 flex-1 overflow-hidden bg-surface md:rounded-xl">
                {useStaticFallback ? (
                  <StaticVillageMapFallback
                    projects={visibleProjects}
                    selected={selected}
                    onSelectCode={setSelectedCode}
                    mapFailed={mapFailed}
                    onMapError={() => setMapFailed(true)}
                    onRetryMap={() => setMapFailed(false)}
                    eagerMap
                    showInlineDesktopPopup={false}
                    zoomControlBottomClass="bottom-4 right-4"
                  />
                ) : (
                  <LiveVillageMapCanvas
                    projects={visibleProjects}
                    selected={selected}
                    onSelectCode={setSelectedCode}
                    eagerMap
                    isFullscreen
                    zoomControlBottomClass="bottom-4 right-4"
                    onWebGLFallback={() => setUseStaticFallback(true)}
                  />
                )}
              </div>

              {selected ? (
                <div className="hidden w-[320px] shrink-0 overflow-y-auto md:block lg:w-[360px]">
                  <ProjectPopupCard
                    project={selected}
                    onClose={() => setSelectedCode(null)}
                  />
                </div>
              ) : null}
            </div>

            {selected ? (
              <details key={selected.code} className="max-h-[28dvh] shrink-0 overflow-y-auto border-t border-line px-4 pb-[env(safe-area-inset-bottom)] md:hidden">
                <summary className="min-h-12 cursor-pointer py-3 text-sm font-bold">
                  {selected.code} · {selected.title}
                  <span className="block text-xs font-medium text-muted">{formatBadgeLabel(selected.badge)}</span>
                </summary>
                <ProjectPopupCard project={selected} onClose={() => setSelectedCode(null)} />
              </details>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}
