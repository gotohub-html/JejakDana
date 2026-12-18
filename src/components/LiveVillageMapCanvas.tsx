"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  BASEMAP_LAYER_IDS,
  buildJejakMapStyle,
  computeBoundsFromCoords,
  createEmptyFeatureCollection,
  createGeodesicCircleGeoJson,
  createProjectPinElement,
  type GeoJsonFeatureCollection,
  type GeoJsonPolygonFeature,
  getPinFillHex,
  MAPLIBRE_WORKER_URL,
  type MapBasemapMode,
} from "@/lib/map-config";
import { GEOFENCE_RADIUS_M } from "@/lib/types";
import type { ProjectSummary } from "@/lib/project-index";

export interface LiveVillageMapCanvasProps {
  readonly projects: readonly ProjectSummary[];
  readonly selected: ProjectSummary | null;
  readonly onSelectCode: (code: string | null) => void;
  readonly eagerMap?: boolean;
  readonly isFullscreen?: boolean;
  readonly zoomControlBottomClass?: string;
  readonly onWebGLFallback?: () => void;
}

const DEFAULT_VILLAGE_CENTER: [number, number] = [110.4381, -7.0512];
// Sisakan ruang untuk pilihan peta, tinggi pin, dan atribusi di tepi bawah.
const INITIAL_FIT_PADDING = { top: 118, bottom: 82, left: 36, right: 62 };
const GEOFENCE_OUTER_RADIUS_M = 120;
const INNER_SOURCE_ID = "selected-geofence-inner";
const OUTER_SOURCE_ID = "selected-geofence-outer";
const OUTER_LINE_LAYER_ID = "geofence-outer-line";
const INNER_FILL_LAYER_ID = "geofence-inner-fill";
const INNER_LINE_LAYER_ID = "geofence-inner-line";

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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

function applyBasemapVisibility(map: MapLibreMap, mode: MapBasemapMode) {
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

function ensureGeofenceSourcesAndLayers(map: MapLibreMap) {
  const emptyData = toGeoJsonFeatureCollection(createEmptyFeatureCollection());

  if (!map.getSource(INNER_SOURCE_ID)) {
    map.addSource(INNER_SOURCE_ID, {
      type: "geojson",
      data: emptyData,
    });
  }

  if (!map.getSource(OUTER_SOURCE_ID)) {
    map.addSource(OUTER_SOURCE_ID, {
      type: "geojson",
      data: emptyData,
    });
  }

  if (!map.getLayer(OUTER_LINE_LAYER_ID)) {
    map.addLayer({
      id: OUTER_LINE_LAYER_ID,
      type: "line",
      source: OUTER_SOURCE_ID,
      paint: {
        "line-color": "#0B1F3B",
        "line-opacity": 0.35,
        "line-width": 1.5,
        "line-dasharray": [4, 4],
      },
    });
  }

  if (!map.getLayer(INNER_FILL_LAYER_ID)) {
    map.addLayer({
      id: INNER_FILL_LAYER_ID,
      type: "fill",
      source: INNER_SOURCE_ID,
      paint: {
        "fill-color": "#256B28",
        "fill-opacity": 0.14,
      },
    });
  }

  if (!map.getLayer(INNER_LINE_LAYER_ID)) {
    map.addLayer({
      id: INNER_LINE_LAYER_ID,
      type: "line",
      source: INNER_SOURCE_ID,
      paint: {
        "line-color": "#256B28",
        "line-width": 2,
        "line-dasharray": [3, 2],
      },
    });
  }
}

function syncGeofenceData(
  map: MapLibreMap,
  selected: ProjectSummary | null,
) {
  const innerSource = map.getSource<GeoJSONSource>(INNER_SOURCE_ID);
  const outerSource = map.getSource<GeoJSONSource>(OUTER_SOURCE_ID);

  if (
    !innerSource ||
    innerSource.type !== "geojson" ||
    !outerSource ||
    outerSource.type !== "geojson"
  ) {
    return;
  }

  if (selected === null) {
    const emptyData = toGeoJsonFeatureCollection(
      createEmptyFeatureCollection(),
    );
    innerSource.setData(emptyData);
    outerSource.setData(emptyData);
    return;
  }

  const innerCircle = toGeoJsonFeature(
    createGeodesicCircleGeoJson(selected.lat, selected.lng, GEOFENCE_RADIUS_M),
  );
  const outerCircle = toGeoJsonFeature(
    createGeodesicCircleGeoJson(
      selected.lat,
      selected.lng,
      GEOFENCE_OUTER_RADIUS_M,
    ),
  );

  innerSource.setData(innerCircle);
  outerSource.setData(outerCircle);

  const fillHex = getPinFillHex(selected.badge);
  if (map.getLayer(INNER_FILL_LAYER_ID)) {
    map.setPaintProperty(INNER_FILL_LAYER_ID, "fill-color", fillHex);
  }
  if (map.getLayer(INNER_LINE_LAYER_ID)) {
    map.setPaintProperty(INNER_LINE_LAYER_ID, "line-color", fillHex);
  }
}

export function LiveVillageMapCanvas({
  projects,
  selected,
  onSelectCode,
  eagerMap = false,
  isFullscreen = false,
  zoomControlBottomClass = "bottom-4 right-4",
  onWebGLFallback,
}: LiveVillageMapCanvasProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLibreModuleRef = useRef<typeof import("maplibre-gl") | null>(null);
  const markersRef = useRef<Marker[]>([]);

  const [basemap, setBasemap] = useState<MapBasemapMode>("peta");
  const [isNearViewport, setIsNearViewport] = useState<boolean>(eagerMap);
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);
  const [isMoved, setIsMoved] = useState<boolean>(false);
  const movedRef = useRef(false);
  movedRef.current = isMoved;
  const [tileError, setTileError] = useState<boolean>(false);

  const shouldInitialize = eagerMap || isNearViewport;

  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const onSelectCodeRef = useRef(onSelectCode);
  onSelectCodeRef.current = onSelectCode;

  const onWebGLFallbackRef = useRef(onWebGLFallback);
  onWebGLFallbackRef.current = onWebGLFallback;

  const basemapRef = useRef<MapBasemapMode>(basemap);
  basemapRef.current = basemap;

  const pendingBasemapRef = useRef<MapBasemapMode | null>(null);

  const isFullscreenRef = useRef<boolean>(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  const hasFittedInitialBoundsRef = useRef<boolean>(false);
  const previousSelectedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (shouldInitialize) {
      return;
    }

    const rootEl = rootRef.current;
    if (!rootEl) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsNearViewport(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: "320px" },
    );

    observer.observe(rootEl);

    return () => {
      observer.disconnect();
    };
  }, [shouldInitialize]);

  useEffect(() => {
    if (!shouldInitialize) {
      return;
    }

    let cancelled = false;
    let localMap: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      const maplibregl = await import("maplibre-gl");
      if (cancelled || !mapContainerRef.current) {
        return;
      }

      maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL);
      mapLibreModuleRef.current = maplibregl;

      const initialBounds = computeBoundsFromCoords(projectsRef.current);
      let createdMap: MapLibreMap;
      try {
        createdMap = new maplibregl.Map({
          container: mapContainerRef.current,
          style: buildJejakMapStyle(basemapRef.current),
          ...(initialBounds
            ? {
                bounds: initialBounds,
                fitBoundsOptions: {
                  padding: INITIAL_FIT_PADDING,
                  maxZoom: 16,
                },
              }
            : {
                center: DEFAULT_VILLAGE_CENTER,
                zoom: 15,
              }),
          fadeDuration: 150,
          attributionControl: false,
          scrollZoom: isFullscreenRef.current,
          dragRotate: false,
          pitchWithRotate: false,
        });
      } catch {
        onWebGLFallbackRef.current?.();
        return;
      }

      localMap = createdMap;
      mapRef.current = createdMap;

      let didSetupStyle = false;
      const handleStyleReady = () => {
        if (cancelled || didSetupStyle) {
          return;
        }
        didSetupStyle = true;
        ensureGeofenceSourcesAndLayers(createdMap);
        syncGeofenceData(createdMap, selectedRef.current);

        const queuedBasemap = pendingBasemapRef.current;
        if (queuedBasemap !== null) {
          applyBasemapVisibility(createdMap, queuedBasemap);
          pendingBasemapRef.current = null;
        } else {
          applyBasemapVisibility(createdMap, basemapRef.current);
        }

        previousSelectedCodeRef.current = selectedRef.current?.code ?? null;
        hasFittedInitialBoundsRef.current = true;
        setMapLoaded(true);
      };

      createdMap.once("style.load", handleStyleReady);
      createdMap.once("load", handleStyleReady);

      createdMap.on("styledata", () => {
        if (cancelled) {
          return;
        }
        const queuedBasemap = pendingBasemapRef.current;
        if (queuedBasemap !== null && createdMap.isStyleLoaded()) {
          applyBasemapVisibility(createdMap, queuedBasemap);
          pendingBasemapRef.current = null;
        }
      });

      createdMap.on("dragend", (event) => {
        if (event.originalEvent) {
          setIsMoved(true);
        }
      });

      createdMap.on("zoomend", (event) => {
        if (event.originalEvent) {
          setIsMoved(true);
        }
      });

      createdMap.on("error", () => {
        if (!cancelled) {
          setTileError(true);
        }
      });

      createdMap.on("sourcedata", (event) => {
        if (
          !cancelled &&
          event.isSourceLoaded &&
          (event.sourceId === "osm-standard" ||
            event.sourceId === "esri-imagery")
        ) {
          setTileError(false);
        }
      });

      if (typeof ResizeObserver !== "undefined" && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          createdMap.resize();
          if (movedRef.current) return;
          const bounds = computeBoundsFromCoords(projectsRef.current);
          if (bounds) createdMap.fitBounds(bounds, { padding: INITIAL_FIT_PADDING, maxZoom: 16, duration: 0 });
        });
        resizeObserver.observe(mapContainerRef.current);
      }
    }

    void initMap().catch(() => {
      if (!cancelled) onWebGLFallbackRef.current?.();
    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      for (const marker of markersRef.current) {
        marker.remove();
      }
      markersRef.current = [];
      hasFittedInitialBoundsRef.current = false;
      setMapLoaded(false);
      if (localMap) {
        localMap.remove();
      }
      mapRef.current = null;
    };
  }, [shouldInitialize]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      return;
    }

    if (isFullscreen) {
      map.scrollZoom.enable();
    } else {
      map.scrollZoom.disable();
    }
  }, [isFullscreen, mapLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (map.getLayer(BASEMAP_LAYER_IDS.peta)) {
      applyBasemapVisibility(map, basemap);
      pendingBasemapRef.current = null;
    } else {
      pendingBasemapRef.current = basemap;
    }
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      return;
    }

    syncGeofenceData(map, selected);

    if (!hasFittedInitialBoundsRef.current) {
      return;
    }

    const nextCode = selected?.code ?? null;
    if (selected && nextCode !== previousSelectedCodeRef.current) {
      setIsMoved(true);
      map.easeTo({
        center: [selected.lng, selected.lat],
        zoom: Math.max(map.getZoom(), 15.8),
        duration: prefersReducedMotion() ? 0 : 450,
      });
    }
    previousSelectedCodeRef.current = nextCode;
  }, [selected, mapLoaded]);

  useEffect(() => {
    const pinFocused = markersRef.current.some(marker => marker.getElement() === document.activeElement);
    for (const marker of markersRef.current) {
      marker.remove();
    }
    markersRef.current = [];

    const map = mapRef.current;
    const maplibregl = mapLibreModuleRef.current;
    if (!map || !maplibregl || !mapLoaded) {
      return;
    }

    const nextMarkers: Marker[] = [];
    for (const project of projects) {
      const element = createProjectPinElement({
        project,
        isSelected: selected?.code === project.code,
        onSelect: () => onSelectCodeRef.current(project.code),
      });

      const marker = new maplibregl.Marker({
        element,
        anchor: "bottom",
      })
        .setLngLat([project.lng, project.lat])
        .addTo(map);

      nextMarkers.push(marker);
      if (pinFocused && selected?.code === project.code) element.focus({ preventScroll: true });
    }

    markersRef.current = nextMarkers;
  }, [projects, selected?.code, mapLoaded]);

  function handleZoomIn() {
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      return;
    }
    map.zoomIn({ duration: prefersReducedMotion() ? 0 : 220 });
    setIsMoved(true);
  }

  function handleZoomOut() {
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      return;
    }
    map.zoomOut({ duration: prefersReducedMotion() ? 0 : 220 });
    setIsMoved(true);
  }

  function handleResetView() {
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      return;
    }
    const bounds = computeBoundsFromCoords(projects);
    if (bounds) {
      map.fitBounds(bounds, {
        padding: INITIAL_FIT_PADDING,
        maxZoom: 16,
        duration: prefersReducedMotion() ? 0 : 400,
      });
    }
    setIsMoved(false);
  }

  return (
    <div
      ref={rootRef}
      className="relative h-full w-full overflow-hidden bg-map-base"
    >
      <div
        ref={mapContainerRef}
        role="region"
        aria-label="Peta interaktif proyek desa"
        className="absolute inset-0 h-full w-full"
      />

      {!mapLoaded ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-map-base text-xs font-medium text-muted">
          Memuat peta wilayah desa...
        </div>
      ) : null}

      <div
        role="group"
        aria-label="Pilih tampilan peta dasar"
        className="jejak-glass-dock absolute left-4 top-4 z-20 flex items-center gap-1 rounded-full p-1"
      >
        <button
          type="button"
          aria-pressed={basemap === "peta"}
          onClick={() => setBasemap("peta")}
          className={`min-h-11 rounded-full px-4 text-xs font-semibold transition-colors ${
            basemap === "peta"
              ? "bg-navy text-white shadow-sm"
              : "text-navy hover:bg-white/75"
          }`}
        >
          Peta
        </button>
        <button
          type="button"
          aria-pressed={basemap === "satelit"}
          onClick={() => setBasemap("satelit")}
          className={`min-h-11 rounded-full px-4 text-xs font-semibold transition-colors ${
            basemap === "satelit"
              ? "bg-navy text-white shadow-sm"
              : "text-navy hover:bg-white/75"
          }`}
        >
          Satelit
        </button>
      </div>

      <div
        className={`absolute z-20 flex flex-col items-end gap-1.5 ${zoomControlBottomClass}`}
      >
        <button
          type="button"
          aria-label="Perbesar peta"
          onClick={handleZoomIn}
          className="flex h-11 w-11 items-center justify-center rounded-full text-navy transition-colors jejak-glass-dock hover:bg-white"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Perkecil peta"
          onClick={handleZoomOut}
          className="flex h-11 w-11 items-center justify-center rounded-full text-navy transition-colors jejak-glass-dock hover:bg-white"
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        {isMoved ? (
          <button
            type="button"
            aria-label="Reset zoom dan posisi peta"
            onClick={handleResetView}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-navy transition-colors jejak-glass-dock hover:bg-white"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}
      </div>

      {tileError ? (
        <div
          role="status"
          className="bottom-16 left-4 right-4 sm:right-auto sm:max-w-sm z-20 absolute rounded-xl border border-status-amber-border bg-status-amber-bg px-3.5 py-2 text-xs font-semibold text-status-amber shadow-sm"
        >
          Peta dasar gagal dimuat. Pin dan daftar proyek tetap bisa dipakai.
        </div>
      ) : null}

      <div className="jejak-glass-dock absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-full px-3 py-0 text-xs font-medium text-navy/80">
        {basemap === "peta" ? (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center px-1 underline-offset-2 hover:text-navy hover:underline"
          >
            © OpenStreetMap contributors
          </a>
        ) : (
          <a
            href="https://www.esri.com/en-us/legal/overview"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center px-1 underline-offset-2 hover:text-navy hover:underline"
          >
            Citra © Esri, Earthstar Geographics
          </a>
        )}
      </div>
    </div>
  );
}
