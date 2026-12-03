// Building generators (all merged into batches via the Batcher).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batcher, Collector, box, cone, curbFrame, cyl, finish, flat, gable, hipRoof, place, ringFlat, sign, sph, walls } from './geo';
import {
  DECK,
  INNER_HALF,
  Rng,
  RuralGasStationDef,
  SuburbanZone,
  groundHeight,
  isOnOuterHighway,
  terrainHeightAt,
} from './config';
import { BAY, FLOOR_H, FacadeStyle, signUV } from './textures';
import { STORES, StoreDef } from './stores';
import { World } from './world';
import type { BalconyAnchor, RooftopAnchor } from './skydiving';

export interface MapRect { x0: number; z0: number; x1: number; z1: number; c: string }
export interface Place { x: number; z: number; y?: number; yaw?: number; r?: number }
export interface PropSpawn { kind: 'cone' | 'barrel' | 'xbarrel' | 'bin' | 'crate'; x: number; z: number }
export interface Door {
  x: number;
  z: number;
  y?: number;
  yaw: number;
  name: string;
  isRoofAccess?: boolean;
  isBalconyAccess?: boolean;
  balconyFloorIdx?: number;
  rooftop?: RooftopAnchor;
  kind:
    | 'shop'
    | 'clothing'
    | 'diner'
    | 'fastfood'
    | 'cafe'
    | 'nightclub'
    | 'boxing'
    | 'barber'
    | 'arcade'
    | 'liquor'
    | 'office'
    | 'apartment'
    | 'bank'
    | 'police'
    | 'hospital'
    | 'gun'
    | 'garage'
    | 'parking'
    | 'casino'
    | 'dealership'
    | 'cathedral'
    | 'house'
    | 'grocery'
    | 'bikeshop';
}
export interface BCtx {
  b: Batcher;
  world: World;
  rng: Rng;
  mapRects: MapRect[];
  places: Record<string, Place>;
  props: PropSpawn[];
  chunk: (x: number, z: number) => string;
  collect: Place[];
  lampBulbs: { x: number; y: number; z: number }[];
  doors: Door[];
  storeUsed: Set<number>;
  storeCursor: number;
}

/** Allocates the next unique GTA-6 / Leonida store, prioritizing unused stores matching the neighborhood district. */
export function allocateStore(c: BCtx, preferredDistrict?: StoreDef['district']): StoreDef {
  const isReservedLandmark = (s: StoreDef) => s.doorKind === 'cathedral' || s.doorKind === 'casino';
  if (preferredDistrict) {
    for (let i = 16; i < STORES.length; i++) {
      if (!c.storeUsed.has(i) && !isReservedLandmark(STORES[i]) && STORES[i].district === preferredDistrict) {
        c.storeUsed.add(i);
        return STORES[i];
      }
    }
  }
  // Pick any remaining unused store so all 320+ unique brands appear across the city
  for (let i = 8; i < STORES.length; i++) {
    const idx = ((c.storeCursor + i) % (STORES.length - 8)) + 8;
    if (!c.storeUsed.has(idx) && !isReservedLandmark(STORES[idx])) {
      c.storeUsed.add(idx);
      c.storeCursor = (idx + 1) % STORES.length;
      return STORES[idx];
    }
  }
  const fallback = STORES[8 + (c.storeCursor++ % (STORES.length - 8))];
  return isReservedLandmark(fallback) ? STORES[8] : fallback;
}

export function doorKind(name: string): Door['kind'] {
  if (name.includes('CATHEDRAL')) return 'cathedral';
  if (name.includes('CASINO')) return 'casino';
  if (name.includes('APEX MOTORS') || name.includes('AUTO GALLERY') || name.includes('DEALERSHIP') || name.includes('SHOWROOM')) return 'dealership';
  if (/(CYCLES|BIKE|E-BIKE|MOTORCYCLE|CHOPPER|\bMOTO\b)/i.test(name)) return 'bikeshop';
  if (/(BOXING|GYM|FITNESS|DOJO|KARATE|MMA|FIGHT CLUB)/i.test(name)) return 'boxing';
  if (/(GROCERY|FRESHMART|SUPERMERCADO|BODEGA|MARKET|PRODUCE|CARNICERIA)/i.test(name)) return 'grocery';
  if (name === 'BANK' || name.includes('BANK') || name.includes('CAPITAL') || name.includes('CHECKS')) return 'bank';
  if (name === 'POLICE') return 'police';
  if (name === 'HOSPITAL' || name.includes('CLINIC') || name.includes('DENTAL')) return 'hospital';
  if (name === 'AMMO' || name.includes('GUN') || name.includes('TACTICAL') || name.includes('SURPLUS')) return 'gun';
  if (name.includes('PARKING')) return 'parking';
  if (name === 'PAY N SPRAY' || name.includes('CUSTOMS') || name.includes('MOTOR') || name.includes('AUTOS') || name.includes('GARAGE') || name.includes('HANGAR')) return 'garage';
  if (/(ARCADE|BOWLING|GAMING|VR ARENA|LASER TAG|BILLIARDS)/i.test(name)) return 'arcade';
  if (/(BARBER|SALON|TATTOO|PIERCING|HAIR|KUTZ|\bSPA\b|TANNING)/i.test(name)) return 'barber';
  if (/(LIQUOR|PAWN|SMOKE|VAPE|CIGAR|DISPENSARY|PHARMACY|FARMACIA|LOTTO|CORNER MART|FINE WINES)/i.test(name)) return 'liquor';
  if (/(CAFE|COFFEE|ESPRESSO|CAFECITO|CORTADITO|BAKERY|PANADERIA|DULCERIA|DONUT|GELATO|ICE CREAM|FROYO|MOCHI|MATCHA|BOBA|JUICE|SMOOTHIE|CHURRO|PIE HOUSE|FUNNEL CAKE|ROASTERS|COLD BREW|SHAVED ICE)/i.test(name)) return 'cafe';
  if (/(CLUB|LOUNGE|\bDISCO\b|NIGHTCLUB|SPEAKEASY|TAPROOM|CANTINA|SALOON|TAVERN|PUB|HOOKAH|CABANA|ROOFTOP|\bRUM BAR\b|\bALLEY BAR\b|\bNIGHTS BAR\b|\bBREEZE BAR\b|\bPALM BAR\b)/i.test(name)) return 'nightclub';
  if (/(BURGER|PIZZA|TACO|CLUCKIN|PLUCKER|WINGS|CHICKEN|EMPANADA|AREPA|RAMEN|NOODLE|WOK|BBQ|TERIYAKI|GYRO|FALAFEL|POLLOS|BITE!|BUFFET|CURRY|THAI SPICE)/i.test(name)) return 'fastfood';
  if (/(DINER|STEAK|SUSHI|BISTRO|SEAFOOD|GRILL|DELI|BRUNCH|WAFFLE|CEVICHE|CRAB|LOBSTER|OYSTER|CLAM|SANDWICH)/i.test(name)) return 'diner';
  if (/(FAMILY HOME|FARMHOUSE|HOUSE|VILLA|COTTAGE)/i.test(name)) return 'house';
  if (/(APARTMENT|RESIDENCES|CONDOS|LOFTS|HOTEL|MOTEL|INN|RESORT|SUITES|LODGE|PALACE)/i.test(name)) return 'apartment';
  if (/(COUTURE|CLOTHING|APPAREL|BOUTIQUE|THREADS|FASHION|TAILOR|SNEAKERS|PONSONBYS|SUBURBAN|BINCO|WEAR|ATELIER|DIDIER SACHS|SESSANTA|DENIM|GUAYABERA|DISCOUNT STORE|DRIP CULTURE)/i.test(name)) return 'clothing';
  if (/(OFFICE|REALTY|LAW|NEWS|MEDIA|STUDIOS|TICKETS|TERMINAL|CHARTER|LOGISTICS|INSURANCE|TRAVEL|FLIGHT|AVIATION)/i.test(name)) return 'office';
  return 'shop';
}
const TINTS: Record<FacadeStyle, number[]> = {
  brick: [0xffffff, 0xf2d9c8, 0xd9b8a0, 0xc9c0b8, 0xe8c4b0],
  office: [0xffffff, 0xe5ecf2, 0xd6dde3, 0xf2f2ee, 0xcfd6dc],
  glass: [0xffffff, 0xbfe3f5, 0xa9d6e8, 0xcfe9d9, 0xc7c9f0, 0x9fb7d4],
  stone: [0xffffff, 0xf0e6d2, 0xe6dcc8, 0xd9cfc0, 0xf5efe0],
  apartment: [0xffe8d0, 0xffd9d9, 0xdff2d9, 0xd6e6ff, 0xfff3c4, 0xf3dcff, 0xffffff, 0xffe0b8],
  industrial: [0xffffff, 0xd8e4ea, 0xe8dcc8, 0xcfd8c8, 0xe0d0d0],
};
const SHELLS = [0xffffff, 0xffd9b0, 0xbfd9ff, 0xd9ffd0, 0xf5c8c8, 0xe0e0e0, 0xc8d8ff];
const AWNINGS = [0xc0392b, 0x2471a3, 0x1e8449, 0xd68910, 0x7d3c98, 0x17202a, 0xe8e8e8];
const CONTAINERS = [0xb03a2e, 0x1f618d, 0x1e8449, 0xd68910, 0x7d3c98, 0x808b96, 0xcb4335, 0x2e4053];

export const FACES = [
  { nx: 0, nz: 1, yaw: 0 },
  { nx: 1, nz: 0, yaw: Math.PI / 2 },
  { nx: 0, nz: -1, yaw: Math.PI },
  { nx: -1, nz: 0, yaw: -Math.PI / 2 },
];

export interface Lot { x0: number; x1: number; z0: number; z1: number; faces: number }
export function splitLots(r: Rng, cols: number, rows: number, gap: number, jitter = 0.12): Lot[] {
  const I = INNER_HALF;
  const xs: number[] = [-I], zs: number[] = [-I];
  for (let c = 1; c < cols; c++) xs.push(-I + ((2 * I) / cols) * (c + r.range(-jitter, jitter)));
  xs.push(I);
  for (let c = 1; c < rows; c++) zs.push(-I + ((2 * I) / rows) * (c + r.range(-jitter, jitter)));
  zs.push(I);
  const lots: Lot[] = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      let faces = 0;
      if (j === rows - 1) faces |= 1; // +z
      if (i === cols - 1) faces |= 2; // +x
      if (j === 0) faces |= 4; // -z
      if (i === 0) faces |= 8; // -x
      lots.push({
        x0: xs[i] + (i === 0 ? 0 : gap / 2), x1: xs[i + 1] - (i === cols - 1 ? 0 : gap / 2),
        z0: zs[j] + (j === 0 ? 0 : gap / 2), z1: zs[j + 1] - (j === rows - 1 ? 0 : gap / 2), faces,
      });
    }
  return lots;
}

// ------------------------------------------------------------ trees & lamps
let treeTpl: { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry }[] | null = null;
/** An alpha-cut leaf card with atlas UVs. */
function leafCard(cx: number, cy: number, cz: number, w: number, h: number, yaw: number, tilt: number, cell: number, tint: number) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  const c = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]][cell];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, c[0] + uv.getX(i) * 0.5, c[1] + uv.getY(i) * 0.5);
  return finish(g, tint, { x: cx, y: cy, z: cz, rx: tilt, ry: yaw });
}
function leaves(cards: THREE.BufferGeometry[]) { return mergeGeometries(cards, false)!; }
function trees() {
  if (treeTpl) return treeTpl;
  const trunkC = 0x6b4e38, tint = 0xffffff;
  const broad = (scale: number, tint2: number, trunkH: number, cell = 0) => {
    const cards: THREE.BufferGeometry[] = [];
    const cy = trunkH + 1.25;
    const R = 2.6 * scale;
    for (let i = 0; i < 4; i++) cards.push(leafCard(0, cy, 0, 4.9 * scale, 3.8 * scale, (i / 4) * Math.PI, 0, cell, tint2));
    for (let i = 0; i < 3; i++) cards.push(leafCard(0, cy + 0.6 * scale, 0, 4.5 * scale, 3.4 * scale, (i / 3) * Math.PI + 0.3, -Math.PI / 2 + 0.32, cell, tint2));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      cards.push(leafCard(Math.cos(a) * R * 0.44, cy - 0.45 * scale, Math.sin(a) * R * 0.44, 2.9 * scale, 2.5 * scale, a + Math.PI / 2, 0.12, cell, tint2));
    }
    const wood = mergeGeometries([
      cyl(0.22 * scale, 0.38 * scale, trunkH + 0.6, 0, 0, 0, trunkC, 9),
      cyl(0.09, 0.14, 1.8, 0.44 * scale, trunkH - 0.7, 0.12, trunkC, 6),
      cyl(0.08, 0.13, 1.6, -0.40 * scale, trunkH - 0.5, -0.22, trunkC, 6),
      cyl(0.08, 0.11, 1.5, 0.08, trunkH - 0.4, 0.42 * scale, trunkC, 6),
    ], false)!;
    return { wood, leaf: leaves(cards) };
  };
  const pine = () => {
    const cards: THREE.BufferGeometry[] = [];
    // Lush 4-tier broad conifer silhouette with 360-degree layered boughs
    for (let i = 0; i < 4; i++) {
      const y = 2.1 + i * 1.55;
      const w = 5.4 - i * 0.95;
      const h = 3.5 - i * 0.32;
      for (let k = 0; k < 3; k++) cards.push(leafCard(0, y + 0.9, 0, w, h, (k / 3) * Math.PI + i * 0.35, 0.08, 1, 0xe8f5e4));
      cards.push(leafCard(0, y + 0.55, 0, w * 0.84, w * 0.84, i * 0.6, -Math.PI / 2 + 0.22, 1, 0xd8ecd4));
    }
    cards.push(leafCard(0, 8.2, 0, 2.4, 2.8, 0.4, 0, 1, 0xf2faee));
    cards.push(leafCard(0, 8.2, 0, 2.4, 2.8, 1.97, 0, 1, 0xf2faee));
    return { wood: cyl(0.18, 0.34, 3.2, 0, 0, 0, trunkC, 8), leaf: leaves(cards) };
  };
  const palm = () => {
    const cards: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const droop = i % 2 === 0 ? 0.28 : 0.16;
      cards.push(leafCard(Math.cos(a) * 1.75, 6.6 + (i % 2) * 0.42, Math.sin(a) * 1.75, 5.0, 2.5, a + Math.PI / 2, droop, 2, 0xf2f8ec));
    }
    cards.push(leafCard(0, 7.35, 0, 3.6, 2.1, 0.2, -Math.PI / 2 + 0.18, 2, 0xffffff));
    const trunkParts: THREE.BufferGeometry[] = [cyl(0.15, 0.32, 6.8, 0, 0, 0, 0xa8865c, 9)];
    for (let i = 0; i < 15; i++) {
      const bend = Math.sin((i / 15) * Math.PI) * 0.24;
      trunkParts.push(cyl(0.28 - i * 0.006, 0.30 - i * 0.006, 0.22, bend, 0.45 + i * 0.44, 0, 0x917049, 8));
    }
    return { wood: mergeGeometries(trunkParts, false)!, leaf: leaves(cards) };
  };
  treeTpl = [broad(1, tint, 3.6), broad(0.86, 0xa8d6a0, 3.1), pine(), palm()];
  return treeTpl;
}
function shrubTpl(): THREE.BufferGeometry {
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) cards.push(leafCard(0, 0.6, 0, 1.6, 1.3, (i / 3) * Math.PI, 0, 3, 0xffffff));
  cards.push(leafCard(0, 1.0, 0, 1.4, 1.1, 0.4, -Math.PI / 2 + 0.2, 3, 0xffffff));
  return leaves(cards);
}
let shrubGeo: THREE.BufferGeometry | null = null;
export function addShrub(c: BCtx, x: number, z: number, s = 1) {
  if (!shrubGeo) shrubGeo = shrubTpl();
  const gy = Math.max(0, groundHeight(x, z)) - 0.04;
  c.b.add('leaf', place(shrubGeo, x, gy, z, c.rng.range(0, 6), s), c.chunk(x, z));
  if (s > 0.8) c.world.addCircle(x, z, 0.45 * s, gy + 1.4, 'shrub');
}
export function addTree(c: BCtx, x: number, z: number, kind = -1, s = 1, collide = true) {
  const t = trees();
  const k = kind >= 0 ? kind : c.rng.pick([0, 0, 1, 2]);
  const sc = s * c.rng.range(0.82, 1.22);
  const yaw = c.rng.range(0, 6.28);
  const gy = Math.max(0, groundHeight(x, z)) - 0.12;
  c.b.add('wood', place(t[k].wood, x, gy, z, yaw, sc), c.chunk(x, z));
  c.b.add('leaf', place(t[k].leaf, x, gy, z, yaw, sc), c.chunk(x, z));
  if (collide) c.world.addCircle(x, z, 0.4 * sc, gy + 7, 'tree');
  if (c.rng.chance(0.35)) addShrub(c, x + c.rng.range(-2, 2), z + c.rng.range(-2, 2), 0.7);
}
let lampTpl: THREE.BufferGeometry | null = null;
export function addLamp(c: BCtx, x: number, z: number, dx: number, dz: number) {
  if (!lampTpl) {
    lampTpl = mergeGeometries([
      cyl(0.2, 0.28, 0.5, 0, 0, 0, 0x3a3d42, 10),
      cyl(0.09, 0.14, 8.2, 0, 0.3, 0, 0x4d5158, 10),
      cyl(0.16, 0.16, 0.18, 0, 8.3, 0, 0x3a3d42, 10),
      box(0.12, 0.12, 1.1, 0, 8.25, 0.55, 0x4d5158),
      box(0.12, 0.12, 1.0, 0, 8.35, 1.5, 0x4d5158, 0, -0.12),
      box(0.38, 0.16, 0.95, 0, 8.3, 2.2, 0x5f646b),
      box(0.3, 0.05, 0.8, 0, 8.18, 2.2, 0xfff0c0),
    ], false)!;
  }
  const yaw = Math.atan2(dx, dz);
  const gy = Math.max(0, terrainHeightAt(x, z));
  c.b.add('prop', place(lampTpl, x, gy, z, yaw), c.chunk(x, z));
  c.world.addCircle(x, z, 0.26, gy + 8.3, 'lamp');
  c.lampBulbs.push({ x: x + dx * 2.2, y: gy + 8.12, z: z + dz * 2.2 });
}

// ------------------------------------------------------------ small helpers
function faceInfo(cx: number, cz: number, w: number, d: number, f: number) {
  const F = FACES[f];
  const half = F.nx !== 0 ? w / 2 : d / 2;
  return { px: cx + F.nx * half, pz: cz + F.nz * half, yaw: F.yaw, len: F.nx !== 0 ? d : w, nx: F.nx, nz: F.nz };
}
function pushRect(c: BCtx, cx: number, cz: number, w: number, d: number, col: string) {
  c.mapRects.push({ x0: cx - w / 2, z0: cz - d / 2, x1: cx + w / 2, z1: cz + d / 2, c: col });
}
function mapCol(style: FacadeStyle) {
  return style === 'glass' ? '#5d7f99' : style === 'brick' ? '#8a5a4a' : style === 'industrial' ? '#6a7075' : '#8e8a80';
}

export function addSign(c: BCtx, cx: number, cz: number, w: number, d: number, f: number, name: string, y: number, sw = 6, sh = 1.5) {
  const fi = faceInfo(cx, cz, w, d, f);
  const width = Math.min(sw, fi.len * 0.8);
  const x = fi.px + fi.nx * 0.14, z = fi.pz + fi.nz * 0.14;
  c.b.add('sign', sign(width, sh, x, y, z, fi.yaw, signUV(name)), c.chunk(cx, cz));
}
function awning(c: BCtx, cx: number, cz: number, w: number, d: number, f: number, y: number) {
  const fi = faceInfo(cx, cz, w, d, f);
  const len = Math.max(3, fi.len * 0.8);
  const g = new THREE.BoxGeometry(len, 0.07, 1.9);
  g.translate(0, 0, 0.95);
  const col = c.rng.pick(AWNINGS);
  c.b.add('prop', finish(g, col, { rx: 0.28, ry: fi.yaw, x: fi.px + fi.nx * 0.15, y, z: fi.pz + fi.nz * 0.15 }), c.chunk(cx, cz));
}

function roofStuff(c: BCtx, cx: number, cz: number, w: number, d: number, y: number, kind: 'small' | 'big' | 'tower' | 'none', heli = false) {
  const ch = c.chunk(cx, cz);
  const r = c.rng;
  // Separate roof membrane (y + 0.40) from concrete cap box (top at y + 0.34) by 6cm to prevent any rooftop z-fighting
  c.b.add('roof', flat(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + 0.4, (px, pz) => [px / 5, pz / 5]), ch);
  c.b.add('prop', box(w + 0.1, 0.34, d + 0.1, cx, y, cz, 0x9a9a98), ch);
  // parapet
  const t = 0.35, hgt = 1.0;
  c.b.add('prop', box(w + 0.2, hgt, t, cx, y + 0.4, cz + d / 2 - t / 2 + 0.05, 0xb5b1a8), ch);
  c.b.add('prop', box(w + 0.2, hgt, t, cx, y + 0.4, cz - d / 2 + t / 2 - 0.05, 0xb5b1a8), ch);
  c.b.add('prop', box(t, hgt, d, cx + w / 2 - t / 2 + 0.05, y + 0.4, cz, 0xb5b1a8), ch);
  c.b.add('prop', box(t, hgt, d, cx - w / 2 + t / 2 - 0.05, y + 0.4, cz, 0xb5b1a8), ch);
  if (kind === 'none') return;
  const n = kind === 'small' ? r.int(1, 2) : r.int(2, 5);
  for (let i = 0; i < n; i++) {
    const px = cx + r.range(-w / 2 + 2.5, w / 2 - 2.5), pz = cz + r.range(-d / 2 + 2.5, d / 2 - 2.5);
    if (heli && Math.hypot(px - cx, pz - cz) < 7) continue;
    const s = r.range(0.8, 1.4);
    c.b.add('propMetal', box(2 * s, 1.2 * s, 1.5 * s, px, y + 0.4, pz, 0xaab0b5, r.range(0, 3)), ch);
    c.b.add('prop', cyl(0.5 * s, 0.5 * s, 0.1, px, y + 0.4 + 1.2 * s, pz, 0x222222, 10), ch);
  }
  if (kind !== 'small' && w > 9 && d > 9 && !heli) {
    const px = cx + r.range(-w / 4, w / 4), pz = cz + r.range(-d / 4, d / 4);
    c.b.add('prop', box(3.2, 2.8, 3.2, px, y + 0.4, pz, 0xa9a49a), ch);
    if (r.chance(0.55)) {
      const tx = cx + r.range(-w / 3, w / 3), tz = cz + r.range(-d / 3, d / 3);
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.b.add('prop', box(0.14, 2, 0.14, tx + lx, y + 0.4, tz + lz, 0x4a4a4a), ch);
      c.b.add('prop', cyl(1.6, 1.6, 3, tx, y + 2.4, tz, 0x7a5a3a, 10), ch);
      c.b.add('prop', cone(1.75, 1.0, tx, y + 5.4, tz, 0x5a4a3a, 10), ch);
    }
  }
  if (kind === 'tower' && !heli) {
    const px = cx + r.range(-w / 5, w / 5), pz = cz + r.range(-d / 5, d / 5);
    const h = r.range(7, 14);
    c.b.add('propMetal', cyl(0.12, 0.2, h, px, y + 0.4, pz, 0x888c92, 6), ch);
    c.b.add('propMetal', box(2.4, 0.1, 0.1, px, y + 0.4 + h * 0.7, pz, 0x888c92), ch);
    c.b.add('red', sph(0.25, px, y + 0.4 + h, pz, 0xff2a2a), ch);
  }
  if (heli) {
    // Strictly stacked non-coplanar helipad layers (zero z-fighting from high altitude)
    c.b.add('prop', cyl(7, 7, 0.10, cx, y + 0.41, cz, 0x3a3d42, 20), ch);
    c.b.add('prop', cyl(6, 6, 0.06, cx, y + 0.51, cz, 0x2d3035, 20), ch);
    c.b.add('prop', box(0.7, 0.04, 5, cx - 1.8, y + 0.57, cz, 0xf4d03f), ch);
    c.b.add('prop', box(0.7, 0.04, 5, cx + 1.8, y + 0.57, cz, 0xf4d03f), ch);
    c.b.add('prop', box(2.9, 0.04, 0.7, cx, y + 0.57, cz, 0xf4d03f), ch);
  }
}

function fireEscape(c: BCtx, cx: number, cz: number, w: number, d: number, f: number, floors: number) {
  const fi = faceInfo(cx, cz, w, d, f);
  const col = new Collector();
  const dark = 0x2b2e33;
  const off = c.rng.range(-fi.len / 4, fi.len / 4);
  const fw = 3.2;
  for (let fl = 1; fl < floors; fl++) {
    const y = fl * FLOOR_H + 0.2;
    col.add('prop', box(fw, 0.08, 1.3, off, y, 0.65, dark));
    col.add('prop', box(fw, 0.05, 0.05, off, y + 0.95, 1.3, dark));
    col.add('prop', box(fw, 0.05, 0.05, off, y + 0.5, 1.3, dark));
    for (const px of [-fw / 2, 0, fw / 2]) col.add('prop', box(0.05, 0.95, 0.05, off + px, y, 1.3, dark));
    for (const sx of [-1, 1]) col.add('prop', box(0.05, 0.95, 1.3, off + sx * fw / 2, y, 0.65, dark));
    if (fl > 1) {
      const sl = new THREE.BoxGeometry(0.9, 0.06, 4.6);
      col.add('prop', finish(sl, dark, { rx: -0.65 * 0 + Math.atan2(FLOOR_H, 3.4), x: off + 0.0, y: y - FLOOR_H / 2 + 0.1, z: 0.8 }));
    }
  }
  col.flush(c.b, fi.px, fi.pz, fi.yaw, c.chunk(cx, cz));
}

// ------------------------------------------------------------ generic building
export interface BOpts {
  cx: number; cz: number; w: number; d: number; floors: number; style: FacadeStyle;
  tint?: number; store?: boolean; faces?: number; sign?: string | null; roof?: 'small' | 'big' | 'tower' | 'none';
  fire?: boolean; heli?: boolean; y0?: number; noCollide?: boolean; ad?: boolean;
  district?: StoreDef['district'];
  neonTrim?: number;
}
export function addBuilding(c: BCtx, o: BOpts) {
  const r = c.rng;
  const primaryStore = o.sign ? null : allocateStore(c, o.district);
  const shopName = o.sign ?? primaryStore!.name;
  let doorDone = false;
  const w = Math.max(BAY * 2, Math.round(o.w / BAY) * BAY), d = Math.max(BAY * 2, Math.round(o.d / BAY) * BAY);
  const { cx, cz, floors, style } = o;
  const y0 = o.y0 ?? 0;
  const H = floors * FLOOR_H;
  const ch = c.chunk(cx, cz);
  const tint = o.tint ?? r.pick(TINTS[style]);
  const uOff = [0, 1, 2, 3].map(() => r.int(0, 7) / 8);
  c.b.add('f_' + style, walls(w, H, d, cx, y0, cz, tint, uOff), ch);
  if (y0 === 0) {
    // Dark recessed ground-contact shadow plinth anchoring every downtown building to the sidewalk
    c.b.add('prop', box(w + 0.52, 0.36, d + 0.52, cx, 0.02, cz, 0x222830), ch);
    // Architectural corner pilasters & mid-height cornice ledge on taller towers
    if (floors >= 6 && style !== 'industrial') {
      const pMat = style === 'glass' ? 'propMetal' : 'prop';
      const pCol = style === 'glass' ? 0x9aa8b6 : style === 'brick' ? 0xc2b8aa : 0xd0cbc0;
      for (const sx of [-w / 2, w / 2]) {
        for (const sz of [-d / 2, d / 2]) {
          c.b.add(pMat, box(0.68, H + 0.25, 0.68, cx + sx, 0.05, cz + sz, pCol), ch);
        }
      }
      if (floors >= 10) {
        c.b.add(pMat, box(w + 0.55, 0.45, d + 0.55, cx, Math.floor(floors * 0.55) * FLOOR_H, cz, pCol), ch);
      }
    }
  }
  if (o.neonTrim && y0 === 0) {
    // Glowing Vice/Art-Deco architectural neon trim band
    c.b.add('emit', box(w + 0.5, 0.24, d + 0.5, cx, Math.min(H - 0.6, 4.7), cz, o.neonTrim), ch);
    if (H > 10) c.b.add('emit', box(w + 0.45, 0.22, d + 0.45, cx, H - 0.35, cz, o.neonTrim), ch);
  }
  const roofY = y0 + H + 0.4;
  const roofDoorX = style === 'apartment' && floors >= 4 && y0 === 0 ? cx - w * 0.22 : cx;
  const roofDoorZ = style === 'apartment' && floors >= 4 && y0 === 0 ? cz - d * 0.18 + 2.5 : cz;
  const buildingRooftop: RooftopAnchor | undefined = !o.noCollide && y0 === 0 && floors > 0
    ? {
        cx,
        cz,
        y: roofY,
        x0: cx - w / 2,
        x1: cx + w / 2,
        z0: cz - d / 2,
        z1: cz + d / 2,
        doorX: roofDoorX,
        doorZ: roofDoorZ,
        doorYaw: 0,
        ...(style === 'apartment' && floors >= 4
          ? { closetX: cx - w * 0.22 + 2.55, closetZ: cz - d * 0.18 + 1.85 }
          : {}),
      }
    : undefined;
  if (o.store && y0 === 0) {
    const st = r.pick(SHELLS);
    c.b.add('store', walls(w + 0.28, 3.85, d + 0.28, cx, 0, cz, st, [r.range(0, 1), r.range(0, 1), r.range(0, 1), r.range(0, 1)], 7, 3.85), ch);
    c.b.add('prop', box(w + 0.6, 0.28, d + 0.6, cx, 3.85, cz, 0x6a6b70), ch);
    const faces = o.faces ?? 15;
    let firstUsed = false;
    for (let f = 0; f < 4; f++) {
      const bit = [1, 2, 4, 8][f];
      if (!(faces & bit)) continue;
      const fi = faceInfo(cx, cz, w, d, f);
      const tx = Math.cos(fi.yaw), tz = -Math.sin(fi.yaw);
      // Named civic/brand buildings keep 1 unified identity on every face; wide retail strips get distinct bays
      const bays = o.sign !== undefined ? 1 : Math.max(1, Math.min(3, Math.floor(fi.len / 11.5)));
      const baySpan = fi.len / bays;
      for (let bIdx = 0; bIdx < bays; bIdx++) {
        const sDef = o.sign !== undefined
          ? null
          : (bays === 1 || !firstUsed) && primaryStore
            ? primaryStore
            : allocateStore(c, o.district);
        firstUsed = true;
        const unitName = sDef ? sDef.name : shopName;
        const unitKind = sDef ? sDef.doorKind : doorKind(unitName);
        const off = -fi.len / 2 + baySpan * (bIdx + 0.5);
        const sx = fi.px + fi.nx * 0.44 + tx * off;
        const sz = fi.pz + fi.nz * 0.44 + tz * off;
        if (o.sign !== null) {
          const signW = Math.min(5.4, baySpan * 0.74);
          const signY = floors >= 2 ? 3.88 : 3.55;
          c.b.add('sign', sign(signW, 1.04, sx, signY, sz, fi.yaw, signUV(sDef ? sDef.id : unitName)), ch);
        }
        doorDone = true;
        c.doors.push({
          x: fi.px + fi.nx * 0.65 + tx * off,
          z: fi.pz + fi.nz * 0.65 + tz * off,
          yaw: fi.yaw,
          name: unitName,
          kind: unitKind,
          rooftop: buildingRooftop,
        });
      }
      if (r.chance(0.55) && !o.sign) awning(c, cx, cz, w, d, f, 3.25);
    }
  }
  if (!o.store && !doorDone && y0 === 0 && floors > 0) {
    doorDone = true;
    const f = [0, 1, 2, 3].find((q) => ((o.faces ?? 15) & [1, 2, 4, 8][q]) !== 0) ?? 0;
    const fi = faceInfo(cx, cz, w, d, f);
    c.doors.push({
      x: fi.px + fi.nx * 0.55,
      z: fi.pz + fi.nz * 0.55,
      yaw: fi.yaw,
      name: shopName,
      kind: doorKind(shopName),
      rooftop: buildingRooftop,
    });
  }
  if (o.store && floors >= 4) {
    // awnings, vents, downpipes and AC units on the shop block
    for (let f = 0; f < 2; f++) {
      const fi = faceInfo(cx, cz, w, d, f);
      const x = fi.px + fi.nx * 0.3, z = fi.pz + fi.nz * 0.3;
      c.b.add('propMetal', cyl(0.09, 0.09, floors * FLOOR_H - 1.2, x + (fi.nx ? 0.1 : w / 2 - 0.5), 0.4, z + (fi.nz ? 0.1 : d / 2 - 0.5), 0x6a6e72, 8), ch);
      for (let fl = 1; fl < Math.min(floors, 5); fl++) {
        c.b.add('propMetal', box(0.7, 0.55, 0.35, x + 1.5, fl * FLOOR_H + 0.9, z, 0xb8bcc0, fi.yaw), ch);
        c.b.add('propMetal', box(0.5, 0.6, 0.16, x - 2.2, fl * FLOOR_H + 0.6, z, 0x8a8f93, fi.yaw), ch);
      }
    }
  }
  // 3D Architectural Exterior Relief on EVERY building (plinths, corner piers, window sills & lintels, mullions, colonnades, balconies, stepped cornices)
  {
    const trimCol =
      style === 'brick' ? 0xd2c4b2 :
      style === 'stone' ? 0xe5ddd0 :
      style === 'glass' ? 0x3b4654 :
      style === 'office' ? 0xcad0d6 :
      style === 'industrial' ? 0x565c62 :
      0xe8ded0;
    const accentTrimCol =
      style === 'brick' ? 0xbcae9a :
      style === 'stone' ? 0xd4cab8 :
      style === 'glass' ? 0x566475 :
      style === 'office' ? 0x9aa4b0 :
      0xd8cec0;
    const trimMat = style === 'glass' || style === 'industrial' ? 'propMetal' : 'prop';
    const faces = o.faces ?? 15;

    // 1. Ground-level architectural granite/limestone plinth skirt
    if (y0 === 0) {
      c.b.add('conc', box(w + 0.48, 0.58, d + 0.48, cx, 0, cz, 0x8a8882), ch);
    }

    // 2. Full-height 3D corner piers / quoins so silhouettes have real architectural depth
    const pierW = style === 'glass' ? 0.38 : 0.58;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        c.b.add(
          trimMat,
          box(pierW, H, pierW, cx + sx * (w / 2 + 0.08), y0, cz + sz * (d / 2 + 0.08), trimCol),
          ch,
        );
      }
    }

    // 3. Intermediate vertical facade pilasters along wider elevations
    if (w >= BAY * 3) {
      const divs = Math.min(4, Math.floor(w / (BAY * 2)));
      for (let i = 1; i < divs; i++) {
        const px = cx - w / 2 + (w * i) / divs;
        c.b.add(trimMat, box(0.36, H, 0.3, px, y0, cz + d / 2 + 0.1, trimCol), ch);
        c.b.add(trimMat, box(0.36, H, 0.3, px, y0, cz - d / 2 - 0.1, trimCol), ch);
      }
    }
    if (d >= BAY * 3) {
      const divs = Math.min(4, Math.floor(d / (BAY * 2)));
      for (let i = 1; i < divs; i++) {
        const pz = cz - d / 2 + (d * i) / divs;
        c.b.add(trimMat, box(0.3, H, 0.36, cx + w / 2 + 0.1, y0, pz, trimCol), ch);
        c.b.add(trimMat, box(0.3, H, 0.36, cx - w / 2 - 0.1, y0, pz, trimCol), ch);
      }
    }

    // 4. Horizontal floor-slab stringcourses / belt ledges
    const stepFl = floors > 12 ? 3 : floors > 6 ? 2 : 1;
    for (let fl = 1; fl < floors; fl += stepFl) {
      const ly = y0 + fl * FLOOR_H - 0.14;
      c.b.add(trimMat, box(w + 0.44, 0.26, d + 0.44, cx, ly, cz, trimCol), ch);
    }

    // 5. Bay-level 3D facade relief on street-facing elevations (window sills/lintels, curtain-wall mullions, multi-bay balconies, storefront colonnades)
    const maxReliefFl = Math.min(floors, 9);
    for (let f = 0; f < 4; f++) {
      if (!(faces & [1, 2, 4, 8][f])) continue;
      const fi = faceInfo(cx, cz, w, d, f);
      const tx = -fi.nz;
      const tz = fi.nx;
      const bays = Math.max(1, Math.floor(fi.len / BAY));

      // 5a. Ground-floor storefront recessed-look colonnade piers + deep canopy soffit
      if (o.store && y0 === 0) {
        const cw = Math.max(3.6, fi.len * 0.84);
        const mx = fi.px + fi.nx * 0.64;
        const mz = fi.pz + fi.nz * 0.64;
        c.b.add('propMetal', box(cw, 0.2, 1.24, mx, 3.68, mz, 0x2a3038, fi.yaw), ch);
        c.b.add(trimMat, box(cw + 0.25, 0.18, 0.28, fi.px + fi.nx * 0.14, 3.88, fi.pz + fi.nz * 0.14, trimCol, fi.yaw), ch);
        // Sculpted masonry piers dividing retail storefront bays (stop cleanly below awning/sign band)
        for (let b = 0; b <= bays; b++) {
          const u = -fi.len / 2 + b * (fi.len / bays);
          const px = fi.px + tx * u + fi.nx * 0.14;
          const pz = fi.pz + tz * u + fi.nz * 0.14;
          c.b.add(trimMat, box(0.42, 3.12, 0.32, px, 0.0, pz, trimCol, fi.yaw), ch);
        }
      }

      // 5b. Curtain-wall vertical aluminum mullions / sun-shading fins on glass & office towers
      if (style === 'glass' || style === 'office') {
        const finStride = bays > 6 ? 2 : 1;
        for (let b = 0; b <= bays; b += finStride) {
          const u = -fi.len / 2 + b * (fi.len / bays);
          const fx = fi.px + tx * u + fi.nx * 0.14;
          const fz = fi.pz + tz * u + fi.nz * 0.14;
          c.b.add('propMetal', box(0.16, H - 0.4, 0.3, fx, y0 + 0.2, fz, accentTrimCol, fi.yaw), ch);
        }
      }

      // 5c. Projecting 3D window sills & lintel eyebrows/hood molds on brick, stone, apartment, office
      if (style === 'brick' || style === 'stone' || style === 'apartment' || style === 'office') {
        const flStart = y0 === 0 && o.store ? 1 : 0;
        const flStride = floors > 8 ? 2 : 1;
        const bayStride = bays > 5 ? 2 : 1;
        for (let fl = flStart; fl < maxReliefFl; fl += flStride) {
          const sillY = y0 + fl * FLOOR_H + 0.86;
          const lintelY = y0 + fl * FLOOR_H + 2.94;
          for (let b = 0; b < bays; b += bayStride) {
            const u = -fi.len / 2 + (b + 0.5) * (fi.len / bays);
            const wx = fi.px + tx * u + fi.nx * 0.14;
            const wz = fi.pz + tz * u + fi.nz * 0.14;
            // Projecting stone window sill
            c.b.add(trimMat, box(2.55, 0.15, 0.3, wx, sillY, wz, trimCol, fi.yaw), ch);
            // Projecting lintel eyebrow / cornice hood
            c.b.add(trimMat, box(2.7, 0.2, 0.28, wx, lintelY, wz, accentTrimCol, fi.yaw), ch);
            // Recessed-shadow window side jambs on classic brick & stone
            if (style === 'brick' || style === 'stone') {
              for (const js of [-1.24, 1.24]) {
                c.b.add(trimMat, box(0.16, 2.08, 0.2, wx + tx * js, sillY + 0.12, wz + tz * js, trimCol, fi.yaw), ch);
              }
            }
          }
        }
      }

      // 5d. Multi-bay projecting 3D balconies with guardrails on apartment buildings (skip primary walkable balcony face for fl=1..2)
      const primaryAptFace = [0, 1, 2, 3].find((q) => ((o.faces ?? 15) & [1, 2, 4, 8][q]) !== 0) ?? 0;
      if (style === 'apartment' && floors >= 3 && y0 === 0) {
        const balFlMax = Math.min(floors - 1, 7);
        for (let fl = 1; fl <= balFlMax; fl += 2) {
          if (floors >= 4 && !o.noCollide && f === primaryAptFace && (fl === 1 || fl === 2)) continue;
          for (let b = 0; b < bays; b += 2) {
            const u = -fi.len / 2 + (b + 0.5) * (fi.len / bays);
            const bx = fi.px + tx * u + fi.nx * 0.64;
            const bz = fi.pz + tz * u + fi.nz * 0.64;
            const by = y0 + fl * FLOOR_H;
            const bw = Math.min(3.1, (fi.len / bays) * 0.78);
            // Concrete balcony slab
            c.b.add('prop', box(bw, 0.2, 1.26, bx, by, bz, 0xe8e2d8, fi.yaw), ch);
            // Front metal guardrail + top rail
            const rx = fi.px + tx * u + fi.nx * 1.22;
            const rz = fi.pz + tz * u + fi.nz * 1.22;
            c.b.add('propMetal', box(bw, 0.08, 0.08, rx, by + 1.02, rz, 0x262c34, fi.yaw), ch);
            c.b.add('propMetal', box(bw, 0.06, 0.06, rx, by + 0.56, rz, 0x353c46, fi.yaw), ch);
            // Side stanchions & side rails
            for (const bs of [-bw * 0.46, bw * 0.46]) {
              c.b.add('propMetal', box(0.08, 0.92, 0.08, rx + tx * bs, by + 0.18, rz + tz * bs, 0x262c34, fi.yaw), ch);
              c.b.add('propMetal', box(0.06, 0.08, 1.2, bx + tx * bs, by + 1.0, bz + tz * bs, 0x262c34, fi.yaw), ch);
            }
          }
        }
      }
    }

    // 6. Crisp stepped projecting roof cornice & parapet coping band on ALL buildings
    c.b.add(trimMat, box(w + 0.76, 0.42, d + 0.76, cx, y0 + H - 0.36, cz, trimCol), ch);
    if (style === 'brick' || style === 'stone') {
      c.b.add(trimMat, box(w + 1.08, 0.28, d + 1.08, cx, y0 + H - 0.1, cz, accentTrimCol), ch);
    }
  }
  if (floors > 4 && y0 === 0) {
    // Bespoke skyline flourishes per architectural style
    if (style === 'glass' && floors >= 6) {
      c.b.add('propMetal', box(w + 0.48, 0.42, d + 0.48, cx, H * 0.5, cz, 0x323d4a), ch);
      c.b.add('emit', box(w + 0.34, 0.15, d + 0.34, cx, H - 0.14, cz, 0x5ee6ff), ch);
    } else if (style === 'stone' && floors >= 5) {
      c.b.add('prop', box(w * 0.68, 1.8, d * 0.68, cx, H + 0.4, cz, 0xd8cfc0), ch);
    } else if (style === 'brick' && floors >= 5) {
      c.b.add('prop', box(w + 0.96, 0.58, d + 0.96, cx, H - 0.58, cz, 0x4b3d36), ch);
      c.b.add('prop', box(w * 0.52, 2.2, d * 0.52, cx, H + 0.4, cz, 0x8a5b4a), ch);
    } else if (style === 'apartment' && floors >= 4) {
      // Multi-story apartment tower: vertical stairwell glass spine + real walkable rooftop terrace pergola, stairwell bulkhead & return door
      const bhX = cx - w * 0.22;
      const bhZ = cz - d * 0.18;
      c.b.add('prop', box(1.35, H + 2.2, 0.65, cx, 0.4, cz + d / 2 + 0.26, 0xf6efe6), ch);
      c.b.add('prop', box(4.2, 3.1, 3.8, bhX, H + 0.4, bhZ, 0xe8e2d8), ch);
      c.b.add('propMetal', box(1.2, 2.2, 0.14, bhX, H + 0.4, bhZ + 1.94, 0x3b444e), ch);
      // Small rooftop utility locker beside stairwell bulkhead
      c.b.add('propMetal', box(1.05, 1.95, 0.9, bhX + 2.65, H + 0.4, bhZ + 1.15, 0x4b5563), ch);
      c.b.add('prop', box(0.42, 0.52, 0.24, bhX + 2.65, H + 1.15, bhZ + 1.48, 0xf97316), ch);
      // Rooftop terrace pergola + lounge benches overlooking the live city
      c.b.add('wood', box(Math.min(7.5, w * 0.48), 0.18, Math.min(5.0, d * 0.36), cx + w * 0.16, H + 2.95, cz + d * 0.12, 0x825e3c), ch);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          c.b.add('wood', box(0.18, 2.55, 0.18, cx + w * 0.16 + sx * Math.min(3.4, w * 0.22), H + 0.4, cz + d * 0.12 + sz * Math.min(2.2, d * 0.16), 0x6e4e32), ch);
        }
      }
      // Perimeter glass-and-steel rooftop terrace rails
      c.b.add('propMetal', box(w - 0.5, 0.08, 0.08, cx, H + 1.48, cz + d / 2 - 0.22, 0x2c3440), ch);
      c.b.add('propMetal', box(w - 0.5, 0.08, 0.08, cx, H + 1.48, cz - d / 2 + 0.22, 0x2c3440), ch);
      c.b.add('propMetal', box(0.08, 0.08, d - 0.5, cx - w / 2 + 0.22, H + 1.48, cz, 0x2c3440), ch);
      c.b.add('propMetal', box(0.08, 0.08, d - 0.5, cx + w / 2 - 0.22, H + 1.48, cz, 0x2c3440), ch);
      if (!o.noCollide) {
        c.world.addBox(bhX - 2.15, bhX + 2.15, bhZ - 1.95, bhZ + 1.95, H + 3.6, 'rooftop_bulkhead', H + 0.4);
        c.world.addBox(cx - w / 2, cx + w / 2, cz + d / 2 - 0.34, cz + d / 2, H + 1.52, 'rooftop_fence', H + 0.4);
        c.world.addBox(cx - w / 2, cx + w / 2, cz - d / 2, cz - d / 2 + 0.34, H + 1.52, 'rooftop_fence', H + 0.4);
        c.world.addBox(cx - w / 2, cx - w / 2 + 0.34, cz - d / 2, cz + d / 2, H + 1.52, 'rooftop_fence', H + 0.4);
        c.world.addBox(cx + w / 2 - 0.34, cx + w / 2, cz - d / 2, cz + d / 2, H + 1.52, 'rooftop_fence', H + 0.4);
        c.doors.push({
          x: bhX,
          y: H + 0.4,
          z: bhZ + 2.5,
          yaw: 0,
          name: shopName,
          kind: 'apartment',
          isRoofAccess: true,
          rooftop: buildingRooftop,
        });

        // Build REAL walkable projecting exterior balconies on Floors 2 & 3 so apartment residents look out over live San Nova!
        const aptFace = [0, 1, 2, 3].find((q) => ((o.faces ?? 15) & [1, 2, 4, 8][q]) !== 0) ?? 0;
        const fiBal = faceInfo(cx, cz, w, d, aptFace);
        const bw = Math.min(7.4, Math.max(4.4, fiBal.len * 0.62));
        const bd = 2.6;
        const aptBalconies: BalconyAnchor[] = [];
        for (const fl of [1, 2]) {
          if (fl >= floors) continue;
          const by = y0 + fl * FLOOR_H;
          const deckTop = by + 0.28;
          const midX = fiBal.px + fiBal.nx * (bd * 0.5);
          const midZ = fiBal.pz + fiBal.nz * (bd * 0.5);
          // Non-coplanar structural concrete slab + warm travertine deck tile
          c.b.add('prop', box(bw, 0.20, bd, midX, by, midZ, 0xd8d2c6, fiBal.yaw), ch);
          c.b.add('wood', box(bw - 0.16, 0.08, bd - 0.14, midX, by + 0.20, midZ, 0xb88b5a, fiBal.yaw), ch);
          // Tempered glass + dark steel outer & side railings
          const outX = fiBal.px + fiBal.nx * (bd - 0.08);
          const outZ = fiBal.pz + fiBal.nz * (bd - 0.08);
          c.b.add('glass', box(bw - 0.12, 0.96, 0.07, outX, deckTop + 0.04, outZ, 0xa8dcf4, fiBal.yaw), ch);
          c.b.add('propMetal', box(bw + 0.06, 0.08, 0.10, outX, deckTop + 1.02, outZ, 0x262c34, fiBal.yaw), ch);
          // Sliding patio glass door frame on the building facade
          const dFrameX = fiBal.px + fiBal.nx * 0.08;
          const dFrameZ = fiBal.pz + fiBal.nz * 0.08;
          c.b.add('propMetal', box(2.4, 2.35, 0.14, dFrameX, deckTop, dFrameZ, 0x2c3440, fiBal.yaw), ch);
          c.b.add('glass', box(2.1, 2.15, 0.06, fiBal.px + fiBal.nx * 0.14, deckTop + 0.06, fiBal.pz + fiBal.nz * 0.14, 0x8cc8e6, fiBal.yaw), ch);
          // Side rails & stanchions
          const txb = -fiBal.nz;
          const tzb = fiBal.nx;
          for (const bs of [-bw * 0.48, bw * 0.48]) {
            c.b.add('propMetal', box(0.08, 1.06, 0.08, outX + txb * bs, deckTop, outZ + tzb * bs, 0x262c34, fiBal.yaw), ch);
            c.b.add('glass', box(0.07, 0.96, bd - 0.12, midX + txb * bs, deckTop + 0.04, midZ + tzb * bs, 0xa8dcf4, fiBal.yaw), ch);
            c.b.add('propMetal', box(0.08, 0.08, bd, midX + txb * bs, deckTop + 1.02, midZ + tzb * bs, 0x262c34, fiBal.yaw), ch);
          }
          // World axis-aligned bounding box for balcony deck & perimeter safety rails
          const isNS = fiBal.nz !== 0;
          const minX = isNS ? midX - bw / 2 : Math.min(fiBal.px, fiBal.px + fiBal.nx * bd);
          const maxX = isNS ? midX + bw / 2 : Math.max(fiBal.px, fiBal.px + fiBal.nx * bd);
          const minZ = isNS ? Math.min(fiBal.pz, fiBal.pz + fiBal.nz * bd) : midZ - bw / 2;
          const maxZ = isNS ? Math.max(fiBal.pz, fiBal.pz + fiBal.nz * bd) : midZ + bw / 2;
          c.world.addBox(minX, maxX, minZ, maxZ, deckTop, 'balcony_deck', by - 0.05);
          // Outer railing & 2 side railing colliders so player walks safely on the exterior balcony
          if (fiBal.nz > 0) {
            c.world.addBox(minX, maxX, maxZ - 0.24, maxZ + 0.08, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX - 0.08, minX + 0.22, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(maxX - 0.22, maxX + 0.08, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
          } else if (fiBal.nz < 0) {
            c.world.addBox(minX, maxX, minZ - 0.08, minZ + 0.24, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX - 0.08, minX + 0.22, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(maxX - 0.22, maxX + 0.08, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
          } else if (fiBal.nx > 0) {
            c.world.addBox(maxX - 0.24, maxX + 0.08, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX, maxX, minZ - 0.08, minZ + 0.22, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX, maxX, maxZ - 0.22, maxZ + 0.08, deckTop + 1.25, 'rooftop_fence', deckTop);
          } else {
            c.world.addBox(minX - 0.08, minX + 0.24, minZ, maxZ, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX, maxX, minZ - 0.08, minZ + 0.22, deckTop + 1.25, 'rooftop_fence', deckTop);
            c.world.addBox(minX, maxX, maxZ - 0.22, maxZ + 0.08, deckTop + 1.25, 'rooftop_fence', deckTop);
          }
          const spawnX = fiBal.px + fiBal.nx * (bd * 0.52);
          const spawnZ = fiBal.pz + fiBal.nz * (bd * 0.52);
          const doorX = fiBal.px + fiBal.nx * 0.55;
          const doorZ = fiBal.pz + fiBal.nz * 0.55;
          aptBalconies.push({
            floorIndex: fl,
            floorLabel: `${fl + 1}F · Exterior Apartment Balcony`,
            x: spawnX,
            y: deckTop,
            z: spawnZ,
            yaw: fiBal.yaw,
            doorX,
            doorZ,
            minX,
            maxX,
            minZ,
            maxZ,
          });
          c.doors.push({
            x: doorX,
            y: deckTop,
            z: doorZ,
            yaw: fiBal.yaw,
            name: shopName,
            kind: 'apartment',
            isBalconyAccess: true,
            balconyFloorIdx: fl,
            rooftop: buildingRooftop,
          });
        }
        if (buildingRooftop && aptBalconies.length > 0) {
          buildingRooftop.balconies = aptBalconies;
        }
      }
    }
  }
  if (o.roof !== 'none') roofStuff(c, cx, cz, w, d, y0 + H, o.roof ?? (floors > 12 ? 'tower' : floors > 4 ? 'big' : 'small'), o.heli);
  else roofStuff(c, cx, cz, w, d, y0 + H, 'none');
  if (o.fire && style === 'brick') {
    const fcs = [0, 1, 2, 3].filter((f) => !((o.faces ?? 0) & [1, 2, 4, 8][f]));
    if (fcs.length) fireEscape(c, cx, cz, w, d, r.pick(fcs), floors);
  }
  if (o.ad) {
    const f = [0, 1, 2, 3].find((q) => ((o.faces ?? 0) & [1, 2, 4, 8][q]) !== 0);
    if (f !== undefined) {
      const fi = faceInfo(cx, cz, w, d, f);
      const col = new Collector();
      col.add('propMetal', box(0.3, 4, 0.3, -5, 0, 0, 0x555a60));
      col.add('propMetal', box(0.3, 4, 0.3, 5, 0, 0, 0x555a60));
      col.add('propMetal', box(12.4, 6.4, 0.3, 0, 3.0, 0, 0x3a3d42));
      const idx = r.int(0, 3);
      col.add('ad', sign(12, 6, 0, 6.2, 0.2, 0, [(idx % 2) * 0.5, idx < 2 ? 0.5 : 0, 0.5, 0.5]));
      // lift everything onto the roof
      for (const it of col.items) it[1].translate(0, y0 + H + 1.2, 0);
      col.flush(c.b, cx - fi.nx * 0 + 0, cz - fi.nz * 0 + 0, fi.yaw, ch);
    }
  }
  if (!o.noCollide) c.world.addBox(cx - w / 2 - 0.2, cx + w / 2 + 0.2, cz - d / 2 - 0.2, cz + d / 2 + 0.2, y0 + H + 0.4);
  pushRect(c, cx, cz, w, d, mapCol(style));
  return { w, d, H };
}

/** Lot-aware placement */
export function buildingInLot(c: BCtx, lot: Lot, o: Omit<BOpts, 'cx' | 'cz' | 'w' | 'd'>) {
  const lw = lot.x1 - lot.x0, ld = lot.z1 - lot.z0;
  const w = Math.max(BAY * 2, Math.floor(lw / BAY) * BAY), d = Math.max(BAY * 2, Math.floor(ld / BAY) * BAY);
  let cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2;
  if (lot.faces & 8) cx = lot.x0 + w / 2;
  else if (lot.faces & 2) cx = lot.x1 - w / 2;
  if (lot.faces & 4) cz = lot.z0 + d / 2;
  else if (lot.faces & 1) cz = lot.z1 - d / 2;
  return addBuilding(c, { ...o, cx, cz, w, d, faces: lot.faces });
}

/** Sunlit urban pocket plaza / courtyard breaking up rigid city blocks with stone pavers, fountain, cafe umbrellas & mature trees. */
export function addUrbanPocketPlaza(c: BCtx, lot: Lot) {
  const r = c.rng;
  const cx = (lot.x0 + lot.x1) / 2;
  const cz = (lot.z0 + lot.z1) / 2;
  const w = Math.max(12, lot.x1 - lot.x0 - 2);
  const d = Math.max(12, lot.z1 - lot.z0 - 2);
  const ch = c.chunk(cx, cz);

  // Warm travertine/stone paver plaza base + low stone perimeter planter walls
  c.b.add('conc', flat(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, 0.22, (x, z) => [x / 3.2, z / 3.2], 0xdcd4c4), ch);
  // Central decorative stone fountain or sculptural water basin
  const fr = Math.min(w, d) * 0.17;
  c.b.add('prop', cyl(fr + 0.45, fr + 0.55, 0.62, cx, 0.22, cz, 0xcac2b4, 14), ch);
  c.b.add('pool', cyl(fr, fr, 0.48, cx, 0.24, cz, 0x38b8dc, 14), ch);
  c.b.add('prop', cyl(fr * 0.36, fr * 0.48, 1.35, cx, 0.24, cz, 0xd4ccc0, 12), ch);
  c.b.add('prop', cyl(fr * 0.62, fr * 0.28, 0.32, cx, 1.48, cz, 0xdcd4c8, 12), ch);
  c.world.addCircle(cx, cz, fr + 0.55, 1.8, 'fountain');

  // Corner landscaped planter beds with mature shade trees
  const px = w * 0.34, pz = d * 0.34;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const bx = cx + sx * px, bz = cz + sz * pz;
    c.b.add('prop', box(4.4, 0.48, 4.4, bx, 0.22, bz, 0xb8aea0), ch);
    c.b.add('g_grass', flat(bx - 1.9, bz - 1.9, bx + 1.9, bz + 1.9, 0.71, (x, z) => [x / 3, z / 3]), ch);
    addTree(c, bx, bz, r.pick([0, 1, 3]), 0.92, true);
  }

  // Wooden benches & shaded outdoor cafe tables with umbrellas
  const umbCols = [0xc0392b, 0x1f6d8a, 0x2a7b4f, 0xd48a28, 0xe8dfd0];
  for (const [ox, oz] of [[-w * 0.24, 0], [w * 0.24, 0], [0, -d * 0.26], [0, d * 0.26]]) {
    const tx = cx + ox, tz = cz + oz;
    if (Math.abs(ox) > 1) {
      // Cafe bistro table + umbrella + 2 chairs
      c.b.add('propMetal', cyl(0.05, 0.08, 0.76, tx, 0.22, tz, 0x2a3038, 6), ch);
      c.b.add('wood', cyl(0.68, 0.68, 0.07, tx, 0.96, tz, 0x9c6e44, 10), ch);
      c.b.add('propMetal', cyl(0.035, 0.04, 2.35, tx, 0.98, tz, 0x383e46, 6), ch);
      c.b.add('prop', cone(1.45, 0.58, tx, 2.85, tz, r.pick(umbCols), 8), ch);
      for (const cs of [-0.95, 0.95]) {
        c.b.add('wood', box(0.46, 0.06, 0.46, tx + cs, 0.66, tz, 0x8b5e36), ch);
        c.b.add('propMetal', box(0.42, 0.44, 0.42, tx + cs, 0.22, tz, 0x2c323a), ch);
      }
    } else {
      // Slatted teak & cast-iron park bench
      c.b.add('wood', box(2.2, 0.08, 0.52, tx, 0.68, tz, 0x8d5e34), ch);
      c.b.add('wood', box(2.2, 0.44, 0.08, tx, 0.74, tz + (oz > 0 ? 0.22 : -0.22), 0x8d5e34), ch);
      for (const ls of [-0.92, 0.92]) c.b.add('propMetal', box(0.12, 0.46, 0.5, tx + ls, 0.22, tz, 0x262c34), ch);
    }
  }
  pushRect(c, cx, cz, w, d, '#7a9668');
}

export function addTower(c: BCtx, lot: Lot, floors: number) {
  const r = c.rng;
  const lw = lot.x1 - lot.x0, ld = lot.z1 - lot.z0;
  const cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2;
  const ch = c.chunk(cx, cz);
  const archetype = r.int(0, 4); // 5 distinct non-boxy skyline silhouettes!
  const podF = r.int(3, 4);

  // Archetype 2: L-Shaped Corner-Plaza Tower (carves an open sunlit street-level pocket plaza on the front corner!)
  if (archetype === 2 && lw >= 24 && ld >= 24) {
    const plazaW = lw * 0.42, plazaD = ld * 0.42;
    const pSignX = r.chance(0.5) ? 1 : -1;
    const pSignZ = (lot.faces & 1) ? 1 : -1;
    const mainW = lw * 0.66, mainD = ld * 0.66;
    const mcx = cx - pSignX * (lw - mainW) * 0.46;
    const mcz = cz - pSignZ * (ld - mainD) * 0.46;
    const pod = addBuilding(c, { cx: mcx, cz: mcz, w: mainW, d: mainD, floors: podF, style: 'stone', store: true, faces: lot.faces, roof: 'none', district: 'downtown' });
    // Secondary wing forming an L-massing
    const wingW = lw * 0.48, wingD = ld * 0.44;
    const wcx = cx + pSignX * (lw - wingW) * 0.46;
    const wcz = cz - pSignZ * (ld - wingD) * 0.46;
    addBuilding(c, { cx: wcx, cz: wcz, w: wingW, d: wingD, floors: Math.max(6, Math.round(floors * 0.45)), style: 'office', tint: 0xe6ecf2, faces: lot.faces, roof: 'small', district: 'downtown' });
    // Tall slender glass shaft rising from main wing
    const shaftHFl = Math.max(10, floors - podF);
    const sw = Math.max(BAY * 3, pod.w - 3.5), sd = Math.max(BAY * 3, pod.d - 3.5);
    addBuilding(c, { cx: mcx, cz: mcz, w: sw, d: sd, floors: shaftHFl, style: 'glass', tint: r.pick(TINTS.glass), y0: podF * FLOOR_H, roof: 'tower', heli: r.chance(0.28), noCollide: true });
    const topY = (podF + shaftHFl) * FLOOR_H;
    c.b.add('propMetal', box(sw + 0.8, 0.5, sd + 0.8, mcx, topY - 0.1, mcz, 0x2c3846), ch);
    c.b.add('emit', box(sw * 0.9, 0.25, sd * 0.9, mcx, topY + 0.4, mcz, 0x4ae0ff), ch);
    // Sunlit street-level corner plaza with trees, fountain & stone paving!
    const px = cx + pSignX * (lw * 0.5 - plazaW * 0.52);
    const pz = cz + pSignZ * (ld * 0.5 - plazaD * 0.52);
    c.b.add('conc', flat(px - plazaW / 2, pz - plazaD / 2, px + plazaW / 2, pz + plazaD / 2, 0.22, (x, z) => [x / 3, z / 3], 0xded6c8), ch);
    c.b.add('prop', cyl(2.2, 2.4, 0.56, px, 0.22, pz, 0xcac2b4, 12), ch);
    c.b.add('pool', cyl(1.8, 1.8, 0.45, px, 0.25, pz, 0x3ac2e6, 12), ch);
    addTree(c, px - pSignX * (plazaW * 0.28), pz + pSignZ * (plazaD * 0.22), r.pick([0, 3]), 0.95, true);
    c.world.addBox(mcx - pod.w / 2, mcx + pod.w / 2, mcz - pod.d / 2, mcz + pod.d / 2, topY);
    return;
  }

  const podium = addBuilding(c, { cx, cz, w: lw, d: ld, floors: podF, style: r.pick(['stone', 'stone', 'office']), store: true, faces: lot.faces, roof: 'none', district: 'downtown' });
  const shaftStyle: FacadeStyle = r.pick(['glass', 'glass', 'glass', 'office', 'stone']);
  const tint = r.pick(TINTS[shaftStyle]);
  let w = podium.w - (archetype === 1 ? 4.5 : 6.0);
  let d = podium.d - (archetype === 1 ? 4.5 : 6.0);
  let y = podF * FLOOR_H;
  let left = floors - podF;
  const tiers = left > 22 ? 3 : left > 11 ? 2 : 1;
  let curCx = cx;
  let curCz = cz;

  for (let t = 0; t < tiers; t++) {
    const fl = t === tiers - 1 ? left : Math.max(4, Math.round(left * r.range(0.42, 0.58)));
    const last = t === tiers - 1;
    // Archetype 1: Cantilevered asymmetric offset tower with warm cedar underside soffit!
    if (archetype === 1 && t > 0) {
      const offX = (t % 2 === 1 ? 1 : -1) * Math.min(2.6, w * 0.14);
      const offZ = (t % 2 === 1 ? -1 : 1) * Math.min(2.2, d * 0.12);
      curCx += offX;
      curCz += offZ;
      c.b.add('wood', box(w + 0.6, 0.35, d + 0.6, curCx, y - 0.32, curCz, 0x9b6b42), ch);
    }
    addBuilding(c, { cx: curCx, cz: curCz, w, d, floors: fl, style: shaftStyle, tint, y0: y, roof: last ? 'tower' : 'small', heli: last && r.chance(0.28), noCollide: true });
    c.b.add('prop', box(w + 1.1, 0.58, d + 1.1, curCx, y - 0.2, curCz, archetype === 3 ? 0xc2a46c : 0xa5aab0), ch);

    // Archetype 3: Chamfered / rounded cylindrical glass corner bays for sculpted modern silhouette!
    if (archetype === 3 && t === 0) {
      const cr = Math.min(2.2, Math.min(w, d) * 0.12);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        c.b.add('f_glass', cyl(cr, cr, fl * FLOOR_H, curCx + sx * (w * 0.48), y, curCz + sz * (d * 0.48), tint, 10), ch);
      }
    }

    // Archetype 4: Terraced Sky-Garden setback ledges with green hedges & warm timber pergolas!
    if ((archetype === 4 || archetype === 0) && t > 0) {
      const hedgeY = y + 0.38;
      for (const sx of [-1, 1]) {
        c.b.add('prop', box(0.75, 0.72, d * 0.78, curCx + sx * (w / 2 + 0.9), hedgeY, curCz, 0x2f6a34), ch);
        c.b.add('prop', box(0.9, 0.42, d * 0.82, curCx + sx * (w / 2 + 0.9), y + 0.05, curCz, 0x8e887e), ch);
      }
      if (archetype === 4) {
        for (let b = -2; b <= 2; b++) {
          c.b.add('wood', box(1.4, 0.16, 0.16, curCx + (w / 2 + 0.9), y + 2.8, curCz + b * (d * 0.15), 0x8a5c36), ch);
        }
      }
    }

    y += fl * FLOOR_H;
    left -= fl;
    w = Math.max(BAY * 3, w - BAY * 1.8);
    d = Math.max(BAY * 3, d - BAY * 1.8);
    if (left <= 0) break;
  }

  // Diverse architectural skyscraper crowns
  const crownRoll = r.int(0, 3);
  if (crownRoll === 0) {
    // Art Deco stepped ziggurat + needle spire
    c.b.add('prop', box(w * 0.74, 3.8, d * 0.74, curCx, y + 0.3, curCz, 0xd8dce2), ch);
    c.b.add('prop', box(w * 0.48, 3.4, d * 0.48, curCx, y + 4.1, curCz, 0xe4e2da), ch);
    c.b.add('emit', box(w * 0.78, 0.26, d * 0.78, curCx, y + 3.8, curCz, 0x4ee0ff), ch);
    c.b.add('propMetal', cone(1.05, 19, curCx, y + 7.4, curCz, 0xc4cad2, 8), ch);
    c.b.add('red', sph(0.32, curCx, y + 26.4, curCz, 0xff2a2a), ch);
  } else if (crownRoll === 1) {
    // Sloped architectural glass crown lantern with fin
    c.b.add('f_glass', box(w * 0.86, 5.4, d * 0.64, curCx, y + 0.3, curCz, 0xa8d8ff), ch);
    c.b.add('propMetal', box(w * 0.92, 0.4, d * 0.7, curCx, y + 5.7, curCz, 0x2c3642), ch);
    c.b.add('emit', box(w * 0.88, 0.22, d * 0.66, curCx, y + 5.45, curCz, 0xffcf7a), ch);
  } else if (crownRoll === 2) {
    // Open sky-garden crown pergola with warm golden uplights
    c.b.add('prop', box(w * 0.88, 0.5, d * 0.88, curCx, y + 0.2, curCz, 0xd2cbc0), ch);
    c.b.add('prop', box(w * 0.74, 0.85, d * 0.74, curCx, y + 0.7, curCz, 0x2f6a34), ch);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      c.b.add('propMetal', box(0.45, 4.2, 0.45, curCx + sx * w * 0.38, y + 0.5, curCz + sz * d * 0.38, 0x2e3540), ch);
    }
    c.b.add('wood', box(w * 0.84, 0.28, d * 0.84, curCx, y + 4.7, curCz, 0x8f623a), ch);
  } else {
    // Twin vertical architectural fins + telecom mast
    for (const sx of [-1, 1]) {
      c.b.add('prop', box(0.7, 7.2, d * 0.68, curCx + sx * w * 0.36, y + 0.3, curCz, 0xd4d8de), ch);
    }
    c.b.add('propMetal', cone(1.1, 16, curCx, y + 0.4, curCz, 0xb0b5bb, 6), ch);
    c.b.add('red', sph(0.3, curCx, y + 16.4, curCz, 0xff2a2a), ch);
  }
  c.world.addBox(cx - podium.w / 2, cx + podium.w / 2, cz - podium.d / 2, cz + podium.d / 2, y);
}

// ------------------------------------------------------------ realistic residential homes (4 architectural archetypes!)
export const HOUSE_ARCHETYPES = [
  'coastal_stucco_estate',
  'mediterranean_villa',
  'craftsman_bungalow',
  'midcentury_modern',
] as const;
export type HouseArchetype = (typeof HOUSE_ARCHETYPES)[number];

/** Helper: builds a recessed dark-mullioned architectural window (optionally arched + flanked by decorative shutters). */
function addEstateWindow(
  col: Collector,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opts: { arched?: boolean; shutters?: boolean; shutterCol?: number; trimCol?: number; frameCol?: number } = {},
) {
  const trimCol = opts.trimCol ?? 0xf4f0e8;
  const frameCol = opts.frameCol ?? 0x1b2028;
  const shutterCol = opts.shutterCol ?? 0xe8e2d6;
  // White architectural surround trim + projecting bottom sill
  col.add('prop', box(w + 0.22, h + 0.16, 0.10, x, y - 0.06, z + 0.03, trimCol));
  col.add('prop', box(w + 0.34, 0.11, 0.20, x, y - 0.11, z + 0.08, trimCol));
  // Outer dark charcoal frame + deep dark reflective glass pane
  col.add('propMetal', box(w, h, 0.08, x, y, z + 0.06, frameCol));
  col.add('f_glass', box(w - 0.14, h - 0.14, 0.06, x, y + 0.07, z + 0.08, 0x202c38));
  // Crisp muntin / mullion grid bars (vertical + horizontal)
  col.add('propMetal', box(0.06, h - 0.1, 0.09, x, y + 0.05, z + 0.10, frameCol));
  col.add('propMetal', box(w - 0.1, 0.06, 0.09, x, y + h * 0.52, z + 0.10, frameCol));
  // Subtle arched top lintel / eyebrow cap for ground-floor estate windows
  if (opts.arched) {
    col.add('prop', box(w + 0.16, 0.18, 0.14, x, y + h + 0.04, z + 0.05, trimCol));
    col.add('prop', box(w * 0.72, 0.14, 0.14, x, y + h + 0.18, z + 0.05, trimCol));
    col.add('propMetal', box(w * 0.82, 0.12, 0.08, x, y + h - 0.04, z + 0.08, frameCol));
  }
  // Classic louvered side shutters (matching upper story of reference home!)
  if (opts.shutters) {
    const sw = Math.max(0.42, w * 0.38);
    for (const side of [-1, 1]) {
      const sx = x + side * (w / 2 + sw / 2 + 0.12);
      col.add('prop', box(sw, h + 0.04, 0.08, sx, y - 0.02, z + 0.06, shutterCol));
      for (let k = 0; k < 5; k++) {
        col.add('prop', box(sw - 0.08, 0.03, 0.10, sx, y + 0.18 + k * (h / 5.5), z + 0.07, 0xd4cdc0));
      }
    }
  }
}

/** Helper: warm glowing exterior architectural wall lantern sconce (warm amber glass + wrought-iron frame). */
function addWallSconce(col: Collector, x: number, y: number, z: number) {
  col.add('propMetal', box(0.24, 0.44, 0.18, x, y, z + 0.09, 0x1c2026));
  col.add('propMetal', box(0.28, 0.06, 0.22, x, y + 0.42, z + 0.10, 0x1c2026));
  col.add('emit', box(0.16, 0.30, 0.14, x, y + 0.07, z + 0.12, 0xffd27a));
}

/** Helper: sculpted conical dark-green boxwood hedge shrub (matching reference photo foundation landscaping). */
function addConicalBoxwood(col: Collector, x: number, y: number, z: number, r = 0.48, h = 1.25) {
  col.add('prop', cone(r, h, x, y, z, 0x264b22, 8));
  col.add('prop', sph(r * 0.82, x, y + h * 0.28, z, 0x2f5a28, 1, 0.85, 1, 7));
}

export function addHouse(c: BCtx, lotCx: number, lotZFront: number, dirZ: number, lotX0: number, lotX1: number, yBase?: number) {
  const r = c.rng;
  // ~45% Modern Coastal White-Stucco Estate (matching reference photo!), ~20% Mediterranean, ~20% Craftsman, ~15% Mid-Century Modern
  const roll = r.next();
  const archetype: HouseArchetype =
    roll < 0.45 ? 'coastal_stucco_estate' : roll < 0.65 ? 'mediterranean_villa' : roll < 0.85 ? 'craftsman_bungalow' : 'midcentury_modern';

  const hz = lotZFront - dirZ * 11.4;
  const y0 = yBase ?? Math.max(0, terrainHeightAt(lotCx, hz));
  const yaw = dirZ > 0 ? 0 : Math.PI;
  const s = dirZ > 0 ? 1 : -1;
  const col = new Collector();

  let doorX = 2.0;
  let doorZ = 4.9;
  let colMinX = -8.4;
  let colMaxX = 8.4;
  let colD = 10.6;
  let colH = 9.4;
  let mapColHex = '#d8d2c6';

  if (archetype === 'coastal_stucco_estate') {
    // === MODERN COASTAL WHITE-STUCCO ESTATE (faithfully modeled after reference photo!) ===
    const mirror = r.chance(0.32) ? -1 : 1; // +1 = garage left, main 2-story right (reference layout!)
    const stucco = r.pick([0xf3efe6, 0xeee9de, 0xf6f3ec, 0xeae4d6]);
    const trimCol = 0xfaf7f0;
    const roofCol = r.pick([0x22272f, 0x2a2f38, 0x2b2928]);
    const garageDoorCol = 0x181c22;

    // 1. Main 2-story estate wing (right side in default layout)
    const mw = 8.8, md = 9.2, mH = 6.75;
    const mx = mirror * 2.9;
    const mz = -0.4;
    col.add('prop', box(mw + 0.35, 0.55, md + 0.35, mx, -0.35, mz, 0x8f8b82)); // foundation plinth
    col.add('prop', box(mw, mH, md, mx, 0.16, mz, stucco)); // crisp cream-white stucco shell
    // Horizontal architectural belt-course trim between 1F and 2F + top frieze cornice
    col.add('prop', box(mw + 0.24, 0.20, md + 0.24, mx, 3.62, mz, trimCol));
    col.add('prop', box(mw + 0.32, 0.22, md + 0.32, mx, mH + 0.02, mz, trimCol));
    // Dark charcoal 4-slope hip roof with overhanging white eaves
    const mainRoof = hipRoof(mw, md, 2.35, 0.55, roofCol);
    mainRoof.translate(mx, mH + 0.18, mz);
    col.add('prop', mainRoof);

    // 2. Recessed Central Arched Entry Portico projecting from 2-story main wing
    const portW = 2.95, portH = 3.72, portD = 1.05;
    const pz = mz + md / 2 + portD / 2 - 0.1;
    // Left & right stucco pilasters framing arched entry
    for (const ps of [-1, 1]) {
      col.add('prop', box(0.68, portH, portD, mx + ps * (portW / 2 - 0.34), 0.16, pz, stucco));
      col.add('prop', box(0.76, 0.22, portD + 0.10, mx + ps * (portW / 2 - 0.34), 0.16, pz, trimCol)); // pilaster base
      col.add('prop', box(0.78, 0.16, portD + 0.12, mx + ps * (portW / 2 - 0.34), portH + 0.06, pz, trimCol));
    }
    // Portico entablature lintel & arched top soffit
    col.add('prop', box(portW + 0.16, 0.68, portD + 0.08, mx, 3.22, pz, stucco));
    col.add('prop', box(portW + 0.32, 0.18, portD + 0.22, mx, 3.84, pz, trimCol));
    // Warm golden vestibule interior alcove & arched black-framed 6-pane glass French front door
    col.add('emit', box(1.56, 2.65, 0.08, mx, 0.24, mz + md / 2 + 0.06, 0xffd89c));
    col.add('propMetal', box(1.26, 2.48, 0.10, mx, 0.20, mz + md / 2 + 0.14, 0x161a20));
    col.add('f_glass', box(1.10, 2.30, 0.08, mx, 0.28, mz + md / 2 + 0.16, 0x26323e));
    // Door grid mullions (2x3 French glass panes)
    col.add('propMetal', box(0.05, 2.30, 0.10, mx, 0.28, mz + md / 2 + 0.18, 0x161a20));
    col.add('propMetal', box(1.10, 0.05, 0.10, mx, 1.04, mz + md / 2 + 0.18, 0x161a20));
    col.add('propMetal', box(1.10, 0.05, 0.10, mx, 1.82, mz + md / 2 + 0.18, 0x161a20));
    // Warm stone entry threshold step
    col.add('prop', box(portW + 0.1, 0.14, portD + 0.35, mx, 0.16, pz + 0.12, 0xd8d2c6));
    // Twin warm glowing lantern sconces flanking the arched entry columns!
    addWallSconce(col, mx - (portW / 2 - 0.34), 2.36, pz + portD / 2);
    addWallSconce(col, mx + (portW / 2 - 0.34), 2.36, pz + portD / 2);

    // 3. Ground-floor arched windows flanking the entry portico + upper-floor shuttered windows
    const frontZ = mz + md / 2;
    addEstateWindow(col, mx - 2.75, 0.88, frontZ, 1.75, 2.05, { arched: true, trimCol });
    addEstateWindow(col, mx + 2.75, 0.88, frontZ, 1.75, 2.05, { arched: true, trimCol });
    // Upper floor: 2 outer shuttered tall windows + 1 centered window above portico
    addEstateWindow(col, mx - 2.75, 4.32, frontZ, 1.05, 1.78, { shutters: true, trimCol, shutterCol: 0xebe6db });
    addEstateWindow(col, mx, 4.46, frontZ, 0.96, 1.52, { shutters: false, trimCol });
    addEstateWindow(col, mx + 2.75, 4.32, frontZ, 1.05, 1.78, { shutters: true, trimCol, shutterCol: 0xebe6db });
    // Back & side windows for full 360-degree realism
    addEstateWindow(col, mx - 2.2, 4.32, mz - md / 2 - 0.14, 1.2, 1.6, { trimCol });
    addEstateWindow(col, mx + 2.2, 4.32, mz - md / 2 - 0.14, 1.2, 1.6, { trimCol });

    // 4. Projecting Front-Gabled 2-Car Garage Wing (left side in default layout, projecting +2.35m forward!)
    const gw = 6.1, gd = 7.4, gH = 3.25;
    const gx = -mirror * 4.55;
    const gz = mz + 2.35;
    const gFrontZ = gz + gd / 2;
    col.add('prop', box(gw + 0.3, 0.5, gd + 0.3, gx, -0.35, gz, 0x8f8b82));
    col.add('prop', box(gw, gH, gd, gx, 0.16, gz, stucco));
    // Crisp front-facing triangular gable roof (ridge along local Z -> rotate gable by 90 deg!)
    const gRoofH = 2.55;
    const [gSlopes, gEnds] = gable(gd, gw, gRoofH, 0.42, roofCol, stucco);
    gSlopes.rotateY(Math.PI / 2);
    gEnds.rotateY(Math.PI / 2);
    gSlopes.translate(gx, gH + 0.16, gz);
    gEnds.translate(gx, gH + 0.16, gz);
    col.add('prop', gSlopes);
    col.add('prop', gEnds);
    // White fascia gable trim + centered vertical gable attic window!
    addEstateWindow(col, gx, gH + 0.62, gFrontZ, 0.84, 1.18, { trimCol });
    // Recessed matte charcoal 2-car sectional garage door + horizontal panel ribs
    col.add('prop', box(5.05, 2.52, 0.14, gx, 0.18, gFrontZ + 0.02, trimCol));
    col.add('propMetal', box(4.78, 2.36, 0.10, gx, 0.18, gFrontZ + 0.07, garageDoorCol));
    for (let k = 1; k <= 3; k++) {
      col.add('propMetal', box(4.72, 0.035, 0.12, gx, 0.18 + k * 0.58, gFrontZ + 0.09, 0x2b313a));
    }
    // Corner stucco pilasters & twin warm golden garage wall sconces!
    for (const gs of [-1, 1]) {
      col.add('prop', box(0.62, 1.38, 0.18, gx + gs * (gw / 2 - 0.31), 0.16, gFrontZ + 0.04, trimCol));
      addWallSconce(col, gx + gs * (gw / 2 - 0.31), 2.15, gFrontZ);
    }

    // 5. Realistic Concrete Driveway + Stepping-Stone Paver Walkway + Sculpted Boxwoods + Cedar Privacy Fences!
    col.add('conc', flat(gx - 2.65, gFrontZ + 0.04, gx + 2.65, gFrontZ + 5.8, 0.215, (x, z) => [x / 3.5, z / 3.5], 0xd4d0c8));
    // Architectural stepping-stone horizontal concrete pavers from front entry to curb with green lawn strips between!
    for (let p = 0; p < 6; p++) {
      const spz = pz + portD / 2 + 0.72 + p * 1.16;
      col.add('conc', flat(mx - 1.12, spz, mx + 1.12, spz + 0.78, 0.218, (x, z) => [x / 2, z / 2], 0xdad5cc));
    }
    // Connecting horizontal paver strip to driveway
    col.add('conc', flat(Math.min(gx, mx), gFrontZ + 4.4, Math.max(gx, mx), gFrontZ + 5.2, 0.216, (x, z) => [x / 2, z / 2], 0xdad5cc));
    // Foundation mulch bed + sculpted conical boxwood hedges flanking ground-floor windows!
    col.add('prop', box(mw + 0.3, 0.12, 0.9, mx, 0.16, frontZ + 0.48, 0x4b3b2c));
    addConicalBoxwood(col, mx - 3.95, 0.26, frontZ + 0.52, 0.44, 1.28);
    addConicalBoxwood(col, mx - 1.65, 0.26, frontZ + 0.52, 0.40, 1.15);
    addConicalBoxwood(col, mx + 1.65, 0.26, frontZ + 0.52, 0.40, 1.15);
    addConicalBoxwood(col, mx + 3.95, 0.26, frontZ + 0.52, 0.44, 1.28);
    // Warm cedar vertical-board side privacy fences (matching reference photo!)
    const leftFenceX = Math.min(gx - gw / 2, mx - mw / 2) - 1.15;
    const rightFenceX = Math.max(gx + gw / 2, mx + mw / 2) + 1.15;
    col.add('wood', box(2.3, 1.75, 0.12, leftFenceX, 0.16, mz + 1.6, 0x9b6b3e));
    col.add('wood', box(2.3, 1.75, 0.12, rightFenceX, 0.16, mz + 1.6, 0x9b6b3e));
    col.add('wood', box(2.35, 0.08, 0.16, leftFenceX, 1.90, mz + 1.6, 0x875a30));
    col.add('wood', box(2.35, 0.08, 0.16, rightFenceX, 1.90, mz + 1.6, 0x875a30));

    doorX = mx;
    doorZ = pz + portD / 2 + 0.5;
    colMinX = Math.min(gx - gw / 2, mx - mw / 2) - 0.2;
    colMaxX = Math.max(gx + gw / 2, mx + mw / 2) + 0.2;
    colD = md + 2.6;
    colH = mH + 2.6;
    mapColHex = '#e6e0d4';
  } else if (archetype === 'mediterranean_villa') {
    // === MEDITERRANEAN TERRACOTTA VILLA ===
    const stucco = r.pick([0xeedbc0, 0xe8d0ae, 0xf2e4cc]);
    const terraRoof = r.pick([0x9e4328, 0xa84c2e, 0x8e3a24]);
    const mw = 11.2, md = 9.4, mH = 6.4;
    col.add('prop', box(mw + 0.4, 0.55, md + 0.4, 0, -0.35, 0, 0x91836e));
    col.add('prop', box(mw, mH, md, 0, 0.16, 0, stucco));
    const mRoof = hipRoof(mw, md, 2.5, 0.65, terraRoof);
    mRoof.translate(0, mH + 0.16, 0);
    col.add('prop', mRoof);
    // Front arched loggia porch with timber pergola rafters + terracotta roof overhang
    const fz = md / 2;
    col.add('prop', box(5.4, 0.24, 2.2, 0, 0.16, fz + 1.1, 0xcab99c));
    for (const sx of [-2.4, -0.9, 0.9, 2.4]) col.add('prop', cyl(0.18, 0.22, 3.1, sx, 0.36, fz + 1.95, 0xe6d6bc, 8));
    col.add('wood', box(5.8, 0.22, 0.24, 0, 3.42, fz + 1.95, 0x6b4428));
    const pRoof = hipRoof(5.6, 2.3, 0.95, 0.35, terraRoof);
    pRoof.translate(0, 3.55, fz + 1.15);
    col.add('prop', pRoof);
    // Warm arched mahogany front door + lanterns + arched bronze windows
    col.add('wood', box(1.32, 2.45, 0.12, 0, 0.38, fz + 0.06, 0x5c331c));
    addWallSconce(col, -1.15, 2.15, fz);
    addWallSconce(col, 1.15, 2.15, fz);
    addEstateWindow(col, -3.7, 0.95, fz, 1.7, 1.95, { arched: true, trimCol: 0xdec8a8, frameCol: 0x3b2c22 });
    addEstateWindow(col, 3.7, 0.95, fz, 1.7, 1.95, { arched: true, trimCol: 0xdec8a8, frameCol: 0x3b2c22 });
    addEstateWindow(col, -3.5, 4.15, fz, 1.25, 1.65, { arched: true, trimCol: 0xdec8a8, frameCol: 0x3b2c22 });
    addEstateWindow(col, 3.5, 4.15, fz, 1.25, 1.65, { arched: true, trimCol: 0xdec8a8, frameCol: 0x3b2c22 });
    // Center 2F French doors + wrought-iron Juliet balcony
    addEstateWindow(col, 0, 4.05, fz, 1.55, 2.0, { arched: true, trimCol: 0xdec8a8, frameCol: 0x3b2c22 });
    col.add('propMetal', box(1.9, 0.85, 0.35, 0, 4.0, fz + 0.24, 0x20242a));
    // Side garage + paver driveway + cypress cones
    const gx = mw / 2 + 2.4;
    col.add('prop', box(4.8, 3.25, 6.8, gx, 0.16, -0.4, stucco));
    const gRoof = hipRoof(4.8, 6.8, 1.55, 0.45, terraRoof);
    gRoof.translate(gx, 3.41, -0.4);
    col.add('prop', gRoof);
    col.add('wood', box(3.8, 2.35, 0.12, gx, 0.18, 3.04, 0x623b22));
    col.add('conc', flat(gx - 2.1, 3.1, gx + 2.1, fz + 6.2, 0.215, (x, z) => [x / 3, z / 3], 0xd2c4aa));
    col.add('conc', flat(-1.2, fz + 2.1, 1.2, fz + 6.2, 0.215, (x, z) => [x / 2, z / 2], 0xd2c4aa));
    addConicalBoxwood(col, -5.8, 0.20, fz + 0.8, 0.55, 3.2); // Italian cypress accent
    addConicalBoxwood(col, 5.4, 0.20, fz + 0.8, 0.52, 2.8);
    doorX = 0; doorZ = fz + 2.4;
    colMinX = -mw / 2 - 0.2; colMaxX = gx + 2.5; colD = md + 2.2; colH = mH + 2.6;
    mapColHex = '#c88c68';
  } else if (archetype === 'craftsman_bungalow') {
    // === COASTAL CRAFTSMAN BUNGALOW ===
    const siding = r.pick([0x7a8d7e, 0x6c8094, 0xd4c7b4, 0x8d8274]);
    const trimCol = 0xf4f1ea;
    const roofCol = r.pick([0x363b42, 0x4a3d34, 0x2f353d]);
    const mw = 11.4, md = 9.6, mH = 4.6;
    col.add('prop', box(mw + 0.4, 0.55, md + 0.4, 0, -0.35, 0, 0x7d7a74));
    col.add('prop', box(mw, mH, md, 0, 0.16, 0, siding));
    // Stacked stone wainscot band along lower facade
    col.add('prop', box(mw + 0.16, 1.12, md + 0.16, 0, 0.16, 0, 0x8b847a));
    // Broad gable roof + centered front craftsman dormer!
    const rh = 3.2;
    const [slopes, ends] = gable(mw, md, rh, 0.65, roofCol, siding);
    slopes.translate(0, mH + 0.16, 0);
    ends.translate(0, mH + 0.16, 0);
    col.add('prop', slopes);
    col.add('prop', ends);
    // Front dormer gable
    col.add('prop', box(3.4, 2.1, 2.8, 0, mH + 0.35, md * 0.28, siding));
    const [dSl, dEn] = gable(2.8, 3.4, 1.15, 0.3, roofCol, siding);
    dSl.rotateY(Math.PI / 2); dEn.rotateY(Math.PI / 2);
    dSl.translate(0, mH + 2.45, md * 0.28); dEn.translate(0, mH + 2.45, md * 0.28);
    col.add('prop', dSl); col.add('prop', dEn);
    addEstateWindow(col, 0, mH + 0.72, md * 0.28 + 1.4, 1.45, 1.25, { trimCol, frameCol: 0x262c32 });
    // Deep covered Craftsman front porch with stone piers + tapered white columns + railing
    const fz = md / 2;
    col.add('wood', box(9.4, 0.28, 2.6, 0, 0.16, fz + 1.3, 0x7d5838));
    const pRoof = hipRoof(9.6, 2.7, 0.95, 0.35, roofCol);
    pRoof.translate(0, 3.25, fz + 1.35);
    col.add('prop', pRoof);
    for (const sx of [-4.2, -1.6, 1.6, 4.2]) {
      col.add('prop', box(0.62, 1.18, 0.62, sx, 0.42, fz + 2.3, 0x888177)); // stone pier
      col.add('prop', box(0.32, 1.65, 0.32, sx, 1.60, fz + 2.3, trimCol)); // tapered column
    }
    for (const rx of [-2.9, 2.9]) col.add('prop', box(2.1, 0.82, 0.10, rx, 0.56, fz + 2.3, trimCol));
    // Craftsman front door & flanking windows
    col.add('wood', box(1.18, 2.32, 0.12, 0, 0.44, fz + 0.06, 0x6a3c22));
    addWallSconce(col, -1.0, 2.15, fz);
    addWallSconce(col, 1.0, 2.15, fz);
    addEstateWindow(col, -3.2, 1.1, fz, 1.85, 1.65, { trimCol, frameCol: 0x242a30 });
    addEstateWindow(col, 3.2, 1.1, fz, 1.85, 1.65, { trimCol, frameCol: 0x242a30 });
    // Side garage + stone wainscot + driveway
    const gx = mw / 2 + 2.45;
    col.add('prop', box(4.9, 3.2, 6.8, gx, 0.16, -0.3, siding));
    col.add('prop', box(4.98, 1.05, 6.88, gx, 0.16, -0.3, 0x8b847a));
    const [gSl, gEn] = gable(6.8, 4.9, 1.6, 0.35, roofCol, siding);
    gSl.rotateY(Math.PI / 2); gEn.rotateY(Math.PI / 2);
    gSl.translate(gx, 3.36, -0.3); gEn.translate(gx, 3.36, -0.3);
    col.add('prop', gSl); col.add('prop', gEn);
    col.add('prop', box(3.9, 2.3, 0.12, gx, 0.18, 3.14, 0xeae6de));
    col.add('conc', flat(gx - 2.1, 3.2, gx + 2.1, fz + 6.4, 0.215, (x, z) => [x / 3, z / 3], 0xc9c6be));
    col.add('conc', flat(-1.1, fz + 2.6, 1.1, fz + 6.4, 0.215, (x, z) => [x / 2, z / 2], 0xc9c6be));
    addConicalBoxwood(col, -5.0, 0.20, fz + 1.8, 0.55, 1.1);
    addConicalBoxwood(col, 5.0, 0.20, fz + 1.8, 0.55, 1.1);
    doorX = 0; doorZ = fz + 2.7;
    colMinX = -mw / 2 - 0.2; colMaxX = gx + 2.6; colD = md + 2.8; colH = mH + rh + 0.5;
    mapColHex = '#8d887e';
  } else {
    // === MID-CENTURY MODERN SPLIT-LEVEL ===
    const stucco = r.pick([0xf0ece3, 0xe8e5dc, 0xdde0e2]);
    const cedar = 0x9c683d;
    const charcoal = 0x242a32;
    const mw = 10.6, md = 9.0;
    col.add('prop', box(mw + 0.4, 0.5, md + 0.4, 1.2, -0.35, 0, 0x7e7d78));
    // Lower wing (left-center) + cantilevered upper studio box (right-center)
    col.add('prop', box(7.8, 3.4, md, -1.6, 0.16, 0.3, stucco));
    col.add('prop', box(6.6, 6.4, md - 0.6, 3.2, 0.16, -0.2, stucco));
    // Crisp flat cantilevered roof eaves with warm cedar underside soffits!
    col.add('propMetal', box(8.8, 0.28, md + 1.4, -1.6, 3.56, 0.3, charcoal));
    col.add('wood', box(8.6, 0.10, md + 1.2, -1.6, 3.46, 0.3, cedar));
    col.add('propMetal', box(7.8, 0.32, md + 0.8, 3.2, 6.56, -0.2, charcoal));
    col.add('wood', box(7.6, 0.12, md + 0.6, 3.2, 6.44, -0.2, cedar));
    // Vertical architectural stacked-stone feature chimney wall
    col.add('prop', box(1.55, 7.6, 1.2, -0.2, 0.16, md / 2 + 0.2, 0x867d70));
    // Broad ribbon floor-to-ceiling glass + warm cedar slat accents
    const fz = md / 2;
    addEstateWindow(col, 3.3, 0.72, fz - 0.5, 4.4, 2.45, { trimCol: charcoal, frameCol: charcoal });
    addEstateWindow(col, 3.3, 3.92, fz - 0.5, 4.6, 2.05, { trimCol: charcoal, frameCol: charcoal });
    // Recessed warm-cedar modern entry + vertical glass pivot door
    col.add('wood', box(2.4, 3.1, 0.14, 1.15, 0.20, fz - 0.46, cedar));
    col.add('propMetal', box(1.25, 2.55, 0.12, 1.15, 0.20, fz - 0.38, charcoal));
    addWallSconce(col, 0.25, 2.18, fz - 0.36);
    addWallSconce(col, 2.05, 2.18, fz - 0.36);
    // Integrated modern dark-bronze garage on left
    const gx = -3.2;
    col.add('propMetal', box(4.5, 2.38, 0.12, gx, 0.18, fz + 0.32, 0x1e242c));
    col.add('wood', box(4.6, 0.24, 0.14, gx, 2.56, fz + 0.32, cedar));
    col.add('conc', flat(gx - 2.3, fz + 0.35, gx + 2.3, fz + 6.4, 0.215, (x, z) => [x / 3, z / 3], 0xd0cec8));
    for (let p = 0; p < 5; p++) {
      col.add('conc', flat(0.2, fz + 0.6 + p * 1.15, 2.2, fz + 1.38 + p * 1.15, 0.218, (x, z) => [x / 2, z / 2], 0xd8d5ce));
    }
    addConicalBoxwood(col, 5.8, 0.20, fz + 0.4, 0.45, 1.15);
    addConicalBoxwood(col, -5.8, 0.20, fz + 0.8, 0.45, 1.15);
    doorX = 1.15; doorZ = fz + 0.5;
    colMinX = -5.6; colMaxX = 6.6; colD = md + 1.2; colH = 7.4;
    mapColHex = '#c8cbc8';
  }

  // Optional backyard swimming pool
  if (r.chance(0.22)) {
    col.add('prop', box(7.6, 0.16, 4.4, 0, 0.18, -colD / 2 - 4.4, 0xded8cc));
    col.add('pool', flat(-3.4, -colD / 2 - 6.2, 3.4, -colD / 2 - 2.6, 0.35, () => [0, 0]));
  }
  if (y0 !== 0) {
    for (const it of col.items) it[1].translate(0, y0, 0);
  }
  col.flush(c.b, lotCx, hz, yaw, c.chunk(lotCx, hz));
  c.doors.push({ x: lotCx + s * doorX, z: hz + s * doorZ, yaw, name: 'FAMILY HOME', kind: 'house' });

  // World-space bounding collider
  const wx0 = lotCx + s * colMinX;
  const wx1 = lotCx + s * colMaxX;
  c.world.addBox(Math.min(wx0, wx1), Math.max(wx0, wx1), hz - colD / 2 - 0.2, hz + colD / 2 + 0.2, y0 + colH);
  pushRect(c, lotCx, hz, Math.abs(colMaxX - colMinX), colD, mapColHex);

  // Mature backyard & corner street shade trees
  if (r.chance(0.75)) addTree(c, lotCx + r.range(-5.5, 5.5), hz - dirZ * (colD / 2 + 6.5), r.pick([0, 1, 3]), 0.96);
  if (r.chance(0.48)) addTree(c, lotX0 + r.range(1.6, 3.2), lotZFront - dirZ * r.range(1.8, 3.5), r.pick([0, 1, 3]), 0.82);
  void lotX1;
}

// ------------------------------------------------------------ industrial
export function addWarehouse(c: BCtx, cx: number, cz: number, w: number, d: number, faces: number) {
  const r = c.rng;
  const floors = r.int(2, 3);
  const H = floors * FLOOR_H;
  const ch = c.chunk(cx, cz);
  c.b.add('f_industrial', walls(w, H, d, cx, 0, cz, r.pick(TINTS.industrial), [r.range(0, 1), r.range(0, 1), r.range(0, 1), r.range(0, 1)]), ch);
  const ridgeX = w >= d;
  const rh = 2.4;
  const [sl, en] = ridgeX ? gable(w, d, rh, 0.3, 0x7f8a92, 0x9aa5ab) : gable(d, w, rh, 0.3, 0x7f8a92, 0x9aa5ab);
  if (!ridgeX) { sl.rotateY(Math.PI / 2); en.rotateY(Math.PI / 2); }
  sl.translate(cx, H, cz); en.translate(cx, H, cz);
  c.b.add('propMetal', sl, ch); c.b.add('prop', en, ch);
  // roller doors on faces toward the street
  for (let f = 0; f < 4; f++) {
    if (!(faces & [1, 2, 4, 8][f])) continue;
    const fi = faceInfo(cx, cz, w, d, f);
    const col = new Collector();
    const n = Math.max(1, Math.floor(fi.len / 12));
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 11;
      col.add('prop', box(5, 4.4, 0.25, x, 0.16, 0.12, 0x6e757b));
      for (let k = 0; k < 8; k++) col.add('prop', box(4.8, 0.05, 0.28, x, 0.5 + k * 0.5, 0.14, 0x8b9399));
      col.add('prop', box(5.6, 0.3, 0.3, x, 4.5, 0.12, 0xf1c40f));
    }
    col.flush(c.b, fi.px, fi.pz, fi.yaw, ch);
  }
  c.world.addBox(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, H + rh);
  pushRect(c, cx, cz, w, d, '#6a7075');
}

export function addContainers(c: BCtx, x0: number, z0: number, cols: number, rows: number, maxLevels: number) {
  const r = c.rng;
  const ch = c.chunk(x0, z0);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const lv = r.int(1, maxLevels);
      const x = x0 + i * 2.9, z = z0 + j * 12.4;
      for (let l = 0; l < lv; l++) {
        const col = r.pick(CONTAINERS);
        c.b.add('prop', box(2.45, 2.55, 12, x, l * 2.6 + 0.16, z, col), ch);
        c.b.add('prop', box(2.3, 2.3, 0.05, x, l * 2.6 + 0.28, z + 6.02, 0x222222), ch);
        for (let k = 0; k < 6; k++) c.b.add('prop', box(2.5, 2.4, 0.08, x, l * 2.6 + 0.2, z - 5 + k * 2, new THREE.Color(col).multiplyScalar(0.85).getHex()), ch);
      }
      c.world.addBox(x - 1.25, x + 1.25, z - 6, z + 6, lv * 2.6 + 0.2);
    }
  c.mapRects.push({ x0: x0 - 1.5, z0: z0 - 6, x1: x0 + cols * 2.9, z1: z0 + rows * 12.4 - 6, c: '#7a6f8a' });
}

export function addCrane(c: BCtx, x: number, z: number) {
  const ch = c.chunk(x, z);
  const col = 0xd35400;
  const legs: [number, number][] = [[-9, -6], [9, -6], [-9, 6], [9, 6]];
  for (const [lx, lz] of legs) c.b.add('propMetal', box(1.2, 32, 1.2, x + lx, 0, z + lz, col), ch);
  c.b.add('propMetal', box(20, 1.6, 14, x, 31, z, col), ch);
  c.b.add('propMetal', box(3, 2.5, 90, x, 32.6, z + 20, 0xe67e22), ch);
  c.b.add('propMetal', box(4.5, 3.5, 4.5, x + 4, 30, z - 4, 0x34495e), ch);
  c.b.add('prop', box(0.15, 14, 0.15, x, 18.5, z + 40, 0x222222), ch);
  c.b.add('propMetal', box(3.2, 1.2, 4, x, 17.5, z + 40, 0x444444), ch);
  c.b.add('red', sph(0.4, x, 36, z + 64, 0xff2a2a), ch);
  for (const [lx, lz] of legs) c.world.addCircle(x + lx, z + lz, 0.9, 32, 'crane');
}

export function addSilos(c: BCtx, x: number, z: number, n: number) {
  const ch = c.chunk(x, z);
  for (let i = 0; i < n; i++) {
    const sx = x + i * 10;
    c.b.add('propMetal', cyl(4, 4, 18, sx, 0, z, 0xb8c0c6, 14), ch);
    c.b.add('propMetal', cone(4.1, 3, sx, 18, z, 0x8f99a0, 14), ch);
    c.b.add('prop', box(0.5, 18, 0.1, sx, 0, z + 4.1, 0x444444), ch);
    c.world.addCircle(sx, z, 4.1, 21, 'silo');
  }
  c.mapRects.push({ x0: x - 4, z0: z - 4, x1: x + n * 10, z1: z + 4, c: '#9aa0a5' });
}

// ------------------------------------------------------------ specials
export function addBank(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  const W = 62, D = 34;
  const cx = bx, cz = bz - 42 + D / 2;
  const front = cz + D / 2;
  c.b.add('f_stone', walls(W, 5 * FLOOR_H, D, cx, 0, cz, 0xf3ead8, [0, 0.25, 0.5, 0.75]), ch);
  c.b.add('prop', box(W + 1.2, 1, D + 1.2, cx, 5 * FLOOR_H, cz, 0xd5ccb8), ch);
  roofStuff(c, cx, cz, W, D, 5 * FLOOR_H + 1, 'big');
  const colH = 11;
  for (let i = 0; i < 8; i++) {
    const x = cx - 24.5 + i * 7;
    c.b.add('prop', cyl(0.9, 1.0, colH, x, 0.3, front + 4.5, 0xf2eee2, 12), ch);
    c.b.add('prop', box(2.4, 0.5, 2.4, x, colH + 0.3, front + 4.5, 0xe5ded0), ch);
    c.b.add('prop', box(2.4, 0.5, 2.4, x, 0.16, front + 4.5, 0xe5ded0), ch);
    c.world.addCircle(x, front + 4.5, 1.0, colH, 'column');
  }
  c.b.add('prop', box(60, 1.8, 11, cx, colH + 0.8, front + 3.5, 0xe9e2d2), ch);
  const [sl, en] = gable(60, 11, 4.2, 0.4, 0xd8cfbd, 0xe9e2d2);
  sl.translate(cx, colH + 2.6, front + 3.5); en.translate(cx, colH + 2.6, front + 3.5);
  c.b.add('prop', sl, ch); c.b.add('prop', en, ch);
  for (let s = 0; s < 4; s++) c.b.add('prop', box(58 - s * 2, 0.3, 12 - s * 0.6, cx, s * 0.3, front + 3 + s * 0.4, 0xd9d2c2), ch);
  // doors
  c.b.add('prop', box(6.4, 6.6, 0.4, cx, 0.8, front + 0.1, 0x3a2e1e), ch);
  c.b.add('prop', box(5.6, 6.0, 0.45, cx, 1.0, front + 0.12, 0x1c2430), ch);
  c.b.add('prop', box(0.12, 6.0, 0.5, cx, 1.0, front + 0.14, 0xd4af37), ch);
  c.b.add('sign', sign(12, 2.8, cx, colH + 1.0, front + 9.1, 0, signUV('BANK')), ch);
  c.world.addBox(cx - W / 2, cx + W / 2, cz - D / 2, front + 0.2, 5 * FLOOR_H + 2);
  c.world.addBox(cx - 30, cx + 30, front + 0.2, front + 10, 0.9, 'steps');
  pushRect(c, cx, cz, W, D, '#c8bfa8');
  c.places.bank = { x: cx, z: front + 12.5 };
  c.doors.push({ x: cx, z: front + 11.4, yaw: 0, name: 'BANK', kind: 'bank' });
  // fountain
  const fz = bz + 22;
  c.b.add('prop', cyl(5.6, 5.8, 0.9, bx, 0.17, fz, 0xbdb7aa, 24), ch);
  c.b.add('water', cyl(5.0, 5.0, 0.05, bx, 0.92, fz, 0x3f8fb0, 24), ch);
  c.b.add('prop', cyl(0.6, 0.9, 2.5, bx, 0.9, fz, 0xcfc9bc, 12), ch);
  c.b.add('prop', cyl(2.0, 1.2, 0.4, bx, 3.0, fz, 0xcfc9bc, 14), ch);
  c.world.addCircle(bx, fz, 5.8, 1.2, 'fountain');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    c.b.add('prop', box(1.8, 0.5, 0.5, bx + Math.cos(a) * 9, 0.17, fz + Math.sin(a) * 9, 0x6b4a2a, -a + Math.PI / 2), ch);
  }
  for (const [tx, tz] of [[-34, 6], [34, 6], [-34, 36], [34, 36], [-20, 38], [20, 38]]) addTree(c, bx + tx, bz + tz, 0);
  c.collect.push({ x: bx + 12, z: bz + 40 });
}

export function addBigBlock(c: BCtx, cx: number, cz: number, w: number, d: number, floors: number, style: FacadeStyle, name: string, face: number, heli = false) {
  const r = addBuilding(c, { cx, cz, w, d, floors, style, store: true, faces: 1 << face, sign: name, heli, roof: 'big', tint: style === 'office' ? 0xf5f5f2 : undefined });
  return r;
}

export function addHospital(c: BCtx, bx: number, bz: number) {
  const cx = bx, cz = bz - 8;
  const r = addBuilding(c, { cx, cz, w: 70, d: 42, floors: 6, style: 'office', tint: 0xf6f8fa, store: false, faces: 1, sign: 'HOSPITAL', heli: true, roof: 'big' });
  const ch = c.chunk(cx, cz);
  const frontZ = cz + r.d / 2;
  // Clean glazed medical atrium entrance canopy + single coherent HOSPITAL sign (no mismatched street shops)
  c.b.add('glass', box(12.4, 3.6, 0.25, cx, 0.16, frontZ + 0.18, 0x9ac2d8), ch);
  c.b.add('propMetal', box(12.8, 0.24, 0.32, cx, 3.76, frontZ + 0.22, 0xd4dbe2), ch);
  c.b.add('prop', box(14.5, 0.45, 7.6, cx, 4.1, frontZ + 3.8, 0xd93832), ch);
  c.b.add('sign', sign(8.2, 1.45, cx, 4.95, frontZ + 7.65, 0, signUV('HOSPITAL')), ch);
  for (const sx of [-6.2, 6.2]) c.b.add('prop', box(0.36, 4.1, 0.36, cx + sx, 0.16, frontZ + 7.2, 0xe8edf2), ch);
  // Crisp red cross emblem on main facade
  c.b.add('prop', box(1.5, 4.8, 0.28, cx - 26, 13.5, frontZ + 0.2, 0xd62828), ch);
  c.b.add('prop', box(4.8, 1.5, 0.28, cx - 26, 15.15, frontZ + 0.2, 0xd62828), ch);
  c.places.hospital = { x: bx, z: bz + 44.5 };
  for (const [tx, tz] of [[-38, 36], [38, 36], [-20, 38], [20, 38]]) addTree(c, bx + tx, bz + tz, 0);
  c.b.add('prop', box(9, 0.03, 4, bx + 25, 0.20, bz + 30, 0x444444), ch);
}
export function addPolice(c: BCtx, bx: number, bz: number) {
  const cx = bx, cz = bz - 14;
  const r = addBuilding(c, { cx, cz, w: 56, d: 28, floors: 4, style: 'stone', tint: 0xc8d2de, store: false, faces: 1, sign: 'POLICE', roof: 'big' });
  const ch = c.chunk(cx, cz);
  const frontZ = cz + r.d / 2;
  c.b.add('glass', box(8.6, 3.4, 0.24, cx, 0.16, frontZ + 0.18, 0x6e8da8), ch);
  c.b.add('prop', box(11.0, 0.4, 4.2, cx, 3.65, frontZ + 2.1, 0x263f6e), ch);
  c.b.add('sign', sign(7.4, 1.35, cx, 4.45, frontZ + 4.25, 0, signUV('POLICE')), ch);
  for (const sx of [-4.8, 4.8]) c.b.add('prop', box(0.32, 3.65, 0.32, cx + sx, 0.16, frontZ + 3.9, 0xd4dbe2), ch);
  c.b.add('prop', box(0.25, 14, 0.25, cx + 30, 0.16, frontZ + 6, 0xdddddd), ch);
  c.b.add('prop', box(4, 2.4, 0.06, cx + 32, 11.4, frontZ + 6, 0x3355aa), ch);
  c.b.add('prop', box(r.w, 0.03, 20, cx, 0.195, bz + 28, 0x45464a), ch);
  for (let i = 0; i < 6; i++) c.b.add('prop', box(0.14, 0.025, 5, cx - 25 + i * 10, 0.228, bz + 30, 0xf2f2f2), ch);
  c.places.police = { x: bx, z: bz + 22 };
}
export function addGas(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  addBuilding(c, { cx: bx, cz: bz - 32, w: 24.5, d: 10.5, floors: 1, style: 'brick', store: true, faces: 1, sign: 'GAS', roof: 'small' });
  c.b.add('prop', box(28, 0.7, 16, bx, 5.4, bz + 4, 0xe8e8e8), ch);
  c.b.add('prop', box(28.2, 0.4, 16.2, bx, 5.2, bz + 4, 0xc0392b), ch);
  for (const [px, pz] of [[-12, -2], [12, -2], [-12, 10], [12, 10]]) {
    c.b.add('prop', box(0.7, 5.4, 0.7, bx + px, 0.16, bz + pz, 0xdddddd), ch);
    c.world.addCircle(bx + px, bz + pz, 0.5, 6, 'pillar');
  }
  for (const px of [-6, 6]) for (const pz of [1, 7]) {
    c.b.add('prop', box(0.9, 1.6, 0.6, bx + px, 0.4, bz + pz, 0xc0392b), ch);
    c.b.add('prop', box(0.7, 0.4, 0.62, bx + px, 1.3, bz + pz, 0x2c3e50), ch);
    c.b.add('prop', box(2.4, 0.2, 1.6, bx + px, 0.16, bz + pz, 0x8a8a86), ch);
    c.world.addBox(bx + px - 0.5, bx + px + 0.5, bz + pz - 0.4, bz + pz + 0.4, 1.7);
  }
  c.b.add('propMetal', box(0.4, 11, 0.4, bx - 18, 0, bz + 30, 0x555a60), ch);
  c.b.add('sign', sign(5, 2.5, bx - 18, 11.5, bz + 30.25, 0, signUV('GAS')), ch);
  c.world.addCircle(bx - 18, bz + 30, 0.4, 12, 'pole');
  c.props.push({ kind: 'xbarrel', x: bx + 17, z: bz - 20 }, { kind: 'xbarrel', x: bx + 18.3, z: bz - 20.5 });
}
export function addPaySpray(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  const cz = bz + 33;
  const r = addBuilding(c, { cx: bx, cz, w: 38.5, d: 17.5, floors: 2, style: 'industrial', tint: 0xf2e8c0, faces: 4, roof: 'big' });
  const front = cz - r.d / 2;
  c.b.add('prop', box(13, 7, 0.5, bx, 0.16, front - 0.15, 0x222428), ch);
  c.b.add('prop', box(12, 6.4, 0.3, bx, 0.3, front - 0.4, 0xc9a227), ch);
  for (let k = 0; k < 12; k++) c.b.add('prop', box(12, 0.06, 0.32, bx, 0.5 + k * 0.5, front - 0.42, 0x8a6f12), ch);
  c.b.add('sign', sign(10, 2.5, bx, 8.4, front - 0.6, Math.PI, signUV('PAY N SPRAY')), ch);
  c.b.add('prop', box(40, 0.03, 24, bx, 0.20, bz + 5, 0x4a4b4e), ch);
  c.places.payspray = { x: bx, z: front - 7, r: 7 };
}
export function addGunShop(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  const r = addBuilding(c, { cx: bx, cz: bz - 42 + 8.75, w: 31.5, d: 17.5, floors: 2, style: 'brick', tint: 0xb89080, store: true, faces: 4, sign: 'AMMO', roof: 'small' });
  c.places.gunshop = { x: bx, z: bz - 44.5 };
  c.b.add('prop', box(2.4, 0.04, 2.4, bx, 0.20, bz - 44.5, 0xc0392b), ch);
  void r;
}

/**
 * Handcrafted 4-level open-air Downtown Multi-Deck Parking Garage Building (`SAN NOVA PARKING GARAGE`):
 * Layered concrete decks with parapet safety walls, perimeter structural columns, glass elevator/stair tower,
 * visible parked cars across upper levels & rooftop, illuminated PARKING rooftop & entry signage,
 * clearance gantry, barrier gate, attendant booth, and enterable parking interior door.
 */
export function addParkingGarage(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  const W = 68;
  const D = 52;
  const cx = bx;
  const cz = bz - 7;
  const front = cz + D / 2;
  const LEVELS = 4;
  const LEVEL_H = 4.2;
  const totalH = LEVELS * LEVEL_H;

  // Paved asphalt entry apron flush with sidewalk ring (owns full inner pad — zero duplicate slab below!)
  c.b.add('g_asph', flat(bx - 42, bz - 42, bx + 42, bz + 42, 0.16, (px, pz) => [px / 6, pz / 6]), ch);
  for (let i = 0; i < 6; i++) {
    c.b.add('prop', box(0.16, 0.03, 5.2, cx - 24 + i * 9.6, 0.175, front + 12, 0xf2f4f6), ch);
  }
  // Yellow entrance directional lane bars
  c.b.add('prop', box(0.24, 0.03, 9.0, cx - 5.2, 0.175, front + 5.5, 0xf2c94c), ch);
  c.b.add('prop', box(0.24, 0.03, 9.0, cx + 5.2, 0.175, front + 5.5, 0xf2c94c), ch);

  // Dark interior core shadow recess (creates crisp architectural depth behind the open concrete decks)
  c.b.add('prop', box(W - 3.6, totalH - 0.6, D - 3.6, cx, 0.25, cz, 0x262a31), ch);

  // 4 Concrete Parking Decks + Perimeter Safety Parapet Walls + Interior Fluorescent Strip Lights
  for (let lv = 0; lv < LEVELS; lv++) {
    const y = 0.25 + lv * LEVEL_H;
    // Heavy precast concrete floor slab
    c.b.add('conc', box(W, 0.48, D, cx, y, cz, lv === LEVELS - 1 ? 0xc2c6cc : 0xb4b8be), ch);
    // Raised safety parapet walls on all 4 faces (leave wide entry portal open on ground front face)
    const paraH = lv === LEVELS - 1 ? 1.25 : 1.15;
    const paraCol = lv % 2 === 0 ? 0xd2d6dc : 0xc6cbd2;
    // Back parapet
    c.b.add('f_stone', box(W, paraH, 0.55, cx, y + 0.48, cz - D / 2 + 0.28, paraCol), ch);
    // Left & Right parapets
    c.b.add('f_stone', box(0.55, paraH, D, cx - W / 2 + 0.28, y + 0.48, cz, paraCol), ch);
    c.b.add('f_stone', box(0.55, paraH, D, cx + W / 2 - 0.28, y + 0.48, cz, paraCol), ch);
    // Front parapet (split at ground floor for the wide vehicle & pedestrian portal)
    if (lv === 0) {
      c.b.add('f_stone', box(W / 2 - 7.5, paraH, 0.55, cx - W / 4 - 3.75, y + 0.48, front - 0.28, paraCol), ch);
      c.b.add('f_stone', box(W / 2 - 7.5, paraH, 0.55, cx + W / 4 + 3.75, y + 0.48, front - 0.28, paraCol), ch);
    } else {
      c.b.add('f_stone', box(W, paraH, 0.55, cx, y + 0.48, front - 0.28, paraCol), ch);
      // Warm architectural strip light beneath each deck ceiling visible from street
      c.b.add('emit', box(W - 8, 0.16, 0.3, cx, y - 0.14, front - 1.1, 0xfff0c8), ch);
      c.b.add('emit', box(0.3, 0.16, D - 8, cx - W / 2 + 1.1, y - 0.14, cz, 0xfff0c8), ch);
      c.b.add('emit', box(0.3, 0.16, D - 8, cx + W / 2 - 1.1, y - 0.14, cz, 0xfff0c8), ch);
    }
    // High-contrast blue/yellow floor level stripe band along the front edge
    c.b.add('prop', box(W + 0.15, 0.22, 0.16, cx, y + 0.46, front + 0.05, lv === LEVELS - 1 ? 0x2563eb : 0x3b82f6), ch);
  }

  // Structural Reinforced Concrete Perimeter Columns rising full height
  for (let i = 0; i <= 6; i++) {
    const px = cx - W / 2 + 0.55 + i * ((W - 1.1) / 6);
    for (const pz of [cz - D / 2 + 0.55, front - 0.55]) {
      if (pz > cz && Math.abs(px - cx) < 6) continue; // Keep entry portal clean
      c.b.add('conc', box(1.1, totalH + 0.6, 1.1, px, 0.2, pz, 0xa8aeb6), ch);
      // Yellow/black bumper hazard guard at ground floor base
      c.b.add('prop', box(1.22, 1.1, 1.22, px, 0.25, pz, 0xf2b705), ch);
    }
  }
  for (let j = 1; j <= 4; j++) {
    const pz = cz - D / 2 + j * (D / 5);
    for (const px of [cx - W / 2 + 0.55, cx + W / 2 - 0.55]) {
      c.b.add('conc', box(1.1, totalH + 0.6, 1.1, px, 0.2, pz, 0xa8aeb6), ch);
    }
  }

  // Glass-Enclosed Corner Stair & Elevator Core Tower (front-right)
  const tx = cx + W / 2 - 4.2;
  const tz = front - 4.2;
  const towerH = totalH + 4.4;
  c.b.add('f_stone', box(7.8, towerH, 7.8, tx, 0.2, tz, 0x334155), ch);
  c.b.add('glass', box(5.4, towerH - 1.4, 8.0, tx, 1.0, tz, 0x38bdf8), ch);
  c.b.add('glass', box(8.0, towerH - 1.4, 5.4, tx, 1.0, tz, 0x38bdf8), ch);
  c.b.add('emit', box(1.8, towerH - 2.0, 1.8, tx, 1.2, tz, 0xffe8a6), ch);
  c.b.add('propMetal', box(8.2, 0.45, 8.2, tx, towerH + 0.2, tz, 0x1e293b), ch);

  // Diagonal exterior ramp truss accent visible along left side
  for (let lv = 0; lv < LEVELS - 1; lv++) {
    const ry = 0.7 + lv * LEVEL_H + LEVEL_H * 0.5;
    c.b.add('conc', box(0.7, 0.55, 16, cx - W / 2 - 0.1, ry, cz + (lv % 2 === 0 ? -4 : 4), 0x9ca3af), ch);
  }

  // Rooftop Deck Parking Stall Lines, Light Poles & Sculpted Parked Cars visible from street/air
  const roofY = 0.25 + (LEVELS - 1) * LEVEL_H + 0.5;
  for (let i = 0; i < 9; i++) {
    c.b.add('prop', box(0.14, 0.03, 5.2, cx - 26 + i * 6.5, roofY, cz - 14, 0xf8fafc), ch);
    c.b.add('prop', box(0.14, 0.03, 5.2, cx - 26 + i * 6.5, roofY, cz + 8, 0xf8fafc), ch);
  }
  const carColors = [0xd62834, 0x2563eb, 0xf59e0b, 0x10b981, 0xf8fafc, 0x374151, 0x06b6d4];
  const rooftopCars: [number, number, number][] = [
    [-22, -14, 0], [-15.5, -14, 0], [-2.5, -14, 0], [10.5, -14, 0],
    [-22, 8, Math.PI], [-9, 8, Math.PI], [4, 8, Math.PI],
  ];
  rooftopCars.forEach(([ox, oz, yaw], idx) => {
    const col = carColors[idx % carColors.length];
    c.b.add('propMetal', box(2.05, 0.65, 4.4, cx + ox, roofY + 0.22, cz + oz, col, yaw), ch);
    c.b.add('glass', box(1.75, 0.5, 2.05, cx + ox, roofY + 0.87, cz + oz, 0x1e293b, yaw), ch);
    c.b.add('propMetal', box(1.65, 0.08, 1.55, cx + ox, roofY + 1.37, cz + oz, col, yaw), ch);
  });
  // Rooftop light standards
  for (const [lx, lz] of [[-24, -4], [0, -4], [22, -4]]) {
    c.b.add('propMetal', cyl(0.12, 0.16, 5.2, cx + lx, roofY, cz + lz, 0x475569, 8), ch);
    c.b.add('emit', box(1.4, 0.16, 0.45, cx + lx, roofY + 5.15, cz + lz, 0xfff3c4), ch);
  }

  // Ground Floor Wide Entrance Portal, Clearance Bar, Barrier Gate & Attendant Kiosk
  c.b.add('prop', box(14.5, 4.1, 0.5, cx, 0.2, front + 0.1, 0x181c22), ch);
  // Blue-and-white Entrance Header + Illuminated PARKING Signs (Entry + Rooftop Tower)
  c.b.add('propMetal', box(16.2, 1.35, 1.4, cx, 4.1, front + 0.65, 0x1e3a8a), ch);
  c.b.add('sign', sign(11.5, 2.4, cx, 5.65, front + 0.6, 0, signUV('PARKING')), ch);
  c.b.add('sign', sign(10.0, 2.2, tx, towerH - 0.8, tz + 4.15, 0, signUV('PARKING')), ch);
  // Yellow/Black Clearance Bar hanging in front of entrance
  c.b.add('propMetal', box(12.2, 0.28, 0.28, cx, 3.3, front + 2.6, 0xfacc15), ch);
  c.b.add('propMetal', box(0.18, 3.6, 0.18, cx - 6.1, 0.2, front + 2.6, 0x334155), ch);
  c.b.add('propMetal', box(0.18, 3.6, 0.18, cx + 6.1, 0.2, front + 2.6, 0x334155), ch);
  // Glass Attendant Kiosk & Striped Barrier Arm right beside entrance
  c.b.add('propMetal', box(2.8, 2.6, 2.6, cx - 8.2, 0.2, front + 3.4, 0x1e293b), ch);
  c.b.add('glass', box(2.5, 1.25, 2.68, cx - 8.2, 1.18, front + 3.4, 0x38bdf8), ch);
  c.b.add('emit', box(2.1, 0.18, 2.1, cx - 8.2, 2.52, front + 3.4, 0xfff0b8), ch);
  c.b.add('propMetal', box(0.42, 1.18, 0.42, cx - 6.5, 0.2, front + 3.8, 0xfacc15), ch);
  c.b.add('prop', box(4.2, 0.14, 0.14, cx - 4.4, 1.15, front + 3.8, 0xef4444), ch);

  // Decorative palms along the street corners
  for (const [tx2, tz2] of [[-36, 34], [36, 34], [-36, -34], [36, -34]]) {
    addTree(c, bx + tx2, bz + tz2, 2);
  }

  // World collision & map footprint
  c.world.addBox(cx - W / 2, cx + W / 2, cz - D / 2, front + 0.3, totalH + 2);
  c.world.addBox(cx - 9.7, cx - 6.7, front + 2.0, front + 4.8, 2.8);
  pushRect(c, cx, cz, W, D, '#7d8590');
  c.places.parking = { x: cx, z: front + 9.5 };
  c.doors.push({ x: cx, z: front + 5.2, yaw: 0, name: 'SAN NOVA PARKING GARAGE', kind: 'parking' });
}

/**
 * Handcrafted Grand Art-Deco Resort Casino ("ROYAL PALMS CASINO" / "GOLDEN SANDS CASINO"):
 * Tiered limestone & gold resort tower, fluted golden colonnade, cantilevered valet porte-cochère,
 * illuminated crown fins, reflecting fountain plaza, tropical palms, and enterable casino interior.
 */
export function addCasino(c: BCtx, bx: number, bz: number, name = 'ROYAL PALMS CASINO') {
  const ch = c.chunk(bx, bz);
  const cx = bx;
  const cz = bz - 6;
  const W = 68;
  const D = 44;
  const podiumH = 11.5;
  const front = cz + D / 2;

  // Travertine stone plaza flush with sidewalk ring (owns full inner pad!) + red carpet valet approach (+5cm)
  c.b.add('intMarble', flat(bx - 42, bz - 42, bx + 42, bz + 42, 0.16, (x, z) => [x / 4, z / 4], 0xe8e0d0), ch);
  c.b.add('carpet', flat(cx - 5.5, front, cx + 5.5, bz + 42, 0.21, (x, z) => [x / 2, z / 2], 0x8f1d28), ch);

  // Main Grand Casino Podium (creamy limestone + brass fluted columns + deep window bays)
  c.b.add('f_stone', walls(W, podiumH, D, cx, 0.2, cz, 0xf2e8d4, [0, 0.25, 0.5, 0.75]), ch);
  c.b.add('prop', box(W + 1.6, 0.85, D + 1.6, cx, podiumH + 0.1, cz, 0xd8c9a8), ch);
  c.b.add('propMetal', box(W + 1.8, 0.34, D + 1.8, cx, podiumH + 0.95, cz, 0xc8a248), ch);
  c.b.add('emit', box(W + 1.4, 0.18, D + 1.4, cx, podiumH + 1.32, cz, 0xffd66b), ch);

  // Fluted golden architectural pilasters along front facade
  for (let i = -5; i <= 5; i++) {
    const px = cx + i * 6.0;
    c.b.add('propMetal', cyl(0.42, 0.48, podiumH, px, 0.2, front + 0.42, 0xc9a34c, 10), ch);
    c.b.add('prop', box(1.25, 0.65, 1.25, px, 0.2, front + 0.42, 0xe8dfd0), ch);
  }

  // Sweeping Cantilevered Valet Porte-Cochère Canopy + Marquee Sign
  c.b.add('propMetal', box(24, 1.45, 11.5, cx, 5.8, front + 5.7, 0x1c222a), ch);
  c.b.add('propMetal', box(24.6, 0.32, 12.1, cx, 7.25, front + 5.7, 0xd4af37), ch);
  c.b.add('emit', box(23.2, 0.22, 0.32, cx, 6.45, front + 11.55, 0xffe066), ch);
  c.b.add('emit', box(19.5, 0.12, 8.6, cx, 5.72, front + 5.6, 0xfff3cc), ch);
  for (const px of [cx - 10.5, cx + 10.5]) {
    c.b.add('propMetal', cyl(0.45, 0.52, 5.8, px, 0.2, front + 10.4, 0xd4af37, 12), ch);
    c.world.addCircle(px, front + 10.4, 0.62, 6.2, 'pillar');
  }
  c.b.add('sign', sign(19.5, 2.75, cx, 9.15, front + 0.85, 0, signUV(name)), ch);
  c.b.add('sign', sign(16.0, 2.1, cx, 6.55, front + 11.62, 0, signUV(name)), ch);

  // Recessed Grand Glass Revolving-Door Entrance
  c.b.add('glass', box(12.4, 4.8, 0.4, cx, 0.2, front + 0.22, 0x6ba8c4), ch);
  c.b.add('propMetal', box(12.8, 0.36, 0.55, cx, 5.0, front + 0.25, 0xd4af37), ch);

  // Stepped Art-Deco Resort Hotel Tower rising behind Casino Podium
  const tw = 38;
  const td = 24;
  const th = 34;
  c.b.add('f_stone', walls(tw, th, td, cx, podiumH + 0.2, cz - 4, 0xf6ecda, [0.1, 0.35, 0.6, 0.85]), ch);
  c.b.add('prop', box(tw * 0.68, 7.5, td * 0.68, cx, podiumH + th + 0.2, cz - 4, 0xe8dcc2), ch);
  c.b.add('propMetal', box(tw * 0.42, 4.2, td * 0.42, cx, podiumH + th + 7.7, cz - 4, 0xc9a34c), ch);
  c.b.add('emit', box(0.65, 11.5, 0.65, cx, podiumH + th + 11.8, cz - 4, 0xffe484), ch);
  // Illuminated vertical Art-Deco tower ribs
  for (const rx of [-12, 0, 12]) {
    c.b.add('emit', box(0.32, th - 2, 0.28, cx + rx, podiumH + 1.5, cz - 4 + td / 2 + 0.16, 0xffd66b), ch);
  }

  // Twin Reflecting Fountains flanking Valet Approach + Royal Palms
  for (const fx of [cx - 21, cx + 21]) {
    const fz = front + 12.5;
    c.b.add('prop', cyl(4.8, 5.2, 0.72, fx, 0.2, fz, 0xe5ddd0, 16), ch);
    c.b.add('pool', cyl(4.2, 4.2, 0.56, fx, 0.32, fz, 0x35c4e6, 16), ch);
    c.b.add('propMetal', cyl(0.65, 1.05, 1.85, fx, 0.4, fz, 0xd4af37, 12), ch);
    c.b.add('emit', sph(0.55, fx, 2.35, fz, 0xbef5ff, 1, 1.35, 1, 10), ch);
    c.world.addCircle(fx, fz, 5.3, 2.4, 'fountain');
  }
  for (const [tx, tz] of [[-35, 32], [-26, 36], [26, 36], [35, 32], [-36, -24], [36, -24]]) {
    addTree(c, bx + tx, bz + tz, 3, 1.18);
  }

  c.world.addBox(cx - W / 2, cx + W / 2, cz - D / 2, front + 0.35, podiumH + th + 4);
  pushRect(c, cx, cz, W, D, '#d4af37');
  if (!c.places.casino) c.places.casino = { x: cx, z: bz + 46 };
  c.doors.push({ x: cx, z: front + 4.2, yaw: 0, name, kind: 'casino' });
}

/**
 * Handcrafted Modern Luxury Car Dealership ("APEX MOTORS" / "NOVA AUTO GALLERY"):
 * Wraparound double-height glass showroom pavilion, dark brushed-aluminum cantilevered roof fascia,
 * 3 outdoor elevated display turntables with sculpted exotic supercars, tall brand pylon, and showroom interior.
 */
export function addCarDealership(c: BCtx, bx: number, bz: number, name = 'APEX MOTORS') {
  const ch = c.chunk(bx, bz);
  const cx = bx;
  const cz = bz - 9;
  const W = 62;
  const D = 34;
  const H = 9.2;
  const front = cz + D / 2;

  // Clean slate-gray paved display forecourt flush with sidewalk ring (owns full inner pad!)
  c.b.add('g_asph', flat(bx - 42, bz - 42, bx + 42, bz + 42, 0.16, (x, z) => [x / 5, z / 5], 0xd8dde2), ch);

  // Rear architectural showroom core + wraparound double-height curtain-wall glass front
  c.b.add('f_office', walls(W - 4, H - 0.6, D - 10, cx, 0.2, cz - 4.5, 0xf2f4f7, [0, 0.25, 0.5, 0.75]), ch);
  c.b.add('glass', box(W, H - 1.2, 0.35, cx, 0.2, front, 0x8cc6dc), ch);
  c.b.add('glass', box(0.35, H - 1.2, D, cx - W / 2, 0.2, cz, 0x8cc6dc), ch);
  c.b.add('glass', box(0.35, H - 1.2, D, cx + W / 2, 0.2, cz, 0x8cc6dc), ch);
  // Structural matte-graphite steel mullions & deep cantilevered roof canopy
  for (let i = -5; i <= 5; i++) {
    c.b.add('propMetal', box(0.28, H - 0.8, 0.42, cx + i * 6.0, 0.2, front + 0.08, 0x262c34), ch);
  }
  c.b.add('propMetal', box(W + 6.5, 1.35, D + 9.5, cx, H - 0.85, cz + 2.5, 0x1e242c), ch);
  c.b.add('emit', box(W + 6.7, 0.18, 0.24, cx, H - 0.15, front + 7.28, 0xef4444), ch);
  c.b.add('prop', box(W + 4.0, 0.35, D + 6.0, cx, H + 0.5, cz + 2.0, 0xcfd4da), ch);
  // Cantilever support columns
  for (const sx of [-28, -10, 10, 28]) {
    c.b.add('propMetal', cyl(0.28, 0.32, H - 0.85, cx + sx, 0.2, front + 5.8, 0x2e3640, 10), ch);
    c.world.addCircle(cx + sx, front + 5.8, 0.42, H, 'pillar');
  }
  c.b.add('sign', sign(18.5, 2.5, cx, H - 0.2, front + 7.42, 0, signUV(name)), ch);

  // 3 Outdoor Illuminated Circular Display Pedestals with Sculpted Exotic Supercars!
  const displayCars: [number, number, number, number][] = [
    [-20, front + 16, 0.38, 0xd62834],
    [0, front + 19, -0.22, 0xf8fafc],
    [20, front + 16, -0.45, 0x2563eb],
  ];
  for (const [ox, oz, yaw, col] of displayCars) {
    const px = cx + ox;
    c.b.add('conc', cyl(3.8, 4.1, 0.42, px, 0.2, oz, 0xdce2e8, 18), ch);
    c.b.add('emit', cyl(3.92, 3.92, 0.08, px, 0.56, oz, 0x38bdf8, 18), ch);
    // Low-slung sculpted supercar silhouette seated flush on pedestal
    c.b.add('propMetal', box(2.05, 0.52, 4.55, px, 0.86, oz, col, yaw), ch);
    c.b.add('propMetal', box(1.92, 0.24, 1.65, px, 1.32, oz, col, yaw), ch);
    c.b.add('glass', box(1.74, 0.38, 2.05, px, 1.34, oz, 0x162230, yaw), ch);
    c.b.add('propMetal', box(1.96, 0.08, 0.42, px - Math.sin(yaw) * 1.95, 1.56, oz - Math.cos(yaw) * 1.95, 0x181c22, yaw), ch);
    c.world.addCircle(px, oz, 4.1, 1.8, 'display_car');
  }

  // Tall Roadside Brand Totem Pylon at Street Corner
  const pyx = bx + 35;
  const pyz = bz + 34;
  c.b.add('propMetal', box(2.4, 11.2, 0.9, pyx, 0.2, pyz, 0x1e242c), ch);
  c.b.add('emit', box(0.22, 10.6, 0.96, pyx - 1.25, 0.4, pyz, 0xef4444), ch);
  c.b.add('sign', sign(6.2, 1.55, pyx, 9.2, pyz + 0.52, 0, signUV(name)), ch);
  c.world.addBox(pyx - 1.4, pyx + 1.4, pyz - 0.7, pyz + 0.7, 11.4);

  for (const [tx, tz] of [[-36, 34], [-36, -30], [36, -30]]) {
    addTree(c, bx + tx, bz + tz, 3, 1.05);
  }

  c.world.addBox(cx - W / 2, cx + W / 2, cz - D / 2, front + 0.3, H + 1.2);
  pushRect(c, cx, cz, W, D, '#4a6b8c');
  if (!c.places.dealership) c.places.dealership = { x: cx, z: bz + 46 };
  c.doors.push({ x: cx, z: front + 3.8, yaw: 0, name, kind: 'dealership' });
}

/**
 * Realistic ground-level Outdoor Surface Parking Lot for commercial & midtown city blocks:
 * Paved asphalt pad, perimeter low concrete curb with open entry lane, painted white parking stalls,
 * concrete wheel stops, overhead parking-lot light poles, automated pay kiosk, and parked vehicles.
 */
export function addSurfaceParkingLot(c: BCtx, lot: Lot) {
  const cx = (lot.x0 + lot.x1) / 2;
  const cz = (lot.z0 + lot.z1) / 2;
  const w = Math.max(14, lot.x1 - lot.x0);
  const d = Math.max(14, lot.z1 - lot.z0);
  const ch = c.chunk(cx, cz);

  // Asphalt lot surface (+5cm above base inner pad) + perimeter low curb rails
  c.b.add('g_asph', flat(lot.x0 + 0.3, lot.z0 + 0.3, lot.x1 - 0.3, lot.z1 - 0.3, 0.21, (px, pz) => [px / 5, pz / 5]), ch);
  c.b.add('conc', box(w - 0.6, 0.24, 0.36, cx, 0.20, lot.z0 + 0.5, 0xa8aeb4), ch);
  c.b.add('conc', box(0.36, 0.24, d - 0.6, lot.x0 + 0.5, 0.20, cz, 0xa8aeb4), ch);
  c.b.add('conc', box(0.36, 0.24, d - 0.6, lot.x1 - 0.5, 0.20, cz, 0xa8aeb4), ch);

  // Painted parking stalls along top & bottom rows + concrete wheel stops
  const stallSpacing = 3.4;
  const cols = Math.max(3, Math.floor((w - 4) / stallSpacing));
  const rowWidth = cols * stallSpacing;
  const startX = cx - rowWidth / 2;
  const carCols = [0xd62834, 0x2563eb, 0xf8fafc, 0x475569, 0x10b981, 0xf59e0b, 0x1e293b];

  for (let i = 0; i <= cols; i++) {
    const sx = startX + i * stallSpacing;
    c.b.add('prop', box(0.12, 0.03, 4.8, sx, 0.225, lot.z0 + 3.4, 0xf1f5f9), ch);
    if (d > 20) {
      c.b.add('prop', box(0.12, 0.03, 4.8, sx, 0.225, lot.z1 - 3.4, 0xf1f5f9), ch);
    }
    if (i < cols) {
      const midX = sx + stallSpacing * 0.5;
      c.b.add('conc', box(1.85, 0.14, 0.22, midX, 0.22, lot.z0 + 1.35, 0xb8bec6), ch);
      if (c.rng.chance(0.48)) {
        const col = carCols[(i + Math.floor(Math.abs(cx))) % carCols.length];
        c.b.add('propMetal', box(1.92, 0.6, 4.15, midX, 0.42, lot.z0 + 3.45, col), ch);
        c.b.add('glass', box(1.62, 0.46, 1.95, midX, 1.02, lot.z0 + 3.45, 0x1e293b), ch);
        c.b.add('propMetal', box(1.52, 0.08, 1.45, midX, 1.48, lot.z0 + 3.45, col), ch);
        for (const wx of [-0.96, 0.96]) for (const wz of [-1.28, 1.28]) {
          c.b.add('prop', cyl(0.32, 0.32, 0.22, midX + wx, 0.52, lot.z0 + 3.45 + wz, 0x14161a, 10).rotateZ(Math.PI / 2), ch);
        }
        c.world.addBox(midX - 1.05, midX + 1.05, lot.z0 + 1.3, lot.z0 + 5.6, 1.65);
      }
      if (d > 20) {
        c.b.add('conc', box(1.85, 0.14, 0.22, midX, 0.22, lot.z1 - 1.35, 0xb8bec6), ch);
      }
    }
  }

  // Yellow center driving lane divider + Pay-to-Park Kiosk + Lot Light Standards
  c.b.add('prop', box(Math.max(4, w - 6), 0.03, 0.16, cx, 0.225, cz, 0xfacc15), ch);
  for (const lx of [lot.x0 + 2.4, lot.x1 - 2.4]) {
    c.b.add('propMetal', cyl(0.1, 0.13, 6.2, lx, 0.19, cz, 0x3b424c, 8), ch);
    c.b.add('propMetal', box(1.2, 0.14, 0.4, lx, 6.3, cz, 0x262c34), ch);
    c.b.add('emit', box(1.05, 0.08, 0.3, lx, 6.24, cz, 0xfff3cc), ch);
    c.world.addCircle(lx, cz, 0.2, 6.4, 'pole');
  }
  // Pay kiosk at corner
  c.b.add('propMetal', box(0.9, 1.85, 0.72, lot.x0 + 1.4, 0.19, lot.z1 - 1.8, 0x1e3a8a), ch);
  c.b.add('emit', box(0.55, 0.45, 0.06, lot.x0 + 1.4, 1.15, lot.z1 - 1.42, 0x38bdf8), ch);
  c.world.addBox(lot.x0 + 0.9, lot.x0 + 1.9, lot.z1 - 2.2, lot.z1 - 1.4, 2.0);
  pushRect(c, cx, cz, w, d, '#5b616a');
}
export function addPark(c: BCtx, bx: number, bz: number) {
  const r = c.rng;
  const ch = c.chunk(bx, bz);
  const I = INNER_HALF;
  // Disjoint park walkways (N-S continuous + split E-W arms — zero center overlap!)
  c.b.add('conc', flat(bx - 2.5, bz - I, bx + 2.5, bz + I, 0.215, (x, z) => [x / 4, z / 4]), ch);
  c.b.add('conc', flat(bx - I, bz - 2.5, bx - 2.5, bz + 2.5, 0.215, (x, z) => [x / 4, z / 4]), ch);
  c.b.add('conc', flat(bx + 2.5, bz - 2.5, bx + I, bz + 2.5, 0.215, (x, z) => [x / 4, z / 4]), ch);
  // pond (+7.5cm above park grass, +2cm above paths)
  const pg = new THREE.CircleGeometry(13, 28);
  pg.rotateX(-Math.PI / 2);
  pg.scale(1.4, 1, 1);
  c.b.add('water', finish(pg, 0xffffff, { x: bx - 22, y: 0.235, z: bz - 20 }), ch);
  c.world.addCircle(bx - 22, bz - 20, 12, 2, 'pond');
  // gazebo
  const gx = bx + 22, gz = bz + 22;
  c.b.add('prop', cyl(5, 5, 0.3, gx, 0.18, gz, 0xcfc8b8, 12), ch);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.b.add('prop', cyl(0.15, 0.15, 3.4, gx + Math.cos(a) * 4.4, 0.4, gz + Math.sin(a) * 4.4, 0xf2f2ee, 6), ch);
    c.world.addCircle(gx + Math.cos(a) * 4.4, gz + Math.sin(a) * 4.4, 0.2, 4, 'post');
  }
  c.b.add('prop', cone(5.8, 2.4, gx, 3.8, gz, 0x3d6b4a, 6), ch);
  // playground
  const px = bx - 22, pz = bz + 24;
  for (const sx of [-2, 2]) c.b.add('propMetal', box(0.1, 2.6, 0.1, px + sx, 0.18, pz, 0xd35400, 0, 0, sx * 0.04), ch);
  c.b.add('propMetal', box(4.2, 0.1, 0.1, px, 2.7, pz, 0xd35400), ch);
  c.b.add('prop', box(0.5, 0.06, 0.4, px - 0.8, 0.8, pz, 0x222222), ch);
  c.b.add('prop', box(0.5, 0.06, 0.4, px + 0.8, 0.8, pz, 0x222222), ch);
  c.b.add('prop', box(2.4, 2.6, 2.4, px + 8, 0.18, pz, 0x2e86c1), ch);
  c.b.add('prop', box(1, 0.1, 5, px + 8, 1.4, pz + 3.6, 0xf1c40f, 0, -0.5), ch);
  c.world.addBox(px + 6.8, px + 9.2, pz - 1.2, pz + 1.2, 2.8);
  // trees & benches
  for (let i = 0; i < 46; i++) {
    const x = bx + r.range(-I + 2, I - 2), z = bz + r.range(-I + 2, I - 2);
    if (Math.abs(x - bx) < 4 || Math.abs(z - bz) < 4) continue;
    if (Math.hypot(x - (bx - 22), (z - (bz - 20)) / 1) < 18 && Math.abs(x - (bx - 22)) < 20) continue;
    if (Math.hypot(x - gx, z - gz) < 7 || Math.hypot(x - px, z - pz) < 12) continue;
    addTree(c, x, z, -1, r.range(1, 1.4));
  }
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1;
    const x = bx + s * 4.2, z = bz - 36 + Math.floor(i / 2) * 22;
    c.b.add('prop', box(0.5, 0.1, 2.0, x, 0.55, z, 0x7a5230), ch);
    c.b.add('prop', box(0.12, 0.5, 2.0, x + s * 0.2, 0.55, z, 0x7a5230, 0, 0, 0.1 * s), ch);
    c.b.add('prop', box(0.5, 0.4, 0.1, x, 0.18, z - 0.8, 0x333333), ch);
    c.b.add('prop', box(0.5, 0.4, 0.1, x, 0.18, z + 0.8, 0x333333), ch);
    c.world.addBox(x - 0.4, x + 0.4, z - 1, z + 1, 1);
  }
  c.collect.push({ x: bx - 34, z: bz - 34 }, { x: gx, z: gz + 1 }, { x: bx + 10, z: bz - 38 });
  c.mapRects.push({ x0: bx - I, z0: bz - I, x1: bx + I, z1: bz + I, c: '#4f7a3a' });
  c.mapRects.push({ x0: bx - 22 - 17, z0: bz - 20 - 12, x1: bx - 22 + 17, z1: bz - 20 + 12, c: '#3b6f90' });
}

export function addBeachfront(c: BCtx, bx: number, bz: number, i: number) {
  const r = c.rng;
  const ch = c.chunk(bx, bz);
  const pastelTints = [0xffc6d9, 0xbef5ea, 0xffe4b5, 0xc7e6ff, 0xf2d1ff, 0xfff3d4];
  const neonAccents = [0xff3d9a, 0x2ef2e8, 0xffd23d, 0x62ff9b, 0xff7043];
  const lots = splitLots(r, 3, 1, 5);
  lots.forEach((lot, idx) => {
    const style: FacadeStyle = r.pick(['apartment', 'stone', 'apartment', 'office']);
    const floors = r.int(3, 8);
    const tint = pastelTints[(i * 3 + idx) % pastelTints.length];
    const neon = neonAccents[(i + idx) % neonAccents.length];
    const worldLot: Lot = { x0: lot.x0 + bx, x1: lot.x1 + bx, z0: lot.z0 + bz, z1: lot.z1 + bz, faces: lot.faces | 1 };
    const b = buildingInLot(c, worldLot, {
      floors, style, store: true, tint, roof: floors > 5 ? 'big' : 'small',
      ad: r.chance(0.25), district: 'ocean', neonTrim: neon,
    });
    // Stepped Art Deco parapet crown + vertical glowing neon fin facing Ocean Drive
    const lcx = (worldLot.x0 + worldLot.x1) / 2;
    c.b.add('prop', box(b.w * 0.42, 2.4, 1.4, lcx, b.H + 0.5, worldLot.z1 - 0.9, tint), ch);
    c.b.add('prop', box(b.w * 0.24, 1.6, 1.2, lcx, b.H + 2.9, worldLot.z1 - 0.9, 0xffffff), ch);
    c.b.add('emit', box(0.32, b.H * 0.72, 0.35, lcx, 4.6, worldLot.z1 + 0.22, neon), ch);
  });
  // Tropical palms & sidewalk cafe umbrellas along the Ocean Beach strip
  for (let k = 0; k < 7; k++) addTree(c, bx - 40 + k * 13.3 + r.range(-2, 2), bz - 41, 3, 1.05);
  for (let k = 0; k < 4; k++) {
    const ux = bx - 30 + k * 20, uz = bz + 44.5;
    c.b.add('propMetal', cyl(0.04, 0.04, 2.3, ux, 0.16, uz, 0xd8dce0, 6), ch);
    c.b.add('prop', cone(1.3, 0.45, ux, 2.3, uz, neonAccents[k % neonAccents.length], 8), ch);
  }
}

/** Hand-built GTA-6 / Leonida Neon Strip Mall Plaza (L/U-shaped retail row + central parking + glowing marquee totem). */
export function addStripMallBlock(c: BCtx, bx: number, bz: number) {
  const r = c.rng;
  const ch = c.chunk(bx, bz);
  const neonCols = [0xff3d9a, 0x29e8ff, 0xffd23d, 0x6dff6a, 0xff7a2a];
  // Asphalt plaza lot (+5cm above base slab) + parking stripes
  c.b.add('g_asph', flat(bx - 40, bz - 40, bx + 40, bz + 40, 0.21, (px, pz) => [px / 6, pz / 6]), ch);
  for (let sx = -24; sx <= 24; sx += 4) {
    c.b.add('prop', box(0.14, 0.03, 5.2, bx + sx, 0.225, bz + 16, 0xebedf0), ch);
  }
  // North main strip building (70m wide -> 6 distinct side-by-side strip-mall stores!)
  const northW = 70, northD = 17.5, northZ = bz - 27;
  c.b.add('f_apartment', walls(northW, 5.6, northD, bx, 0, northZ, 0xf2e4cc, [0, 0.2, 0.4, 0.6]), ch);
  c.b.add('store', walls(northW + 0.3, 4.4, northD + 0.3, bx, 0, northZ, 0xffffff, [0, 0.3, 0.6, 0.9], 7, 4.4), ch);
  c.b.add('prop', box(northW + 1.2, 0.7, northD + 1.2, bx, 5.6, northZ, 0xc9b89c), ch);
  c.b.add('emit', box(northW + 0.8, 0.24, 0.25, bx, 5.8, northZ + northD / 2 + 0.5, r.pick(neonCols)), ch);
  c.world.addBox(bx - northW / 2, bx + northW / 2, northZ - northD / 2, northZ + northD / 2, 6.2);
  pushRect(c, bx, northZ, northW, northD, '#8c7e6d');
  // 6 distinct strip-mall bays facing the parking plaza (+Z)
  for (let i = 0; i < 6; i++) {
    const sDef = allocateStore(c, 'strip');
    const sx = bx - 29 + i * 11.6;
    const sz = northZ + northD / 2 + 0.22;
    c.b.add('sign', sign(9.2, 1.35, sx, 5.05, sz, 0, signUV(sDef.id)), ch);
    c.doors.push({ x: sx, z: sz + 0.6, yaw: 0, name: sDef.name, kind: sDef.doorKind });
  }
  // West wing retail strip (3 more distinct stores facing +X into the plaza)
  const wingW = 14, wingD = 42, wingX = bx - 31, wingZ = bz + 8;
  c.b.add('f_stone', walls(wingW, 5.2, wingD, wingX, 0, wingZ, 0xeadcc8, [0.1, 0.3, 0.5, 0.7]), ch);
  c.b.add('store', walls(wingW + 0.3, 4.4, wingD + 0.3, wingX, 0, wingZ, 0xfff0d8, [0.2, 0.4, 0.6, 0.8], 7, 4.4), ch);
  c.b.add('prop', box(wingW + 0.9, 0.6, wingD + 0.9, wingX, 5.2, wingZ, 0x9e8f7a), ch);
  c.world.addBox(wingX - wingW / 2, wingX + wingW / 2, wingZ - wingD / 2, wingZ + wingD / 2, 5.8);
  pushRect(c, wingX, wingZ, wingW, wingD, '#8c7e6d');
  for (let i = 0; i < 3; i++) {
    const sDef = allocateStore(c, 'strip');
    const sz = wingZ - 14 + i * 14;
    const sx = wingX + wingW / 2 + 0.22;
    c.b.add('sign', sign(9.8, 1.35, sx, 4.9, sz, Math.PI / 2, signUV(sDef.id)), ch);
    c.doors.push({ x: sx + 0.6, z: sz, yaw: Math.PI / 2, name: sDef.name, kind: sDef.doorKind });
  }
  // Iconic freestanding glowing strip-mall plaza totem sign near street corner
  const tx = bx + 32, tz = bz + 34;
  c.b.add('propMetal', box(0.65, 9.5, 0.65, tx, 0, tz, 0x2c323a), ch);
  c.b.add('prop', box(5.4, 6.2, 0.6, tx, 3.6, tz, 0x161922), ch);
  c.b.add('emit', box(5.6, 0.2, 0.68, tx, 9.8, tz, 0xff3d9a), ch);
  for (let k = 0; k < 3; k++) {
    const ts = allocateStore(c, 'strip');
    c.b.add('sign', sign(4.8, 1.15, tx, 4.6 + k * 1.65, tz + 0.34, 0, signUV(ts.id)), ch);
  }
  c.world.addBox(tx - 1.5, tx + 1.5, tz - 0.8, tz + 0.8, 9.5);
  addTree(c, bx + 34, bz - 10, 3, 1.1);
  addTree(c, bx + 34, bz + 12, 3, 1.0);
}

/** Hand-built Little Havana / Calle Nova neighborhood: colorful low-rise stucco, striped awnings, bodegas & domino courtyard. */
export function addLittleHavanaBlock(c: BCtx, bx: number, bz: number) {
  const r = c.rng;
  const ch = c.chunk(bx, bz);
  const havanaTints = [0xffc99e, 0xffe49e, 0xa8e8dc, 0xffb3aa, 0xc2d8ff, 0xf7d8b5];
  const lots = splitLots(r, 3, 2, 4.5);
  lots.forEach((lot, idx) => {
    const worldLot: Lot = { x0: lot.x0 + bx, x1: lot.x1 + bx, z0: lot.z0 + bz, z1: lot.z1 + bz, faces: lot.faces };
    buildingInLot(c, worldLot, {
      floors: r.int(2, 4),
      style: idx % 2 === 0 ? 'apartment' : 'stone',
      tint: havanaTints[idx % havanaTints.length],
      store: true,
      fire: false,
      district: 'havana',
      neonTrim: idx % 3 === 0 ? 0xffa62b : undefined,
    });
  });
  // Central palm & colorful street bollards
  addTree(c, bx, bz, 3, 1.05);
  c.b.add('prop', box(4.5, 0.45, 4.5, bx, 0.18, bz, 0xd8a26a), ch);
}

/** Hand-built Wynwood Arts & Nightlife District: bold geometric mural walls, vibrant neon studios, streetwear & breweries. */
export function addWynwoodArtsBlock(c: BCtx, bx: number, bz: number) {
  const r = c.rng;
  const ch = c.chunk(bx, bz);
  const muralPalette = [0xff2e88, 0x00e5ff, 0xffd60a, 0x8338ec, 0x06d6a0, 0xfb5607];
  const lots = splitLots(r, 2, 2, 5);
  lots.forEach((lot, idx) => {
    const worldLot: Lot = { x0: lot.x0 + bx, x1: lot.x1 + bx, z0: lot.z0 + bz, z1: lot.z1 + bz, faces: lot.faces };
    const b = buildingInLot(c, worldLot, {
      floors: r.int(2, 5),
      style: idx % 2 === 0 ? 'brick' : 'industrial',
      store: true,
      ad: idx === 0,
      district: 'wynwood',
      neonTrim: muralPalette[idx % muralPalette.length],
    });
    // Vivid geometric Wynwood street-art mural bands along upper walls
    const lcx = (worldLot.x0 + worldLot.x1) / 2;
    const lcz = (worldLot.z0 + worldLot.z1) / 2;
    for (let m = 0; m < 3; m++) {
      c.b.add('prop', box(b.w * 0.25, 2.2, b.d + 0.32, lcx + (m - 1) * (b.w * 0.26), 5.2 + (m % 2) * 1.4, lcz, muralPalette[(idx + m) % muralPalette.length]), ch);
    }
  });
}

/** Iconic glowing Vice Pier Observation Wheel along Ocean Beach. */
export function addBoardwalkWheel(c: BCtx, x: number, z: number) {
  const ch = c.chunk(x, z);
  const R = 17, cy = 21;
  // A-frame support legs
  for (const s of [-1, 1]) {
    c.b.add('propMetal', box(0.8, 22, 0.8, x + s * 6.5, 0, z - 3.2, 0xe8edf2, 0, 0, -s * 0.26), ch);
    c.b.add('propMetal', box(0.8, 22, 0.8, x + s * 6.5, 0, z + 3.2, 0xe8edf2, 0, 0, -s * 0.26), ch);
  }
  c.b.add('propMetal', cyl(1.2, 1.2, 8.2, x, cy, z, 0xff3d9a, 12).rotateX(Math.PI / 2), ch);
  // Spokes, glowing neon rim segments & passenger gondolas
  const N = 16;
  const cols = [0xff3d9a, 0x2ef2e8, 0xffd23d, 0x9b5de5];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const gx = x + Math.cos(a) * R;
    const gy = cy + Math.sin(a) * R;
    c.b.add('propMetal', box(R * 2, 0.22, 0.22, x, cy, z - 1.6, 0xd8dfe6, 0, 0, a), ch);
    c.b.add('propMetal', box(R * 2, 0.22, 0.22, x, cy, z + 1.6, 0xd8dfe6, 0, 0, a), ch);
    c.b.add('emit', box(0.45, 0.45, 3.6, gx, gy, z, cols[i % cols.length]), ch);
    // Gondola cabin
    c.b.add('prop', box(1.9, 2.1, 2.2, gx, gy - 1.6, z, cols[(i + 1) % cols.length]), ch);
  }
  c.world.addBox(x - 11, x + 11, z - 5, z + 5, 6, 'ferriswheel');
  // Boardwalk waterfront seafood & kiosk stalls beside the wheel
  for (let k = 0; k < 4; k++) {
    const kx = x + 22 + k * 14, kz = z - 8;
    const sDef = allocateStore(c, 'marina');
    c.b.add('store', walls(10.5, 4.2, 7, kx, 0, kz, 0xfff2dc, [0, 0, 0, 0], 7, 4.4), ch);
    c.b.add('prop', box(11.4, 0.5, 8.0, kx, 4.2, kz, 0x2ec4b6), ch);
    c.b.add('sign', sign(8.2, 1.3, kx, 4.95, kz + 3.65, 0, signUV(sDef.id)), ch);
    c.doors.push({ x: kx, z: kz + 4.2, yaw: 0, name: sDef.name, kind: sDef.doorKind });
    c.world.addBox(kx - 5.3, kx + 5.3, kz - 3.6, kz + 3.6, 4.8);
  }
}

/** Hand-built Multi-Runway San Nova International Airport: 3 Runways (28L/10R, 28R/10L & Crosswind 04/22), dual terminals, jetbridges, ATC tower, radar dome & 5 hangars. */
export function addAirport(c: BCtx) {
  const ap = DECK.AIRPORT;
  const cx = (ap.x0 + ap.x1) / 2; // 2250
  const ch = c.chunk(cx, -520);

  // Expansive airport tarmac apron & disjoint expressway connector south to I-95 East (Exit 12)
  c.b.add('g_asph', flat(ap.x0, ap.z0, ap.x1, ap.z1, 0.04, (px, pz) => [px / 14, pz / 14]), ch);
  c.b.add('g_asph', flat(1415, ap.z1, 1485, 16, 0.04, (px, pz) => [px / 8, pz / 8]), ch);

  // Build all 3 San Nova International Runways (28L/10R, 28R/10L, Crosswind 04/22)
  const buildRunwayStrip = (rx: number, rz: number, len: number, w: number, yaw: number) => {
    const rCh = c.chunk(rx, rz);
    const cosY = Math.cos(yaw - Math.PI / 2);
    const sinY = Math.sin(yaw - Math.PI / 2);
    const isEW = Math.abs(yaw - Math.PI / 2) < 0.02;
    // Clean elevation separation: Apron 0.04 < Taxiways 0.10 < E-W Runways 0.14 < Diagonal Runway 0.18
    if (isEW) {
      c.b.add('runway', flat(rx - len / 2, rz - w / 2, rx + len / 2, rz + w / 2, 0.14, (px, pz) => [(pz - (rz - w / 2)) / w, (px - (rx - len / 2)) / 36]), rCh);
    } else {
      c.b.add('prop', box(len, 0.14, w, rx, 0.04, rz, 0x262a30, yaw - Math.PI / 2), rCh);
      // Centerline dashes along diagonal runway
      for (let d = -len * 0.44; d <= len * 0.44; d += 34) {
        const dx = rx + d * cosY;
        const dz = rz - d * sinY;
        c.b.add('prop', box(18, 0.04, 1.3, dx, 0.185, dz, 0xf2f5f8, yaw - Math.PI / 2), rCh);
      }
    }
    // Threshold piano keys & cyan/amber edge lighting beacons
    const keyY = isEW ? 0.15 : 0.185;
    for (const endSign of [-1, 1]) {
      const ex = rx + endSign * (len * 0.47) * cosY;
      const ez = rz - endSign * (len * 0.47) * sinY;
      for (let k = -4; k <= 4; k++) {
        const kx = ex + k * 4.5 * sinY;
        const kz = ez + k * 4.5 * cosY;
        c.b.add('prop', box(15, 0.035, 2.1, kx, keyY, kz, 0xf5f7fa, yaw - Math.PI / 2), rCh);
      }
      // Approach light bar (bright emerald threshold beacons)
      for (let k = -2; k <= 2; k++) {
        const bx = rx + endSign * (len * 0.51) * cosY + k * 6 * sinY;
        const bz = rz - endSign * (len * 0.51) * sinY + k * 6 * cosY;
        c.b.add('emit', sph(0.45, bx, 0.65, bz, 0x22f58a), rCh);
      }
    }
    for (let d = -len * 0.46; d <= len * 0.46; d += 72) {
      for (const s of [-1, 1]) {
        const bx = rx + d * cosY + s * (w / 2 + 2.8) * sinY;
        const bz = rz - d * sinY + s * (w / 2 + 2.8) * cosY;
        c.b.add('emit', sph(0.35, bx, 0.5, bz, 0x38e8ff), rCh);
      }
    }
  };

  // Runway 28L/10R (South Heavy), Runway 28R/10L (Mid Parallel), Crosswind Runway 04/22 (North-West Diagonal)
  buildRunwayStrip(2250, -240, 1640, 52, Math.PI / 2);
  buildRunwayStrip(2250, -520, 1640, 52, Math.PI / 2);
  buildRunwayStrip(2100, -840, 1120, 44, Math.PI / 2 - 0.34);

  // Disjoint Connecting Paved Taxiways & Yellow Centerlines strictly between Runway 28R (z=-494) & Runway 28L (z=-266)
  const taxiXs = [1460, 1880, 2320, 2760, 3040];
  for (const tx of taxiXs) {
    c.b.add('prop', box(24, 0.08, 228, tx, 0.04, -380, 0x30363e), c.chunk(tx, -380));
    c.b.add('prop', box(0.95, 0.04, 218, tx, 0.122, -380, 0xf2c94c), c.chunk(tx, -380));
  }
  for (let i = 0; i < taxiXs.length - 1; i++) {
    const x0 = taxiXs[i] + 12;
    const x1 = taxiXs[i + 1] - 12;
    const segW = x1 - x0;
    const midX = (x0 + x1) * 0.5;
    c.b.add('prop', box(segW, 0.08, 24, midX, 0.04, -380, 0x30363e), c.chunk(midX, -380));
    c.b.add('prop', box(Math.max(4, (taxiXs[i + 1] - taxiXs[i]) - 4), 0.04, 0.95, midX, 0.122, -380, 0xf2c94c), c.chunk(midX, -380));
  }

  // Main International Glass Passenger Terminal A (between 28R and Crosswind ramp, z = -640)
  const termX = 2240, termZ = -635, termW = 240, termD = 32;
  const tCh = c.chunk(termX, termZ);
  c.b.add('f_glass', walls(termW, 14.5, termD, termX, 0, termZ, 0xc2e6ff, [0, 0.25, 0.5, 0.75]), tCh);
  c.b.add('propMetal', box(termW + 10, 1.6, termD + 12, termX, 14.5, termZ, 0xe2e8f0), tCh);
  c.b.add('emit', box(termW + 8, 0.35, 0.35, termX, 15.1, termZ + termD / 2 + 6.1, 0x38bdf8), tCh);
  c.world.addBox(termX - termW / 2, termX + termW / 2, termZ - termD / 2, termZ + termD / 2, 16, 'terminal');
  // 6 Glass Passenger Jetbridges extending south toward parked gates
  for (let g = 0; g < 6; g++) {
    const gx = termX - 95 + g * 38;
    c.b.add('propMetal', box(4.2, 3.2, 18, gx, 4.2, termZ + termD / 2 + 9, 0xcfd6de), tCh);
    c.b.add('glass', box(4.3, 1.3, 15, gx, 5.2, termZ + termD / 2 + 9, 0x2a5368), tCh);
    c.b.add('propMetal', cyl(0.45, 0.55, 4.2, gx, 0, termZ + termD / 2 + 15, 0x475569, 8), tCh);
  }
  for (let i = 0; i < 6; i++) {
    const sDef = allocateStore(c, 'airport');
    const sx = termX - 75 + i * 30;
    const sz = termZ + termD / 2 + 0.4;
    c.b.add('sign', sign(14, 2.0, sx, 6.8, sz, 0, signUV(sDef.id)), tCh);
    c.doors.push({ x: sx, z: sz + 1.2, yaw: 0, name: sDef.name, kind: sDef.doorKind });
  }

  // Tall Air Traffic Control (ATC) Tower + White Airport Surveillance Radar Dome
  const atcX = 1980, atcZ = -635;
  const atcCh = c.chunk(atcX, atcZ);
  c.b.add('prop', cyl(3.8, 5.4, 38, atcX, 0, atcZ, 0xd8dce0, 12), atcCh);
  c.b.add('prop', cyl(8.2, 5.2, 3.6, atcX, 38, atcZ, 0xc8cfd6, 12), atcCh);
  c.b.add('glass', cyl(7.8, 7.2, 5.0, atcX, 41.6, atcZ, 0x387898, 12), atcCh);
  c.b.add('propMetal', cyl(8.6, 8.6, 1.3, atcX, 46.6, atcZ, 0xe8edf2, 12), atcCh);
  c.b.add('propMetal', cyl(0.28, 0.45, 9, atcX, 47.9, atcZ, 0x9aa2a8, 8), atcCh);
  c.b.add('red', sph(0.62, atcX, 57.2, atcZ, 0xff2222), atcCh);
  c.world.addCircle(atcX, atcZ, 5.8, 50, 'atc');
  // Airport Geodesic Radar Dome
  c.b.add('prop', cyl(3.2, 3.8, 12, atcX - 42, 0, atcZ - 18, 0xb8c0c8, 10), atcCh);
  c.b.add('prop', sph(6.2, atcX - 42, 16.5, atcZ - 18, 0xf2f4f8, 1, 1, 1, 12), atcCh);
  c.world.addCircle(atcX - 42, atcZ - 18, 5.5, 22, 'radar');

  // 5 Open-Front Commercial & Cargo Aircraft Hangars along the east apron
  for (let h = 0; h < 5; h++) {
    const hx = 2520 + h * 110, hz = -650, hw = 64, hd = 42, hh = 16;
    const hCh = c.chunk(hx, hz);
    c.b.add('f_industrial', box(hw, hh, 1.6, hx, 0, hz - hd / 2, 0xc8d2da), hCh);
    c.b.add('f_industrial', box(1.6, hh, hd, hx - hw / 2, 0, hz, 0xc8d2da), hCh);
    c.b.add('f_industrial', box(1.6, hh, hd, hx + hw / 2, 0, hz, 0xc8d2da), hCh);
    c.b.add('propMetal', box(hw + 1.5, 1.4, hd + 1.5, hx, hh, hz, 0x475569), hCh);
    const hs = allocateStore(c, 'airport');
    c.b.add('sign', sign(18, 2.4, hx, hh - 1.4, hz + hd / 2 + 0.35, 0, signUV(hs.id)), hCh);
    c.world.addBox(hx - hw / 2, hx + hw / 2, hz - hd / 2 - 1, hz - hd / 2 + 1, hh);
    c.world.addBox(hx - hw / 2 - 1, hx - hw / 2 + 1, hz - hd / 2, hz + hd / 2, hh);
    c.world.addBox(hx + hw / 2 - 1, hx + hw / 2 + 1, hz - hd / 2, hz + hd / 2, hh);
  }

  // Aviation Fuel Tank Farm (west apron)
  for (let f = 0; f < 4; f++) {
    const fx = 1410 + (f % 2) * 28, fz = -635 - Math.floor(f / 2) * 28;
    const fCh = c.chunk(fx, fz);
    c.b.add('propMetal', cyl(9.5, 9.5, 11, fx, 0, fz, 0xe8edf2, 14), fCh);
    c.b.add('prop', cyl(9.8, 9.8, 0.8, fx, 8.2, fz, 0xdc2626, 14), fCh);
    c.world.addCircle(fx, fz, 9.8, 11.5, 'fueltank');
  }

  c.mapRects.push({ x0: ap.x0, z0: ap.z0, x1: ap.x1, z1: ap.z1, c: '#3a404a' });
  c.mapRects.push({ x0: 1430, z0: -266, x1: 3070, z1: -214, c: '#1f242c' });
  c.mapRects.push({ x0: 1430, z0: -546, x1: 3070, z1: -494, c: '#1f242c' });
  c.places.airport = { x: 1860, z: -240 };
}

export function beachProps(c: BCtx, pierX: number) {
  const r = c.rng;
  const ch = (x: number, z: number) => c.chunk(x, z);
  const cols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x1abc9c, 0xe67e22, 0xffffff];
  for (let i = 0; i < 46; i++) {
    const x = r.range(-480, 480), z = r.range(545, 598);
    if (Math.abs(x - pierX) < 8) continue;
    const col = r.pick(cols);
    c.b.add('prop', cyl(0.04, 0.04, 2.3, x, 0, z, 0xdddddd, 5), ch(x, z));
    c.b.add('prop', cone(1.5, 0.55, x, 2.1, z, col, 8), ch(x, z));
    c.b.add('prop', box(1.0, 0.04, 1.9, x + 1.3, 0.02, z, r.pick(cols)), ch(x, z));
    if (r.chance(0.5)) c.b.add('prop', box(0.5, 0.35, 1.0, x - 1.4, 0, z + 0.4, 0xeeeeee, r.range(0, 1)), ch(x, z));
  }
  for (let i = 0; i < 40; i++) addTree(c, r.range(-500, 500), r.range(535, 542), 3);
  // lifeguard tower
  for (const x of [-300, 160, 340]) {
    const z = 575;
    c.b.add('prop', box(3, 0.2, 3, x, 2.4, z, 0xe8e8e8), ch(x, z));
    c.b.add('prop', box(2.6, 2, 2.6, x, 2.6, z, 0xf5f5f5), ch(x, z));
    c.b.add('prop', box(3.4, 0.3, 3.4, x, 4.6, z, 0xe74c3c), ch(x, z));
    for (const [lx, lz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) c.b.add('prop', box(0.15, 2.4, 0.15, x + lx, 0, z + lz, 0x8a6a45), ch(x, z));
    c.world.addBox(x - 1.7, x + 1.7, z - 1.7, z + 1.7, 5);
  }
  // pier (substructure top sits at 0.38, cleanly 7cm below the 0.45 timber deck — zero z-fighting!)
  const z0 = 606, z1 = 705;
  c.b.add('wood', flat(pierX - 4.5, z0, pierX + 4.5, z1, 0.45, (x, z) => [x / 4, z / 4]), ch(pierX, 650));
  c.b.add('prop', box(9.4, 0.36, z1 - z0, pierX, 0.02, (z0 + z1) / 2, 0x5a4026), ch(pierX, 650));
  for (let z = z0 + 4; z < z1; z += 8) {
    for (const s of [-1, 1]) {
      c.b.add('prop', cyl(0.28, 0.28, 3.5, pierX + s * 4.3, -2.6, z, 0x4a3a2a, 6), ch(pierX, 650));
      c.b.add('prop', box(0.1, 1.0, 0.1, pierX + s * 4.5, 0.45, z, 0x777777), ch(pierX, 650));
    }
  }
  for (const s of [-1, 1]) c.b.add('prop', box(0.08, 0.08, z1 - z0, pierX + s * 4.5, 1.4, (z0 + z1) / 2, 0xaaaaaa), ch(pierX, 650));
  c.b.add('prop', box(9, 1, 0.12, pierX, 0.45, z1, 0x777777), ch(pierX, 650));
  c.b.add('prop', box(12, 0.3, 10, pierX, 3.8, z1 - 8, 0xc0392b), ch(pierX, 650));
  c.collect.push({ x: pierX, z: z1 - 3 }, { x: -60, z: 590 }, { x: 250, z: 560 });
}

/**
 * Hand-built paved suburban neighborhood district (100m residential blocks with avenues,
 * curbs, sidewalks, grassy yards, rows of houses, streetlamps, shade trees, and corner markets).
 */
export function addSuburbanDistrict(c: BCtx, zone: SuburbanZone) {
  const step = 100;
  const roadHalf = 7;
  const cols = Math.max(1, Math.floor((zone.x1 - zone.x0) / step));
  const rows = Math.max(1, Math.floor((zone.z1 - zone.z0) / step));
  const ox = (zone.x0 + zone.x1) / 2 - (cols * step) / 2;
  const oz = (zone.z0 + zone.z1) / 2 - (rows * step) / 2;

  // Disjoint paved suburban avenues, cross-streets, and intersections all at y = 0.03 (zero coplanar crossing overlap!)
  const hasNS = (i: number) => !(Math.abs(ox + i * step) < 28 && zone.z1 < -650);
  const hasEW = (j: number) => !(Math.abs(oz + j * step) < 28 && zone.x1 < -650);
  for (let i = 0; i <= cols; i++) {
    if (!hasNS(i)) continue;
    const sx = ox + i * step;
    const ch = c.chunk(sx, (zone.z0 + zone.z1) / 2);
    for (let j = 0; j < rows; j++) {
      const segZ0 = oz + j * step + roadHalf;
      const segZ1 = oz + (j + 1) * step - roadHalf;
      c.b.add('g_asph', flat(sx - roadHalf, segZ0, sx + roadHalf, segZ1, 0.03, (px, pz) => [px / 6, pz / 6]), ch);
    }
    c.mapRects.push({ x0: sx - roadHalf, z0: oz - roadHalf, x1: sx + roadHalf, z1: oz + rows * step + roadHalf, c: '#32363e' });
  }
  for (let j = 0; j <= rows; j++) {
    if (!hasEW(j)) continue;
    const sz = oz + j * step;
    const ch = c.chunk((zone.x0 + zone.x1) / 2, sz);
    for (let i = 0; i < cols; i++) {
      const segX0 = ox + i * step + roadHalf;
      const segX1 = ox + (i + 1) * step - roadHalf;
      c.b.add('g_asph', flat(segX0, sz - roadHalf, segX1, sz + roadHalf, 0.03, (px, pz) => [px / 6, pz / 6]), ch);
    }
    c.mapRects.push({ x0: ox - roadHalf, z0: sz - roadHalf, x1: ox + cols * step + roadHalf, z1: sz + roadHalf, c: '#32363e' });
  }
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j <= rows; j++) {
      if (!hasNS(i) && !hasEW(j)) continue;
      const sx = ox + i * step;
      const sz = oz + j * step;
      c.b.add('g_asph', flat(sx - roadHalf, sz - roadHalf, sx + roadHalf, sz + roadHalf, 0.03, (px, pz) => [px / 6, pz / 6]), c.chunk(sx, sz));
    }
  }

  let blockIdx = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const bx = ox + (i + 0.5) * step;
      const bz = oz + (j + 0.5) * step;
      // Never place houses over the cardinal expressways or their shoulders
      if (isOnOuterHighway(bx, bz, 44)) continue;
      const ch = c.chunk(bx, bz);
      const halfPad = step / 2 - roadHalf; // 43m
      const innerPad = halfPad - 4.2;      // 38.8m lawn inside concrete sidewalk

      // Vertical curb walls + disjoint sidewalk ring + disjoint green lawn pad (zero stacked coplanar planes!)
      c.b.add('prop', curbFrame(bx - halfPad, bz - halfPad, bx + halfPad, bz + halfPad, -0.18, 0.16, 0x9b9b96), ch);
      for (const sw of ringFlat(
        bx - halfPad, bz - halfPad, bx + halfPad, bz + halfPad,
        bx - innerPad, bz - innerPad, bx + innerPad, bz + innerPad,
        0.16, (px, pz) => [px / 4, pz / 4],
      )) {
        c.b.add('g_sidewalk', sw, ch);
      }
      c.b.add('g_grass', flat(bx - innerPad, bz - innerPad, bx + innerPad, bz + innerPad, 0.16, (px, pz) => [px / 6, pz / 6]), ch);
      c.mapRects.push({ x0: bx - halfPad, z0: bz - halfPad, x1: bx + halfPad, z1: bz + halfPad, c: '#5c784c' });

      // Corner neighborhood market / diner on every 5th suburban block so suburbs feel lived-in
      if (blockIdx % 5 === 2) {
        const sDef = allocateStore(c, 'strip');
        addBuilding(c, {
          cx: bx - 16, cz: bz - 16, w: 24.5, d: 17.5, floors: 1, style: 'brick',
          store: true, faces: 1 | 2, sign: sDef.name, roof: 'small', district: 'strip',
        });
        c.b.add('g_asph', flat(bx - 34, bz + 2, bx + 34, bz + 34, 0.21, (px, pz) => [px / 6, pz / 6]), ch);
        for (let sx = -20; sx <= 20; sx += 5) {
          c.b.add('prop', box(0.14, 0.03, 4.8, bx + sx, 0.225, bz + 24, 0xeaecef), ch);
        }
        // Small neighborhood mini-park + shade trees on the east half
        addTree(c, bx + 18, bz - 18, 0, 1.1);
        addTree(c, bx + 26, bz - 10, 3, 1.0);
        c.b.add('prop', box(2.0, 0.48, 0.55, bx + 18, 0.18, bz - 6, 0x6b4a2a), ch);
      } else {
        // Two neat rows of suburban homes facing North (-1) and South (+1) streets
        for (const row of [-1, 1]) {
          for (let h = 0; h < 3; h++) {
            const lx = bx - 24 + h * 24;
            addHouse(c, lx, bz + row * 37, row, lx - 11.5, lx + 11.5, 0);
          }
        }
      }

      // Streetlamps along north and south curbs
      addLamp(c, bx - 22, bz + halfPad - 1.2, 0, 1);
      addLamp(c, bx + 22, bz - halfPad + 1.2, 0, -1);
      blockIdx++;
    }
  }
  c.places[zone.id] = { x: (zone.x0 + zone.x1) / 2, z: (zone.z0 + zone.z1) / 2 };
}

/**
 * Hand-built rural highway gas station & roadside truck stop:
 * Grounded asphalt forecourt, illuminated steel canopy + 4 pump islands, glowing highway price pylon,
 * enterable convenience store ('shop') + roadside repair bay ('garage'), explosive barrels, and rural barn/water tower.
 */
export function addRuralGasStation(c: BCtx, st: RuralGasStationDef) {
  const ch = c.chunk(st.x, st.z);
  const col = new Collector();
  const y0 = Math.max(0, terrainHeightAt(st.x, st.z));
  const cos = Math.cos(st.yaw);
  const sin = Math.sin(st.yaw);
  const toWorld = (lx: number, lz: number): [number, number] => [
    st.x + lx * cos + lz * sin,
    st.z - lx * sin + lz * cos,
  ];

  // Grounded asphalt forecourt slab + concrete skirt (top at 0.04, cleanly 8cm below 0.12 forecourt!)
  col.add('prop', box(78, 0.56, 62, 0, -0.52, 0, 0x5c6066));
  col.add('g_asph', flat(-38, -30, 38, 30, 0.12, (px, pz) => [px / 6, pz / 6]));
  // Disjoint driveway apron linking cleanly from z=30 toward the adjacent highway (+Z local)
  col.add('g_asph', flat(-16, 30, 16, 52, 0.12, (px, pz) => [px / 6, pz / 6]));
  // Parking lines
  for (let px = -28; px <= -14; px += 3.5) {
    col.add('prop', box(0.14, 0.03, 5.2, px, 0.135, -8, 0xebedf0));
  }

  // Convenience Store & Roadside Diner building (back-left at z = -18)
  const shopX = -8, shopZ = -18, shopW = 24, shopD = 12, shopH = 4.6;
  col.add('prop', box(shopW + 0.6, 0.45, shopD + 0.6, shopX, -0.25, shopZ, 0x7b7870));
  col.add('f_brick', walls(shopW, shopH, shopD, shopX, 0.12, shopZ, 0xd9c2a8, [0, 0.25, 0.5, 0.75]));
  col.add('store', walls(shopW + 0.25, 4.1, shopD + 0.25, shopX, 0.12, shopZ, 0xfff2dc, [0.1, 0.3, 0.5, 0.7], 7, 4.2));
  col.add('prop', box(shopW + 1.4, 0.55, shopD + 1.4, shopX, shopH + 0.12, shopZ, 0x3b4048));
  col.add('emit', box(shopW + 1.5, 0.22, 0.26, shopX, shopH + 0.32, shopZ + shopD / 2 + 0.72, 0xff7b29));
  col.add('sign', sign(10.5, 1.65, shopX, shopH + 1.15, shopZ + shopD / 2 + 0.45, 0, signUV('GAS')));

  // Attached Rural Auto Repair / Tire Bay (back-right at x = +15, z = -18)
  const bayX = 16, bayZ = -18, bayW = 16, bayD = 12, bayH = 5.4;
  col.add('prop', box(bayW + 0.5, 0.45, bayD + 0.5, bayX, -0.25, bayZ, 0x7b7870));
  col.add('f_industrial', walls(bayW, bayH, bayD, bayX, 0.12, bayZ, 0xcfd6dc, [0, 0.2, 0.4, 0.6]));
  col.add('propMetal', box(bayW + 0.8, 0.5, bayD + 0.8, bayX, bayH + 0.12, bayZ, 0x4b535d));
  // Twin roll-up service bay doors
  for (const ox of [-3.8, 3.8]) {
    col.add('prop', box(5.4, 3.8, 0.24, bayX + ox, 0.12, bayZ + bayD / 2 + 0.1, 0x2c323a));
    col.add('prop', box(4.9, 3.45, 0.26, bayX + ox, 0.22, bayZ + bayD / 2 + 0.14, 0xd8a832));
    for (let k = 0; k < 6; k++) {
      col.add('prop', box(4.9, 0.05, 0.28, bayX + ox, 0.55 + k * 0.52, bayZ + bayD / 2 + 0.16, 0x8a6912));
    }
  }
  col.add('sign', sign(9.0, 1.5, bayX, bayH - 0.55, bayZ + bayD / 2 + 0.32, 0, signUV('PAY N SPRAY')));

  // Illuminated Fuel Canopy (centered at x = -2, z = +8)
  const canX = -2, canZ = 8;
  col.add('prop', box(28, 0.85, 16, canX, 5.65, canZ, 0xf2f4f7));
  col.add('prop', box(28.3, 0.55, 16.3, canX, 5.3, canZ, 0xc82d2d));
  col.add('emit', box(28.45, 0.2, 16.45, canX, 5.88, canZ, 0xffaa2b));
  // Overhead canopy LED downlights
  for (const lx of [-9, -3, 3, 9]) {
    for (const lz of [-4, 4]) {
      col.add('emit', box(1.5, 0.08, 0.8, canX + lx, 5.24, canZ + lz, 0xfff5dc));
    }
  }
  // 4 steel support columns grounded on concrete curbs
  for (const [px, pz] of [[-11, -5], [11, -5], [-11, 5], [11, 5]]) {
    col.add('propMetal', box(0.68, 5.55, 0.68, canX + px, 0.12, canZ + pz, 0xe5e8ec));
    col.add('prop', box(1.25, 0.35, 1.25, canX + px, 0.12, canZ + pz, 0xc82d2d));
    const [wx, wz] = toWorld(canX + px, canZ + pz);
    c.world.addCircle(wx, wz, 0.55, y0 + 6, 'pillar');
  }
  // 4 Fuel Pump Islands with digital displays, nozzles & protective yellow bollards
  for (const px of [-5.5, 5.5]) {
    for (const pz of [-3.2, 3.2]) {
      const ix = canX + px, iz = canZ + pz;
      col.add('prop', box(3.4, 0.22, 1.65, ix, 0.12, iz, 0x94989e));
      col.add('prop', box(1.05, 1.85, 0.65, ix, 0.34, iz, 0xc82d2d));
      col.add('prop', box(0.84, 0.52, 0.69, ix, 1.38, iz, 0x1e2b38));
      col.add('emit', box(0.68, 0.22, 0.71, ix, 1.5, iz, 0x7ef7b2));
      col.add('prop', cyl(0.11, 0.11, 0.92, ix - 1.45, 0.12, iz, 0xf2c92b, 8));
      col.add('prop', cyl(0.11, 0.11, 0.92, ix + 1.45, 0.12, iz, 0xf2c92b, 8));
      const [wx, wz] = toWorld(ix, iz);
      c.world.addCircle(wx, wz, 1.05, y0 + 2.2, 'pump');
    }
  }

  // Tall Highway Price Pylon Sign facing highway (+Z local)
  const pyX = -26, pyZ = 22;
  col.add('propMetal', cyl(0.42, 0.52, 14.5, pyX, 0.12, pyZ, 0x3b414a, 10));
  col.add('prop', box(5.4, 6.2, 0.75, pyX, 9.2, pyZ, 0x1c222b));
  col.add('emit', box(5.6, 0.22, 0.85, pyX, 15.35, pyZ, 0xffaa2b));
  col.add('sign', sign(4.9, 2.2, pyX, 13.6, pyZ + 0.42, 0, signUV('GAS')));
  // Digital fuel price bars
  for (let row = 0; row < 3; row++) {
    col.add('emit', box(3.6, 0.42, 0.12, pyX, 10.2 + row * 0.95, pyZ + 0.42, row === 2 ? 0x62ff9b : 0xff6b35));
  }
  const [pwx, pwz] = toWorld(pyX, pyZ);
  c.world.addCircle(pwx, pwz, 0.75, y0 + 15, 'pole');

  // Rural roadside detail: timber water tower & perimeter ranch fence behind the station
  const wtX = 28, wtZ = -20;
  for (const [lx, lz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
    col.add('wood', box(0.26, 7.2, 0.26, wtX + lx, 0.12, wtZ + lz, 0x6d5034));
  }
  col.add('wood', cyl(2.4, 2.5, 3.8, wtX, 7.2, wtZ, 0x856342, 12));
  col.add('propMetal', cone(2.75, 1.5, wtX, 11.0, wtZ, 0x5c646d, 12));
  const [wtwx, wtwz] = toWorld(wtX, wtZ);
  c.world.addCircle(wtwx, wtwz, 2.6, y0 + 12.5, 'watertower');

  // Rural split-rail timber fence along the back edge
  for (let fx = -34; fx <= 34; fx += 4) {
    col.add('wood', box(0.18, 1.25, 0.18, fx, 0.12, -28.5, 0x7a5938));
  }
  col.add('wood', box(68, 0.12, 0.08, 0, 0.62, -28.5, 0x8a6642));
  col.add('wood', box(68, 0.12, 0.08, 0, 1.12, -28.5, 0x8a6642));

  if (y0 !== 0) {
    for (const it of col.items) it[1].translate(0, y0, 0);
  }
  col.flush(c.b, st.x, st.z, st.yaw, ch);

  // World colliders for shop & repair bay (axis-aligned bounding footprint around rotated centers)
  const [sWx, sWz] = toWorld(shopX, shopZ);
  const [bWx, bWz] = toWorld(bayX, bayZ);
  const sRadX = Math.abs(shopW * cos) / 2 + Math.abs(shopD * sin) / 2;
  const sRadZ = Math.abs(shopW * sin) / 2 + Math.abs(shopD * cos) / 2;
  c.world.addBox(sWx - sRadX, sWx + sRadX, sWz - sRadZ, sWz + sRadZ, y0 + shopH + 0.6, 'rural_gas_shop');
  const bRadX = Math.abs(bayW * cos) / 2 + Math.abs(bayD * sin) / 2;
  const bRadZ = Math.abs(bayW * sin) / 2 + Math.abs(bayD * cos) / 2;
  c.world.addBox(bWx - bRadX, bWx + bRadX, bWz - bRadZ, bWz + bRadZ, y0 + bayH + 0.6, 'rural_gas_bay');

  // Enterable doors for both the rural convenience store and the repair garage
  const [sdx, sdz] = toWorld(shopX, shopZ + shopD / 2 + 1.0);
  c.doors.push({ x: sdx, z: sdz, yaw: st.yaw, name: st.name, kind: 'shop' });
  const [bdx, bdz] = toWorld(bayX, bayZ + bayD / 2 + 1.1);
  c.doors.push({ x: bdx, z: bdz, yaw: st.yaw, name: `${st.name} GARAGE`, kind: 'garage' });

  // Explosive fuel barrels beside the repair bay + roadside lamp
  const [ex1, ez1] = toWorld(25.5, -14);
  const [ex2, ez2] = toWorld(26.8, -13.2);
  c.props.push({ kind: 'xbarrel', x: ex1, z: ez1 }, { kind: 'xbarrel', x: ex2, z: ez2 });
  const [lx, lz] = toWorld(22, 22);
  addLamp(c, lx, lz, -sin, -cos);

  c.mapRects.push({ x0: st.x - 42, z0: st.z - 34, x1: st.x + 42, z1: st.z + 34, c: '#c87d28' });
  c.places[st.id] = { x: st.x, z: st.z };
}

/**
 * Landmark 750-foot (228.6m) twisted steel-and-glass skyscraper: THE CATHEDRAL OF COMMERCE.
 * Features a 4-story Grand Mall podium, 12 progressively twisted glass-and-steel tower tiers,
 * massive external structural steel megacolumns & X-bracing trusses, 56 projecting sky balconies,
 * and a crowned 750-foot panoramic observatory frame.
 */
export function addCathedralOfCommerce(c: BCtx, bx: number, bz: number) {
  const ch = c.chunk(bx, bz);
  const podiumW = 46;
  const podiumD = 42;
  const podiumH = 15.6;

  // Landscaped travertine plaza deck & twin reflecting pools flanking the main entrance
  c.b.add('conc', box(82, 0.34, 82, bx, 0, bz, 0xd8d3c8), ch);
  for (const sx of [-28, 28]) {
    c.b.add('prop', box(12, 0.55, 18, bx + sx, 0.2, bz + 26, 0xb8b2a6), ch);
    c.b.add('water', flat(bx + sx - 5.2, bz + 17.8, bx + sx + 5.2, bz + 34.2, 0.72, () => [0, 0]), ch);
    c.world.addBox(bx + sx - 6, bx + sx + 6, bz + 17, bz + 35, 0.9);
  }
  for (const [tx, tz] of [[-35, -34], [35, -34], [-35, 36], [35, 36], [-18, 36], [18, 36]]) {
    addTree(c, bx + tx, bz + tz, 3, 1.05);
  }

  // 4-Story Grand Mall Podium Base
  c.b.add('f_glass', walls(podiumW, podiumH, podiumD, bx, 0.2, bz, 0xbfe2f5, [0, 0.25, 0.5, 0.75]), ch);
  c.b.add('propMetal', box(podiumW + 1.4, 0.75, podiumD + 1.4, bx, podiumH + 0.1, bz, 0x262f3b), ch);
  c.b.add('emit', box(podiumW + 1.5, 0.24, podiumD + 1.5, bx, podiumH + 0.85, bz, 0x38bdf8), ch);
  // Massive steel colonnade ribs around podium
  for (let i = -3; i <= 3; i++) {
    const ox = i * 7.2;
    c.b.add('propMetal', box(0.95, podiumH, 1.1, bx + ox, 0.2, bz + podiumD / 2 + 0.3, 0x2a3340), ch);
    c.b.add('propMetal', box(0.95, podiumH, 1.1, bx + ox, 0.2, bz - podiumD / 2 - 0.3, 0x2a3340), ch);
  }
  // Monumental cantilevered glass-and-steel south entrance canopy, AUTOMATIC SLIDING GLASS LOBBY DOORS & ground-level Mall Plaza!
  const frontZ = bz + podiumD / 2;
  c.b.add('propMetal', box(20, 0.65, 8.6, bx, 6.2, frontZ + 4.3, 0x1e2630), ch);
  c.b.add('glass', box(19.2, 0.14, 8.0, bx, 6.0, frontZ + 4.2, 0x9ad4f2), ch);
  for (const sx of [-9.0, 9.0]) {
    c.b.add('propMetal', box(0.75, 6.2, 0.75, bx + sx, 0.2, frontZ + 7.8, 0x262f3b), ch);
    c.world.addCircle(bx + sx, frontZ + 7.8, 0.55, 6.4, 'column');
  }
  // Grand Recessed Sliding Glass Lobby Doors & brushed-aluminum sensor header
  c.b.add('propMetal', box(6.6, 0.36, 0.52, bx, 3.38, frontZ + 0.32, 0x334155), ch);
  c.b.add('emit', box(5.8, 0.08, 0.10, bx, 3.28, frontZ + 0.56, 0xf8fbff), ch);
  for (const side of [-1, 1]) {
    c.b.add('propMetal', box(0.24, 3.35, 0.45, bx + side * 3.2, 0.2, frontZ + 0.32, 0x334155), ch);
    // Sliding glass leaves slightly parted inviting pedestrians inside
    c.b.add('glass', box(1.48, 3.12, 0.08, bx + side * 1.42, 0.24, frontZ + 0.32, 0x8cd2f0), ch);
    c.b.add('propMetal', box(1.52, 0.07, 0.11, bx + side * 1.42, 1.65, frontZ + 0.32, 0x94a3b8), ch);
    c.b.add('propMetal', box(0.08, 0.75, 0.14, bx + side * 0.76, 1.25, frontZ + 0.36, 0xe2e8f0), ch);
  }
  // Ground-level Mall Plaza Flagship Storefronts (Nova Couture Clothing, Urban Threads, Atrium Cafe, iFruit) + Outdoor Cafe Tables
  for (const [ox, accentCol] of [[-16.5, 0xec4899], [16.5, 0x38bdf8]] as [number, number][]) {
    c.b.add('glass', box(11.4, 4.4, 0.18, bx + ox, 0.35, frontZ + 0.28, 0xa8dcf5), ch);
    c.b.add('propMetal', box(11.8, 0.28, 2.2, bx + ox, 4.75, frontZ + 1.1, 0x1e293b), ch);
    c.b.add('emit', box(11.2, 0.22, 0.12, bx + ox, 4.92, frontZ + 2.15, accentCol), ch);
    // Outdoor plaza cafe tables & umbrella seating
    for (const tx of [-3.2, 3.2]) {
      const px = bx + ox + tx, pz = frontZ + 6.5;
      c.b.add('propMetal', cyl(0.06, 0.32, 0.78, px, 0.32, pz, 0x334155, 8), ch);
      c.b.add('prop', cyl(0.75, 0.75, 0.06, px, 1.08, pz, 0xf8fafc, 12), ch);
      c.b.add('propMetal', cyl(0.04, 0.04, 2.45, px, 0.34, pz, 0x64748b, 6), ch);
      c.b.add('prop', cone(1.35, 0.42, px, 2.68, pz, ox < 0 ? 0xdb2777 : 0x0284c7, 8), ch);
    }
  }
  c.b.add('sign', sign(15.5, 2.35, bx, 7.6, frontZ + 8.55, 0, signUV('CATHEDRAL OF COMMERCE')), ch);
  c.b.add('sign', sign(18.0, 2.8, bx, podiumH - 2.2, frontZ + 0.55, 0, signUV('CATHEDRAL OF COMMERCE')), ch);

  // 12 Progressively Twisted Steel-and-Glass Skyscraper Tiers rising to 228.6m (750.0 feet!)
  const TIERS = 12;
  const TIER_H = (228.6 - podiumH) / TIERS; // 17.75m per tier -> exact 228.6m top!
  const steelDark = 0x202833;
  const steelFrame = 0x354152;
  const steelBright = 0x7b8a9b;
  for (let t = 0; t < TIERS; t++) {
    const y0 = podiumH + t * TIER_H;
    const progress = t / (TIERS - 1);
    const tw = 34.5 - progress * 8.5; // gentle aerodynamic taper from 34.5m -> 26.0m
    const td = 32.5 - progress * 7.5;
    const yaw = t * 0.044; // graceful ~28° architectural twist over 750 feet!
    const col = new Collector();

    // Reflective steel-blue plated curtain wall core
    const glassTint = t % 2 === 0 ? 0xaed4ec : 0x9ec8e4;
    col.add('f_glass', walls(tw, TIER_H, td, 0, 0, 0, glassTint, [0, 0.25, 0.5, 0.75]));

    // Massive external structural steel frame: 4 corner megacolumns + perimeter ring girders
    // Cap top-tier columns below skydeck slab so nothing protrudes or z-fights with the 750ft walkable deck
    const cw = 1.42;
    const colH = t === TIERS - 1 ? TIER_H - 1.48 : TIER_H + 0.35;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        col.add('propMetal', box(cw, colH, cw, sx * (tw / 2 + 0.26), 0, sz * (td / 2 + 0.26), steelDark));
      }
    }
    // Horizontal heavy steel transfer ring beam & sky-floor spandrel slabs
    col.add('propMetal', box(tw + 1.4, 0.85, td + 1.4, 0, 0, 0, steelDark));
    col.add('propMetal', box(tw + 0.9, 0.38, td + 0.9, 0, TIER_H * 0.5, 0, steelFrame));
    if (t % 3 === 2) {
      col.add('emit', box(tw + 1.15, 0.22, td + 1.15, 0, TIER_H - 0.35, 0, 0x5ee6ff));
    }

    // External diagonal steel X-bracing beams across all 4 faces (massive architectural exoskeleton!)
    const diagLenX = Math.hypot(tw * 0.92, TIER_H * 0.92);
    const diagAngX = Math.atan2(TIER_H * 0.92, tw * 0.92);
    for (const sz of [-1, 1]) {
      for (const dir of [-1, 1]) {
        const beam = new THREE.BoxGeometry(diagLenX, 0.42, 0.38);
        col.add('propMetal', finish(beam, steelFrame, {
          x: 0, y: TIER_H * 0.5, z: sz * (td / 2 + 0.42), rz: dir * diagAngX,
        }));
      }
    }
    const diagLenZ = Math.hypot(td * 0.92, TIER_H * 0.92);
    const diagAngZ = Math.atan2(TIER_H * 0.92, td * 0.92);
    for (const sx of [-1, 1]) {
      for (const dir of [-1, 1]) {
        const beam = new THREE.BoxGeometry(0.38, 0.42, diagLenZ);
        col.add('propMetal', finish(beam, steelFrame, {
          x: sx * (tw / 2 + 0.42), y: TIER_H * 0.5, z: 0, rx: dir * diagAngZ,
        }));
      }
    }

    // Projecting steel-and-glass sky balconies on all 4 faces (skip south face on tiers hosting real walkable sky balconies)
    const hasRealSouthBalcony = t === 1 || t === 4 || t === 7 || t === 10;
    const balW = Math.min(9.5, tw * 0.34);
    const balY = TIER_H * 0.46;
    for (const sz of [-1, 1]) {
      if (sz === 1 && hasRealSouthBalcony) continue;
      const offX = (t % 2 === 0 ? 1 : -1) * (tw * 0.16);
      const bzBal = sz * (td / 2 + 1.15);
      col.add('propMetal', box(balW, 0.24, 2.2, offX, balY, bzBal, steelBright));
      col.add('glass', box(balW, 1.02, 0.08, offX, balY + 0.24, sz * (td / 2 + 2.18), 0xaedcf2));
      col.add('propMetal', box(balW + 0.12, 0.09, 0.12, offX, balY + 1.26, sz * (td / 2 + 2.18), steelDark));
      // Secondary corner sky-terrace balcony
      const offX2 = -offX;
      const by2 = TIER_H * 0.12;
      col.add('propMetal', box(balW * 0.72, 0.22, 1.85, offX2, by2, sz * (td / 2 + 0.98), steelBright));
      col.add('glass', box(balW * 0.72, 0.98, 0.08, offX2, by2 + 0.22, sz * (td / 2 + 1.84), 0xaedcf2));
    }
    for (const sx of [-1, 1]) {
      const offZ = (t % 2 === 0 ? -1 : 1) * (td * 0.16);
      const bxBal = sx * (tw / 2 + 1.15);
      col.add('propMetal', box(2.2, 0.24, balW, bxBal, balY, offZ, steelBright));
      col.add('glass', box(0.08, 1.02, balW, sx * (tw / 2 + 2.18), balY + 0.24, offZ, 0xaedcf2));
      col.add('propMetal', box(0.12, 0.09, balW + 0.12, sx * (tw / 2 + 2.18), balY + 1.26, offZ, steelDark));
    }

    for (const it of col.items) it[1].translate(0, y0, 0);
    col.flush(c.b, bx, bz, yaw, ch);
  }

  // 750-Foot REAL Open-Air Observation Skydeck (true 360-degree San Nova view, Broken Fence Skydiving Gap & Parachute Closet!)
  const deckY = 228.8;
  const deckW = 29.2;
  const deckD = 28.2;
  const hw = deckW / 2;
  const hd = deckD / 2;
  const gapHalf = 2.6; // 5.2m broken-fence skydiving jump opening centered on the south ocean-facing rim

  // Strictly non-coplanar charcoal steel structural base (top = deckY - 0.16) + travertine skydeck (top = deckY) -> ZERO z-fighting!
  c.b.add('propMetal', box(deckW + 0.8, 1.24, deckD + 0.8, bx, deckY - 1.4, bz, steelDark), ch);
  c.b.add('prop', box(deckW - 0.2, 0.16, deckD - 0.2, bx, deckY - 0.16, bz, 0xd8d2c6), ch);
  c.b.add('emit', box(deckW + 0.9, 0.24, deckD + 0.9, bx, deckY - 0.62, bz, 0xffe082), ch);

  // Perimeter waist-high glass & steel safety railings on North, West, East, and South (broken in the center of South!)
  const railH = 1.26;
  const addFenceSeg = (x0: number, z0: number, x1: number, z1: number, addCol = true) => {
    const cxS = (x0 + x1) / 2;
    const czS = (z0 + z1) / 2;
    const segW = Math.max(0.14, Math.abs(x1 - x0));
    const segD = Math.max(0.14, Math.abs(z1 - z0));
    const isNS = segW >= segD;
    c.b.add('glass', box(isNS ? segW : 0.08, railH - 0.16, isNS ? 0.08 : segD, cxS, deckY + 0.06, czS, 0xa8dcf4), ch);
    c.b.add('propMetal', box(isNS ? segW + 0.06 : 0.14, 0.09, isNS ? 0.14 : segD + 0.06, cxS, deckY + railH - 0.05, czS, steelDark), ch);
    c.b.add('propMetal', box(isNS ? segW + 0.06 : 0.12, 0.07, isNS ? 0.12 : segD + 0.06, cxS, deckY + 0.58, czS, steelFrame), ch);
    const len = isNS ? segW : segD;
    const posts = Math.max(2, Math.round(len / 3.4) + 1);
    for (let pi = 0; pi < posts; pi++) {
      const t = posts === 1 ? 0.5 : pi / (posts - 1);
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      c.b.add('propMetal', box(0.12, railH + 0.04, 0.12, px, deckY, pz, steelDark), ch);
    }
    if (addCol) {
      c.world.addBox(
        Math.min(x0, x1) - 0.22,
        Math.max(x0, x1) + 0.22,
        Math.min(z0, z1) - 0.22,
        Math.max(z0, z1) + 0.22,
        deckY + railH + 0.22,
        'rooftop_fence',
        deckY,
      );
    }
  };
  const rimN = bz - hd + 0.35;
  const rimS = bz + hd - 0.35;
  const rimW = bx - hw + 0.35;
  const rimE = bx + hw - 0.35;
  addFenceSeg(rimW, rimN, rimE, rimN, true); // North railing
  addFenceSeg(rimW, rimN, rimW, rimS, true); // West railing
  addFenceSeg(rimE, rimN, rimE, rimS, true); // East railing
  // South ocean-view railing split cleanly around the 5.2m BROKEN FENCE SKYDIVING GAP!
  addFenceSeg(rimW, rimS, bx - gapHalf, rimS, true);
  addFenceSeg(bx + gapHalf, rimS, rimE, rimS, true);

  // === BROKEN FENCE SKYDIVING EASTER EGG (bent-outward rails, cracked tilted glass, yellow/black caution cones) ===
  // Left snapped rail bent outward over the 750ft drop
  c.b.add('propMetal', box(1.15, 0.09, 0.14, bx - gapHalf + 0.45, deckY + 1.05, rimS + 0.28, steelDark, -0.45, 0.22, -0.32), ch);
  c.b.add('propMetal', box(0.12, 1.18, 0.12, bx - gapHalf - 0.02, deckY, rimS + 0.12, steelDark, 0, 0.28, -0.14), ch);
  c.b.add('glass', box(0.95, 0.68, 0.07, bx - gapHalf + 0.35, deckY + 0.08, rimS + 0.18, 0x9cd4ee, -0.42, 0.28, -0.24), ch);
  // Right snapped rail bent outward over the 750ft drop
  c.b.add('propMetal', box(1.25, 0.09, 0.14, bx + gapHalf - 0.48, deckY + 0.96, rimS + 0.32, steelDark, 0.48, 0.26, 0.36), ch);
  c.b.add('propMetal', box(0.12, 1.16, 0.12, bx + gapHalf + 0.02, deckY, rimS + 0.14, steelDark, 0, 0.32, 0.18), ch);
  c.b.add('glass', box(0.85, 0.56, 0.07, bx + gapHalf - 0.32, deckY + 0.06, rimS + 0.16, 0x9cd4ee, 0.38, 0.22, 0.30), ch);
  // Yellow/black painted floor caution stripe & bright orange safety cones flanking the broken fence gap
  c.b.add('prop', box(gapHalf * 2 + 1.2, 0.03, 0.42, bx, deckY + 0.035, rimS - 0.55, 0xfacc15), ch);
  for (const sx of [-gapHalf - 0.55, gapHalf + 0.55]) {
    c.b.add('prop', box(0.46, 0.06, 0.46, bx + sx, deckY, rimS - 1.05, 0x18181b), ch);
    c.b.add('prop', cone(0.20, 0.72, bx + sx, deckY + 0.06, rimS - 1.05, 0xf97316, 8), ch);
    c.b.add('prop', cyl(0.12, 0.15, 0.14, bx + sx, deckY + 0.34, rimS - 1.05, 0xf8fafc, 8), ch);
  }
  // Viewing binoculars mounted along the intact south & west observation deck rims
  for (const [bix, biz] of [[bx - 7.8, rimS - 0.85], [bx + 7.8, rimS - 0.85], [rimW + 0.9, bz + 1.2]] as [number, number][]) {
    c.b.add('propMetal', cyl(0.08, 0.11, 1.38, bix, deckY, biz, 0x475569, 8), ch);
    c.b.add('propMetal', box(0.36, 0.18, 0.42, bix, deckY + 1.38, biz, 0x94a3b8), ch);
  }

  // === ROOFTOP EXPRESS ELEVATOR BULKHEAD & ARCHITECTURAL CROWN SPIRE (North-West deck) ===
  const elevX = bx - 4.2;
  const elevZ = bz - 9.2;
  c.b.add('propMetal', box(7.8, 4.4, 6.2, elevX, deckY, elevZ, steelDark), ch);
  c.b.add('f_glass', box(6.6, 3.2, 0.18, elevX, deckY + 0.4, elevZ + 3.12, 0x8cc8e6), ch);
  c.b.add('propMetal', box(2.2, 2.6, 0.16, elevX, deckY, elevZ + 3.16, 0x1e293b), ch);
  c.b.add('emit', box(3.2, 0.24, 0.12, elevX, deckY + 2.95, elevZ + 3.18, 0xffe082), ch);
  c.b.add('propMetal', box(8.6, 0.65, 6.9, elevX, deckY + 4.4, elevZ, steelFrame), ch);
  c.b.add('emit', box(8.8, 0.26, 7.1, elevX, deckY + 5.05, elevZ, 0xffe082), ch);
  // Iconic Cathedral rooftop spire + aviation beacon rising from elevator core
  c.b.add('propMetal', cyl(0.28, 0.62, 18.5, elevX, deckY + 5.05, elevZ, 0x9aa6b4, 8), ch);
  c.b.add('red', sph(0.55, elevX, deckY + 23.7, elevZ, 0xff2626), ch);
  c.world.addBox(elevX - 4.0, elevX + 4.0, elevZ - 3.2, elevZ + 3.2, deckY + 5.4, 'rooftop_bulkhead', deckY);

  // === ROOFTOP UTILITY CLOSET WITH SKYDIVING PARACHUTE PACK (North-East deck) ===
  const clX = bx + 6.6;
  const clZ = bz - 9.2;
  // Back, left, right walls & ceiling of the closet (front open so player sees the parachute right inside!)
  c.b.add('propMetal', box(3.4, 3.1, 0.24, clX, deckY, clZ - 1.35, 0x334155), ch);
  c.b.add('propMetal', box(0.24, 3.1, 2.9, clX - 1.62, deckY, clZ, 0x334155), ch);
  c.b.add('propMetal', box(0.24, 3.1, 2.9, clX + 1.62, deckY, clZ, 0x334155), ch);
  c.b.add('propMetal', box(3.6, 0.28, 3.1, clX, deckY + 3.05, clZ, steelDark), ch);
  // Ajar brushed-steel closet door swung wide open on the left jamb
  c.b.add('propMetal', box(1.45, 2.45, 0.08, clX - 1.15, deckY, clZ + 1.98, 0x475569, -1.08), ch);
  // Warm interior closet light strip & steel utility shelf
  c.b.add('emit', box(2.2, 0.08, 0.22, clX, deckY + 2.92, clZ + 0.1, 0xfff3c4), ch);
  c.b.add('propMetal', box(2.8, 0.08, 0.72, clX, deckY + 0.96, clZ - 0.82, 0x64748b), ch);
  c.b.add('propMetal', box(2.8, 0.08, 0.72, clX, deckY + 1.92, clZ - 0.82, 0x64748b), ch);
  // Sculpted High-Visibility Skydiving Parachute Rig resting prominently on the shelf!
  c.b.add('prop', box(0.56, 0.72, 0.28, clX + 0.12, deckY + 1.04, clZ - 0.74, 0xf97316), ch);
  c.b.add('prop', box(0.46, 0.24, 0.30, clX + 0.12, deckY + 1.54, clZ - 0.73, 0x1d4ed8), ch);
  c.b.add('prop', box(0.10, 0.64, 0.06, clX - 0.06, deckY + 1.08, clZ - 0.58, 0x18181b), ch);
  c.b.add('prop', box(0.10, 0.64, 0.06, clX + 0.30, deckY + 1.08, clZ - 0.58, 0x18181b), ch);
  c.b.add('emit', box(0.14, 0.08, 0.08, clX + 0.32, deckY + 1.38, clZ - 0.55, 0xfef08a), ch); // Bright ripcord handle
  // Safety helmet & emergency duffel on upper shelf
  c.b.add('prop', sph(0.20, clX - 0.68, deckY + 2.18, clZ - 0.76, 0xe11d48, 1, 0.9, 1, 10), ch);
  c.b.add('prop', box(0.86, 0.42, 0.44, clX + 0.52, deckY + 2.00, clZ - 0.78, 0x0f766e), ch);
  c.world.addBox(clX - 1.75, clX + 1.75, clZ - 1.5, clZ - 0.45, deckY + 3.3, 'rooftop_closet', deckY);

  // Walkable Cathedral deck + tower shaft collider (matching skydeck footprint so broken fence drops straight into 750ft freefall!) + lower 4-story podium collider
  c.world.addBox(bx - podiumW / 2 - 0.4, bx + podiumW / 2 + 0.4, bz - podiumD / 2 - 0.4, bz + podiumD / 2 + 0.4, podiumH + 0.85, 'cathedral_podium');
  c.world.addBox(bx - hw - 0.15, bx + hw + 0.15, bz - hd - 0.15, bz + hd + 0.15, deckY, 'cathedral');
  pushRect(c, bx, bz, podiumW, podiumD, '#3b82f6');

  // === 4 REAL WALKABLE EXTERIOR CATHEDRAL SKY BALCONIES (True Panoramic Views Over Live San Nova!) ===
  const cathedralBalconies: BalconyAnchor[] = [];
  const cathedralBalSpecs = [
    { tier: 1, floorIndex: 4, floorLabel: '5F · Mall Sky Terrace Balcony', y: 44.0 },
    { tier: 4, floorIndex: 11, floorLabel: '12F · Corporate Sky Balcony', y: 96.0 },
    { tier: 7, floorIndex: 17, floorLabel: '18F · Sky Residence Balcony', y: 148.0 },
    { tier: 10, floorIndex: 23, floorLabel: '24F · Penthouse Sky Balcony', y: 198.0 },
  ];
  const cathedralRooftop: RooftopAnchor = {
    cx: bx,
    cz: bz,
    y: deckY,
    x0: bx - hw,
    x1: bx + hw,
    z0: bz - hd,
    z1: bz + hd,
    doorX: elevX,
    doorZ: elevZ + 4.4,
    doorYaw: 0,
    hasBrokenFence: true,
    closetX: clX,
    closetZ: clZ + 1.6,
    balconies: cathedralBalconies,
  };
  for (const bs of cathedralBalSpecs) {
    const prog = bs.tier / TIERS;
    const twT = 34.5 - prog * 8.5;
    const tdT = 32.5 - prog * 7.5;
    const yawT = bs.tier * 0.044;
    const southExtent = Math.abs(Math.sin(yawT)) * (twT / 2 + 0.5) + Math.abs(Math.cos(yawT)) * (tdT / 2 + 0.5);
    const balW = 14.0;
    const balDepth = 4.2;
    const zInner = bz + southExtent - 0.4;
    const zOuter = zInner + balDepth;
    const zMid = (zInner + zOuter) * 0.5;
    const bY = bs.y;
    // Strictly non-coplanar cantilevered steel structure + warm teak/travertine deck slab
    c.b.add('propMetal', box(balW + 0.5, 0.42, balDepth + 0.4, bx, bY - 0.56, zMid, steelDark), ch);
    c.b.add('wood', box(balW, 0.14, balDepth, bx, bY - 0.14, zMid, 0xb88b5a), ch);
    c.b.add('emit', box(balW + 0.55, 0.10, 0.14, bx, bY - 0.28, zOuter + 0.18, 0xffe082), ch);
    // Tempered glass + steel outer and side railings
    c.b.add('glass', box(balW - 0.16, 1.06, 0.08, bx, bY + 0.06, zOuter - 0.08, 0xa8dcf4), ch);
    c.b.add('propMetal', box(balW + 0.08, 0.09, 0.12, bx, bY + 1.14, zOuter - 0.08, steelDark), ch);
    for (const sx of [-balW / 2 + 0.08, balW / 2 - 0.08]) {
      c.b.add('glass', box(0.08, 1.06, balDepth - 0.12, bx + sx, bY + 0.06, zMid, 0xa8dcf4), ch);
      c.b.add('propMetal', box(0.12, 0.09, balDepth + 0.06, bx + sx, bY + 1.14, zMid, steelDark), ch);
      c.b.add('propMetal', box(0.12, 1.18, 0.12, bx + sx, bY, zOuter - 0.08, steelDark), ch);
    }
    // Sliding glass patio return doorway on the north back wall of the balcony
    c.b.add('propMetal', box(3.8, 2.75, 0.24, bx, bY, zInner + 0.14, steelDark), ch);
    c.b.add('glass', box(3.3, 2.48, 0.08, bx, bY + 0.06, zInner + 0.24, 0x8cc8e6), ch);
    c.b.add('emit', box(3.4, 0.10, 0.10, bx, bY + 2.66, zInner + 0.26, 0xffe082), ch);
    // Brass viewing binoculars + side lounge chairs keeping the center vista completely wide open
    c.b.add('propMetal', cyl(0.07, 0.10, 1.32, bx - 4.4, bY, zOuter - 0.65, 0x475569, 8), ch);
    c.b.add('propMetal', box(0.32, 0.16, 0.36, bx - 4.4, bY + 1.32, zOuter - 0.65, 0xd4a373), ch);
    c.b.add('propMetal', cyl(0.07, 0.10, 1.32, bx + 4.4, bY, zOuter - 0.65, 0x475569, 8), ch);
    c.b.add('propMetal', box(0.32, 0.16, 0.36, bx + 4.4, bY + 1.32, zOuter - 0.65, 0xd4a373), ch);
    for (const sx of [-5.6, 5.6]) {
      c.b.add('wood', box(0.85, 0.42, 0.85, bx + sx, bY, zMid, 0x8a6440), ch);
      c.b.add('prop', box(0.76, 0.12, 0.76, bx + sx, bY + 0.42, zMid, 0xf3ece2), ch);
    }
    // Walkable balcony deck collider + perimeter safety railing colliders
    c.world.addBox(bx - balW / 2, bx + balW / 2, zInner, zOuter, bY, 'balcony_deck', bY - 0.62);
    c.world.addBox(bx - balW / 2, bx + balW / 2, zOuter - 0.26, zOuter + 0.08, bY + 1.32, 'rooftop_fence', bY);
    c.world.addBox(bx - balW / 2 - 0.08, bx - balW / 2 + 0.24, zInner, zOuter, bY + 1.32, 'rooftop_fence', bY);
    c.world.addBox(bx + balW / 2 - 0.24, bx + balW / 2 + 0.08, zInner, zOuter, bY + 1.32, 'rooftop_fence', bY);
    c.world.addBox(bx - balW / 2, bx + balW / 2, zInner - 0.2, zInner + 0.22, bY + 2.8, 'rooftop_fence', bY);
    const balAnchor: BalconyAnchor = {
      floorIndex: bs.floorIndex,
      floorLabel: bs.floorLabel,
      x: bx,
      y: bY,
      z: zInner + 2.15,
      yaw: 0,
      doorX: bx,
      doorZ: zInner + 0.72,
      minX: bx - balW / 2,
      maxX: bx + balW / 2,
      minZ: zInner,
      maxZ: zOuter,
    };
    cathedralBalconies.push(balAnchor);
    c.doors.push({
      x: balAnchor.doorX,
      y: bY,
      z: balAnchor.doorZ,
      yaw: 0,
      name: 'CATHEDRAL OF COMMERCE (750 FT)',
      kind: 'cathedral',
      isBalconyAccess: true,
      balconyFloorIdx: bs.floorIndex,
      rooftop: cathedralRooftop,
    });
  }
  c.places.cathedral = { x: bx, z: frontZ + 12 };
  c.places.cathedralRoof = { x: bx, y: deckY, z: bz + 3.2, yaw: 0 };
  c.places.cathedralBalcony = {
    x: cathedralBalconies[2].x,
    y: cathedralBalconies[2].y,
    z: cathedralBalconies[2].z,
    yaw: 0,
  };
  c.places.parachuteCloset = { x: clX, y: deckY, z: clZ + 1.6 };
  c.places.brokenFence = { x: bx, y: deckY, z: rimS };

  // Street-level Cathedral lobby door + real 750ft rooftop elevator bulkhead return door
  c.doors.push({
    x: bx,
    z: frontZ + 1.8,
    yaw: 0,
    name: 'CATHEDRAL OF COMMERCE (750 FT)',
    kind: 'cathedral',
    rooftop: cathedralRooftop,
  });
  c.doors.push({
    x: elevX,
    y: deckY,
    z: elevZ + 4.2,
    yaw: 0,
    name: 'CATHEDRAL OF COMMERCE (750 FT)',
    kind: 'cathedral',
    isRoofAccess: true,
    rooftop: cathedralRooftop,
  });
}

/**
 * Standalone flagship commercial storefront for FreshMart 24/7 Grocery or San Nova Cycles & Moto Showroom.
 */
export function addFlagshipShop(c: BCtx, cx: number, cz: number, kind: 'grocery' | 'bikeshop') {
  const name = kind === 'grocery' ? 'FRESHMART 24/7 GROCERY' : 'SAN NOVA CYCLES & MOTO';
  const style: FacadeStyle = kind === 'grocery' ? 'brick' : 'glass';
  const neon = kind === 'grocery' ? 0x22c55e : 0xf97316;
  const r = addBuilding(c, {
    cx, cz, w: 28, d: 22, floors: 2, style, store: true, faces: 1, sign: name, roof: 'small', neonTrim: neon,
  });
  const ch = c.chunk(cx, cz);
  const frontZ = cz + r.d / 2;
  // Bright entrance canopy & parking apron
  c.b.add('propMetal', box(12, 0.35, 3.6, cx, 3.7, frontZ + 1.8, kind === 'grocery' ? 0x15803d : 0x1e293b), ch);
  c.b.add('emit', box(12.2, 0.16, 0.18, cx, 3.85, frontZ + 3.6, neon), ch);
  c.places[kind] = { x: cx, z: frontZ + 6.5 };
}


