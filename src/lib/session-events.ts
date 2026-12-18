"use client";

import { useEffect, useState } from "react";
import type { DemoUser, UserRole } from "@/lib/types";

export const SESSION_EVENT_NAME = "jejakdana:session-changed";

export interface ClientLogoutResult {
  readonly ok: boolean;
  readonly cookieCleared: boolean;
  readonly revokedPersisted: boolean;
  readonly recovered?: number;
  readonly code?: string;
  readonly error?: string;
}

type SessionData = { user: DemoUser | null; demoLoginEnabled: boolean };
let pending: Promise<SessionData | null> | undefined;

function readSession() {
  if (pending) return pending;
  const request = fetch("/api/auth/session", { cache: "no-store" })
    .then(res => res.ok ? res.json() as Promise<SessionData> : null)
    .catch(() => null)
    .then(data => {
      if (pending !== request) return null;
      pending = undefined;
      return data;
    });
  pending = request;
  return request;
}

export function emitSessionChanged(user: DemoUser | null): void {
  if (typeof window === "undefined") {
    return;
  }
  pending = undefined;
  window.dispatchEvent(
    new CustomEvent<DemoUser | null>(SESSION_EVENT_NAME, { detail: user }),
  );
}

export async function startDemoSession(role: UserRole, accessCode?: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, accessCode }),
      signal: controller.signal,
    });
    const data: { user?: DemoUser; error?: string } = await response.json();
    if (!response.ok || !data.user) {
      return { error: data.error || "Gagal membuka sesi demo. Coba lagi." };
    }
    emitSessionChanged(data.user);
    return { user: data.user };
  } catch {
    return { error: controller.signal.aborted
      ? "Server belum merespons. Periksa koneksi lalu coba masuk lagi."
      : "Koneksi terganggu. Coba masuk lagi." };
  } finally {
    clearTimeout(timeout);
  }
}

export async function performClientLogout(): Promise<ClientLogoutResult> {
  try {
    const res = await fetch("/api/auth/session", { method: "DELETE" });
    const data = (await res.json().catch(() => null)) as {
      readonly ok?: boolean;
      readonly cookieCleared?: boolean;
      readonly revokedPersisted?: boolean;
      readonly recovered?: number;
      readonly code?: string;
      readonly error?: string;
    } | null;

    const cookieCleared = res.ok || data?.cookieCleared === true;
    const revokedPersisted = data?.revokedPersisted ?? res.ok;
    const ok = res.ok && revokedPersisted;

    if (cookieCleared) {
      emitSessionChanged(null);
    }

    return {
      ok,
      cookieCleared,
      revokedPersisted,
      ...(typeof data?.recovered === "number"
        ? { recovered: data.recovered }
        : {}),
      ...(data?.code ? { code: data.code } : {}),
      ...(data?.error
        ? { error: data.error }
        : !ok
          ? { error: "Pencabutan sesi di server belum tersimpan." }
          : {}),
    };
  } catch {
    return {
      ok: false,
      cookieCleared: false,
      revokedPersisted: false,
      error: "Koneksi terganggu saat keluar dari sesi.",
    };
  }
}

export function useSyncedSession(
  initialUser?: DemoUser | null,
  initialDemoLoginEnabled?: boolean,
): {
  user: DemoUser | null;
  setUser: (next: DemoUser | null) => void;
  demoLoginEnabled: boolean;
} {
  const [user, setUser] = useState<DemoUser | null>(initialUser ?? null);
  const [demoLoginEnabled, setDemoLoginEnabled] = useState<boolean>(
    initialDemoLoginEnabled ?? false,
  );

  useEffect(() => {
    if (initialUser !== undefined) {
      setUser(initialUser ?? null);
    }
  }, [initialUser]);

  useEffect(() => {
    if (initialDemoLoginEnabled !== undefined) {
      setDemoLoginEnabled(initialDemoLoginEnabled);
    }
  }, [initialDemoLoginEnabled]);

  useEffect(() => {
    if (initialUser !== undefined && initialDemoLoginEnabled !== undefined) {
      return;
    }
    let active = true;
    readSession().then(data => {
      if (!active || !data) return;
      if (initialUser === undefined) setUser(data.user);
      if (initialDemoLoginEnabled === undefined) setDemoLoginEnabled(data.demoLoginEnabled);
    });

    return () => {
      active = false;
    };
  }, [initialUser, initialDemoLoginEnabled]);

  useEffect(() => {
    function handleSessionEvent(event: Event) {
      const customEvent = event as CustomEvent<DemoUser | null>;
      setUser(customEvent.detail ?? null);
    }

    window.addEventListener(SESSION_EVENT_NAME, handleSessionEvent);
    return () => {
      window.removeEventListener(SESSION_EVENT_NAME, handleSessionEvent);
    };
  }, []);

  return { user, setUser, demoLoginEnabled };
}
