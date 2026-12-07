"use client";

import { IllustrationTag } from "@/components/IllustrationTag";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSyncedSession } from "@/lib/session-events";
import {
  formatPhysicalState,
  type DemoUser,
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
}

export interface LightboxPhotoItem {
  readonly id: string;
  readonly photoUrl: string;
  readonly title: string;
  readonly caption: string;
  readonly timestampLabel: string;
  readonly distanceM: number;
  readonly withinGeofence: boolean;
}

type VerificationFilter = "semua" | "tidak_sesuai" | "sesuai";

const JUMP_LINKS = [
  { id: "bukti-foto", label: "Foto & Penilaian" },
  { id: "pencairan-progres", label: "Pencairan & Progres" },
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
    <div className="flex flex-wrap items-center gap-2">
      <label
        htmlFor="project-quick-switcher"
        className="shrink-0 text-xs font-medium text-[#576271]"
      >
        Pindah proyek
      </label>
      <div className="relative min-w-0">
        <select
          id="project-quick-switcher"
          aria-label="Pindah proyek"
          value={currentCode}
          onChange={(event) => {
            const nextCode = event.target.value;
            if (nextCode && nextCode !== currentCode) {
              router.push(`/proyek/${nextCode}`);
            }
          }}
          className="jejak-select w-[210px] max-w-full cursor-pointer appearance-none truncate text-ellipsis rounded-[8px] border border-[#D5D5CD] bg-white py-1.5 pl-3 pr-9 text-xs font-semibold text-[#0B1F3B] transition-colors hover:border-[#0B1F3B] sm:w-[280px]"
        >
          {projects.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code}: {item.title}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center bg-white pl-1 text-[#576271]"
        >
          <ChevronDown size={14} />
        </span>
      </div>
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
    <div className={`mt-3 flex-wrap items-center gap-2.5 lg:flex lg:justify-end ${isOfficial ? "flex" : "hidden"}`}>
      <Link
        href={`/proyek/${projectCode}/cek`}
        className="hidden items-center justify-center lg:inline-flex rounded-[8px] min-h-11 bg-[#0B1F3B] px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
      >
        Mulai Verifikasi Lapangan
      </Link>
      <Link
        href={`/proyek/${projectCode}/lapor`}
        className="hidden items-center justify-center lg:inline-flex rounded-[8px] border border-[#D5D5CD] bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#0B1F3B] transition-colors hover:bg-[#F9F9F5]"
      >
        Buat draf LAPOR!
      </Link>
      {isOfficial ? (
        <Link
          href={`/kelola?proyek=${projectCode}`}
          className="inline-flex min-h-11 items-center justify-center rounded-[8px] border border-[#CEDECA] bg-[#EEF3EC] px-4 py-2.5 text-center text-sm font-semibold text-[#2F6E38] transition-colors hover:bg-[#DFE9DB]"
        >
          Kelola proyek
        </Link>
      ) : null}
    </div>
  );
}

export function MobileStickyActionBar({
  projectCode,
}: {
  readonly projectCode: string;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D5D5CD] bg-[#F4F6F3] px-4 py-2.5 lg:hidden">
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          href={`/proyek/${projectCode}/cek`}
          className="inline-flex items-center justify-center rounded-[8px] bg-[#0B1F3B] min-h-11 px-3 py-2.5 text-center text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
        >
          Mulai Verifikasi
        </Link>
        <Link
          href={`/proyek/${projectCode}/lapor`}
          className="inline-flex items-center justify-center rounded-[8px] border border-[#D5D5CD] bg-white min-h-11 px-3 py-2.5 text-center text-xs font-semibold text-[#0B1F3B] transition-colors hover:bg-[#F9F9F5]"
        >
          Draf LAPOR!
        </Link>
      </div>
    </div>
  );
}

export function ProjectSectionJumpBar() {
  const [activeId, setActiveId] = useState<string>("bukti-foto");
  const clickLockRef = useRef<{ readonly id: string; readonly until: number } | null>(
    null,
  );

  useEffect(() => {
    function updateActiveFromScroll() {
      const lock = clickLockRef.current;
      if (lock && Date.now() < lock.until) {
        return;
      }

      const elements = JUMP_LINKS.map((item) =>
        document.getElementById(item.id),
      ).filter((el): el is HTMLElement => el !== null);

      const firstEl = elements[0];
      if (!firstEl) {
        return;
      }

      const isAtBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;

      if (isAtBottom) {
        let lowestEl = firstEl;
        let lowestBottom = lowestEl.getBoundingClientRect().bottom;
        for (const el of elements) {
          const rect = el.getBoundingClientRect();
          if (rect.bottom > lowestBottom + 4) {
            lowestBottom = rect.bottom;
            lowestEl = el;
          }
        }
        setActiveId(lowestEl.id);
        return;
      }

      let candidateId = firstEl.id;
      let candidateTop = Number.NEGATIVE_INFINITY;

      for (const el of elements) {
        const top = el.getBoundingClientRect().top;
        if (top <= 170 && top > candidateTop + 4) {
          candidateTop = top;
          candidateId = el.id;
        }
      }

      setActiveId(candidateId);
    }

    function clearClickLock() {
      clickLockRef.current = null;
    }

    updateActiveFromScroll();
    window.addEventListener("scroll", updateActiveFromScroll, { passive: true });
    window.addEventListener("resize", updateActiveFromScroll, { passive: true });
    window.addEventListener("wheel", clearClickLock, { passive: true });
    window.addEventListener("touchstart", clearClickLock, { passive: true });

    return () => {
      window.removeEventListener("scroll", updateActiveFromScroll);
      window.removeEventListener("resize", updateActiveFromScroll);
      window.removeEventListener("wheel", clearClickLock);
      window.removeEventListener("touchstart", clearClickLock);
    };
  }, []);

  return (
    <div className="sticky top-16 z-30 border-y border-[#D5D5CD] bg-[#F4F6F3] shadow-[0_2px_10px_rgba(11,31,59,0.06)] lg:top-20">
      <nav
        aria-label="Navigasi bagian halaman proyek"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto px-5 py-2.5 sm:px-8 lg:px-16 xl:px-20 2xl:px-28"
      >
        {JUMP_LINKS.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={() => {
                clickLockRef.current = {
                  id: item.id,
                  until: Date.now() + 700,
                };
                setActiveId(item.id);
              }}
              aria-current={isActive ? "location" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[8px] px-3.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-[#0B1F3B] text-white"
                  : "border border-[#D5D5CD] bg-white text-[#0B1F3B] hover:border-[#0B1F3B] hover:bg-[#EEF3EC]"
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
  const [mounted, setMounted] = useState(false);
  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;
  const currentItem =
    activeIndex !== null ? (items[activeIndex] ?? null) : null;
  const hasMultiple = items.length > 1;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || activeIndex === null) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (!hasMultiple || activeIndex === null) {
        return;
      }
      if (event.key === "ArrowLeft") {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (event.key === "ArrowRight") {
        onChangeIndex((activeIndex + 1) % items.length);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, hasMultiple, isOpen, items.length, onChangeIndex, onClose]);

  if (!mounted || !isOpen || !currentItem || activeIndex === null) {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.title}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1F3B]/85 p-4 backdrop-blur-xs sm:p-6"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2D4566] bg-[#0B1F3B] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#2D4566] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {currentItem.title}
            </p>
            <p className="mt-0.5 truncate text-xs text-[#DCE9F7] tabular">
              {currentItem.timestampLabel}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hasMultiple ? (
              <span className="rounded-[4px] border border-[#2D4566] bg-[#173052] px-2.5 py-1 text-xs font-semibold text-[#DCE9F7] tabular">
                {activeIndex + 1} / {items.length}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup perbesaran foto"
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#2D4566] bg-[#173052] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#23436E]"
            >
              <X size={14} aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[260px] flex-1 items-center justify-center bg-[#08172D] p-2 sm:p-4">
          <img
            src={currentItem.photoUrl}
            alt={currentItem.title}
            className="max-h-[62vh] w-auto max-w-full rounded-lg object-contain"
          />
          <IllustrationTag src={currentItem.photoUrl} />

          {hasMultiple ? (
            <>
              <button
                type="button"
                aria-label="Foto sebelumnya"
                onClick={() =>
                  onChangeIndex((activeIndex - 1 + items.length) % items.length)
                }
                className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0B1F3B]/80 text-white transition-colors hover:bg-[#0B1F3B]"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Foto berikutnya"
                onClick={() =>
                  onChangeIndex((activeIndex + 1) % items.length)
                }
                className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0B1F3B]/80 text-white transition-colors hover:bg-[#0B1F3B]"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2D4566] bg-[#0B1F3B] px-4 py-3 text-xs sm:px-5">
          <p className="text-[#DCE9F7]">{currentItem.caption}</p>
          <span
            className={`shrink-0 rounded-full px-3 py-1 font-semibold tabular ${
              currentItem.withinGeofence
                ? "bg-[#2F6E38] text-white"
                : "bg-[#92540C] text-white"
            }`}
          >
            {currentItem.withinGeofence
              ? `Dalam radius ${currentItem.distanceM} m`
              : `Luar radius ${currentItem.distanceM} m`}
          </span>
        </div>
      </div>
    </div>,
    document.body,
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

  const evidenceLayout = "grid items-start gap-4 bg-navy px-5 py-5 text-white sm:px-8 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)] lg:px-16 xl:px-20 2xl:px-28";

  if (frames.length === 0) {
    return (
      <div className={evidenceLayout}>
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-[#D5D5CD] bg-white p-8 text-center sm:min-h-[420px]">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF3EC] text-[#2F6E38]">
            <Camera size={22} aria-hidden="true" />
          </span>
          <p className="mt-4 text-base font-bold text-[#0B1F3B]">
            Belum ada foto progres lapangan dari perangkat desa
          </p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#576271]">
            Proyek {projectCode} belum memiliki dokumentasi lapangan resmi. Warga di sekitar lokasi tetap dapat mengirim foto kondisi lapangan pertama langsung lewat kamera.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/proyek/${projectCode}/cek`}
              className="rounded-[8px] bg-[#0B1F3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
            >
              Kirim verifikasi warga pertama
            </Link>

            {isOfficial ? (
              <Link
                href={`/kelola?proyek=${projectCode}`}
                className="rounded-[8px] border border-[#CEDECA] bg-[#EEF3EC] px-4 py-2.5 text-sm font-semibold text-[#2F6E38] transition-colors hover:bg-[#DFE9DB]"
              >
                Unggah foto progres resmi
              </Link>
            ) : null}
          </div>

          {!isOfficial ? (
            <Link
              href={`/kelola?proyek=${projectCode}`}
              className="mt-4 text-xs font-semibold text-[#576271] underline decoration-[#D5D5CD] underline-offset-4 hover:text-[#0B1F3B]"
            >
              Perangkat desa? Unggah dokumentasi melalui Panel Perangkat
            </Link>
          ) : null}
        </div>
        {summary}
      </div>
    );
  }

  const safeIndex = Math.min(selectedIndex, frames.length - 1);
  const activeFrame = frames[safeIndex] ?? frames[0];

  if (!activeFrame) {
    return null;
  }

  return (
    <div>
      <div className={evidenceLayout}>
        <div className="min-w-0">
          <div className="group relative h-[clamp(10rem,49vw,21.25rem)] overflow-hidden rounded-xl border border-[#D5D5CD] bg-white sm:h-[420px]">
            <button
              type="button"
              onClick={() => setLightboxIndex(safeIndex)}
              aria-label={`Perbesar foto klaim progres ${activeFrame.progressPct}% ${projectTitle}`}
              className="relative block h-full w-full cursor-zoom-in text-left"
            >
              <IllustrationTag src={activeFrame.photoUrl} />
              <img
                src={activeFrame.photoUrl}
                alt={`Foto progres ${projectTitle} ${activeFrame.progressPct}%`}
                className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.01]"
              />
            </button>

            <button
              type="button"
              onClick={() => setLightboxIndex(safeIndex)}
              className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-[8px] border border-white/25 bg-[#0B1F3B]/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-[#0B1F3B]"
            >
              <Maximize2 size={13} aria-hidden="true" />
              <span>Perbesar foto</span>
            </button>

            <div className="pointer-events-none absolute bottom-4 left-4 inline-flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-lg bg-[#0B1F3B]/90 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs tabular">
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activeFrame.withinGeofence ? "bg-[#4E9A47]" : "bg-[#D97706]"
                }`}
              />
              <span>
                KLAIM {activeFrame.progressPct}%, {activeFrame.capturedAtLabel},{" "}
                {activeFrame.withinGeofence
                  ? `dalam radius ${activeFrame.distanceM} m`
                  : `luar radius ${activeFrame.distanceM} m`}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/85">
            Foto kamera di lokasi. Waktu dan jarak dicatat otomatis oleh server.
          </p>
        </div>
        {summary}
      </div>

      <div
        className={`grid grid-cols-2 gap-3 px-5 pt-4 sm:px-8 lg:px-16 xl:px-20 2xl:px-28 ${
          frames.length >= 4
            ? "sm:grid-cols-2 md:grid-cols-4"
            : frames.length === 2
              ? "sm:grid-cols-2"
              : "sm:grid-cols-3"
        }`}
      >
        {frames.map((frame, index) => {
          const isSelected = index === safeIndex;
          return (
            <button
              key={frame.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedIndex(index)}
              className="flex flex-col text-left focus-visible:outline-2"
            >
              <div
                className={`h-20 w-full overflow-hidden rounded-lg bg-white transition-colors sm:h-[108px] ${
                  isSelected
                    ? "border-2 border-[#4E9A47] ring-2 ring-[#4E9A47]/35"
                    : "border border-[#D5D5CD] hover:border-[#0B1F3B]/50"
                }`}
              >
                <img
                  src={frame.photoUrl}
                  alt={`Klaim progres ${frame.progressPct}% ${projectCode}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#0B1F3B] tabular">
                <span>Klaim progres {frame.progressPct}%</span>
                {frame.isLatest ? (
                  <span className="rounded bg-[#EEF3EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#2F6E38]">
                    Terbaru
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#576271] tabular">
                <span>{frame.dateShort}</span>{" "}
                <span
                  className={
                    frame.withinGeofence
                      ? "font-semibold text-[#256B28]"
                      : "font-semibold text-[#92540C]"
                  }
                >
                  {frame.withinGeofence
                    ? `radius ${frame.distanceM} m`
                    : `luar radius ${frame.distanceM} m`}
                </span>
              </p>
              {frame.decreaseReason ? (
                <p className="mt-1.5 rounded bg-[#FDF3D7] px-2 py-1 text-[11px] leading-snug text-[#92540C]">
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
  projectCode,
  items,
}: {
  readonly projectCode: string;
  readonly items: readonly CitizenVerificationDisplayItem[];
}) {
  const [filter, setFilter] = useState<VerificationFilter>("semua");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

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
      <div className="mt-4 rounded-xl border border-[#D5D5CD] bg-white p-6 text-center">
        <p className="text-sm font-bold text-[#0B1F3B]">
          Belum ada penilaian warga untuk proyek ini
        </p>
        <p className="mt-1 text-xs text-[#576271]">
          Jika berada di sekitar lokasi proyek, kirimkan foto kondisi lapangan langsung lewat kamera.
        </p>
        <Link
          href={`/proyek/${projectCode}/cek`}
          className="mt-4 inline-flex rounded-[8px] bg-[#0B1F3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173052]"
        >
          Kirim penilaian pertama
        </Link>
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
              onClick={() => {
                setFilter(btn.id);
                setLightboxIndex(null);
              }}
              className={`min-h-11 rounded-[8px] px-3.5 text-xs font-semibold transition-colors tabular ${
                isActive
                  ? "bg-[#0B1F3B] text-white"
                  : "border border-[#D5D5CD] bg-white text-[#0B1F3B] hover:border-[#0B1F3B]"
              }`}
            >
              {btn.label} ({btn.count})
            </button>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <div className="mt-4 rounded-xl border border-[#D5D5CD] bg-white p-5 text-center">
          <p className="text-xs font-semibold text-[#0B1F3B]">
            Tidak ada penilaian warga pada kategori ini.
          </p>
          <button
            type="button"
            onClick={() => setFilter("semua")}
            className="mt-3 rounded-[8px] border border-[#D5D5CD] bg-[#F4F6F3] px-3 py-1.5 text-xs font-semibold text-[#0B1F3B] hover:bg-[#EEF3EC]"
          >
            Tampilkan semua ({items.length})
          </button>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-[#D5D5CD]">
          {filteredItems.map(({ verification: v, countLabel }, index) => (
            <article
              key={v.id}
              className="flex flex-col gap-4 py-4 first:pt-2 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  aria-label={`Perbesar foto penilaian ${v.userLabel}`}
                  className="group relative h-16 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-[8px] border border-[#D5D5CD] bg-white transition-colors hover:border-[#4E9A47]"
                >
                  <img
                    src={v.photoUrl}
                    alt={`Foto penilaian ${v.userLabel} untuk ${projectCode}`}
                    className="h-full w-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0B1F3B]/75 text-white opacity-90 transition-opacity group-hover:opacity-100"
                  >
                    <ZoomIn size={11} />
                  </span>
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0B1F3B]">
                      {v.userLabel}
                    </span>
                    <span className="text-xs text-[#576271]">
                      {formatPhysicalState(v.physicalState)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-[#0B1F3B]/90">
                    {v.note}
                  </p>
                  {v.signPresent !== undefined || v.observedVolume !== undefined ? (
                    <p className="mt-1 text-xs text-[#0B1F3B] tabular">
                      {v.signPresent !== undefined
                        ? `Papan proyek: ${v.signPresent ? "ada" : "tidak ada"}`
                        : null}
                      {v.signPresent !== undefined && v.observedVolume !== undefined ? ", " : null}
                      {v.observedVolume !== undefined
                        ? `volume terlihat sekitar ${v.observedVolume.toLocaleString("id-ID")}`
                        : null}
                    </p>
                  ) : null}
                  {v.detailPhotoUrl ? (
                    <a
                      href={v.detailPhotoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-[#256B28] underline underline-offset-4"
                    >
                      Lihat foto detail pekerjaan
                    </a>
                  ) : null}
                  <p className="mt-1.5 text-xs text-[#576271] tabular">
                    {v.createdAtLabel}, bukti {v.distanceM} m dari titik
                    {!v.countedForRedBadge ? ` (${countLabel})` : ""}
                  </p>
                </div>
              </div>

              <span
                className={`shrink-0 self-start rounded-[4px] px-2.5 py-1 text-xs font-semibold ${
                  v.verdict === "tidak_sesuai"
                    ? "bg-[#FDE8E8] text-[#B82323]"
                    : "bg-[#DCEFD8] text-[#256B28]"
                }`}
              >
                {v.verdict === "tidak_sesuai" ? "Tidak sesuai" : "Sesuai"}
              </span>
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
