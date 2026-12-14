import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "JejakDana | Transparansi APBDes dan Verifikasi Lapangan Desa",
  description:
    "Bandingkan pencairan APBDes dengan progres proyek, foto lapangan, dan hasil pemeriksaan warga.",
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
