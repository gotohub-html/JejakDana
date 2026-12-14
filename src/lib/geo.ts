import { GEOFENCE_RADIUS_M, type RoutePoint } from "./types";

const EARTH_RADIUS_M = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function rawDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  return Math.round(rawDistance(lat1, lng1, lat2, lng2));
}

export function isWithinGeofence(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  radiusM: number = GEOFENCE_RADIUS_M,
): { readonly distanceM: number; readonly withinGeofence: boolean } {
  const distanceM = rawDistance(lat1, lng1, lat2, lng2);
  return {
    distanceM: Math.round(distanceM),
    withinGeofence: distanceM <= radiusM,
  };
}

// A polyline comes only from the project record. Unmapped projects keep their point.
export function projectGeofence(lat: number, lng: number, project: RoutePoint & {
  readonly route?: readonly RoutePoint[];
}) {
  const route = project.route;
  if (!Array.isArray(route) || route.length < 2 || route.length > 500 ||
    route.some(p => !p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) ||
      Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180)) {
    return isWithinGeofence(lat, lng, project.lat, project.lng);
  }
  // Local tangent plane for short village roads. Clamp projections at both ends.
  const k = Math.PI * EARTH_RADIUS_M / 180;
  const east = k * Math.cos(toRadians(lat));
  let nearest = Infinity;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!, b = route[i]!;
    const x = (a.lng - lng) * east, y = (a.lat - lat) * k;
    const dx = (b.lng - a.lng) * east, dy = (b.lat - a.lat) * k;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(x * dx + y * dy) / len2)) : 0;
    nearest = Math.min(nearest, Math.hypot(x + t * dx, y + t * dy));
  }
  return { distanceM: Math.round(nearest), withinGeofence: nearest <= GEOFENCE_RADIUS_M };
}

export function offsetCoordinatesMeters(
  lat: number,
  lng: number,
  northMeters: number,
  eastMeters: number,
): { readonly lat: number; readonly lng: number } {
  const dLat = northMeters / EARTH_RADIUS_M;
  const dLng = eastMeters / (EARTH_RADIUS_M * Math.cos(toRadians(lat)));
  return {
    lat: Number((lat + (dLat * 180) / Math.PI).toFixed(6)),
    lng: Number((lng + (dLng * 180) / Math.PI).toFixed(6)),
  };
}

export function formatCoordPair(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
