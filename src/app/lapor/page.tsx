import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { ReportProjectPicker } from "@/components/ReportProjectPicker";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pilih Proyek untuk Dilaporkan | JejakDana" };

export default async function ReportPage() {
  const [snapshot, user] = await Promise.all([getVillageSnapshot(), getSessionUser()]);
  const projects = snapshot.projects.map(({ code, title, locationLabel, fiscalYear, badge }) => ({
    code,
    title,
    locationLabel,
    fiscalYear,
    badge,
  }));

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <BrandHeader initialUser={user} village={snapshot.village} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
        <div className="pt-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Proyek mana yang ingin Anda cek?</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Pilih proyek di {snapshot.village.name} untuk menambah bukti atau menyusun draf pengaduan.
          </p>
        </div>
        <ReportProjectPicker projects={projects} />
      </main>
      <Footer village={snapshot.village} />
    </div>
  );
}
