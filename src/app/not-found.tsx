import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="text-2xl font-bold">Halaman tidak ditemukan</h1>
      <p className="my-4 text-muted">Periksa tautan atau cari proyek berdasarkan kode, nama, atau lokasi.</p>
      <Link className="jd-primary" href="/#daftar-proyek">Cari proyek desa</Link>
    </main>
  );
}
