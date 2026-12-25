import {
  wgs84ToLocalENU,
  type AddressRecord,
  type TransitRouteRecord,
  type Vec3Tuple,
} from '@cove-vi/shared';

export const LANE_COVE_ANCHOR_ADDRESSES: readonly AddressRecord[] = [
  {
    id: 'lc-dorritt-012',
    streetNumber: '12',
    streetName: 'Dorritt Street',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Player Safehouse (Dorritt Street)',
    district: 'village-core',
    geo: { lat: -33.8166, lng: 151.1704, elevationAHD: 68.0 },
    assetTier: 'hero',
    assetId: 'bldg_hero_dorritt_12_safehouse',
    enterable: true,
  },
  {
    id: 'lc-phoenix-001',
    streetNumber: '1',
    streetName: 'Phoenix Street',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Pottery Green Oval & Bushcare Creek',
    district: 'village-core',
    geo: { lat: -33.8161, lng: 151.1711, elevationAHD: 62.5 },
    assetTier: 'hero',
    assetId: 'env_hero_pottery_green_oval',
    enterable: true,
  },
  {
    id: 'lc-little-002',
    streetNumber: '2',
    streetName: 'Little Street',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Lane Cove Aquatic & Leisure Centre',
    district: 'village-core',
    geo: { lat: -33.8154, lng: 151.1705, elevationAHD: 72.0 },
    assetTier: 'hero',
    assetId: 'bldg_hero_aquatic_centre',
    enterable: true,
  },
  {
    id: 'lc-longueville-048',
    streetNumber: '48',
    streetName: 'Longueville Road',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Lane Cove Council Civic Centre',
    district: 'village-core',
    geo: { lat: -33.8135, lng: 151.1693, elevationAHD: 84.0 },
    assetTier: 'hero',
    assetId: 'bldg_hero_civic_centre',
    enterable: true,
  },
  {
    id: 'lc-longueville-080',
    streetNumber: '80',
    streetName: 'Longueville Road',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'The Longueville Hotel',
    localNickname: 'The Longy',
    district: 'village-core',
    geo: { lat: -33.8142, lng: 151.1691, elevationAHD: 82.4 },
    assetTier: 'hero',
    assetId: 'bldg_hero_longueville_hotel',
    enterable: true,
  },
  {
    id: 'lc-rosenthal-002',
    streetNumber: '2',
    streetName: 'Rosenthal Avenue',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'The Canopy (Village Green & Underground Carpark)',
    district: 'village-core',
    geo: { lat: -33.8152, lng: 151.1674, elevationAHD: 79.5 },
    assetTier: 'hero',
    assetId: 'bldg_hero_the_canopy',
    enterable: true,
  },
  {
    id: 'lc-library-walk',
    streetNumber: '1',
    streetName: 'Library Walk',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Lane Cove Library',
    district: 'village-core',
    geo: { lat: -33.8147, lng: 151.1698, elevationAHD: 80.5 },
    assetTier: 'hero',
    assetId: 'bldg_hero_lane_cove_library',
    enterable: true,
  },
  {
    id: 'lc-austin-market',
    streetNumber: '24',
    streetName: 'Austin Street',
    suburb: 'Lane Cove',
    state: 'NSW',
    postcode: '2066',
    landmarkName: 'Lane Cove Market Square',
    district: 'village-core',
    geo: { lat: -33.8159, lng: 151.1684, elevationAHD: 78.0 },
    assetTier: 'hero',
    assetId: 'bldg_hero_market_square',
    enterable: true,
  },
];

export const LANE_COVE_TRANSIT_ROUTES: readonly TransitRouteRecord[] = [
  {
    routeNumber: '261',
    operator: 'Busways / TfNSW',
    mode: 'bus',
    summary: 'Lane Cove Village to City King St Wharf via Longueville',
    stops: [
      'Lane Cove Interchange Stand A',
      'Longueville Rd opp Burns Bay Rd',
      'Longueville Rd near Kenneth St',
      'Arabella St Longueville',
    ],
  },
  {
    routeNumber: '253',
    operator: 'Busways / TfNSW',
    mode: 'bus',
    summary: 'Riverview to City Wynyard via Lane Cove & Epping Rd',
    stops: [
      'Tambourine Bay Rd Riverview',
      'Burns Bay Rd at Tambourine Bay Rd',
      'Lane Cove Interchange Stand B',
      'Epping Rd Bus Priority Lane',
    ],
  },
  {
    routeNumber: '254',
    operator: 'Busways / TfNSW',
    mode: 'bus',
    summary: 'Riverview to McMahons Point via Lane Cove Village',
    stops: [
      'Riverview Shops',
      'Burns Bay Rd Lane Cove',
      'Longueville Rd at The Longy',
      'Pacific Hwy Greenwich',
    ],
  },
  {
    routeNumber: 'F8',
    operator: 'Sydney Ferries / TfNSW',
    mode: 'ferry',
    summary: 'Cockatoo Island / Lane Cove River to Circular Quay',
    stops: ['Valentia Street Wharf (Longueville)', 'Greenwich Point Wharf'],
  },
];

export function formatStreetAddress(record: AddressRecord): string {
  return `${record.streetNumber} ${record.streetName}, ${record.suburb} ${record.state} ${record.postcode}`;
}

export function findAddressById(id: string): AddressRecord | undefined {
  return LANE_COVE_ANCHOR_ADDRESSES.find((a) => a.id === id);
}

export function getAddressWorldPosition(record: AddressRecord): Vec3Tuple {
  return wgs84ToLocalENU(
    record.geo.lat,
    record.geo.lng,
    record.geo.elevationAHD
  );
}
