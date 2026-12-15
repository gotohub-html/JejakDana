import { expect, test } from "bun:test";
import { currentProjectSection } from "../project-navigation";

test("penanda mengikuti posisi fragment pada ponsel dan desktop", () => {
  for (const anchor of [128, 144, 160, 208, 224]) {
    const sections = [
      { id: "bukti-foto", top: -1000, bottom: -400 },
      { id: "pencairan-progres", top: -370, bottom: anchor - 40 },
      { id: "tindak-lanjut", top: anchor + 0.5, bottom: anchor + 400 },
      { id: "hak-jawab", top: anchor + 440, bottom: anchor + 720 },
    ];
    expect(currentProjectSection(sections, anchor, false, "tindak-lanjut")).toBe("tindak-lanjut");
    expect(currentProjectSection(sections, anchor, false, "pencairan-progres")).toBe("tindak-lanjut");
    expect(currentProjectSection(sections, anchor, false, "")).toBe("tindak-lanjut");
  }
});

test("kolom peta dan pencairan sejajar mengikuti tautan yang dipilih", () => {
  const columns = [
    { id: "pencairan-progres", top: 160, bottom: 610 },
    { id: "peta-anomali", top: 160, bottom: 760 },
  ];
  expect(currentProjectSection(columns, 160, false, "peta-anomali")).toBe("peta-anomali");
  expect(currentProjectSection(columns, 160, false, "pencairan-progres")).toBe("pencairan-progres");
  expect(currentProjectSection(columns, 160, false, "")).toBe("pencairan-progres");
});

test("bagian terakhir tetap dapat dipilih saat gulir berhenti di akhir halaman", () => {
  const sections = [
    { id: "hak-jawab", top: 110, bottom: 245 },
    { id: "verifikasi-warga", top: 285, bottom: 520 },
    { id: "peta-anomali", top: 560, bottom: 670 },
  ];
  expect(currentProjectSection(sections, 144, true, "verifikasi-warga")).toBe("verifikasi-warga");
  expect(currentProjectSection(sections, 144, true, "")).toBe("peta-anomali");
});
