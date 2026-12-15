import { describe, expect, test } from "bun:test";
import { buildLaporDraft, computeProjectSummary } from "../anomaly";
import { offsetCoordinatesMeters, projectGeofence } from "../geo";
import { allocationWidth, filterProjects, projectSummary, type Filters } from "../project-index";
import { SEED_PROJECTS, SEED_VILLAGE } from "../seed-data";

const projects = SEED_PROJECTS.map(p => computeProjectSummary(p, SEED_PROJECTS));
const index = projects.map(projectSummary);
const current: Filters = { year: SEED_VILLAGE.fiscalYear, field: "semua", status: "semua", query: "" };

describe("Daftar dan bukti proyek desa", () => {
  test("pencarian lintas tahun menemukan kode arsip", () => {
    const query = " cm-02 ";
    expect(filterProjects(index, { ...current, query }).length).toBe(0);
    const found = filterProjects(index, { ...current, query, year: "semua" });
    expect(found.length).toBe(1);
    expect(found[0]?.fiscalYear).toBe(2025);
  });

  test("pagu operasional tidak ikut menghitung realisasi proyek", () => {
    const rows = filterProjects(index, current);
    const total = rows.reduce((acc, p) => acc + p.budgetMillion, 0);
    const paid = projects.filter(p => p.fiscalYear === current.year).reduce((acc, p) => acc + p.disbursedMillion, 0);
    expect(rows.length).toBe(11);
    expect(total).toBe(2045);
    expect(SEED_VILLAGE.totalBudgetMillion - total).toBe(435);
    expect((paid * 100 / total).toFixed(1)).toBe("63.3");
    expect(filterProjects(index, { ...current, field: "pemerintahan" }).length).toBe(0);
  });

  test("pintasan tindak lanjut mengembalikan temuan dari semua bidang", () => {
    const rows = filterProjects(index, { ...current, status: "perlu_tindak_lanjut" });
    expect(rows.some(p => p.code === "CM-01")).toBe(true);
    expect(rows.every(p => p.badge === "perlu_tindak_lanjut")).toBe(true);
  });

  test("beranda mengirim pembanding tanpa riwayat atau foto warga", () => {
    const road = index.find(p => p.code === "CM-01")!;
    expect(road.disbursedPct).toBe(70);
    expect(road.latestProgressPct).toBe(30);
    expect(road.gapPoints).toBe(40);
    expect("publicVerifications" in road).toBe(false);
    expect("progressUpdates" in road).toBe(false);
    expect(index.find(p => p.code === "CM-07")?.latestProgressPct).toBeNull();
  });

  test("lebar batang memakai seluruh APBDes sebagai pembanding", () => {
    expect(allocationWidth(73.2)).toBe(73.2);
    expect(allocationWidth(17.5)).toBe(17.5);
    expect(allocationWidth(0)).toBe(0);
    expect(allocationWidth(101)).toBe(100);
    expect(allocationWidth(NaN)).toBe(0);
  });

  test("draf memisahkan riwayat lama dari bukti dua foto", () => {
    const road = projects.find(p => p.code === "CM-01")!;
    expect(buildLaporDraft(road, "https://example.test")).toContain("3 laporan lama memakai satu foto");
  });

  test("batas titik dan ruas memakai jarak sebelum pembulatan", () => {
    const start = { lat: 0, lng: 0 };
    const road = { ...start, route: [start, { lat: 0, lng: 0.001 }] };
    for (const meters of [49.7, 50.3]) {
      const point = offsetCoordinatesMeters(0, 0, meters, 0);
      for (const project of [start, road]) {
        const result = projectGeofence(point.lat, point.lng, project);
        expect(result.distanceM).toBe(50);
        expect(result.withinGeofence).toBe(meters < 50);
      }
    }
  });
});
