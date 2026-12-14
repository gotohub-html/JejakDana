import { enabledAI } from "@/lib/aisubs";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { LaporClient } from "@/components/LaporClient";
import { getSessionUser } from "@/lib/auth";
import { getProjectSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Draf Pengaduan ${code} | JejakDana` };
}

interface ProjectLaporPageProps {
  readonly params: Promise<{ readonly code: string }>;
}

export default async function ProjectLaporPage({
  params,
}: ProjectLaporPageProps) {
  const { code } = await params;
  const [project, user] = await Promise.all([
    getProjectSnapshot(code),
    getSessionUser(),
  ]);
  if (!project) {
    notFound();
  }

  const hdrs = await headers();
  const host = hdrs.get("host") ?? "localhost:3000";
  const proto =
    hdrs.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1")
      ? "http"
      : "https");
  const origin = `${proto}://${host}`;

  return (
    <>
      <BrandHeader initialUser={user} village={project.villageInfo} />
      <main className="relative overflow-x-clip bg-canvas py-8 md:py-12">
        <div className="relative z-20">
          <LaporClient aiEnabled={enabledAI("draft")} project={project} origin={origin} />
        </div>
      </main>
      <Footer village={project.villageInfo} />
    </>
  );
}
