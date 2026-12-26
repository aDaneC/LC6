import osmJson from '../data/osm-footprints.json' with { type: 'json' };
import { worldToChunkId } from './terrain.js';

export interface OsmBuildingFootprint {
  readonly osmId: number;
  readonly name?: string;
  readonly houseNumber?: string;
  readonly street?: string;
  readonly buildingType: string;
  readonly levels: number;
  readonly heightM: number;
  readonly centroidXZ: readonly [number, number];
  readonly footprintXZ: readonly (readonly [number, number])[];
}

export interface OsmRoadPolyline {
  readonly osmId: number;
  readonly name?: string;
  readonly highway: string;
  readonly oneway: boolean;
  readonly lanes?: number;
  readonly pointsXZ: readonly (readonly [number, number])[];
}

export interface OsmLaneCoveDataset {
  readonly source: string;
  readonly bboxWGS84: string;
  readonly fetchedAtIso: string;
  readonly buildingCount: number;
  readonly roadCount: number;
  readonly buildings: readonly OsmBuildingFootprint[];
  readonly roads: readonly OsmRoadPolyline[];
}

export const LANE_COVE_OSM: OsmLaneCoveDataset = osmJson as unknown as OsmLaneCoveDataset;

export function getOsmRoadsByName(streetName: string): readonly OsmRoadPolyline[] {
  const q = streetName.trim().toLowerCase();
  return LANE_COVE_OSM.roads.filter(
    (r) => (r.name ?? '').toLowerCase() === q
  );
}

export function getOsmBuildingFootprintsInChunk(
  chunkId: string,
  chunkSizeM = 128
): readonly OsmBuildingFootprint[] {
  return LANE_COVE_OSM.buildings.filter(
    (b) => worldToChunkId(b.centroidXZ[0], b.centroidXZ[1], chunkSizeM) === chunkId
  );
}
