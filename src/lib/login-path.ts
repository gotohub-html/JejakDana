/** Hanya kembali ke halaman internal dan jangan arahkan login ke dirinya sendiri. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") ||
      /[\\\u0000-\u001f\u007f]/.test(next) || /^\/masuk\/?(?:[?#]|$)/.test(next)) {
    return "/";
  }
  return next;
}

export function loginHref(pathname: string, search: Pick<URLSearchParams, "get" | "getAll">) {
  // Keep task context without forwarding unrelated query parameters into the email link.
  const keys = pathname === "/kelola" ? ["proyek", "tab"]
    : /^\/proyek\/[^/]+\/cek$/.test(pathname) ? ["temuan", "perbaikan"] : [];
  const context = new URLSearchParams();
  for (const key of keys) {
    for (const value of search.getAll(key)) context.append(key, value);
  }
  const next = safeNextPath(pathname === "/masuk" ? search.get("next")
    : pathname + (context.size ? "?" + context.toString() : ""));
  return next === "/" ? "/masuk" : "/masuk?next=" + encodeURIComponent(next);
}
