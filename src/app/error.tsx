"use client";

import Link from "next/link";

export default function DataError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 role="alert" className="text-2xl font-bold">Halaman belum bisa dimuat</h1>
      <p className="my-4 text-muted">Data terbaru belum dapat dipastikan. Coba lagi sebelum menggunakan angka atau menyusun laporan.</p>
      <div className="flex flex-wrap gap-5">
        <button className="jd-primary" onClick={reset}>Coba lagi</button>
        <Link href="/" className="jd-link">Kembali ke beranda</Link>
      </div>
    </main>
  );
}
