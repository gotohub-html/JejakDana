"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  FileText,
  Home,
  List,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { emitSessionChanged, useSyncedSession } from "@/lib/session-events";
import type { DemoUser, UserRole } from "@/lib/types";
import { StampChip } from "./StatusBadge";

export interface NavItem {
  readonly id: "beranda" | "alokasi-apbdes" | "peta-desa" | "daftar-proyek" | "cara-mengecek";
  readonly label: string;
  readonly href: string;
}

export const QUICK_DEMO_ROLES: readonly {
  readonly role: Extract<UserRole, "warga" | "perangkat_desa" | "admin">;
  readonly label: string;
  readonly hint: string;
}[] = [
  {
    role: "warga",
    label: "Warga #701",
    hint: "Verifikasi lokasi proyek",
  },
];

export function formatShortUserName(user: DemoUser): string {
  if (user.role === "admin") {
    return "Admin Moderasi";
  }
  const cleaned = user.name.replace(/\s*\([^)]*\)\s*/g, "").trim();
  return cleaned.length > 0 ? cleaned : user.roleLabel;
}

export function formatShortRoleTag(role: UserRole): string {
  switch (role) {
    case "perangkat_desa":
      return "Perangkat";
    case "admin":
      return "Admin";
    case "warga":
    case "warga_baru":
      return "Warga";
  }
}

export async function switchDemoRoleSession(
  role: Extract<UserRole, "warga" | "perangkat_desa" | "admin">,
): Promise<DemoUser | null> {
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as { readonly user?: DemoUser | null };
  const nextUser = data.user ?? null;
  emitSessionChanged(nextUser);
  return nextUser;
}

export async function clearDemoRoleSession(): Promise<void> {
  await fetch("/api/auth/session", { method: "DELETE" });
  emitSessionChanged(null);
}

export function BrandLogo({ dark = false }: { readonly dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M4 5.5L11.8 14L4 22.5H9.6L14.6 17L19.6 22.5H25.2L17.4 14L25.2 5.5H19.6L14.6 11L9.6 5.5H4Z"
          fill={dark ? "#F9F9F5" : "#0B1F3B"}
        />
        <path d="M14.6 11L19.6 5.5H25.2L17.4 14L14.6 11Z" fill="#4E9A47" />
        <path d="M11.8 14L4 22.5H9.6L14.6 17L11.8 14Z" fill="#4E9A47" />
      </svg>
      <span
        className={`text-[18px] font-bold tracking-tight ${
          dark ? "text-surface" : "text-navy"
        }`}
      >
        JejakDana
      </span>
    </span>
  );
}

interface AccountNavMenuProps {
  readonly user: DemoUser | null;
  readonly onSessionChange: (user: DemoUser | null) => void;
}

function AccountNavMenu({
  user,
  onSessionChange,
}: AccountNavMenuProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    function handlePointerDown(event: PointerEvent) {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  const loginHref = `/masuk?next=${encodeURIComponent(pathname || "/")}`;

  async function handleQuickSwitch(
    role: Extract<UserRole, "warga" | "perangkat_desa" | "admin">,
  ) {
    setBusyAction(role);
    try {
      const nextUser = await switchDemoRoleSession(role);
      if (nextUser) {
        onSessionChange(nextUser);
        setOpen(false);
        router.refresh();
        if (role === "perangkat_desa" && !pathname.startsWith("/kelola")) {
          router.push("/kelola");
        } else if (role === "admin" && !pathname.startsWith("/admin/moderasi")) {
          router.push("/admin/moderasi");
        }
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogout() {
    setBusyAction("logout");
    try {
      await clearDemoRoleSession();
      onSessionChange(null);
      setOpen(false);
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  const workspaceLink =
    user?.role === "perangkat_desa"
      ? { href: "/kelola", label: "Buka Panel Perangkat" }
      : user?.role === "admin"
        ? { href: "/admin/moderasi", label: "Buka Moderasi" }
        : { href: "/#daftar-proyek", label: "Lihat Daftar Proyek" };

  return (
    <div ref={menuRef} className="relative">
      {user ? (
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-semibold text-navy transition-colors jejak-glass-card hover:bg-white/95"
        >
          <User size={14} aria-hidden="true" className="shrink-0 text-[#256B28]" />
          <span className="max-w-[128px] truncate">
            {formatShortUserName(user)}
          </span>
          <span className="shrink-0 rounded-full bg-[#0B1F3B] px-2 py-0.5 text-[10px] font-semibold text-white">
            {formatShortRoleTag(user.role)}
          </span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-navy transition-colors jejak-glass-card hover:bg-white/95"
        >
          <span>Masuk</span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      )}

      {open ? (
        <div
          role="menu"
          aria-label="Menu akun dan peran"
          className="absolute right-0 top-full z-50 mt-2 w-80 rounded-[22px] p-4 text-navy jejak-glass-panel jejak-popover-in"
        >
          {user ? (
            <>
              <div className="rounded-2xl border border-[#E6ECE8] bg-[#F4F7F5] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy">
                      {user.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {user.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#256B28]">
                    {user.roleLabel}
                  </span>
                </div>
                <p className="mt-2 text-[11px] font-medium text-muted tabular">
                  Umur akun: {user.accountAgeDays} hari
                </p>
              </div>

              <div className="mt-2.5">
                <Link
                  href={workspaceLink.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 w-full items-center justify-center rounded-full bg-[#0B1F3B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
                >
                  {workspaceLink.label}
                </Link>
              </div>

              <div className="mt-3 border-t border-[#E6ECE8] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                  Ganti Peran Demo
                </p>
                <div className="mt-2 space-y-1.5">
                  {QUICK_DEMO_ROLES.map((item) => {
                    const isActive = user.role === item.role;
                    const isBusy = busyAction === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        disabled={isActive || busyAction !== null}
                        onClick={() => handleQuickSwitch(item.role)}
                        className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                          isActive
                            ? "border-[#D1E2CF] bg-[#EBF3EA] text-navy"
                            : "border-[#E2E8E4] bg-white text-navy hover:bg-[#F4F7F5]"
                        } disabled:cursor-default`}
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            {isBusy ? "Mengaktifkan..." : item.label}
                          </span>
                          <span className="block text-[11px] text-muted">
                            {item.hint}
                          </span>
                        </span>
                        {isActive ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#256B28] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            <Check size={10} aria-hidden="true" />
                            Aktif
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-[#E6ECE8] pt-3">
                <Link
                  href={loginHref}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#D1E2CF] bg-[#F4F7F5] px-3 py-2 text-center text-xs font-semibold text-navy transition-colors hover:bg-[#EBF3EA]"
                >
                  Halaman Akun
                </Link>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLogout}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E2E8E4] bg-white px-3 py-2 text-xs font-semibold text-[#B82323] transition-colors hover:bg-[#FDE8E8]"
                >
                  <LogOut size={13} aria-hidden="true" />
                  <span>{busyAction === "logout" ? "Keluar..." : "Keluar"}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <Link
                href={loginHref}
                onClick={() => setOpen(false)}
                className="flex min-h-11 w-full items-center justify-center rounded-full bg-[#0B1F3B] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                Masuk dengan Email / Halaman Masuk
              </Link>

              <div className="mt-3 border-t border-[#E6ECE8] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                  Coba Cepat Peran Demo
                </p>
                <div className="mt-2 space-y-1.5">
                  {QUICK_DEMO_ROLES.map((item) => {
                    const isBusy = busyAction === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleQuickSwitch(item.role)}
                        className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#E2E8E4] bg-[#F4F7F5] px-3 py-2 text-left transition-colors hover:border-[#4E9A47] hover:bg-[#EBF3EA]"
                      >
                        <span>
                          <span className="block text-xs font-semibold text-navy">
                            {isBusy ? "Memasukkan..." : item.label}
                          </span>
                          <span className="block text-[11px] text-muted">
                            {item.hint}
                          </span>
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#256B28] shadow-xs">
                          Pilih
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

const PUBLIC_LINKS = [
  { id: "beranda", label: "Beranda", href: "/" },
  { id: "alokasi-apbdes", label: "Anggaran", href: "/#alokasi-apbdes" },
  { id: "peta-desa", label: "Peta", href: "/#peta-desa" },
  { id: "daftar-proyek", label: "Proyek", href: "/#daftar-proyek" },
  { id: "cara-mengecek", label: "Cara Cek", href: "/#cara-mengecek" },
] as const satisfies readonly NavItem[];

const MOBILE_LINKS = [
  { ...PUBLIC_LINKS[0], icon: Home },
  { ...PUBLIC_LINKS[2], icon: MapPin },
  { ...PUBLIC_LINKS[3], icon: List },
];

export function BrandHeader({
  initialUser,
}: {
  readonly initialUser?: DemoUser | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const { user, setUser } = useSyncedSession(initialUser);

  const isHome = pathname === "/";
  const menuButton = useRef<HTMLButtonElement>(null);
  const [activeSection, setActiveSection] = useState<NavItem["id"]>("beranda");

  useEffect(() => {
    if (!isHome) return;
    let frame = 0;
    function updateActiveSection() {
      frame = 0;
      let current: NavItem["id"] = "beranda";
      for (const item of PUBLIC_LINKS) {
        const section = document.getElementById(item.id);
        if (section && section.getBoundingClientRect().top <= 128) current = item.id;
      }
      setActiveSection(current);
    }
    function scheduleUpdate() {
      if (frame === 0) frame = requestAnimationFrame(updateActiveSection);
    }
    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      cancelAnimationFrame(frame);
    };
  }, [isHome]);

  function navState(item: NavItem) {
    const sectionLink = isHome && item.href.startsWith("/#");
    return {
      NavLink: sectionLink ? "a" as const : Link,
      href: sectionLink ? item.href.slice(1) : item.href,
      active: isHome ? activeSection === item.id : item.id === "daftar-proyek" && pathname.startsWith("/proyek/"),
    };
  }

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        menuButton.current?.focus();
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
        if (role === "perangkat_desa" && !pathname.startsWith("/kelola")) {
          router.push("/kelola");
        } else if (role === "admin" && !pathname.startsWith("/admin/moderasi")) {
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



  const loginHref = `/masuk?next=${encodeURIComponent(pathname || "/")}`;
  const projectCode = pathname.match(/^\/proyek\/([^/]+)(?:\/|$)/)?.[1];
  const reportHref = projectCode ? `/proyek/${projectCode}/lapor` : "/lapor";
  const isReportPage = pathname === reportHref;
  const showCitizenCta =
    user?.role !== "perangkat_desa" && user?.role !== "admin";

  return (
    <>
      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-[35] bg-[#0B1F3B]/25 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <header className="sticky top-0 z-40 w-full jejak-glass-bar">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-10 xl:px-12">
          <div className="flex shrink-0 items-center gap-3">
            <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5">
              <BrandLogo />
            </Link>
            <span className="inline-flex shrink-0">
              <StampChip label="DATA DEMO" />
            </span>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px shrink-0 bg-[#E2E8E4] 2xl:block"
            />
            <div className="hidden shrink-0 whitespace-nowrap text-[11.5px] leading-tight text-muted 2xl:block">
              <p className="whitespace-nowrap">Transparansi APBDes</p>
              <p className="whitespace-nowrap">Desa Contoh Makmur</p>
            </div>
          </div>

          <div className="hidden lg:flex items-center">
            <nav
              aria-label="Navigasi utama"
              className="flex items-center gap-1 rounded-full p-1 jejak-glass-dock"
            >
              {PUBLIC_LINKS.map((item) => {
                const { NavLink, href, active } = navState(item);
                return (
                  <NavLink
                    key={item.id}
                    href={href}
                    aria-current={active ? (item.id === "beranda" ? "page" : "location") : undefined}
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-semibold transition-colors ${
                      active
                        ? "bg-[#0B1F3B] text-white shadow-sm"
                        : "text-[#0B1F3B] hover:bg-white/75 hover:text-[#256B28]"
                    }`}
                  >
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="hidden lg:flex items-center gap-2.5">
            {user?.role === "perangkat_desa" ? (
              <Link
                href="/kelola"
                aria-current={pathname === "/kelola" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-xs font-semibold transition-colors ${
                  pathname.startsWith("/kelola")
                    ? "border-[#256B28] bg-[#256B28] text-white"
                    : "border-[#D1E2CF] bg-[#EBF3EA] text-[#256B28] hover:bg-[#DCEAD9]"
                }`}
              >
                <Wrench size={13} aria-hidden="true" />
                <span>Panel Perangkat</span>
              </Link>
            ) : null}

            {user?.role === "admin" ? (
              <Link
                href="/admin/moderasi"
                aria-current={pathname === "/admin/moderasi" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-xs font-semibold transition-colors ${
                  pathname.startsWith("/admin/moderasi")
                    ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                    : "border-[#D1E2CF] bg-[#EBF3EA] text-navy hover:bg-[#DCEAD9]"
                }`}
              >
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Moderasi</span>
              </Link>
            ) : null}

            {showCitizenCta ? (
              <Link
                href="/proyek/CM-01/cek"
                className="hidden xl:inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#256B28] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E5620]"
              >
                <MapPin size={14} aria-hidden="true" />
                <span>Cek Lapangan</span>
              </Link>
            ) : null}

            <AccountNavMenu user={user} onSessionChange={setUser} />
          </div>
        </div>
      </header>

      <nav
        data-mobile-bottom-nav
        aria-label="Navigasi bawah"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(0.875rem+env(safe-area-inset-bottom))] z-40 px-4 lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-[410px] items-center gap-2.5">
          <div className="pointer-events-auto grid flex-1 grid-cols-4 items-center gap-0.5 rounded-full p-1.5 jejak-glass-dock">
            {MOBILE_LINKS.map((item) => {
              const { NavLink, href, active } = navState(item);
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.id}
                  href={href}
                  aria-current={active ? (item.id === "beranda" ? "page" : "location") : undefined}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold transition-all duration-200 active:scale-95 ${
                    active
                      ? "bg-white/95 text-[#0B1F3B] shadow-[0_3px_12px_rgba(11,31,59,0.10),inset_0_1px_0_rgba(255,255,255,1)]"
                      : "text-[#556270] hover:text-[#0B1F3B]"
                  }`}
                >
                  <Icon size={17} strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                  <span className="leading-none">{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              ref={menuButton}
              aria-expanded={drawerOpen}
              aria-controls={drawerOpen ? "mobile-nav-drawer" : undefined}
              aria-label={drawerOpen ? "Tutup menu" : "Buka menu"}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold transition-all duration-200 active:scale-95 ${
                drawerOpen
                  ? "bg-white/95 text-[#0B1F3B] shadow-[0_3px_12px_rgba(11,31,59,0.10),inset_0_1px_0_rgba(255,255,255,1)]"
                  : "text-[#556270] hover:text-[#0B1F3B]"
              }`}
            >
              {drawerOpen ? (
                <X size={17} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Menu size={17} strokeWidth={1.9} aria-hidden="true" />
              )}
              <span className="leading-none">Menu</span>
            </button>
          </div>

          <Link
            href={reportHref}
            aria-current={isReportPage ? "page" : undefined}
            aria-label="Lapor proyek"
            onClick={() => setDrawerOpen(false)}
            className={`pointer-events-auto flex h-[60px] w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full text-white ring-[3px] ring-white/85 transition-all duration-200 active:scale-95 ${
              isReportPage
                ? "bg-[#256B28] shadow-[0_14px_30px_rgba(37,107,40,0.34)]"
                : "bg-[#0B1F3B] shadow-[0_14px_30px_rgba(11,31,59,0.26)] hover:bg-[#173052]"
            }`}
          >
            <FileText size={18} strokeWidth={2.1} aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Lapor</span>
          </Link>
        </div>
      </nav>

      {drawerOpen ? (
        <div
          id="mobile-nav-drawer"
          data-lenis-prevent
          className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[410px] max-h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] overflow-y-auto rounded-[28px] p-5 jejak-glass-panel jejak-popover-in lg:hidden"
        >
          <div className="mb-3 flex items-center justify-between">
            <StampChip label="DATA DEMO" />
            <span className="text-xs font-medium text-muted">
              Desa Contoh Makmur TA 2026
            </span>
          </div>

          <nav
            aria-label="Menu navigasi seluler"
            className="flex flex-col divide-y divide-[#E6ECE8]"
          >
            {PUBLIC_LINKS.map((item) => {
              const { NavLink, href, active } = navState(item);
              return (
                <NavLink
                  key={item.id}
                  href={href}
                  aria-current={active ? (item.id === "beranda" ? "page" : "location") : undefined}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-11 items-center py-2.5 text-sm font-semibold ${
                    active ? "text-[#256B28]" : "text-navy"
                  }`}
                >
                  {item.label}
                </NavLink>
              );
            })}

            {user?.role === "perangkat_desa" ? (
              <Link
                href="/kelola"
                aria-current={pathname === "/kelola" ? "page" : undefined}
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 items-center justify-between py-2.5 text-sm font-semibold text-[#256B28]"
              >
                <span>Panel Perangkat</span>
                <span className="rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-[11px]">
                  Perangkat
                </span>
              </Link>
            ) : null}

            {user?.role === "admin" ? (
              <Link
                href="/admin/moderasi"
                aria-current={pathname === "/admin/moderasi" ? "page" : undefined}
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-11 items-center justify-between py-2.5 text-sm font-semibold text-navy"
              >
                <span>Moderasi</span>
                <span className="rounded-full bg-[#EBF3EA] px-2.5 py-0.5 text-[11px]">
                  Admin
                </span>
              </Link>
            ) : null}
          </nav>

          <div className="mt-4 border-t border-[#E6ECE8] pt-4">
            {user ? (
              <div className="mb-3 rounded-2xl border border-[#E6ECE8] bg-[#F4F7F5] p-3">
                <p className="text-xs font-bold text-navy">{user.name}</p>
                <p className="text-[11px] text-muted">
                  {user.roleLabel}, umur akun {user.accountAgeDays} hari
                </p>
              </div>
            ) : null}

            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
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
                    className={`flex min-h-11 items-center justify-between rounded-full border px-4 py-2 text-left text-xs font-semibold ${
                      isActive
                        ? "border-[#D1E2CF] bg-[#EBF3EA] text-[#256B28]"
                        : "border-[#E2E8E4] bg-white text-navy hover:bg-[#F4F7F5]"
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
                href={loginHref}
                onClick={() => setDrawerOpen(false)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#0B1F3B] bg-[#0B1F3B] px-4 py-2.5 text-center text-xs font-semibold text-white"
              >
                {user ? "Halaman Akun" : "Masuk dengan Email"}
              </Link>
              {user ? (
                <button
                  type="button"
                  disabled={busyRole !== null}
                  onClick={handleLogout}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#E2E8E4] bg-[#F4F7F5] px-4 py-2.5 text-xs font-semibold text-[#B82323]"
                >
                  {busyRole === "logout" ? "Keluar..." : "Keluar"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
