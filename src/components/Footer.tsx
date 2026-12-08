"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSyncedSession } from "@/lib/session-events";
import { BrandLogo } from "./BrandHeader";
import { StampChip } from "./StatusBadge";

export function Footer() {
  const router = useRouter();
  const { user } = useSyncedSession();
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (!resetDone) {
      return;
    }
    const timer = window.setTimeout(() => {
      setResetDone(false);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [resetDone]);

  async function handleResetDemo() {
    setResetting(true);
    setResetDone(false);
    try {
      const res = await fetch("/api/village", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (res.ok) {
        setResetDone(true);
        router.refresh();
      }
    } finally {
      setResetting(false);
    }
  }

  return (
    <footer className="relative w-full overflow-hidden border-t border-[#E2E8E4] bg-[#F4F7F5]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] text-navy">
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-10 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col justify-between gap-6 2xl:flex-row 2xl:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="inline-flex min-h-11 shrink-0 items-center">
              <BrandLogo />
            </Link>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px shrink-0 bg-[#DCE3DF] sm:block"
            />
            <p className="text-xs text-muted">
              Transparansi APBDes untuk Desa yang Lebih Baik
            </p>
            <StampChip label="DATA DEMO" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <nav
              aria-label="Navigasi publik footer"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted"
            >
              <Link
                href="/#alokasi-apbdes"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Anggaran
              </Link>
              <Link
                href="/#peta-desa"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Peta
              </Link>
              <Link
                href="/#daftar-proyek"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Proyek
              </Link>
              <Link
                href="/#cara-mengecek"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Cara Cek
              </Link>
            </nav>

            <nav
              aria-label="Akses peran footer"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted"
            >
              <Link
                href="/kelola"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Panel Perangkat
              </Link>
              <Link
                href="/admin/moderasi"
                className="whitespace-nowrap transition-colors hover:text-navy"
              >
                Moderasi
              </Link>
              <Link
                href="/masuk"
                className="whitespace-nowrap font-semibold text-navy transition-colors hover:text-field-green-dark"
              >
                {user ? "Ganti Peran / Akun" : "Masuk"}
              </Link>
              {user?.role === "admin" ? (
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetDemo}
                  className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-full border px-3.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                    resetDone
                      ? "border-[#D1E2CF] bg-[#EBF3EA] text-[#256B28]"
                      : "border-[#DCE3DF] bg-white text-navy hover:bg-[#EBF3EA]"
                  }`}
                >
                  {resetting
                    ? "Mengembalikan..."
                    : resetDone
                      ? "Data Dipulihkan"
                      : "Reset Data Demo"}
                </button>
              ) : null}
            </nav>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8E4] pt-5 text-xs text-muted">
          <p>Desa Contoh Makmur, Tahun Anggaran 2026</p>
          <p className="whitespace-nowrap text-sm font-semibold italic text-navy">
            Data yang bisa dibuktikan.
          </p>
        </div>
      </div>
    </footer>
  );
}
