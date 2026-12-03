// Static collision world: spatial hash of boxes and circles + helpers.
import { BOUNDS, PIER_X, PIER_END, clamp, deckHeight, isOceanAt } from './config';

export interface Collider {
  type: 0 | 1; // 0 box, 1 circle
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  x: number;
  z: number;
  r: number;
  minY: number;
  h: number;
  tag?: string;
}

const CELL = 32;
// Supports -65km..+65km cleanly without key collisions (15x15 mile world ±12000 + off-map interiors at +16400)
const key = (cx: number, cz: number) => (cx + 2048) * 8192 + (cz + 2048);

export interface PushOut {
  x: number;
  z: number;
  nx: number;
  nz: number;
  hit: boolean;
  depth: number;
  tag?: string;
}

export class World {
  cells = new Map<number, Collider[]>();
  all: Collider[] = [];
  boundsOff = false;

  addBox(minX: number, maxX: number, minZ: number, maxZ: number, h: number, tag?: string, minY = 0) {
    const c: Collider = {
      type: 0, minX, maxX, minZ, maxZ, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, r: 0, minY, h, tag,
    };
    this.insert(c);
  }
  addCircle(x: number, z: number, r: number, h: number, tag?: string, minY = 0) {
    this.insert({ type: 1, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, x, z, r, minY, h, tag });
  }
  private insert(c: Collider) {
    this.all.push(c);
    const x0 = Math.floor(c.minX / CELL), x1 = Math.floor(c.maxX / CELL);
    const z0 = Math.floor(c.minZ / CELL), z1 = Math.floor(c.maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const k = key(cx, cz);
        let a = this.cells.get(k);
        if (!a) this.cells.set(k, (a = []));
        a.push(c);
      }
  }
  at(x: number, z: number): Collider[] | undefined {
    return this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  }

  /** Push a circle out of static colliders. y = feet height (colliders fully below feet or above head are ignored). */
  resolve(px: number, pz: number, r: number, y: number, out: PushOut, airborne = false): PushOut {
    out.hit = false; out.depth = 0; out.nx = 0; out.nz = 0; out.tag = undefined;
    let x = px, z = pz;
    const cx0 = Math.floor((x - r) / CELL), cx1 = Math.floor((x + r) / CELL);
    const cz0 = Math.floor((z - r) / CELL), cz1 = Math.floor((z + r) / CELL);
    const AIRBORNE_SKIP_TAGS =
      airborne
        ? new Set([
            'shrub',
            'hydrant',
            'cafe',
            'busstop',
            'signal',
            'lamp',
            'steps',
            'fountain',
            'pond',
            'post',
            'display_car',
            'guardrail',
            'tree',
            'gantry',
            'pillar',
            'windmill',
            'haybale',
            'tractor',
            'lifeguard',
            'fence',
            'livestock',
          ])
        : null;
    for (let iter = 0; iter < 2; iter++) {
      for (let cx = cx0; cx <= cx1; cx++)
        for (let cz = cz0; cz <= cz1; cz++) {
          const arr = this.cells.get(key(cx, cz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const c = arr[i];
            if (airborne) {
              // Airborne aircraft ONLY collide with genuine massive solid buildings/towers
              // (footprint >= 7.5m x 7.5m and height >= 12m), never thin poles, antennas, cranes, or highway decks.
              if (c.type !== 0) continue;
              const bw = c.maxX - c.minX;
              const bd = c.maxZ - c.minZ;
              if (bw < 7.5 || bd < 7.5 || c.h < 12) continue;
              if (c.h <= y + 1.2 || c.minY > y + 2.8) continue;
              if (c.tag && AIRBORNE_SKIP_TAGS!.has(c.tag)) continue;
              // Inset footprint slightly so flying close past facades never snags invisible padding
              if (x + r < c.minX + 1.1 || x - r > c.maxX - 1.1 || z + r < c.minZ + 1.1 || z - r > c.maxZ - 1.1) continue;
            } else {
              if (c.h <= y + 0.05 || c.minY > y + 1.65) continue;
              if (x + r < c.minX || x - r > c.maxX || z + r < c.minZ || z - r > c.maxZ) continue;
            }
            if (c.type === 1) {
              const dx = x - c.x, dz = z - c.z;
              const rr = r + c.r;
              const d2 = dx * dx + dz * dz;
              if (d2 < rr * rr) {
                const d = Math.sqrt(d2) || 0.0001;
                const push = rr - d;
                const nx = dx / d, nz = dz / d;
                x += nx * push; z += nz * push;
                out.hit = true; out.nx = nx; out.nz = nz; out.depth = Math.max(out.depth, push); out.tag = c.tag;
              }
            } else {
              const qx = clamp(x, c.minX, c.maxX), qz = clamp(z, c.minZ, c.maxZ);
              const dx = x - qx, dz = z - qz;
              const d2 = dx * dx + dz * dz;
              if (d2 < r * r) {
                let nx: number, nz: number, push: number;
                if (d2 > 1e-8) {
                  const d = Math.sqrt(d2);
                  nx = dx / d; nz = dz / d; push = r - d;
                } else {
                  const l = x - c.minX, rr2 = c.maxX - x, t = z - c.minZ, b = c.maxZ - z;
                  const m = Math.min(l, rr2, t, b);
                  if (m === l) { nx = -1; nz = 0; push = l + r; }
                  else if (m === rr2) { nx = 1; nz = 0; push = rr2 + r; }
                  else if (m === t) { nx = 0; nz = -1; push = t + r; }
                  else { nx = 0; nz = 1; push = b + r; }
                }
                x += nx * push; z += nz * push;
                out.hit = true; out.nx = nx; out.nz = nz; out.depth = Math.max(out.depth, push); out.tag = c.tag;
              }
            }
          }
        }
      if (!out.hit) break;
    }
    // Airborne aircraft fly freely over ocean, bays, piers, and approach airspace edges without invisible wall crashes
    if (this.boundsOff || airborne) { out.x = x; out.z = z; return out; }
    const B = BOUNDS;
    if (x < B.minX + r) { x = B.minX + r; out.hit = true; out.nx = 1; out.nz = 0; }
    if (x > B.maxX - r) { x = B.maxX - r; out.hit = true; out.nx = -1; out.nz = 0; }
    if (z < B.minZ + r) { z = B.minZ + r; out.hit = true; out.nx = 0; out.nz = 1; }
    if (z > B.maxZ - r) { z = B.maxZ - r; out.hit = true; out.nx = 0; out.nz = -1; }
    // Ocean shoreline containment (except when driving on elevated bridge/decks, walking on pier, or skydiving high overhead)
    const onDeck = deckHeight(x, z, y) > 0.5;
    if (!onDeck && y <= 4.0 && isOceanAt(x, z)) {
      const onPier = z > 606 && z <= PIER_END + 2 && Math.abs(x - PIER_X) <= 4.8;
      if (onPier) {
        if (z > PIER_END) { z = PIER_END; out.hit = true; out.nx = 0; out.nz = -1; }
        const lim = 4.5 - r * 0.5;
        if (x < PIER_X - lim) { x = PIER_X - lim; out.hit = true; out.nx = 1; out.nz = 0; }
        if (x > PIER_X + lim) { x = PIER_X + lim; out.hit = true; out.nx = -1; out.nz = 0; }
      } else {
        // Gently push back toward dry land (north toward main shoreline or west toward dunes)
        if (!isOceanAt(px, pz)) {
          const dx = px - x, dz = pz - z;
          const d = Math.hypot(dx, dz) || 1;
          x = px; z = pz;
          out.hit = true; out.nx = dx / d; out.nz = dz / d;
        } else if (x > -680 && z > 610 && z < 1600) {
          z = 610; out.hit = true; out.nx = 0; out.nz = -1;
        }
      }
    }
    out.x = x; out.z = z;
    return out;
  }

  /**
   * Returns the highest walkable building rooftop elevation under (x, z) reachable from curY,
   * or -999 if no solid building roof sits beneath the actor.
   * Lets players walk on top of the 750ft Cathedral, apartments, and any building in the city!
   */
  roofHeightAt(x: number, z: number, curY: number): number {
    const arr = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!arr) return -999;
    let best = -999;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (c.type !== 0) continue;
      if (c.tag === 'rooftop_fence' || c.tag === 'fence' || c.tag === 'guardrail' || c.tag === 'lamp' || c.tag === 'signal' || c.tag === 'tree' || c.tag === 'shrub') continue;
      const bw = c.maxX - c.minX;
      const bd = c.maxZ - c.minZ;
      const minDim = c.tag === 'balcony_deck' ? 1.8 : 3.0;
      if (bw < minDim || bd < minDim || c.h < 2.2) continue;
      if (x < c.minX - 0.12 || x > c.maxX + 0.12 || z < c.minZ - 0.12 || z > c.maxZ + 0.12) continue;
      // Only land on roofs/balconies below or within step-up range of current feet height
      if (c.h <= curY + 1.15 && c.h > best) {
        best = c.h;
      }
    }
    return best;
  }

  /** Finds the tallest solid building collider containing (x, z) (used for apartment/building rooftop teleportation). */
  findBuildingRoofAt(x: number, z: number): Collider | null {
    const arr = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!arr) return null;
    let best: Collider | null = null;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (c.type !== 0) continue;
      if (c.tag === 'rooftop_fence' || c.tag === 'fence' || c.tag === 'guardrail' || c.tag === 'lamp' || c.tag === 'signal' || c.tag === 'tree') continue;
      const bw = c.maxX - c.minX;
      const bd = c.maxZ - c.minZ;
      if (bw < 4.0 || bd < 4.0 || c.h < 3.0) continue;
      if (x < c.minX - 0.6 || x > c.maxX + 0.6 || z < c.minZ - 0.6 || z > c.maxZ + 0.6) continue;
      if (!best || c.h > best.h) best = c;
    }
    return best;
  }

  /** Open railings, fences & thin fixtures that players cannot walk through, yet bullets & rockets shoot cleanly past. */
  private static readonly PROJECTILE_SKIP_TAGS = new Set([
    'rooftop_fence',
    'fence',
    'guardrail',
    'shrub',
    'lamp',
    'signal',
    'post',
    'hydrant',
  ]);

  /** Is point (x,y,z) inside a static solid? When forProjectile=true, open railings/rooftop fences never act as invisible bullet barriers. */
  solidAt(
    x: number,
    y: number,
    z: number,
    forProjectile = false,
    ignoreRoofTopBelowY = -999,
  ): Collider | null {
    const arr = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!arr) return null;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (forProjectile && c.tag && World.PROJECTILE_SKIP_TAGS.has(c.tag)) continue;
      if (forProjectile && ignoreRoofTopBelowY > -900) {
        if (c.tag === 'balcony_deck' || c.h <= ignoreRoofTopBelowY) continue;
      }
      if (y >= c.h || y < c.minY) continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (c.type === 1) {
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz > c.r * c.r) continue;
      }
      return c;
    }
    return null;
  }

  /** March a projectile/LOS ray against static geometry; returns distance or -1. Passes freely through balcony & rooftop railings. */
  ray(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxD: number,
    step = 0.6,
    forProjectile = true,
    ignoreNearDeckDist = 0,
  ): number {
    const roofIgnoreY = ignoreNearDeckDist > 0 ? oy - 0.15 : -999;
    for (let t = step; t <= maxD; t += step) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < 0.02) return t;
      const nearY = t <= ignoreNearDeckDist ? roofIgnoreY : -999;
      if (this.solidAt(x, y, z, forProjectile, nearY)) return t;
    }
    return -1;
  }
  los(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1) return true;
    return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.5, 1.2, true, 0) < 0;
  }
}
