"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Menu,
  ShieldCheck,
  TrendingUp,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useSyncedSession } from "@/lib/session-events";
import type { VillageSnapshot } from "@/lib/store";
import {
  formatRupiahMillion,
  type BadgeKind,
  type DemoUser,
  type UserRole,
  type VillageFieldKey,
} from "@/lib/types";
import {
  AccountNavMenu,
  BrandLogo,
  clearDemoRoleSession,
  QUICK_DEMO_ROLES,
  switchDemoRoleSession,
} from "./BrandHeader";
import {
  DarkSectionLeftPixelBlocks,
  DarkSectionPixelBlocks,
  HeroArchitecturalOverlays,
} from "./PixelBlocks";
import { ProjectListSection } from "./ProjectListSection";
import { ProofSpotlightSection } from "./ProofSpotlightSection";
import { StampChip } from "./StatusBadge";
import { VillageMap } from "./VillageMap";
import { VillageTreemap } from "./VillageTreemap";

interface HomeClientProps {
  readonly snapshot: VillageSnapshot;
  readonly initialUser?: DemoUser | null;
}

type SectionId =
  | "alokasi-apbdes"
  | "peta-desa"
  | "daftar-proyek"
  | "cara-mengecek";

const SECTION_IDS: readonly SectionId[] = [
  "alokasi-apbdes",
  "peta-desa",
  "daftar-proyek",
  "cara-mengecek",
];

const HOME_DESKTOP_LINKS: readonly {
  readonly id: SectionId;
  readonly label: string;
  readonly href: string;
}[] = [
  { id: "alokasi-apbdes", label: "Anggaran", href: "#alokasi-apbdes" },
  { id: "peta-desa", label: "Peta", href: "#peta-desa" },
  { id: "daftar-proyek", label: "Proyek", href: "#daftar-proyek" },
  { id: "cara-mengecek", label: "Cara Cek", href: "#cara-mengecek" },
];

const VERIFICATION_STEPS: readonly string[] = [
  "Masuk dengan email atau Google dan pilih nama samaran.",
  "Pilih proyek di lokasi lalu isi fakta lapangan yang Anda lihat.",
  "Ambil foto bukti langsung lewat kamera di lokasi.",
  "Pilih sesuai atau tidak sesuai; pantau hasilnya secara terbuka.",
];

export function HomeClient({ snapshot, initialUser }: HomeClientProps) {
  const router = useRouter();
  const [activeField, setActiveField] = useState<VillageFieldKey | "semua">(
    "semua",
  );
  const [statusFilter, setStatusFilter] = useState<BadgeKind | "semua">(
    "semua",
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId | null>(null);
  const { user, setUser } = useSyncedSession(initialUser);

  useEffect(() => {
    let frameId = 0;

    function updateScrollState() {
      frameId = 0;
      const y = window.scrollY;
      setScrolled(y >= 24);

      if (y < 180) {
        setActiveSection(null);
        return;
      }

      if (
        window.innerHeight + y >=
        document.documentElement.scrollHeight - 100
      ) {
        setActiveSection("cara-mengecek");
        return;
      }

      let current: SectionId | null = null;
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (!el) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.top <= 160) {
          current = id;
        }
      }
      setActiveSection(current);
    }

    function handleScroll() {
      if (frameId !== 0) {
        return;
      }
      frameId = window.requestAnimationFrame(updateScrollState);
    }

    updateScrollState();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    return () => {
      if (frameId !== 0) {
        window.cancelAnimationFrame(frameId);
      }
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [drawerOpen]);

  async function handleDrawerSwitch(
    role: Extract<UserRole, "warga" | "perangkat_desa" | "admin">,
  ) {
    setBusyRole(role);
    try {
      const nextUser = await switchDemoRoleSession(role);
      if (nextUser) {
        setUser(nextUser);
        setDrawerOpen(false);
        router.refresh();
        if (role === "perangkat_desa") {
          router.push("/kelola");
        } else if (role === "admin") {
          router.push("/admin/moderasi");
        }
      }
    } finally {
      setBusyRole(null);
    }
  }

  async function handleLogout() {
    setBusyRole("logout");
    try {
      await clearDemoRoleSession();
      setUser(null);
      setDrawerOpen(false);
      router.refresh();
    } finally {
      setBusyRole(null);
    }
  }

  function handleJumpToFlaggedProjects() {
    setStatusFilter("perlu_tindak_lanjut");
    const target = document.getElementById("daftar-proyek");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const spotlightProject =
    snapshot.projects.find((p) => p.code === "CM-01") ??
    snapshot.projects[0] ??
    null;

  const heroProjectCode = spotlightProject?.code ?? "CM-01";
  const heroProjectTitle =
    spotlightProject?.title ?? "Jalan Rabat Beton RT 03";
  const heroProgressPct = spotlightProject?.latestProgressPct ?? 30;
  const heroDisbursedPct = spotlightProject?.disbursedPct ?? 70;
  const heroPhotoDate = spotlightProject?.latestPhoto
    ? spotlightProject.latestPhoto.capturedAtLabel
        .split(" ")
        .slice(0, 3)
        .join(" ")
    : "20 Nov 2026";

  const realizationLabel = `${snapshot.summary2026.realizationPct
    .toFixed(1)
    .replace(".", ",")}%`;

  return (
    <>
      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-[35] bg-[#0B1F3B]/35 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      {/* Top-level Fixed Unified Header across mobile and desktop */}
      <header
        className={`fixed inset-x-0 top-0 z-40 w-full transition-all duration-200 ${
          scrolled
            ? "border-b border-[#D5D5CD] bg-[#F4F6F3] shadow-[0_4px_20px_rgba(11,31,59,0.06)]"
            : "border-b border-[#D5D5CD] bg-[#F4F6F3] lg:border-transparent lg:bg-transparent"
        }`}
      >
        <div className="flex h-16 w-full items-center justify-between gap-4 px-5 sm:px-8 lg:h-20 lg:px-16 xl:px-20 2xl:px-28">
          <div className="flex items-center gap-3.5">
            <Link href="/" className="shrink-0">
              <BrandLogo />
            </Link>
            <span
              aria-hidden="true"
              className="hidden h-7 w-px shrink-0 bg-[#C9C9C0] sm:block"
            />
            <div className="hidden text-[11.5px] leading-tight text-[#576271] sm:block">
              <p>Transparansi APBDes</p>
              <p>Desa Contoh Makmur</p>
            </div>
            <span className="hidden 2xl:inline-flex">
              <StampChip label="DATA DEMO" />
            </span>
          </div>

          <div className="hidden items-center gap-4 lg:flex">
            <nav
              aria-label="Navigasi utama"
              className={`flex items-center gap-5 transition-all xl:gap-6 ${
                scrolled
                  ? ""
                  : "rounded-full border border-white/70 bg-white/80 px-4 py-1.5 shadow-xs backdrop-blur-md"
              }`}
            >
              {HOME_DESKTOP_LINKS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    className={`whitespace-nowrap text-[14px] transition-colors ${
                      isActive
                        ? "font-bold text-[#256B28] underline decoration-[#4E9A47] decoration-2 underline-offset-8"
                        : "font-medium text-navy hover:text-[#256B28]"
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}

              {user?.role === "perangkat_desa" ? (
                <Link
                  href="/kelola"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#CEDECA] bg-[#EEF3EC] px-3 py-1 text-xs font-semibold text-[#256B28] transition-colors hover:bg-[#DFE9DB]"
                >
                  <Wrench size={12} aria-hidden="true" />
                  <span>Panel Perangkat</span>
                </Link>
              ) : null}

              {user?.role === "admin" ? (
                <Link
                  href="/admin/moderasi"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#CEDECA] bg-[#EEF3EC] px-3 py-1 text-xs font-semibold text-navy transition-colors hover:bg-[#DFE9DB]"
                >
                  <ShieldCheck size={12} aria-hidden="true" />
                  <span>Moderasi</span>
                </Link>
              ) : null}
            </nav>

            <AccountNavMenu
              user={user}
              onSessionChange={setUser}
              heroTransparent={!scrolled}
            />
          </div>

          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={drawerOpen ? "Tutup menu" : "Buka menu"}
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#D5D5CD] bg-white text-navy lg:hidden"
          >
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {drawerOpen ? (
          <div
            id="mobile-nav-drawer"
            className="max-h-[calc(100svh-4rem)] overflow-y-auto border-t border-[#D8E1D5] bg-white px-5 py-5 sm:px-8 lg:hidden"
          >
            <div className="mb-3 flex items-center justify-between">
              <StampChip label="DATA DEMO" />
              <span className="text-xs font-medium text-[#576271]">
                {snapshot.village.name} TA {snapshot.village.fiscalYear}
              </span>
            </div>

            <nav
              aria-label="Menu navigasi seluler"
              className="flex flex-col divide-y divide-[#EAEAE3]"
            >
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="py-3 text-sm font-semibold text-navy"
              >
                Beranda
              </Link>
              {HOME_DESKTOP_LINKS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`py-3 text-sm font-semibold ${
                      isActive ? "text-[#2F6E38]" : "text-navy"
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}

              {user?.role === "perangkat_desa" ? (
                <Link
                  href="/kelola"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between py-3 text-sm font-semibold text-[#256B28]"
                >
                  <span>Panel Perangkat</span>
                  <span className="rounded bg-[#EEF3EC] px-2 py-0.5 text-[11px]">
                    Perangkat
                  </span>
                </Link>
              ) : null}

              {user?.role === "admin" ? (
                <Link
                  href="/admin/moderasi"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between py-3 text-sm font-semibold text-navy"
                >
                  <span>Moderasi</span>
                  <span className="rounded bg-[#EEF3EC] px-2 py-0.5 text-[11px]">
                    Admin
                  </span>
                </Link>
              ) : null}
            </nav>

            <div className="mt-4 border-t border-[#EAEAE3] pt-4">
              {user ? (
                <div className="mb-3 rounded-lg border border-[#D8E1D5] bg-[#F4F6F3] p-3">
                  <p className="text-xs font-bold text-navy">{user.name}</p>
                  <p className="text-[11px] text-[#576271]">
                    {user.roleLabel}, umur akun {user.accountAgeDays} hari
                  </p>
                </div>
              ) : null}

              <p className="text-[11px] font-bold uppercase tracking-wide text-[#576271]">
                {user ? "Ganti Peran Demo" : "Coba Cepat Peran Demo"}
              </p>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {QUICK_DEMO_ROLES.map((item) => {
                  const isActive = user?.role === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      disabled={isActive || busyRole !== null}
                      onClick={() => handleDrawerSwitch(item.role)}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold ${
                        isActive
                          ? "border-[#CEDECA] bg-[#EEF3EC] text-[#256B28]"
                          : "border-[#E2E2DA] bg-white text-navy hover:bg-[#F4F6F3]"
                      }`}
                    >
                      <span>
                        {busyRole === item.role ? "Memuat..." : item.label}
                      </span>
                      {isActive ? <Check size={13} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex gap-2">
                <Link
                  href="/masuk?next=%2F"
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1 rounded-[8px] bg-[#0B1F3B] py-2.5 text-center text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
                >
                  {user ? "Halaman Akun" : "Masuk dengan Email"}
                </Link>
                {user ? (
                  <button
                    type="button"
                    disabled={busyRole !== null}
                    onClick={handleLogout}
                    className="flex-1 rounded-[8px] border border-[#D5D5CD] bg-[#F4F6F3] py-2.5 text-xs font-semibold text-[#B82323]"
                  >
                    {busyRole === "logout" ? "Keluar..." : "Keluar"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </header>

      {/* Section 01: Hero */}
      <section className="relative w-full overflow-x-clip bg-[#F1F1EC] pt-16 lg:flex lg:min-h-[min(100svh,820px)] lg:flex-col lg:pt-20">
        <HeroArchitecturalOverlays />
        {/* Left-half header bar aligned to 46% canvas / 54% photo split */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:absolute lg:left-0 lg:top-0 lg:z-10 lg:block lg:h-20 lg:w-[46%] lg:border-b lg:border-[#E3E3DC] lg:bg-[#F1F1EC]"
        />

        {/* Hero Main Headline, Copy, CTA & Floating APBDes Card in natural flex column flow */}
        <div className="z-20 flex flex-1 flex-col justify-center">
          <div className="w-full px-5 py-8 sm:px-8 lg:w-[46%] lg:py-12 lg:pl-16 lg:pr-8 xl:pl-20 xl:pr-10 2xl:pl-28 2xl:pr-12">
            <h1 className="relative z-20 text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-navy sm:text-5xl lg:text-[46px] xl:text-[56px] 2xl:text-[72px]">
              <span className="block">Dari angka</span>
              <span className="block">di baliho ke bukti</span>
              <em className="block font-bold italic text-[#4E9A47]">
                di lapangan.
              </em>
            </h1>

            <p className="mt-5 max-w-[460px] text-[15px] leading-relaxed text-[#4F5A69] 2xl:text-base">
              Pantau penggunaan APBDes 2026 secara transparan, dari rencana
              hingga realisasi, lengkap dengan bukti proyek di lapangan.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-7">
              <a
                href="#daftar-proyek"
                className="inline-flex items-center gap-3 rounded-[8px] bg-[#0B1F3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                <span>Lihat Proyek Desa</span>
                <ArrowRight size={15} aria-hidden="true" />
              </a>

              <a
                href="#cara-mengecek"
                className="border-b border-navy pb-0.5 text-sm font-semibold text-navy transition-colors hover:text-field-green-dark"
              >
                Cara Mengecek
              </a>
            </div>
          </div>
        </div>

        <div className="relative lg:contents">
          {/* Full-bleed right Hero photo attached to true viewport right edge */}
          <div className="relative h-[236px] w-full overflow-hidden sm:h-[300px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[54%]">
            <Image
              src="/images/hero-field.png"
              alt={`Dokumentasi lapangan ${heroProjectCode} ${heroProjectTitle}`}
              fill
              priority
              className="object-cover"
            />
            {/* Top sky veil gradient so right nav stays crisp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-white/85 via-white/45 to-transparent"
            />
            {/* Bottom-right dark scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0B1F3B]/80 via-[#0B1F3B]/35 to-transparent"
            />
          </div>

          {/* Floating White APBDes Card on right photo */}
          <div className="relative z-30 mx-5 mb-6 mt-6 rounded-xl border border-line bg-white p-4 shadow-md sm:mx-8 lg:absolute lg:right-16 lg:top-28 lg:m-0 lg:w-[296px] lg:p-5 xl:right-20 2xl:right-28">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-[#4E9A47]"
              />
              <span className="text-xs font-bold text-navy">
                APBDes {snapshot.village.fiscalYear}
              </span>
            </div>

            <div className="mt-3.5 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#576271]">
                  Total Anggaran
                </p>
                <p className="font-kpi mt-0.5 text-[22px] font-bold leading-tight tracking-tight text-navy tabular">
                  {formatRupiahMillion(snapshot.village.totalBudgetMillion)}
                </p>
              </div>

              <div className="text-right">
                <p className="inline-flex items-center justify-end gap-1 text-lg font-bold leading-tight text-[#256B28] tabular">
                  <TrendingUp size={15} aria-hidden="true" />
                  <span>{realizationLabel}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#576271] tabular">
                  cair ke {snapshot.summary2026.projectCount} proyek
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E6E6DF] pt-3 text-[11px] font-semibold">
              <button
                type="button"
                onClick={handleJumpToFlaggedProjects}
                className="rounded px-1.5 py-0.5 text-left text-[#B82323] transition-colors hover:bg-[#FDE8E8] hover:underline hover:underline-offset-4 tabular"
              >
                ▲ {snapshot.summary2026.badgeCounts.perlu_tindak_lanjut} perlu
                tindak lanjut
              </button>
              <a
                href="#alokasi-apbdes"
                className="inline-flex shrink-0 items-center gap-1 text-navy transition-colors hover:text-field-green-dark"
              >
                <span>Lihat Rincian</span>
                <ArrowRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom-Left Deep Navy Featured Case Strip (fully clickable card) */}
        <Link
          href={`/proyek/${heroProjectCode}`}
          aria-label={`Buka detail kasus utama ${heroProjectCode} ${heroProjectTitle}`}
          className="group relative z-20 block w-full border-t border-white/10 bg-[#0B1F3B]/95 px-5 py-5 text-white transition-colors hover:bg-[#122B4F] sm:px-8 lg:w-[54%] lg:pl-16 lg:pr-8 xl:pl-20 2xl:pl-28"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg sm:h-[96px] sm:w-[136px]">
                <Image
                  src="/images/road-concrete.png"
                  alt={`${heroProjectCode} ${heroProjectTitle}`}
                  fill
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-medium text-[#CBD6E4]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-[#53A647]"
                  />
                  <span className="truncate">
                    {snapshot.village.name}, {heroProjectCode}
                  </span>
                </p>
                <p className="mt-1 text-lg font-bold leading-tight text-white transition-colors group-hover:text-[#DCEFD8] sm:text-[21px]">
                  {heroProjectTitle}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-xs text-[#E2E8F0] tabular">
                  <span aria-hidden="true" className="text-[10px] text-[#E85D5D]">
                    ▲
                  </span>
                  <span>
                    Cair {heroDisbursedPct}% / Fisik {heroProgressPct}% |{" "}
                    {heroPhotoDate}
                  </span>
                </p>
              </div>
            </div>

            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/35 text-white transition-all group-hover:translate-x-1 group-hover:border-white group-hover:bg-white/15">
              <ArrowRight size={16} aria-hidden="true" />
            </span>
          </div>
        </Link>

        {/* Bottom-right subtle scroll prompt */}
        <div className="pointer-events-none absolute bottom-6 right-10 z-20 hidden items-center gap-3 lg:right-16 lg:flex xl:right-20 2xl:right-28">
          <p className="shrink-0 text-right text-[11px] font-medium leading-snug text-white/95">
            Scroll untuk
            <br />
            jelajahi lebih lanjut
          </p>
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="flex flex-col items-center">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              <span className="h-12 w-px bg-white/75" />
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </div>
            <div className="flex h-6 w-4 items-start justify-center rounded-full border border-white/85 pt-1">
              <span className="h-1.5 w-0.5 rounded-full bg-white" />
            </div>
          </div>
        </div>
      </section>

      {/* Section 02: Alokasi APBDes */}
      <VillageTreemap
        fields={snapshot.village.fields}
        totalBudgetMillion={snapshot.village.totalBudgetMillion}
        activeField={activeField}
        onSelectField={setActiveField}
      />

      {/* Section 03: Peta Proyek */}
      <VillageMap
        projects={snapshot.projects}
        badgeCounts={snapshot.summary2026.badgeCounts}
        onJumpToStatus={setStatusFilter}
      />

      {/* Section 04: Daftar Proyek */}
      <ProjectListSection
        projects={snapshot.projects}
        activeField={activeField}
        onChangeField={setActiveField}
        selectedStatus={statusFilter}
        onStatusChange={setStatusFilter}
      />

      {/* Section 05: Bukti Proyek */}
      {spotlightProject ? (
        <ProofSpotlightSection project={spotlightProject} />
      ) : null}

      {/* Section 06: Dark Statement */}
      <section
        id="cara-mengecek"
        className="relative w-full scroll-mt-24 overflow-hidden bg-[#0B1F3B] text-white lg:min-h-[460px]"
      >
        <DarkSectionLeftPixelBlocks />
        <div className="relative z-20 w-full px-5 py-16 sm:px-8 lg:px-16 lg:py-24 xl:px-20 2xl:px-28">
          <div className="lg:w-[62%]">
            <div className="flex flex-col justify-between gap-12">
              <div className="grid gap-10 lg:grid-cols-2 lg:gap-10">
                <div>
                  <h2 className="text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-white sm:text-4xl lg:text-[42px]">
                    Kalau tidak sesuai, warga bisa menunjukkan buktinya.
                  </h2>
                  <p className="mt-5 max-w-[350px] text-[14.5px] leading-relaxed text-[#B8C7DA]">
                    Ikuti empat langkah berikut untuk memverifikasi proyek di
                    desa Anda, dengan nama samaran dan tanpa KTP.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-4">
                    <Link
                      href={`/proyek/${heroProjectCode}/cek`}
                      className="inline-flex items-center gap-2.5 rounded-[8px] bg-[#4E9A47] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3F8539]"
                    >
                      <span>Cek Proyek Prioritas ({heroProjectCode})</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                    <a
                      href="#daftar-proyek"
                      className="border-b border-white/75 pb-0.5 text-sm font-semibold text-white transition-colors hover:border-white hover:text-[#DCEFD8]"
                    >
                      Pilih Proyek Lain
                    </a>
                  </div>
                </div>

                <div className="relative lg:pl-8">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 hidden w-px bg-white/10 lg:block"
                  />
                  <ol className="space-y-5">
                    {VERIFICATION_STEPS.map((step, index) => (
                      <li key={step} className="flex items-start gap-4">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0B1F3B] tabular">
                          {index + 1}
                        </span>
                        <p className="pt-0.5 text-[14px] leading-relaxed text-[#DCE5F0]">
                          {step}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Bottom full-width hairline across left+center */}
              <div className="border-t border-white/15 pt-5">
                <p className="text-[11.5px] leading-relaxed text-[#9DB0C9]">
                  Batas yang kami akui: GPS bisa dipalsukan dan warga bisa
                  dibayar. JejakDana memperkuat bukti dan mempersulit
                  kecurangan, tetapi tidak menetapkan vonis. Pemeriksaan resmi
                  tetap di Inspektorat, Ombudsman, atau aparat berwenang.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right ~34%: B&W field photo + green pixel mosaic flush to true right viewport edge */}
        <div className="relative h-[280px] w-full overflow-hidden sm:h-[320px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[34%]">
          <Image
            src="/images/section-dark-bw.png"
            alt="Dokumentasi verifikasi proyek desa di lapangan"
            fill
            className="object-cover grayscale"
          />
          <DarkSectionPixelBlocks />
        </div>
      </section>
    </>
  );
}
