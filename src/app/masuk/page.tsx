import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { LoginClient } from "@/components/LoginClient";
import { PageCornerPixelBlocks } from "@/components/PixelBlocks";
import { getSessionUser } from "@/lib/auth";
import { DEMO_USERS } from "@/lib/seed-data";

export const dynamic = "force-dynamic";

function sanitizeNextPath(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value === "/masuk" ||
    value.startsWith("/masuk?")
  ) {
    return "/";
  }
  return value;
}

export default async function MasukPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly next?: string | string[] }>;
}) {
  const [user, resolvedSearchParams] = await Promise.all([
    getSessionUser(),
    searchParams,
  ]);

  const safeNext = sanitizeNextPath(resolvedSearchParams.next);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-navy">
      <BrandHeader initialUser={user} />
      <main className="relative flex-1 overflow-x-clip">
        <PageCornerPixelBlocks />
        <div className="relative z-20">
          <LoginClient
            initialUser={user}
            demoUsers={DEMO_USERS}
            nextPath={safeNext}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
