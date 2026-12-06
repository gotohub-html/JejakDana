import { describe, expect, test } from "bun:test";
import { computeProjectSummary } from "../anomaly";
import { SEED_PROJECTS } from "../seed-data";
import { computeAccountAgeDays, sanitizeComputedProject } from "../store";
import { parseImageDataUrl, uploadEvidencePhoto } from "../supabase/storage";

describe("Supabase storage & privacy helper rules", () => {
  test("parseImageDataUrl extracts JPEG/PNG/WebP buffers and rejects invalid strings", () => {
    const jpeg = parseImageDataUrl("data:image/jpeg;base64,SGVsbG8=");
    expect(jpeg).not.toBeNull();
    expect(jpeg?.contentType).toBe("image/jpeg");
    expect(jpeg?.extension).toBe("jpg");
    expect(jpeg?.buffer.toString("utf8")).toBe("Hello");

    const png = parseImageDataUrl("data:image/png;base64,iVBORw0KGgo=");
    expect(png).not.toBeNull();
    expect(png?.contentType).toBe("image/png");
    expect(png?.extension).toBe("png");

    expect(parseImageDataUrl("not-a-data-url")).toBeNull();
    expect(parseImageDataUrl("data:text/plain;base64,SGVsbG8=")).toBeNull();
  });

  test("uploadEvidencePhoto passes through static seed and external URLs safely", async () => {
    const staticRes = await uploadEvidencePhoto({
      input: "/images/road-concrete.png",
      folder: "progress",
      projectCode: "CM-01",
    });
    expect(staticRes.publicUrl).toBe("/images/road-concrete.png");
    expect(staticRes.storagePath).toBeNull();

    const externalRes = await uploadEvidencePhoto({
      input: "https://example.supabase.co/storage/v1/object/public/evidence-photos/a.jpg",
      folder: "verifications",
      projectCode: "CM-01",
    });
    expect(externalRes.publicUrl).toBe(
      "https://example.supabase.co/storage/v1/object/public/evidence-photos/a.jpg",
    );
    expect(externalRes.storagePath).toBeNull();
  });

  test("sanitizeComputedProject strips private verifications and filters hidden rows for public view", () => {
    const cm01Raw = SEED_PROJECTS.find((p) => p.code === "CM-01");
    expect(cm01Raw).toBeDefined();
    const computed = computeProjectSummary(cm01Raw!, SEED_PROJECTS);

    const publicSafe = sanitizeComputedProject(computed, { includeHidden: false });
    expect(publicSafe.verifications.length).toBe(0);
    expect(publicSafe.publicVerifications.length).toBe(4);
    for (const item of publicSafe.publicVerifications) {
      expect(item.moderation).toBe("terbit");
      expect("userId" in item).toBe(false);
    }

    const adminSafe = sanitizeComputedProject(computed, { includeHidden: true });
    expect(adminSafe.verifications.length).toBe(0);
    expect(adminSafe.publicVerifications.length).toBe(5);
  });

  test("computeAccountAgeDays calculates whole days and clamps future/invalid dates to 0", () => {
    const nowMs = Date.UTC(2026, 11, 5, 12, 0, 0);
    const tenDaysAgo = new Date(nowMs - 10 * 86_400_000).toISOString();
    const future = new Date(nowMs + 2 * 86_400_000).toISOString();

    expect(computeAccountAgeDays(tenDaysAgo, nowMs)).toBe(10);
    expect(computeAccountAgeDays(future, nowMs)).toBe(0);
    expect(computeAccountAgeDays("invalid-date", nowMs)).toBe(0);
  });
});
