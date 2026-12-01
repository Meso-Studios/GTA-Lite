// Pure deterministic destination-driven crowd & traffic inflow/outflow system for San Nova.
// Guides pedestrians and AI vehicles smoothly IN and OUT of ideal spots: Beaches, Parks,
// Cathedral of Commerce Grand Plaza, Boardwalk, National Parks, and Villages.
// Zero Three.js dependencies for fast deterministic node:test verification.

export type FlowSpotKind = 'beach' | 'park' | 'plaza' | 'boardwalk' | 'village';

export interface FlowEntryPoint {
  x: number;
  z: number;
}

export interface IdealFlowSpot {
  id: string;
  name: string;
  kind: FlowSpotKind;
  cx: number;
  cz: number;
  radius: number;
  weight: number;
  /** Sidewalk / boulevard gateways where people enter and exit the destination. */
  entries: FlowEntryPoint[];
}

export type FlowPhase = 'entering' | 'lingering' | 'exiting';

export const IDEAL_FLOW_SPOTS: readonly IdealFlowSpot[] = [
  // Sunlit Coastal Beaches & Oceanfront Promenade
  {
    id: 'ocean_beach_west',
    name: 'Ocean Beach West',
    kind: 'beach',
    cx: -260,
    cz: 576,
    radius: 56,
    weight: 1.5,
    entries: [
      { x: -285, z: 513 },
      { x: -171, z: 513 },
    ],
  },
  {
    id: 'ocean_beach_central',
    name: 'San Nova Central Beach',
    kind: 'beach',
    cx: -55,
    cz: 580,
    radius: 64,
    weight: 1.8,
    entries: [
      { x: -114, z: 513 },
      { x: 0, z: 513 },
      { x: 57, z: 513 },
    ],
  },
  {
    id: 'ocean_beach_east',
    name: 'Coral Boardwalk Beach',
    kind: 'boardwalk',
    cx: 170,
    cz: 576,
    radius: 58,
    weight: 1.5,
    entries: [
      { x: 114, z: 513 },
      { x: 228, z: 513 },
    ],
  },
  // Lush Urban Parks
  {
    id: 'central_park',
    name: 'San Nova Central Park',
    kind: 'park',
    cx: -171,
    cz: -171,
    radius: 44,
    weight: 1.7,
    entries: [
      { x: -171, z: -124 },
      { x: -171, z: -218 },
      { x: -124, z: -171 },
      { x: -218, z: -171 },
    ],
  },
  {
    id: 'bayfront_park',
    name: 'Bayfront Palm Park',
    kind: 'park',
    cx: 171,
    cz: 171,
    radius: 44,
    weight: 1.5,
    entries: [
      { x: 171, z: 124 },
      { x: 171, z: 218 },
      { x: 124, z: 171 },
      { x: 218, z: 171 },
    ],
  },
  // Flagship 750ft Cathedral of Commerce Shopping Mall & Public Plaza
  {
    id: 'cathedral_plaza',
    name: 'Cathedral of Commerce Plaza',
    kind: 'plaza',
    cx: 0,
    cz: -88,
    radius: 42,
    weight: 2.0,
    entries: [
      { x: 0, z: -57 },
      { x: -45, z: -114 },
      { x: 45, z: -114 },
      { x: 0, z: -135 },
    ],
  },
  // Downtown Financial & Spawn Promenade Plaza
  {
    id: 'calle_nova_plaza',
    name: 'Calle Nova Promenade',
    kind: 'plaza',
    cx: -285,
    cz: 24,
    radius: 36,
    weight: 1.4,
    entries: [
      { x: -285, z: 0 },
      { x: -285, z: 57 },
      { x: -228, z: 0 },
    ],
  },
  // Regional Destination Hotspots (National Parks, Campsite, Resort Island, Villages)
  {
    id: 'nova_keys_beach',
    name: 'Nova Keys Resort Beach',
    kind: 'beach',
    cx: -55,
    cz: 1860,
    radius: 75,
    weight: 1.4,
    entries: [
      { x: -55, z: 1765 },
      { x: 10, z: 1820 },
    ],
  },
  {
    id: 'redwood_np_plaza',
    name: 'Redwood Crest National Park',
    kind: 'park',
    cx: -4800,
    cz: -7120,
    radius: 70,
    weight: 1.2,
    entries: [{ x: -4800, z: -7020 }],
  },
  {
    id: 'emerald_np_plaza',
    name: 'Emerald Canyon National Park',
    kind: 'park',
    cx: 4550,
    cz: -7120,
    radius: 70,
    weight: 1.2,
    entries: [{ x: 4550, z: -7020 }],
  },
  {
    id: 'whispering_pines_camp',
    name: 'Whispering Pines Campsite',
    kind: 'park',
    cx: -1950,
    cz: -5650,
    radius: 62,
    weight: 1.1,
    entries: [{ x: -1950, z: -5565 }],
  },
];

/**
 * Picks the next target waypoint for a destination-flowing pedestrian:
 * - 'entering': heads from a street gateway deep into the park, beach, or mall plaza
 * - 'lingering': strolls to another scenic spot inside the park/beach/plaza
 * - 'exiting': walks smoothly back out to an avenue gateway to rejoin city sidewalks
 */
export function pickFlowWaypoint(
  spot: IdealFlowSpot,
  phase: FlowPhase,
  rand: () => number = Math.random,
): { x: number; z: number; nextPhase: FlowPhase; lingerSec: number } {
  if (phase === 'entering') {
    const a = rand() * Math.PI * 2;
    const r = (0.2 + rand() * 0.68) * spot.radius;
    return {
      x: spot.cx + Math.cos(a) * r,
      z: spot.cz + Math.sin(a) * r,
      nextPhase: 'lingering',
      lingerSec: 3.5 + rand() * 6.5,
    };
  }
  if (phase === 'lingering') {
    // 55% chance to stroll to another interior scenic point, 45% chance to head out back to the avenue
    if (rand() < 0.55) {
      const a = rand() * Math.PI * 2;
      const r = (0.15 + rand() * 0.72) * spot.radius;
      return {
        x: spot.cx + Math.cos(a) * r,
        z: spot.cz + Math.sin(a) * r,
        nextPhase: 'lingering',
        lingerSec: 2.5 + rand() * 5.0,
      };
    }
    const gate = spot.entries[Math.floor(rand() * spot.entries.length)] ?? { x: spot.cx, z: spot.cz };
    const jitter = (rand() - 0.5) * 6;
    return {
      x: gate.x + jitter,
      z: gate.z + (rand() - 0.5) * 6,
      nextPhase: 'exiting',
      lingerSec: 0.4,
    };
  }
  // 'exiting' -> reached gateway, now flow smoothly back in or move along avenue
  const gate = spot.entries[Math.floor(rand() * spot.entries.length)] ?? { x: spot.cx, z: spot.cz };
  return {
    x: gate.x + (rand() - 0.5) * 14,
    z: gate.z + (rand() - 0.5) * 14,
    nextPhase: 'entering',
    lingerSec: 0.8 + rand() * 1.5,
  };
}

/**
 * Returns a positive attractiveness bonus for an AI vehicle turning in direction (dx, dz) from (x, z),
 * guiding lively traffic toward nearby beaches, parks, and Cathedral Plaza while letting cars also cruise away.
 */
export function trafficHotspotWeight(
  x: number,
  z: number,
  dx: number,
  dz: number,
  leavingBias = false,
): number {
  let bonus = 1.0;
  for (let i = 0; i < IDEAL_FLOW_SPOTS.length; i++) {
    const sp = IDEAL_FLOW_SPOTS[i];
    const toX = sp.cx - x;
    const toZ = sp.cz - z;
    const dist = Math.hypot(toX, toZ);
    if (dist < 40 || dist > 560) continue;
    const dot = (toX / dist) * dx + (toZ / dist) * dz;
    const align = leavingBias ? -dot : dot;
    if (align > 0.35) {
      const proximity = 1 - (dist - 40) / 520;
      bonus += sp.weight * proximity * align * 1.15;
    }
  }
  return bonus;
}

/**
 * Returns a positive weight multiplier for a street pedestrian choosing corner (tx, tz) from (x, z),
 * encouraging realistic pedestrian streams toward parks, beaches, and Cathedral of Commerce Plaza.
 */
export function pedHotspotWeight(x: number, z: number, tx: number, tz: number, outbound = false): number {
  const vx = tx - x;
  const vz = tz - z;
  const vLen = Math.hypot(vx, vz) || 1;
  const nx = vx / vLen;
  const nz = vz / vLen;
  return trafficHotspotWeight(x, z, nx, nz, outbound);
}

/** Finds all ideal flow spots within maxDist of a point (e.g. player position). */
export function nearbyFlowSpots(x: number, z: number, maxDist = 380): IdealFlowSpot[] {
  const out: IdealFlowSpot[] = [];
  for (let i = 0; i < IDEAL_FLOW_SPOTS.length; i++) {
    const sp = IDEAL_FLOW_SPOTS[i];
    if (Math.hypot(sp.cx - x, sp.cz - z) <= maxDist + sp.radius) {
      out.push(sp);
    }
  }
  return out;
}
