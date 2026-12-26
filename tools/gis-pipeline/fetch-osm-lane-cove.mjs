#!/usr/bin/env node
/**
 * Real OpenStreetMap (Overpass API) Geospatial Extractor for Lane Cove, NSW 2066.
 * Pulls exact building polygon footprints, real street numbers, and curved road polylines
 * covering Dorritt St, Phoenix St, Pottery Green, Little St, Aquatic Centre, Longueville Rd,
 * The Canopy, Lane Cove Plaza, Burns Bay Rd & Epping Rd, projecting them into local ENU meters
 * (origin -33.8148, 151.1686) for SOL COMPUTER's Blender kits & ARI's live radar/physics.
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT_FILE = path.join(REPO_ROOT, 'packages', 'world-data', 'data', 'osm-footprints.json');

const ORIGIN = { lat: -33.8148, lng: 151.1686 };
const M_PER_LAT = 111_132.92;
const M_PER_LNG = 111_412.84 * Math.cos((ORIGIN.lat * Math.PI) / 180);

// Tight District A bounding box: Dorritt St, Pottery Green, Aquatic Centre, Lane Cove Village, Epping Rd
const BBOX = '-33.8195,151.1635,-33.8115,151.1745';
const OVERPASS_QUERY = `
[out:json][timeout:25];
(
  way["building"](${BBOX});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|pedestrian|footway)$"](${BBOX});
);
out body;
>;
out skel qt;
`.trim();

function toENU(lat, lng) {
  return [
    Number(((lng - ORIGIN.lng) * M_PER_LNG).toFixed(2)) || 0,
    Number((-(lat - ORIGIN.lat) * M_PER_LAT).toFixed(2)) || 0,
  ];
}

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

async function fetchOsmData() {
  let lastErr = null;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'ProjectCoveVI-LaneCoveGIS/0.1 (non-commercial sandbox)',
        },
        body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      console.warn(`[fetch-osm] Endpoint ${url} failed: ${String(err)}`);
    }
  }
  throw lastErr ?? new Error('All Overpass endpoints failed');
}

const raw = await fetchOsmData();
const nodeMap = new Map();
for (const el of raw.elements ?? []) {
  if (el.type === 'node') {
    nodeMap.set(el.id, toENU(el.lat, el.lon));
  }
}

const buildings = [];
const roads = [];

for (const el of raw.elements ?? []) {
  if (el.type !== 'way' || !Array.isArray(el.nodes) || !el.tags) continue;
  const pts = el.nodes.map((id) => nodeMap.get(id)).filter(Boolean);
  if (pts.length < 2) continue;

  if (el.tags.building && pts.length >= 3) {
    let sx = 0;
    let sz = 0;
    for (const [x, z] of pts) {
      sx += x;
      sz += z;
    }
    const levels = Number(el.tags['building:levels']) || (el.tags.building === 'house' ? 1 : 2);
    const heightM = Number(el.tags.height) || Number((levels * 3.3).toFixed(1));
    buildings.push({
      osmId: el.id,
      name: el.tags.name || undefined,
      houseNumber: el.tags['addr:housenumber'] || undefined,
      street: el.tags['addr:street'] || undefined,
      buildingType: el.tags.building,
      levels,
      heightM,
      centroidXZ: [Number((sx / pts.length).toFixed(2)), Number((sz / pts.length).toFixed(2))],
      footprintXZ: pts,
    });
  } else if (el.tags.highway) {
    roads.push({
      osmId: el.id,
      name: el.tags.name || undefined,
      highway: el.tags.highway,
      oneway: el.tags.oneway === 'yes',
      lanes: Number(el.tags.lanes) || undefined,
      pointsXZ: pts,
    });
  }
}

const payload = {
  source: 'OpenStreetMap contributors (ODbL) via Overpass API',
  bboxWGS84: BBOX,
  originWGS84: ORIGIN,
  fetchedAtIso: new Date().toISOString(),
  buildingCount: buildings.length,
  roadCount: roads.length,
  buildings,
  roads,
};

fs.writeFileSync(OUT_FILE, JSON.stringify(payload));
console.log(
  `[fetch-osm] Saved REAL Lane Cove OSM geometry -> ${OUT_FILE} (${buildings.length} building polygons, ${roads.length} road polylines)`
);
