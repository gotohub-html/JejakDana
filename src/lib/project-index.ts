import type { BadgeKind, ComputedProject, VillageFieldKey } from "./types";

export function projectSummary(p: ComputedProject) {
  const { code, title, locationLabel, field, fiscalYear, badge, budgetMillion,
    disbursedPct, latestProgressPct, gapPoints, openFindingCount,
    mapX, mapY, lat, lng, heroImage, latestPhoto } = p;
  return { code, title, locationLabel, field, fiscalYear, badge, budgetMillion,
    disbursedPct, latestProgressPct, gapPoints, openFindingCount,
    mapX, mapY, lat, lng, heroImage,
    latestPhoto: latestPhoto && { photoUrl: latestPhoto.photoUrl,
      capturedAtLabel: latestPhoto.capturedAtLabel, distanceM: latestPhoto.distanceM },
    signals: p.anomalies.filter(a => a.kind === "titik_ganda" || a.kind === "harga_satuan_tinggi"),
  };
}

export type ProjectSummary = ReturnType<typeof projectSummary>;
export type Filters = {
  year: number | "semua";
  field: VillageFieldKey | "semua";
  status: BadgeKind | "semua";
  query: string;
};

export function filterProjects(projects: readonly ProjectSummary[], filters: Filters) {
  const q = filters.query.trim().toLocaleLowerCase("id");
  return projects.filter(p =>
    (filters.year === "semua" || filters.year === p.fiscalYear) &&
    (filters.field === "semua" || filters.field === p.field) &&
    (filters.status === "semua" || filters.status === p.badge) &&
    [p.code, p.title, p.locationLabel, p.fiscalYear].join(" ").toLocaleLowerCase("id").includes(q)
  );
}

export function allocationWidth(share: number, maximum: number) {
  return maximum > 0 ? Math.max(0, Math.min(100, 100 * share / maximum)) : 0;
}
