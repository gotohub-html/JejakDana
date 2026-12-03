import { Footer } from "@/components/Footer";
import { HomeClient } from "@/components/HomeClient";
import { getSessionUser } from "@/lib/auth";
import { getVillageSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const snapshot = getVillageSnapshot();
  const user = await getSessionUser();

  return (
    <>
      <main>
        <HomeClient snapshot={snapshot} initialUser={user} />
      </main>
      <Footer />
    </>
  );
}
