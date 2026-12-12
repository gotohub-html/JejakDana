import { NextResponse, type NextRequest } from "next/server";
import { resolveCookieSecure, safeNextPath, setSessionUser, upsertEmailCitizen } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Tautan di email Supabase (PKCE) mendarat di sini membawa ?code=.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/masuk?galat=${reason}&next=${encodeURIComponent(next)}`, url.origin));

  if (!code) {
    return fail("tautan");
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user?.email) {
      if (error) console.error(error);
      return fail("kedaluwarsa");
    }
    const user = await upsertEmailCitizen(data.user.id, data.user.email);
    await setSessionUser(user, { secure: resolveCookieSecure(request) });
    let destination = next;
    if (next === "/" && user.role === "perangkat_desa") {
      destination = "/kelola";
    } else if (next === "/" && user.role === "admin") {
      destination = "/admin/moderasi";
    }
    return NextResponse.redirect(new URL(destination, url.origin));
  } catch (err) {
    console.error(err);
    return fail("server");
  }
}
