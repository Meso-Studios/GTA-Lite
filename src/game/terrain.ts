// Pure simulation math for the 10km x 10km world, terrain/dunes, highway decks,
// sand physics, enhanced character movement, and weapon catalog.
// Zero Three.js dependencies so it can be deterministically unit-tested with node:test.

export const WORLD_HALF = 12000; // 15 mi x 15 mi (~24km x 24km) playable coastal region (-12000..+12000)
export const WORLD_MILES = 15;
export const WORLD_BOUNDS = {
  minX: -WORLD_HALF,
  maxX: WORLD_HALF,
  minZ: -WORLD_HALF,
  maxZ: WORLD_HALF,
} as const;

export const AIRSPACE_LIMIT = WORLD_HALF - 450; // 11,550m — full 15 mi x 15 mi airspace
export const AIRSPACE_CLAMP = WORLD_HALF - 200; // 11,800m hard outer safety rim

export const CORE_P = 114;
export const CORE_ROAD_W = 20;
export const CORE_NB = 9;
export const CORE_HALF = (CORE_NB * CORE_P) / 2; // 513
export const CORE_BLOCK_HALF = (CORE_P - CORE_ROAD_W) / 2; // 47
export const CORE_SIDEWALK_Y = 0.16;
export const CORE_PIER_X = -150;
export const CORE_PIER_END = 705;
export const OCEAN_WATER_Y = -0.42;

export const clampVal = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerpVal = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothVal = (a: number, b: number, v: number) => {
  const t = clampVal((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ highways, decks, multi-runway airport & military base
export interface AirportRunwayDef {
  id: string;
  label: string;
  cx: number;
  cz: number;
  length: number;
  width: number;
  yaw: number; // heading in radians (0 = +Z, PI/2 = +X)
  military?: boolean;
}

export const AIRPORT_RUNWAYS: readonly AirportRunwayDef[] = [
  // San Nova International Airport: 3 Runways (Parallel Heavy Commercial 28L/10R, 28R/10L + Crosswind 04/22)
  { id: '28L', label: 'RWY 28L / 10R', cx: 2250, cz: -240, length: 1640, width: 52, yaw: Math.PI / 2 },
  { id: '28R', label: 'RWY 28R / 10L', cx: 2250, cz: -520, length: 1640, width: 52, yaw: Math.PI / 2 },
  { id: '04',  label: 'RWY 04 / 22',   cx: 2100, cz: -840, length: 1120, width: 44, yaw: Math.PI / 2 - 0.34 },
  // Fort Nova Military Airfield: 2 Tactical Runways
  { id: 'MIL-1', label: 'FORT NOVA RWY 09L', cx: 7500, cz: -920, length: 1580, width: 46, yaw: Math.PI / 2, military: true },
  { id: 'MIL-2', label: 'FORT NOVA RWY 09R', cx: 7500, cz: -1240, length: 1420, width: 40, yaw: Math.PI / 2, military: true },
];

export const DECK = {
  H: 9.4,
  HALF_W: 12,
  RING: { w: -640, e: 640, n: -640, s: 620 },
  RAMP_N: { x: 0, z0: -628, z1: -500 },
  RAMP_E: { z: 0, x0: 500, x1: 628 },
  RAMP_W: { z: 0, x0: -628, x1: -500 },
  RAMP_S: { x: -342, z0: 500, z1: 608 },
  BRIDGE: { x: 300, z0: 620, z1: 2040 },
  // Outer 15-mile expressway network
  OUTER_RING: 5200,
  HW_HALF_W: 15,
  EXPRESS_END: 10600,
  ISLAND: { cx: 300, cz: 2420, r: 440 },
  AIRPORT: { x0: 1320, x1: 3180, z0: -1120, z1: -120, runwayZ: -240, runwayW: 52 },
  MILITARY: { x0: 6400, x1: 8600, z0: -1620, z1: 220, gateX: 6400, gateZ: -380 },
};

export interface HighwayCorridor {
  id: string;
  name: string;
  route: string;
  axis: 'x' | 'z';
  fixed: number;
  a0: number;
  a1: number;
  halfW: number;
  elevated: boolean;
  height: number;
}

export const OUTER_HIGHWAYS: HighwayCorridor[] = [
  // Cardinal 15-mile Interstates radiating from the Coastal Metro Core
  { id: 'north-exp', name: 'I-105 ALPINE FREEWAY', route: 'I-105', axis: 'z', fixed: 0, a0: -10200, a1: -652, halfW: 15, elevated: false, height: 0.14 },
  { id: 'west-exp',  name: 'I-95 WEST COASTAL FWY', route: 'I-95', axis: 'x', fixed: 0, a0: -10400, a1: -652, halfW: 15, elevated: false, height: 0.14 },
  { id: 'east-exp',  name: 'I-95 EAST HARBOR & BASE FWY', route: 'I-95', axis: 'x', fixed: 0, a0: 652, a1: 10200, halfW: 15, elevated: false, height: 0.14 },
  // Outer Metropolitan Beltway Loop (±5200m)
  { id: 'belt-n', name: 'I-405 NORTHERN BELTWAY', route: 'I-405', axis: 'x', fixed: -5200, a0: -5220, a1: 5220, halfW: 15, elevated: false, height: 0.14 },
  { id: 'belt-w', name: 'I-405 WESTERN BELTWAY',  route: 'I-405', axis: 'z', fixed: -5200, a0: -5220, a1: 3100, halfW: 15, elevated: false, height: 0.14 },
  { id: 'belt-e', name: 'I-405 EASTERN BELTWAY',  route: 'I-405', axis: 'z', fixed: 5200, a0: -5220, a1: 1100, halfW: 15, elevated: false, height: 0.14 },
  // Northern National Parks Scenic Highway (links Redwood Crest NP <-> Mount Nova <-> Emerald Canyon NP)
  { id: 'parks-hw', name: 'HWY 18 NATIONAL PARKS SCENIC BYWAY', route: 'HWY 18', axis: 'x', fixed: -7800, a0: -8200, a1: 8200, halfW: 13, elevated: false, height: 0.14 },
  // Pacific Coast Scenic Route 1 sweeping along Southwest Peninsula & Harbor Cove Village (terminates on dry Sunset Cove overlook!)
  { id: 'dune-s', name: 'ROUTE 1 PACIFIC COAST HWY', route: 'SR-1', axis: 'x', fixed: 2200, a0: -9200, a1: -1820, halfW: 13, elevated: false, height: 0.14 },
  // Coastal Connector linking West Beltway & Inner West Ring along Sunset Cove
  { id: 'coast-w', name: 'SUNSET COAST BOULEVARD', route: 'SR-1A', axis: 'x', fixed: 560, a0: -5200, a1: -652, halfW: 12, elevated: false, height: 0.14 },
  // Fort Nova Military Base Access Spur (from I-95 north to Fort Nova Main Gate)
  { id: 'mil-spur', name: 'FORT NOVA ACCESS ROAD', route: 'MIL-1', axis: 'z', fixed: 6260, a0: -480, a1: 15, halfW: 12, elevated: false, height: 0.14 },
  // Harbor Cove Village Coastal Spur
  { id: 'harbor-spur', name: 'HARBOR COVE ACCESS', route: 'CR-4', axis: 'z', fixed: -3800, a0: 2185, a1: 2780, halfW: 10, elevated: false, height: 0.14 },
];

export interface HighwayExitDef {
  id: string;
  exitNo: string;
  label: string;
  route: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  rampDir: 1 | -1; // side the exit ramp branches off
  panelIdx: number;
}

export const HIGHWAY_EXITS: readonly HighwayExitDef[] = [
  { id: 'ex_airport',    exitNo: 'EXIT 12', label: 'GTA STIX INTL AIRPORT · 3 RUNWAYS', route: 'I-95 E',   x: 1450,  z: 0,     axis: 'x', rampDir: -1, panelIdx: 3 },
  { id: 'ex_harbor_e',   exitNo: 'EXIT 18', label: 'PORT STIX CITY · EAST BELTWAY',     route: 'I-95 E',   x: 5200,  z: 0,     axis: 'x', rampDir: -1, panelIdx: 3 },
  { id: 'ex_fort_nova',  exitNo: 'EXIT 24', label: 'FORT NOVA MILITARY BASE',           route: 'I-95 E',   x: 6260,  z: 0,     axis: 'x', rampDir: -1, panelIdx: 3 },
  { id: 'ex_farms',      exitNo: 'EXIT 31', label: 'REDBARN FARMS · SUNCREST',          route: 'I-105 N',  x: 0,     z: -1850, axis: 'z', rampDir: 1,  panelIdx: 0 },
  { id: 'ex_belt_n',     exitNo: 'EXIT 42', label: 'I-405 BELTWAY · CAMPSITE',          route: 'I-105 N',  x: 0,     z: -5200, axis: 'z', rampDir: -1, panelIdx: 0 },
  { id: 'ex_campsite',   exitNo: 'EXIT 45', label: 'WHISPERING PINES CAMPSITE',         route: 'I-405 W',  x: -2450, z: -5200, axis: 'x', rampDir: -1, panelIdx: 0 },
  { id: 'ex_pinecrest',  exitNo: 'EXIT 51', label: 'PINECREST VILLAGE',                 route: 'I-405 W',  x: -4600, z: -5200, axis: 'x', rampDir: 1,  panelIdx: 1 },
  { id: 'ex_willowbrook',exitNo: 'EXIT 56', label: 'WILLOWBROOK VILLAGE',               route: 'I-405 E',  x: 4600,  z: -5200, axis: 'x', rampDir: 1,  panelIdx: 3 },
  { id: 'ex_mount_nova', exitNo: 'EXIT 64', label: 'MOUNT NOVA SUMMIT OVERLOOK',        route: 'I-105 N',  x: 0,     z: -7800, axis: 'z', rampDir: 1,  panelIdx: 0 },
  { id: 'ex_redwood_np', exitNo: 'EXIT 71', label: 'REDWOOD CREST NATIONAL PARK',       route: 'HWY 18 W', x: -5800, z: -7800, axis: 'x', rampDir: 1,  panelIdx: 1 },
  { id: 'ex_emerald_np', exitNo: 'EXIT 77', label: 'EMERALD CANYON NATIONAL PARK',      route: 'HWY 18 E', x: 5800,  z: -7800, axis: 'x', rampDir: 1,  panelIdx: 3 },
  { id: 'ex_mesa',       exitNo: 'EXIT 84', label: 'MESA SPRINGS VILLAGE',              route: 'I-95 W',   x: -7600, z: 0,     axis: 'x', rampDir: -1, panelIdx: 1 },
  { id: 'ex_harbor_cov', exitNo: 'EXIT 92', label: 'HARBOR COVE · SOLARA CITY',         route: 'SR-1 S',   x: -3800, z: 2200,  axis: 'x', rampDir: 1,  panelIdx: 2 },
];

export interface VillageZone {
  id: string;
  name: string;
  subtitle: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  biome: 'coastal' | 'alpine' | 'valley' | 'desert';
}

export const VILLAGE_ZONES: readonly VillageZone[] = [
  { id: 'harbor_cove',  name: 'HARBOR COVE VILLAGE',  subtitle: 'Coastal Fishing Village & Lighthouse', cx: -3800, cz: 2850,  rx: 260, rz: 220, biome: 'coastal' },
  { id: 'pinecrest',    name: 'PINECREST VILLAGE',    subtitle: 'Alpine Timber Town',                   cx: -4600, cz: -4400, rx: 280, rz: 240, biome: 'alpine' },
  { id: 'willowbrook',  name: 'WILLOWBROOK VILLAGE',  subtitle: 'Valley Farmstead Town',                cx: 4600,  cz: -4200, rx: 280, rz: 240, biome: 'valley' },
  { id: 'mesa_springs', name: 'MESA SPRINGS VILLAGE', subtitle: 'Red-Rock Desert Oasis Town',           cx: -7600, cz: -620,  rx: 270, rz: 230, biome: 'desert' },
];

export interface ExtraCityZone {
  id: 'port_stix' | 'solara_city';
  name: string;
  subtitle: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  theme: 'maritime_brick' | 'desert_modern';
}

export const EXTRA_CITIES: readonly ExtraCityZone[] = [
  {
    id: 'port_stix',
    name: 'PORT STIX',
    subtitle: 'Eastern Brick-Harbor & Skyline City',
    cx: 4380,
    cz: -480,
    rx: 340,
    rz: 320,
    theme: 'maritime_brick',
  },
  {
    id: 'solara_city',
    name: 'SOLARA CITY',
    subtitle: 'Western Sunbelt Art-Deco Metropolis',
    cx: -3600,
    cz: 1380,
    rx: 340,
    rz: 320,
    theme: 'desert_modern',
  },
];

/** Dedicated Downtown GTA STIX Metro Transit Bus Headquarters block (bi=5, bj=5). */
export const BUS_HQ_POS = { x: 114, z: 114 } as const;

export interface NationalParkZone {
  id: string;
  name: string;
  subtitle: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  visitorX: number;
  visitorZ: number;
  biome: 'redwood' | 'canyon';
}

export const NATIONAL_PARKS: readonly NationalParkZone[] = [
  {
    id: 'redwood_np',
    name: 'REDWOOD CREST NATIONAL PARK',
    subtitle: 'Ancient Giant Sequoias & Forest Trails',
    cx: -6400, cz: -7200, rx: 2400, rz: 1900,
    visitorX: -5800, visitorZ: -7460,
    biome: 'redwood',
  },
  {
    id: 'emerald_np',
    name: 'EMERALD CANYON NATIONAL PARK',
    subtitle: 'Sandstone Mesas, Stone Arch & Alpine Lake',
    cx: 6400, cz: -6800, rx: 2400, rz: 1900,
    visitorX: 5800, visitorZ: -7440,
    biome: 'canyon',
  },
];

export const CAMPSITE_ZONE = {
  id: 'forest_campsite',
  name: 'WHISPERING PINES CAMPSITE',
  cx: -2450,
  cz: -5850,
  r: 240,
} as const;

export const MOUNT_NOVA = {
  id: 'mount_nova_peak',
  name: 'MOUNT NOVA ALPINE PEAK',
  cx: 420,
  cz: -8700,
  rx: 2650,
  rz: 2150,
  peakHeight: 340,
  overlookX: 340,
  overlookZ: -7920,
} as const;

export const MILITARY_BASE = {
  id: 'fort_nova',
  name: 'FORT NOVA MILITARY BASE',
  x0: DECK.MILITARY.x0,
  x1: DECK.MILITARY.x1,
  z0: DECK.MILITARY.z0,
  z1: DECK.MILITARY.z1,
  cx: (DECK.MILITARY.x0 + DECK.MILITARY.x1) / 2,
  cz: (DECK.MILITARY.z0 + DECK.MILITARY.z1) / 2,
  gateX: DECK.MILITARY.gateX,
  gateZ: DECK.MILITARY.gateZ,
} as const;

export interface SuburbanZone {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export const SUBURBAN_ZONES: SuburbanZone[] = [
  { id: 'north_palms', name: 'NORTH PALMS COASTAL HILLS', x0: -520, x1: 520, z0: -1240, z1: -760 },
  { id: 'palmetto_heights', name: 'PALMETTO BAY SUBURBS', x0: -1240, x1: -760, z0: -520, z1: 420 },
  { id: 'bayview_suburbs', name: 'BAYVIEW MARINA ESTATES', x0: 760, x1: 1180, z0: 60, z1: 480 },
];

export interface RuralGasStationDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
}

export const RURAL_GAS_STATIONS: RuralGasStationDef[] = [
  { id: 'gas_north_exp', name: 'NORTH RIDGE FUEL & DINER', x: 76, z: -1850, yaw: -Math.PI / 2 },
  { id: 'gas_west_dunes', name: 'GOLDEN DUNES GAS & MART', x: -2450, z: -76, yaw: 0 },
  { id: 'gas_east_coast', name: 'BAYSIDE TRUCK STOP', x: 3850, z: 76, yaw: Math.PI },
  { id: 'gas_nw_belt', name: 'PINECREST HIGHWAY GAS', x: -3250, z: -5124, yaw: Math.PI },
  { id: 'gas_west_belt', name: 'CANYON ROUTE 95 FUEL', x: -5124, z: -2250, yaw: -Math.PI / 2 },
  { id: 'gas_east_belt', name: 'HARBOR BELTWAY GAS', x: 5124, z: -2450, yaw: Math.PI / 2 },
];

export function isInSuburbanZone(x: number, z: number, pad = 0): SuburbanZone | null {
  for (const s of SUBURBAN_ZONES) {
    if (x >= s.x0 - pad && x <= s.x1 + pad && z >= s.z0 - pad && z <= s.z1 + pad) return s;
  }
  return null;
}

export function villageAt(x: number, z: number, pad = 0): VillageZone | null {
  for (const v of VILLAGE_ZONES) {
    if (Math.abs(x - v.cx) <= v.rx + pad && Math.abs(z - v.cz) <= v.rz + pad) return v;
  }
  return null;
}

export function extraCityAt(x: number, z: number, pad = 0): ExtraCityZone | null {
  for (const ec of EXTRA_CITIES) {
    if (Math.abs(x - ec.cx) <= ec.rx + pad && Math.abs(z - ec.cz) <= ec.rz + pad) return ec;
  }
  return null;
}

export function nationalParkAt(x: number, z: number): NationalParkZone | null {
  for (const np of NATIONAL_PARKS) {
    const nx = (x - np.cx) / np.rx;
    const nz = (z - np.cz) / np.rz;
    if (nx * nx + nz * nz <= 1.0) return np;
  }
  return null;
}

export function isInMilitaryBase(x: number, z: number, pad = 0): boolean {
  const m = MILITARY_BASE;
  return x >= m.x0 - pad && x <= m.x1 + pad && z >= m.z0 - pad && z <= m.z1 + pad;
}

export function isInCampsite(x: number, z: number, pad = 0): boolean {
  return Math.hypot(x - CAMPSITE_ZONE.cx, z - CAMPSITE_ZONE.cz) <= CAMPSITE_ZONE.r + pad;
}

export function nearestRuralGasStation(x: number, z: number): { station: RuralGasStationDef; dist: number } {
  let best = RURAL_GAS_STATIONS[0];
  let bestD = Infinity;
  for (const st of RURAL_GAS_STATIONS) {
    const d = Math.hypot(x - st.x, z - st.z);
    if (d < bestD) {
      bestD = d;
      best = st;
    }
  }
  return { station: best, dist: bestD };
}

/** Returns true if (x, z) lies on one of the outer ground-level expressways. */
export function isOnOuterHighway(x: number, z: number, pad = 0): boolean {
  for (const h of OUTER_HIGHWAYS) {
    const hw = h.halfW + pad;
    if (h.axis === 'x') {
      if (Math.abs(z - h.fixed) <= hw && x >= h.a0 - pad && x <= h.a1 + pad) return true;
    } else {
      if (Math.abs(x - h.fixed) <= hw && z >= h.a0 - pad && z <= h.a1 + pad) return true;
    }
  }
  return false;
}

/** Distance from (x,z) to nearest outer expressway centerline (used to flatten terrain cleanly under highways). */
export function distToOuterHighway(x: number, z: number): number {
  let best = 1e9;
  for (const h of OUTER_HIGHWAYS) {
    let d: number;
    if (h.axis === 'x') {
      const cx = clampVal(x, h.a0, h.a1);
      d = Math.hypot(x - cx, z - h.fixed);
    } else {
      const cz = clampVal(z, h.a0, h.a1);
      d = Math.hypot(x - h.fixed, z - cz);
    }
    if (d < best) best = d;
  }
  return best;
}

/** Height of elevated decks & ramps if you are near that level (prevents snapping cars driving underneath). */
export function deckHeight(x: number, z: number, curY = 0): number {
  const { H, HALF_W, RING, BRIDGE } = DECK;
  const cands: number[] = [];
  const w = HALF_W;
  // Inner elevated ring
  if (Math.abs(x - RING.w) <= w && z >= RING.n - w && z <= RING.s + w) cands.push(H);
  if (Math.abs(x - RING.e) <= w && z >= RING.n - w && z <= RING.s + w) cands.push(H);
  if (Math.abs(z - RING.n) <= w && x >= RING.w - w && x <= RING.e + w) cands.push(H);
  if (Math.abs(z - RING.s) <= w && x >= RING.w - w && x <= RING.e + w) cands.push(H);
  // North, East, West, South access ramps onto inner ring
  if (Math.abs(x - DECK.RAMP_N.x) <= w && z >= DECK.RAMP_N.z0 && z <= DECK.RAMP_N.z1) {
    cands.push(H * clampVal((DECK.RAMP_N.z1 - z) / (DECK.RAMP_N.z1 - DECK.RAMP_N.z0), 0, 1));
  }
  if (Math.abs(z - DECK.RAMP_E.z) <= w && x >= DECK.RAMP_E.x0 && x <= DECK.RAMP_E.x1) {
    cands.push(H * clampVal((x - DECK.RAMP_E.x0) / (DECK.RAMP_E.x1 - DECK.RAMP_E.x0), 0, 1));
  }
  if (Math.abs(z - DECK.RAMP_W.z) <= w && x >= DECK.RAMP_W.x0 && x <= DECK.RAMP_W.x1) {
    cands.push(H * clampVal((DECK.RAMP_W.x1 - x) / (DECK.RAMP_W.x1 - DECK.RAMP_W.x0), 0, 1));
  }
  if (Math.abs(x - DECK.RAMP_S.x) <= w && z >= DECK.RAMP_S.z0 && z <= DECK.RAMP_S.z1) {
    cands.push(H * clampVal((z - DECK.RAMP_S.z0) / (DECK.RAMP_S.z1 - DECK.RAMP_S.z0), 0, 1));
  }
  // Outer highway interchange ramps descending cleanly from the inner ring onto the N/W/E expressways
  if (Math.abs(x - 0) <= w + 2 && z >= -790 && z <= -652) {
    cands.push(H * clampVal((z - -790) / (-652 - -790), 0, 1));
  }
  if (Math.abs(z - 0) <= w + 2 && x >= -790 && x <= -652) {
    cands.push(H * clampVal((x - -790) / (-652 - -790), 0, 1));
  }
  if (Math.abs(z - 0) <= w + 2 && x >= 652 && x <= 790) {
    cands.push(H * clampVal((790 - x) / (790 - 652), 0, 1));
  }
  // Cable-stayed Ocean Causeway Bridge & descent onto Nova Keys Island
  if (Math.abs(x - BRIDGE.x) <= w && z >= BRIDGE.z0 && z <= BRIDGE.z1) {
    if (z <= BRIDGE.z1 - 150) cands.push(H);
    else {
      const t = clampVal((BRIDGE.z1 - z) / 150, 0, 1);
      cands.push(1.8 + (H - 1.8) * t);
    }
  }
  let best = -1;
  for (const h of cands) {
    if (Math.abs(h - curY) < 4.5) best = Math.max(best, h);
  }
  return best > 0 ? best : 0;
}

// ------------------------------------------------------------------ 15-mile natural rugged coastline, beaches, forests & hills

export interface BeachZone {
  id: string;
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  style: 'boardwalk' | 'cove' | 'lagoon' | 'headland' | 'island';
}

export interface ForestZone {
  id: string;
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  biome: 'pine' | 'redwood' | 'oak' | 'palm';
  density: number;
}

export interface HillZone {
  id: string;
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  peakHeight: number;
}

export interface CoastalIslet {
  id: string;
  name: string;
  cx: number;
  cz: number;
  r: number;
  peakY: number;
}

export const COASTAL_ISLETS: readonly CoastalIslet[] = [
  { id: 'pelican_key', name: 'PELICAN KEY', cx: 1080, cz: 1960, r: 175, peakY: 11.5 },
  { id: 'palm_cay', name: 'PALM CAY', cx: -480, cz: 2180, r: 145, peakY: 8.2 },
  { id: 'beacon_atoll', name: 'BEACON ATOLL', cx: 2860, cz: 2680, r: 195, peakY: 14.0 },
];

export const BEACH_ZONES: readonly BeachZone[] = [
  { id: 'ocean_beach', name: 'OCEAN BEACH BOARDWALK', cx: -40, cz: 568, rx: 640, rz: 58, style: 'boardwalk' },
  { id: 'sunset_cove', name: 'SUNSET COVE BEACH', cx: -1450, cz: 1520, rx: 520, rz: 260, style: 'cove' },
  { id: 'emerald_cove', name: 'EMERALD COVE BEACH', cx: 3680, cz: 460, rx: 880, rz: 260, style: 'lagoon' },
  { id: 'coral_point', name: 'CORAL POINT BEACH', cx: 5280, cz: 1620, rx: 720, rz: 340, style: 'headland' },
  { id: 'nova_keys_beach', name: 'NOVA KEYS WHITE SANDS', cx: 300, cz: 2740, rx: 380, rz: 155, style: 'island' },
  { id: 'pelican_beach', name: 'PELICAN KEY COVE', cx: 1080, cz: 1960, rx: 170, rz: 170, style: 'island' },
  { id: 'harbor_cove_beach', name: 'HARBOR COVE SANDS', cx: -3920, cz: 3420, rx: 540, rz: 220, style: 'cove' },
];

export const FOREST_ZONES: readonly ForestZone[] = [
  { id: 'whispering_pines', name: 'WHISPERING PINES FOREST', cx: -2450, cz: -5650, rx: 1850, rz: 1350, biome: 'pine', density: 1.05 },
  { id: 'redwood_ridge', name: 'REDWOOD CREST ANCIENT GROVE', cx: -6400, cz: -7200, rx: 2250, rz: 1780, biome: 'redwood', density: 1.15 },
  { id: 'alpine_timberline', name: 'MOUNT NOVA PINE TIMBERLINE', cx: 1680, cz: -5400, rx: 1650, rz: 1220, biome: 'pine', density: 0.98 },
  { id: 'emerald_woodland', name: 'EMERALD HILLS WOODLAND', cx: 4250, cz: -2250, rx: 1220, rz: 780, biome: 'oak', density: 0.92 },
  { id: 'palm_hammock', name: 'PALM HAMMOCK COASTAL RESERVE', cx: 4720, cz: 820, rx: 780, rz: 580, biome: 'palm', density: 0.85 },
  { id: 'pinecrest_woods', name: 'PINECREST FOOTHILLS WOODS', cx: -3200, cz: -2600, rx: 1120, rz: 760, biome: 'pine', density: 0.9 },
];

export const HILL_ZONES: readonly HillZone[] = [
  { id: 'west_foothills', name: 'WESTERN COASTAL RANGE', cx: -3400, cz: -6600, rx: 1900, rz: 1350, peakHeight: 92 },
  { id: 'emerald_canyon_mesas', name: 'EMERALD CANYON MESAS', cx: 6650, cz: -6700, rx: 2100, rz: 1550, peakHeight: 112 },
  { id: 'east_bluffs', name: 'EMERALD COASTAL BLUFFS', cx: 5220, cz: -2550, rx: 1150, rz: 980, peakHeight: 54 },
  { id: 'redrock_mesas', name: 'REDROCK CANYON MESAS', cx: -7800, cz: -2950, rx: 1850, rz: 1420, peakHeight: 78 },
  { id: 'coral_overlook', name: 'CORAL POINT OVERLOOK', cx: 5180, cz: 1020, rx: 680, rz: 520, peakHeight: 34 },
];

export type FarmCropKind = 'wheat' | 'corn' | 'vineyard' | 'alfalfa';

export interface FarmZone {
  id: string;
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  crop: FarmCropKind;
  barnOffset: [number, number];
}

export const FARM_ZONES: readonly FarmZone[] = [
  { id: 'redbarn_valley', name: 'REDBARN VALLEY FARMS', cx: -860, cz: -1950, rx: 360, rz: 270, crop: 'wheat', barnOffset: [-58, -44] },
  { id: 'suncrest_orchards', name: 'SUNCREST ORCHARDS & DAIRY', cx: 880, cz: -1920, rx: 370, rz: 270, crop: 'corn', barnOffset: [54, -46] },
  { id: 'emerald_vineyards', name: 'EMERALD CREEK VINEYARDS', cx: 3820, cz: -1480, rx: 340, rz: 240, crop: 'vineyard', barnOffset: [-52, -38] },
  { id: 'golden_harvest', name: 'GOLDEN HARVEST RANCH', cx: -2150, cz: -1620, rx: 330, rz: 250, crop: 'wheat', barnOffset: [48, -40] },
  { id: 'highland_homestead', name: 'WILLOWBROOK HOMESTEAD FARMS', cx: 3650, cz: -3850, rx: 340, rz: 250, crop: 'alfalfa', barnOffset: [-54, 42] },
];

/** Deterministic smooth 2D trigonometric fractal noise in [-1, 1] for organic jagged coastlines & ridges. */
function coastFbm(u: number, seed = 0): number {
  return (
    Math.sin(u * 0.00095 + seed) * 0.52 +
    Math.sin(u * 0.0026 - seed * 1.7 + 1.1) * 0.28 +
    Math.cos(u * 0.0065 + seed * 0.6) * 0.14 +
    Math.sin(u * 0.0145 - seed * 2.1) * 0.06
  );
}

/** Organic sculpted radius for Nova Keys Resort Island and offshore islets. */
export function islandRadiusAt(baseR: number, angle: number, seed = 0): number {
  const lobe =
    Math.sin(angle * 3 + seed) * 0.095 +
    Math.cos(angle * 5 - seed * 1.4) * 0.055 +
    Math.sin(angle * 8 + seed * 2.2) * 0.025;
  return baseR * (1 + lobe);
}

/**
 * Sweeping natural coastal-city shoreline Z coordinate at world X across the 15-mile coast:
 * - Downtown San Nova hugs a crescent golden bay (z ≈ 612)
 * - West: Sweeps around Sunset Cove Bay into the Harbor Cove & Golden Dunes Peninsula
 * - East: Curves past San Nova International Airport Peninsula, Coral Point Headland, and Fort Nova Coastal Base!
 */
export function coastlineZAt(x: number): number {
  // Downtown Ocean Beach crescent stays right around z = 612
  if (x >= -640 && x <= 560) {
    const gentle = Math.sin((x + 60) * 0.0042) * 6 + Math.cos(x * 0.011) * 3;
    return 612 + gentle;
  }
  // West: Sweeping Sunset Cove Bay -> Harbor Cove Village Peninsula -> Pacific Coast cliffs
  if (x < -640) {
    const t = smoothVal(-640, -2400, x);
    const peninsulaBase = lerpVal(612, 4680, t);
    const sunsetCoveIndent = -Math.exp(-Math.pow((x + 1480) / 480, 2)) * 680;
    const harborCoveBay = -Math.exp(-Math.pow((x + 3880) / 520, 2)) * 1020;
    const farWestSweep = smoothVal(-6800, -10600, x) * -1400;
    const rugged = coastFbm(x, 0.7) * 520 * smoothVal(-640, -1350, x);
    return peninsulaBase + sunsetCoveIndent + harborCoveBay + farWestSweep + rugged;
  }
  // East: Airport Bayfront -> Emerald Cove Lagoon -> Coral Point Headland -> Fort Nova Military Peninsula
  const airportShelf = Math.exp(-Math.pow((x - 2100) / 740, 2)) * 220;
  const emeraldBay = -Math.exp(-Math.pow((x - 3500) / 520, 2)) * 310;
  const coralPeninsula = Math.exp(-Math.pow((x - 5260) / 680, 2)) * 1280;
  const fortNovaShelf = Math.exp(-Math.pow((x - 7500) / 1450, 2)) * 580;
  const eastFade = smoothVal(560, 1200, x);
  const rugged = coastFbm(x, 2.3) * 290 * eastFade;
  return 624 + airportShelf + emeraldBay + coralPeninsula + fortNovaShelf + rugged;
}

/** True if (x, z) is beyond the rugged natural ocean perimeter of the 15-mile San Nova coastal landmass. */
export function isOuterPerimeterOcean(x: number, z: number): boolean {
  const westEdge = -10950 + coastFbm(z, 3.1) * 480;
  if (x < westEdge) return true;
  const eastEdge = 10950 + coastFbm(z, 5.2) * 510;
  if (x > eastEdge) return true;
  const northEdge = -11150 + coastFbm(x, 1.9) * 380;
  if (z < -11480) return true;
  if (z < northEdge && Math.abs(x) > 220) return true;
  return false;
}

/**
 * Signed distance (meters) from the exact shoreline across the entire 15-mile coastal landmass & offshore islands:
 *   > 0 : dry inland ground
 *   = 0 : exact water's edge (matches isOceanAt 1:1)
 *   < 0 : offshore open ocean
 */
export function signedCoastDistanceAt(x: number, z: number): number {
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx;
  const dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  let best = islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4) - di;

  for (let i = 0; i < COASTAL_ISLETS.length; i++) {
    const it = COASTAL_ISLETS[i];
    const dx = x - it.cx;
    const dz = z - it.cz;
    const d = Math.hypot(dx, dz);
    const isletDist = islandRadiusAt(it.r, Math.atan2(dz, dx), 1.7 + i * 2.1) - d;
    if (isletDist > best) best = isletDist;
  }

  const dSouth = coastlineZAt(x) - z;
  const dWest = x - (-10950 + coastFbm(z, 3.1) * 480);
  const dEast = (10950 + coastFbm(z, 5.2) * 510) - x;
  const northEdge = -11150 + coastFbm(x, 1.9) * 380;
  const dNorth = Math.abs(x) > 220 ? Math.min(z - -11480, z - northEdge) : z - -11480;
  const dMain = Math.min(dSouth, dWest, dEast, dNorth);
  return dMain > best ? dMain : best;
}

/** Smooth deep seafloor profile below OCEAN_WATER_Y so seabed never z-fights the ocean surface at distance. */
export function oceanSeabedYAt(x: number, z: number): number {
  const sd = signedCoastDistanceAt(x, z);
  const offshore = Math.max(0, -sd);
  return lerpVal(OCEAN_WATER_Y, -14.0, smoothVal(0, 240, offshore));
}

/**
 * Returns true only if an ocean mesh quad touches ocean or lies within `margin` meters of a shoreline.
 * Purely inland quads are omitted so the ocean plane can never bleed through inland terrain or flat city zones.
 */
export function shouldIncludeOceanQuad(x0: number, z0: number, x1: number, z1: number, margin = 140): boolean {
  const xm = (x0 + x1) * 0.5;
  const zm = (z0 + z1) * 0.5;
  return (
    signedCoastDistanceAt(x0, z0) <= margin ||
    signedCoastDistanceAt(x1, z0) <= margin ||
    signedCoastDistanceAt(x0, z1) <= margin ||
    signedCoastDistanceAt(x1, z1) <= margin ||
    signedCoastDistanceAt(xm, zm) <= margin
  );
}

/** True if (x, z) is in the open ocean bay or rugged perimeter sea (non-land water). */
export function isOceanAt(x: number, z: number): boolean {
  // Nova Keys Resort Island
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx;
  const dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  if (di < islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4)) return false;

  // Offshore coastal islets
  for (let i = 0; i < COASTAL_ISLETS.length; i++) {
    const it = COASTAL_ISLETS[i];
    const dx = x - it.cx;
    const dz = z - it.cz;
    if (Math.hypot(dx, dz) < islandRadiusAt(it.r, Math.atan2(dz, dx), 1.7 + i * 2.1)) return false;
  }

  if (isOuterPerimeterOcean(x, z)) return true;
  return z > coastlineZAt(x);
}

/** Returns the named forest biome covering (x, z), if any, with organic natural woodland borders. */
export function forestAt(x: number, z: number): ForestZone | null {
  for (let i = 0; i < FOREST_ZONES.length; i++) {
    const f = FOREST_ZONES[i];
    const dx = x - f.cx;
    const dz = z - f.cz;
    const nx = dx / f.rx;
    const nz = dz / f.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 > 1.75) continue;
    const ang = Math.atan2(nz, nx);
    const seed = 1.3 + i * 2.17;
    const lobes =
      Math.sin(ang * 3 + seed) * 0.16 +
      Math.cos(ang * 5 - seed * 1.3) * 0.11 +
      Math.sin(ang * 7 + seed * 0.8) * 0.06;
    const spatial =
      coastFbm(x * 1.35 + z * 0.65, seed) * 0.16 +
      coastFbm(z * 1.4 - x * 0.75, seed + 4.1) * 0.12;
    const boundary = Math.max(0.45, 0.94 + lobes + spatial);
    if (r2 <= boundary * boundary) return f;
  }
  return null;
}

/** Returns the named beach zone covering (x, z), if any. */
export function beachAt(x: number, z: number): BeachZone | null {
  for (const b of BEACH_ZONES) {
    const nx = (x - b.cx) / b.rx;
    const nz = (z - b.cz) / b.rz;
    if (nx * nx + nz * nz <= 1.0) return b;
  }
  return null;
}

/** Returns the rural farm zone covering (x, z), if any. */
export function farmAt(x: number, z: number, pad = 0): FarmZone | null {
  for (let i = 0; i < FARM_ZONES.length; i++) {
    const f = FARM_ZONES[i];
    if (Math.abs(x - f.cx) <= f.rx + pad && Math.abs(z - f.cz) <= f.rz + pad) {
      return f;
    }
  }
  return null;
}

/** Returns crop-plot classification ('crop' | 'pasture' | 'lane' | 'yard' | null) inside a rural farm zone. */
export function farmCropFieldAt(x: number, z: number): { farm: FarmZone; plot: 'crop' | 'pasture' | 'lane' | 'yard'; plotIndex: number } | null {
  const f = farmAt(x, z, 0);
  if (!f) return null;
  const lx = x - f.cx;
  const lz = z - f.cz;
  if (Math.abs(lx) < 11 || Math.abs(lz) < 11) {
    return { farm: f, plot: 'lane', plotIndex: 0 };
  }
  const bdx = lx - f.barnOffset[0];
  const bdz = lz - f.barnOffset[1];
  if (Math.abs(bdx) < 42 && Math.abs(bdz) < 34) {
    return { farm: f, plot: 'yard', plotIndex: 0 };
  }
  const qx = lx >= 0 ? 1 : 0;
  const qz = lz >= 0 ? 1 : 0;
  const plotIndex = qz * 2 + qx;
  const barnQ = (f.barnOffset[1] >= 0 ? 1 : 0) * 2 + (f.barnOffset[0] >= 0 ? 1 : 0);
  if (plotIndex === barnQ) {
    return { farm: f, plot: 'pasture', plotIndex };
  }
  return { farm: f, plot: 'crop', plotIndex };
}

/** Smooth continuous procedural terrain height for the 15 mi x 15 mi coastal region. Core city is 0. */
export function terrainHeightAt(x: number, z: number): number {
  // Nova Keys Island (southern ocean causeway destination) — exact shoreline transition at OCEAN_WATER_Y
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx;
  const dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  const islR = islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4);
  if (di < islR) {
    const inward = (islR - di) / Math.max(1, islR);
    const mound = Math.sin(x * 0.011) * Math.cos(z * 0.011) * 2.4 + 3.4;
    return lerpVal(OCEAN_WATER_Y, mound, smoothVal(0, 0.32, inward));
  }

  // Offshore scenic islets — exact shoreline transition at OCEAN_WATER_Y
  for (let i = 0; i < COASTAL_ISLETS.length; i++) {
    const it = COASTAL_ISLETS[i];
    const dx = x - it.cx;
    const dz = z - it.cz;
    const d = Math.hypot(dx, dz);
    const r = islandRadiusAt(it.r, Math.atan2(dz, dx), 1.7 + i * 2.1);
    if (d < r) {
      const inward = (r - d) / Math.max(1, r);
      const ridge = it.peakY * smoothVal(0, 0.72, inward) + Math.sin(x * 0.025 + z * 0.02) * 1.1 * inward;
      return lerpVal(OCEAN_WATER_Y, Math.max(0.4, ridge), smoothVal(0, 0.28, inward));
    }
  }

  // Open ocean seabed slopes smoothly from OCEAN_WATER_Y at the coastline down to -14m deep seafloor
  if (isOceanAt(x, z)) return oceanSeabedYAt(x, z);

  // Core coastal city blocks stay dead-flat at 0; beachfront gently slopes into OCEAN_WATER_Y at exact coastlineZAt(x)
  const coastZ = coastlineZAt(x);
  if (Math.abs(x) <= 720 && z >= -720 && z <= coastZ) {
    if (z <= 526) return 0;
    const beachSpan = Math.max(24, coastZ - 526);
    const shoreT = clampVal((z - 526) / beachSpan, 0, 1);
    // Gentle flat dry beach down to surf line, then smooth dip into water level
    return shoreT < 0.72 ? 0 : lerpVal(0, OCEAN_WATER_Y, smoothVal(0.72, 1.0, shoreT));
  }

  // Smooth transition away from the flat coastal city core
  const dxCore = Math.max(0, Math.abs(x) - 720);
  const dzCore = z < -720 ? -720 - z : z > 526 ? z - 526 : 0;
  const coreFade = smoothVal(0, 280, Math.hypot(dxCore, dzCore));

  // Flatten smoothly along all outer expressways & interchanges
  const hwDist = distToOuterHighway(x, z);
  const hwFlatten = smoothVal(85, 220, hwDist);

  // Flatten cleanly under San Nova International Airport (all 3 runways + terminal + connector)
  const ap = DECK.AIRPORT;
  const apDx = x < ap.x0 - 50 ? ap.x0 - 50 - x : x > ap.x1 + 50 ? x - (ap.x1 + 50) : 0;
  const apDz = z < ap.z0 - 50 ? ap.z0 - 50 - z : z > ap.z1 + 140 ? z - (ap.z1 + 140) : 0;
  const apDist = Math.hypot(apDx, apDz);
  if (apDist <= 0.1) return 0;
  const apFlatten = smoothVal(0, 180, apDist);

  // Flatten cleanly under Fort Nova Military Base (twin runways, hangars, barracks & checkpoint)
  const mb = MILITARY_BASE;
  const mbDx = x < mb.x0 - 60 ? mb.x0 - 60 - x : x > mb.x1 + 60 ? x - (mb.x1 + 60) : 0;
  const mbDz = z < mb.z0 - 60 ? mb.z0 - 60 - z : z > mb.z1 + 60 ? z - (mb.z1 + 60) : 0;
  const mbDist = Math.hypot(mbDx, mbDz);
  if (mbDist <= 0.1) return 0;
  const mbFlatten = smoothVal(0, 220, mbDist);

  // Flatten cleanly under all 3 coastal suburban neighborhoods
  let subDist = 1e9;
  for (const s of SUBURBAN_ZONES) {
    const sx = x < s.x0 - 20 ? s.x0 - 20 - x : x > s.x1 + 20 ? x - (s.x1 + 20) : 0;
    const sz = z < s.z0 - 20 ? s.z0 - 20 - z : z > s.z1 + 20 ? z - (s.z1 + 20) : 0;
    const d = Math.hypot(sx, sz);
    if (d < subDist) subDist = d;
  }
  if (subDist <= 0.1) return 0;
  const subFlatten = smoothVal(0, 100, subDist);

  // Flatten cleanly under all 4 small villages
  let vilDist = 1e9;
  for (const v of VILLAGE_ZONES) {
    const vx = Math.max(0, Math.abs(x - v.cx) - (v.rx + 25));
    const vz = Math.max(0, Math.abs(z - v.cz) - (v.rz + 25));
    const d = Math.hypot(vx, vz);
    if (d < vilDist) vilDist = d;
  }
  if (vilDist <= 0.1) return 0;
  const vilFlatten = smoothVal(0, 140, vilDist);

  // Flatten cleanly under the 2 regional cities (Port Stix & Solara City)
  let extraCityDist = 1e9;
  for (const ec of EXTRA_CITIES) {
    const ex = Math.max(0, Math.abs(x - ec.cx) - (ec.rx + 35));
    const ez = Math.max(0, Math.abs(z - ec.cz) - (ec.rz + 35));
    const d = Math.hypot(ex, ez);
    if (d < extraCityDist) extraCityDist = d;
  }
  if (extraCityDist <= 0.1) return 0;
  const extraCityFlatten = smoothVal(0, 170, extraCityDist);

  // Flatten cleanly under Whispering Pines Forest Campsite & National Park Visitor Plazas
  const campDist = Math.max(0, Math.hypot(x - CAMPSITE_ZONE.cx, z - CAMPSITE_ZONE.cz) - (CAMPSITE_ZONE.r - 20));
  const campFlatten = 0.12 + 0.88 * smoothVal(0, 140, campDist);
  let parkCenterDist = 1e9;
  for (const np of NATIONAL_PARKS) {
    const d = Math.hypot(x - np.visitorX, z - np.visitorZ);
    if (d < parkCenterDist) parkCenterDist = d;
  }
  const parkPlazaFlatten = smoothVal(75, 195, parkCenterDist);

  // Flatten cleanly under rural highway gas stations / truck stops
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 64) return 0;
  const gasFlatten = smoothVal(64, 145, gasNear.dist);

  // Flatten around outer satellite landmarks
  const landmarkDist = Math.min(
    Math.hypot(x - -2200, z - 1200),
    Math.hypot(x - 0, z - -3400),
    Math.hypot(x - 0, z - -5200),
    Math.hypot(x - -5200, z - 0),
    Math.hypot(x - 5200, z - 0),
  );
  const lmFlatten = smoothVal(95, 220, landmarkDist);

  // Base biome undulation
  const desertWestEdge = -1120 + coastFbm(z, 4.1) * 240;
  let h = 0;
  if (x < desertWestEdge && z > -3400) {
    // Golden Dunes & Western Red-Rock Foothills
    const d1 = Math.sin(x * 0.0042 + z * 0.0024) * 8.4;
    const d2 = Math.cos(x * 0.0094 - z * 0.0064) * 3.9;
    const d3 = Math.sin((x + z) * 0.019) * 1.4;
    h = Math.max(0.25, 7.6 + d1 + d2 + d3);
  } else if (z < -740) {
    // Northern San Nova Hills, National Parks & Alpine Highlands
    const n1 = Math.sin(x * 0.0024 + 0.4) * Math.cos(z * 0.0028) * 14;
    const n2 = Math.sin(x * 0.0064 + z * 0.0052) * 7.5;
    const ridgeNoise = Math.abs(Math.sin(x * 0.0018 - z * 0.0023)) * 12;
    const rise = smoothVal(-900, -7800, z) * 48;
    h = Math.max(0, 21.5 + n1 + n2 + ridgeNoise + rise);
  } else {
    // Eastern Coastal Hills, Emerald Bluffs & Coral Point Headland
    const e1 = Math.sin(x * 0.0036 + z * 0.0032) * 11.5;
    const e2 = Math.cos(x * 0.0078 - z * 0.0056) * 4.8;
    h = Math.max(0, 5.4 + e1 + e2);
  }

  // Countryside micro-undulation
  const microRoll =
    Math.sin(x * 0.015 + z * 0.012) * 1.05 +
    Math.cos(x * 0.028 - z * 0.024) * 0.45;
  h = Math.max(0, h + microRoll);

  // Gently level agricultural farmstead valleys
  let farmFlatten = 1.0;
  for (let i = 0; i < FARM_ZONES.length; i++) {
    const fm = FARM_ZONES[i];
    const fx = Math.max(0, Math.abs(x - fm.cx) - (fm.rx - 30));
    const fz = Math.max(0, Math.abs(z - fm.cz) - (fm.rz - 30));
    const fd = Math.hypot(fx, fz);
    if (fd < 150) {
      const k = 0.24 + 0.76 * smoothVal(0, 150, fd);
      if (k < farmFlatten) farmFlatten = k;
    }
  }
  h *= farmFlatten;

  // Sculpted Named Mountain Ridges & Coastal Hills
  for (const hz of HILL_ZONES) {
    const nx = (x - hz.cx) / hz.rx;
    const nz = (z - hz.cz) / hz.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 < 1.35) {
      const dome = Math.exp(-r2 * 2.15);
      const ridgeCrest = 0.78 + 0.22 * (1 - Math.abs(Math.sin(x * 0.0038 - z * 0.0032)));
      h += hz.peakHeight * dome * ridgeCrest;
    }
  }

  // MASSIVE MOUNT NOVA ALPINE MASSIF (340m+ snow-capped peak with twin dramatic ridges!)
  {
    const m = MOUNT_NOVA;
    const nx = (x - m.cx) / m.rx;
    const nz = (z - m.cz) / m.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 < 1.85) {
      const mainPeak = Math.exp(-r2 * 2.35);
      // Secondary dramatic west shoulder peak & east glacial ridge
      const s1x = (x - (m.cx - 880)) / (m.rx * 0.56);
      const s1z = (z - (m.cz + 380)) / (m.rz * 0.54);
      const shoulder1 = Math.exp(-(s1x * s1x + s1z * s1z) * 2.6) * 0.56;
      const s2x = (x - (m.cx + 960)) / (m.rx * 0.52);
      const s2z = (z - (m.cz - 240)) / (m.rz * 0.52);
      const shoulder2 = Math.exp(-(s2x * s2x + s2z * s2z) * 2.6) * 0.62;
      const crag = 0.84 + 0.16 * (1 - Math.abs(Math.sin(x * 0.0029 + z * 0.0023))) + Math.cos(x * 0.0072 - z * 0.0061) * 0.04;
      h += m.peakHeight * (mainPeak + shoulder1 * 0.45 + shoulder2 * 0.48) * crag;
    }
  }

  // Natural tapering down toward every rugged coastline & beach cove (meets OCEAN_WATER_Y cleanly at exact shore!)
  const distToSouthCoast = coastZ - z;
  if (distToSouthCoast < 230) {
    const beachSlope = smoothVal(0, 210, Math.max(0, distToSouthCoast));
    h *= beachSlope;
  }
  // Steep dramatic coastal bluffs along west/east/north perimeter edges tapering into ocean
  const westEdgeDist = x - (-10950 + coastFbm(z, 3.1) * 480);
  const eastEdgeDist = (10950 + coastFbm(z, 5.2) * 510) - x;
  const northEdgeDist = z - (-11150 + coastFbm(x, 1.9) * 380);
  const edgeDist = Math.min(westEdgeDist, eastEdgeDist, Math.abs(x) > 220 ? northEdgeDist : 999);
  if (edgeDist < 260) {
    h *= smoothVal(0, 210, Math.max(0, edgeDist));
  }

  const landH = h * coreFade * hwFlatten * lmFlatten * apFlatten * mbFlatten * subFlatten * vilFlatten * extraCityFlatten * gasFlatten * campFlatten * parkPlazaFlatten;
  // Smooth shoreline ramp in the final 45m before water's edge so land never forms a hard cliff or floats over the sea
  const nearShore = Math.min(Math.max(0, distToSouthCoast), Math.max(0, edgeDist));
  if (nearShore < 48) {
    return lerpVal(OCEAN_WATER_Y, landH, smoothVal(0, 48, nearShore));
  }
  return landH;
}

/** Surface normal approximation from terrainHeightAt (for vehicle pitch/roll on dunes/hills/mountains). */
export function terrainSlopeAt(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 2.0;
  const hL = terrainHeightAt(x - e, z);
  const hR = terrainHeightAt(x + e, z);
  const hD = terrainHeightAt(x, z - e);
  const hU = terrainHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

export type SurfaceType = 'highway' | 'road' | 'sidewalk' | 'sand' | 'wet_sand' | 'grass' | 'dirt' | 'water' | 'pier';

export function surfaceAt(x: number, z: number, curY = 0): SurfaceType {
  if (deckHeight(x, z, curY) > 0) return 'highway';
  if (isOnOuterHighway(x, z, 1)) return 'highway';
  const ap = DECK.AIRPORT;
  if (x >= ap.x0 && x <= ap.x1 && z >= ap.z0 && z <= ap.z1) return 'road';
  if (isInMilitaryBase(x, z, 0)) return 'road';
  if (z > 606 && z <= CORE_PIER_END && Math.abs(x - CORE_PIER_X) < 5) return 'pier';
  if (isOceanAt(x, z)) return 'water';
  // Core city blocks & streets
  if (Math.abs(x) <= CORE_HALF + 16 && z >= -CORE_HALF - 16 && z <= CORE_HALF + 16) {
    const ax = x + CORE_HALF;
    const az = z + CORE_HALF;
    const bi = Math.floor(ax / CORE_P);
    const bj = Math.floor(az / CORE_P);
    if (bi >= 0 && bi < CORE_NB && bj >= 0 && bj < CORE_NB) {
      const cx = (bi - (CORE_NB - 1) / 2) * CORE_P;
      const cz = (bj - (CORE_NB - 1) / 2) * CORE_P;
      if (Math.abs(x - cx) < CORE_BLOCK_HALF && Math.abs(z - cz) < CORE_BLOCK_HALF) return 'sidewalk';
      return 'road';
    }
    return 'sidewalk';
  }
  // Regional cities (Port Stix & Solara City) paved grids
  const ec = extraCityAt(x, z);
  if (ec) {
    const lx = ((x - (ec.cx - 270)) % 108 + 108) % 108;
    const lz = ((z - (ec.cz - 270)) % 108 + 108) % 108;
    if (lx < 11 || lx > 97 || lz < 11 || lz > 97) return 'road';
    return 'sidewalk';
  }
  // Small village paved main streets
  const vil = villageAt(x, z);
  if (vil) {
    if (Math.abs(x - vil.cx) < 11 || Math.abs(z - vil.cz) < 11) return 'road';
    return 'sidewalk';
  }
  // Rural highway gas station paved aprons
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 46) return 'road';
  // Suburban neighborhoods
  const sub = isInSuburbanZone(x, z);
  if (sub) {
    const lx = ((x - sub.x0) % 100 + 100) % 100;
    const lz = ((z - sub.z0) % 100 + 100) % 100;
    if (lx < 12 || lx > 88 || lz < 12 || lz > 88) return 'road';
    return 'sidewalk';
  }
  // Nova Keys Resort Island beach rim
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx, dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  const islR = islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4);
  if (di < islR) {
    if (di > islR - 42) return 'wet_sand';
    if (di > islR - 155) return 'sand';
    return 'grass';
  }
  // Offshore coastal islets
  for (let i = 0; i < COASTAL_ISLETS.length; i++) {
    const it = COASTAL_ISLETS[i];
    const dx = x - it.cx, dz = z - it.cz;
    const d = Math.hypot(dx, dz);
    const r = islandRadiusAt(it.r, Math.atan2(dz, dx), 1.7 + i * 2.1);
    if (d < r) return d > r - 28 ? 'wet_sand' : d > r - 76 ? 'sand' : 'grass';
  }
  // Dynamic natural sandy shoreline band along EVERY southern cove & beach
  const coastZ = coastlineZAt(x);
  const shoreDist = coastZ - z;
  if (x >= -640 && x <= 560 && z >= 522 && z <= coastZ + 4) {
    return z >= 596 ? 'wet_sand' : 'sand';
  }
  if (shoreDist >= -2 && shoreDist <= 145) {
    return shoreDist <= 30 ? 'wet_sand' : 'sand';
  }
  // Fertile agricultural farmstead pastures & fields override surrounding desert/scrub
  const farmPlot = farmCropFieldAt(x, z);
  if (farmPlot) {
    return farmPlot.plot === 'pasture' ? 'grass' : 'dirt';
  }
  // Western Golden Dunes & Desert Mesas
  const desertWestEdge = -1120 + coastFbm(z, 4.1) * 240;
  const desertNorthEdge = -2800 + coastFbm(x, 2.7) * 320;
  if (x < desertWestEdge) {
    if (shoreDist < 190) return 'wet_sand';
    if (z < desertNorthEdge) return terrainHeightAt(x, z) > 45 ? 'dirt' : 'grass';
    return 'sand';
  }
  const h = terrainHeightAt(x, z);
  if (h > 48) return 'dirt';
  return 'grass';
}

/** 0 = firm pavement/grass, 0.35 = wet shoreline sand, 0.75..1.0 = deep dry beach/dune sand. */
export function sandFactorAt(x: number, z: number, curY = 0): number {
  const s = surfaceAt(x, z, curY);
  if (s === 'wet_sand') return 0.4;
  if (s === 'sand') {
    const duneDepth = x < -1150 && z > -2600 ? clampVal(0.8 + Math.abs(Math.sin(x * 0.013 + z * 0.011)) * 0.2, 0.8, 1.0) : 0.72;
    return duneDepth;
  }
  return 0;
}

export function districtNameAt(x: number, z: number, curY = 0): string {
  if (deckHeight(x, z, curY) > 2) {
    if (Math.abs(x - DECK.BRIDGE.x) <= 24 && z > DECK.BRIDGE.z0) return 'OCEAN CAUSEWAY BRIDGE';
    return 'INNER RING EXPRESSWAY';
  }
  if (isInMilitaryBase(x, z, 30)) return MILITARY_BASE.name;
  if (isInCampsite(x, z, 40)) return CAMPSITE_ZONE.name;
  const ec = extraCityAt(x, z, 40);
  if (ec) return ec.name;
  const vil = villageAt(x, z, 45);
  if (vil) return vil.name;
  // Mount Nova high-altitude massif
  const mnDist = Math.hypot((x - MOUNT_NOVA.cx) / MOUNT_NOVA.rx, (z - MOUNT_NOVA.cz) / MOUNT_NOVA.rz);
  if (mnDist < 0.78 && terrainHeightAt(x, z) > 65) return MOUNT_NOVA.name;
  const np = nationalParkAt(x, z);
  if (np && !isOnOuterHighway(x, z, 2)) return np.name;
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 65) return gasNear.station.name;
  const sub = isInSuburbanZone(x, z, 10);
  if (sub && !isOnOuterHighway(x, z, 2)) return sub.name;
  if (isOnOuterHighway(x, z, 2)) {
    for (const h of OUTER_HIGHWAYS) {
      const hw = h.halfW + 3;
      if (h.axis === 'x' && Math.abs(z - h.fixed) <= hw && x >= h.a0 && x <= h.a1) return h.name;
      if (h.axis === 'z' && Math.abs(x - h.fixed) <= hw && z >= h.a0 && z <= h.a1) return h.name;
    }
    return 'GTA STIX INTERSTATE';
  }
  const ap = DECK.AIRPORT;
  if (x >= ap.x0 - 40 && x <= ap.x1 + 40 && z >= ap.z0 - 40 && z <= ap.z1 + 50) return 'GTA STIX INTL AIRPORT';
  const isl = DECK.ISLAND;
  if (Math.hypot(x - isl.cx, z - isl.cz) < isl.r + 30) return 'NOVA KEYS RESORT ISLAND';
  for (const it of COASTAL_ISLETS) {
    if (Math.hypot(x - it.cx, z - it.cz) < it.r + 25) return it.name;
  }
  const b = beachAt(x, z);
  if (b && !isOceanAt(x, z)) return b.name;
  const fm = farmAt(x, z, 15);
  if (fm && !isOceanAt(x, z)) return fm.name;
  const f = forestAt(x, z);
  if (f && !isOceanAt(x, z)) return f.name;
  if (x < -1050 && z >= -2600) return z > 1400 ? 'SOUTH COASTAL DUNES' : 'WEST GOLDEN DUNES';
  if (z < -740) return 'GTA STIX NORTHERN HIGHLANDS';
  if (x > 740) return 'EMERALD COAST & PENINSULA';
  if (z >= 360 && x <= 220) return 'OCEAN BEACH ART DECO';
  if (z >= 320 && x > 220) return 'VICE MARINA & DEEPWATER PORT';
  if (Math.abs(x) < 200 && Math.abs(z) < 200) return 'DOWNTOWN FINANCIAL CORE';
  if (x <= -170 && z >= -180 && z < 360) return 'LITTLE HAVANA · CALLE STIX';
  if (x >= 170 && z < 160 && z > -360) return 'WYNWOOD ARTS DISTRICT';
  if (z <= -220) return 'COASTAL HILLS MIDTOWN';
  return 'GTA STIX METRO';
}

export function groundHeightAt(x: number, z: number, curY = 0): number {
  const dh = deckHeight(x, z, curY);
  if (dh > 0) return dh;
  if (z > 606 && z <= CORE_PIER_END && Math.abs(x - CORE_PIER_X) < 5) return 0.45;
  const ax = x + CORE_HALF;
  const az = z + CORE_HALF;
  const bi = Math.floor(ax / CORE_P);
  const bj = Math.floor(az / CORE_P);
  if (bi >= 0 && bi < CORE_NB && bj >= 0 && bj < CORE_NB) {
    const cx = (bi - (CORE_NB - 1) / 2) * CORE_P;
    const cz = (bj - (CORE_NB - 1) / 2) * CORE_P;
    if (Math.abs(x - cx) < CORE_BLOCK_HALF && Math.abs(z - cz) < CORE_BLOCK_HALF) return CORE_SIDEWALK_Y;
    return 0;
  }
  const inside = Math.abs(x) <= CORE_HALF + 16 && z >= -CORE_HALF - 16 && z <= CORE_HALF + 16;
  const core = Math.abs(x) < CORE_HALF + 10 && z > -CORE_HALF - 10 && z < CORE_HALF + 10;
  if (inside && !core) return CORE_SIDEWALK_Y;
  const th = terrainHeightAt(x, z);
  if (isOnOuterHighway(x, z, 0)) return Math.max(0.12, th + 0.12);
  return Math.max(0, th);
}

// ------------------------------------------------------------------ sand physics
export interface SandVehicleResult {
  vf: number;
  vl: number;
  gripMul: number;
  sinkY: number;
  sprayIntensity: number;
}

/** Applies soft-sand rolling resistance, lateral slip, tire sink, and rooster-tail spray intensity. */
export function applySandVehiclePhysics(
  vf: number,
  vl: number,
  throttle: number,
  hand: boolean,
  sandFactor: number,
  mass: number,
  dt: number,
): SandVehicleResult {
  if (sandFactor <= 0.01) {
    return { vf, vl, gripMul: 1, sinkY: 0, sprayIntensity: 0 };
  }
  // Heavier vehicles sink slightly more; SUVs/pickups handle sand better (approximated by moderate resistance)
  const weightFactor = clampVal(mass / 1550, 0.75, 1.35);
  // Rolling drag in loose sand slows top speed and causes rapid coast-down off throttle
  const dragRate = sandFactor * (throttle === 0 ? 1.45 : 0.42) * weightFactor;
  const nextVf = vf * Math.exp(-dragRate * dt);
  // Reduced lateral grip -> fun sandy fish-tailing & drifting
  const gripMul = clampVal(1 - sandFactor * (hand ? 0.55 : 0.42), 0.35, 1);
  // Slight wheel sink into loose dry sand
  const speed = Math.hypot(nextVf, vl);
  const sinkY = sandFactor * (0.08 + clampVal(1 - speed / 26, 0, 1) * 0.055) * weightFactor;
  // Rooster-tail sand spray kicks up with speed, wheelspin, or sideways drift
  const slip = Math.abs(vl) + (Math.abs(throttle) > 0.2 ? Math.min(8, Math.abs(nextVf) * 0.35) : 0);
  const sprayIntensity = clampVal(sandFactor * (speed * 0.045 + slip * 0.065), 0, 1.5);
  return { vf: nextVf, vl, gripMul, sinkY, sprayIntensity };
}

export interface SandFootResult {
  speedMul: number;
  puffRate: number;
  sinkY: number;
}

/** Applies soft-sand drag and sand-puff emission rate for on-foot movement. */
export function applySandFootPhysics(speed: number, sandFactor: number): SandFootResult {
  if (sandFactor <= 0.01) return { speedMul: 1, puffRate: 0, sinkY: 0 };
  return {
    speedMul: clampVal(1 - sandFactor * 0.22, 0.72, 1),
    puffRate: speed > 1.0 ? clampVal(sandFactor * speed * 1.8, 0, 14) : 0,
    sinkY: sandFactor * 0.045,
  };
}

// ------------------------------------------------------------------ enhanced on-foot movement
export interface MovementState {
  vx: number;
  vy: number;
  vz: number;
  y: number;
  onGround: boolean;
  coyoteT: number;
  jumpBufferT: number;
  stamina: number; // 0..100
  crouching: boolean;
  slideT: number;
  slideDirX: number;
  slideDirZ: number;
  exhausted: boolean;
}

export interface MovementInput {
  wishX: number; // normalized desired move dir X (or 0)
  wishZ: number; // normalized desired move dir Z (or 0)
  sprint: boolean;
  crouch: boolean;
  crouchPressed: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  aiming: boolean;
  scoping: boolean;
  groundY: number;
  sandFactor: number;
}

export function createMovementState(y = 0.16): MovementState {
  return {
    vx: 0, vy: 0, vz: 0, y, onGround: true,
    coyoteT: 0.13, jumpBufferT: 0,
    stamina: 100, crouching: false,
    slideT: 0, slideDirX: 0, slideDirZ: 0,
    exhausted: false,
  };
}

export function stepMovementState(s: MovementState, inp: MovementInput, dt: number): { jumped: boolean; landed: boolean; sliding: boolean } {
  const COYOTE_MAX = 0.13;
  const BUFFER_MAX = 0.13;
  const GRAVITY = 18.5;
  const JUMP_V = 6.4;

  let jumped = false;
  let landed = false;

  // Coyote & jump buffer timers
  if (s.onGround) s.coyoteT = COYOTE_MAX;
  else s.coyoteT = Math.max(0, s.coyoteT - dt);

  if (inp.jumpPressed) s.jumpBufferT = BUFFER_MAX;
  else s.jumpBufferT = Math.max(0, s.jumpBufferT - dt);

  const hasWish = Math.hypot(inp.wishX, inp.wishZ) > 0.01;
  const horizSp = Math.hypot(s.vx, s.vz);

  // Sprint stamina & tactical slide trigger
  if (s.exhausted && s.stamina >= 28) s.exhausted = false;
  const canSprint = inp.sprint && hasWish && !inp.crouch && !inp.scoping && !s.exhausted && s.stamina > 0;

  if (inp.crouchPressed && s.onGround && horizSp > 5.4 && s.slideT <= 0 && s.stamina >= 16) {
    const inv = 1 / (horizSp || 1);
    s.slideDirX = s.vx * inv;
    s.slideDirZ = s.vz * inv;
    s.slideT = 0.48;
    s.stamina = Math.max(0, s.stamina - 16);
    s.vx = s.slideDirX * 10.2;
    s.vz = s.slideDirZ * 10.2;
  }

  if (s.slideT > 0) {
    s.slideT = Math.max(0, s.slideT - dt);
    s.crouching = true;
  } else {
    s.crouching = inp.crouch && s.onGround;
  }

  // Sand drag on foot
  const sand = applySandFootPhysics(horizSp, inp.sandFactor);

  // Target horizontal velocity
  if (s.slideT > 0) {
    const slideDrag = Math.exp(-(3.4 + inp.sandFactor * 2.5) * dt);
    s.vx *= slideDrag;
    s.vz *= slideDrag;
  } else {
    let targetSp = 5.1; // crisp base jog
    if (s.crouching) targetSp = 2.4;
    else if (canSprint) targetSp = 8.6;
    if (inp.scoping) targetSp = Math.min(targetSp, 1.5);
    else if (inp.aiming) targetSp = Math.min(targetSp, canSprint ? 5.2 : 3.9);
    targetSp *= sand.speedMul;

    const tvx = hasWish ? inp.wishX * targetSp : 0;
    const tvz = hasWish ? inp.wishZ * targetSp : 0;

    // Crisp acceleration on ground, responsive deceleration, controlled air steering
    const accelRate = s.onGround ? (hasWish ? 14.5 : 16.5) : (hasWish ? 4.2 : 1.4);
    const k = 1 - Math.exp(-accelRate * dt);
    s.vx += (tvx - s.vx) * k;
    s.vz += (tvz - s.vz) * k;

    if (canSprint) {
      s.stamina = Math.max(0, s.stamina - 18 * dt);
      if (s.stamina <= 0.5) s.exhausted = true;
    } else {
      const regen = hasWish ? 15 : 26;
      s.stamina = Math.min(100, s.stamina + regen * dt);
    }
  }

  // Execute buffered/coyote jump
  if (s.jumpBufferT > 0 && s.coyoteT > 0) {
    s.vy = JUMP_V;
    s.onGround = false;
    s.coyoteT = 0;
    s.jumpBufferT = 0;
    s.slideT = 0;
    s.crouching = false;
    jumped = true;
  }

  // Variable jump height cut when player releases Space early while rising
  if (!inp.jumpHeld && s.vy > 2.4) {
    s.vy *= Math.exp(-10 * dt);
  }

  // Vertical integration
  const wasOnGround = s.onGround;
  s.vy -= GRAVITY * dt;
  s.y += s.vy * dt;

  // Smooth curb & slope stepping when grounded
  if (wasOnGround && !jumped && s.y < inp.groundY && inp.groundY - s.y <= 0.55) {
    s.y = inp.groundY;
    s.vy = 0;
    s.onGround = true;
  } else if (s.y <= inp.groundY) {
    if (!wasOnGround && s.vy < -2.2) landed = true;
    s.y = inp.groundY;
    s.vy = 0;
    s.onGround = true;
  } else if (s.y > inp.groundY + 0.08) {
    s.onGround = false;
  }

  return { jumped, landed, sliding: s.slideT > 0 };
}

// ------------------------------------------------------------------ expanded weapon arsenal (15 weapons)
export interface WeaponDef {
  readonly name: string;
  readonly dmg: number;
  readonly rate: number;
  readonly spread: number;
  readonly ammo: number;
  readonly range: number;
  readonly auto: boolean;
  readonly pellets: number;
  readonly melee?: boolean;
  readonly scope?: boolean;
  readonly silenced?: boolean;
  readonly explosive?: boolean;
  readonly recoil?: number;
  readonly price?: number;
}

export const WEAPONS = {
  fists:       { name: 'Fists',             dmg: 14,  rate: 2.8,  spread: 0,      ammo: 0,   range: 2.3, auto: false, pellets: 1, melee: true },
  bat:         { name: 'Baseball Bat',      dmg: 34,  rate: 1.8,  spread: 0,      ammo: 0,   range: 2.8, auto: false, pellets: 1, melee: true, price: 250 },
  katana:      { name: 'Street Katana',     dmg: 62,  rate: 2.4,  spread: 0,      ammo: 0,   range: 3.1, auto: false, pellets: 1, melee: true, price: 900 },
  pistol:      { name: '9mm Pistol',        dmg: 24,  rate: 4.5,  spread: 0.011,  ammo: 180, range: 125, auto: false, pellets: 1, recoil: 0.012 },
  silenced:    { name: 'Silenced 9mm',      dmg: 28,  rate: 4.8,  spread: 0.008,  ammo: 160, range: 130, auto: false, pellets: 1, silenced: true, recoil: 0.007, price: 850 },
  revolver:    { name: '.44 Magnum',        dmg: 64,  rate: 1.65, spread: 0.007,  ammo: 72,  range: 165, auto: false, pellets: 1, recoil: 0.036, price: 1400 },
  smg:         { name: 'Micro SMG',         dmg: 15,  rate: 13.5, spread: 0.032,  ammo: 450, range: 105, auto: true,  pellets: 1, recoil: 0.01,  price: 1200 },
  shotgun:     { name: 'Pump Shotgun',      dmg: 14,  rate: 1.3,  spread: 0.068,  ammo: 64,  range: 48,  auto: false, pellets: 8, recoil: 0.05,  price: 1800 },
  autoshotgun: { name: 'Tactical Auto-12',  dmg: 12,  rate: 3.6,  spread: 0.075,  ammo: 96,  range: 44,  auto: true,  pellets: 7, recoil: 0.038, price: 3200 },
  rifle:       { name: 'Assault Rifle',     dmg: 23,  rate: 9.2,  spread: 0.018,  ammo: 360, range: 175, auto: true,  pellets: 1, recoil: 0.014, price: 3500 },
  carbine:     { name: 'Heavy Carbine',     dmg: 31,  rate: 7.4,  spread: 0.015,  ammo: 300, range: 195, auto: true,  pellets: 1, recoil: 0.018, price: 4200 },
  lmg:         { name: 'Squad LMG',         dmg: 26,  rate: 11.5, spread: 0.028,  ammo: 600, range: 185, auto: true,  pellets: 1, recoil: 0.017, price: 5800 },
  sniper:      { name: 'Marksman Rifle',    dmg: 105, rate: 1.0,  spread: 0.002,  ammo: 48,  range: 520, auto: false, pellets: 1, scope: true, recoil: 0.045, price: 5000 },
  rpg:         { name: 'Rocket Launcher',   dmg: 165, rate: 0.55, spread: 0.006,  ammo: 10,  range: 260, auto: false, pellets: 1, explosive: true, recoil: 0.08, price: 7500 },
  grenade:     { name: 'Frag Grenade',      dmg: 115, rate: 1.1,  spread: 0.01,   ammo: 16,  range: 75,  auto: false, pellets: 1, explosive: true, price: 600 },
} as const satisfies Record<string, WeaponDef>;

export type WeaponId = keyof typeof WEAPONS;

export const WEAPON_ORDER: WeaponId[] = [
  'fists', 'bat', 'katana', 'pistol', 'silenced', 'revolver', 'smg',
  'shotgun', 'autoshotgun', 'rifle', 'carbine', 'lmg', 'sniper', 'rpg', 'grenade',
];

export const WEAPON_SHOP_ORDER: WeaponId[] = [
  'katana', 'silenced', 'smg', 'revolver', 'shotgun', 'autoshotgun', 'rifle', 'carbine', 'sniper', 'lmg', 'rpg',
];

export function isMeleeWeapon(w: WeaponId): boolean {
  return w === 'fists' || w === 'bat' || w === 'katana';
}
