"use client";

import { IllustrationTag } from "@/components/IllustrationTag";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { performClientLogout, useSyncedSession } from "@/lib/session-events";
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
import { PillSelect } from "./PillSelect";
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
  const [logoutWarning, setLogoutWarning] = useState<{
    readonly message: string;
    readonly pendingSync: boolean;
  } | null>(null);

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

  async function handleLogout() {
    setAuthLoading(true);
    try {
      const result = await performClientLogout();
      if (result.cookieCleared) {
        setUser(null);
        setConfirmHideId(null);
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
    <div className="w-full bg-white px-5 py-8 sm:px-8 lg:px-16 xl:px-20 2xl:px-28 md:py-12">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-y-1 text-xs text-muted"
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center py-2 hover:text-navy hover:underline"
          >
            Beranda
          </Link>
          <span aria-hidden="true" className="mx-1.5 text-[#9AA3AE]">
            /
          </span>
          <span aria-current="page" className="font-semibold text-navy">Moderasi Laporan</span>
        </nav>

        <Link
          href="/#daftar-proyek"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-navy underline decoration-[#DCE3DF] underline-offset-4 hover:text-field-green-dark"
        >
          <span>Lihat Daftar Proyek</span>
        </Link>
      </div>

      <header className="rounded-[28px] bg-[#0B1F3B] p-6 text-white sm:p-7">
        <h1 className="text-2xl font-bold tracking-tight md:text-4xl">
          Moderasi Laporan Warga
        </h1>
        <details className="mt-2 max-w-3xl text-sm text-white/90">
          <summary className="cursor-pointer font-semibold">Aturan moderasi</summary>
          <p className="mt-2 leading-relaxed">
            Aturan moderasi terbuka: menyembunyikan foto buram, di luar konteks,
            atau duplikat akan mengeluarkannya dari hitungan publik dan langsung
            menghitung ulang status proyek. Setiap tindakan mencatat alasan resmi
            dan dapat diterbitkan kembali kapan saja.
          </p>
        </details>
      </header>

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

      {!isAdmin ? (
        <div
          role="region"
          aria-label="Gerbang akses admin moderasi"
          className="mt-4 flex flex-col justify-between gap-3 rounded-[24px] border border-[#EAD39C] bg-status-amber-bg p-5 sm:flex-row sm:items-center"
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
            <Link
              href="/masuk?next=/admin/moderasi"
              className="inline-flex min-h-11 items-center rounded-full bg-navy px-5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
            >
              Masuk dengan kode petugas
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
              Desa Contoh Makmur TA 2026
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

      <div className="mt-4 space-y-3 rounded-[24px] border border-[#E4EAE6] bg-[#F4F7F5] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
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
                  className={`min-h-11 rounded-xl border px-4 text-xs font-semibold tabular transition-colors ${
                    isActive
                      ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                      : "border-[#DCE3DF] bg-white text-[#0B1F3B] hover:bg-[#EBF3EA]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="w-full lg:w-80">
            <label
              htmlFor="moderation-search"
              className="mb-1 block text-xs font-semibold text-muted"
            >
              Cari laporan
            </label>
            <div className="relative">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                ref={searchInputRef}
                id="moderation-search"
                type="text"
                role="searchbox"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari catatan warga, kode proyek, atau pelapor..."
                className="min-h-11 w-full rounded-xl border border-[#DCE3DF] bg-white py-2 pl-9 pr-11 text-xs text-navy placeholder:text-subtle focus:border-field-green"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  aria-label="Hapus kata kunci pencarian"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-[#F4F7F5] hover:text-navy"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[#E2E8E4] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                id="moderation-verdict-label"
                htmlFor="moderation-verdict-filter"
                className="shrink-0 text-xs font-semibold text-muted"
              >
                Penilaian
              </label>
              <PillSelect<VerdictFilter>
                id="moderation-verdict-filter"
                ariaLabel="Penilaian"
                ariaLabelledBy="moderation-verdict-label"
                value={verdictFilter}
                options={[
                  { value: "semua", label: "Semua penilaian" },
                  { value: "tidak_sesuai", label: "Tidak sesuai" },
                  { value: "sesuai", label: "Sesuai" },
                ]}
                onChange={setVerdictFilter}
                variant="outline"
                size="sm"
                className="w-[180px] max-w-full"
              />
            </div>

            <div className="flex min-w-0 max-w-full items-center gap-2">
              <label
                id="moderation-project-label"
                htmlFor="moderation-project-filter"
                className="shrink-0 text-xs font-semibold text-muted"
              >
                Proyek
              </label>
              <PillSelect
                id="moderation-project-filter"
                ariaLabel="Proyek"
                ariaLabelledBy="moderation-project-label"
                value={projectFilter}
                options={[
                  {
                    value: "semua",
                    label: `Semua proyek dengan laporan (${projectsWithReports.length})`,
                  },
                  ...projectsWithReports.map((p) => ({
                    value: p.code,
                    label: `${p.code} ${p.title} (${p.publicVerifications.length})`,
                  })),
                ]}
                onChange={setProjectFilter}
                variant="outline"
                size="sm"
                className="min-w-0 flex-1 sm:w-[320px] sm:flex-initial"
                menuWidthClass="w-[300px] sm:w-[380px] max-w-[90vw]"
              />
            </div>
          </div>

          <p className="text-xs text-muted tabular">
            Menampilkan {filteredEntries.length} dari {allEntries.length} laporan
          </p>
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="mt-6 rounded-[24px] border border-[#E4EAE6] bg-white p-8 text-center text-sm text-muted">
          Tidak ada laporan warga yang sesuai dengan filter saat ini.
        </div>
      ) : (
        <ul className="mt-5 space-y-4">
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
                className={`rounded-[24px] border p-5 sm:p-6 ${
                  isHidden
                    ? "border-[#E8C589] bg-[#FFFBF2]"
                    : "border-[#E4EAE6] bg-white"
                }`}
              >
                <div className="grid gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-3">
                    <div className="relative overflow-hidden rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5]">
                      <IllustrationTag src={v.photoUrl} />
                      <img
                        src={v.photoUrl}
                        alt={`Foto laporan ${v.userLabel} untuk ${p.code}`}
                        loading="lazy"
                        className={`h-32 w-full object-cover sm:h-44 ${
                          isHidden ? "opacity-70" : ""
                        }`}
                      />
                    </div>
                    {v.detailPhotoUrl && (
                      <a href={v.detailPhotoUrl} target="_blank" rel="noreferrer" className="mt-3 block">
                        <img src={v.detailPhotoUrl} loading="lazy" alt={"Foto detail pekerjaan " + p.code}
                          className="h-32 w-full rounded-[20px] border border-line object-cover sm:h-44" />
                        <span className="inline-flex min-h-11 items-center text-xs font-semibold text-field-green-dark underline">Periksa foto detail</span>
                      </a>
                    )}
                  </div>

                  <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/proyek/${p.code}#verifikasi-warga`}
                          className="text-xs font-bold text-navy underline decoration-[#DCE3DF] underline-offset-4 hover:text-field-green-dark tabular"
                        >
                          {p.code} {p.title}
                        </Link>
                        <StatusBadge badge={p.badge} compact />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-navy">
                          {v.userLabel}
                        </span>
                        <span className="rounded-full border border-[#E2E8E4] bg-[#F4F7F5] px-2.5 py-0.5 text-muted tabular">
                          Usia akun {v.accountAgeDays} hari
                        </span>
                        <span className="text-muted tabular">
                          {v.createdAtLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full px-3 py-0.5 text-xs font-semibold ${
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
                          className={`inline-flex rounded-full px-3 py-0.5 text-xs font-semibold ${
                            isHidden
                              ? "border border-[#E8C589] bg-[#FDF3D7] text-[#92540C]"
                              : "bg-[#EBF3EA] text-field-green-dark"
                          }`}
                        >
                          {isHidden ? "Disembunyikan" : "Terbit"}
                        </span>

                        <span className="rounded-full border border-[#E2E8E4] bg-[#F4F7F5] px-3 py-0.5 text-xs text-muted tabular">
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
                      {p.findings.some(f => f.evidenceIds.includes(v.id)) && (
                        <p className="mb-2 text-xs font-semibold text-status-amber">Bukti asal temuan. Jika jumlah bukti sah turun di bawah tiga, temuan akan ditinjau.</p>
                      )}
                      {p.findings.some(f => f.checkIds?.includes(v.id)) && (
                        <p className="mb-2 text-sm font-semibold text-status-amber">Bukti cek perbaikan. Menyembunyikan bukti ini dapat membuka kembali temuan yang sudah selesai.</p>
                      )}
                      {v.countedForRedBadge ? (
                        <span className="inline-flex rounded-full border border-[#F1C1C1] bg-status-red-bg px-3 py-1 text-xs font-semibold text-status-red">
                          Dihitung pada putaran terbaru
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[#E2E8E4] bg-[#F4F7F5] px-3 py-1 text-xs text-muted">
                          Tidak dihitung pada putaran terbaru
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E6ECE8] bg-[#F4F7F5] p-4 lg:col-span-4">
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
                              className={`min-h-11 rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                reasonValue === preset
                                  ? "border-navy bg-navy text-white"
                                  : "border-[#DCE3DF] bg-white text-navy hover:bg-[#EBF3EA]"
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
                          className={`mt-1 min-h-11 w-full rounded-xl border bg-white px-3.5 text-xs text-navy disabled:cursor-not-allowed disabled:opacity-60 ${
                            reasonError
                              ? "border-status-red"
                              : "border-[#DCE3DF]"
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
                          <div className="mt-3 rounded-[20px] border border-[#EAD39C] bg-status-amber-bg p-3.5">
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
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-status-red px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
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
                                className="min-h-11 rounded-full border border-[#DCE3DF] bg-white px-4 text-xs font-semibold text-navy hover:bg-[#F4F7F5]"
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
                            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-navy px-5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-50"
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
                          <p className="mt-1.5 rounded-[16px] border border-[#E6ECE8] bg-white p-3 text-xs leading-relaxed text-muted">
                            {v.moderationReason ||
                              "Disembunyikan oleh admin moderasi"}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!isAdmin || isBusy}
                          onClick={() => handleModerationChange(entry, "terbit")}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#DCE8DA] bg-[#EBF3EA] px-5 text-xs font-semibold text-field-green-dark transition-colors hover:bg-[#DCE8DA] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Eye size={14} />
                          <span>
                            {isBusy ? "Memproses..." : "Terbitkan kembali"}
                          </span>
                        </button>
                      </div>
                    )}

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

      {!isAdmin ? (
                      <p className="text-xs text-muted">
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

      {/* Lewat portal ke body agar tidak terpotong overflow kontainer */}
      {mounted && toast
        ? createPortal(
            <div
              role={toast.kind === "error" ? "alert" : "status"}
              aria-live="polite"
              className={`fixed bottom-5 right-5 z-[60] w-[min(92vw,420px)] rounded-[24px] border p-4 shadow-xl ${
                toast.kind === "error"
                  ? "border-[#F1C1C1] bg-status-red-bg text-status-red"
                  : "border-[#DCE8DA] bg-white text-navy"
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
                          ? `Status ${toast.projectCode} diperbarui dari ${formatBadgeLabel(toast.previousBadge)} menjadi ${formatBadgeLabel(toast.nextBadge)} (${toast.validMismatchCount} laporan tidak sesuai yang sah pada putaran terbaru).`
                          : `Status ${toast.projectCode} saat ini: ${formatBadgeLabel(toast.nextBadge)} (${toast.validMismatchCount} laporan tidak sesuai yang sah pada putaran terbaru).`}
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
