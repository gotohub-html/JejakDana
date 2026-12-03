"use client";

import { useCallback, useEffect, useState } from "react";
import type { DemoUser } from "@/lib/types";

export const SESSION_EVENT_NAME = "jejakdana:session-changed";

export function emitSessionChanged(user: DemoUser | null): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent<DemoUser | null>(SESSION_EVENT_NAME, { detail: user }),
  );
}

export function useSyncedSession(initialUser?: DemoUser | null): {
  user: DemoUser | null;
  setUser: (next: DemoUser | null) => void;
  refreshSession: () => Promise<DemoUser | null>;
} {
  const [user, setUser] = useState<DemoUser | null>(initialUser ?? null);

  useEffect(() => {
    if (initialUser !== undefined) {
      setUser(initialUser ?? null);
    }
  }, [initialUser]);

  useEffect(() => {
    if (initialUser !== undefined) {
      return;
    }
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { readonly user?: DemoUser | null } | null) => {
        if (active && data && "user" in data) {
          setUser(data.user ?? null);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [initialUser]);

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
      const data = (await res.json()) as { readonly user?: DemoUser | null };
      const nextUser = data.user ?? null;
      setUser(nextUser);
      emitSessionChanged(nextUser);
      return nextUser;
    } catch {
      return null;
    }
  }, []);

  return { user, setUser, refreshSession };
}
