import { notFound } from "next/navigation";
import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { VerificationWizardClient } from "@/components/VerificationWizardClient";
import { getSessionUser } from "@/lib/auth";
import { getProjectSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Verifikasi Lapangan ${code} | JejakDana` };
}

export default async function ProjectCheckPage({
  params,
}: {
  readonly params: Promise<{ readonly code: string }>;
}) {
  const [{ code }, sessionUser] = await Promise.all([
    params,
    getSessionUser(),
  ]);

  const project = await getProjectSnapshot(code);
  if (!project) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-navy">
      <BrandHeader initialUser={sessionUser} />
      <main className="relative flex-1 overflow-x-clip">
        <div className="relative z-20">
          <VerificationWizardClient
            project={project}
            initialUser={sessionUser}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
