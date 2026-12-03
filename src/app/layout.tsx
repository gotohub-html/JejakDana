import type { Metadata } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-jakarta",
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-bricolage",
  display: "swap",
});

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
    <html lang="id" className={`${jakarta.variable} ${bricolage.variable}`}>
      <body className="min-h-screen bg-canvas text-navy antialiased">
        {children}
      </body>
    </html>
  );
}
