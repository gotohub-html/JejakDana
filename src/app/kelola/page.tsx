import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import {
  OfficialPanelClient,
  type OfficialPanelTab,
} from "@/components/OfficialPanelClient";
import { PageCornerPixelBlocks } from "@/components/PixelBlocks";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";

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
  const [snapshot, user, resolvedSearchParams] = await Promise.all([
    Promise.resolve(getVillageSnapshot()),
    getSessionUser(),
    searchParams,
  ]);

  const rawProyek = resolvedSearchParams.proyek;
  const initialProjectCode = Array.isArray(rawProyek)
    ? rawProyek[0]
    : rawProyek;
  const initialTab = parseInitialTab(resolvedSearchParams.tab);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-navy">
      <BrandHeader initialUser={user} />
      <main className="relative flex-1 overflow-x-clip">
        <PageCornerPixelBlocks />
        <div className="relative z-20">
          <OfficialPanelClient
            initialProjects={snapshot.projects}
            initialUser={user}
            initialProjectCode={initialProjectCode}
            initialTab={initialTab}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
