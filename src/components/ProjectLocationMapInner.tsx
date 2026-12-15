"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { offsetCoordinatesMeters } from "@/lib/geo";
import type { RoutePoint } from "@/lib/types";
import { Minus, Plus } from "lucide-react";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  BASEMAP_LAYER_IDS,
  buildJejakMapStyle,
  computeBoundsFromCoords,
  createEmptyFeatureCollection,
  createGeodesicCircleGeoJson,
  createSinglePointPinElement,
  type GeoJsonFeatureCollection,
  type GeoJsonPolygonFeature,
  MAPLIBRE_WORKER_URL,
  type MapBasemapMode,
} from "@/lib/map-config";

export interface ProjectLocationUserPoint {
  readonly lat: number;
  readonly lng: number;
  readonly label: string;
  readonly colorHex: string;
  readonly accuracyRadiusM?: number;
}

export interface ProjectLocationMapProps {
  readonly route?: readonly RoutePoint[];
  readonly projectLat: number;
  readonly projectLng: number;
  readonly projectCode: string;
  readonly projectTitle: string;
  readonly pinColorHex?: string;
  readonly radiusM?: number;
  readonly userPoint?: ProjectLocationUserPoint | null;
  readonly heightClass?: string;
  readonly showBasemapToggle?: boolean;
  readonly interactive?: boolean;
}

const GEOFENCE_SOURCE_ID = "project-geofence-circle";
const USER_ACCURACY_SOURCE_ID = "user-accuracy-circle";

function toGeoJsonFeature(
  feature: GeoJsonPolygonFeature,
): GeoJSON.Feature<GeoJSON.Polygon> {
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: feature.geometry.coordinates.map((ring) =>
        ring.map(([lng, lat]) => [lng, lat]),
      ),
    },
  };
}

function toGeoJsonFeatureCollection(
  collection: GeoJsonFeatureCollection,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: "FeatureCollection",
    features: collection.features.map(toGeoJsonFeature),
  };
}

function routeOverlay(route: readonly RoutePoint[], radius: number): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [{
    type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route.map(p => [p.lng, p.lat]) },
  }];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!, b = route[i]!;
    const angle = Math.atan2(b.lat - a.lat, (b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180));
    const ring: number[][] = [];
    for (const [center, start] of [[b, angle - Math.PI / 2], [a, angle + Math.PI / 2]] as const) {
      for (let j = 0; j <= 20; j++) {
        const dir = start + Math.PI * j / 20;
        const p = offsetCoordinatesMeters(center.lat, center.lng, radius * Math.sin(dir), radius * Math.cos(dir));
        ring.push([p.lng, p.lat]);
      }
    }
    ring.push(ring[0]!);
    features.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } });
  }
  return { type: "FeatureCollection", features };
}

function supportsWebGl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

function applyBasemapVisibility(
  map: MapLibreMap,
  mode: MapBasemapMode,
): void {
  const petaVis = mode === "peta" ? "visible" : "none";
  const satelitVis = mode === "satelit" ? "visible" : "none";

  if (map.getLayer(BASEMAP_LAYER_IDS.peta)) {
    map.setLayoutProperty(BASEMAP_LAYER_IDS.peta, "visibility", petaVis);
  }
  if (map.getLayer(BASEMAP_LAYER_IDS.satelit)) {
    map.setLayoutProperty(BASEMAP_LAYER_IDS.satelit, "visibility", satelitVis);
  }
  if (map.getLayer(BASEMAP_LAYER_IDS.satelitLabels)) {
    map.setLayoutProperty(
      BASEMAP_LAYER_IDS.satelitLabels,
      "visibility",
      satelitVis,
    );
  }
}

export default function ProjectLocationMapInner({
  route,
  projectLat,
  projectLng,
  projectCode,
  projectTitle,
  pinColorHex = "#0B1F3B",
  radiusM = 50,
  userPoint = null,
  showBasemapToggle = true,
  interactive = true,
}: ProjectLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import("maplibre-gl") | null>(null);
  const mapLoadedRef = useRef<boolean>(false);
  const projectMarkerRef = useRef<Marker | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);

  const [basemap, setBasemap] = useState<MapBasemapMode>("peta");
  const [fallbackStatic, setFallbackStatic] = useState<boolean>(false);
  const [tileError, setTileError] = useState<boolean>(false);

  const basemapRef = useRef<MapBasemapMode>(basemap);
  basemapRef.current = basemap;

  const latestPropsRef = useRef({
    route,
    projectLat,
    projectLng,
    projectCode,
    pinColorHex,
    radiusM,
    userPoint,
  });
  latestPropsRef.current = {
    route,
    projectLat,
    projectLng,
    projectCode,
    pinColorHex,
    radiusM,
    userPoint,
  };

  function syncOverlaysAndCamera(
    map: MapLibreMap,
    maplibregl: typeof import("maplibre-gl"),
    animateCamera: boolean,
  ): void {
    const current = latestPropsRef.current;

    const geofenceSource = map.getSource(GEOFENCE_SOURCE_ID) as
      | GeoJSONSource
      | undefined;
    if (geofenceSource) {
      geofenceSource.setData(
        current.route?.length ? routeOverlay(current.route, current.radiusM) : toGeoJsonFeature(
          createGeodesicCircleGeoJson(
            current.projectLat,
            current.projectLng,
            current.radiusM,
          ),
        ),
      );
    }

    const accuracySource = map.getSource(USER_ACCURACY_SOURCE_ID) as
      | GeoJSONSource
      | undefined;
    if (accuracySource) {
      if (
        current.userPoint &&
        current.userPoint.accuracyRadiusM !== undefined &&
        current.userPoint.accuracyRadiusM > 0
      ) {
        accuracySource.setData(
          toGeoJsonFeature(
            createGeodesicCircleGeoJson(
              current.userPoint.lat,
              current.userPoint.lng,
              current.userPoint.accuracyRadiusM,
            ),
          ),
        );
      } else {
        accuracySource.setData(
          toGeoJsonFeatureCollection(createEmptyFeatureCollection()),
        );
      }
    }

    if (projectMarkerRef.current) {
      projectMarkerRef.current.remove();
      projectMarkerRef.current = null;
    }

    const projectEl = createSinglePointPinElement({
      kind: "project",
      label: current.projectCode,
      colorHex: current.pinColorHex,
    });
    projectMarkerRef.current = new maplibregl.Marker({
      element: projectEl,
      anchor: "bottom",
      offset: [0, 20],
    })
      .setLngLat([current.projectLng, current.projectLat])
      .addTo(map);

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (current.userPoint) {
      const userEl = createSinglePointPinElement({
        kind: "user",
        label: current.userPoint.label,
        colorHex: current.userPoint.colorHex,
      });
      userMarkerRef.current = new maplibregl.Marker({
        element: userEl,
        anchor: "top",
        offset: [0, -8],
      })
        .setLngLat([current.userPoint.lng, current.userPoint.lat])
        .addTo(map);
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = !animateCamera || prefersReducedMotion ? 0 : 350;

    if (current.userPoint || current.route?.length) {
      const bounds = computeBoundsFromCoords([
        { lat: current.projectLat, lng: current.projectLng },
        ...(current.route ?? []),
        ...(current.userPoint ? [current.userPoint] : []),
      ]);
      if (bounds) {
        map.fitBounds(bounds, {
          padding: 52,
          maxZoom: 17.2,
          duration,
        });
      }
    } else if (animateCamera) {
      map.easeTo({
        center: [current.projectLng, current.projectLat],
        zoom: 16.6,
        duration,
      });
    } else {
      map.jumpTo({
        center: [current.projectLng, current.projectLat],
        zoom: 16.6,
      });
    }
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    if (!supportsWebGl()) {
      setFallbackStatic(true);
      return;
    }

    let cancelled = false;
    let mapInstance: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      try {
        const maplibregl = await import("maplibre-gl");
        if (cancelled || !container) {
          return;
        }
        maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL);
        maplibreRef.current = maplibregl;

        const initial = latestPropsRef.current;
        const map = new maplibregl.Map({
          container,
          style: buildJejakMapStyle(basemapRef.current),
          center: [initial.projectLng, initial.projectLat],
          zoom: 16.6,
          scrollZoom: false,
          interactive,
          attributionControl: false,
        });

        mapInstance = map;
        mapRef.current = map;

        const handleContextLost = () => {
          if (!cancelled) {
            setFallbackStatic(true);
          }
        };
        map.getCanvas().addEventListener("webglcontextlost", handleContextLost);

        map.on("error", () => {
          if (!cancelled) {
            setTileError(true);
          }
        });

        map.on("sourcedata", (event) => {
          if (
            !cancelled &&
            event.isSourceLoaded &&
            (event.sourceId === "osm-standard" ||
              event.sourceId === "esri-imagery")
          ) {
            setTileError(false);
          }
        });

        map.on("load", () => {
          if (cancelled) {
            return;
          }
          mapLoadedRef.current = true;
          applyBasemapVisibility(map, basemapRef.current);

          const latest = latestPropsRef.current;
          if (!map.getSource(GEOFENCE_SOURCE_ID)) {
            map.addSource(GEOFENCE_SOURCE_ID, {
              type: "geojson",
              data: toGeoJsonFeature(
                createGeodesicCircleGeoJson(
                  latest.projectLat,
                  latest.projectLng,
                  latest.radiusM,
                ),
              ),
            });
          }

          if (!map.getLayer("project-geofence-fill")) {
            map.addLayer({
              id: "project-geofence-fill",
              type: "fill",
              source: GEOFENCE_SOURCE_ID,
              paint: {
                "fill-color": "#256B28",
                "fill-opacity": 0.14,
              },
            });
          }

          if (!map.getLayer("project-geofence-stroke")) {
            map.addLayer({
              id: "project-geofence-stroke",
              type: "line",
              source: GEOFENCE_SOURCE_ID,
              paint: {
                "line-color": "#256B28",
                "line-width": 2,
                "line-dasharray": [3, 2],
                "line-opacity": 0.9,
              },
            });
          }

          if (!map.getLayer("route-centerline")) {
            map.addLayer({
              id: "route-centerline", type: "line", source: GEOFENCE_SOURCE_ID,
              filter: ["==", "$type", "LineString"],
              paint: { "line-width": 4, "line-color": "#256B28" },
            });
          }

          if (!map.getSource(USER_ACCURACY_SOURCE_ID)) {
            map.addSource(USER_ACCURACY_SOURCE_ID, {
              type: "geojson",
              data:
                latest.userPoint &&
                latest.userPoint.accuracyRadiusM !== undefined &&
                latest.userPoint.accuracyRadiusM > 0
                  ? toGeoJsonFeature(
                      createGeodesicCircleGeoJson(
                        latest.userPoint.lat,
                        latest.userPoint.lng,
                        latest.userPoint.accuracyRadiusM,
                      ),
                    )
                  : toGeoJsonFeatureCollection(createEmptyFeatureCollection()),
            });
          }

          if (!map.getLayer("user-accuracy-fill")) {
            map.addLayer({
              id: "user-accuracy-fill",
              type: "fill",
              source: USER_ACCURACY_SOURCE_ID,
              paint: {
                "fill-color": "#D97706",
                "fill-opacity": 0.15,
              },
            });
          }

          if (!map.getLayer("user-accuracy-stroke")) {
            map.addLayer({
              id: "user-accuracy-stroke",
              type: "line",
              source: USER_ACCURACY_SOURCE_ID,
              paint: {
                "line-color": "#D97706",
                "line-width": 1.5,
                "line-dasharray": [2, 2],
                "line-opacity": 0.85,
              },
            });
          }

          syncOverlaysAndCamera(map, maplibregl, false);
        });

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => {
            map.resize();
          });
          resizeObserver.observe(container);
        }
      } catch {
        if (!cancelled) {
          setFallbackStatic(true);
        }
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      mapLoadedRef.current = false;
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (projectMarkerRef.current) {
        projectMarkerRef.current.remove();
        projectMarkerRef.current = null;
      }
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
      mapRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer(BASEMAP_LAYER_IDS.peta)) {
      return;
    }
    applyBasemapVisibility(map, basemap);
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !mapLoadedRef.current) {
      return;
    }
    syncOverlaysAndCamera(map, maplibregl, true);
  }, [
    route,
    projectLat,
    projectLng,
    projectCode,
    pinColorHex,
    radiusM,
    userPoint?.lat,
    userPoint?.lng,
    userPoint?.label,
    userPoint?.colorHex,
    userPoint?.accuracyRadiusM,
  ]);

  function handleZoomIn() {
    const map = mapRef.current;
    if (!map) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.zoomIn({ duration: prefersReducedMotion ? 0 : 200 });
  }

  function handleZoomOut() {
    const map = mapRef.current;
    if (!map) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.zoomOut({ duration: prefersReducedMotion ? 0 : 200 });
  }

  if (fallbackStatic && route?.length) return <p className="p-4 text-sm text-muted">Peta ruas tidak tersedia. Jarak tetap dihitung dari bagian jalan terdekat.</p>;
  if (fallbackStatic) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-map-base">
        <img
          src="/images/map-village.webp"
          alt={`Peta lokasi proyek ${projectTitle}`}
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-navy/15"
        />
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-dashed border-field-green-dark bg-field-green-dark/15"
        />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="flex flex-col items-center">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-sm"
              style={{ backgroundColor: pinColorHex }}
            >
              P
            </span>
            <span className="mt-1 whitespace-nowrap rounded bg-navy px-2 py-0.5 text-xs font-bold leading-none text-white shadow-sm tabular">
              {projectCode} (radius {radiusM} m)
            </span>
          </div>
        </div>
        {userPoint ? (
          <div className="absolute right-4 top-4">
            <div className="flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-navy shadow-sm tabular">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: userPoint.colorHex }}
              />
              <span>{userPoint.label}</span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="region"
      className="relative h-full w-full overflow-hidden bg-map-base"
      aria-label={`Peta interaktif lokasi proyek ${projectTitle}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {showBasemapToggle ? (
        <div
          role="group"
          aria-label="Pilih tampilan peta"
          className="jejak-glass-dock absolute left-3 top-3 z-10 inline-flex items-center rounded-full p-1"
        >
          <button
            type="button"
            aria-pressed={basemap === "peta"}
            onClick={() => setBasemap("peta")}
            className={`min-h-11 rounded-full px-3 text-xs font-semibold transition-colors ${
              basemap === "peta"
                ? "bg-navy text-white"
                : "text-navy hover:bg-white/70"
            }`}
          >
            Peta
          </button>
          <button
            type="button"
            aria-pressed={basemap === "satelit"}
            onClick={() => setBasemap("satelit")}
            className={`min-h-11 rounded-full px-3 text-xs font-semibold transition-colors ${
              basemap === "satelit"
                ? "bg-navy text-white"
                : "text-navy hover:bg-white/70"
            }`}
          >
            Satelit
          </button>
        </div>
      ) : null}

      {interactive ? (
        <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Perbesar peta"
            onClick={handleZoomIn}
            className="jejak-glass-dock flex min-h-11 min-w-11 items-center justify-center rounded-full text-navy transition-colors hover:bg-white"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Perkecil peta"
            onClick={handleZoomOut}
            className="jejak-glass-dock flex min-h-11 min-w-11 items-center justify-center rounded-full text-navy transition-colors hover:bg-white"
          >
            <Minus size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {tileError ? (
        <div
          role="status"
          className="absolute bottom-16 left-3 right-3 z-10 rounded-xl border border-status-amber-border bg-status-amber-bg px-3.5 py-2 text-xs font-semibold text-status-amber shadow-sm sm:right-auto sm:max-w-sm"
        >
          Peta dasar gagal dimuat. Pin dan daftar proyek tetap bisa dipakai.
        </div>
      ) : null}

      <div className="jejak-glass-dock absolute bottom-3 left-3 z-10 flex items-center rounded-full px-3 py-0 text-xs font-medium text-navy/85">
        {basemap === "satelit" ? (
          <a
            href="https://www.esri.com/en-us/legal/overview"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center px-1 underline-offset-2 hover:text-navy hover:underline"
          >
            Citra © Esri, Earthstar Geographics
          </a>
        ) : (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center px-1 underline-offset-2 hover:text-navy hover:underline"
          >
            © OpenStreetMap contributors
          </a>
        )}
      </div>
    </div>
  );
}
