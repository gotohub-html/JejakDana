import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/plus-jakarta-sans/wght-italic.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "JejakDana | Transparansi APBDes dan Verifikasi Lapangan Desa",
  description:
    "Pantau realisasi APBDes Desa Contoh Makmur dari rencana hingga bukti proyek di lapangan dengan verifikasi dua arah warga dan perangkat desa.",
};

export default function RootLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-canvas text-navy antialiased">
        {children}
      </body>
    </html>
  );
}
