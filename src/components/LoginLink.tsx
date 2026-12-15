"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { loginHref } from "@/lib/login-path";

export function LoginLink(props: Omit<ComponentProps<typeof Link>, "href">) {
  const pathname = usePathname();
  const search = useSearchParams();
  return <Link {...props} href={loginHref(pathname, search)} />;
}
