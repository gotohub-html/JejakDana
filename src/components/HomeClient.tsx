"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { IllustrationTag } from "@/components/IllustrationTag";
import { isIllustrationPhoto } from "@/lib/illustration";
import type { VillageSnapshot } from "@/lib/store";
import {
  formatRupiahMillion,
  type BadgeKind,
  type VillageFieldKey,
} from "@/lib/types";
import { ProjectListSection } from "./ProjectListSection";
import { useHomeMotion } from "./useHomeMotion";
import { VillageMap } from "./VillageMap";
import { VillageTreemap } from "./VillageTreemap";

interface HomeClientProps {
  readonly snapshot: VillageSnapshot;
}

const VERIFICATION_STEPS: readonly string[] = [
  "Masuk sebagai warga dengan nama samaran, tanpa KTP.",
  "Berdiri dekat lokasi proyek. HP mengecek jarak Anda, maksimal 50 m.",
  "Ambil dua foto lewat kamera: gambaran luas dan detail pekerjaan.",
  "Isi fakta yang terlihat, pilih sesuai atau tidak sesuai, lalu laporan terbit.",
];

export function HomeClient({ snapshot }: HomeClientProps) {
  const [activeField, setActiveField] = useState<VillageFieldKey | "semua">(
    "semua",
  );
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [yearFilter, setYearFilter] = useState<"2026" | "semua">("2026");

  useHomeMotion();

  function handleJumpToFlaggedProjects() {
    setStatusFilter("perlu_tindak_lanjut");
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.scrollIntoView({ block: "start" });
    }
  }

  const spotlightProject =
    snapshot.projects.find((p) => p.badge === "perlu_tindak_lanjut") ??
    snapshot.projects[0] ??
    null;

  const heroThumbSrc = spotlightProject
    ? (spotlightProject.latestPhoto?.photoUrl ?? spotlightProject.heroImage)
    : null;
  const heroPhotoDate = spotlightProject?.latestPhoto
    ? spotlightProject.latestPhoto.capturedAtLabel
        .split(" ")
        .slice(0, 3)
        .join(" ")
    : null;

  const realizationLabel = `${snapshot.summary2026.realizationPct
    .toFixed(1)
    .replace(".", ",")}%`;

  return (
    <>
      <section
        id="beranda"
        className="relative z-20 bg-canvas pt-3 pb-10 sm:pt-4 lg:pb-12"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="relative flex min-h-[460px] flex-col justify-between overflow-hidden rounded-[28px] bg-navy p-6 pb-12 sm:min-h-[520px] sm:p-10 sm:pb-14 lg:min-h-[580px] lg:p-14 lg:pb-16">
            <Image
              src="/images/field-treemap.webp"
              alt={
                isIllustrationPhoto("/images/field-treemap.webp")
                  ? "Foto ilustrasi, bukan foto proyek ini"
                  : "Jalan desa yang sedang dicor"
              }
              fill
              sizes="100vw"
              priority
              loading="eager"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#0B1F3B]/88 via-[#0B1F3B]/55 to-[#0B1F3B]/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 bg-gradient-to-t from-[#0B1F3B]/65 to-transparent"
            />

            <IllustrationTag src="/images/field-treemap.webp" position="top-right" />

            <div className="relative z-20 my-auto flex flex-col justify-between gap-6 pt-8 pb-4 sm:py-6 md:flex-row md:items-end md:pb-6 lg:pb-8">
              <div className="max-w-[600px]">
                <h1 className="text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px] xl:text-[62px]">
                  Dari angka di baliho ke bukti di lapangan.
                </h1>

                <p className="mt-4 max-w-[500px] text-sm leading-relaxed text-white/85 sm:text-base">
                  Desa Contoh Makmur, APBDes 2026: cocokkan dana cair, progres
                  foto bergeotag, dan laporan warga di satu layar.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="#daftar-proyek"
                    className="inline-flex min-h-12 items-center rounded-full bg-canvas px-6 text-sm font-semibold text-navy shadow-md transition hover:bg-sage"
                  >
                    Lihat proyek desa
                  </a>

                  <a
                    href="#cara-mengecek"
                    className="inline-flex min-h-12 items-center rounded-full px-5 text-sm font-semibold text-white transition jejak-glass-dark hover:bg-[#0B1F3B]/70"
                  >
                    Cara mengecek
                  </a>
                </div>
              </div>

              {spotlightProject && heroThumbSrc ? (
                <div className="relative z-20 mt-4 shrink-0 md:mt-0 md:self-end">
                  <Link
                    href={`/proyek/${spotlightProject.code}`}
                    className="group flex w-full max-w-[360px] items-center gap-3.5 rounded-[20px] p-3 text-navy transition jejak-glass-panel hover:bg-canvas"
                  >
                    <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-surface">
                      <Image
                        src={heroThumbSrc}
                        alt={
                          isIllustrationPhoto(heroThumbSrc)
                            ? "Foto ilustrasi, bukan foto proyek ini"
                            : `Foto lapangan ${spotlightProject.title}`
                        }
                        fill
                        sizes="96px"
                        className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                      />
                      <IllustrationTag
                        src={heroThumbSrc}
                        position="bottom-left"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-muted tabular">
                        {spotlightProject.code}
                        {heroPhotoDate ? `, ${heroPhotoDate}` : ""}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-navy">
                        {spotlightProject.title}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-field-green-dark tabular">
                        Cair {spotlightProject.disbursedPct}% / Fisik{" "}
                        {spotlightProject.latestProgressPct ?? 0}%
                      </p>
                    </div>
                  </Link>
                </div>
              ) : null}
            </div>
          </div>

          <div className="relative z-30 mx-auto -mt-6 max-w-[680px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                document
                  .getElementById("daftar-proyek")
                  ?.scrollIntoView({ block: "start" });
              }}
              className="rounded-[20px] border border-line bg-canvas p-3 shadow-md"
            >
              <label
                htmlFor="hero-quick-search"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Cari cepat proyek desa
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted"
                  />
                  <input
                    id="hero-quick-search"
                    type="text"
                    role="searchbox"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kode, proyek, atau lokasi..."
                    className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm font-medium text-navy placeholder:text-muted focus:bg-canvas"
                  />
                </div>

                <button
                  type="submit"
                  className="min-h-11 shrink-0 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  Cari Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <section className="relative z-10 bg-canvas">
        <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-16 xl:px-12">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <p className="text-xs font-semibold text-muted">
                APBDes {snapshot.village.fiscalYear}
              </p>
              <p className="mt-1 text-sm font-semibold text-navy">
                {snapshot.village.name}
              </p>
            </div>

            <div className="lg:col-span-9">
              <h2 className="text-2xl font-bold leading-[1.24] tracking-[-0.02em] text-navy sm:text-3xl lg:text-[36px]">
                Catatan anggaran desa yang bisa dibuktikan warga langsung di
                lokasi, dari rencana anggaran hingga bukti lapangan yang
                terverifikasi.
              </h2>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-line pt-8 lg:grid-cols-4 lg:gap-8">
            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {formatRupiahMillion(snapshot.village.totalBudgetMillion)}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Total pagu anggaran desa
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-field-green-dark sm:text-4xl tabular">
                {realizationLabel}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Dana cair ke {snapshot.summary2026.projectCount} proyek
              </p>
            </div>

            <div>
              <p className="font-kpi text-3xl font-bold tracking-tight text-navy sm:text-4xl tabular">
                {snapshot.summary2026.projectCount} proyek
              </p>
              <p className="mt-1.5 text-sm text-muted">
                Terpetakan pada tahun anggaran 2026
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={handleJumpToFlaggedProjects}
                className="font-kpi inline-flex min-h-11 items-center text-left text-3xl font-bold tracking-tight text-status-red underline decoration-status-red/45 underline-offset-4 transition-colors hover:text-[#8E1919] sm:text-4xl tabular"
              >
                {snapshot.summary2026.badgeCounts.perlu_tindak_lanjut} proyek
              </button>
              <p className="mt-0.5 text-sm text-muted">
                Perlu tindak lanjut, lihat di daftar
              </p>
            </div>
          </div>
        </div>
      </section>

      <VillageTreemap
        fields={snapshot.village.fields}
        totalBudgetMillion={snapshot.village.totalBudgetMillion}
        activeField={activeField}
        onSelectField={setActiveField}
        spotlightProject={spotlightProject}
      />

      <VillageMap
        projects={snapshot.projects}
        activeField={snapshot.village.fields.find(
          (field) => field.key === activeField,
        )}
        onResetField={() => setActiveField("semua")}
        onJumpToStatus={setStatusFilter}
      />

      <ProjectListSection
        projects={snapshot.projects}
        activeField={activeField}
        onChangeField={setActiveField}
        selectedStatus={statusFilter}
        onStatusChange={setStatusFilter}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        yearFilter={yearFilter}
        onYearChange={setYearFilter}
      />

      <section id="cara-mengecek" className="bg-canvas py-14 lg:py-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 xl:px-12">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold leading-[1.12] tracking-[-0.025em] text-navy sm:text-4xl lg:text-[42px]">
              Kalau tidak sesuai, warga bisa menunjukkan buktinya.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Empat langkah dari pinggir jalan proyek. Nama samaran, tanpa KTP.
            </p>
          </div>

          <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-stretch">
            {VERIFICATION_STEPS.map((step, index) => (
              <li
                key={step}
                className="flex flex-col justify-between rounded-[24px] border border-line bg-surface p-6 text-navy"
              >
                <span className="font-kpi text-3xl font-bold text-field-green-dark tabular">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <p className="mt-6 text-[15px] leading-relaxed text-navy">
                  {step}
                </p>
              </li>
            ))}
          </ol>

          <div className="mt-12 rounded-[28px] border border-white/15 bg-navy p-7 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_22px_48px_rgba(11,31,59,0.20)] sm:p-10 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:p-12">
            <div className="max-w-[620px]">
              <h3 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Siap memeriksa kondisi proyek di lapangan?
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#BFD0E4]">
                Batas yang kami akui: GPS bisa dipalsukan dan warga bisa
                dibayar. JejakDana mempersulit kecurangan, tetapi tidak
                menetapkan vonis. Pemeriksaan resmi tetap di Inspektorat,
                Ombudsman, atau aparat berwenang.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-0 lg:shrink-0">
              <Link
                href={
                  spotlightProject
                    ? `/proyek/${spotlightProject.code}/cek`
                    : "/lapor"
                }
                className="inline-flex min-h-12 items-center rounded-full bg-canvas px-6 text-sm font-semibold text-navy shadow-md transition hover:bg-sage"
              >
                {spotlightProject
                  ? `Cek ${spotlightProject.code} sekarang`
                  : "Pilih proyek untuk dicek"}
              </Link>

              <a
                href="#daftar-proyek"
                className="inline-flex min-h-12 items-center rounded-full px-5 text-sm font-semibold text-white transition jejak-glass-dark hover:bg-[#0B1F3B]/70"
              >
                Pilih proyek lain
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
