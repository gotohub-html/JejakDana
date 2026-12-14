import type { StyleSpecification } from "maplibre-gl";
import { assertNever, type BadgeKind, type ComputedProject } from "./types";

const EARTH_RADIUS_M = 6_371_000;
const SVG_NS = "http://www.w3.org/2000/svg";
const MIN_BOUNDS_SPAN_DEG = 0.001;
const MIN_BOUNDS_PAD_DEG = 0.0012;

export type MapBasemapMode = "peta" | "satelit";

export const MAPLIBRE_WORKER_URL = "/maplibre-gl-worker.js";

export const BASEMAP_LAYER_IDS = {
  peta: "layer-osm-standard",
  satelit: "layer-esri-imagery",
  satelitLabels: "layer-esri-labels",
} as const;

export interface GeoJsonPolygonFeature {
  readonly type: "Feature";
  readonly properties: Record<string, never>;
  readonly geometry: {
    readonly type: "Polygon";
    readonly coordinates: readonly (readonly (readonly [number, number])[])[];
  };
}

export interface GeoJsonFeatureCollection {
  readonly type: "FeatureCollection";
  readonly features: readonly GeoJsonPolygonFeature[];
}

export function buildJejakMapStyle(
  initialMode: MapBasemapMode = "peta",
): StyleSpecification {
  const petaVisibility = initialMode === "peta" ? "visible" : "none";
  const satelitVisibility = initialMode === "satelit" ? "visible" : "none";

  return {
    version: 8,
    sources: {
      "osm-standard": {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
      },
      "esri-imagery": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 18,
      },
      "esri-labels": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 18,
      },
    },
    layers: [
      {
        id: BASEMAP_LAYER_IDS.peta,
        type: "raster",
        source: "osm-standard",
        layout: {
          visibility: petaVisibility,
        },
      },
      {
        id: BASEMAP_LAYER_IDS.satelit,
        type: "raster",
        source: "esri-imagery",
        layout: {
          visibility: satelitVisibility,
        },
      },
      {
        id: BASEMAP_LAYER_IDS.satelitLabels,
        type: "raster",
        source: "esri-labels",
        layout: {
          visibility: satelitVisibility,
        },
        paint: {
          "raster-opacity": 0.9,
        },
      },
    ],
  };
}

export function createGeodesicCircleGeoJson(
  lat: number,
  lng: number,
  radiusMeters: number,
  steps = 64,
): GeoJsonPolygonFeature {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const safeCosLat = Math.abs(cosLat) < 1e-9 ? 1e-9 : cosLat;
  const ring: [number, number][] = [];

  for (let i = 0; i < steps; i += 1) {
    const theta = (i / steps) * 2 * Math.PI;
    const north = radiusMeters * Math.cos(theta);
    const east = radiusMeters * Math.sin(theta);
    const dLatDeg = ((north / EARTH_RADIUS_M) * 180) / Math.PI;
    const dLngDeg = ((east / (EARTH_RADIUS_M * safeCosLat)) * 180) / Math.PI;
    ring.push([lng + dLngDeg, lat + dLatDeg]);
  }

  const first = ring[0];
  if (first !== undefined) {
    ring.push(first);
  }

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [ring],
    },
  };
}

export function createEmptyFeatureCollection(): GeoJsonFeatureCollection {
  return {
    type: "FeatureCollection",
    features: [],
  };
}

export function computeBoundsFromCoords(
  points: readonly { readonly lat: number; readonly lng: number }[],
): [[number, number], [number, number]] | null {
  const first = points[0];
  if (first === undefined) {
    return null;
  }

  let minLat = first.lat;
  let maxLat = first.lat;
  let minLng = first.lng;
  let maxLng = first.lng;

  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    if (point === undefined) {
      continue;
    }
    if (point.lat < minLat) minLat = point.lat;
    if (point.lat > maxLat) maxLat = point.lat;
    if (point.lng < minLng) minLng = point.lng;
    if (point.lng > maxLng) maxLng = point.lng;
  }

  if (maxLat - minLat < MIN_BOUNDS_SPAN_DEG) {
    const centerLat = (minLat + maxLat) / 2;
    minLat = centerLat - MIN_BOUNDS_PAD_DEG;
    maxLat = centerLat + MIN_BOUNDS_PAD_DEG;
  }

  if (maxLng - minLng < MIN_BOUNDS_SPAN_DEG) {
    const centerLng = (minLng + maxLng) / 2;
    minLng = centerLng - MIN_BOUNDS_PAD_DEG;
    maxLng = centerLng + MIN_BOUNDS_PAD_DEG;
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

export function getPinFillHex(badge: BadgeKind): string {
  switch (badge) {
    case "terverifikasi_lokasi":
      return "#256B28";
    case "perlu_dicek":
      return "#D97706";
    case "perlu_tindak_lanjut":
      return "#B82323";
    case "belum_ada_bukti":
      return "#475569";
    default:
      return assertNever(badge);
  }
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

function createTeardropPinSvg(options: {
  readonly width: number;
  readonly height: number;
  readonly fillHex: string;
  readonly extraClass?: string;
}): SVGSVGElement {
  const baseClass =
    "drop-shadow-[0_6px_12px_rgba(11,31,59,0.28)]" +
    (options.extraClass ? ` ${options.extraClass}` : "");

  const svg = createSvgElement("svg", {
    width: String(options.width),
    height: String(options.height),
    viewBox: "0 0 32 38",
    fill: "none",
    "aria-hidden": "true",
    class: baseClass,
  });

  const teardrop = createSvgElement("path", {
    d: "M16 1C7.716 1 1 7.716 1 16C1 26.2 16 37 16 37C16 37 31 26.2 31 16C31 7.716 24.284 1 16 1Z",
    fill: options.fillHex,
    stroke: "#FFFFFF",
    "stroke-width": "2.2",
  });
  svg.appendChild(teardrop);

  return svg;
}

export function createProjectPinElement(options: {
  readonly project: Pick<ComputedProject, "code" | "title" | "badge">;
  readonly isSelected: boolean;
  readonly onSelect: () => void;
}): HTMLButtonElement {
  const { project, isSelected, onSelect } = options;

  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute(
    "aria-label",
    `Pilih proyek ${project.code} ${project.title}`,
  );
  button.setAttribute("aria-pressed", String(isSelected));
  button.style.zIndex = isSelected ? "30" : "20";
  button.className =
    "group relative flex min-h-11 min-w-11 cursor-pointer items-end justify-center bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-[#4E9A47] focus-visible:outline-offset-2";

  const wrapper = document.createElement("span");
  wrapper.className = "relative flex flex-col items-center";

  const svg = createTeardropPinSvg({
    width: isSelected ? 36 : 30,
    height: isSelected ? 44 : 36,
    fillHex: getPinFillHex(project.badge),
    extraClass: "motion-safe:transition-transform motion-safe:group-hover:scale-105",
  });

  if (
    project.badge === "perlu_tindak_lanjut" ||
    project.badge === "perlu_dicek"
  ) {
    svg.appendChild(
      createSvgElement("rect", {
        x: "14.75",
        y: "9.5",
        width: "2.5",
        height: "8",
        rx: "1.25",
        fill: "#FFFFFF",
      }),
    );
    svg.appendChild(
      createSvgElement("circle", {
        cx: "16",
        cy: "20.5",
        r: "1.4",
        fill: "#FFFFFF",
      }),
    );
  } else if (project.badge === "belum_ada_bukti") {
    svg.appendChild(
      createSvgElement("rect", {
        x: "12",
        y: "11",
        width: "8",
        height: "8",
        rx: "1.5",
        stroke: "#FFFFFF",
        "stroke-width": "2",
      }),
    );
  } else {
    svg.appendChild(
      createSvgElement("path", {
        d: "M11.5 15.5L14.5 18.5L20.5 12.5",
        stroke: "#FFFFFF",
        "stroke-width": "2.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  }

  wrapper.appendChild(svg);

  const pill = document.createElement("span");
  const visibilityClass = isSelected
    ? ""
    : "hidden group-focus-visible:block md:block";
  pill.className =
    "mt-0.5 rounded bg-[#0B1F3B] px-1.5 py-0.5 text-xs font-bold leading-none text-white tabular" +
    (visibilityClass ? ` ${visibilityClass}` : "");
  pill.textContent = project.code;
  wrapper.appendChild(pill);

  button.appendChild(wrapper);

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onSelect();
  });

  return button;
}

export function createSinglePointPinElement(options: {
  readonly label: string;
  readonly colorHex: string;
  readonly badgeText?: string;
  readonly kind: "project" | "user";
}): HTMLDivElement {
  const container = document.createElement("div");
  container.className =
    "pointer-events-none flex select-none flex-col items-center";
  container.style.zIndex = options.kind === "project" ? "20" : "25";

  const markerWrapper = document.createElement("span");
  markerWrapper.className = "relative flex flex-col items-center";

  if (options.kind === "project") {
    const svg = createTeardropPinSvg({
      width: 30,
      height: 36,
      fillHex: options.colorHex,
    });
    svg.appendChild(
      createSvgElement("circle", {
        cx: "16",
        cy: "15.5",
        r: "4.2",
        fill: "#FFFFFF",
      }),
    );
    markerWrapper.appendChild(svg);
  } else {
    const dot = document.createElement("span");
    dot.className =
      "block h-4 w-4 rounded-full border-2 border-white shadow-[0_2px_8px_rgba(11,31,59,0.35)]";
    dot.style.backgroundColor = options.colorHex;
    markerWrapper.appendChild(dot);
  }

  const pill = document.createElement("span");
  pill.className =
    "mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded bg-[#0B1F3B] px-2 py-0.5 text-xs font-bold leading-none text-white shadow-sm tabular";

  if (options.badgeText) {
    const badgeSpan = document.createElement("span");
    badgeSpan.className =
      "rounded bg-white/15 px-1 py-0.5 text-xs font-semibold leading-none text-white";
    badgeSpan.textContent = options.badgeText;
    pill.appendChild(badgeSpan);

    const labelSpan = document.createElement("span");
    labelSpan.textContent = options.label;
    pill.appendChild(labelSpan);
  } else {
    pill.textContent = options.label;
  }

  markerWrapper.appendChild(pill);
  container.appendChild(markerWrapper);

  return container;
}
