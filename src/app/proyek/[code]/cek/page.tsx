import { enabledAI } from "@/lib/aisubs";
import { notFound } from "next/navigation";
import { BrandHeader } from "@/components/BrandHeader";
import { Footer } from "@/components/Footer";
import { VerificationWizardClient } from "@/components/VerificationWizardClient";
import { getSessionUser } from "@/lib/auth";
import { isCurrentReport } from "@/lib/work-progress";
import { getProjectVillage, hasSubmittedClaim, reportedOriginalMismatch } from "@/lib/store";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Verifikasi Lapangan ${code} | JejakDana` };
}

export default async function ProjectCheckPage({
  params, searchParams,
}: {
  readonly searchParams: Promise<{ temuan?: string | string[]; perbaikan?: string | string[] }>;
  readonly params: Promise<{ readonly code: string }>;
}) {
  const [{ code }, sessionUser] = await Promise.all([
    params,
    getSessionUser(),
  ]);

  const village = await getProjectVillage(code);
  const project = village?.projects.find(p => p.code.toUpperCase() === code.trim().toUpperCase());
  if (!project) {
    notFound();
  }

  const { temuan, perbaikan } = await searchParams;
  const finding = project.findings.find(f => f.id && f.id === perbaikan && f.reviewReady);
  const originalReporter = finding && sessionUser
    ? await reportedOriginalMismatch(project.code, finding.claimId, sessionUser.id) : false;
  const claim = project.latestPhoto?.id ?? null;
  const report = project.publicVerifications.find(v =>
    v.id === temuan && !v.isPeer && isCurrentReport(v, claim));
  const alreadySubmitted = sessionUser && ["warga", "warga_baru"].includes(sessionUser.role)
    ? await hasSubmittedClaim(project.code, claim, sessionUser.id) : false;

  let nextProject;
  if (alreadySubmitted && village && sessionUser) {
    const candidates = village.projects.filter(p => p.code !== project.code && p.fiscalYear === village.village.fiscalYear)
      .sort((a, b) => (b.gapPoints ?? -1) - (a.gapPoints ?? -1));
    const suggestions = candidates.slice(0, 3);
    const submitted = await Promise.all(suggestions.map(candidate =>
      hasSubmittedClaim(candidate.code, candidate.latestPhoto?.id ?? null, sessionUser.id)));
    const available = suggestions.find((_, index) => !submitted[index]);
    if (available) nextProject = { code: available.code, title: available.title };
  }
  return (
    <div className="flex min-h-svh flex-col bg-canvas text-navy">
      <BrandHeader initialUser={sessionUser} village={project.villageInfo} />
      <main className="relative flex-1 overflow-x-clip">
        <div className="relative z-20">
          <VerificationWizardClient
            nextProject={nextProject}
            aiEnabled={enabledAI("note")}
            key={JSON.stringify([project.code, sessionUser?.id, claim, temuan, perbaikan])}
            project={project}
            peerId={report?.id}
            resolutionId={finding?.id}
            blockedReason={perbaikan !== undefined && (!finding || temuan !== undefined)
              ? "Temuan ini belum tersedia untuk cek perbaikan. Periksa riwayat tindak lanjut."
              : originalReporter ? "Pelapor asal tidak dapat mengonfirmasi perbaikannya sendiri. Anda tetap dapat menilai progres terbaru."
              : temuan !== undefined && !report
              ? "Temuan ini tidak tersedia untuk pengecekan ulang pada progres terbaru."
              : alreadySubmitted ? "Anda sudah menilai progres ini. Penilaian dibuka lagi setelah desa memperbarui progres."
              : undefined}
            initialUser={sessionUser}
          />
        </div>
      </main>
      <Footer village={project.villageInfo} />
    </div>
  );
}
