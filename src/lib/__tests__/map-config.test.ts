import { describe, expect, test } from "bun:test";
import { distanceMeters } from "@/lib/geo";
import {
  BASEMAP_LAYER_IDS,
  buildJejakMapStyle,
  computeBoundsFromCoords,
  createEmptyFeatureCollection,
  createGeodesicCircleGeoJson,
  getPinFillHex,
  MAPLIBRE_WORKER_URL,
} from "@/lib/map-config";

describe("map-config basemap styles", () => {
  test("MAPLIBRE_WORKER_URL points to local worker script", () => {
    expect(MAPLIBRE_WORKER_URL).toBe("/maplibre-gl-worker.js");
  });

  test("buildJejakMapStyle('peta') sets peta visible and satellite layers hidden without carto tiles", () => {
    const style = buildJejakMapStyle("peta");
    expect(style.version).toBe(8);
    expect(style.sources["osm-standard"]).toBeDefined();
    expect(style.sources["esri-imagery"]).toBeDefined();
    expect(style.sources["esri-labels"]).toBeDefined();
    expect(JSON.stringify(style)).not.toContain("cartocdn");

    const petaLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.peta,
    );
    const satelitLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.satelit,
    );
    const labelsLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.satelitLabels,
    );

    expect(petaLayer?.layout?.visibility).toBe("visible");
    expect(satelitLayer?.layout?.visibility).toBe("none");
    expect(labelsLayer?.layout?.visibility).toBe("none");
  });

  test("buildJejakMapStyle('satelit') sets satellite and label layers visible and peta hidden without carto tiles", () => {
    const style = buildJejakMapStyle("satelit");
    expect(style.sources["osm-standard"]).toBeDefined();
    expect(style.sources["esri-imagery"]).toBeDefined();
    expect(style.sources["esri-labels"]).toBeDefined();
    expect(JSON.stringify(style)).not.toContain("cartocdn");

    const petaLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.peta,
    );
    const satelitLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.satelit,
    );
    const labelsLayer = style.layers.find(
      (layer) => layer.id === BASEMAP_LAYER_IDS.satelitLabels,
    );

    expect(petaLayer?.layout?.visibility).toBe("none");
    expect(satelitLayer?.layout?.visibility).toBe("visible");
    expect(labelsLayer?.layout?.visibility).toBe("visible");
  });
});

describe("createGeodesicCircleGeoJson", () => {
  test("produces 65 closed coordinates with all vertices 48-52m from center", () => {
    const centerLat = -7.0512;
    const centerLng = 110.4381;
    const feature = createGeodesicCircleGeoJson(centerLat, centerLng, 50);

    expect(feature.type).toBe("Feature");
    expect(feature.geometry.type).toBe("Polygon");

    const ring = feature.geometry.coordinates[0];
    expect(ring).toBeDefined();
    if (!ring) return;

    expect(ring.length).toBe(65);
    const first = ring[0];
    const last = ring[64];
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    expect(first).toBe(last);
    expect(first?.[0]).toBe(last?.[0]);
    expect(first?.[1]).toBe(last?.[1]);

    for (const coord of ring) {
      const [lng, lat] = coord;
      const dist = distanceMeters(centerLat, centerLng, lat, lng);
      expect(dist).toBeGreaterThanOrEqual(48);
      expect(dist).toBeLessThanOrEqual(52);
    }
  });

  test("createEmptyFeatureCollection returns empty FeatureCollection", () => {
    const empty = createEmptyFeatureCollection();
    expect(empty.type).toBe("FeatureCollection");
    expect(empty.features.length).toBe(0);
  });
});

describe("computeBoundsFromCoords", () => {
  test("returns null for empty array", () => {
    expect(computeBoundsFromCoords([])).toBeNull();
  });

  test("pads single point by at least 0.0012 degrees around center", () => {
    const bounds = computeBoundsFromCoords([{ lat: -7.0512, lng: 110.4381 }]);
    expect(bounds).not.toBeNull();
    if (!bounds) return;

    const [[minLng, minLat], [maxLng, maxLat]] = bounds;
    expect(Math.abs(minLng - (110.4381 - 0.0012))).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(maxLng - (110.4381 + 0.0012))).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(minLat - (-7.0512 - 0.0012))).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(maxLat - (-7.0512 + 0.0012))).toBeLessThanOrEqual(1e-9);
  });

  test("computes exact min/max bounds for spread multi-point arrays", () => {
    const bounds = computeBoundsFromCoords([
      { lat: -7.05, lng: 110.43 },
      { lat: -7.06, lng: 110.45 },
      { lat: -7.055, lng: 110.44 },
    ]);
    expect(bounds).not.toBeNull();
    if (!bounds) return;

    const [[minLng, minLat], [maxLng, maxLat]] = bounds;
    expect(minLng).toBe(110.43);
    expect(minLat).toBe(-7.06);
    expect(maxLng).toBe(110.45);
    expect(maxLat).toBe(-7.05);
  });
});

describe("getPinFillHex", () => {
  test("maps all badge kinds to JejakDana hex colors", () => {
    expect(getPinFillHex("terverifikasi_lokasi")).toBe("#256B28");
    expect(getPinFillHex("perlu_dicek")).toBe("#D97706");
    expect(getPinFillHex("perlu_tindak_lanjut")).toBe("#B82323");
    expect(getPinFillHex("belum_ada_bukti")).toBe("#475569");
  });
});
