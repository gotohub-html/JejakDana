import { NextResponse } from "next/server";
import { z } from "zod";
import { askAISubs, enabledAI } from "@/lib/aisubs";
import { category, noteWarning, projectVersion } from "@/lib/ai-text";
import { requireVerifiedSession } from "@/lib/auth";
import { consumeDeviceUploadQuota, attachDeviceCookie } from "@/lib/rate-limit";
import { getProjectSnapshot } from "@/lib/store";

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), consent: z.literal(true), note: z.string().trim().min(10).max(280) }).strict(),
  z.object({ kind: z.enum(["draft", "explain"]), consent: z.literal(true) }).strict(),
]);

export async function POST(request: Request, context: { params: Promise<{code:string}> }) {
  const fail = (status: number) => NextResponse.json({ error: "Bantuan AI tidak tersedia." }, { status });
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json") ||
        request.headers.get("sec-fetch-site") === "cross-site" || Number(request.headers.get("content-length")) > 4096) return fail(400);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400);
    const data = parsed.data;
    if (!enabledAI(data.kind)) return fail(503);
    if (data.kind === "note") {
      const session = await requireVerifiedSession();
      if (!session.ok) return fail(session.status);
      if (!["warga","warga_baru"].includes(session.user.role)) return fail(403);
      if (noteWarning(data.note)) return fail(422);
    }
    const quota = await consumeDeviceUploadQuota({ request, endpoint: "ai", maxPerHour: 10 });
    const reply = (response: NextResponse) => attachDeviceCookie(response, request, quota.newCookieId);
    if (!quota.allowed) return reply(fail(quota.unavailable ? 503 : 429));
    const { code } = await context.params;
    const project = await getProjectSnapshot(code, { fresh: true });
    if (!project) return reply(fail(404));
    const text = await askAISubs(data.kind, data.kind === "note" ? data.note : category(project));
    if (!text) return reply(fail(422));
    return reply(NextResponse.json({ text, version: projectVersion(project) },
      { headers: { "Cache-Control": "private, no-store" } }));
  } catch {
    return fail(503);
  }
}
