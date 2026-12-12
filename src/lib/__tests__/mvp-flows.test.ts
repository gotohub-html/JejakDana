import { describe, expect, test } from "bun:test";
import { formatFieldWatermarkText } from "../camera";

describe("formatFieldWatermarkText (F10 & F12 watermark privacy)", () => {
  test("official progress watermark includes project code, coordinates (5 decimals), distance, and timestamp", () => {
    const text = formatFieldWatermarkText({
      projectCode: "CM-01",
      distanceLabel: "14 m",
      coordinates: { lat: -7.051234, lng: 110.438129 },
      timestampLabel: "11/12/2026, 14.30.00",
    });

    expect(text).toBe(
      "JejakDana | CM-01 | -7.05123, 110.43813 (14 m) | 11/12/2026, 14.30.00",
    );
    expect(text).toContain("CM-01");
    expect(text).toContain("-7.05123");
    expect(text).toContain("110.43813");
    expect(text).toContain("14 m");
    expect(text).toContain("11/12/2026, 14.30.00");
  });

  test("citizen verification watermark omits raw GPS coordinates to protect privacy", () => {
    const text = formatFieldWatermarkText({
      projectCode: "CM-01",
      distanceLabel: "18 m",
      timestampLabel: "11/12/2026, 14.35.00",
    });

    expect(text).toBe("JejakDana | CM-01 | 18 m | 11/12/2026, 14.35.00");
    expect(text).toContain("CM-01");
    expect(text).toContain("18 m");
    expect(text).toContain("11/12/2026, 14.35.00");
    expect(/-?\d+\.\d{4,}/.test(text)).toBe(false);
  });

  test("generates a default timestamp label when timestampLabel is omitted", () => {
    const text = formatFieldWatermarkText({
      projectCode: "CM-04",
      distanceLabel: "22 m",
      coordinates: { lat: -6.999999, lng: 110.123456 },
    });

    const parts = text.split(" | ");
    expect(parts.length).toBe(4);
    expect(parts[0]).toBe("JejakDana");
    expect(parts[1]).toBe("CM-04");
    expect(parts[2]).toBe("-7.00000, 110.12346 (22 m)");
    expect((parts[3] ?? "").trim().length).toBeGreaterThanOrEqual(1);
  });
});
