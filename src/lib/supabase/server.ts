import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

function requirePublicEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Variabel lingkungan ${name} belum dikonfigurasi. Lengkapi .env.local terlebih dahulu.`,
    );
  }
  return value;
}

/**
 * Membuat Supabase client server-side dengan anon key untuk pembacaan data publik
 * di Server Components dan Route Handlers (tunduk pada kebijakan RLS).
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const supabaseUrl = requirePublicEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = requirePublicEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Diabaikan ketika dipanggil dari Server Component read-only
        }
      },
    },
  });
}
