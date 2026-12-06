"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  LogOut,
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
  {
    role: "perangkat_desa",
    label: "Perangkat Desa",
    hint: "Panel progres & hak jawab",
  },
  {
    role: "admin",
    label: "Admin Moderasi",
    hint: "Tinjau laporan warga",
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
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-white px-3 text-xs font-semibold text-navy transition-colors hover:bg-sage"
        >
          <User size={14} aria-hidden="true" className="shrink-0 text-[#2F6E38]" />
          <span className="max-w-[128px] truncate">
            {formatShortUserName(user)}
          </span>
          <span className="shrink-0 rounded bg-[#0B1F3B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
            {formatShortRoleTag(user.role)}
          </span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 text-[#576271] transition-transform ${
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
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-white px-4 text-sm font-semibold text-navy transition-colors hover:bg-sage"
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
          className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-[#D5D5CD] bg-white p-3.5 text-navy shadow-[0_16px_40px_rgba(11,31,59,0.16)]"
        >
          {user ? (
            <>
              <div className="rounded-lg border border-[#E2E8DF] bg-[#F4F6F3] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy">
                      {user.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#576271]">
                      {user.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-[#DFE9DB] px-2 py-0.5 text-[10px] font-semibold text-[#256B28]">
                    {user.roleLabel}
                  </span>
                </div>
                <p className="mt-2 text-[11px] font-medium text-[#576271] tabular">
                  Umur akun: {user.accountAgeDays} hari
                </p>
              </div>

              <div className="mt-2.5">
                <Link
                  href={workspaceLink.href}
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center justify-center rounded-lg bg-[#0B1F3B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
                >
                  {workspaceLink.label}
                </Link>
              </div>

              <div className="mt-3 border-t border-[#ECECE6] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#576271]">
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
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? "border-[#CEDECA] bg-[#EEF3EC] text-navy"
                            : "border-[#E5E5DD] bg-white text-navy hover:bg-[#F4F6F3]"
                        } disabled:cursor-default`}
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            {isBusy ? "Mengaktifkan..." : item.label}
                          </span>
                          <span className="block text-[11px] text-[#576271]">
                            {item.hint}
                          </span>
                        </span>
                        {isActive ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#2F6E38] px-2 py-0.5 text-[10px] font-semibold text-white">
                            <Check size={10} aria-hidden="true" />
                            Aktif
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-[#ECECE6] pt-3">
                <Link
                  href={loginHref}
                  onClick={() => setOpen(false)}
                  className="flex-1 rounded-lg border border-[#D8E1D5] bg-[#F4F6F3] px-3 py-2 text-center text-xs font-semibold text-navy transition-colors hover:bg-[#E7EFE4]"
                >
                  Halaman Akun
                </Link>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLogout}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E2E2DA] bg-white px-3 py-2 text-xs font-semibold text-[#B82323] transition-colors hover:bg-[#FDE8E8]"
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
                className="flex w-full items-center justify-center rounded-lg bg-[#0B1F3B] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#173052]"
              >
                Masuk dengan Email / Halaman Masuk
              </Link>

              <div className="mt-3 border-t border-[#ECECE6] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#576271]">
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
                        className="flex w-full items-center justify-between rounded-lg border border-[#E5E5DD] bg-[#F4F6F3]/65 px-2.5 py-2 text-left transition-colors hover:border-[#4E9A47] hover:bg-[#EEF3EC]"
                      >
                        <span>
                          <span className="block text-xs font-semibold text-navy">
                            {isBusy ? "Memasukkan..." : item.label}
                          </span>
                          <span className="block text-[11px] text-[#576271]">
                            {item.hint}
                          </span>
                        </span>
                        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-[#2F6E38] shadow-xs">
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

const PUBLIC_LINKS: readonly NavItem[] = [
  { id: "beranda", label: "Beranda", href: "/" },
  { id: "alokasi-apbdes", label: "Anggaran", href: "/#alokasi-apbdes" },
  { id: "peta-desa", label: "Peta", href: "/#peta-desa" },
  { id: "daftar-proyek", label: "Proyek", href: "/#daftar-proyek" },
  { id: "cara-mengecek", label: "Cara Cek", href: "/#cara-mengecek" },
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

  return (
    <>
      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-[35] bg-[#0B1F3B]/35 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <header className="sticky top-0 z-40 w-full bg-surface shadow-[0_1px_0_0_#D5D5CD]">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-5 sm:px-8 lg:h-20 lg:px-16 xl:px-20 2xl:px-28">
          <div className="flex shrink-0 items-center gap-3.5">
            <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5">
              <BrandLogo />
            </Link>
            <span
              aria-hidden="true"
              className={`h-7 w-px shrink-0 bg-[#C9C9C0] ${
                user ? "hidden 2xl:block" : "hidden xl:block"
              }`}
            />
            <div
              className={`shrink-0 whitespace-nowrap text-[11.5px] leading-tight text-muted ${
                user ? "hidden 2xl:block" : "hidden xl:block"
              }`}
            >
              <p className="whitespace-nowrap">Transparansi APBDes</p>
              <p className="whitespace-nowrap">Desa Contoh Makmur</p>
            </div>
            <span className="hidden shrink-0 xl:inline-flex">
              <StampChip label="DATA DEMO" />
            </span>
          </div>

          <div className="hidden items-center gap-5 lg:flex">
            <nav
              aria-label="Navigasi utama"
              className="flex items-center gap-4 xl:gap-5"
            >
              {PUBLIC_LINKS.map((item) => {
                const { NavLink, href, active } = navState(item);
                return (
                  <NavLink
                    key={item.id}
                    href={href}
                    aria-current={active ? (item.id === "beranda" ? "page" : "location") : undefined}
                    className={`whitespace-nowrap text-[14px] transition-colors ${
                      active
                        ? "font-bold text-[#256B28] underline decoration-[#4E9A47] decoration-2 underline-offset-8"
                        : "font-medium text-[#0B1F3B] hover:text-[#256B28]"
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
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    pathname.startsWith("/kelola")
                      ? "border-[#2F6E38] bg-[#2F6E38] text-white"
                      : "border-[#CEDECA] bg-[#EEF3EC] text-[#256B28] hover:bg-[#DFE9DB]"
                  }`}
                >
                  <Wrench size={12} aria-hidden="true" />
                  <span>Panel Perangkat</span>
                </Link>
              ) : null}

              {user?.role === "admin" ? (
                <Link
                  href="/admin/moderasi"
                  aria-current={pathname === "/admin/moderasi" ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    pathname.startsWith("/admin/moderasi")
                      ? "border-[#0B1F3B] bg-[#0B1F3B] text-white"
                      : "border-[#CEDECA] bg-[#EEF3EC] text-navy hover:bg-[#DFE9DB]"
                  }`}
                >
                  <ShieldCheck size={12} aria-hidden="true" />
                  <span>Moderasi</span>
                </Link>
              ) : null}
            </nav>

            <AccountNavMenu user={user} onSessionChange={setUser} />
          </div>

          <button
            type="button"
            ref={menuButton}
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={drawerOpen ? "Tutup menu" : "Buka menu"}
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[#D8E1D5] bg-white text-navy lg:hidden"
          >
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {drawerOpen ? (
          <div
            id="mobile-nav-drawer"
            data-lenis-prevent
            className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[#D8E1D5] bg-white px-5 py-5 sm:px-8 lg:hidden"
          >
            <div className="mb-3 flex items-center justify-between">
              <StampChip label="DATA DEMO" />
              <span className="text-xs font-medium text-muted">
                Desa Contoh Makmur TA 2026
              </span>
            </div>

            <nav
              aria-label="Menu navigasi seluler"
              className="flex flex-col divide-y divide-[#ECECE6]"
            >
              {PUBLIC_LINKS.map((item) => {
                const { NavLink, href, active } = navState(item);
                return (
                  <NavLink
                    key={item.id}
                    href={href}
                    aria-current={active ? (item.id === "beranda" ? "page" : "location") : undefined}
                    onClick={() => setDrawerOpen(false)}
                    className={`py-3 text-sm font-semibold ${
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
                  aria-current={pathname === "/admin/moderasi" ? "page" : undefined}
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

            <div className="mt-4 border-t border-[#ECECE6] pt-4">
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
                  href={loginHref}
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1 rounded-[6px] border border-[#0B1F3B] bg-[#0B1F3B] py-2.5 text-center text-xs font-semibold text-white"
                >
                  {user ? "Halaman Akun" : "Masuk dengan Email"}
                </Link>
                {user ? (
                  <button
                    type="button"
                    disabled={busyRole !== null}
                    onClick={handleLogout}
                    className="flex-1 rounded-[6px] border border-[#E2E2DA] bg-[#F4F6F3] py-2.5 text-xs font-semibold text-[#B82323]"
                  >
                    {busyRole === "logout" ? "Keluar..." : "Keluar"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </header>
    </>
  );
}
