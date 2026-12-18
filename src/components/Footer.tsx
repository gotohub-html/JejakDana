"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DEMO_TOOLS_ENABLED } from "@/lib/demo-tools";
import { useSyncedSession } from "@/lib/session-events";
import { BrandLogo } from "./BrandHeader";
import { LoginLink } from "./LoginLink";
import { StampChip } from "./StatusBadge";

export function Footer({ village, allowReset = false }: {
  village?: { name: string; fiscalYear: number; isDemo: boolean };
  allowReset?: boolean;
}) {
  const router = useRouter();
  const { user } = useSyncedSession();
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [resetError, setResetError] = useState(false);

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
    if (resetting || !window.confirm("Kembalikan data demo ke kondisi awal? Perubahan dan foto latihan akan dihapus.")) return;
    setResetting(true);
    setResetDone(false);
    setResetError(false);
    try {
      const res = await fetch("/api/village", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (!res.ok || !(await res.json()).reset) throw new Error();
      setResetDone(true);
      router.refresh();
    } catch {
      setResetError(true);
    } finally {
      setResetting(false);
    }
  }

  return (
    <footer className="relative w-full overflow-hidden border-t border-line bg-surface text-navy">
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-10 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col justify-between gap-6 2xl:flex-row 2xl:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="inline-flex min-h-11 shrink-0 items-center">
              <BrandLogo />
            </Link>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px shrink-0 bg-line sm:block"
            />
            {village && <p className="text-sm text-muted">{village.name} · APBDes {village.fiscalYear}</p>}
            {village?.isDemo && <StampChip label="DATA DEMO" />}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <nav
              aria-label="Navigasi publik footer"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-muted"
            >
              <Link
                href="/#alokasi-apbdes"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Anggaran
              </Link>
              <Link
                href="/#peta-desa"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Peta
              </Link>
              <Link
                href="/#daftar-proyek"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Proyek
              </Link>
              <Link
                href="/#cara-mengecek"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Cara Cek
              </Link>
            </nav>

            <nav
              aria-label="Akses peran footer"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-muted"
            >
              <Link
                href="/kelola"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Panel Perangkat
              </Link>
              <Link
                href="/admin/moderasi"
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 transition-colors hover:text-navy"
              >
                Moderasi
              </Link>
              <LoginLink
                className="inline-flex min-h-11 items-center whitespace-nowrap py-2 font-semibold text-navy transition-colors hover:text-field-green-dark"
              >
                {user ? "Ganti akun" : "Masuk"}
              </LoginLink>
              {allowReset && DEMO_TOOLS_ENABLED && user?.role === "admin" ? (
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetDemo}
                  className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border px-4 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    resetDone
                      ? "border-sage-border bg-sage text-field-green-dark"
                      : "border-line bg-white text-navy hover:bg-sage"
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

        {resetError && <p role="alert" className="text-sm text-status-red">Reset belum dapat dikonfirmasi. Muat ulang untuk memeriksa data sebelum mencoba lagi.</p>}
      </div>
    </footer>
  );
}
