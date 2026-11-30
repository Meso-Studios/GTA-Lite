// Pure simulation math for the 10km x 10km world, terrain/dunes, highway decks,
// sand physics, enhanced character movement, and weapon catalog.
// Zero Three.js dependencies so it can be deterministically unit-tested with node:test.

export const WORLD_HALF = 5000; // 10km x 10km playable world (-5000..+5000)
export const WORLD_BOUNDS = {
  minX: -WORLD_HALF,
  maxX: WORLD_HALF,
  minZ: -WORLD_HALF,
  maxZ: WORLD_HALF,
} as const;

export const CORE_P = 114;
export const CORE_ROAD_W = 20;
export const CORE_NB = 9;
export const CORE_HALF = (CORE_NB * CORE_P) / 2; // 513
export const CORE_BLOCK_HALF = (CORE_P - CORE_ROAD_W) / 2; // 47
export const CORE_SIDEWALK_Y = 0.16;
export const CORE_PIER_X = -150;
export const CORE_PIER_END = 705;

export const clampVal = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerpVal = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothVal = (a: number, b: number, v: number) => {
  const t = clampVal((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ highways & decks
export const DECK = {
  H: 9.4,
  HALF_W: 12,
  RING: { w: -640, e: 640, n: -640, s: 620 },
  RAMP_N: { x: 0, z0: -628, z1: -500 },
  RAMP_E: { z: 0, x0: 500, x1: 628 },
  RAMP_W: { z: 0, x0: -628, x1: -500 },
  RAMP_S: { x: -342, z0: 500, z1: 608 },
  BRIDGE: { x: 300, z0: 620, z1: 2040 },
  // Outer 10km expressway network (grade-separated where crossing inner ring, smooth ground expressway outside)
  OUTER_RING: 3000,
  HW_HALF_W: 14,
  EXPRESS_END: 4650,
  ISLAND: { cx: 300, cz: 2420, r: 420 },
  AIRPORT: { x0: 1220, x1: 2180, z0: -410, z1: -110, runwayZ: -260, runwayW: 48 },
};

export interface HighwayCorridor {
  id: string;
  axis: 'x' | 'z';
  fixed: number;
  a0: number;
  a1: number;
  halfW: number;
  elevated: boolean;
  height: number;
}

export const OUTER_HIGHWAYS: HighwayCorridor[] = [
  // Cardinal cross-map expressways radiating from the inner ring out to ±4650m
  { id: 'north-exp', axis: 'z', fixed: 0, a0: -4650, a1: -652, halfW: 14, elevated: false, height: 0.14 },
  { id: 'west-exp', axis: 'x', fixed: 0, a0: -4650, a1: -652, halfW: 14, elevated: false, height: 0.14 },
  { id: 'east-exp', axis: 'x', fixed: 0, a0: 652, a1: 4650, halfW: 14, elevated: false, height: 0.14 },
  // Outer 10km Beltway Loop (North, West, East, and South Desert Bypass)
  { id: 'belt-n', axis: 'x', fixed: -3000, a0: -3014, a1: 3014, halfW: 14, elevated: false, height: 0.14 },
  { id: 'belt-w', axis: 'z', fixed: -3000, a0: -3014, a1: 3014, halfW: 14, elevated: false, height: 0.14 },
  { id: 'belt-e', axis: 'z', fixed: 3000, a0: -3014, a1: 480, halfW: 14, elevated: false, height: 0.14 },
  // Southern Golden Dunes Highway connecting West Beltway to the Southwest Coast
  { id: 'dune-s', axis: 'x', fixed: 1800, a0: -4500, a1: -980, halfW: 13, elevated: false, height: 0.14 },
  // Coastal Connector linking West Beltway & Inner West Ring along the beachfront
  { id: 'coast-w', axis: 'x', fixed: 560, a0: -3000, a1: -652, halfW: 12, elevated: false, height: 0.14 },
];

export interface SuburbanZone {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export const SUBURBAN_ZONES: SuburbanZone[] = [
  { id: 'north_palms', name: 'NORTH PALMS SUBURBS', x0: -520, x1: 520, z0: -1240, z1: -760 },
  { id: 'palmetto_heights', name: 'PALMETTO HEIGHTS SUBURBS', x0: -1240, x1: -760, z0: -520, z1: 420 },
  { id: 'bayview_suburbs', name: 'BAYVIEW HEIGHTS SUBURBS', x0: 760, x1: 1180, z0: 60, z1: 480 },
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
  { id: 'gas_west_dunes', name: 'GOLDEN DUNES GAS & MART', x: -1750, z: -76, yaw: 0 },
  { id: 'gas_east_coast', name: 'BAYSIDE TRUCK STOP', x: 2450, z: 76, yaw: Math.PI },
  { id: 'gas_nw_belt', name: 'PINECREST HIGHWAY GAS', x: -1650, z: -2924, yaw: Math.PI },
  { id: 'gas_west_belt', name: 'CANYON ROUTE 66 FUEL', x: -2924, z: -1450, yaw: -Math.PI / 2 },
  { id: 'gas_east_belt', name: 'HARBOR BELTWAY GAS', x: 2924, z: -1550, yaw: Math.PI / 2 },
];

export function isInSuburbanZone(x: number, z: number, pad = 0): SuburbanZone | null {
  for (const s of SUBURBAN_ZONES) {
    if (x >= s.x0 - pad && x <= s.x1 + pad && z >= s.z0 - pad && z <= s.z1 + pad) return s;
  }
  return null;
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
  // North expressway descent: z from -652 down to -790
  if (Math.abs(x - 0) <= w + 2 && z >= -790 && z <= -652) {
    cands.push(H * clampVal((z - -790) / ( -652 - -790), 0, 1));
  }
  // West expressway descent: x from -652 down to -790
  if (Math.abs(z - 0) <= w + 2 && x >= -790 && x <= -652) {
    cands.push(H * clampVal((x - -790) / (-652 - -790), 0, 1));
  }
  // East expressway descent: x from 652 down to 790
  if (Math.abs(z - 0) <= w + 2 && x >= 652 && x <= 790) {
    cands.push(H * clampVal((790 - x) / (790 - 652), 0, 1));
  }
  // Cable-stayed Ocean Causeway Bridge & descent onto Nova Keys Island
  if (Math.abs(x - BRIDGE.x) <= w && z >= BRIDGE.z0 && z <= BRIDGE.z1) {
    if (z <= BRIDGE.z1 - 150) cands.push(H);
    else {
      // smooth descent onto island at z = 1890..2040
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

// ------------------------------------------------------------------ 10km natural rugged coastline, beaches, forests & hills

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
  { id: 'pelican_key', name: 'PELICAN KEY', cx: 1080, cz: 1960, r: 165, peakY: 9.5 },
  { id: 'palm_cay', name: 'PALM CAY', cx: -480, cz: 2180, r: 135, peakY: 7.2 },
];

export const BEACH_ZONES: readonly BeachZone[] = [
  { id: 'ocean_beach', name: 'OCEAN BEACH BOARDWALK', cx: -40, cz: 568, rx: 640, rz: 58, style: 'boardwalk' },
  { id: 'sunset_cove', name: 'SUNSET COVE BEACH', cx: -1120, cz: 2150, rx: 460, rz: 540, style: 'cove' },
  { id: 'emerald_cove', name: 'EMERALD COVE BEACH', cx: 1580, cz: 590, rx: 720, rz: 155, style: 'lagoon' },
  { id: 'coral_point', name: 'CORAL POINT BEACH', cx: 3060, cz: 1420, rx: 620, rz: 290, style: 'headland' },
  { id: 'nova_keys_beach', name: 'NOVA KEYS WHITE SANDS', cx: 300, cz: 2740, rx: 380, rz: 155, style: 'island' },
  { id: 'pelican_beach', name: 'PELICAN KEY COVE', cx: 1080, cz: 1960, rx: 170, rz: 170, style: 'island' },
];

export const FOREST_ZONES: readonly ForestZone[] = [
  { id: 'whispering_pines', name: 'WHISPERING PINES FOREST', cx: -1720, cz: -2280, rx: 1080, rz: 960, biome: 'pine', density: 1.0 },
  { id: 'redwood_ridge', name: 'REDWOOD RIDGE NATIONAL FOREST', cx: 1520, cz: -2340, rx: 1240, rz: 1020, biome: 'redwood', density: 1.05 },
  { id: 'emerald_woodland', name: 'EMERALD HILLS WOODLAND', cx: 2380, cz: -960, rx: 940, rz: 450, biome: 'oak', density: 0.9 },
  { id: 'palm_hammock', name: 'PALM HAMMOCK COASTAL RESERVE', cx: 3020, cz: 620, rx: 620, rz: 520, biome: 'palm', density: 0.85 },
  { id: 'pinecrest_woods', name: 'PINECREST FOOTHILLS WOODS', cx: -1780, cz: -920, rx: 620, rz: 430, biome: 'pine', density: 0.85 },
];

export const HILL_ZONES: readonly HillZone[] = [
  { id: 'mount_nova', name: 'MOUNT NOVA RIDGE', cx: -1240, cz: -3620, rx: 1450, rz: 920, peakHeight: 68 },
  { id: 'north_ridge', name: 'NORTH RIDGE HIGHLANDS', cx: 1280, cz: -3580, rx: 1520, rz: 960, peakHeight: 64 },
  { id: 'emerald_bluffs', name: 'EMERALD COASTAL BLUFFS', cx: 3420, cz: -1480, rx: 980, rz: 940, peakHeight: 48 },
  { id: 'redrock_mesas', name: 'REDROCK CANYON MESAS', cx: -3520, cz: -1180, rx: 980, rz: 1080, peakHeight: 42 },
  { id: 'coral_overlook', name: 'CORAL POINT OVERLOOK', cx: 3180, cz: 820, rx: 560, rz: 460, peakHeight: 26 },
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
  { id: 'redbarn_valley', name: 'REDBARN VALLEY FARMS', cx: -760, cz: -1820, rx: 340, rz: 260, crop: 'wheat', barnOffset: [-58, -44] },
  { id: 'suncrest_orchards', name: 'SUNCREST ORCHARDS & DAIRY', cx: 760, cz: -1760, rx: 350, rz: 260, crop: 'corn', barnOffset: [54, -46] },
  { id: 'emerald_vineyards', name: 'EMERALD CREEK VINEYARDS', cx: 2320, cz: 340, rx: 320, rz: 220, crop: 'vineyard', barnOffset: [-52, -38] },
  { id: 'golden_harvest', name: 'GOLDEN HARVEST RANCH', cx: -1480, cz: -1420, rx: 310, rz: 240, crop: 'wheat', barnOffset: [48, -40] },
  { id: 'highland_homestead', name: 'HIGHLAND HOMESTEAD FARMS', cx: 2360, cz: -1780, rx: 320, rz: 240, crop: 'alfalfa', barnOffset: [-54, 42] },
];

/** Deterministic smooth 2D trigonometric fractal noise in [-1, 1] for organic jagged coastlines & ridges. */
function coastFbm(u: number, seed = 0): number {
  return (
    Math.sin(u * 0.00145 + seed) * 0.52 +
    Math.sin(u * 0.0037 - seed * 1.7 + 1.1) * 0.28 +
    Math.cos(u * 0.0089 + seed * 0.6) * 0.14 +
    Math.sin(u * 0.0195 - seed * 2.1) * 0.06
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
 * Organic southern coastline Z coordinate at world X — replaces a ruler-straight shoreline
 * with natural coves, bays, rocky headlands, and peninsulas while keeping downtown Ocean Beach flush.
 */
export function coastlineZAt(x: number): number {
  // Downtown Ocean Beach crescent stays right around z = 612 (curving gently at edges)
  if (x >= -640 && x <= 560) {
    const gentle = Math.sin((x + 60) * 0.0042) * 6 + Math.cos(x * 0.011) * 3;
    return 612 + gentle;
  }
  // West: Sunset Cove Bay sweeps south into the rugged Golden Dunes Peninsula
  if (x < -640) {
    const t = smoothVal(-640, -1420, x);
    const peninsulaBase = lerpVal(612, 3920, t);
    // Natural jagged western coves & coastal promontories
    const sunsetCoveIndent = -Math.exp(-Math.pow((x + 1140) / 310, 2)) * 540;
    const rugged = coastFbm(x, 0.7) * 420 * smoothVal(-640, -1100, x);
    return peninsulaBase + sunsetCoveIndent + rugged;
  }
  // East: Emerald Cove Lagoon -> Coral Point Peninsula -> Driftwood Bay
  const emeraldBay = -Math.exp(-Math.pow((x - 1560) / 480, 2)) * 125;
  const coralPeninsula = Math.exp(-Math.pow((x - 3080) / 560, 2)) * 1120;
  const eastFade = smoothVal(560, 1050, x);
  const rugged = coastFbm(x, 2.3) * 245 * eastFade;
  return 616 + emeraldBay + coralPeninsula + rugged;
}

/** True if (x, z) is beyond the rugged natural ocean perimeter of the 10 km San Nova peninsula. */
export function isOuterPerimeterOcean(x: number, z: number): boolean {
  // Rugged western ocean edge (carved cliffs & sandy bays along x ~ -4520)
  const westEdge = -4540 + coastFbm(z, 3.1) * 290;
  if (x < westEdge) return true;
  // Rugged eastern ocean edge (coastal headland cliffs & coves along x ~ +4520)
  const eastEdge = 4540 + coastFbm(z, 5.2) * 310;
  if (x > eastEdge) return true;
  // Rugged northern fjord / sea cliff edge (z ~ -4580, keeping highway end at -4650 clear near x=0)
  const northEdge = -4580 + coastFbm(x, 1.9) * 240;
  if (z < -4760) return true;
  if (z < northEdge && Math.abs(x) > 160) return true;
  return false;
}

/** True if (x, z) is in the open ocean bay or rugged perimeter sea (non-land water). */
export function isOceanAt(x: number, z: number): boolean {
  // Nova Keys Resort Island (organic sculpted island shore)
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx;
  const dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  if (di < islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4)) return false;

  // Offshore natural coastal islets (Pelican Key & Palm Cay)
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
    // Multi-frequency angular peninsulas + 2D spatial noise so forest borders look natural, never oval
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
  // Central dirt farm lane & barn yard stay clear of crop stalks
  if (Math.abs(lx) < 11 || Math.abs(lz) < 11) {
    return { farm: f, plot: 'lane', plotIndex: 0 };
  }
  const bdx = lx - f.barnOffset[0];
  const bdz = lz - f.barnOffset[1];
  if (Math.abs(bdx) < 42 && Math.abs(bdz) < 34) {
    return { farm: f, plot: 'yard', plotIndex: 0 };
  }
  // Divide farm into 4 distinct patchwork quadrants (3 tilled/planted crop plots + 1 grassy livestock pasture)
  const qx = lx >= 0 ? 1 : 0;
  const qz = lz >= 0 ? 1 : 0;
  const plotIndex = qz * 2 + qx;
  const barnQ = (f.barnOffset[1] >= 0 ? 1 : 0) * 2 + (f.barnOffset[0] >= 0 ? 1 : 0);
  if (plotIndex === barnQ) {
    return { farm: f, plot: 'pasture', plotIndex };
  }
  return { farm: f, plot: 'crop', plotIndex };
}

/** Smooth continuous procedural terrain height for the 10km x 10km map. Core city is 0. */
export function terrainHeightAt(x: number, z: number): number {
  // Core city + inner beach strip stays flat at 0 so all buildings/roads/missions sit flush
  if (Math.abs(x) <= 720 && z >= -720 && z <= 610) return 0;

  // Nova Keys Island (southern ocean causeway destination)
  const isl = DECK.ISLAND;
  const dxI = x - isl.cx;
  const dzI = z - isl.cz;
  const di = Math.hypot(dxI, dzI);
  const islR = islandRadiusAt(isl.r, Math.atan2(dzI, dxI), 0.4);
  if (di < islR + 70) {
    const islandT = 1 - smoothVal(islR * 0.68, islR + 48, di);
    const mound = Math.sin(x * 0.011) * Math.cos(z * 0.011) * 2.6 + 3.2;
    return Math.max(-1.2, lerpVal(-1.2, mound, islandT));
  }

  // Offshore scenic islets
  for (let i = 0; i < COASTAL_ISLETS.length; i++) {
    const it = COASTAL_ISLETS[i];
    const dx = x - it.cx;
    const dz = z - it.cz;
    const d = Math.hypot(dx, dz);
    const r = islandRadiusAt(it.r, Math.atan2(dz, dx), 1.7 + i * 2.1);
    if (d < r + 55) {
      const t = 1 - smoothVal(r * 0.35, r + 35, d);
      const ridge = it.peakY * t + Math.sin(x * 0.025 + z * 0.02) * 1.2 * t;
      return Math.max(-1.2, lerpVal(-1.2, ridge, smoothVal(r + 35, r * 0.72, d)));
    }
  }

  if (isOceanAt(x, z)) return -1.2;

  // Smooth transition away from the flat city core
  const dxCore = Math.max(0, Math.abs(x) - 720);
  const dzCore = z < -720 ? -720 - z : z > 610 ? z - 610 : 0;
  const coreFade = smoothVal(0, 260, Math.hypot(dxCore, dzCore));

  // Flatten smoothly along all outer expressways & interchanges so terrain triangles never clip road shoulders
  const hwDist = distToOuterHighway(x, z);
  const hwFlatten = smoothVal(70, 155, hwDist);

  // Flatten cleanly under San Nova International Airport + taxiway connector to East Expressway
  const ap = DECK.AIRPORT;
  const apDx = x < ap.x0 - 40 ? ap.x0 - 40 - x : x > ap.x1 + 40 ? x - (ap.x1 + 40) : 0;
  const apDz = z < ap.z0 - 40 ? ap.z0 - 40 - z : z > ap.z1 + 120 ? z - (ap.z1 + 120) : 0;
  const apDist = Math.hypot(apDx, apDz);
  if (apDist <= 0.1) return 0;
  const apFlatten = smoothVal(0, 140, apDist);

  // Flatten cleanly under all 3 suburban neighborhoods (zero floating houses/roads)
  let subDist = 1e9;
  for (const s of SUBURBAN_ZONES) {
    const sx = x < s.x0 - 20 ? s.x0 - 20 - x : x > s.x1 + 20 ? x - (s.x1 + 20) : 0;
    const sz = z < s.z0 - 20 ? s.z0 - 20 - z : z > s.z1 + 20 ? z - (s.z1 + 20) : 0;
    const d = Math.hypot(sx, sz);
    if (d < subDist) subDist = d;
  }
  if (subDist <= 0.1) return 0;
  const subFlatten = smoothVal(0, 95, subDist);

  // Flatten cleanly under all 6 rural highway gas stations / truck stops
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 64) return 0;
  const gasFlatten = smoothVal(64, 145, gasNear.dist);

  // Flatten around outer satellite landmarks (Desert Oasis Motel, North Observatory, Outer Hubs)
  const landmarkDist = Math.min(
    Math.hypot(x - -2200, z - 1200), // Golden Dunes Oasis
    Math.hypot(x - 0, z - -3400),    // North Ridge Observatory
    Math.hypot(x - 0, z - -3000),    // North Ridge Interchange
    Math.hypot(x - -3000, z - 0),    // West Dunes Hub
    Math.hypot(x - 3000, z - 0),     // East Harbor Hub
  );
  const lmFlatten = smoothVal(90, 210, landmarkDist);

  // Base biome undulation with organic undulating desert-to-meadow transitions
  const desertWestEdge = -880 + coastFbm(z, 4.1) * 160;
  let h = 0;
  if (x < desertWestEdge) {
    // Golden Dunes & Western Desert: wind-swept rolling dunes + Redrock foothills
    const d1 = Math.sin(x * 0.0052 + z * 0.0029) * 7.2;
    const d2 = Math.cos(x * 0.0108 - z * 0.0072) * 3.5;
    const d3 = Math.sin((x + z) * 0.021) * 1.25;
    h = Math.max(0.25, 6.8 + d1 + d2 + d3);
  } else if (z < -740) {
    // Northern San Nova Hills & Alpine Forest Valleys
    const n1 = Math.sin(x * 0.0031 + 0.4) * Math.cos(z * 0.0036) * 19;
    const n2 = Math.sin(x * 0.0076 + z * 0.0062) * 8.2;
    const ridgeNoise = Math.abs(Math.sin(x * 0.0022 - z * 0.0028)) * 11;
    const rise = smoothVal(-880, -4150, z) * 28;
    h = Math.max(0, 6.2 + n1 + n2 + ridgeNoise + rise);
  } else {
    // Eastern Coastal Hills, Emerald Bluffs & Coral Point Headland
    const e1 = Math.sin(x * 0.0042 + z * 0.0038) * 10.5;
    const e2 = Math.cos(x * 0.0088 - z * 0.0064) * 4.4;
    h = Math.max(0, 5.2 + e1 + e2);
  }

  // Subtle countryside micro-undulation & ridge crags so rural hills & forests feel sculpted, never bland
  const microRoll =
    Math.sin(x * 0.017 + z * 0.013) * 0.95 +
    Math.cos(x * 0.031 - z * 0.027) * 0.42;
  h = Math.max(0, h + microRoll);

  // Gently level agricultural farmstead valleys so barns, silos, fences & crop rows rest naturally on soft rolling fields
  let farmFlatten = 1.0;
  for (let i = 0; i < FARM_ZONES.length; i++) {
    const fm = FARM_ZONES[i];
    const fx = Math.max(0, Math.abs(x - fm.cx) - (fm.rx - 30));
    const fz = Math.max(0, Math.abs(z - fm.cz) - (fm.rz - 30));
    const fd = Math.hypot(fx, fz);
    if (fd < 140) {
      const k = 0.24 + 0.76 * smoothVal(0, 140, fd);
      if (k < farmFlatten) farmFlatten = k;
    }
  }
  h *= farmFlatten;

  // Sculpted Named Mountain Ridges & Coastal Hills (ridged Gaussian domes + micro-strata)
  for (const hz of HILL_ZONES) {
    const nx = (x - hz.cx) / hz.rx;
    const nz = (z - hz.cz) / hz.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 < 1.35) {
      const dome = Math.exp(-r2 * 2.15);
      const ridgeCrest = 0.78 + 0.22 * (1 - Math.abs(Math.sin(x * 0.0045 - z * 0.0039)));
      h += hz.peakHeight * dome * ridgeCrest;
    }
  }

  // Natural tapering down toward every rugged coastline & beach cove (creates natural beaches + coastal cliffs)
  const coastZ = coastlineZAt(x);
  const distToSouthCoast = coastZ - z;
  if (distToSouthCoast < 210) {
    const beachSlope = smoothVal(0, 195, Math.max(0, distToSouthCoast));
    h *= beachSlope;
  }
  // Steep dramatic coastal bluffs along west/east/north perimeter edges tapering into ocean
  const westEdgeDist = x - (-4540 + coastFbm(z, 3.1) * 290);
  const eastEdgeDist = (4540 + coastFbm(z, 5.2) * 310) - x;
  const northEdgeDist = z - (-4580 + coastFbm(x, 1.9) * 240);
  const edgeDist = Math.min(westEdgeDist, eastEdgeDist, Math.abs(x) > 160 ? northEdgeDist : 999);
  if (edgeDist < 220) {
    h *= smoothVal(0, 180, Math.max(0, edgeDist));
  }

  return h * coreFade * hwFlatten * lmFlatten * apFlatten * subFlatten * gasFlatten;
}

/** Surface normal approximation from terrainHeightAt (for vehicle pitch/roll on dunes/hills). */
export function terrainSlopeAt(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 2.0;
  const hL = terrainHeightAt(x - e, z);
  const hR = terrainHeightAt(x + e, z);
  const hD = terrainHeightAt(x, z - e);
  const hU = terrainHeightAt(x, z + e);
  let nx = hL - hR;
  let ny = 2 * e;
  let nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

export type SurfaceType = 'highway' | 'road' | 'sidewalk' | 'sand' | 'wet_sand' | 'grass' | 'dirt' | 'water' | 'pier';

export function surfaceAt(x: number, z: number, curY = 0): SurfaceType {
  if (deckHeight(x, z, curY) > 0) return 'highway';
  if (isOnOuterHighway(x, z, 1)) return 'highway';
  const ap = DECK.AIRPORT;
  if (x >= ap.x0 && x <= ap.x1 && z >= ap.z0 && z <= ap.z1) return 'road';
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
  // Rural highway gas station paved aprons
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 46) return 'road';
  // Suburban neighborhoods (paved avenues + residential lawns/sidewalks)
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
  // Dynamic natural sandy shoreline band along EVERY southern cove & beach (Ocean Beach, Sunset Cove, Emerald Cove, Coral Point)
  const coastZ = coastlineZAt(x);
  const shoreDist = coastZ - z;
  if (x >= -640 && x <= 560 && z >= 522 && z <= coastZ + 4) {
    return z >= 596 ? 'wet_sand' : 'sand';
  }
  if (shoreDist >= -2 && shoreDist <= 135) {
    return shoreDist <= 28 ? 'wet_sand' : 'sand';
  }
  // Western sandy perimeter bays & Vast Western Golden Dunes (organic undulating boundary)
  const desertWestEdge = -880 + coastFbm(z, 4.1) * 190;
  const desertNorthEdge = -520 + coastFbm(x, 2.7) * 250;
  if (x < desertWestEdge) {
    if (shoreDist < 180) return 'wet_sand';
    // Northern Whispering Pines & Pinecrest Foothills are lush forest grass/dirt, south is Golden Dunes
    if (z < desertNorthEdge) return terrainHeightAt(x, z) > 26 ? 'dirt' : 'grass';
    return 'sand';
  }
  // Northern & Eastern Highlands / Rocky Mountain Peaks
  const h = terrainHeightAt(x, z);
  if (h > 28) return 'dirt';
  return 'grass';
}

/** 0 = firm pavement/grass, 0.35 = wet shoreline sand, 0.75..1.0 = deep dry beach/dune sand. */
export function sandFactorAt(x: number, z: number, curY = 0): number {
  const s = surfaceAt(x, z, curY);
  if (s === 'wet_sand') return 0.4;
  if (s === 'sand') {
    const duneDepth = x < -950 && z > -480 ? clampVal(0.8 + Math.abs(Math.sin(x * 0.013 + z * 0.011)) * 0.2, 0.8, 1.0) : 0.72;
    return duneDepth;
  }
  return 0;
}

export function districtNameAt(x: number, z: number, curY = 0): string {
  if (deckHeight(x, z, curY) > 2) {
    if (Math.abs(x - DECK.BRIDGE.x) <= 24 && z > DECK.BRIDGE.z0) return 'OCEAN CAUSEWAY BRIDGE';
    return 'INNER RING EXPRESSWAY';
  }
  // Check rural gas stations & suburbs before broad regional fallbacks
  const gasNear = nearestRuralGasStation(x, z);
  if (gasNear.dist <= 65) return gasNear.station.name;
  const sub = isInSuburbanZone(x, z, 10);
  if (sub && !isOnOuterHighway(x, z, 2)) return sub.name;
  if (isOnOuterHighway(x, z, 2)) {
    if (Math.abs(x) > 2900 || Math.abs(z) > 2900) return 'SAN NOVA OUTER BELTWAY';
    if (x < -700) return 'GOLDEN DUNES EXPRESSWAY';
    if (z < -700) return 'NORTH RIDGE HIGHWAY';
    return 'EAST COAST EXPRESSWAY';
  }
  const ap = DECK.AIRPORT;
  if (x >= ap.x0 - 30 && x <= ap.x1 + 30 && z >= ap.z0 - 30 && z <= ap.z1 + 50) return 'SAN NOVA INTL AIRPORT';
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
  if (x < -740 && z >= -480) return z > 1200 ? 'SOUTH GOLDEN DUNES' : 'WEST GOLDEN DUNES';
  if (z < -740) return 'NORTH SAN NOVA HILLS';
  if (x > 740) return 'EMERALD COAST & HILLS';
  if (z >= 360 && x <= 220) return 'OCEAN BEACH ART DECO';
  if (z >= 320 && x > 220) return 'VICE MARINA & PORT';
  if (Math.abs(x) < 200 && Math.abs(z) < 200) return 'DOWNTOWN FINANCIAL CORE';
  if (x <= -170 && z >= -180 && z < 360) return 'LITTLE HAVANA · CALLE NOVA';
  if (x >= 170 && z < 160 && z > -360) return 'WYNWOOD ARTS DISTRICT';
  if (z <= -220) return 'LEONIDA STRIP PLAZA';
  return 'SAN NOVA METRO';
}

export function groundHeightAt(x: number, z: number, curY = 0): number {
  const dh = deckHeight(x, z, curY);
  if (dh > 0) return dh;
  // Pier deck
  if (z > 606 && z <= CORE_PIER_END && Math.abs(x - CORE_PIER_X) < 5) return 0.45;
  // Core city blocks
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
  // Outer sidewalk ring around core city
  const inside = Math.abs(x) <= CORE_HALF + 16 && z >= -CORE_HALF - 16 && z <= CORE_HALF + 16;
  const core = Math.abs(x) < CORE_HALF + 10 && z > -CORE_HALF - 10 && z < CORE_HALF + 10;
  if (inside && !core) return CORE_SIDEWALK_Y;
  // Outer highway slight crown above terrain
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
