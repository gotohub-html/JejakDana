"use client";

import { useCallback, useEffect, useState } from "react";
import type { DemoUser } from "@/lib/types";

export const SESSION_EVENT_NAME = "jejakdana:session-changed";

export interface ClientLogoutResult {
  readonly ok: boolean;
  readonly cookieCleared: boolean;
  readonly revokedPersisted: boolean;
  readonly recovered?: number;
  readonly code?: string;
  readonly error?: string;
}

export function emitSessionChanged(user: DemoUser | null): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent<DemoUser | null>(SESSION_EVENT_NAME, { detail: user }),
  );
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
  refreshSession: () => Promise<DemoUser | null>;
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
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            readonly user?: DemoUser | null;
            readonly demoLoginEnabled?: boolean;
          } | null,
        ) => {
          if (!active || !data) {
            return;
          }
          if (initialUser === undefined && "user" in data) {
            setUser(data.user ?? null);
          }
          if (
            initialDemoLoginEnabled === undefined &&
            typeof data.demoLoginEnabled === "boolean"
          ) {
            setDemoLoginEnabled(data.demoLoginEnabled);
          }
        },
      )
      .catch(() => {});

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

  const refreshSession = useCallback(async (): Promise<DemoUser | null> => {
    try {
      const res = await fetch("/api/auth/session");
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        readonly user?: DemoUser | null;
        readonly demoLoginEnabled?: boolean;
      };
      const nextUser = data.user ?? null;
      setUser(nextUser);
      if (typeof data.demoLoginEnabled === "boolean") {
        setDemoLoginEnabled(data.demoLoginEnabled);
      }
      emitSessionChanged(nextUser);
      return nextUser;
    } catch {
      return null;
    }
  }, []);

  return { user, setUser, demoLoginEnabled, refreshSession };
}
