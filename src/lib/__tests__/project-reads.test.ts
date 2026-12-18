import { expect, test } from "bun:test";
import { getProjectVillage, invalidatePublicSnapshotCache } from "../store";

test("permintaan proyek hanya berbagi pembacaan publik yang sama dan masih berjalan", async () => {
  const original = globalThis.fetch;
  const env = process.env;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let calls = 0;
  try {
    env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:3511";
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
    globalThis.fetch = async () => {
      calls++;
      return Response.json([]);
    };
    const read = (code = "CM-01") => getProjectVillage(code, { fresh: true });
    await Promise.all([read(), read(" cm-01 "), read("CM-02"), getProjectVillage("CM-01")]);
    expect(calls).toBe(3);
    const first = read();
    invalidatePublicSnapshotCache();
    await Promise.all([first, read()]);
    expect(calls).toBe(5);
    await read();
    expect(calls).toBe(6);
  } finally {
    invalidatePublicSnapshotCache();
    globalThis.fetch = original;
    if (url === undefined) delete env.NEXT_PUBLIC_SUPABASE_URL;
    else env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else env.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  }
});
