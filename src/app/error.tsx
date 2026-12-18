"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function DataError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="text-2xl font-bold">Halaman belum bisa dimuat</h1>
      <p role="alert" className="my-4 text-muted">Data terbaru belum dapat dipastikan. Coba lagi sebelum menggunakan angka atau menyusun laporan.</p>
      <div className="flex flex-wrap gap-5">
        <button className="jd-primary" disabled={retrying} onClick={() => startRetry(() => {
          router.refresh();
          reset();
        })}>{retrying ? "Memuat ulang..." : "Coba lagi"}</button>
        <Link href="/" className="jd-link">Kembali ke beranda</Link>
      </div>
    </main>
  );
}
