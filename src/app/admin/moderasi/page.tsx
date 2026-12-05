import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { ModerationClient } from "@/components/ModerationClient";
import { PageCornerPixelBlocks } from "@/components/PixelBlocks";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ModerationPage() {
  const [snapshot, user] = await Promise.all([
    getVillageSnapshot({ includeHidden: true }),
    getSessionUser(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-navy">
      <BrandHeader initialUser={user} />
      <main className="relative flex-1 overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
        >
          <PageCornerPixelBlocks />
        </div>
        <div className="relative z-[1]">
          <ModerationClient
            initialProjects={snapshot.projects}
            initialUser={user}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
