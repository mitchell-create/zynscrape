import { config } from "./config.js";
import {
  insertQueryPoint,
  getSupabase,
} from "./supabase.js";

const ROUND_PRECISION = 5;

function roundCoord(c: number): number {
  return Math.round(c * 10 ** ROUND_PRECISION) / 10 ** ROUND_PRECISION;
}

function pointKey(lat: number, lng: number): string {
  return `${roundCoord(lat)},${roundCoord(lng)}`;
}

/**
 * Generate initial CONUS grid of query points.
 */
export async function initGrid(spacingDeg?: number): Promise<number> {
  const spacing = spacingDeg ?? config.defaultSpacing;
  const { latMin, latMax, lngMin, lngMax } = config.geo;

  const seen = new Set<string>();
  let inserted = 0;

  for (let lat = latMin; lat <= latMax; lat += spacing) {
    for (let lng = lngMin; lng <= lngMax; lng += spacing) {
      const key = pointKey(lat, lng);
      if (seen.has(key)) continue;
      seen.add(key);

      const id = await insertQueryPoint(lat, lng, spacing);
      if (id) inserted++;
    }
  }

  return inserted;
}

/**
 * Schedule refinement points around a dense point.
 * next_spacing = max(spacing_deg / 2.5, 0.05)
 */
export async function scheduleRefinement(
  centerLat: number,
  centerLng: number,
  spacingDeg: number
): Promise<number> {
  const nextSpacing = Math.max(
    spacingDeg / config.refinementDivisor,
    config.minSpacing
  );
  const { latMin, latMax, lngMin, lngMax } = config.geo;

  let inserted = 0;

  for (let dLat = -1; dLat <= 1; dLat++) {
    for (let dLng = -1; dLng <= 1; dLng++) {
      if (dLat === 0 && dLng === 0) continue;

      const lat = roundCoord(centerLat + dLat * nextSpacing);
      const lng = roundCoord(centerLng + dLng * nextSpacing);

      if (lat < latMin || lat > latMax || lng < lngMin || lng > lngMax) continue;

      const id = await insertQueryPoint(lat, lng, nextSpacing);
      if (id) inserted++;
    }
  }

  return inserted;
}

/**
 * Check if a query point already exists (by rounded lat/lng).
 */
export async function queryPointExists(
  lat: number,
  lng: number
): Promise<boolean> {
  const latR = roundCoord(lat);
  const lngR = roundCoord(lng);
  const { data } = await getSupabase()
    .from("query_points")
    .select("id")
    .eq("lat", latR)
    .eq("lng", lngR)
    .single();

  return !!data;
}
