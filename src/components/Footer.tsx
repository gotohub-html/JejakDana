"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSyncedSession } from "@/lib/session-events";
import { BrandLogo } from "./BrandHeader";
import { FooterPixelBlocks } from "./PixelBlocks";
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
    <footer className="relative w-full overflow-hidden border-t border-[#DCDCD3] bg-[#F1F1EC] text-navy">
      <FooterPixelBlocks />

      <div className="relative z-20 flex w-full flex-col gap-5 px-5 py-8 sm:px-8 lg:px-16 xl:px-20 2xl:px-28">
        <div className="flex flex-col justify-between gap-5 2xl:flex-row 2xl:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="shrink-0">
              <BrandLogo />
            </Link>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px shrink-0 bg-[#C9C9C0] sm:block"
            />
            <p className="text-xs text-[#576271]">
              Transparansi APBDes untuk Desa yang Lebih Baik
            </p>
            <StampChip label="DATA DEMO" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <nav
              aria-label="Navigasi publik footer"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#576271]"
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
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#576271]"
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
                className="whitespace-nowrap font-semibold text-navy transition-colors hover:text-[#2F6E38]"
              >
                {user ? "Ganti Peran / Akun" : "Masuk"}
              </Link>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetDemo}
                className={`whitespace-nowrap rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                  resetDone
                    ? "border-[#CEDECA] bg-[#EEF3EC] text-[#256B28]"
                    : "border-[#D5D5CD] bg-white text-navy hover:bg-[#EAEAE3]"
                }`}
              >
                {resetting
                  ? "Mengembalikan..."
                  : resetDone
                    ? "Data Dipulihkan"
                    : "Reset Data Demo"}
              </button>
            </nav>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCDCD3] pt-4 text-xs text-[#576271]">
          <p>Desa Contoh Makmur, Tahun Anggaran 2026</p>
          <p className="whitespace-nowrap text-sm font-semibold italic text-navy">
            Data yang bisa dibuktikan.
          </p>
        </div>
      </div>
    </footer>
  );
}
