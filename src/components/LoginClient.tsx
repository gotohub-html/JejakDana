"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogOut, RefreshCw, UserCheck } from "lucide-react";
import { useState } from "react";
import {
  emitSessionChanged,
  performClientLogout,
  useSyncedSession,
} from "@/lib/session-events";
import type { DemoUser, UserRole } from "@/lib/types";

interface LoginClientProps {
  readonly initialUser: DemoUser | null;
  readonly demoLoginEnabled?: boolean;
  readonly demoUsers: readonly DemoUser[];
  readonly nextPath: string;
  readonly verificationProject?: string;
  readonly authError?: string;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  tautan: "Tautan masuk tidak lengkap. Minta tautan baru.",
  kedaluwarsa: "Tautan masuk sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.",
  server: "Server gagal menyiapkan akun Anda. Coba lagi beberapa saat lagi.",
};

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  warga:
    "Dapat mengirim verifikasi foto lapangan dan suara Anda dihitung penuh jika berada dalam radius 50 m dengan akurasi GPS baik.",
  warga_baru:
    "Dapat mengirim catatan dan foto lapangan, tetapi suara belum dihitung ke status merah sebelum usia akun mencapai 7 hari.",
  perangkat_desa:
    "Mengelola unggah foto progres bergeotag, menandai pencairan termin, dan menulis hak jawab resmi desa.",
  admin:
    "Meninjau laporan warga yang masuk dan menyembunyikan atau memulihkan kiriman dengan alasan terbuka.",
};

function getRoleDestination(role: UserRole, nextPath: string): string {
  switch (role) {
    case "warga":
    case "warga_baru":
      return nextPath !== "/" ? nextPath : "/#daftar-proyek";
    case "perangkat_desa":
      return nextPath.startsWith("/kelola") ? nextPath : "/kelola";
    case "admin":
      return nextPath.startsWith("/admin") ? nextPath : "/admin/moderasi";
  }
}

export function LoginClient({
  initialUser,
  demoLoginEnabled = false,
  demoUsers,
  nextPath,
  verificationProject,
  authError,
}: LoginClientProps) {
  const router = useRouter();
  const {
    user: currentUser,
    setUser: setCurrentUser,
    demoLoginEnabled: isDemoLoginActive,
  } = useSyncedSession(initialUser, demoLoginEnabled);
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    authError ? (AUTH_ERROR_MESSAGES[authError] ?? null) : null,
  );
  const [pendingRevocationSync, setPendingRevocationSync] =
    useState<boolean>(false);
  const [email, setEmail] = useState<string>("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [accessCode, setAccessCode] = useState<string>("");
  const wantsStaffPage = nextPath.startsWith("/kelola") || nextPath.startsWith("/admin");

  async function handleSendEmailLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoadingTarget("email");
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const { createSupabaseBrowserClient } = await import(
        "@/lib/supabase/browser"
      );
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", nextPath);
      const { error } = await createSupabaseBrowserClient().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: callback.toString() },
      });
      if (error) {
        setErrorMsg(
          error.status === 429
            ? "Terlalu banyak permintaan tautan. Tunggu beberapa menit lalu coba lagi."
            : "Tautan belum bisa dikirim. Periksa alamat email Anda.",
        );
        return;
      }
      setSentTo(email.trim());
    } catch {
      setErrorMsg("Koneksi terganggu saat mengirim tautan masuk.");
    } finally {
      setLoadingTarget(null);
    }
  }

  async function handleEnterAsCitizen() {
    setLoadingTarget("warga-demo");
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "warga" }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        readonly user?: DemoUser;
        readonly error?: string;
      };
      if (!response.ok || !payload.user) {
        setErrorMsg(payload.error ?? "Gagal masuk sebagai warga.");
        return;
      }
      setCurrentUser(payload.user);
      emitSessionChanged(payload.user);
      const destination = getRoleDestination("warga", nextPath);
      router.push(destination);
      router.refresh();
    } catch {
      setErrorMsg("Koneksi terganggu saat memproses sesi masuk.");
    } finally {
      setLoadingTarget(null);
    }
  }

  async function handleSwitchRole(role: UserRole) {
    const isStaff = role === "perangkat_desa" || role === "admin";
    if (isStaff && !accessCode.trim()) {
      setErrorMsg("Isi kode akses peran dulu. Perangkat desa dan admin memiliki kode akses masing-masing yang terpisah.");
      return;
    }
    setLoadingTarget(role);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isStaff ? { role, accessCode } : { role }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        readonly user?: DemoUser;
        readonly error?: string;
      };
      if (!response.ok || !payload.user) {
        setErrorMsg(payload.error ?? "Gagal mengganti peran demo.");
        return;
      }
      setCurrentUser(payload.user);
      emitSessionChanged(payload.user);
      const destination = getRoleDestination(role, nextPath);
      router.push(destination);
      router.refresh();
    } catch {
      setErrorMsg("Gagal menghubungi server sesi demo.");
    } finally {
      setLoadingTarget(null);
    }
  }

  async function handleLogout() {
    setLoadingTarget("logout");
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const result = await performClientLogout();
      if (result.cookieCleared) {
        setCurrentUser(null);
      }
      if (result.ok) {
        setPendingRevocationSync(false);
        setNoticeMsg("Anda telah keluar dari sesi aktif.");
      } else if (result.cookieCleared && !result.revokedPersisted) {
        setPendingRevocationSync(true);
        setErrorMsg(
          result.error ??
            "Sesi di perangkat ini sudah dihapus, tetapi pencabutan sesi di server belum tersimpan. Klik Sinkronkan pencabutan saat koneksi pulih.",
        );
      } else {
        setErrorMsg(result.error ?? "Gagal keluar dari sesi di server.");
      }
      router.refresh();
    } finally {
      setLoadingTarget(null);
    }
  }

  async function handleSyncRevocation() {
    setLoadingTarget("sync-revocation");
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const result = await performClientLogout();
      if (result.ok) {
        setPendingRevocationSync(false);
        setNoticeMsg("Pencabutan sesi di server berhasil disinkronkan.");
        router.refresh();
      } else {
        setPendingRevocationSync(true);
        setErrorMsg(
          result.error ??
            "Pencabutan sesi di server belum tersimpan. Coba klik Sinkronkan pencabutan saat koneksi pulih.",
        );
      }
    } finally {
      setLoadingTarget(null);
    }
  }

  const backHref = nextPath || "/";

  return (
    <div className="w-full bg-white py-5 sm:py-9">
      <div className="mx-auto w-full max-w-[1000px] px-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
            <span aria-hidden="true" className="mx-1.5 text-subtle">
              /
            </span>
            <span aria-current="page" className="font-semibold text-navy">Masuk</span>
          </nav>

          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-navy underline decoration-line underline-offset-4 hover:text-field-green-dark"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Kembali</span>
          </Link>
        </div>

        <div className="mt-4 grid items-stretch overflow-hidden rounded-[28px] border border-line bg-canvas shadow-[0_14px_40px_rgba(11,31,59,0.06)] lg:grid-cols-[minmax(15rem,1fr)_minmax(22rem,1.25fr)]">
          <header className="relative h-full bg-navy p-6 text-white sm:p-9">
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Masuk ke JejakDana</h1>
            {verificationProject ? (
              <p className="mt-3 text-sm leading-relaxed text-white/90">Setelah masuk, lanjutkan verifikasi <strong>{verificationProject}</strong>.</p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-white/90">Masuk sebagai warga untuk memverifikasi proyek desa.</p>
            )}
            <ul className="mt-6 space-y-3 border-t border-white/15 pt-5 text-xs leading-relaxed text-white/90">
              <li>
                <strong className="font-semibold text-white">Setelah masuk:</strong>{" "}
                mengirim foto verifikasi bergeotag (radius 50 m) dan usia akun dicatat untuk syarat kuorum 7 hari.
              </li>
              <li>
                <strong className="font-semibold text-white">Tidak tampil ke publik:</strong>{" "}
                nama asli, alamat email, dan riwayat lokasi perjalanan Anda.
              </li>
            </ul>
          </header>

          <div className="min-w-0 px-5 sm:px-8">
            {currentUser ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-sage-border bg-sage px-5 py-4">
                <div className="flex items-start gap-3">
                  <UserCheck size={20} className="mt-0.5 shrink-0 text-field-green-dark" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-navy">
                      Sesi aktif: {currentUser.name}
                    </p>
                    <p className="mt-0.5 text-xs text-field-green-dark tabular">
                      Peran {currentUser.roleLabel}, usia akun {currentUser.accountAgeDays} hari ({currentUser.email})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loadingTarget === "logout"}
                  onClick={handleLogout}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-navy transition-colors hover:bg-surface disabled:opacity-60"
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span>{loadingTarget === "logout" ? "Keluar..." : "Keluar"}</span>
                </button>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="mt-6 rounded-[20px] border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-sm font-medium text-status-red"
              >
                <p>{errorMsg}</p>
                {pendingRevocationSync ? (
                  <button
                    type="button"
                    disabled={loadingTarget !== null}
                    onClick={handleSyncRevocation}
                    className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-4 text-xs font-semibold text-status-red transition-colors hover:bg-canvas disabled:opacity-60"
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>
                      {loadingTarget === "sync-revocation"
                        ? "Menyinkronkan..."
                        : "Sinkronkan pencabutan"}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}

            {noticeMsg ? (
              <div
                role="status"
                className="mt-6 rounded-[20px] border border-sage-border bg-status-green-bg px-4 py-3 text-sm font-medium text-status-green"
              >
                {noticeMsg}
              </div>
            ) : null}

            <section aria-labelledby="masuk-warga" className="py-6 sm:py-8">
              <h2 id="masuk-warga" className="text-lg font-bold tracking-tight text-navy">
                Masuk dengan tautan email
              </h2>
              {sentTo ? (
                <div role="status" className="mt-3 rounded-[20px] border border-sage-border bg-sage p-4 text-sm leading-relaxed text-navy">
                  <p className="font-semibold">Tautan masuk sudah dikirim ke {sentTo}.</p>
                  <p className="mt-1">
                    Buka email itu di HP ini lalu ketuk tautannya. Cek folder spam kalau belum
                    muncul dalam satu menit.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSentTo(null)}
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                  >
                    Pakai email lain
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendEmailLink} className="mt-3">
                  <p className="text-sm leading-relaxed text-navy">
                    Kami kirim tautan sekali pakai ke email Anda. Jalur ini dipakai oleh warga maupun akun individu perangkat desa dan admin yang terdaftar di server.
                  </p>
                  <label htmlFor="email-warga" className="mt-4 block text-sm font-semibold text-navy">
                    Alamat email
                  </label>
                  <input
                    id="email-warga"
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-base text-navy"
                  />
                  <button
                    type="submit"
                    disabled={loadingTarget === "email"}
                    className="mt-4 flex min-h-11 w-full items-center justify-center rounded-full bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy-soft disabled:opacity-60"
                  >
                    {loadingTarget === "email" ? "Mengirim tautan..." : "Kirim tautan masuk"}
                  </button>
                </form>
              )}
              {isDemoLoginActive ? (
                <button
                  type="button"
                  disabled={loadingTarget === "warga-demo"}
                  onClick={handleEnterAsCitizen}
                  className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4 disabled:opacity-60"
                >
                  {loadingTarget === "warga-demo"
                    ? "Membuka sesi..."
                    : "Coba tanpa email dengan akun contoh Warga #701"}
                </button>
              ) : null}
              <div className="mt-5 rounded-[20px] border border-line bg-surface p-4 text-xs leading-relaxed text-muted">
                <p className="font-semibold text-navy">Yang tampil ke publik</p>
                <p className="mt-1">
                  Hanya label anonim (misalnya Warga #3F9A2) dan usia akun. Email Anda tidak
                  pernah ditampilkan. Usia akun dipakai untuk syarat kuorum 7 hari.
                </p>
              </div>
            </section>

            {isDemoLoginActive ? (
              <details
                open={wantsStaffPage}
                className="mb-6 rounded-[20px] border border-line bg-canvas p-5"
              >
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy">
                Akun demo dan kode akses demo
              </summary>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Panel ini khusus untuk lingkungan demo. Akun perangkat desa dan admin non-demo menggunakan tautan masuk email individu yang terdaftar di server.
              </p>
              <label htmlFor="staff-code" className="mt-4 block text-sm font-semibold text-navy">
                Kode akses petugas (berbeda untuk perangkat desa dan admin)
              </label>
              <input
                id="staff-code"
                type="password"
                autoComplete="off"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                className="mt-2 min-h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-navy"
              />

              <div className="mt-5 grid gap-3">
                {demoUsers.map((card) => {
                  const isActive =
                    currentUser !== null &&
                    currentUser.role === card.role &&
                    currentUser.id === card.id;
                  const isBusy = loadingTarget === card.role;
                  const destination = getRoleDestination(card.role, nextPath);

                  if (isActive) {
                    return (
                      <div
                        key={card.id}
                        className="flex w-full flex-col rounded-[20px] border border-field-green bg-sage p-4 text-left"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-navy">
                            {card.name}
                          </span>
                          <span className="rounded-full bg-field-green-dark px-2.5 py-0.5 text-xs font-semibold text-white tabular">
                            Sedang aktif
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-navy/80">
                          {ROLE_DESCRIPTIONS[card.role]}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                          <span className="text-field-green-dark tabular">
                            {currentUser.email}
                          </span>
                          <Link
                            href={destination}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-navy px-4 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
                          >
                            <span>Buka halaman peran</span>
                          </Link>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={loadingTarget !== null}
                      onClick={() => handleSwitchRole(card.role)}
                      className="group flex min-h-11 w-full flex-col rounded-[20px] border border-line bg-canvas p-4 text-left transition-colors hover:border-navy disabled:opacity-60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-navy">
                          {card.name}
                        </span>
                        <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted tabular">
                          Usia akun {card.accountAgeDays} hari
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {ROLE_DESCRIPTIONS[card.role]}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-navy">
                        <span className="text-muted tabular">{card.email}</span>
                        <span className="inline-flex items-center gap-1 text-field-green-dark group-hover:text-navy">
                          <span>
                            {isBusy
                              ? "Mengaktifkan peran..."
                              : card.role === "perangkat_desa"
                                ? "Buka Panel Perangkat"
                                : card.role === "admin"
                                  ? "Buka Moderasi"
                                  : verificationProject ? "Lanjutkan verifikasi" : "Masuk sebagai warga"}
                          </span>
                          
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </details>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
