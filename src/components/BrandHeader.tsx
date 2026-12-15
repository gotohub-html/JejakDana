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
  RefreshCw,
  ShieldCheck,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  emitSessionChanged,
  performClientLogout,
  useSyncedSession,
} from "@/lib/session-events";
import type { DemoUser, UserRole } from "@/lib/types";
import { StampChip } from "./StatusBadge";

export interface NavItem {
  readonly id: "beranda" | "alokasi-apbdes" | "peta-desa" | "daftar-proyek" | "cara-mengecek";
  readonly label: string;
  readonly href: string;
}

export const QUICK_DEMO_ROLES: readonly {
  readonly role: "warga";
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

const SESSION_SWITCH_ERROR = "Gagal mengganti sesi masuk. Coba lagi.";

export async function switchDemoRoleSession(
  role: "warga",
): Promise<DemoUser | null> {
  try {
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
    if (!nextUser) {
      return null;
    }
    emitSessionChanged(nextUser);
    return nextUser;
  } catch {
    return null;
  }
}

export async function clearDemoRoleSession(): Promise<boolean> {
  const result = await performClientLogout();
  return result.ok;
}

function useDemoSwitchAndLogout({
  onSessionChange,
  onSuccess,
}: {
  readonly onSessionChange: (user: DemoUser | null) => void;
  readonly onSuccess: () => void;
}) {
  const router = useRouter();
  const [busyAction, setBusyAction] = useState<
    "warga" | "logout" | "sync" | null
  >(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [pendingRevocation, setPendingRevocation] = useState<boolean>(false);

  async function handleQuickSwitch(role: "warga") {
    setBusyAction(role);
    setSessionError(null);
    try {
      const nextUser = await switchDemoRoleSession(role);
      if (nextUser) {
        onSessionChange(nextUser);
        onSuccess();
        router.refresh();
      } else {
        setSessionError(SESSION_SWITCH_ERROR);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogout() {
    setBusyAction("logout");
    setSessionError(null);
    try {
      const result = await performClientLogout();
      if (result.cookieCleared) {
        onSessionChange(null);
      }
      if (result.ok) {
        setPendingRevocation(false);
        onSuccess();
        router.refresh();
      } else if (result.cookieCleared && !result.revokedPersisted) {
        setPendingRevocation(true);
        setSessionError(
          result.error ??
            "Sesi di perangkat ini sudah dihapus, tetapi pencabutan sesi di server belum tersimpan. Klik Sinkronkan pencabutan saat koneksi pulih.",
        );
        router.refresh();
      } else {
        setSessionError(result.error ?? SESSION_SWITCH_ERROR);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncRevocation() {
    setBusyAction("sync");
    setSessionError(null);
    try {
      const result = await performClientLogout();
      if (result.ok) {
        setPendingRevocation(false);
        onSuccess();
        router.refresh();
      } else {
        setPendingRevocation(true);
        setSessionError(
          result.error ??
            "Pencabutan sesi di server belum tersimpan. Coba klik Sinkronkan pencabutan saat koneksi pulih.",
        );
      }
    } finally {
      setBusyAction(null);
    }
  }

  return {
    busyAction,
    sessionError,
    pendingRevocation,
    clearSessionError: () => {
      if (!pendingRevocation) {
        setSessionError(null);
      }
    },
    handleQuickSwitch,
    handleLogout,
    handleSyncRevocation,
  };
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
  readonly demoLoginEnabled: boolean;
  readonly onSessionChange: (user: DemoUser | null) => void;
}

function AccountNavMenu({
  user,
  demoLoginEnabled,
  onSessionChange,
}: AccountNavMenuProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const {
    busyAction,
    sessionError,
    pendingRevocation,
    clearSessionError,
    handleQuickSwitch,
    handleLogout,
    handleSyncRevocation,
  } = useDemoSwitchAndLogout({
    onSessionChange,
    onSuccess: () => setOpen(false),
  });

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
        triggerRef.current?.focus();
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
          ref={triggerRef}
          type="button"
          aria-expanded={open}
          aria-controls={open ? "account-nav-popover" : undefined}
          onClick={() => {
            clearSessionError();
            setOpen((prev) => !prev);
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-xs font-semibold text-navy transition-colors hover:bg-sage xl:px-4"
        >
          <User size={14} aria-hidden="true" className="shrink-0 text-field-green-dark" />
          <span className="max-w-[96px] truncate xl:max-w-[128px]">
            {formatShortUserName(user)}
          </span>
          <span className="hidden shrink-0 rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white xl:inline">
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
          ref={triggerRef}
          type="button"
          aria-expanded={open}
          aria-controls={open ? "account-nav-popover" : undefined}
          onClick={() => {
            clearSessionError();
            setOpen((prev) => !prev);
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-4 text-sm font-semibold text-navy transition-colors hover:bg-sage"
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
          id="account-nav-popover"
          className="absolute right-0 top-full z-50 mt-2 w-80 rounded-[22px] p-4 text-navy jejak-glass-panel jejak-popover-in"
        >
          {user ? (
            <>
              <div className="rounded-2xl border border-line bg-surface p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy">
                      {user.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {user.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-sage px-2.5 py-0.5 text-xs font-semibold text-field-green-dark">
                    {user.roleLabel}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium text-muted tabular">
                  Umur akun: {user.accountAgeDays} hari
                </p>
              </div>

              <div className="mt-2.5">
                <Link
                  href={workspaceLink.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 w-full items-center justify-center rounded-full bg-navy px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
                >
                  {workspaceLink.label}
                </Link>
              </div>

              {demoLoginEnabled ? (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="text-xs font-semibold text-muted">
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
                              ? "border-sage-border bg-sage text-navy"
                              : "border-line bg-surface text-navy hover:bg-sage"
                          } disabled:cursor-default`}
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold">
                              {isBusy ? "Mengaktifkan..." : item.label}
                            </span>
                            <span className="block text-xs text-muted">
                              {item.hint}
                            </span>
                          </span>
                          {isActive ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-field-green-dark px-2.5 py-0.5 text-xs font-semibold text-white">
                              <Check size={12} aria-hidden="true" />
                              Aktif
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {sessionError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-[#F1C1C1] bg-status-red-bg px-3 py-2 text-xs font-medium text-status-red"
                >
                  <p>{sessionError}</p>
                  {pendingRevocation ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleSyncRevocation}
                      className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-3 text-xs font-semibold text-status-red transition-colors hover:bg-surface disabled:opacity-60"
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      <span>
                        {busyAction === "sync"
                          ? "Menyinkronkan..."
                          : "Sinkronkan pencabutan"}
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                <Link
                  href={loginHref}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-sage-border bg-surface px-3 py-2 text-center text-xs font-semibold text-navy transition-colors hover:bg-sage"
                >
                  Halaman Akun
                </Link>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleLogout}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3 py-2 text-xs font-semibold text-status-red transition-colors hover:bg-status-red-bg"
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
                className="flex min-h-11 w-full items-center justify-center rounded-full bg-navy px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
              >
                Masuk dengan Email / Halaman Masuk
              </Link>

              {demoLoginEnabled ? (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="text-xs font-semibold text-muted">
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
                          className="flex min-h-11 w-full items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-field-green hover:bg-sage"
                        >
                          <span>
                            <span className="block text-xs font-semibold text-navy">
                              {isBusy ? "Memasukkan..." : item.label}
                            </span>
                            <span className="block text-xs text-muted">
                              {item.hint}
                            </span>
                          </span>
                          <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-xs font-semibold text-field-green-dark">
                            Pilih
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {sessionError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-[#F1C1C1] bg-status-red-bg px-3 py-2 text-xs font-medium text-status-red"
                >
                  <p>{sessionError}</p>
                  {pendingRevocation ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleSyncRevocation}
                      className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-3 text-xs font-semibold text-status-red transition-colors hover:bg-surface disabled:opacity-60"
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      <span>
                        {busyAction === "sync"
                          ? "Menyinkronkan..."
                          : "Sinkronkan pencabutan"}
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}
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
  village,
  initialUser,
  initialDemoLoginEnabled,
}: {
  readonly village?: { name: string; fiscalYear: number; isDemo: boolean };
  readonly initialUser?: DemoUser | null;
  readonly initialDemoLoginEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, setUser, demoLoginEnabled: sessionDemo } = useSyncedSession(
    initialUser,
    initialDemoLoginEnabled,
  );
  const demoLoginEnabled = sessionDemo && village?.isDemo !== false;
  const {
    busyAction: busyRole,
    sessionError,
    pendingRevocation,
    clearSessionError,
    handleQuickSwitch: handleDrawerSwitch,
    handleLogout,
    handleSyncRevocation,
  } = useDemoSwitchAndLogout({
    onSessionChange: setUser,
    onSuccess: () => setDrawerOpen(false),
  });

  const isHome = pathname === "/";
  const menuButton = useRef<HTMLButtonElement>(null);
  const mobileBottomNavRef = useRef<HTMLElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const drawerCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const shouldRestoreFocusRef = useRef(false);
  const [activeSection, setActiveSection] = useState<NavItem["id"]>("beranda");

  const loginHref = `/masuk?next=${encodeURIComponent(pathname || "/")}`;
  const projectCode = pathname.match(/^\/proyek\/([^/]+)(?:\/|$)/)?.[1];
  const reportHref = projectCode ? `/proyek/${projectCode}/lapor` : "/lapor";
  const isReportPage = pathname === reportHref;
  const showCitizenCta =
    user?.role !== "perangkat_desa" && user?.role !== "admin";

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
      active: isReportPage
        ? false
        : isHome
          ? activeSection === item.id
          : item.id === "daftar-proyek" && pathname.startsWith("/proyek/"),
    };
  }

  useEffect(() => {
    shouldRestoreFocusRef.current = false;
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const bottomNav = mobileBottomNavRef.current;
    if (bottomNav) {
      bottomNav.inert = drawerOpen;
    }
    if (drawerOpen) {
      drawerCloseButtonRef.current?.focus();
    } else if (shouldRestoreFocusRef.current) {
      shouldRestoreFocusRef.current = false;
      menuButton.current?.focus();
    }
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        shouldRestoreFocusRef.current = true;
        setDrawerOpen(false);
        return;
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeEl = document.activeElement;

        if (!drawerRef.current.contains(activeEl)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        } else if (event.shiftKey && activeEl === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && activeEl === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [drawerOpen]);

  return (
    <>
      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => {
            shouldRestoreFocusRef.current = true;
            setDrawerOpen(false);
          }}
          className="fixed inset-0 z-[35] bg-navy/25 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <header className="sticky top-0 z-40 w-full jejak-glass-bar">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-2.5 px-4 sm:px-6 lg:h-20 lg:px-6 xl:gap-4 xl:px-12">
          <div className="flex shrink-0 items-center gap-3">
            <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2.5">
              <BrandLogo />
            </Link>
            <span className="inline-flex shrink-0">
              {village?.isDemo && <StampChip label="DATA DEMO" />}
            </span>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px shrink-0 bg-line 2xl:block"
            />
            <div className="hidden shrink-0 whitespace-nowrap text-xs leading-tight text-muted 2xl:block">
              <p className="whitespace-nowrap">Transparansi APBDes</p>
              <p className="max-w-36 truncate">{village?.name}</p>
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
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 py-2 text-[13.5px] font-semibold transition-colors xl:px-4 ${
                      active
                        ? "bg-navy text-white shadow-sm"
                        : "text-navy hover:bg-white/75 hover:text-field-green-dark"
                    }`}
                  >
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="hidden lg:flex items-center gap-2 xl:gap-2.5">
            {user?.role === "perangkat_desa" ? (
              <Link
                href="/kelola"
                aria-current={pathname === "/kelola" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors xl:px-4 ${
                  pathname.startsWith("/kelola")
                    ? "border-field-green-dark bg-field-green-dark text-white"
                    : "border-sage-border bg-sage text-field-green-dark hover:bg-status-green-bg"
                }`}
              >
                <Wrench size={13} aria-hidden="true" />
                <span>Panel<span className="hidden xl:inline"> Perangkat</span></span>
              </Link>
            ) : null}

            {user?.role === "admin" ? (
              <Link
                href="/admin/moderasi"
                aria-current={pathname === "/admin/moderasi" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors xl:px-4 ${
                  pathname.startsWith("/admin/moderasi")
                    ? "border-navy bg-navy text-white"
                    : "border-sage-border bg-sage text-navy hover:bg-status-green-bg"
                }`}
              >
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Moderasi</span>
              </Link>
            ) : null}

            {showCitizenCta ? (
              <Link
                href={reportHref}
                aria-current={isReportPage ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-white transition-colors xl:px-4 ${
                  isReportPage
                    ? "bg-navy shadow-sm"
                    : "bg-field-green-dark hover:bg-navy"
                }`}
              >
                <MapPin size={14} aria-hidden="true" />
                <span>{projectCode ? "Draf LAPOR!" : "Cek & Lapor"}</span>
              </Link>
            ) : null}

            <AccountNavMenu
              user={user}
              demoLoginEnabled={demoLoginEnabled}
              onSessionChange={setUser}
            />
          </div>
        </div>
      </header>

      <nav
        ref={mobileBottomNavRef}
        data-mobile-bottom-nav
        aria-hidden={drawerOpen}
        aria-label="Navigasi bawah"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(0.875rem+env(safe-area-inset-bottom))] z-40 px-3 lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-[430px] items-center gap-2">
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
                  className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                    active
                      ? "bg-white/95 text-navy shadow-[0_3px_12px_rgba(11,31,59,0.10),inset_0_1px_0_rgba(255,255,255,1)]"
                      : "text-muted hover:text-navy"
                  }`}
                >
                  <Icon size={16} strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                  <span className="whitespace-nowrap leading-none">{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              ref={menuButton}
              aria-expanded={drawerOpen}
              aria-controls={drawerOpen ? "mobile-nav-drawer" : undefined}
              aria-label={drawerOpen ? "Tutup menu" : "Buka menu"}
              onClick={() => {
                clearSessionError();
                setDrawerOpen((prev) => !prev);
              }}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                drawerOpen
                  ? "bg-white/95 text-navy shadow-[0_3px_12px_rgba(11,31,59,0.10),inset_0_1px_0_rgba(255,255,255,1)]"
                  : "text-muted hover:text-navy"
              }`}
            >
              {drawerOpen ? (
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Menu size={16} strokeWidth={1.9} aria-hidden="true" />
              )}
              <span className="whitespace-nowrap leading-none">Menu</span>
            </button>
          </div>

          <Link
            href={reportHref}
            aria-current={isReportPage ? "page" : undefined}
            aria-label={projectCode ? "Draf pengaduan " + projectCode : "Cek dan lapor proyek"}
            onClick={() => setDrawerOpen(false)}
            className={`pointer-events-auto flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full text-white ring-[3px] ring-white/85 transition-all duration-200 active:scale-95 ${
              isReportPage
                ? "bg-field-green-dark shadow-[0_14px_30px_rgba(37,107,40,0.34)]"
                : "bg-navy shadow-[0_14px_30px_rgba(11,31,59,0.26)] hover:bg-navy-soft"
            }`}
          >
            <FileText size={16} strokeWidth={2.1} aria-hidden="true" />
            <span className="text-center text-xs font-bold leading-none">{projectCode ? "Draf" : "Cek & lapor"}</span>
          </Link>
        </div>
      </nav>

      {drawerOpen ? (
        <div
          ref={drawerRef}
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[410px] max-h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] overflow-y-auto rounded-[28px] p-5 jejak-glass-panel jejak-popover-in lg:hidden"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {village?.isDemo && <StampChip label="DATA DEMO" />}
              <span className="text-xs font-medium text-muted">
                {village ? village.name + " · TA " + village.fiscalYear : "JejakDana"}
              </span>
            </div>
            <button
              ref={drawerCloseButtonRef}
              type="button"
              aria-label="Tutup menu"
              onClick={() => {
                shouldRestoreFocusRef.current = true;
                setDrawerOpen(false);
              }}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-navy transition-colors hover:bg-sage"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <nav
            aria-label="Menu navigasi seluler"
            className="flex flex-col divide-y divide-line"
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
                    active ? "text-field-green-dark" : "text-navy"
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
                className="flex min-h-11 items-center justify-between py-2.5 text-sm font-semibold text-field-green-dark"
              >
                <span>Panel Perangkat</span>
                <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs">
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
                <span className="rounded-full bg-sage px-2.5 py-0.5 text-xs">
                  Admin
                </span>
              </Link>
            ) : null}
          </nav>

          <div className="mt-4 border-t border-line pt-4">
            {user ? (
              <div className="mb-3 rounded-2xl border border-line bg-surface p-3">
                <p className="text-xs font-bold text-navy">{user.name}</p>
                <p className="text-xs text-muted">
                  {user.roleLabel}, umur akun {user.accountAgeDays} hari
                </p>
              </div>
            ) : null}

            {demoLoginEnabled ? (
              <>
                <p className="text-xs font-semibold text-muted">
                  {user ? "Ganti Peran Demo" : "Coba Cepat Peran Demo"}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-1.5">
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
                            ? "border-sage-border bg-sage text-field-green-dark"
                            : "border-line bg-surface text-navy hover:bg-sage"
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
              </>
            ) : null}
            {sessionError ? (
              <div
                role="alert"
                className="mt-2 rounded-xl border border-[#F1C1C1] bg-status-red-bg px-3 py-2 text-xs font-medium text-status-red"
              >
                <p>{sessionError}</p>
                {pendingRevocation ? (
                  <button
                    type="button"
                    disabled={busyRole !== null}
                    onClick={handleSyncRevocation}
                    className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-[#F1C1C1] bg-white px-3 text-xs font-semibold text-status-red transition-colors hover:bg-surface disabled:opacity-60"
                  >
                    <RefreshCw size={12} aria-hidden="true" />
                    <span>
                      {busyRole === "sync"
                        ? "Menyinkronkan..."
                        : "Sinkronkan pencabutan"}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="mt-3 flex gap-2">
              <Link
                href={loginHref}
                onClick={() => setDrawerOpen(false)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-navy bg-navy px-4 py-2.5 text-center text-xs font-semibold text-white transition-colors hover:bg-navy-soft"
              >
                {user ? "Halaman Akun" : "Masuk dengan Email"}
              </Link>
              {user ? (
                <button
                  type="button"
                  disabled={busyRole !== null}
                  onClick={handleLogout}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-status-red transition-colors hover:bg-status-red-bg"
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
