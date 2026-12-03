// World population: traffic, parked cars & two-wheelers, pedestrians, crowds, military base soldiers, and multi-floor police.
import * as THREE from 'three';
import { CAMPSITE_ZONE, DECK, LANE_INNER, LANE_OUTER, MILITARY_BASE, NATIONAL_PARKS, NB, Rng, VILLAGE_ZONES, clamp, groundHeight, roadLine } from './config';
import { bankTellerLook, baristaLook, beachgoerLook, blueShirtGuyLook, civilianLook, copLook, influencerLook, soldierLook, swatLook, touristLook, upgradeHumanToGlb } from './humans';
import { isGlbWorldMode } from './glbAssets';
import { Ped } from './ped';
import { Vehicle, VMode } from './vehicle';
import { PAINTS, VehicleType } from './vehicles';
import { resetPoliceBreach, stepPoliceBreach } from './policeBreach';
import {
  SWAT_VAN_PAINT,
  buildPatrolCopLoadout,
  buildSwatLoadout,
  getVehicleDeploymentCount,
  shouldBreachUseSwat,
  shouldDispatchSwatVan,
} from './policeUnits';
import { createGunfightState } from './combatAI';
import { IDEAL_FLOW_SPOTS, nearbyFlowSpots } from './crowdFlow';
import { sampleIntercityHighwaySpawn } from './intercityMath';
import type { Game } from './Game';

const rng = new Rng(777);
const TYPES: [VehicleType, number][] = [['sedan', 34], ['suv', 14], ['sports', 8], ['pickup', 12], ['taxi', 13], ['van', 9], ['police', 6]];
export function pickType(noPolice = false): VehicleType {
  let tot = 0;
  for (const [t, w] of TYPES) if (!(noPolice && t === 'police')) tot += w;
  let r = Math.random() * tot;
  for (const [t, w] of TYPES) {
    if (noPolice && t === 'police') continue;
    r -= w;
    if (r <= 0) return t;
  }
  return 'sedan';
}

export interface SpawnOpts { paint?: number; mode?: VMode; mission?: boolean; driver?: 'civ' | 'cop' | 'racer' | null; tag?: string; allowHeroSite?: boolean }

export function spawnVehicle(g: Game, type: VehicleType, x: number, z: number, yaw: number, o: SpawnOpts = {}): Vehicle {
  const allowHeroSite = Boolean(o.allowHeroSite || o.tag === 'spawn-ferrari' || o.mode === 'player');
  const v = new Vehicle(type, o.paint ?? PAINTS[Math.floor(Math.random() * PAINTS.length)], allowHeroSite);
  v.place(x, z, yaw);
  v.y = groundHeight(x, z);
  v.mode = o.mode ?? 'idle';
  v.mission = !!o.mission;
  v.tag = o.tag ?? '';
  if (o.driver) v.addDriverBust(o.driver);
  v.lightsOn = g.night > 0.45;
  g.scene.add(v.group);
  g.vehicles.push(v);
  v.updateVisual(g);
  return v;
}

export function removeVehicle(g: Game, v: Vehicle) {
  const i = g.vehicles.indexOf(v);
  if (i >= 0) g.vehicles.splice(i, 1);
  v.dispose(g);
  if (v.spot >= 0) {
    const s = g.city.parking[v.spot];
    if (s) {
      if (Math.hypot(v.x - s.x, v.z - s.z) < 4) s.used = false;
      else s.used = true;
    }
  }
}

function randDir(): [number, number] {
  return [[1, 0], [0, 1], [-1, 0], [0, -1]][Math.floor(Math.random() * 4)] as [number, number];
}

export function trySpawnTraffic(g: Game, mode: VMode, type: VehicleType, minD: number, maxD: number, opts: SpawnOpts = {}): Vehicle | null {
  for (let attempt = 0; attempt < 8; attempt++) {
    const k = clamp(g.playerK + Math.floor(Math.random() * 9) - 4, 0, NB), l = clamp(g.playerL + Math.floor(Math.random() * 9) - 4, 0, NB);
    const [dx, dz] = randDir();
    const sk = k - dx, sl = l - dz;
    if (sk < 0 || sk > NB || sl < 0 || sl > NB) continue;
    const lane = Math.random() < 0.5 ? LANE_INNER : LANE_OUTER;
    const before = 22 + Math.random() * 60;
    const x = roadLine(k) - dx * before - dz * lane, z = roadLine(l) - dz * before + dx * lane;
    const d = Math.hypot(x - g.playerX, z - g.playerZ);
    if (d < minD || d > maxD) continue;
    if (g.inView(x, z, 6) && d < 65) continue;
    let clear = true;
    for (const o of g.vehicles) if (Math.hypot(o.x - x, o.z - z) < 11) { clear = false; break; }
    if (!clear) continue;
    const v = spawnVehicle(g, type, x, z, Math.atan2(dx, dz), { mode, driver: mode === 'police' || type === 'police' ? 'cop' : 'civ', ...opts });
    v.placeOnRoad(g, k, l, dx, dz, lane, before);
    v.ai.cruise = (type === 'van' ? 11 : type === 'taxi' ? 15 : 12) + Math.random() * 5;
    if (mode === 'police') { v.ai.cruise = 26 + Math.random() * 5; v.siren = true; }
    if (type === 'police' && mode === 'ai') v.ai.cruise = 14;
    return v;
  }
  return null;
}

export function trySpawnHighwayTraffic(g: Game, type: VehicleType, minD: number, maxD: number): Vehicle | null {
  const sp = sampleIntercityHighwaySpawn(g.playerX, g.playerZ, minD, maxD);
  if (!sp) return null;
  if (g.inView(sp.x, sp.z, 8) && Math.hypot(sp.x - g.playerX, sp.z - g.playerZ) < 88) return null;
  for (const o of g.vehicles) {
    if (Math.hypot(o.x - sp.x, o.z - sp.z) < 16) return null;
  }
  const v = spawnVehicle(g, type, sp.x, sp.z, sp.yaw, {
    mode: 'ai',
    driver: type === 'police' ? 'cop' : 'civ',
  });
  v.ai.dx = sp.dx;
  v.ai.dz = sp.dz;
  v.ai.cruise = sp.cruiseSpeed;
  v.ai.hwCorridor = {
    axis: sp.axis,
    dir: sp.axis === 'x' ? sp.dx : sp.dz,
    fixedLaneCoord: sp.fixedLaneCoord,
    minBound: sp.minBound,
    maxBound: sp.maxBound,
  };
  // Start highway vehicles already rolling near cruising speed so they flow naturally on the interstate
  const initSpd = sp.cruiseSpeed * 0.72;
  v.vx = sp.dx * initSpd;
  v.vz = sp.dz * initSpd;
  return v;
}

let trafficT = 0, parkedT = 0, pedT = 0, crowdT = 0;
export function streamTraffic(g: Game, dt: number) {
  trafficT -= dt;
  if (trafficT > 0) return;
  trafficT = 0.28;
  let count = 0;
  for (const v of g.vehicles) {
    if (v.mode === 'ai') {
      count++;
      const d = Math.hypot(v.x - g.playerX, v.z - g.playerZ);
      const despawnD = v.ai.hwCorridor ? 440 : 340;
      if ((d > despawnD || (d > 240 && !g.inView(v.x, v.z, 8))) && !v.mission && !v.spec.isAircraft) { removeVehicle(g, v); count--; }
    }
  }
  const deficit = g.quality.traffic - count;
  const batch = Math.min(3, deficit);
  const inDowntown = Math.abs(g.playerX) < 560 && Math.abs(g.playerZ) < 560;
  for (let i = 0; i < batch; i++) {
    if (!inDowntown) {
      if (trySpawnHighwayTraffic(g, pickType(), 78, 340)) {
        count++;
        continue;
      }
    }
    if (trySpawnTraffic(g, 'ai', pickType(), 58, 260)) count++;
    else if (trySpawnHighwayTraffic(g, pickType(), 78, 340)) count++;
  }
}

export function streamParked(g: Game, dt: number) {
  parkedT -= dt;
  if (parkedT > 0) return;
  parkedT = 0.6;
  let parked = 0;
  for (const v of g.vehicles) {
    if (v.mode === 'parked') {
      parked++;
      const d = Math.hypot(v.x - g.playerX, v.z - g.playerZ);
      if ((d > 280 || (d > 200 && !g.inView(v.x, v.z, 8))) && !v.mission && !v.spec.isAircraft) { removeVehicle(g, v); parked--; }
    }
  }
  if (parked >= g.quality.parked) return;
  let spawned = 0;
  const spots = g.city.parking;
  for (let n = 0; n < 40 && spawned < 6; n++) {
    const s = spots[Math.floor(Math.random() * spots.length)];
    if (s.used) continue;
    const d = Math.hypot(s.x - g.playerX, s.z - g.playerZ);
    if (d > 170) continue;
    const vis = g.inView(s.x, s.z, 4);
    if (vis && d < 90) continue;
    if (!s.police && Math.random() > 0.65) { continue; }
    let clear = true;
    for (const o of g.vehicles) if (Math.hypot(o.x - s.x, o.z - s.z) < 5.5) { clear = false; break; }
    if (!clear) continue;
    const bikeRoll = Math.random();
    const type: VehicleType = s.police
      ? 'police'
      : bikeRoll < 0.05
        ? 'ebike'
        : bikeRoll < 0.10
          ? 'motorcycle'
          : bikeRoll < 0.14
            ? 'cruiser_moto'
            : pickType(true);
    const v = spawnVehicle(g, type, s.x, s.z, s.yaw + (Math.random() - 0.5) * 0.05, { mode: 'parked' });
    v.spot = s.id;
    s.used = true;
    spawned++;
    parked++;
    if (parked >= g.quality.parked) break;
  }
}

export function spawnCivilian(g: Game, minD = 32, maxD = 150): Ped | null {
  for (let a = 0; a < 8; a++) {
    const k = clamp(g.playerK + Math.floor(Math.random() * 7) - 3, 0, NB), l = clamp(g.playerL + Math.floor(Math.random() * 7) - 3, 0, NB);
    const sx = Math.random() < 0.5 ? 1 : -1, sz = Math.random() < 0.5 ? 1 : -1;
    const x = roadLine(k) + sx * 12.5, z = roadLine(l) + sz * 12.5;
    const d = Math.hypot(x - g.playerX, z - g.playerZ);
    if (d < minD || d > maxD) continue;
    if (g.inView(x, z, 3) && d < 32) continue;
    const roll = Math.random();
    let p: Ped;
    if (roll < 0.22) {
      p = new Ped('tourist', touristLook(rng));
    } else if (roll < 0.30) {
      p = new Ped('civ', blueShirtGuyLook(rng));
      p.setFreeCityArchetype('guy');
    } else if (roll < 0.36) {
      p = new Ped('civ', baristaLook(rng));
      p.setFreeCityArchetype('barista');
    } else if (roll < 0.42) {
      p = new Ped('civ', bankTellerLook(rng));
      p.setFreeCityArchetype('teller');
    } else if (roll < 0.48) {
      p = new Ped('civ', influencerLook(rng));
      p.setFreeCityArchetype('influencer');
    } else {
      p = new Ped('civ', civilianLook(rng));
    }
    upgradeHumanToGlb(p.rig, isGlbWorldMode(), p.rig.kindHint);
    p.startNav(g, [k, l, sx, sz]);
    g.addPed(p);
    return p;
  }
  return null;
}

export function spawnFreeCitySpawnPlaza(g: Game): void {
  const guy = new Ped('civ', blueShirtGuyLook(rng));
  guy.setFreeCityArchetype('guy');
  guy.tag = 'freecity-guy';
  guy.startCrowd(-295.6, 26.5, -295.6, 26.5, 10);
  guy.y = groundHeight(-295.6, 26.5);
  upgradeHumanToGlb(guy.rig, isGlbWorldMode(), 'guy');
  g.addPed(guy);

  const buddy = new Ped('civ', civilianLook(rng));
  buddy.setFreeCityArchetype('buddy');
  buddy.tag = 'freecity-buddy';
  buddy.startCrowd(-295.6, 28.5, -295.6, 28.5, 10);
  buddy.y = groundHeight(-295.6, 28.5);
  upgradeHumanToGlb(buddy.rig, isGlbWorldMode(), 'civ');
  g.addPed(buddy);
}

export function streamPeds(g: Game, dt: number) {
  pedT -= dt;
  if (pedT > 0) return;
  pedT = 0.16;
  let count = 0;
  for (const p of g.peds) {
    if (p.dead) {
      if (p.deadT > 50 || Math.hypot(p.x - g.playerX, p.z - g.playerZ) > 180) g.removePed(p);
      continue;
    }
    if ((p.kind === 'civ' || p.kind === 'tourist') && !p.mission && !p.crowdHome) {
      count++;
      const d = Math.hypot(p.x - g.playerX, p.z - g.playerZ);
      if (d > 235 || (d > 135 && !g.inView(p.x, p.z, 2))) { g.removePed(p); count--; }
    } else if ((p.kind === 'cop' || p.kind === 'swat') && p.despawnT > 8) g.removePed(p);
  }
  const deficit = g.quality.peds - count;
  const batch = Math.min(4, deficit);
  for (let i = 0; i < batch; i++) {
    if (spawnCivilian(g, 24, 155)) count++;
  }
}

// ------------------------------------------------------------------ tourist hotspots & crowds
interface CrowdZone {
  x: number;
  z: number;
  r: number;
  beach: boolean;
  cap: number;
}

const CROWD_ZONES: CrowdZone[] = [
  // Beachfront promenade & pier boardwalk (bustling coastal inflow/outflow)
  { x: -150, z: 572, r: 48, beach: true, cap: 16 },
  { x: -30, z: 568, r: 52, beach: true, cap: 18 },
  { x: 120, z: 568, r: 50, beach: true, cap: 16 },
  { x: -290, z: 566, r: 44, beach: true, cap: 14 },
  // Cathedral of Commerce Grand Mall Plaza & Downtown Parks
  { x: 0, z: -88, r: 42, beach: false, cap: 18 },
  { x: -171, z: -171, r: 44, beach: false, cap: 16 },
  { x: 171, z: 171, r: 44, beach: false, cap: 15 },
  { x: -285, z: 24, r: 30, beach: false, cap: 12 },
  { x: 0, z: 0, r: 36, beach: false, cap: 12 },
  { x: 114, z: -114, r: 32, beach: false, cap: 10 },
  { x: -114, z: 114, r: 32, beach: false, cap: 10 },
  // Nova Keys Resort Island
  { x: DECK.ISLAND.cx, z: DECK.ISLAND.cz - 40, r: 78, beach: true, cap: 16 },
  // Golden Dunes Oasis Motel
  { x: -2200, z: 1200, r: 45, beach: false, cap: 8 },
  // Expanded Suburban Neighborhoods (North Palms, Palmetto Heights, Bayview Heights)
  { x: -220, z: -980, r: 58, beach: false, cap: 10 },
  { x: 220, z: -980, r: 58, beach: false, cap: 10 },
  { x: -980, z: -220, r: 58, beach: false, cap: 10 },
  { x: -980, z: 220, r: 58, beach: false, cap: 10 },
  { x: 960, z: 260, r: 55, beach: false, cap: 10 },
  // Rural Highway Gas Stations / Truck Stops
  { x: 76, z: -1850, r: 30, beach: false, cap: 6 },
  { x: -2450, z: -76, r: 30, beach: false, cap: 6 },
  { x: 3850, z: 76, r: 30, beach: false, cap: 6 },
  { x: -3250, z: -5124, r: 30, beach: false, cap: 6 },
  { x: -5124, z: -2250, r: 30, beach: false, cap: 6 },
  { x: 5124, z: -2450, r: 30, beach: false, cap: 6 },
  // 4 Small Villages, 2 National Park Visitor Plazas & Whispering Pines Campsite
  ...VILLAGE_ZONES.map((v) => ({ x: v.cx, z: v.cz, r: 88, beach: v.biome === 'coastal', cap: 14 })),
  ...NATIONAL_PARKS.map((np) => ({ x: np.visitorX, z: np.visitorZ, r: 62, beach: false, cap: 12 })),
  { x: CAMPSITE_ZONE.cx, z: CAMPSITE_ZONE.cz, r: 62, beach: false, cap: 12 },
];

export function streamCrowds(g: Game, dt: number) {
  crowdT -= dt;
  if (crowdT > 0) return;
  crowdT = 0.28;

  let totalTourists = 0;
  for (const p of g.peds) {
    if (p.dead || !p.crowdHome) continue;
    const d = Math.hypot(p.x - g.playerX, p.z - g.playerZ);
    if (d > 290) {
      g.removePed(p);
      continue;
    }
    totalTourists++;
  }

  const maxCrowds = Math.round(g.quality.peds * 0.95);
  if (totalTourists >= maxCrowds) return;

  // 1. Spawn destination-flowing crowds streaming IN and OUT of nearby beaches, parks, and Cathedral Plaza
  const activeSpots = nearbyFlowSpots(g.playerX, g.playerZ, 260);
  for (const spot of activeSpots) {
    let inSpot = 0;
    for (const p of g.peds) {
      if (!p.dead && p.flowSpot?.id === spot.id) inSpot++;
    }
    const targetCap = Math.round(14 * spot.weight);
    if (inSpot >= targetCap) continue;
    const batch = Math.min(4, targetCap - inSpot, maxCrowds - totalTourists);
    for (let i = 0; i < batch; i++) {
      const spawnAtGate = Math.random() < 0.62 && spot.entries.length > 0;
      const gate = spot.entries[Math.floor(Math.random() * spot.entries.length)];
      let sx: number, sz: number;
      if (spawnAtGate && gate) {
        sx = gate.x + (Math.random() - 0.5) * 14;
        sz = gate.z + (Math.random() - 0.5) * 14;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const dist = 4 + Math.random() * (spot.radius * 0.8);
        sx = spot.cx + Math.cos(ang) * dist;
        sz = spot.cz + Math.sin(ang) * dist;
      }
      if (g.world.solidAt(sx, 0.8, sz)) continue;
      const isBeach = spot.kind === 'beach' || spot.kind === 'boardwalk';
      const look = isBeach && Math.random() < 0.62
        ? beachgoerLook(rng)
        : Math.random() < 0.5
          ? touristLook(rng)
          : civilianLook(rng);
      const p = new Ped(isBeach ? 'tourist' : 'civ', look);
      p.startFlowSpot(spot, sx, sz, spawnAtGate ? 'entering' : 'lingering');
      p.y = groundHeight(sx, sz);
      p.rig.root.position.set(sx, p.y, sz);
      upgradeHumanToGlb(p.rig, isGlbWorldMode(), p.rig.kindHint);
      g.addPed(p);
      totalTourists++;
      if (totalTourists >= maxCrowds) return;
    }
  }

  // 2. General scenic plaza, village & suburb crowd zones
  for (const z of CROWD_ZONES) {
    const d = Math.hypot(z.x - g.playerX, z.z - g.playerZ);
    if (d > 240) continue;
    let inZone = 0;
    for (const p of g.peds) {
      if (!p.dead && p.crowdHome && Math.hypot(p.crowdHome.x - z.x, p.crowdHome.z - z.z) < 5) inZone++;
    }
    if (inZone >= z.cap) continue;
    const batch = Math.min(4, z.cap - inZone, maxCrowds - totalTourists);
    for (let i = 0; i < batch; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 3 + Math.random() * (z.r * 0.85);
      const sx = z.x + Math.cos(ang) * dist;
      const sz = z.z + Math.sin(ang) * dist;
      if (g.world.solidAt(sx, 0.8, sz)) continue;
      const look = z.beach && Math.random() < 0.58 ? beachgoerLook(rng) : Math.random() < 0.55 ? touristLook(rng) : civilianLook(rng);
      const p = new Ped('tourist', look);
      p.startCrowd(sx, sz, z.x, z.z, z.r);
      p.y = groundHeight(sx, sz);
      p.rig.root.position.set(sx, p.y, sz);
      upgradeHumanToGlb(p.rig, isGlbWorldMode(), p.rig.kindHint);
      g.addPed(p);
      totalTourists++;
      if (totalTourists >= maxCrowds) return;
    }
  }
}
void IDEAL_FLOW_SPOTS;

let soldierT = 0;
const FORT_NOVA_POSTS: [number, number, number][] = [
  // Main Checkpoint Gatehouse guards
  [6412, -370, 26], [6412, -390, 26], [6485, -380, 42], [6560, -365, 50],
  // Troop Barracks & Command HQ patrols
  [6720, -140, 55], [6890, -140, 55], [7080, -210, 48], [7200, -215, 48],
  [7320, -180, 55], [6780, 40, 55], [7020, 40, 55],
  // Hardened Fighter Hangars & Airfield Tarmac sentries
  [6820, -565, 65], [7140, -565, 65], [7460, -565, 65], [7780, -565, 65],
  // Radar Dome & East Perimeter patrol
  [7880, -310, 60],
];

/** Streams patrolling uniformed armed soldiers inside Fort Nova Military Base when the player approaches. */
export function streamMilitarySoldiers(g: Game, dt: number) {
  soldierT -= dt;
  if (soldierT > 0) return;
  soldierT = 0.65;

  const distToBase = Math.hypot(g.playerX - MILITARY_BASE.cx, g.playerZ - MILITARY_BASE.cz);
  const existing = g.peds.filter((p) => p.kind === 'soldier' && !p.dead);
  if (distToBase > 2100) {
    for (const s of existing) g.removePed(s);
    return;
  }
  if (distToBase > 1650 || existing.length >= FORT_NOVA_POSTS.length) return;

  for (let i = 0; i < FORT_NOVA_POSTS.length; i++) {
    const tag = `fort_nova_soldier_${i}`;
    if (g.peds.some((p) => !p.dead && p.tag === tag)) continue;
    const [px, pz, rad] = FORT_NOVA_POSTS[i];
    const p = new Ped('soldier', soldierLook(rng));
    p.tag = tag;
    p.hostile = true;
    p.aggro = false;
    p.hp = p.maxHp = 85;
    p.arm(i % 2 === 0 ? 'carbine' : 'rifle');
    p.dmg = 7;
    p.accuracy = 0.92;
    p.speed = 4.6;
    p.sight = 62;
    p.startCrowd(px, pz, px, pz, rad);
    p.y = groundHeight(px, pz);
    p.rig.root.position.set(px, p.y, pz);
    upgradeHumanToGlb(p.rig, isGlbWorldMode(), 'guard');
    g.addPed(p);
  }
}

// ------------------------------------------------------------------ police & SWAT tactical teams
let policeT = 0;
let swatAnnounced = false;
let swatSquadSeq = 0;

const BREACH_SHOUTS = [
  'San Nova PD! Clear the doorway — hands up!',
  'Police! Breaching the building, drop the weapon!',
  'Suspect spotted inside! Move in!',
  'San Nova PD! Nowhere to run, surrender now!',
];

const SWAT_SHOUTS = [
  'SWAT ENTRY TEAM! Flash out — drop your weapon NOW!',
  'SWAT! Weapons free — clear the room!',
  'Tactical team moving in! Heavy cover!',
  'SWAT! Suspect armed — neutralize threat!',
];

function applyPoliceLoadout(p: Ped, isSwat: boolean, wanted: number, squadIdx: number) {
  const loadout = isSwat ? buildSwatLoadout(wanted, squadIdx) : buildPatrolCopLoadout(wanted);
  p.hp = p.maxHp = loadout.hp;
  p.arm(loadout.weapon);
  p.dmg = loadout.dmg;
  p.accuracy = loadout.accuracy;
  p.speed = loadout.speed;
  p.sight = loadout.sight;
  p.pellets = loadout.pellets;
  p.dropWeaponChance = loadout.dropWeaponChance;
  p.dropAmmo = loadout.dropAmmo;
  p.gunAI = createGunfightState(loadout.magSize, p.id * 23 + 3);
}

export function updatePolice(g: Game, dt: number) {
  policeT -= dt;
  if (g.wanted < 3) swatAnnounced = false;

  // Police & SWAT take realistic tactical time to surround, stack up, clear each floor, and breach interiors!
  if (g.interior) {
    const room = g.interior.room;
    const totalFloors = Math.max(1, room.totalFloors ?? 1);
    const floorH = Math.max(2.5, room.floorHeight ?? 3.6);
    const playerFloor = clamp(Math.floor((g.player.y - room.elevation.baseY + 0.8) / floorH) + 1, 1, totalFloors);
    const activeIndoorCops = g.peds.filter((p) => p.indoor && (p.kind === 'cop' || p.kind === 'swat') && !p.dead).length;
    const breach = stepPoliceBreach(g.policeBreach, {
      inInterior: true,
      roomKey: g.interior.doorKey,
      wanted: g.wanted,
      activeIndoorCops,
      dt,
      playerFloor,
      totalFloors,
    });
    g.policeBreachHud = breach.hudBanner;
    if (breach.announcement) g.ev.onToast(breach.announcement.text, breach.announcement.tone);
    if (breach.playDoorRam) {
      g.audio.hit(0.85);
      g.shake(0.08);
    }
    if (breach.playBreachSlam) {
      g.audio.door();
      g.shake(0.18);
    }
    if (breach.spawnBatch > 0) {
      const useSwat = shouldBreachUseSwat(g.wanted);
      if (useSwat && !swatAnnounced) {
        swatAnnounced = true;
        g.ev.onToast('SWAT Entry Team breaching with heavy weapons!', 'warn');
      }
      const entryExits = room.exits.slice(0, 2);
      const breachExit = entryExits.find((e) => Math.hypot(e.x - g.playerX, e.z - g.playerZ) > 3.5) ?? entryExits[0];
      // On upper floors (2F..6F), officers breach out of the stairwell / elevator lobby on the player's floor!
      const elevFloor = room.elevatorPos?.floors.find((f) => f.floor === breach.spawnFloor);
      const baseSpawnX = breach.spawnFloor >= 2 && room.elevatorPos ? room.elevatorPos.x : breachExit.x;
      const baseSpawnZ = breach.spawnFloor >= 2 && room.elevatorPos ? room.elevatorPos.z + 2.4 : breachExit.z;
      const baseSpawnY = breach.spawnFloor >= 2
        ? (elevFloor?.y ?? (room.elevation.baseY + (breach.spawnFloor - 1) * floorH))
        : breachExit.y;
      const baseYaw = breach.spawnFloor >= 2 ? 0 : breachExit.yaw;

      for (let i = 0; i < breach.spawnBatch; i++) {
        const spread = (i - (breach.spawnBatch - 1) * 0.5) * 1.15;
        const sx = baseSpawnX + Math.cos(baseYaw) * spread;
        const sz = baseSpawnZ - Math.sin(baseYaw) * spread;
        const p = new Ped(useSwat ? 'swat' : 'cop', useSwat ? swatLook(rng) : copLook(rng));
        p.indoor = true;
        p.indoorRole = 'guard';
        p.indoorHomeX = sx;
        p.indoorHomeZ = sz;
        p.indoorBaseYaw = baseYaw;
        p.mission = true;
        p.x = sx;
        p.z = sz;
        p.y = baseSpawnY;
        p.yaw = Math.atan2(g.playerX - sx, g.playerZ - sz);
        p.hostile = true;
        p.aggro = true;
        p.state = 'attack';
        applyPoliceLoadout(p, useSwat, g.wanted, swatSquadSeq++);
        p.freeCityLastHint = useSwat
          ? SWAT_SHOUTS[(p.id + i) % SWAT_SHOUTS.length]
          : BREACH_SHOUTS[(p.id + i) % BREACH_SHOUTS.length];
        p.place(sx, sz);
        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(0, p.yaw, 0);
        upgradeHumanToGlb(p.rig);
        g.addPed(p);
      }
    }
    return;
  }

  if (g.policeBreach.stage !== 'idle' || g.policeBreachHud !== null) {
    resetPoliceBreach(g.policeBreach);
    g.policeBreachHud = null;
  }

  const want = [0, 2, 3, 5, 7, 9][g.wanted];
  let cops = 0;
  let swatVans = 0;
  let patrolCars = 0;
  for (const v of g.vehicles) {
    if (v.mode === 'police') {
      cops++;
      if (v.tag === 'swat-van') swatVans++;
      else patrolCars++;
    }
    if (g.wanted > 0 && v.type === 'police' && (v.mode === 'ai' || v.mode === 'parked') && v.hasDriver && Math.hypot(v.x - g.playerX, v.z - g.playerZ) < 200) {
      v.mode = 'police'; v.siren = true; v.ai.cruise = 26 + Math.random() * 5; v.resnap(g); cops++; patrolCars++;
    }
    if (g.wanted === 0 && v.mode === 'police') {
      v.siren = false; v.mode = 'ai'; v.ai.cruise = 14; v.resnap(g);
    }
    if (g.wanted > 0 && v.mode === 'police' && Math.hypot(v.x - g.playerX, v.z - g.playerZ) > 420 && !g.inView(v.x, v.z, 8)) {
      if (v.tag === 'swat-van') swatVans--;
      else patrolCars--;
      removeVehicle(g, v);
      cops--;
    }
  }
  if (g.wanted > 0 && cops < want && policeT <= 0) {
    policeT = 2.2;
    const spawnSwat = shouldDispatchSwatVan(g.wanted, swatVans, patrolCars);
    if (spawnSwat) {
      const van = trySpawnTraffic(g, 'police', 'van', 110, 300, {
        driver: 'cop',
        paint: SWAT_VAN_PAINT,
        tag: 'swat-van',
      });
      if (van) {
        van.hp = van.maxHp = 260;
        van.ai.cruise = 25 + Math.random() * 4;
        if (!swatAnnounced) {
          swatAnnounced = true;
          g.ev.onToast('SWAT Tactical Units dispatched! Armored vans & heavy weapons inbound', 'warn');
        }
      }
    } else {
      trySpawnTraffic(g, 'police', 'police', 110, 300, { driver: 'cop' });
    }
  }
}

export function deployCops(g: Game, car: Vehicle) {
  const isSwatVan = car.tag === 'swat-van';
  const n = getVehicleDeploymentCount(isSwatVan, g.wanted);
  car.removeDriverBust();
  car.mode = 'idle';
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const rx = -car.fz, rz = car.fx;
    const rowOff = Math.floor(i / 2) - 0.5;
    const x = car.x + rx * side * (car.spec.W / 2 + 0.95) + car.fx * rowOff * 1.1;
    const z = car.z + rz * side * (car.spec.W / 2 + 0.95) + car.fz * rowOff * 1.1;
    const p = new Ped(isSwatVan ? 'swat' : 'cop', isSwatVan ? swatLook(rng) : copLook(rng));
    p.place(x, z);
    p.yaw = Math.atan2(g.playerX - x, g.playerZ - z);
    p.hostile = true;
    p.aggro = true;
    applyPoliceLoadout(p, isSwatVan, g.wanted, swatSquadSeq++);
    if (isSwatVan) {
      p.freeCityLastHint = SWAT_SHOUTS[(p.id + i) % SWAT_SHOUTS.length];
    }
    g.addPed(p);
  }
}

export function makeColor(c: number) { return new THREE.Color(c); }
