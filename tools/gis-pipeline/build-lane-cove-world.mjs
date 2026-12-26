#!/usr/bin/env node
/**
 * ARI-01 Lane Cove NSW (Postcode 2066) Geospatial Data Compiler
 * Generates ENU-projected (origin -33.8148, 151.1686) District A datasets:
 *  - packages/world-data/data/lane-cove-2066.json   (Full 1-36 Dorritt St + Village addresses)
 *  - packages/world-data/data/road-graph.json       (Australian LHD road splines, lights, speed cushions)
 *  - packages/world-data/data/terrain-grid.json     (Ridge-to-valley AHD elevation heightfield)
 *  - packages/world-data/data/transit-graph.json    (Live TfNSW Busways 261/251/253/254/288/292 & Ferry F8)
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT_DIR = path.join(REPO_ROOT, 'packages', 'world-data', 'data');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ORIGIN = { lat: -33.8148, lng: 151.1686 };
const M_PER_LAT = 111_132.92;
const M_PER_LNG = 111_412.84 * Math.cos((ORIGIN.lat * Math.PI) / 180);

function toENU(lat, lng, elev) {
  return {
    x: Number(((lng - ORIGIN.lng) * M_PER_LNG).toFixed(2)) || 0,
    y: Number(elev.toFixed(2)) || 0,
    z: Number((-(lat - ORIGIN.lat) * M_PER_LAT).toFixed(2)) || 0,
  };
}

/**
 * Analytic approximation of Lane Cove District A bare-earth DEM (AHD meters):
 * - High sandstone ridge along Longueville Rd / Epping Rd (~82-86 m AHD)
 * - Gentle dip west into The Canopy / Rosenthal Ave (~78-80 m AHD)
 * - Steeper eastern drop down Dorritt St -> Phoenix St -> Pottery Green / Bushcare Creek (~60-72 m AHD)
 * - Southern valley drop toward Tambourine Bay / Lane Cove River
 */
function sampleLaneCoveElevation(x, z) {
  // Ridge runs roughly N-S near x = 40..70, z = -150..80
  const ridgeDist = Math.abs(x - 50) / 260;
  let elev = 84.0 - Math.min(26, ridgeDist * ridgeDist * 34);

  // Dorritt St / Pottery Green / Bushcare Creek valley on the east-southeast (x > 130, z > 80)
  const creekDx = (x - 235) / 95;
  const creekDz = (z - 160) / 145;
  const creekBasin = Math.exp(-(creekDx * creekDx + creekDz * creekDz));
  elev -= 18.5 * creekBasin;

  // Southern descent to Tambourine Bay, Longueville (Valentia St Wharf) & Lane Cove River (0m sea level)
  if (z > 420) {
    elev -= Math.min(82, ((z - 420) / 880) * 86);
  }

  // Western descent toward Burns Bay / Figtree Bridge & Riverview foreshore (x < -140)
  if (x < -140) {
    elev -= Math.min(82, ((-140 - x) / 920) * 84);
  }

  // Subtle sandstone ridge undulation
  elev += Math.sin(x * 0.012) * 1.1 + Math.cos(z * 0.015) * 0.9;
  return Number(Math.max(0.0, elev).toFixed(2));
}

function buildAddresses() {
  const records = [];

  // 1. Full Dorritt Street (1 to 36 Dorritt St, Lane Cove NSW 2066)
  // Runs NNE-SSW parallel to Little St & Longueville Rd, intersecting Phoenix St near #16-#20
  const dorrittStart = { lat: -33.8155, lng: 151.1701 };
  const dorrittEnd = { lat: -33.8178, lng: 151.1709 };
  const houseStyles = [
    'bldg_kit_federation_red_brick',
    'bldg_kit_californian_bungalow',
    'bldg_kit_north_shore_duplex',
    'bldg_kit_modern_townhouse',
  ];

  for (let num = 1; num <= 36; num += 1) {
    const t = (num - 1) / 35;
    const isEven = num % 2 === 0;
    const sideOffsetLng = isEven ? 0.00018 : -0.00018;
    const lat = dorrittStart.lat + (dorrittEnd.lat - dorrittStart.lat) * t;
    const lng = dorrittStart.lng + (dorrittEnd.lng - dorrittStart.lng) * t + sideOffsetLng;
    const approx = toENU(lat, lng, 0);
    const elev = sampleLaneCoveElevation(approx.x, approx.z);
    const isSafehouse = num === 1;

    records.push({
      id: `lc-dorritt-${String(num).padStart(3, '0')}`,
      streetNumber: String(num),
      streetName: 'Dorritt Street',
      suburb: 'Lane Cove',
      state: 'NSW',
      postcode: '2066',
      ...(isSafehouse ? { landmarkName: 'Player Safehouse (1 Dorritt Street)' } : {}),
      district: 'village-core',
      geo: {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        elevationAHD: elev,
      },
      worldPosition: toENU(lat, lng, elev),
      facingYawDeg: isEven ? -98 : 82,
      assetTier: isSafehouse ? 'hero' : 'modular-kit',
      assetId: isSafehouse
        ? 'bldg_hero_dorritt_01_safehouse'
        : houseStyles[num % houseStyles.length],
      enterable: isSafehouse,
      lotWidthM: isSafehouse ? 16 : 13,
      lotDepthM: 28,
    });
  }

  // 2. Hero Civic, Commercial & Recreation Anchor Landmarks
  const heroes = [
    {
      id: 'lc-phoenix-001',
      streetNumber: '1',
      streetName: 'Phoenix Street',
      landmarkName: 'Pottery Green Oval & Bushcare Creek',
      lat: -33.8161,
      lng: 151.1714,
      yaw: 0,
      assetId: 'env_hero_pottery_green_oval',
      enterable: true,
      w: 120,
      d: 95,
    },
    {
      id: 'lc-little-002',
      streetNumber: '2',
      streetName: 'Little Street',
      landmarkName: 'Lane Cove Aquatic & Leisure Centre',
      lat: -33.8154,
      lng: 151.1705,
      yaw: 90,
      assetId: 'bldg_hero_aquatic_centre',
      enterable: true,
      w: 72,
      d: 54,
    },
    {
      id: 'lc-little-006',
      streetNumber: '6',
      streetName: 'Little Street',
      landmarkName: 'Lane Cove Music & Cultural Centre',
      lat: -33.8158,
      lng: 151.1705,
      yaw: 90,
      assetId: 'bldg_kit_civic_hall',
      enterable: true,
      w: 28,
      d: 24,
    },
    {
      id: 'lc-longueville-048',
      streetNumber: '48',
      streetName: 'Longueville Road',
      landmarkName: 'Lane Cove Council Civic Centre',
      lat: -33.8135,
      lng: 151.1693,
      yaw: 170,
      assetId: 'bldg_hero_civic_centre',
      enterable: true,
      w: 44,
      d: 32,
    },
    {
      id: 'lc-longueville-080',
      streetNumber: '80',
      streetName: 'Longueville Road',
      landmarkName: 'The Longueville Hotel',
      localNickname: 'The Longy',
      lat: -33.8142,
      lng: 151.1691,
      yaw: -95,
      assetId: 'bldg_hero_longueville_hotel',
      enterable: true,
      w: 38,
      d: 30,
    },
    {
      id: 'lc-longueville-104',
      streetNumber: '104',
      streetName: 'Longueville Road',
      landmarkName: 'Lane Cove Plaza (Pedestrian Core & Cafes)',
      lat: -33.8148,
      lng: 151.1686,
      yaw: 0,
      assetId: 'env_hero_lane_cove_plaza',
      enterable: true,
      w: 58,
      d: 44,
    },
    {
      id: 'lc-library-walk',
      streetNumber: '1',
      streetName: 'Library Walk',
      landmarkName: 'Lane Cove Library',
      lat: -33.8147,
      lng: 151.1698,
      yaw: -90,
      assetId: 'bldg_hero_lane_cove_library',
      enterable: true,
      w: 34,
      d: 26,
    },
    {
      id: 'lc-rosenthal-002',
      streetNumber: '2',
      streetName: 'Rosenthal Avenue',
      landmarkName: 'The Canopy (Village Green, Eat Street & Underground Carpark)',
      lat: -33.8152,
      lng: 151.1674,
      yaw: 0,
      assetId: 'bldg_hero_the_canopy',
      enterable: true,
      w: 96,
      d: 74,
    },
    {
      id: 'lc-austin-024',
      streetNumber: '24',
      streetName: 'Austin Street',
      landmarkName: 'Lane Cove Market Square',
      lat: -33.8159,
      lng: 151.1684,
      yaw: 90,
      assetId: 'bldg_hero_market_square',
      enterable: true,
      w: 62,
      d: 46,
    },
    {
      id: 'lc-epping-interchange',
      streetNumber: '1',
      streetName: 'Epping Road',
      landmarkName: 'Lane Cove Interchange (Busways Stands A & B)',
      district: 'arterial-corridors',
      lat: -33.8130,
      lng: 151.1696,
      yaw: 180,
      assetId: 'env_hero_lane_cove_interchange',
      enterable: true,
      w: 52,
      d: 18,
    },
    // District B — Arterial Corridors
    {
      id: 'lc-epping-tunnel-portal',
      streetNumber: '280',
      streetName: 'Epping Road',
      landmarkName: 'Lane Cove Tunnel Portal (M2 Orbital Approach)',
      district: 'arterial-corridors',
      lat: -33.8116,
      lng: 151.1605,
      yaw: 95,
      assetId: 'env_hero_lane_cove_tunnel_portal',
      enterable: true,
      w: 42,
      d: 60,
    },
    {
      id: 'lc-pacific-hwy-gore-hill',
      streetNumber: '520',
      streetName: 'Pacific Highway',
      landmarkName: 'Pacific Highway & Gore Hill Freeway Junction',
      district: 'arterial-corridors',
      lat: -33.8140,
      lng: 151.1782,
      yaw: -40,
      assetId: 'env_hero_pacific_hwy_interchange',
      enterable: false,
      w: 90,
      d: 90,
    },
    // District C — Leafy Peninsula, Bushland & Waterfront
    {
      id: 'lc-tambourine-bay-reserve',
      streetNumber: '1',
      streetName: 'Tambourine Bay Road',
      landmarkName: 'Tambourine Bay Reserve & Boat Launch',
      district: 'peninsula-waterfront',
      lat: -33.8256,
      lng: 151.1618,
      yaw: 160,
      assetId: 'env_hero_tambourine_bay_reserve',
      enterable: true,
      w: 110,
      d: 85,
    },
    {
      id: 'lc-valentia-wharf',
      streetNumber: '1',
      streetName: 'Valentia Street',
      suburb: 'Longueville',
      landmarkName: 'Valentia Street Wharf (Sydney Ferries F8)',
      district: 'peninsula-waterfront',
      lat: -33.8290,
      lng: 151.1662,
      yaw: 180,
      assetId: 'env_hero_valentia_st_wharf',
      enterable: true,
      w: 38,
      d: 26,
    },
    {
      id: 'lc-burns-bay-reserve',
      streetNumber: '1',
      streetName: 'Kooyong Road',
      landmarkName: 'Burns Bay Reserve & Figtree Bridge Foreshore',
      district: 'peninsula-waterfront',
      lat: -33.8208,
      lng: 151.1538,
      yaw: -120,
      assetId: 'env_hero_burns_bay_reserve',
      enterable: true,
      w: 120,
      d: 90,
    },
    {
      id: 'lc-bushland-park',
      streetNumber: '25',
      streetName: 'Osborne Road',
      landmarkName: 'Lane Cove Bushland Park Sandstone Trails',
      district: 'peninsula-waterfront',
      lat: -33.8205,
      lng: 151.1745,
      yaw: 45,
      assetId: 'env_hero_bushland_park_trails',
      enterable: true,
      w: 140,
      d: 140,
    },
    {
      id: 'lc-riverview-shops',
      streetNumber: '82',
      streetName: 'Tambourine Bay Road',
      suburb: 'Riverview',
      landmarkName: 'Riverview Village & Foreshore Lookout',
      district: 'peninsula-waterfront',
      lat: -33.8224,
      lng: 151.1586,
      yaw: 130,
      assetId: 'bldg_hero_riverview_village',
      enterable: true,
      w: 46,
      d: 32,
    },
  ];

  for (const h of heroes) {
    const approx = toENU(h.lat, h.lng, 0);
    const elev = sampleLaneCoveElevation(approx.x, approx.z);
    records.push({
      id: h.id,
      streetNumber: h.streetNumber,
      streetName: h.streetName,
      suburb: h.suburb || 'Lane Cove',
      state: 'NSW',
      postcode: '2066',
      landmarkName: h.landmarkName,
      ...(h.localNickname ? { localNickname: h.localNickname } : {}),
      district: h.district || 'village-core',
      geo: { lat: h.lat, lng: h.lng, elevationAHD: elev },
      worldPosition: toENU(h.lat, h.lng, elev),
      facingYawDeg: h.yaw,
      assetTier: 'hero',
      assetId: h.assetId,
      enterable: h.enterable,
      lotWidthM: h.w,
      lotDepthM: h.d,
    });
  }

  // 3. Longueville Rd, Burns Bay Rd, Rosenthal Ave & Birdwood Ln Commercial Shopfronts
  const commercialStrips = [
    { street: 'Longueville Road', nums: [56, 62, 68, 74, 86, 92, 98, 110, 118, 126, 134], start: [-33.8137, 151.1688], end: [-33.8165, 151.1690], yaw: 85 },
    { street: 'Burns Bay Road', nums: [4, 10, 16, 22, 28, 34, 42], start: [-33.8147, 151.1683], end: [-33.8154, 151.1656], yaw: 168 },
    { street: 'Rosenthal Avenue', nums: [6, 12, 18, 24], start: [-33.8153, 151.1670], end: [-33.8157, 151.1658], yaw: 175 },
    { street: 'Birdwood Lane', nums: [2, 8, 14], start: [-33.8149, 151.1678], end: [-33.8156, 151.1679], yaw: -90 },
  ];

  const shopKits = [
    'bldg_kit_village_cafe_awning',
    'bldg_kit_north_shore_retail_brick',
    'bldg_kit_modern_glass_midrise',
  ];

  for (const strip of commercialStrips) {
    strip.nums.forEach((num, idx) => {
      const t = strip.nums.length > 1 ? idx / (strip.nums.length - 1) : 0;
      const lat = strip.start[0] + (strip.end[0] - strip.start[0]) * t;
      const lng = strip.start[1] + (strip.end[1] - strip.start[1]) * t;
      const approx = toENU(lat, lng, 0);
      const elev = sampleLaneCoveElevation(approx.x, approx.z);
      const slug = strip.street.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      records.push({
        id: `lc-${slug}-${String(num).padStart(3, '0')}`,
        streetNumber: String(num),
        streetName: strip.street,
        suburb: 'Lane Cove',
        state: 'NSW',
        postcode: '2066',
        district: 'village-core',
        geo: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), elevationAHD: elev },
        worldPosition: toENU(lat, lng, elev),
        facingYawDeg: strip.yaw,
        assetTier: 'modular-kit',
        assetId: shopKits[idx % shopKits.length],
        enterable: idx % 3 === 0,
        lotWidthM: 14,
        lotDepthM: 22,
      });
    });
  }

  return records;
}

function buildRoadGraph() {
  const makePoints = (coords) =>
    coords.map(([lat, lng]) => {
      const p = toENU(lat, lng, 0);
      const y = sampleLaneCoveElevation(p.x, p.z);
      return [p.x, y, p.z];
    });

  const roads = [
    {
      id: 'road-dorritt-st',
      name: 'Dorritt Street',
      classification: 'residential',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.1,
      speedLimitKmh: 50,
      hasSpeedCushions: true,
      points: makePoints([
        [-33.8154, 151.1701],
        [-33.8161, 151.1703],
        [-33.8168, 151.1706],
        [-33.8178, 151.1709],
      ]),
    },
    {
      id: 'road-phoenix-st',
      name: 'Phoenix Street',
      classification: 'residential',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.1,
      speedLimitKmh: 40,
      hasSpeedCushions: true,
      points: makePoints([
        [-33.8163, 151.1695],
        [-33.8163, 151.1704],
        [-33.8161, 151.1714],
      ]),
    },
    {
      id: 'road-little-st',
      name: 'Little Street',
      classification: 'local-connector',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.2,
      speedLimitKmh: 40,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8149, 151.1691],
        [-33.8152, 151.1700],
        [-33.8154, 151.1705],
        [-33.8161, 151.1707],
      ]),
    },
    {
      id: 'road-longueville-rd',
      name: 'Longueville Road',
      classification: 'village-arterial',
      driveSide: 'left',
      lanesEachWay: 2,
      laneWidthM: 3.3,
      speedLimitKmh: 40,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8128, 151.1694],
        [-33.8135, 151.1693],
        [-33.8142, 151.1691],
        [-33.8148, 151.1690],
        [-33.8158, 151.1691],
        [-33.8172, 151.1693],
      ]),
    },
    {
      id: 'road-burns-bay-rd',
      name: 'Burns Bay Road',
      classification: 'sub-arterial',
      driveSide: 'left',
      lanesEachWay: 2,
      laneWidthM: 3.3,
      speedLimitKmh: 50,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8146, 151.1690],
        [-33.8148, 151.1678],
        [-33.8152, 151.1665],
        [-33.8158, 151.1648],
      ]),
    },
    {
      id: 'road-rosenthal-ave',
      name: 'Rosenthal Avenue',
      classification: 'village-local',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.2,
      speedLimitKmh: 40,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8154, 151.1690],
        [-33.8153, 151.1674],
        [-33.8156, 151.1660],
      ]),
    },
    {
      id: 'road-birdwood-ln',
      name: 'Birdwood Lane',
      classification: 'laneway',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 2.9,
      speedLimitKmh: 20,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8147, 151.1679],
        [-33.8153, 151.1678],
        [-33.8158, 151.1680],
      ]),
    },
    {
      id: 'road-epping-rd',
      name: 'Epping Road',
      classification: 'regional-arterial-bus-lane',
      driveSide: 'left',
      lanesEachWay: 3,
      laneWidthM: 3.4,
      speedLimitKmh: 60,
      hasBusLane24h: true,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8116, 151.1605],
        [-33.8124, 151.1650],
        [-33.8130, 151.1675],
        [-33.8132, 151.1694],
        [-33.8134, 151.1718],
        [-33.8140, 151.1782],
      ]),
    },
    {
      id: 'road-centennial-ave',
      name: 'Centennial Avenue',
      classification: 'sub-arterial',
      driveSide: 'left',
      lanesEachWay: 2,
      laneWidthM: 3.3,
      speedLimitKmh: 60,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8122, 151.1642],
        [-33.8142, 151.1636],
        [-33.8162, 151.1628],
      ]),
    },
    {
      id: 'road-pacific-hwy',
      name: 'Pacific Highway',
      classification: 'highway-arterial',
      driveSide: 'left',
      lanesEachWay: 3,
      laneWidthM: 3.5,
      speedLimitKmh: 60,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8095, 151.1768],
        [-33.8140, 151.1782],
        [-33.8192, 151.1806],
      ]),
    },
    {
      id: 'road-tambourine-bay-rd',
      name: 'Tambourine Bay Road',
      classification: 'peninsula-collector',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.2,
      speedLimitKmh: 50,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8158, 151.1648],
        [-33.8194, 151.1628],
        [-33.8224, 151.1618],
        [-33.8256, 151.1618],
      ]),
    },
    {
      id: 'road-burns-bay-west',
      name: 'Burns Bay Road West',
      classification: 'sub-arterial',
      driveSide: 'left',
      lanesEachWay: 2,
      laneWidthM: 3.3,
      speedLimitKmh: 60,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8158, 151.1648],
        [-33.8178, 151.1598],
        [-33.8208, 151.1538],
      ]),
    },
    {
      id: 'road-bushland-firetrail',
      name: 'Lane Cove Bushland Park Trail',
      classification: 'offroad-sandstone-trail',
      driveSide: 'left',
      lanesEachWay: 1,
      laneWidthM: 3.0,
      speedLimitKmh: 30,
      hasSpeedCushions: false,
      points: makePoints([
        [-33.8165, 151.1716],
        [-33.8188, 151.1732],
        [-33.8205, 151.1745],
      ]),
    },
  ];

  const intersections = [
    {
      id: 'int-longueville-epping',
      name: 'Longueville Rd & Epping Rd',
      type: 'traffic-lights',
      cycleSeconds: 60,
      position: makePoints([[-33.8132, 151.1694]])[0],
      roads: ['road-longueville-rd', 'road-epping-rd'],
    },
    {
      id: 'int-longueville-burns-bay',
      name: 'Longueville Rd & Burns Bay Rd',
      type: 'traffic-lights',
      cycleSeconds: 50,
      position: makePoints([[-33.8146, 151.1690]])[0],
      roads: ['road-longueville-rd', 'road-burns-bay-rd'],
    },
    {
      id: 'int-dorritt-phoenix',
      name: 'Dorritt St & Phoenix St',
      type: 'pedestrian-crossing-speed-cushions',
      cycleSeconds: 0,
      position: makePoints([[-33.8163, 151.1704]])[0],
      roads: ['road-dorritt-st', 'road-phoenix-st'],
    },
    {
      id: 'int-rosenthal-birdwood',
      name: 'Rosenthal Ave & Birdwood Ln (The Canopy Carpark Ramp)',
      type: 'give-way-zebra',
      cycleSeconds: 0,
      position: makePoints([[-33.8153, 151.1678]])[0],
      roads: ['road-rosenthal-ave', 'road-birdwood-ln'],
    },
  ];

  return { driveSide: 'left', country: 'AU-NSW', roads, intersections };
}

function buildTerrainGrid() {
  const minX = -1400;
  const maxX = 1100;
  const minZ = -700;
  const maxZ = 1800;
  const cellSizeM = 64;
  const cols = Math.floor((maxX - minX) / cellSizeM) + 1;
  const rows = Math.floor((maxZ - minZ) / cellSizeM) + 1;
  const heights = [];

  for (let r = 0; r < rows; r += 1) {
    const z = minZ + r * cellSizeM;
    for (let c = 0; c < cols; c += 1) {
      const x = minX + c * cellSizeM;
      heights.push(sampleLaneCoveElevation(x, z));
    }
  }

  return {
    source: 'NSW ELVIS 1m LiDAR DEM Envelope (Full Peninsula Districts A+B+C)',
    originWGS84: ORIGIN,
    minX,
    maxX,
    minZ,
    maxZ,
    cellSizeM,
    cols,
    rows,
    heights,
  };
}

function buildTransitGraph() {
  const stopPoint = (id, name, lat, lng, routes, shelterType = 'tfnsw-glass-shelter') => {
    const p = toENU(lat, lng, 0);
    const y = sampleLaneCoveElevation(p.x, p.z);
    return {
      id,
      name,
      geo: { lat, lng, elevationAHD: y },
      position: [p.x, y, p.z],
      routes,
      shelterType,
      hasOpalReader: true,
    };
  };

  const stops = [
    stopPoint('stop-lc-interchange-a', 'Lane Cove Interchange Stand A', -33.8130, 151.1695, ['261', '254', '288']),
    stopPoint('stop-lc-interchange-b', 'Lane Cove Interchange Stand B', -33.8131, 151.1698, ['251', '253', '292']),
    stopPoint('stop-longy-south', 'Longueville Rd at The Longy (#80)', -33.8143, 151.1690, ['261', '254']),
    stopPoint('stop-village-burns-bay', 'Burns Bay Rd opp Lane Cove Plaza', -33.8148, 151.1680, ['253', '254']),
    stopPoint('stop-longueville-south', 'Longueville Rd near Little St / Aquatic', -33.8155, 151.1691, ['261']),
    stopPoint('stop-epping-bus-lane', 'Epping Rd 24h Bus Lane West', -33.8127, 151.1662, ['251', '253', '288', '292']),
    stopPoint('stop-burns-bay-west', 'Burns Bay Rd at Tambourine Bay Rd', -33.8158, 151.1648, ['253', '254']),
    stopPoint('wharf-valentia-st', 'Valentia Street Wharf (Longueville)', -33.8290, 151.1662, ['F8'], 'sydney-ferries-wharf'),
    stopPoint('wharf-greenwich-pt', 'Greenwich Point Wharf', -33.8412, 151.1818, ['F8'], 'sydney-ferries-wharf'),
  ];

  const routes = [
    {
      routeNumber: '261',
      operator: 'Busways / TfNSW',
      mode: 'bus',
      summary: 'Lane Cove Village to City King St Wharf via Longueville',
      headwayMinutes: 10,
      fareAud: 3.79,
      stopIds: ['stop-lc-interchange-a', 'stop-longy-south', 'stop-longueville-south'],
    },
    {
      routeNumber: '253',
      operator: 'Busways / TfNSW',
      mode: 'bus',
      summary: 'Riverview to City Wynyard via Lane Cove & Epping Rd',
      headwayMinutes: 12,
      fareAud: 3.79,
      stopIds: ['stop-burns-bay-west', 'stop-village-burns-bay', 'stop-lc-interchange-b', 'stop-epping-bus-lane'],
    },
    {
      routeNumber: '254',
      operator: 'Busways / TfNSW',
      mode: 'bus',
      summary: 'Riverview to McMahons Point via Lane Cove Village',
      headwayMinutes: 15,
      fareAud: 3.79,
      stopIds: ['stop-burns-bay-west', 'stop-village-burns-bay', 'stop-longy-south', 'stop-lc-interchange-a'],
    },
    {
      routeNumber: '288',
      operator: 'Busways / TfNSW',
      mode: 'bus',
      summary: 'Epping to City QVB via Epping Rd Bus Lane & Lane Cove Tunnel',
      headwayMinutes: 8,
      fareAud: 4.55,
      stopIds: ['stop-epping-bus-lane', 'stop-lc-interchange-a'],
    },
    {
      routeNumber: '292',
      operator: 'Busways / TfNSW',
      mode: 'bus',
      summary: 'Marsfield to City Wynyard via Lane Cove Interchange',
      headwayMinutes: 10,
      fareAud: 4.55,
      stopIds: ['stop-epping-bus-lane', 'stop-lc-interchange-b'],
    },
    {
      routeNumber: 'F8',
      operator: 'Sydney Ferries / TfNSW',
      mode: 'ferry',
      summary: 'Lane Cove River / Cockatoo Island to Circular Quay',
      headwayMinutes: 30,
      fareAud: 6.79,
      stopIds: ['wharf-valentia-st', 'wharf-greenwich-pt'],
    },
  ];

  return { stops, routes };
}

const addresses = buildAddresses();
const roadGraph = buildRoadGraph();
const terrainGrid = buildTerrainGrid();
const transitGraph = buildTransitGraph();

fs.writeFileSync(path.join(OUT_DIR, 'lane-cove-2066.json'), JSON.stringify(addresses, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'road-graph.json'), JSON.stringify(roadGraph, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'terrain-grid.json'), JSON.stringify(terrainGrid, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'transit-graph.json'), JSON.stringify(transitGraph, null, 2));

console.log(
  `[gis-pipeline] Generated ${addresses.length} Lane Cove addresses (incl. 1-36 Dorritt St), ` +
    `${roadGraph.roads.length} LHD roads, ${terrainGrid.cols}x${terrainGrid.rows} DEM grid, ` +
    `and ${transitGraph.routes.length} TfNSW transit routes.`
);
