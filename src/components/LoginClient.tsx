"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  UserCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { emitSessionChanged, useSyncedSession } from "@/lib/session-events";
import type { DemoUser, UserRole } from "@/lib/types";

interface LoginClientProps {
  readonly initialUser: DemoUser | null;
  readonly demoUsers: readonly DemoUser[];
  readonly nextPath: string;
  readonly verificationProject?: string;
}

type AuthStep = "w1" | "w2" | "w2b";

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
  demoUsers,
  nextPath,
  verificationProject,
}: LoginClientProps) {
  const router = useRouter();
  const { user: currentUser, setUser: setCurrentUser } =
    useSyncedSession(initialUser);
  const [authStep, setAuthStep] = useState<AuthStep>("w1");
  const [emailInput, setEmailInput] = useState<string>("");
  const [sentEmail, setSentEmail] = useState<string>("warga701@contohmakmur.id");
  const [countdown, setCountdown] = useState<number>(60);
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [accessCode, setAccessCode] = useState<string>("");
  const wantsStaffPage = nextPath.startsWith("/kelola") || nextPath.startsWith("/admin");

  useEffect(() => {
    if (authStep !== "w2" || countdown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [authStep, countdown]);

  function handleSendMagicLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    const trimmed = emailInput.trim();
    if (!trimmed || !trimmed.includes("@") || !trimmed.includes(".")) {
      setErrorMsg("Masukkan alamat email yang valid untuk menerima tautan masuk.");
      return;
    }
    setSentEmail(trimmed);
    setCountdown(60);
    setAuthStep("w2");
  }

  function handleResendLink() {
    setErrorMsg(null);
    setCountdown(60);
    setAuthStep("w2");
    setNoticeMsg(`Tautan baru dikirim ke ${sentEmail}.`);
  }

  async function handleSimulateMagicLinkOpen() {
    setLoadingTarget("magic");
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "warga",
          email: sentEmail,
        }),
      });
      const payload = (await response.json()) as {
        readonly user?: DemoUser;
        readonly error?: string;
      };
      if (!response.ok || !payload.user) {
        setErrorMsg(payload.error ?? "Gagal membuka tautan masuk.");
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
      setErrorMsg("Isi kode akses petugas dulu. Kode hanya dibagikan ke perangkat desa dan admin.");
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
      const payload = (await response.json()) as {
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
      await fetch("/api/auth/session", { method: "DELETE" });
      setCurrentUser(null);
      emitSessionChanged(null);
      setNoticeMsg("Anda telah keluar dari sesi aktif.");
      router.refresh();
    } catch {
      setErrorMsg("Gagal keluar dari sesi.");
    } finally {
      setLoadingTarget(null);
    }
  }

  const backHref = nextPath || "/";

  return (
    <div className="mx-auto w-full max-w-[1000px] px-4 py-5 sm:px-8 md:py-9">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
          <span aria-current="page" className="font-semibold text-navy">Masuk</span>
        </nav>

        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy underline decoration-[#D5D5CD] underline-offset-4 hover:text-field-green-dark"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Kembali</span>
        </Link>
      </div>

      <div className="mt-4 grid items-start overflow-hidden border border-sage-border bg-white lg:grid-cols-[minmax(15rem,1fr)_minmax(22rem,1.25fr)]">
        <header className="relative h-full bg-field-green-dark p-5 text-white sm:p-8">
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Masuk ke JejakDana</h1>
          {verificationProject ? (
            <p className="mt-2 text-sm leading-relaxed text-white/90">Setelah masuk, lanjutkan verifikasi <strong>{verificationProject}</strong>.</p>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-white/90">Gunakan tautan email untuk masuk dan memverifikasi proyek desa.</p>
          )}
        </header>

        <div className="min-w-0 px-4 sm:px-6">
          {currentUser ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sage-border bg-sage px-5 py-4">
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
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#D5D5CD] bg-white px-3.5 py-2 text-xs font-semibold text-navy hover:bg-canvas disabled:opacity-60"
              >
                <LogOut size={14} aria-hidden="true" />
                <span>{loadingTarget === "logout" ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-[#F1C1C1] bg-status-red-bg px-4 py-3 text-sm font-medium text-status-red"
            >
              {errorMsg}
            </div>
          ) : null}

          {noticeMsg ? (
            <div
              role="status"
              className="mt-6 rounded-xl border border-sage-border bg-status-green-bg px-4 py-3 text-sm font-medium text-status-green"
            >
              {noticeMsg}
            </div>
          ) : null}

          <section
            aria-label="Masuk dengan Tautan Email"
            className="py-5 sm:px-2 sm:py-8"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#D5D5CD] pb-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <Mail size={18} className="shrink-0 text-navy" aria-hidden="true" />
                <h2 className="text-lg font-bold tracking-tight text-navy">
                  Masuk dengan Tautan Email
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-[8px] border border-[#D5D5CD] bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted tabular">
                {authStep === "w1"
                  ? "Langkah 1 dari 2"
                  : authStep === "w2"
                    ? "Tautan terkirim"
                    : "Kedaluwarsa"}
              </span>
            </div>

            {authStep === "w1" ? (
              <form onSubmit={handleSendMagicLink} className="mt-5 space-y-5">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-semibold text-navy"
                  >
                    Alamat email warga
                  </label>
                  <p className="mt-1 text-xs text-muted">
                    Tautan sekali pakai berlaku selama 15 menit dan langsung mengarahkan Anda ke halaman tujuan.
                  </p>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="warga@contohmakmur.id"
                    className="mt-2.5 w-full rounded-[8px] border border-[#D5D5CD] bg-canvas px-3.5 py-2.5 text-sm text-navy placeholder:text-subtle focus:border-field-green focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-[8px] bg-navy px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Kirim tautan masuk
                </button>

                <div className="rounded-[8px] border border-[#D5D5CD] bg-canvas p-4 text-xs leading-relaxed text-muted">
                  <p className="font-semibold text-navy">
                    Aturan perlindungan suara lapangan
                  </p>
                  <p className="mt-1">
                    Nama dan alamat email Anda tidak ditampilkan secara publik. Halaman proyek hanya menampilkan label anonim dan usia akun untuk menjaga objektivitas kuorum 7 hari.
                  </p>
                </div>
              </form>
            ) : null}

            {authStep === "w2" ? (
              <div className="mt-5 space-y-5">
                <div className="rounded-xl border border-sage-border bg-sage p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      size={20}
                      className="mt-0.5 shrink-0 text-field-green-dark"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-base font-bold text-navy">
                        Tautan terkirim
                      </h3>
                      <p className="mt-1 text-sm text-navy">
                        Kami mengirim tautan masuk ke{" "}
                        <strong className="font-semibold">{sentEmail}</strong>. Tautan berlaku selama 15 menit untuk satu kali masuk.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#D5D5CD] bg-canvas px-4 py-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-muted tabular">
                    <Clock size={14} aria-hidden="true" />
                    {countdown > 0
                      ? `Kirim ulang tersedia dalam ${countdown} detik`
                      : "Belum menerima email di kotak masuk?"}
                  </span>
                  <button
                    type="button"
                    disabled={countdown > 0}
                    onClick={handleResendLink}
                    className="font-semibold text-field-green-dark underline underline-offset-4 disabled:cursor-not-allowed disabled:text-subtle disabled:no-underline"
                  >
                    Kirim ulang tautan
                  </button>
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    disabled={loadingTarget === "magic"}
                    onClick={handleSimulateMagicLinkOpen}
                    className="flex w-full items-center justify-center rounded-[8px] bg-field-green-dark px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy disabled:opacity-60"
                  >
                    {loadingTarget === "magic"
                      ? "Membuka sesi masuk..."
                      : "Buka tautan masuk (Simulasi)"}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAuthStep("w1")}
                      className="text-xs font-semibold text-navy underline decoration-[#D5D5CD] underline-offset-4 hover:text-field-green-dark"
                    >
                      Ganti alamat email
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthStep("w2b")}
                      className="text-xs text-muted underline decoration-[#D5D5CD] underline-offset-4 hover:text-navy"
                    >
                      Uji tautan kedaluwarsa
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {authStep === "w2b" ? (
              <div className="mt-5 space-y-5">
                <div className="rounded-xl border border-[#EAD39C] bg-status-amber-bg p-4">
                  <h3 className="text-base font-bold text-status-amber">
                    Tautan masuk sudah kedaluwarsa setelah 15 menit
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-navy">
                    Demi keamanan akses, tautan masuk untuk{" "}
                    <strong className="font-semibold">{sentEmail}</strong> hanya berlaku selama 15 menit dan tidak dapat dipakai ulang. Minta tautan baru untuk melanjutkan.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResendLink}
                  className="w-full rounded-[8px] bg-navy px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Kirim tautan baru
                </button>

                <button
                  type="button"
                  onClick={() => setAuthStep("w1")}
                  className="w-full rounded-[8px] border border-[#D5D5CD] bg-canvas px-5 py-2.5 text-sm font-semibold text-navy hover:bg-[#EAEAE3]"
                >
                  Kembali ke form email
                </button>
              </div>
            ) : null}
          </section>

          <details
            open={wantsStaffPage}
            className="my-3 border border-sage-border bg-canvas p-4 sm:mb-6"
          >
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy">
              Akun demo dan petugas desa
            </summary>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Akun warga demo bisa dipakai siapa saja. Perangkat desa dan admin wajib memasukkan kode akses petugas.
            </p>
            <label htmlFor="staff-code" className="mt-4 block text-sm font-semibold text-navy">
              Kode akses petugas
            </label>
            <input
              id="staff-code"
              type="password"
              autoComplete="off"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              className="mt-2 min-h-11 w-full rounded-[8px] border border-[#8A8070] bg-white px-3.5 text-sm text-navy"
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
                      className="flex w-full flex-col rounded-xl border border-field-green bg-sage p-4 text-left"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-navy">
                          {card.name}
                        </span>
                        <span className="rounded-[4px] bg-field-green-dark px-2 py-0.5 text-[11px] font-semibold text-white tabular">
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
                          className="inline-flex items-center gap-1.5 rounded-[8px] bg-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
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
                    className="group flex w-full flex-col rounded-xl border border-[#D5D5CD] bg-canvas p-4 text-left transition-colors hover:border-navy hover:bg-white disabled:opacity-60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-navy">
                        {card.name}
                      </span>
                      <span className="rounded-[4px] border border-[#D5D5CD] bg-white px-2 py-0.5 text-[11px] font-semibold text-muted tabular">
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
        </div>
      </div>
    </div>
  );
}
