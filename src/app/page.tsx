import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { HomeClient } from "@/components/HomeClient";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";
import { projectSummary } from "@/lib/project-index";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [snapshot, user] = await Promise.all([
    getVillageSnapshot(),
    getSessionUser(),
  ]);

  return (
    <>
      <BrandHeader initialUser={user} village={snapshot.village} />
      <main className="bg-white">
        <HomeClient snapshot={{ ...snapshot, projects: snapshot.projects.map(projectSummary) }} />
      </main>
      <Footer village={snapshot.village} />
    </>
  );
}
