import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import {
  OfficialPanelClient,
  type OfficialPanelTab,
} from "@/components/OfficialPanelClient";
import { getSessionCheckResult } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel Perangkat Desa | JejakDana" };

interface KelolaPageProps {
  readonly searchParams: Promise<{
    readonly proyek?: string | string[];
    readonly tab?: string | string[];
  }>;
}

function parseInitialTab(raw: string | string[] | undefined): OfficialPanelTab {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.toLowerCase();
  if (value === "pencairan" || value === "termin") {
    return "pencairan";
  }
  if (value === "hak_jawab") {
    return "hak_jawab";
  }
  return "progres";
}

export default async function KelolaPage({ searchParams }: KelolaPageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    getSessionCheckResult(),
    searchParams,
  ]);
  const user = session.status === "authenticated" ? session.user : null;
  const snapshot =
    user?.role === "perangkat_desa" && user.villageId
      ? await getVillageSnapshot({ villageId: user.villageId })
      : await getVillageSnapshot();

  const rawProyek = resolvedSearchParams.proyek;
  const initialProjectCode = Array.isArray(rawProyek)
    ? rawProyek[0]
    : rawProyek;
  const initialTab = parseInitialTab(resolvedSearchParams.tab);

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-navy">
      <BrandHeader initialUser={user} village={snapshot.village} />
      <main className="relative flex-1 overflow-x-clip">
        <div className="relative z-20">
          <OfficialPanelClient
            key={user?.id}
            initialProjects={snapshot.projects}
            initialUser={user}
            initialProjectCode={initialProjectCode}
            initialTab={initialTab}
          />
        </div>
      </main>
      <Footer village={snapshot.village} />
    </div>
  );
}
