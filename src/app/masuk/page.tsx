import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { LoginClient } from "@/components/LoginClient";
import { getSessionUser, isDemoLoginEnabled, safeNextPath } from "@/lib/auth";
import { getProjectSnapshot } from "@/lib/store";
import { DEMO_USERS } from "@/lib/seed-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk | JejakDana" };

export default async function MasukPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    readonly next?: string | string[];
    readonly galat?: string | string[];
  }>;
}) {
  const [user, resolvedSearchParams] = await Promise.all([
    getSessionUser(),
    searchParams,
  ]);

  const { next } = resolvedSearchParams;
  const safeNext = safeNextPath(Array.isArray(next) ? next[0] : next);
  const projectCode = safeNext.match(/^\/proyek\/([\w-]+)\/cek(?:[?#]|$)/)?.[1];
  const project = projectCode ? await getProjectSnapshot(projectCode) : null;
  const demoLoginEnabled = isDemoLoginEnabled() && project?.villageInfo?.isDemo !== false;

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-navy">
      <BrandHeader
        village={project?.villageInfo}
        initialUser={user}
        initialDemoLoginEnabled={demoLoginEnabled}
      />
      <main className="relative flex-1 overflow-x-clip">
        <div className="relative z-20">
          <LoginClient
            initialUser={user}
            demoLoginEnabled={demoLoginEnabled}
            demoUsers={demoLoginEnabled ? DEMO_USERS : []}
            nextPath={safeNext}
            verificationProject={project?.title}
            authError={
              typeof resolvedSearchParams.galat === "string"
                ? resolvedSearchParams.galat
                : undefined
            }
          />
        </div>
      </main>
      <Footer village={project?.villageInfo} />
    </div>
  );
}
