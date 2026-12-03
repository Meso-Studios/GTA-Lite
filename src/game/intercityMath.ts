// Pure deterministic math for cruising-altitude clouds, wooded interstate corridors,
// intercity regional hospitals & waystations, highway traffic spawning, and graphics performance budgets.
// Zero Three.js dependencies so every invariant can be verified directly via node:test.

import {
  AIRPORT_RUNWAYS,
  CAMPSITE_ZONE,
  EXTRA_CITIES,
  HIGHWAY_EXITS,
  MILITARY_BASE,
  OUTER_HIGHWAYS,
  VILLAGE_ZONES,
  WORLD_HALF,
  isOceanAt,
  isOnOuterHighway,
  terrainHeightAt,
} from './terrain';
import type { QualityTier } from './dlssSim';

// ------------------------------------------------------------------ 1. Cruising-Altitude 3D Cloud Deck
export const CRUISING_CLOUD_ALTITUDE = {
  minY: 225,
  maxY: 475,
  wrapHalf: 11200,
} as const;

export interface CloudPuffPlacement {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  yaw: number;
  layer: 'cumulus' | 'underbelly' | 'stratus';
  shade: number; // 0.86..1.05 natural brightness variation
}

function seeded01(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Deterministically generates 3D volumetric cloud clusters at aircraft cruising altitude (225m–475m)
 * spanning the full 15-mile × 15-mile sky so planes fly through & above clouds and ground views have natural sky depth.
 */
export function generateCruisingCloudPuffs(clusterCount = 210): CloudPuffPlacement[] {
  const puffs: CloudPuffPlacement[] = [];
  const span = CRUISING_CLOUD_ALTITUDE.wrapHalf * 2;
  const gridN = Math.ceil(Math.sqrt(clusterCount));
  const cell = span / gridN;

  let idx = 0;
  for (let gx = 0; gx < gridN; gx++) {
    for (let gz = 0; gz < gridN; gz++) {
      if (idx >= clusterCount) break;
      const sBase = 9101 + idx * 97;
      const cx = -CRUISING_CLOUD_ALTITUDE.wrapHalf + (gx + 0.12 + seeded01(sBase + 1) * 0.76) * cell;
      const cz = -CRUISING_CLOUD_ALTITUDE.wrapHalf + (gz + 0.12 + seeded01(sBase + 2) * 0.76) * cell;
      const isStratus = idx % 5 === 0;
      const baseAlt = isStratus
        ? 365 + seeded01(sBase + 3) * 85 // 365m–450m high airy cloud deck
        : 242 + seeded01(sBase + 3) * 115; // 242m–357m main billowing cumulus cruising deck

      const mainRx = isStratus ? 76 + seeded01(sBase + 4) * 68 : 42 + seeded01(sBase + 4) * 44;
      const mainRz = isStratus ? 48 + seeded01(sBase + 5) * 44 : 34 + seeded01(sBase + 5) * 38;
      const mainRy = isStratus ? 17 + seeded01(sBase + 6) * 11 : 25 + seeded01(sBase + 6) * 20;
      const clusterYaw = seeded01(sBase + 7) * Math.PI * 2;
      const lobeCount = isStratus ? 4 : 5 + Math.floor(seeded01(sBase + 8) * 3);

      // Soft shaded cloud base underbelly for cumulus volumetric depth
      if (!isStratus) {
        puffs.push({
          x: cx,
          y: Math.max(CRUISING_CLOUD_ALTITUDE.minY, baseAlt - mainRy * 0.24),
          z: cz,
          sx: mainRx * 1.06,
          sy: mainRy * 0.62,
          sz: mainRz * 1.04,
          yaw: clusterYaw,
          layer: 'underbelly',
          shade: 0.88 + seeded01(sBase + 9) * 0.08,
        });
      }

      for (let l = 0; l < lobeCount; l++) {
        const ls = sBase + 20 + l * 13;
        const ang = (l / lobeCount) * Math.PI * 2 + seeded01(ls + 1) * 0.7;
        const rad = l === 0 ? 0 : (0.38 + seeded01(ls + 2) * 0.62);
        const ox = Math.cos(ang) * mainRx * rad;
        const oz = Math.sin(ang) * mainRz * rad;
        const lift = l === 0 ? mainRy * 0.36 : seeded01(ls + 3) * mainRy * 0.52;
        const scaleK = l === 0 ? 0.92 : 0.52 + seeded01(ls + 4) * 0.40;
        const py = Math.min(CRUISING_CLOUD_ALTITUDE.maxY, Math.max(CRUISING_CLOUD_ALTITUDE.minY, baseAlt + lift));

        puffs.push({
          x: cx + ox,
          y: py,
          z: cz + oz,
          sx: mainRx * scaleK,
          sy: mainRy * (l === 0 ? 1.05 : 0.72 + seeded01(ls + 5) * 0.42),
          sz: mainRz * scaleK * (0.86 + seeded01(ls + 6) * 0.28),
          yaw: clusterYaw + seeded01(ls + 7) * 0.6,
          layer: isStratus ? 'stratus' : 'cumulus',
          shade: 0.95 + seeded01(ls + 8) * 0.10,
        });
      }
      idx++;
    }
  }
  return puffs;
}

// ------------------------------------------------------------------ 2. Regional Hospitals & Intercity Waystations
export interface RegionalHospitalDef {
  id: string;
  name: string;
  region: string;
  x: number;
  z: number;
  yaw: number;
  isDowntown?: boolean;
  /** Spawn point directly outside the Emergency Room entrance. */
  respawnX: number;
  respawnZ: number;
}

export const INTERCITY_HOSPITALS: readonly RegionalHospitalDef[] = [
  {
    id: 'hosp_downtown',
    name: 'GTA STIX GENERAL HOSPITAL',
    region: 'Downtown Financial Core',
    x: -342,
    z: -228,
    yaw: 0,
    isDowntown: true,
    respawnX: -342,
    respawnZ: -183,
  },
  {
    id: 'hosp_port_stix',
    name: 'PORT STIX HARBOR MEDICAL CENTER',
    region: 'Port Stix',
    x: 4220,
    z: -320,
    yaw: 0,
    respawnX: 4220,
    respawnZ: -286,
  },
  {
    id: 'hosp_solara',
    name: 'SOLARA SUNBELT MEDICAL CENTER',
    region: 'Solara City',
    x: -3420,
    z: 1520,
    yaw: Math.PI,
    respawnX: -3420,
    respawnZ: 1486,
  },
  {
    id: 'hosp_i105_alpine',
    name: 'ALPINE CORRIDOR TRAUMA CENTER',
    region: 'I-105 North Corridor',
    x: 92,
    z: -3150,
    yaw: -Math.PI / 2,
    respawnX: 58,
    respawnZ: -3150,
  },
  {
    id: 'hosp_i95_west',
    name: 'WEST COASTAL EMERGENCY CLINIC',
    region: 'I-95 West Corridor',
    x: -2680,
    z: -86,
    yaw: 0,
    respawnX: -2680,
    respawnZ: -52,
  },
  {
    id: 'hosp_i405_north',
    name: 'NORTH BELTWAY REGIONAL HOSPITAL',
    region: 'I-405 Northern Beltway',
    x: 1920,
    z: -5115,
    yaw: Math.PI,
    respawnX: 1920,
    respawnZ: -5149,
  },
];

/** Returns the closest hospital respawn point to any (x, z) position across the 15-mile map. */
export function findNearestHospital(x: number, z: number): RegionalHospitalDef {
  let best = INTERCITY_HOSPITALS[0];
  let bestD2 = Infinity;
  for (const h of INTERCITY_HOSPITALS) {
    const dx = h.respawnX - x;
    const dz = h.respawnZ - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = h;
    }
  }
  return best;
}

export interface IntercityWaystationDef {
  id: string;
  name: string;
  kind: 'diner' | 'motel' | 'rest_plaza' | 'ems_outpost' | 'farmstand';
  x: number;
  z: number;
  yaw: number;
}

/** Roadside diners, highway motels, rest plazas, sheriff/EMS outposts & farmstands between cities. */
export const INTERCITY_WAYSTATIONS: readonly IntercityWaystationDef[] = [
  // I-95 East (between GTA STIX Downtown, Airport & Port Stix)
  { id: 'ws_e_diner', name: 'STIX ROUTE 95 DINER', kind: 'diner', x: 3560, z: 74, yaw: Math.PI },
  { id: 'ws_e_plaza', name: 'HARBOR REST PLAZA & FUEL', kind: 'rest_plaza', x: 5620, z: 78, yaw: Math.PI },
  // I-95 West (between GTA STIX Downtown, Solara Junction & Mesa Springs)
  { id: 'ws_w_motel', name: 'PINEVIEW INTERSTATE MOTEL', kind: 'motel', x: -1620, z: -78, yaw: 0 },
  { id: 'ws_w_diner', name: 'SUNSET GRILL & TRUCK STOP', kind: 'diner', x: -4120, z: 74, yaw: Math.PI },
  { id: 'ws_w_ems', name: 'WEST CORRIDOR SHERIFF & EMS', kind: 'ems_outpost', x: -6180, z: -72, yaw: 0 },
  // I-105 North (between Downtown, Farms, Beltway & Mount Nova)
  { id: 'ws_n_farm', name: 'SUNCREST ORCHARD MARKET', kind: 'farmstand', x: -68, z: -2420, yaw: Math.PI / 2 },
  { id: 'ws_n_plaza', name: 'ALPINE VIEW SERVICE PLAZA', kind: 'rest_plaza', x: 82, z: -4320, yaw: -Math.PI / 2 },
  { id: 'ws_n_motel', name: 'TIMBERLINE LODGE MOTEL', kind: 'motel', x: -78, z: -6420, yaw: Math.PI / 2 },
  // I-405 Beltway (connecting Pinecrest, Campsite, Willowbrook, Port Stix & Solara City)
  { id: 'ws_bn_diner', name: 'BELTWAY CROSSROADS DINER', kind: 'diner', x: -1250, z: -5120, yaw: Math.PI },
  { id: 'ws_be_ems', name: 'EAST BELTWAY PATROL & EMS', kind: 'ems_outpost', x: 5120, z: -2550, yaw: Math.PI / 2 },
  { id: 'ws_bw_plaza', name: 'COASTAL RIDGE REST STOP', kind: 'rest_plaza', x: -5120, z: -2150, yaw: -Math.PI / 2 },
  // Pacific Coast Route 1 (between Solara City & Harbor Cove)
  { id: 'ws_sr1_diner', name: 'COASTLINE CLAM SHACK & DINER', kind: 'diner', x: -2720, z: 2124, yaw: 0 },
];

// ------------------------------------------------------------------ 3. Dense Wooded Interstate Corridors
export type HighwayTreeSpecies = 'oak' | 'maple' | 'birch' | 'pine';

export interface HighwayTreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  heightRatio: number;
  yaw: number;
  species: HighwayTreeSpecies;
  tint: number;
}

export interface HighwayPolePlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Checks if a roadside (x, z) point is clear of highway asphalt, exits, cities, villages, hospitals, waystations, runways & ocean. */
export function isClearForHighwayTree(x: number, z: number): boolean {
  if (Math.abs(x) > WORLD_HALF - 180 || Math.abs(z) > WORLD_HALF - 180) return false;
  // Never inside downtown core or inner ring highway
  if (Math.abs(x) < 690 && Math.abs(z) < 690) return false;
  // Never in ocean or submerged tide line (dry flat highway shoulders sit at gy = 0.0)
  if (isOceanAt(x, z)) return false;
  const gy = terrainHeightAt(x, z);
  if (gy < -0.05) return false;
  // Never on any highway asphalt or immediate shoulder (< 18.5m from centerline)
  if (isOnOuterHighway(x, z, 3.8)) return false;
  // Keep highway exit ramps & gore islands clean
  for (const ex of HIGHWAY_EXITS) {
    if (Math.hypot(x - ex.x, z - ex.z) < 92) return false;
  }
  // Keep outer cities, villages, campsite, military base, airport runways clear
  for (const ec of EXTRA_CITIES) {
    if (Math.abs(x - ec.cx) < ec.rx + 45 && Math.abs(z - ec.cz) < ec.rz + 45) return false;
  }
  for (const v of VILLAGE_ZONES) {
    if (Math.abs(x - v.cx) < v.rx + 36 && Math.abs(z - v.cz) < v.rz + 36) return false;
  }
  if (Math.hypot(x - CAMPSITE_ZONE.cx, z - CAMPSITE_ZONE.cz) < CAMPSITE_ZONE.r + 35) return false;
  if (x >= MILITARY_BASE.x0 - 50 && x <= MILITARY_BASE.x1 + 50 && z >= MILITARY_BASE.z0 - 50 && z <= MILITARY_BASE.z1 + 50) return false;
  // Airport complex & runways
  if (x >= 1260 && x <= 3260 && z >= -1180 && z <= -60) return false;
  for (const rwy of AIRPORT_RUNWAYS) {
    if (Math.abs(x - rwy.cx) < rwy.length * 0.56 && Math.abs(z - rwy.cz) < rwy.width * 2.5) return false;
  }
  // Keep regional hospitals & waystations clear
  for (const h of INTERCITY_HOSPITALS) {
    if (Math.hypot(x - h.x, z - h.z) < 58) return false;
  }
  for (const ws of INTERCITY_WAYSTATIONS) {
    if (Math.hypot(x - ws.x, z - ws.z) < 52) return false;
  }
  return true;
}

/**
 * Generates thousands of mature deciduous & evergreen woodland trees tightly flanking BOTH sides
 * of every OUTER_HIGHWAYS corridor (creating the lush green interstate tree wall from the reference photo).
 */
export function generateHighwayWoodlandTrees(): HighwayTreePlacement[] {
  const out: HighwayTreePlacement[] = [];
  let seq = 1;

  for (let hIdx = 0; hIdx < OUTER_HIGHWAYS.length; hIdx++) {
    const hw = OUTER_HIGHWAYS[hIdx];
    const span = hw.a1 - hw.a0;
    // Dense 3-row deep woodland wall along both sides: front edge (21–36m), mid forest (36–64m), deep canopy (64–106m)
    const step = span > 4000 ? 22.0 : 18.5;
    for (let pos = hw.a0 + 28; pos <= hw.a1 - 28; pos += step) {
      for (const side of [-1, 1] as const) {
        for (let row = 0; row < 3; row++) {
          const s = seq++ * 73 + hIdx * 997;
          const jitterAlong = (seeded01(s + 1) - 0.5) * 16.0;
          const offset = row === 0
            ? hw.halfW + 6.5 + seeded01(s + 2) * 14.5 // 21.5m..36m off centerline
            : row === 1
              ? hw.halfW + 21.0 + seeded01(s + 2) * 28.0 // 36m..64m mid woodland wall
              : hw.halfW + 49.0 + seeded01(s + 2) * 42.0; // 64m..106m deep rolling forest backdrop
          const along = pos + jitterAlong;
          const x = hw.axis === 'x' ? along : hw.fixed + side * offset;
          const z = hw.axis === 'x' ? hw.fixed + side * offset : along;

          if (!isClearForHighwayTree(x, z)) continue;

          // Desert southwest uses slightly sparser scrub/oaks, while northern/eastern corridors are lush mixed deciduous + pine
          const isDesertArea = x < -5600 && z > -2400 && z < 2600;
          if (isDesertArea && seeded01(s + 9) < 0.62) continue;

          const spRoll = seeded01(s + 3);
          const isAlpine = z < -4200;
          const species: HighwayTreeSpecies = isAlpine
            ? (spRoll < 0.48 ? 'pine' : spRoll < 0.78 ? 'oak' : spRoll < 0.90 ? 'maple' : 'birch')
            : (spRoll < 0.50 ? 'oak' : spRoll < 0.76 ? 'maple' : spRoll < 0.89 ? 'birch' : 'pine');

          const gy = terrainHeightAt(x, z);
          const scale = (row === 0 ? 0.96 : row === 1 ? 1.18 : 1.32) + seeded01(s + 4) * 0.74;
          const heightRatio = 0.86 + seeded01(s + 5) * 0.42;
          out.push({
            x,
            y: gy - 0.15,
            z,
            scale,
            heightRatio,
            yaw: seeded01(s + 6) * Math.PI * 2,
            species,
            tint: 0.76 + seeded01(s + 7) * 0.38,
          });
        }
      }
    }
  }
  return out;
}

/** Places wooden roadside utility poles along the treeline behind highway shoulders (matching the reference photo). */
export function generateHighwayUtilityPoles(): HighwayPolePlacement[] {
  const poles: HighwayPolePlacement[] = [];
  for (let hIdx = 0; hIdx < OUTER_HIGHWAYS.length; hIdx++) {
    const hw = OUTER_HIGHWAYS[hIdx];
    const side = hIdx % 2 === 0 ? -1 : 1;
    const offset = hw.halfW + 9.5;
    for (let pos = hw.a0 + 60; pos <= hw.a1 - 60; pos += 110) {
      const x = hw.axis === 'x' ? pos : hw.fixed + side * offset;
      const z = hw.axis === 'x' ? hw.fixed + side * offset : pos;
      if (!isClearForHighwayTree(x, z)) continue;
      poles.push({
        x,
        y: terrainHeightAt(x, z) - 0.1,
        z,
        yaw: hw.axis === 'x' ? 0 : Math.PI / 2,
      });
    }
  }
  return poles;
}

// ------------------------------------------------------------------ 4. Intercity Highway Traffic Spawner
export interface IntercityTrafficSpawn {
  x: number;
  z: number;
  dx: number;
  dz: number;
  yaw: number;
  cruiseSpeed: number;
  corridorId: string;
  axis: 'x' | 'z';
  fixedLaneCoord: number;
  minBound: number;
  maxBound: number;
}

/**
 * Finds a valid multi-lane highway traffic spawn point on OUTER_HIGHWAYS near (px, pz),
 * so players driving between cities always see lively oncoming & same-direction interstate traffic.
 */
export function sampleIntercityHighwaySpawn(
  px: number,
  pz: number,
  minD: number,
  maxD: number,
  rand01: () => number = Math.random,
): IntercityTrafficSpawn | null {
  // Collect all highway corridors whose bounding corridor passes near the player
  const candidates = OUTER_HIGHWAYS.filter((hw) => {
    const perp = hw.axis === 'x' ? Math.abs(pz - hw.fixed) : Math.abs(px - hw.fixed);
    if (perp > maxD + 40) return false;
    const along = hw.axis === 'x' ? px : pz;
    return along >= hw.a0 - maxD && along <= hw.a1 + maxD;
  });
  if (candidates.length === 0) return null;

  for (let attempt = 0; attempt < 12; attempt++) {
    const hw = candidates[Math.floor(rand01() * candidates.length)];
    const alongPlayer = hw.axis === 'x' ? px : pz;
    const aheadSign = rand01() < 0.65 ? 1 : -1;
    const alongOffset = aheadSign * (minD * 0.7 + rand01() * (maxD - minD * 0.5));
    const along = alongPlayer + alongOffset;
    if (along < hw.a0 + 45 || along > hw.a1 - 45) continue;

    // Pick travel direction (+1 or -1) and corresponding right-hand inner/outer lane
    const dir = rand01() < 0.5 ? 1 : -1;
    const laneOffset = (rand01() < 0.5 ? 4.2 : 9.4); // 2 lanes each direction on 30m highway
    const dx = hw.axis === 'x' ? dir : 0;
    const dz = hw.axis === 'z' ? dir : 0;
    // Right-hand side of travel direction: right vector = (-dz, dx)
    const rx = -dz;
    const rz = dx;
    const baseX = hw.axis === 'x' ? along : hw.fixed;
    const baseZ = hw.axis === 'x' ? hw.fixed : along;
    const x = baseX + rx * laneOffset;
    const z = baseZ + rz * laneOffset;

    const d = Math.hypot(x - px, z - pz);
    if (d < minD || d > maxD) continue;
    if (isOceanAt(x, z)) continue;

    return {
      x,
      z,
      dx,
      dz,
      yaw: Math.atan2(dx, dz),
      cruiseSpeed: 21 + rand01() * 9.5, // realistic 47–68 mph highway cruising
      corridorId: hw.id,
      axis: hw.axis,
      fixedLaneCoord: hw.axis === 'x' ? z : x,
      minBound: hw.a0 + 25,
      maxBound: hw.a1 - 25,
    };
  }
  return null;
}

// ------------------------------------------------------------------ 5. Graphics Performance Budgets Across All Tiers
export interface TierPerfBudget {
  dprCap: number;
  shadowSize: number;
  shadowUpdateFrames: number;
  shadowMoveThresholdM: number;
  shadowDist: number;
  baseViewDist: number;
  maxViewDist: number;
  grassRatio: number;
  cloudRatio: number;
  highwayTreeRatio: number;
  rtxEnabledByDefault: boolean;
  msaa: number;
  traffic: number;
  parked: number;
  peds: number;
  pedAnimLodDist: number;
  entityShadowDist: number;
}

/**
 * Balanced low-lag performance budgets across ALL four graphics tiers.
 * Keeps gameplay smooth even on integrated GPUs while scaling visual richness smoothly from Low -> Ultra.
 */
export const QUALITY_PERF_BUDGETS: Record<QualityTier, TierPerfBudget> = {
  low: {
    dprCap: 1.0,
    shadowSize: 0,
    shadowUpdateFrames: 999,
    shadowMoveThresholdM: 999,
    shadowDist: 0,
    baseViewDist: 1050,
    maxViewDist: 2800,
    grassRatio: 0.0,
    cloudRatio: 0.45,
    highwayTreeRatio: 0.55,
    rtxEnabledByDefault: false,
    msaa: 0,
    traffic: 12,
    parked: 12,
    peds: 20,
    pedAnimLodDist: 45,
    entityShadowDist: 0,
  },
  medium: {
    dprCap: 1.15,
    shadowSize: 1024,
    shadowUpdateFrames: 4,
    shadowMoveThresholdM: 2.2,
    shadowDist: 85,
    baseViewDist: 1650,
    maxViewDist: 4400,
    grassRatio: 0.42,
    cloudRatio: 0.72,
    highwayTreeRatio: 0.78,
    rtxEnabledByDefault: false,
    msaa: 0,
    traffic: 20,
    parked: 22,
    peds: 32,
    pedAnimLodDist: 62,
    entityShadowDist: 48,
  },
  high: {
    dprCap: 1.35,
    shadowSize: 1536,
    shadowUpdateFrames: 3,
    shadowMoveThresholdM: 1.6,
    shadowDist: 115,
    baseViewDist: 2450,
    maxViewDist: 6400,
    grassRatio: 0.75,
    cloudRatio: 0.9,
    highwayTreeRatio: 0.92,
    rtxEnabledByDefault: true,
    msaa: 2,
    traffic: 28,
    parked: 32,
    peds: 46,
    pedAnimLodDist: 78,
    entityShadowDist: 62,
  },
  ultra: {
    dprCap: 1.5,
    shadowSize: 2048,
    shadowUpdateFrames: 2,
    shadowMoveThresholdM: 1.2,
    shadowDist: 145,
    baseViewDist: 3300,
    maxViewDist: 8600,
    grassRatio: 1.0,
    cloudRatio: 1.0,
    highwayTreeRatio: 1.0,
    rtxEnabledByDefault: true,
    msaa: 2,
    traffic: 36,
    parked: 42,
    peds: 60,
    pedAnimLodDist: 92,
    entityShadowDist: 76,
  },
};
