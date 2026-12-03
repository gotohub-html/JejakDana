"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  LogOut,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { emitSessionChanged, useSyncedSession } from "@/lib/session-events";
import {
  formatBadgeLabel,
  formatMismatchReason,
  formatPhysicalState,
  type BadgeKind,
  type CitizenVerdict,
  type ComputedProject,
  type DemoUser,
  type ModerationStatus,
  type PublicCitizenVerification,
} from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

interface ModerationClientProps {
  readonly initialProjects: readonly ComputedProject[];
  readonly initialUser: DemoUser | null;
}

type ModerationFilter = "semua" | ModerationStatus;
type VerdictFilter = "semua" | CitizenVerdict;

interface VerificationEntry {
  readonly verification: PublicCitizenVerification;
  readonly project: ComputedProject;
}

type FloatingToast =
  | {
      readonly kind: "success";
      readonly id: string;
      readonly actionLabel: string;
      readonly projectCode: string;
      readonly previousBadge: BadgeKind;
      readonly nextBadge: BadgeKind;
      readonly validMismatchCount: number;
    }
  | {
      readonly kind: "error";
      readonly id: string;
      readonly message: string;
    };

const PRESET_HIDE_REASONS: readonly string[] = [
  "Foto tidak jelas / buram",
  "Lokasi tidak sesuai proyek",
  "Laporan duplikat / tidak relevan",
];

export function ModerationClient({
  initialProjects,
  initialUser,
}: ModerationClientProps) {
  const router = useRouter();
  const [projects, setProjects] =
    useState<readonly ComputedProject[]>(initialProjects);
  const { user, setUser } = useSyncedSession(initialUser);
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [statusFilter, setStatusFilter] = useState<ModerationFilter>("semua");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("semua");
  const [projectFilter, setProjectFilter] = useState<string>("semua");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [reasonErrors, setReasonErrors] = useState<Record<string, string>>({});
  const [confirmHideId, setConfirmHideId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [toast, setToast] = useState<FloatingToast | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const allEntries = useMemo<readonly VerificationEntry[]>(() => {
    const list: VerificationEntry[] = [];
    for (const project of projects) {
      for (const verification of project.publicVerifications) {
        list.push({ verification, project });
      }
    }
    return list.sort((a, b) =>
      b.verification.createdAtIso.localeCompare(a.verification.createdAtIso),
    );
  }, [projects]);

  const projectsWithReports = useMemo(() => {
    return [...projects]
      .filter((p) => p.publicVerifications.length > 0)
      .sort((a, b) => {
        if (b.publicVerifications.length !== a.publicVerifications.length) {
          return b.publicVerifications.length - a.publicVerifications.length;
        }
        return a.code.localeCompare(b.code);
      });
  }, [projects]);

  const counts = useMemo(() => {
    let published = 0;
    let hidden = 0;
    for (const item of allEntries) {
      if (item.verification.moderation === "terbit") {
        published += 1;
      } else {
        hidden += 1;
      }
    }
    return {
      total: allEntries.length,
      published,
      hidden,
    };
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (
        statusFilter !== "semua" &&
        entry.verification.moderation !== statusFilter
      ) {
        return false;
      }
      if (
        verdictFilter !== "semua" &&
        entry.verification.verdict !== verdictFilter
      ) {
        return false;
      }
      if (
        projectFilter !== "semua" &&
        entry.project.code !== projectFilter
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          entry.project.code,
          entry.project.title,
          entry.verification.userLabel,
          entry.verification.note,
          entry.verification.moderationReason ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allEntries, statusFilter, verdictFilter, projectFilter, searchQuery]);

  async function handleLoginAdmin() {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { readonly user: DemoUser };
        setUser(data.user);
        emitSessionChanged(data.user);
        router.refresh();
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    setAuthLoading(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      setUser(null);
      emitSessionChanged(null);
      setConfirmHideId(null);
      router.refresh();
    } finally {
      setAuthLoading(false);
    }
  }

  function handleRequestHideConfirmation(verificationId: string) {
    if (!isAdmin) {
      return;
    }
    const reason = (reasonDrafts[verificationId] ?? "").trim();
    if (!reason) {
      setReasonErrors((prev) => ({
        ...prev,
        [verificationId]:
          "Isi alasan moderasi terlebih dahulu sebelum menyembunyikan laporan.",
      }));
      setConfirmHideId(null);
      return;
    }
    setReasonErrors((prev) => {
      const next = { ...prev };
      delete next[verificationId];
      return next;
    });
    setConfirmHideId(verificationId);
  }

  async function handleModerationChange(
    entry: VerificationEntry,
    nextModeration: ModerationStatus,
  ) {
    if (!isAdmin) {
      return;
    }

    const customReason = (reasonDrafts[entry.verification.id] ?? "").trim();
    if (nextModeration === "disembunyikan" && !customReason) {
      setReasonErrors((prev) => ({
        ...prev,
        [entry.verification.id]:
          "Isi alasan moderasi terlebih dahulu sebelum menyembunyikan laporan.",
      }));
      return;
    }

    setPendingId(entry.verification.id);
    const previousBadge = entry.project.badge;

    try {
      const res = await fetch(
        `/api/admin/verifications/${encodeURIComponent(entry.verification.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            moderation: nextModeration,
            moderationReason:
              nextModeration === "disembunyikan" ? customReason : undefined,
          }),
        },
      );

      const data = (await res.json()) as {
        readonly project?: ComputedProject;
        readonly error?: string;
      };

      if (!res.ok || !data.project) {
        setToast({
          kind: "error",
          id: `${entry.verification.id}-${Date.now()}`,
          message: data.error ?? "Gagal memperbarui status moderasi.",
        });
        return;
      }

      const updatedProject = data.project;
      setProjects((prev) =>
        prev.map((p) => (p.code === updatedProject.code ? updatedProject : p)),
      );
      setConfirmHideId(null);
      setReasonErrors((prev) => {
        const next = { ...prev };
        delete next[entry.verification.id];
        return next;
      });
      setToast({
        kind: "success",
        id: `${entry.verification.id}-${Date.now()}`,
        actionLabel:
          nextModeration === "disembunyikan"
            ? `Laporan ${entry.verification.userLabel} disembunyikan`
            : `Laporan ${entry.verification.userLabel} diterbitkan kembali`,
        projectCode: updatedProject.code,
        previousBadge,
        nextBadge: updatedProject.badge,
        validMismatchCount: updatedProject.validMismatchCount,
      });
      router.refresh();
    } catch {
      setToast({
        kind: "error",
        id: `${entry.verification.id}-${Date.now()}`,
        message: "Terjadi gangguan jaringan saat menyimpan moderasi.",
      });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="w-full px-5 py-8 sm:px-8 lg:px-16 xl:px-20 2xl:px-28 md:py-12">
      {/* Breadcrumb + Quick Link */}
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-y-1 text-xs text-muted"
        >
          <Link href="/" className="hover:text-navy hover:underline">
            Beranda
          </Link>
          <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
            /
          </span>
          <span className="font-semibold text-navy">Moderasi Laporan</span>
        </nav>

        <Link
          href="/#daftar-proyek"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy underline decoration-[#D5D5CD] underline-offset-4 hover:text-field-green-dark"
        >
          <span>Lihat Daftar Proyek</span>
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>

      {/* Header */}
      <div className="border-b border-[#D5D5CD] pb-6">
        <h1 className="text-2xl font-bold tracking-tight text-navy md:text-[34px] md:leading-[1.15]">
          Moderasi Laporan Warga
        </h1>
        <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-muted md:text-base">
          Aturan moderasi terbuka: menyembunyikan foto buram, di luar konteks,
          atau duplikat akan mengeluarkannya dari hitungan publik dan langsung
          menghitung ulang status proyek. Setiap tindakan mencatat alasan resmi
          dan dapat diterbitkan kembali kapan saja.
        </p>
      </div>

      {/* Role Gate / Active Session Bar */}
      {!isAdmin ? (
        <div
          role="region"
          aria-label="Gerbang akses admin moderasi"
          className="mt-6 flex flex-col justify-between gap-4 rounded-xl border border-[#EAD39C] bg-status-amber-bg p-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck
              size={20}
              className="mt-0.5 shrink-0 text-status-amber"
            />
            <div>
              <p className="text-sm font-bold text-navy">
                Halaman ini khusus akun Admin Moderasi
              </p>
              <p className="mt-1 text-xs leading-relaxed text-status-amber">
                {user
                  ? `Akun aktif saat ini adalah ${user.name} (${user.roleLabel}). `
                  : "Anda belum masuk ke sesi aktif. "}
                Masuk sebagai Admin Moderasi untuk menyembunyikan atau
                menerbitkan kembali laporan warga.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={authLoading}
              onClick={handleLoginAdmin}
              className="rounded-[8px] bg-navy px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
            >
              {authLoading
                ? "Mengaktifkan sesi..."
                : "Masuk sebagai Admin Moderasi"}
            </button>
            <Link
              href="/masuk?next=/admin/moderasi"
              className="rounded-[8px] border border-[#D5C18A] bg-white px-3.5 py-2.5 text-xs font-semibold text-navy hover:bg-canvas"
            >
              Halaman Masuk
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage-border bg-sage px-4 py-3 text-xs font-semibold text-field-green-dark">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Sesi aktif: {user.name} ({user.roleLabel})
            </span>
            <span className="rounded-[4px] border border-sage-border bg-white px-2 py-0.5 text-[11px] text-navy tabular">
              Desa Contoh Makmur TA 2026
            </span>
          </div>
          <button
            type="button"
            disabled={authLoading}
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-sage-border bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-canvas disabled:opacity-60"
          >
            <LogOut size={13} />
            <span>{authLoading ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#D5D5CD] bg-white p-5">
          <p className="text-xs font-semibold text-muted">Total laporan warga</p>
          <p className="font-kpi mt-2 text-3xl font-bold text-navy">
            {counts.total}
          </p>
          <p className="mt-1 text-xs text-muted">
            Seluruh laporan lapangan lintas proyek
          </p>
        </div>

        <div className="rounded-xl border border-sage-border bg-sage p-5">
          <p className="text-xs font-semibold text-field-green-dark">
            Status terbit
          </p>
          <p className="font-kpi mt-2 text-3xl font-bold text-navy">
            {counts.published}
          </p>
          <p className="mt-1 text-xs text-field-green-dark">
            Tampil pada halaman publik proyek
          </p>
        </div>

        <div className="rounded-xl border border-[#D5D5CD] bg-white p-5">
          <p className="text-xs font-semibold text-muted">Disembunyikan</p>
          <p className="font-kpi mt-2 text-3xl font-bold text-navy">
            {counts.hidden}
          </p>
          <p className="mt-1 text-xs text-muted">
            Dikeluarkan dari hitungan status merah
          </p>
        </div>
      </div>

      {/* Compact Filter Toolbar */}
      <div className="mt-6 space-y-3 rounded-xl border border-[#D5D5CD] bg-white p-4">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          {/* Status tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: "semua", label: `Semua (${counts.total})` },
                { value: "terbit", label: `Terbit (${counts.published})` },
                {
                  value: "disembunyikan",
                  label: `Disembunyikan (${counts.hidden})`,
                },
              ] as const
            ).map((pill) => {
              const isActive = statusFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setStatusFilter(pill.value)}
                  className={`rounded-[8px] border px-3.5 py-1.5 text-xs font-semibold tabular transition-colors ${
                    isActive
                      ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                      : "border-[#D5D5CD] bg-white text-[#0B1F3B] hover:bg-[#F4F6F3]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Search input */}
          <div className="relative w-full lg:w-80">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              ref={searchInputRef}
              type="text"
              role="searchbox"
              aria-label="Cari catatan warga, kode proyek, atau pelapor"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari catatan warga, kode proyek, atau pelapor..."
              className="w-full rounded-[8px] border border-[#D5D5CD] bg-canvas py-2 pl-8 pr-8 text-xs text-navy placeholder:text-subtle focus:border-field-green focus:outline-none"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                aria-label="Hapus kata kunci pencarian"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[6px] p-1 text-muted hover:bg-white hover:text-navy"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[#D5D5CD] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="moderation-verdict-filter"
                className="shrink-0 text-xs font-semibold text-muted"
              >
                Penilaian
              </label>
              <div className="relative">
                <select
                  id="moderation-verdict-filter"
                  value={verdictFilter}
                  onChange={(e) =>
                    setVerdictFilter(e.target.value as VerdictFilter)
                  }
                  className="jejak-select max-w-full cursor-pointer appearance-none rounded-[8px] border border-[#D5D5CD] bg-canvas py-1.5 pl-3 pr-9 text-xs font-semibold text-navy"
                >
                  <option value="semua">Semua penilaian</option>
                  <option value="tidak_sesuai">Tidak sesuai</option>
                  <option value="sesuai">Sesuai</option>
                </select>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                />
              </div>
            </div>

            <div className="flex min-w-0 max-w-full items-center gap-2">
              <label
                htmlFor="moderation-project-filter"
                className="shrink-0 text-xs font-semibold text-muted"
              >
                Proyek
              </label>
              <div className="relative min-w-0 max-w-full flex-1 sm:flex-initial">
                <select
                  id="moderation-project-filter"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="jejak-select w-full max-w-full cursor-pointer appearance-none truncate rounded-[8px] border border-[#D5D5CD] bg-canvas py-1.5 pl-3 pr-9 text-xs font-semibold text-navy sm:max-w-[320px]"
                >
                  <option value="semua">
                    Semua proyek dengan laporan ({projectsWithReports.length})
                  </option>
                  {projectsWithReports.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} {p.title} ({p.publicVerifications.length})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#576271]"
                />
              </div>
            </div>
          </div>

          <p className="text-xs text-muted tabular">
            Menampilkan {filteredEntries.length} dari {allEntries.length} laporan
          </p>
        </div>
      </div>

      {/* Moderation Cards List */}
      {filteredEntries.length === 0 ? (
        <div className="mt-6 rounded-xl border border-[#D5D5CD] bg-white p-8 text-center text-sm text-muted">
          Tidak ada laporan warga yang sesuai dengan filter saat ini.
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {filteredEntries.map((entry) => {
            const v = entry.verification;
            const p = entry.project;
            const isHidden = v.moderation === "disembunyikan";
            const isBusy = pendingId === v.id;
            const isConfirmingHide = confirmHideId === v.id;
            const reasonValue = reasonDrafts[v.id] ?? "";
            const reasonError = reasonErrors[v.id] ?? null;

            return (
              <li
                key={v.id}
                className={`rounded-xl border p-4 md:p-5 ${
                  isHidden
                    ? "border-[#D5D5CD] bg-[#ECECE6]"
                    : "border-[#D5D5CD] bg-white"
                }`}
              >
                <div className="grid gap-5 lg:grid-cols-12">
                  {/* Authentic Photo Thumbnail */}
                  <div className="lg:col-span-3">
                    <div className="overflow-hidden rounded-[8px] border border-[#D5D5CD] bg-canvas">
                      <img
                        src={v.photoUrl}
                        alt={`Foto laporan ${v.userLabel} untuk ${p.code}`}
                        className={`h-44 w-full object-cover ${
                          isHidden ? "opacity-70" : ""
                        }`}
                      />
                    </div>
                  </div>

                  {/* Metadata & Verdict */}
                  <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/proyek/${p.code}#verifikasi-warga`}
                          className="text-xs font-bold text-navy underline decoration-line underline-offset-4 hover:text-field-green-dark tabular"
                        >
                          {p.code} {p.title}
                        </Link>
                        <StatusBadge badge={p.badge} compact />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-navy">
                          {v.userLabel}
                        </span>
                        <span className="rounded-[4px] border border-line bg-canvas px-2 py-0.5 text-muted tabular">
                          Usia akun {v.accountAgeDays} hari
                        </span>
                        <span className="text-muted tabular">
                          {v.createdAtLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-[4px] px-2 py-0.5 text-xs font-semibold ${
                            v.verdict === "tidak_sesuai"
                              ? "bg-status-red-bg text-status-red"
                              : "bg-status-green-bg text-status-green"
                          }`}
                        >
                          {v.verdict === "tidak_sesuai"
                            ? "Tidak sesuai"
                            : "Sesuai"}
                        </span>

                        <span
                          className={`inline-flex rounded-[4px] px-2 py-0.5 text-xs font-semibold ${
                            isHidden
                              ? "bg-status-slate-bg text-status-slate"
                              : "bg-sage text-field-green-dark"
                          }`}
                        >
                          {isHidden ? "Disembunyikan" : "Terbit"}
                        </span>

                        <span className="rounded-[4px] border border-line bg-canvas px-2 py-0.5 text-xs text-muted tabular">
                          {v.distanceM} m,{" "}
                          {v.withinGeofence ? "dalam radius" : "luar radius"}
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs font-semibold text-navy">
                        Kondisi fisik: {formatPhysicalState(v.physicalState)}
                        {v.mismatchReason
                          ? `, alasan: ${formatMismatchReason(v.mismatchReason)}`
                          : ""}
                      </p>

                      <p className="mt-1.5 text-sm leading-relaxed text-navy">
                        {v.note || "Tidak ada catatan tambahan dari warga."}
                      </p>
                    </div>

                    <div className="pt-1">
                      {v.countedForRedBadge ? (
                        <span className="inline-flex rounded-[4px] border border-[#F1C1C1] bg-status-red-bg px-2.5 py-1 text-xs font-semibold text-status-red">
                          Dihitung untuk status merah
                        </span>
                      ) : (
                        <span className="inline-flex rounded-[4px] border border-line bg-canvas px-2.5 py-1 text-xs text-muted">
                          Tidak dihitung untuk status merah
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Moderation Action Column */}
                  <div className="flex flex-col justify-between gap-3 rounded-[8px] border border-[#D5D5CD] bg-canvas p-4 lg:col-span-4">
                    {!isHidden ? (
                      <div>
                        <p className="text-xs font-bold text-navy">
                          Tindakan moderasi
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Pilih alasan cepat atau tulis alasan khusus sebelum
                          menyembunyikan laporan dari tampilan publik.
                        </p>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {PRESET_HIDE_REASONS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={!isAdmin || isBusy}
                              onClick={() => {
                                setReasonDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: preset,
                                }));
                                setReasonErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[v.id];
                                  return next;
                                });
                              }}
                              className={`rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                reasonValue === preset
                                  ? "border-navy bg-navy text-white"
                                  : "border-[#D5D5CD] bg-white text-navy hover:bg-sage"
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>

                        <label
                          htmlFor={`reason-${v.id}`}
                          className="mt-3 block text-xs font-semibold text-navy"
                        >
                          Alasan moderasi
                        </label>
                        <input
                          id={`reason-${v.id}`}
                          type="text"
                          maxLength={240}
                          disabled={!isAdmin || isBusy}
                          value={reasonValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReasonDrafts((prev) => ({
                              ...prev,
                              [v.id]: val,
                            }));
                            if (val.trim().length > 0 && reasonError) {
                              setReasonErrors((prev) => {
                                const next = { ...prev };
                                delete next[v.id];
                                return next;
                              });
                            }
                          }}
                          placeholder="Tulis alasan penyembunyian..."
                          className={`mt-1 w-full rounded-[8px] border bg-white px-3 py-2 text-xs text-navy disabled:cursor-not-allowed disabled:opacity-60 ${
                            reasonError
                              ? "border-status-red"
                              : "border-[#D5D5CD]"
                          }`}
                        />

                        {reasonError ? (
                          <p
                            role="alert"
                            className="mt-1.5 text-xs font-semibold text-status-red"
                          >
                            {reasonError}
                          </p>
                        ) : null}

                        {isConfirmingHide && isAdmin ? (
                          <div className="mt-3 rounded-[8px] border border-[#EAD39C] bg-status-amber-bg p-3">
                            <p className="text-xs font-semibold text-navy">
                              Yakin sembunyikan laporan ini? Hitungan status
                              publik {p.code} akan diperbarui.
                            </p>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={!isAdmin || isBusy}
                                onClick={() =>
                                  handleModerationChange(entry, "disembunyikan")
                                }
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-status-red px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                              >
                                <EyeOff size={13} />
                                <span>
                                  {isBusy
                                    ? "Menyimpan..."
                                    : "Konfirmasi sembunyikan"}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmHideId(null)}
                                className="rounded-[8px] border border-[#D5D5CD] bg-white px-3 py-2 text-xs font-semibold text-navy hover:bg-canvas"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isAdmin || isBusy}
                            onClick={() => handleRequestHideConfirmation(v.id)}
                            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-[8px] bg-navy px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <EyeOff size={14} />
                            <span>Sembunyikan</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex h-full flex-col justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-navy">
                            Alasan disembunyikan
                          </p>
                          <p className="mt-1.5 rounded-[8px] border border-[#D5D5CD] bg-white p-3 text-xs leading-relaxed text-muted">
                            {v.moderationReason ||
                              "Disembunyikan oleh admin moderasi"}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!isAdmin || isBusy}
                          onClick={() => handleModerationChange(entry, "terbit")}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-[8px] border border-sage-border bg-sage px-4 py-2 text-xs font-semibold text-field-green-dark transition-colors hover:bg-[#d2e2cc] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Eye size={14} />
                          <span>
                            {isBusy ? "Memproses..." : "Terbitkan kembali"}
                          </span>
                        </button>
                      </div>
                    )}

                    {!isAdmin ? (
                      <p className="text-[11px] text-muted">
                        Aktifkan sesi Admin Moderasi di atas untuk mengambil
                        tindakan.
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Fixed Bottom-Right Floating Feedback Toast (portal to document.body at z-[60]) */}
      {mounted && toast
        ? createPortal(
            <div
              role={toast.kind === "error" ? "alert" : "status"}
              aria-live="polite"
              className={`fixed bottom-5 right-5 z-[60] w-[min(92vw,420px)] rounded-xl border p-4 shadow-xl ${
                toast.kind === "error"
                  ? "border-[#F1C1C1] bg-status-red-bg text-status-red"
                  : "border-sage-border bg-white text-navy"
              }`}
            >
              {toast.kind === "success" ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      size={18}
                      className="mt-0.5 shrink-0 text-field-green-dark"
                    />
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-navy">
                        {toast.actionLabel}
                      </p>
                      <p className="text-xs leading-relaxed text-muted tabular">
                        {toast.previousBadge !== toast.nextBadge
                          ? `Status ${toast.projectCode} diperbarui dari ${formatBadgeLabel(toast.previousBadge)} menjadi ${formatBadgeLabel(toast.nextBadge)} (${toast.validMismatchCount} laporan tidak sesuai valid).`
                          : `Status ${toast.projectCode} saat ini: ${formatBadgeLabel(toast.nextBadge)} (${toast.validMismatchCount} laporan tidak sesuai valid).`}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                        <StatusBadge badge={toast.nextBadge} compact />
                        <Link
                          href={`/proyek/${toast.projectCode}#verifikasi-warga`}
                          className="text-xs font-semibold text-field-green-dark underline decoration-sage-border underline-offset-4 hover:text-navy"
                        >
                          Lihat {toast.projectCode}
                        </Link>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup notifikasi"
                    onClick={() => setToast(null)}
                    className="rounded-[8px] p-1 text-muted hover:bg-canvas hover:text-navy"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                    <p className="text-xs font-semibold">{toast.message}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup notifikasi"
                    onClick={() => setToast(null)}
                    className="rounded-[8px] p-1 hover:bg-white/60"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
