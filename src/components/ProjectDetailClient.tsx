"use client";

import { IllustrationTag } from "@/components/IllustrationTag";
import { peerLabels, volumeText } from "@/lib/work-progress";
import type { PeerVerdict } from "@/lib/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { isIllustrationPhoto } from "@/lib/illustration";
import { currentProjectSection } from "@/lib/project-navigation";
import { PillSelect } from "./PillSelect";
import { useSyncedSession } from "@/lib/session-events";
import {
  formatPhysicalState,
  type DemoUser,
  type OfficialResponse,
  type PublicCitizenVerification,
} from "@/lib/types";

export interface ProjectSwitcherItem {
  readonly code: string;
  readonly title: string;
  readonly badgeLabel: string;
}

export interface TimelineFrameItem {
  readonly id: string;
  readonly progressPct: number;
  readonly photoUrl: string;
  readonly dateShort: string;
  readonly capturedAtLabel: string;
  readonly caption: string;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
  readonly decreaseReason?: string;
  readonly isLatest: boolean;
}

export interface CitizenVerificationDisplayItem {
  readonly verification: PublicCitizenVerification;
  readonly countLabel: string;
  readonly current: boolean;
  readonly counts?: Record<PeerVerdict, number>;
}

export interface LightboxPhotoItem {
  readonly id: string;
  readonly photoUrl: string;
  readonly title: string;
  readonly caption: string;
  readonly timestampLabel: string;
  readonly distanceM?: number;
  readonly withinGeofence?: boolean;
}

type VerificationFilter = "semua" | "tidak_sesuai" | "sesuai";

const JUMP_LINKS = [
  { id: "bukti-foto", label: "Foto & Penilaian" },
  { id: "pencairan-progres", label: "Pencairan & Progres" },
  { id: "tindak-lanjut", label: "Tindak lanjut" },
  { id: "hak-jawab", label: "Hak Jawab" },
  { id: "verifikasi-warga", label: "Verifikasi Warga" },
  { id: "peta-anomali", label: "Peta & Deteksi" },
] as const;

export function ProjectQuickSwitcher({
  currentCode,
  projects,
}: {
  readonly currentCode: string;
  readonly projects: readonly ProjectSwitcherItem[];
}) {
  const router = useRouter();

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <label
        id="project-quick-switcher-label"
        htmlFor="project-quick-switcher"
        className="shrink-0 text-xs font-medium text-muted"
      >
        Pindah proyek
      </label>
      <PillSelect
        id="project-quick-switcher"
        ariaLabel="Pindah proyek"
        ariaLabelledBy="project-quick-switcher-label"
        value={currentCode}
        options={projects.map((item) => ({
          value: item.code,
          label: `${item.code}: ${item.title}`,
        }))}
        onChange={(nextCode) => {
          if (nextCode && nextCode !== currentCode) {
            router.push(`/proyek/${nextCode}`);
          }
        }}
        variant="outline"
        align="right"
        className="w-full sm:w-[280px]"
        menuWidthClass="w-full sm:w-[340px]"
      />
    </div>
  );
}

export function ProjectActionBar({
  projectCode,
  initialUser,
}: {
  readonly projectCode: string;
  readonly initialUser: DemoUser | null;
}) {
  const { user } = useSyncedSession(initialUser);
  const isOfficial = user?.role === "perangkat_desa";

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2.5 lg:justify-end">
      <Link
        href={`/proyek/${projectCode}/cek`}
        className="jd-primary"
      >
        Cek lapangan
      </Link>
      <Link
        href={`/proyek/${projectCode}/lapor`}
        className="hidden min-h-11 items-center text-sm font-semibold text-field-green-dark underline underline-offset-4 lg:inline-flex"
      >
        Susun draf
      </Link>
      {isOfficial ? (
        <Link
          href={`/kelola?proyek=${projectCode}`}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-sage-border bg-sage px-5 py-2.5 text-center text-sm font-semibold text-field-green-dark transition-colors hover:bg-sage-border"
        >
          Kelola proyek
        </Link>
      ) : null}
    </div>
  );
}

export function ProjectSectionJumpBar({ hasFindings = false }: { hasFindings?: boolean }) {
  const navRef = useRef<HTMLElement>(null);
  const [activeId, setActiveId] = useState<string>("bukti-foto");
  useEffect(() => {
    const bar = navRef.current;
    const link = bar?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!bar || !link) return;
    const centerLink = () => {
      bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2;
    };
    centerLink();
    window.addEventListener("resize", centerLink);
    return () => window.removeEventListener("resize", centerLink);
  }, [activeId]);
  useEffect(() => {
    const sections = JUMP_LINKS.map(item => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    const firstSection = document.getElementById("pencairan-progres");
    if (!firstSection) return;
    const root = document.documentElement;
    let frame = 0;
    let anchorTop = 0;

    function updateActiveFromScroll() {
      frame = 0;
      const bounds = sections.map(el => {
        const { top, bottom } = el.getBoundingClientRect();
        return { id: el.id, top, bottom };
      });
      setActiveId(currentProjectSection(bounds, anchorTop,
        window.innerHeight + window.scrollY >= root.scrollHeight - 2, window.location.hash.slice(1)));
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(updateActiveFromScroll);
    }

    const measure = () => {
      // Native fragment navigation adds the header padding and the section margin.
      anchorTop = parseFloat(getComputedStyle(root).scrollPaddingTop) +
        parseFloat(getComputedStyle(firstSection).scrollMarginTop);
      scheduleUpdate();
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("hashchange", scheduleUpdate);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", measure);
      window.removeEventListener("hashchange", scheduleUpdate);
    };
  }, [hasFindings]);

  const links = JUMP_LINKS.filter(item => hasFindings || item.id !== "tindak-lanjut");
  return (
    <div className="sticky top-16 z-30 border-y border-line bg-white lg:top-20">
      <label className="flex items-center gap-3 px-4 py-1 text-sm text-muted lg:hidden">
        Bagian
        <select
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-base font-semibold text-navy"
          value={activeId}
          onChange={event => {
            const id = event.currentTarget.value;
            if (window.location.hash === "#" + id) document.getElementById(id)?.scrollIntoView();
            else window.location.hash = id;
          }}
        >
          {links.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <nav
        aria-label="Navigasi bagian halaman proyek"
        ref={navRef}
        className="hidden items-center gap-2 overflow-x-auto px-4 py-1 lg:flex lg:px-16 xl:px-20 2xl:px-28"
      >
        {links.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={isActive ? "location" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-2 text-sm font-semibold transition-colors ${
                isActive
                  ? "border-field-green-dark text-navy"
                  : "border-transparent text-muted hover:text-navy"
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}

export function PhotoLightboxModal({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}: {
  readonly items: readonly LightboxPhotoItem[];
  readonly activeIndex: number | null;
  readonly onClose: () => void;
  readonly onChangeIndex: (nextIndex: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;
  const currentItem =
    activeIndex !== null ? (items[activeIndex] ?? null) : null;
  const hasMultiple = items.length > 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) {
      return;
    }

    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) {
        dialog.close();
      }
      triggerRef.current?.focus();
      triggerRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen || !currentItem || activeIndex === null) {
    return null;
  }

  const isIllustration = isIllustrationPhoto(currentItem.photoUrl);

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDialogElement>) {
    if (!hasMultiple || activeIndex === null) {
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onChangeIndex((activeIndex - 1 + items.length) % items.length);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onChangeIndex((activeIndex + 1) % items.length);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={currentItem.title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dialogRef.current?.close();
        }
      }}
      onKeyDown={handleDialogKeyDown}
      className="fixed inset-0 m-auto max-h-none max-w-none overflow-visible bg-transparent p-4 backdrop:bg-navy/80"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border border-navy-border bg-navy text-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-navy-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {currentItem.title}
            </p>
            <p className="mt-0.5 truncate text-xs text-on-navy tabular">
              {currentItem.timestampLabel}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hasMultiple ? (
              <span className="rounded-xl border border-navy-border bg-navy-soft px-3 py-1 text-xs font-semibold text-on-navy tabular">
                {activeIndex + 1} / {items.length}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup perbesaran foto"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-navy-border bg-navy-soft px-4 text-xs font-semibold text-white transition-colors hover:bg-navy-hover"
            >
              <X size={14} aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[260px] flex-1 items-center justify-center bg-navy-deep p-2 sm:p-4">
          <img
            src={currentItem.photoUrl}
            alt={
              isIllustration
                ? "Foto ilustrasi, bukan foto proyek ini"
                : currentItem.title
            }
            className="max-h-[62vh] w-auto max-w-full rounded-lg object-contain"
          />
          <IllustrationTag src={currentItem.photoUrl} position="bottom-left" />

          {hasMultiple ? (
            <>
              <button
                type="button"
                aria-label="Foto sebelumnya"
                onClick={() =>
                  onChangeIndex((activeIndex - 1 + items.length) % items.length)
                }
                className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-navy/80 text-white transition-colors hover:bg-navy"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Foto berikutnya"
                onClick={() =>
                  onChangeIndex((activeIndex + 1) % items.length)
                }
                className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-navy/80 text-white transition-colors hover:bg-navy"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-border bg-navy px-4 py-3 text-xs sm:px-5">
          <p className="text-on-navy">{currentItem.caption}</p>
          {currentItem.withinGeofence !== undefined &&
          currentItem.distanceM !== undefined ? (
            <span
              className={`shrink-0 rounded-full px-3 py-1 font-semibold tabular ${
                currentItem.withinGeofence
                  ? "bg-status-green text-white"
                  : "bg-status-amber text-white"
              }`}
            >
              {currentItem.withinGeofence
                ? `Dalam radius ${currentItem.distanceM} m`
                : `Luar radius ${currentItem.distanceM} m`}
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-navy-soft px-3 py-1 font-semibold text-on-navy">
              Lampiran hak jawab resmi
            </span>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function ProjectPhotoGallery({
  projectCode,
  projectTitle,
  frames,
  initialUser,
  summary,
}: {
  readonly projectCode: string;
  readonly projectTitle: string;
  readonly frames: readonly TimelineFrameItem[];
  readonly summary: ReactNode;
  readonly initialUser: DemoUser | null;
}) {
  const { user } = useSyncedSession(initialUser);
  const isOfficial = user?.role === "perangkat_desa";

  const [selectedIndex, setSelectedIndex] = useState<number>(
    Math.max(0, frames.length - 1),
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIndex(Math.max(0, frames.length - 1));
    setLightboxIndex(null);
  }, [frames.length, projectCode]);

  const lightboxItems: readonly LightboxPhotoItem[] = useMemo(
    () =>
      frames.map((frame) => ({
        id: frame.id,
        photoUrl: frame.photoUrl,
        title: `${projectCode} - Klaim progres ${frame.progressPct}%`,
        caption: frame.decreaseReason
          ? `${frame.caption} (Koreksi: ${frame.decreaseReason})`
          : frame.caption,
        timestampLabel: frame.capturedAtLabel,
        distanceM: frame.distanceM,
        withinGeofence: frame.withinGeofence,
      })),
    [frames, projectCode],
  );

  const evidenceLayout = "grid items-start gap-4 p-4 text-white sm:p-6 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)] lg:gap-6 lg:p-7";

  if (frames.length === 0) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 pb-5 sm:px-6 lg:px-10 xl:px-12">
        <div className="overflow-hidden rounded-[28px] bg-navy">
          <div className={evidenceLayout}>
            <div className="flex min-h-[220px] flex-col items-center justify-center rounded-[20px] border border-line bg-canvas p-8 text-center sm:min-h-[420px]">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-sage text-field-green-dark">
                <Camera size={22} aria-hidden="true" />
              </span>
              <p className="mt-4 text-base font-bold text-navy">
                Belum ada foto progres lapangan dari perangkat desa
              </p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Proyek {projectCode} belum memiliki dokumentasi lapangan resmi. Warga di sekitar lokasi tetap dapat mengirim foto kondisi lapangan pertama langsung lewat kamera.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={`/proyek/${projectCode}/cek`}
                  className="inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Kirim verifikasi warga pertama
                </Link>

                {isOfficial ? (
                  <Link
                    href={`/kelola?proyek=${projectCode}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-sage-border bg-sage px-5 text-sm font-semibold text-field-green-dark transition-colors hover:bg-sage-border"
                  >
                    Unggah foto progres resmi
                  </Link>
                ) : null}
              </div>

              {!isOfficial ? (
                <Link
                  href={`/kelola?proyek=${projectCode}`}
                  className="mt-4 inline-flex min-h-11 items-center text-xs font-semibold text-muted underline decoration-line underline-offset-4 hover:text-navy"
                >
                  Perangkat desa? Unggah dokumentasi melalui Panel Perangkat
                </Link>
              ) : null}
            </div>
            {summary}
          </div>
        </div>
      </div>
    );
  }

  const safeIndex = Math.min(selectedIndex, frames.length - 1);
  const activeFrame = frames[safeIndex] ?? frames[0];

  if (!activeFrame) {
    return null;
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-5 sm:px-6 lg:px-10 xl:px-12">
      <div className="overflow-hidden rounded-[28px] bg-navy">
        <div className={evidenceLayout}>
          <div className="min-w-0">
            <div className="group relative h-[clamp(10rem,49vw,21.25rem)] overflow-hidden rounded-[20px] border border-white/15 bg-canvas sm:h-[420px]">
              <button
                type="button"
                onClick={() => setLightboxIndex(safeIndex)}
                aria-label={`Perbesar foto klaim progres ${activeFrame.progressPct}% ${projectTitle}`}
                className="relative block h-full w-full cursor-zoom-in text-left"
              >
                <IllustrationTag src={activeFrame.photoUrl} />
                <img
                  src={activeFrame.photoUrl}
                  alt={
                    isIllustrationPhoto(activeFrame.photoUrl)
                      ? "Foto ilustrasi, bukan foto proyek ini"
                      : `Foto progres ${projectTitle} ${activeFrame.progressPct}%`
                  }
                  className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.01]"
                />
              </button>

              <button
                type="button"
                onClick={() => setLightboxIndex(safeIndex)}
                className="absolute right-4 top-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white transition-colors jejak-glass-dark hover:bg-navy/80"
              >
                <Maximize2 size={13} aria-hidden="true" />
                <span>Perbesar foto</span>
              </button>

              <div className="pointer-events-none absolute bottom-4 left-4 inline-flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white tabular jejak-glass-dark">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    activeFrame.withinGeofence ? "bg-field-green" : "bg-status-amber-marker"
                  }`}
                />
                <span>
                  {activeFrame.isLatest ? "Laporan terbaru" : "Arsip"} · {activeFrame.progressPct}% · {activeFrame.capturedAtLabel},{" "}
                  {activeFrame.withinGeofence
                    ? `dalam radius ${activeFrame.distanceM} m`
                    : `luar radius ${activeFrame.distanceM} m`}
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-white/85">
              {!activeFrame.isLatest && <button type="button" onClick={() => setSelectedIndex(frames.length - 1)}
                className="mr-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">Kembali ke foto terbaru</button>}
              {isIllustrationPhoto(activeFrame.photoUrl)
                ? "Ilustrasi proyek demo. Foto lapangan sungguhan ditampilkan setelah diunggah dari lokasi."
                : "Foto kamera di lokasi. Waktu dan jarak dicatat otomatis oleh server."}
            </p>
          </div>
          {summary}
        </div>
      </div>

      <div
        className={`grid grid-cols-2 gap-3 pt-4 ${
          frames.length >= 4
            ? "sm:grid-cols-2 md:grid-cols-4"
            : frames.length === 2
              ? "sm:grid-cols-2"
              : "sm:grid-cols-3"
        }`}
      >
        {frames.map((frame, index) => {
          const isSelected = index === safeIndex;
          const isIllustration = isIllustrationPhoto(frame.photoUrl);
          return (
            <button
              key={frame.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedIndex(index)}
              className={`flex flex-col rounded-[18px] border p-2.5 text-left transition-colors focus-visible:outline-2 ${
                isSelected
                  ? "border-field-green bg-sage/55 ring-2 ring-field-green/25"
                  : "border-line bg-surface hover:border-navy/40 hover:bg-canvas"
              }`}
            >
              <div className="relative h-20 w-full overflow-hidden rounded-xl bg-canvas sm:h-[108px]">
                <IllustrationTag src={frame.photoUrl} position="bottom-left" />
                <img
                  loading="lazy"
                  src={frame.photoUrl}
                  alt={
                    isIllustration
                      ? "Foto ilustrasi, bukan foto proyek ini"
                      : `Klaim progres ${frame.progressPct}% ${projectCode}`
                  }
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-navy tabular">
                <span>Klaim progres {frame.progressPct}%</span>
                {frame.isLatest ? (
                  <span className="rounded-full bg-sage px-2 py-0.5 text-xs font-semibold text-field-green-dark">
                    Terbaru
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-xs text-muted tabular">
                <span>{frame.dateShort}</span>{" "}
                <span
                  className={
                    frame.withinGeofence
                      ? "font-semibold text-field-green-dark"
                      : "font-semibold text-status-amber"
                  }
                >
                  {frame.withinGeofence
                    ? `radius ${frame.distanceM} m`
                    : `luar radius ${frame.distanceM} m`}
                </span>
              </p>
              {frame.decreaseReason ? (
                <p className="mt-1.5 rounded-xl bg-status-amber-bg px-2.5 py-1 text-sm leading-snug text-status-amber">
                  Koreksi: {frame.decreaseReason}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      <PhotoLightboxModal
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}

export function CitizenVerificationList({
  projectCode, canVerify, unit,
  items,
}: {
  readonly projectCode: string;
  readonly canVerify: boolean;
  readonly unit: string | null;
  readonly items: readonly CitizenVerificationDisplayItem[];
}) {
  const [filter, setFilter] = useState<VerificationFilter>("semua");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const pendingReport = useRef<string | null>(null);

  function changeFilter(next: VerificationFilter) {
    const target = items.find(item => "#temuan-" + item.verification.id === window.location.hash);
    if (target && next !== "semua" && target.verification.verdict !== next) {
      // A second visit to the same hidden fragment would not fire hashchange.
      window.history.replaceState(null, "", "#verifikasi-warga");
      document.getElementById("verifikasi-warga")?.scrollIntoView({ block: "start" });
    }
    setFilter(next);
    setLightboxIndex(null);
  }

  useEffect(() => {
    if (filter === "semua") {
      const id = pendingReport.current;
      pendingReport.current = null;
      if (id && window.location.hash === "#" + id) {
        const report = document.getElementById(id);
        report?.focus({ preventScroll: true });
        report?.scrollIntoView({ block: "start" });
      }
      return;
    }

    function showLinkedReport() {
      const id = window.location.hash.slice(1);
      if (!id.startsWith("temuan-") || !items.some(item => "temuan-" + item.verification.id === id)) return;
      pendingReport.current = id;
      setLightboxIndex(null);
      setFilter("semua");
    }
    window.addEventListener("hashchange", showLinkedReport);
    return () => window.removeEventListener("hashchange", showLinkedReport);
  }, [filter, items]);

  const mismatchCount = useMemo(
    () => items.filter((item) => item.verification.verdict === "tidak_sesuai").length,
    [items],
  );
  const sesuaiCount = useMemo(
    () => items.filter((item) => item.verification.verdict === "sesuai").length,
    [items],
  );

  const filteredItems = useMemo(() => {
    if (filter === "semua") {
      return items;
    }
    return items.filter((item) => item.verification.verdict === filter);
  }, [filter, items]);

  const lightboxItems: readonly LightboxPhotoItem[] = useMemo(
    () =>
      filteredItems.map(({ verification }) => ({
        id: verification.id,
        photoUrl: verification.photoUrl,
        title: `${verification.userLabel} (${
          verification.verdict === "tidak_sesuai" ? "Tidak sesuai" : "Sesuai"
        })`,
        caption: verification.note || formatPhysicalState(verification.physicalState),
        timestampLabel: verification.createdAtLabel,
        distanceM: verification.distanceM,
        withinGeofence: verification.withinGeofence,
      })),
    [filteredItems],
  );

  if (items.length === 0) {
    return (
      <div className="mt-4 rounded-[24px] p-6 text-center jejak-glass-card">
        <p className="text-sm font-bold text-navy">
          Belum ada penilaian warga untuk proyek ini
        </p>
        <p className="mt-1 text-sm text-muted">
          Jika berada di sekitar lokasi proyek, kirimkan foto kondisi lapangan langsung lewat kamera.
        </p>
        {canVerify && <Link
          href={`/proyek/${projectCode}/cek`}
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-xs font-semibold text-white hover:bg-navy-soft"
        >
          Kirim penilaian pertama
        </Link>}
      </div>
    );
  }

  const filterButtons: readonly {
    readonly id: VerificationFilter;
    readonly label: string;
    readonly count: number;
  }[] = [
    { id: "semua", label: "Semua", count: items.length },
    { id: "tidak_sesuai", label: "Tidak sesuai", count: mismatchCount },
    { id: "sesuai", label: "Sesuai", count: sesuaiCount },
  ];

  return (
    <div className="mt-4">
      <div
        role="group"
        aria-label="Filter penilaian warga"
        className="flex flex-wrap items-center gap-2"
      >
        {filterButtons.map((btn) => {
          const isActive = filter === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => changeFilter(btn.id)}
              className={`min-h-11 rounded-xl px-4 text-xs font-semibold transition-colors tabular ${
                isActive
                  ? "bg-navy text-white"
                  : "border border-line bg-surface text-navy hover:border-navy hover:bg-canvas"
              }`}
            >
              {btn.label} ({btn.count})
            </button>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <div className="mt-4 rounded-[24px] p-5 text-center jejak-glass-card">
          <p className="text-xs font-semibold text-navy">
            Tidak ada penilaian warga pada kategori ini.
          </p>
          <button
            type="button"
            onClick={() => setFilter("semua")}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-line bg-canvas px-4 text-xs font-semibold text-navy hover:bg-sage"
          >
            Tampilkan semua ({items.length})
          </button>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-line rounded-[24px] px-5 jejak-glass-card">
          {filteredItems.map(({ verification: v, countLabel, current, counts }, index) => (
            <article
              key={v.id}
              id={"temuan-" + v.id}
              tabIndex={-1}
              className="scroll-mt-16 py-5 target:bg-sage focus:bg-sage"
            >
              <div className="grid min-w-0 grid-cols-[auto_1fr] items-start gap-x-3.5 gap-y-2">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  aria-label={`Perbesar foto penilaian ${v.userLabel}`}
                  className="group relative h-16 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-field-green"
                >
                  {isIllustrationPhoto(v.photoUrl) && (
                    <span className="absolute inset-x-0 bottom-0 bg-navy/90 py-1 text-xs font-semibold text-white">Ilustrasi</span>
                  )}
                  <img
                    loading="lazy"
                    src={v.photoUrl}
                    alt={
                      isIllustrationPhoto(v.photoUrl)
                        ? "Foto ilustrasi, bukan foto proyek ini"
                        : `Foto penilaian ${v.userLabel} untuk ${projectCode}`
                    }
                    className="h-full w-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy/75 text-white opacity-90 transition-opacity group-hover:opacity-100"
                  >
                    <ZoomIn size={11} />
                  </span>
                </button>
                <div className="contents sm:block">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-navy">
                      {v.userLabel}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                        v.verdict === "tidak_sesuai"
                          ? "bg-status-red-bg text-status-red"
                          : "bg-sage text-field-green-dark"
                      }`}
                    >
                      {v.verdict === "tidak_sesuai" ? "Tidak sesuai" : "Sesuai"}
                    </span>
                    <span className="w-full text-xs text-muted sm:w-auto">
                      {formatPhysicalState(v.physicalState)}
                    </span>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <p className="mt-1 text-sm leading-relaxed text-navy/90 [overflow-wrap:anywhere]">
                      {v.note}
                    </p>
                    {v.signPresent !== undefined || v.observedVolume !== undefined ? (
                      <p className="mt-1 text-sm text-navy tabular">
                        {v.signPresent !== undefined
                          ? `Papan proyek: ${v.signPresent ? "ada" : "tidak ada"}`
                          : null}
                        {v.signPresent !== undefined && v.observedVolume !== undefined ? ", " : null}
                        {v.observedVolume !== undefined
                          ? `volume terlihat sekitar ${volumeText(v.observedVolume, unit ?? "")}`
                          : null}
                      </p>
                    ) : null}
                    {v.detailPhotoUrl ? (
                      <a
                        href={v.detailPhotoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-field-green-dark underline underline-offset-4"
                      >
                        Lihat foto detail pekerjaan
                      </a>
                    ) : null}
                    <p className="mt-1.5 text-sm text-muted tabular">
                      {v.createdAtLabel}, bukti {v.distanceM} m dari titik
                      {!current ? ", progres sebelumnya" : !v.countedForRedBadge ? `, ${countLabel}` : ""}
                    </p>
                    {v.peerVerdict && v.peerVerificationId ? (
                      <a href={"#temuan-" + v.peerVerificationId}
                        className="inline-flex min-h-11 items-center text-xs font-semibold text-field-green-dark underline underline-offset-4">
                        {peerLabels[v.peerVerdict]} · Lihat temuan awal
                      </a>
                    ) : current && !v.isPeer && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                        <p className="text-sm leading-relaxed text-muted">
                          {counts
                            ? [counts.menguatkan + " menguatkan", counts.berbeda + " berbeda", counts.perkembangan + " perkembangan"].join(" · ")
                            : "Menunggu cek ulang warga lain"}
                        </p>
                        {canVerify && (
                          <Link href={"/proyek/" + projectCode + "/cek?temuan=" + encodeURIComponent(v.id)}
                            aria-label={"Cek ulang temuan " + v.userLabel}
                            className="inline-flex min-h-11 items-center rounded-xl border border-sage-border px-3 text-xs font-bold text-field-green-dark transition-colors hover:bg-sage">
                            Cek ulang temuan
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <PhotoLightboxModal
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}

export function OfficialResponseList({
  projectCode,
  responses,
}: {
  readonly projectCode: string;
  readonly responses: readonly OfficialResponse[];
}) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const photoItems = useMemo(() => {
    const items: LightboxPhotoItem[] = [];
    const indexById = new Map<string, number>();
    for (const resp of responses) {
      if (!resp.photoUrl) {
        continue;
      }
      indexById.set(resp.id, items.length);
      items.push({
        id: resp.id,
        photoUrl: resp.photoUrl,
        title: `Hak jawab ${resp.authorRole} (${projectCode})`,
        caption: resp.message,
        timestampLabel: resp.createdAtLabel,
      });
    }
    return { items, indexById };
  }, [projectCode, responses]);

  if (responses.length === 0) {
    return (
      <div className="mt-4 rounded-[24px] p-5 text-sm text-muted jejak-glass-card">
        Belum ada tanggapan resmi perangkat desa untuk proyek ini.
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {responses.map((resp) => {
        const photoIdx = resp.photoUrl
          ? (photoItems.indexById.get(resp.id) ?? null)
          : null;
        const isIllustration = isIllustrationPhoto(resp.photoUrl);

        return (
          <article
            key={resp.id}
            id={"jawaban-" + resp.id}
            className="scroll-mt-16 rounded-[24px] p-5 jejak-glass-card target:ring-2 target:ring-field-green"
          >
            <p className="text-sm leading-relaxed text-navy">
              {resp.findingId && (
                <a href={"#temuan-warga-" + resp.findingId} className="flex min-h-11 items-center font-semibold text-field-green-dark underline underline-offset-4">
                  Jawaban atas temuan warga
                </a>
              )}
              &ldquo;{resp.message}&rdquo;
            </p>

            {resp.photoUrl && photoIdx !== null ? (
              <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-end sm:gap-3.5">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(photoIdx)}
                  aria-label={`Perbesar foto lampiran hak jawab ${projectCode}`}
                  className="group relative h-32 w-full max-w-[220px] shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-field-green"
                >
                  <IllustrationTag src={resp.photoUrl} position="bottom-left" />
                  <img
                    loading="lazy"
                    src={resp.photoUrl}
                    alt={
                      isIllustration
                        ? "Foto ilustrasi, bukan foto proyek ini"
                        : `Foto lampiran hak jawab ${resp.authorRole} untuk ${projectCode}`
                    }
                    className="h-full w-full object-cover"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(photoIdx)}
                  className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-navy transition-colors hover:border-navy hover:bg-sage"
                >
                  <Maximize2 size={13} aria-hidden="true" />
                  <span>Perbesar foto lampiran</span>
                </button>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span className="font-medium text-navy/80">
                {resp.authorRole}
              </span>
              <span className="tabular">{resp.createdAtLabel}</span>
            </div>
          </article>
        );
      })}

      <PhotoLightboxModal
        items={photoItems.items}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
}
