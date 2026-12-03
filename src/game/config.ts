// Shared constants and small math helpers for the whole game.
import {
  AIRPORT_RUNWAYS,
  BEACH_ZONES,
  BUS_HQ_POS,
  CAMPSITE_ZONE,
  COASTAL_ISLETS,
  CORE_BLOCK_HALF,
  CORE_HALF,
  CORE_NB,
  CORE_P,
  CORE_PIER_END,
  CORE_PIER_X,
  CORE_ROAD_W,
  CORE_SIDEWALK_Y,
  DECK,
  EXTRA_CITIES,
  FARM_ZONES,
  FOREST_ZONES,
  HIGHWAY_EXITS,
  HILL_ZONES,
  MILITARY_BASE,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  OCEAN_WATER_Y,
  OUTER_HIGHWAYS,
  RURAL_GAS_STATIONS,
  SUBURBAN_ZONES,
  VILLAGE_ZONES,
  WEAPONS,
  WEAPON_ORDER,
  WEAPON_SHOP_ORDER,
  WORLD_BOUNDS,
  WORLD_HALF,
  WORLD_MILES,
  applySandFootPhysics,
  applySandVehiclePhysics,
  beachAt,
  clampVal,
  coastlineZAt,
  createMovementState,
  deckHeight,
  distToOuterHighway,
  districtNameAt,
  extraCityAt,
  farmAt,
  farmCropFieldAt,
  forestAt,
  groundHeightAt,
  isInCampsite,
  isInMilitaryBase,
  isInSuburbanZone,
  isMeleeWeapon,
  isOceanAt,
  isOnOuterHighway,
  islandRadiusAt,
  lerpVal,
  nationalParkAt,
  nearestRuralGasStation,
  oceanSeabedYAt,
  sandFactorAt,
  shouldIncludeOceanQuad,
  signedCoastDistanceAt,
  smoothVal,
  stepMovementState,
  surfaceAt,
  terrainHeightAt,
  terrainSlopeAt,
  villageAt,
} from './terrain';
import type {
  AirportRunwayDef,
  BeachZone,
  CoastalIslet,
  ExtraCityZone,
  FarmCropKind,
  FarmZone,
  ForestZone,
  HighwayCorridor,
  HighwayExitDef,
  HillZone,
  MovementInput,
  MovementState,
  NationalParkZone,
  RuralGasStationDef,
  SuburbanZone,
  SurfaceType,
  VillageZone,
  WeaponDef,
  WeaponId,
} from './terrain';

export {
  AIRPORT_RUNWAYS,
  BEACH_ZONES,
  BUS_HQ_POS,
  CAMPSITE_ZONE,
  COASTAL_ISLETS,
  DECK,
  EXTRA_CITIES,
  FARM_ZONES,
  FOREST_ZONES,
  HIGHWAY_EXITS,
  HILL_ZONES,
  MILITARY_BASE,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  OCEAN_WATER_Y,
  OUTER_HIGHWAYS,
  RURAL_GAS_STATIONS,
  SUBURBAN_ZONES,
  VILLAGE_ZONES,
  WEAPONS,
  WEAPON_ORDER,
  WEAPON_SHOP_ORDER,
  WORLD_HALF,
  WORLD_MILES,
  applySandFootPhysics,
  applySandVehiclePhysics,
  beachAt,
  coastlineZAt,
  createMovementState,
  deckHeight,
  distToOuterHighway,
  districtNameAt,
  extraCityAt,
  farmAt,
  farmCropFieldAt,
  forestAt,
  isInCampsite,
  isInMilitaryBase,
  isInSuburbanZone,
  isMeleeWeapon,
  isOceanAt,
  isOnOuterHighway,
  islandRadiusAt,
  nationalParkAt,
  nearestRuralGasStation,
  oceanSeabedYAt,
  sandFactorAt,
  shouldIncludeOceanQuad,
  signedCoastDistanceAt,
  stepMovementState,
  surfaceAt,
  terrainHeightAt,
  terrainSlopeAt,
  villageAt,
};
export type {
  AirportRunwayDef,
  BeachZone,
  CoastalIslet,
  ExtraCityZone,
  FarmCropKind,
  FarmZone,
  ForestZone,
  HighwayCorridor,
  HighwayExitDef,
  HillZone,
  MovementInput,
  MovementState,
  NationalParkZone,
  RuralGasStationDef,
  SuburbanZone,
  SurfaceType,
  VillageZone,
  WeaponDef,
  WeaponId,
};

export const P = CORE_P; // distance between road center lines
export const ROAD_W = CORE_ROAD_W; // asphalt width
export const SLAB = P - ROAD_W; // block slab (incl. sidewalks)
export const BLOCK_HALF = CORE_BLOCK_HALF; // 47
export const INNER_HALF = 42; // buildable half-size (5m sidewalk)
export const NB = CORE_NB; // blocks per side
export const HALF = CORE_HALF; // 513
export const SIDEWALK_Y = CORE_SIDEWALK_Y;

export const LANE_INNER = 2.4;
export const LANE_OUTER = 5.9;
export const PARK_OFF = 8.9;
export const STOP_DIST = 17;
export const CORNER = 12.5; // pedestrian corner offset from intersection center

export const BOUNDS = WORLD_BOUNDS;
export const PIER_X = CORE_PIER_X;
export const PIER_END = CORE_PIER_END;

// Redesigned Coastal City District Layout (rows = j north->south, cols = i west->east)
// Steps naturally from northern foothills/park -> civic & midtown -> dense waterfront skyline -> beachfront resorts & deepwater port
export const DISTRICTS: string[] = [
  'RRRRCCIII',
  'RRPRCMCCI',
  'RHRQMMCGI',
  'RCADDDMCI',
  'RCMDBDACI',
  'RCADDUCCI',
  'RCMCVLYCI',
  'TTCVMVSKK',
  'TTTTTTKKK',
];

export function roadLine(k: number) {
  return (k - NB / 2) * P;
}
export function blockCenter(i: number) {
  return (i - (NB - 1) / 2) * P;
}

// Traffic signals --------------------------------------------------
// returns 0 green, 1 yellow, 2 red for the given axis (0 = traffic moving along x, 1 = along z)
export const SIGNAL_CYCLE = 26;
export function signalState(k: number, l: number, axis: 0 | 1, t: number): number {
  const p = (t + ((k * 7 + l * 5) % 13) * 2) % SIGNAL_CYCLE;
  if (axis === 0) {
    if (p < 10) return 0;
    if (p < 12) return 1;
    return 2;
  }
  if (p < 13) return 2;
  if (p < 23) return 0;
  if (p < 25) return 1;
  return 2;
}
/** seconds until the given axis turns green (0 if already green) */
export function redRemaining(k: number, l: number, axis: 0 | 1, t: number): number {
  const p = (t + ((k * 7 + l * 5) % 13) * 2) % SIGNAL_CYCLE;
  if (axis === 0) return p >= 12 ? SIGNAL_CYCLE - p : 0;
  if (p < 13) return 13 - p;
  if (p >= 25) return SIGNAL_CYCLE - p + 13;
  return 0;
}

// Rng ---------------------------------------------------------------
export class Rng {
  s: number;
  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    // mulberry32
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length) % arr.length];
  }
  chance(p: number) {
    return this.next() < p;
  }
}

export const clamp = clampVal;
export const lerp = lerpVal;
export const smooth = smoothVal;

export function angDiff(a: number, b: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function dampAngle(cur: number, target: number, rate: number, dt: number) {
  return cur + angDiff(cur, target) * (1 - Math.exp(-rate * dt));
}

export function groundHeight(x: number, z: number, curY = 0): number {
  return groundHeightAt(x, z, curY);
}

export function nearestNode(x: number, z: number): [number, number] {
  const k = clamp(Math.round(x / P + NB / 2), 0, NB);
  const l = clamp(Math.round(z / P + NB / 2), 0, NB);
  return [k, l];
}
