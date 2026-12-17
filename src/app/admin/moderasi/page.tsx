import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { ModerationClient } from "@/components/ModerationClient";
import { getSessionCheckResult } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moderasi Laporan | JejakDana" };

export default async function ModerationPage() {
  const session = await getSessionCheckResult();
  const user = session.status === "authenticated" ? session.user : null;
  // Laporan tersembunyi dan user_id hanya diambil untuk admin terverifikasi;
  // bila sesi gagal diperiksa atau bukan admin, tampilkan daftar kosong yang aman.
  const projects =
    user?.role === "admin"
      ? (await getVillageSnapshot({ includeHidden: true, actor: user })).projects
      : [];

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-navy">
      <BrandHeader initialUser={user} />
      <main className="relative flex-1 overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
        >
          </div>
        <div className="relative z-[1]">
          <ModerationClient
            key={user?.id}
            initialProjects={projects}
            initialUser={user}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
