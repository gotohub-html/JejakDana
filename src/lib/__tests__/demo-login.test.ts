import { expect, test } from "bun:test";
import { startDemoSession } from "../session-events";

test("sesi demo memakai batas waktu dan meneruskan penolakan server tanpa mengulang POST", async () => {
  const original = globalThis.fetch;
  const attempts: RequestInit[] = [];
  try {
    globalThis.fetch = async (_, init = {}) => {
      attempts.push(init);
      return Response.json({ error: "Kode akses salah." }, { status: 403 });
    };
    const result = await startDemoSession("admin", "kode-uji");
    expect(result.error).toBe("Kode akses salah.");
    expect(result.user).toBeUndefined();
    expect(attempts.length).toBe(1);
    expect(attempts[0]?.signal instanceof AbortSignal).toBe(true);
    expect(attempts[0]?.method).toBe("POST");
    expect(JSON.parse(String(attempts[0]?.body))).toEqual({ role: "admin", accessCode: "kode-uji" });
  } finally {
    globalThis.fetch = original;
  }
});
