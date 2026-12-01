// Procedural Rural Farms, Agricultural Crop Fields, Dense Forest Undergrowth & Countryside Terrain Detail.
// All structures are composite multi-part 3D geometry batched into existing spatial chunks with grounded foundations.
import {
  FARM_ZONES,
  FOREST_ZONES,
  Rng,
  farmAt,
  isInSuburbanZone,
  isOceanAt,
  isOnOuterHighway,
  nearestRuralGasStation,
  terrainHeightAt,
  DECK,
} from './config';
import { box, cone, cyl, sph } from './geo';
import type { BCtx } from './buildings';
import { addShrub } from './buildings';

function groundY(x: number, z: number): number {
  return Math.max(0, terrainHeightAt(x, z));
}

/** Builds a classic multi-part red timber barn with white trim, gable roof, hayloft window, cross-braced double doors & roof cupola. */
function addRedBarn(c: BCtx, x: number, z: number, yaw: number) {
  const y0 = groundY(x, z);
  const ch = c.chunk(x, z);
  const barnRed = 0x9c2c24;
  const trimWhite = 0xf4f1ea;
  const roofDark = 0x3b3f46;
  const woodDark = 0x5c3e26;

  // Grounded stone foundation plinth (prevents any floating on gentle slopes)
  c.b.add('conc', box(15.2, 1.4, 21.2, x, y0 - 0.8, z, 0x86817a, yaw), ch);
  // Main lower barn walls
  c.b.add('prop', box(14.4, 6.4, 20.4, x, y0 + 0.4, z, barnRed, yaw), ch);
  // Corner vertical white trim boards
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const toW = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];

  for (const sx of [-7.1, 7.1]) {
    for (const sz of [-10.1, 10.1]) {
      const [px, pz] = toW(sx, sz);
      c.b.add('prop', box(0.45, 6.6, 0.45, px, y0 + 0.35, pz, trimWhite, yaw), ch);
    }
  }
  // Gambrel / pitched gable roof tiers (wide overhanging eaves + upper peak ridge)
  c.b.add('prop', box(15.6, 2.2, 21.4, x, y0 + 6.7, z, roofDark, yaw), ch);
  c.b.add('prop', box(11.4, 1.9, 21.2, x, y0 + 8.7, z, roofDark, yaw), ch);
  c.b.add('prop', box(6.2, 1.35, 21.0, x, y0 + 10.4, z, roofDark, yaw), ch);
  // White fascia gable trim at front & back
  for (const sz of [-10.55, 10.55]) {
    const [fx, fz] = toW(0, sz);
    c.b.add('prop', box(14.8, 0.34, 0.28, fx, y0 + 6.75, fz, trimWhite, yaw), ch);
    // Double barn doors with white frame & crossbars
    c.b.add('prop', box(5.4, 4.6, 0.24, fx, y0 + 0.5, fz, trimWhite, yaw), ch);
    c.b.add('prop', box(4.8, 4.1, 0.28, fx, y0 + 0.72, fz, 0x82221c, yaw), ch);
    c.b.add('prop', box(0.28, 4.1, 0.32, fx, y0 + 0.72, fz, trimWhite, yaw), ch);
    c.b.add('prop', box(4.8, 0.26, 0.32, fx, y0 + 2.65, fz, trimWhite, yaw), ch);
    // Hayloft upper loading door + hay beam
    c.b.add('prop', box(2.4, 2.1, 0.28, fx, y0 + 7.2, fz, trimWhite, yaw), ch);
    c.b.add('prop', box(1.9, 1.65, 0.32, fx, y0 + 7.42, fz, woodDark, yaw), ch);
  }
  // Roof ventilation cupola with dark metal cap
  c.b.add('prop', box(2.3, 1.9, 2.3, x, y0 + 11.6, z, trimWhite, yaw), ch);
  c.b.add('propMetal', cone(1.75, 1.3, x, y0 + 13.5, z, roofDark, 4), ch);

  c.world.addBox(x - 7.5, x + 7.5, z - 10.5, z + 10.5, y0 + 12, 'barn');
}

/** Builds a corrugated cylindrical steel grain silo with domed cap, feed chute & external ladder. */
function addGrainSilo(c: BCtx, x: number, z: number, height = 16.5) {
  const y0 = groundY(x, z);
  const ch = c.chunk(x, z);
  c.b.add('conc', cyl(3.9, 4.1, 1.5, x, y0 - 0.8, z, 0x7e8085, 14), ch);
  c.b.add('propMetal', cyl(3.6, 3.6, height, x, y0 + 0.5, z, 0xc8cfd6, 16), ch);
  // Horizontal steel rib bands
  for (let h = 2.8; h < height; h += 3.2) {
    c.b.add('propMetal', cyl(3.72, 3.72, 0.2, x, y0 + h, z, 0x9aa2ab, 16), ch);
  }
  // Silver dome roof + cap ventilator
  c.b.add('propMetal', sph(3.65, x, y0 + height + 0.4, z, 0xd8dfe6, 1, 0.62, 1, 14), ch);
  c.b.add('propMetal', cyl(0.55, 0.7, 0.9, x, y0 + height + 2.4, z, 0x8e96a0, 10), ch);
  // Vertical chute pipe on the side
  c.b.add('propMetal', box(0.75, height - 1.2, 0.75, x + 3.85, y0 + 0.6, z, 0x7b838d), ch);
  c.world.addCircle(x, z, 4.0, y0 + height + 2, 'silo');
}

/** Builds a wooden country farmhouse with pitched roof, front porch pillars, chimney & warm windows. */
function addFarmhouse(c: BCtx, x: number, z: number) {
  const y0 = groundY(x, z);
  const ch = c.chunk(x, z);
  c.b.add('conc', box(12.6, 1.3, 10.6, x, y0 - 0.75, z, 0x8a857c), ch);
  // Cream clapboard main house body
  c.b.add('prop', box(11.6, 5.2, 9.4, x, y0 + 0.45, z, 0xede6d6), ch);
  // Pitched shingle roof
  c.b.add('prop', box(12.6, 1.5, 10.4, x, y0 + 5.55, z, 0x4f463d), ch);
  c.b.add('prop', box(9.2, 1.3, 9.8, x, y0 + 6.95, z, 0x4f463d), ch);
  c.b.add('prop', box(5.0, 1.0, 9.4, x, y0 + 8.15, z, 0x4f463d), ch);
  // Brick chimney
  c.b.add('prop', box(1.1, 3.8, 1.1, x + 3.4, y0 + 6.5, z - 2.1, 0x8c4432), ch);
  // Front covered porch deck, awning & white columns
  c.b.add('wood', box(11.4, 0.35, 2.8, x, y0 + 0.4, z + 5.8, 0x8d6744), ch);
  c.b.add('prop', box(11.8, 0.25, 3.0, x, y0 + 3.45, z + 5.9, 0x4f463d), ch);
  for (const px of [-5.2, -1.8, 1.8, 5.2]) {
    c.b.add('prop', box(0.24, 2.95, 0.24, x + px, y0 + 0.65, z + 7.0, 0xf6f3ec), ch);
  }
  // Windows & front door + enterable Family Farmhouse door!
  c.b.add('wood', box(1.25, 2.3, 0.18, x, y0 + 0.75, z + 4.74, 0x5c361e), ch);
  for (const wx of [-3.6, 3.6]) {
    c.b.add('glass', box(1.8, 1.45, 0.16, x + wx, y0 + 2.1, z + 4.74, 0x7cb0c8), ch);
    c.b.add('prop', box(2.05, 0.16, 0.26, x + wx, y0 + 1.98, z + 4.78, 0xf6f3ec), ch);
  }
  c.doors.push({ x, z: z + 7.45, yaw: 0, name: 'Country Farmhouse', kind: 'house' });
  c.world.addBox(x - 6.2, x + 6.2, z - 5.2, z + 7.2, y0 + 9, 'farmhouse');
}

/** Builds a detailed grazing farm animal (dairy cow, pasture horse, or woolly sheep) with grounded hooves. */
function addLivestock(c: BCtx, kind: 'cow' | 'horse' | 'sheep', x: number, z: number, yaw: number) {
  const gy = groundY(x, z);
  const ch = c.chunk(x, z);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const pt = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];

  if (kind === 'cow') {
    // Holstein dairy cow: white body with charcoal spots, 4 legs, neck, head, horns, snout
    c.b.add('prop', box(0.76, 0.72, 1.55, x, gy + 0.78, z, 0xf3f2ec, yaw), ch);
    const [spX, spZ] = pt(0.05, 0.18);
    c.b.add('prop', box(0.79, 0.42, 0.56, spX, gy + 0.96, spZ, 0x25282e, yaw), ch);
    const [sp2X, sp2Z] = pt(-0.04, -0.38);
    c.b.add('prop', box(0.79, 0.36, 0.42, sp2X, gy + 0.88, sp2Z, 0x25282e, yaw), ch);
    for (const [lx, lz] of [[-0.24, 0.52], [0.24, 0.52], [-0.24, -0.52], [0.24, -0.52]]) {
      const [px, pz] = pt(lx, lz);
      c.b.add('prop', box(0.14, 0.80, 0.14, px, gy - 0.02, pz, 0xdedbd2, yaw), ch);
    }
    const [hx, hz] = pt(0, 0.96);
    c.b.add('prop', box(0.42, 0.42, 0.52, hx, gy + 0.92, hz, 0x25282e, yaw), ch);
    const [snx, snz] = pt(0, 1.24);
    c.b.add('prop', box(0.30, 0.24, 0.22, snx, gy + 0.86, snz, 0xd8a8a2, yaw), ch);
  } else if (kind === 'horse') {
    const coat = Math.abs(Math.round(x + z)) % 2 === 0 ? 0x7c4a28 : 0x56321b;
    c.b.add('prop', box(0.62, 0.68, 1.62, x, gy + 1.05, z, coat, yaw), ch);
    for (const [lx, lz] of [[-0.20, 0.56], [0.20, 0.56], [-0.20, -0.56], [0.20, -0.56]]) {
      const [px, pz] = pt(lx, lz);
      c.b.add('prop', box(0.11, 1.08, 0.12, px, gy - 0.02, pz, coat, yaw), ch);
    }
    const [nx, nz] = pt(0, 0.82);
    c.b.add('prop', box(0.28, 0.72, 0.34, nx, gy + 1.48, nz, coat, yaw, -0.34), ch);
    const [hx, hz] = pt(0, 1.12);
    c.b.add('prop', box(0.26, 0.30, 0.54, hx, gy + 1.98, hz, coat, yaw, 0.28), ch);
    const [tx, tz] = pt(0, -0.88);
    c.b.add('prop', box(0.12, 0.62, 0.14, tx, gy + 0.92, tz, 0x221a14, yaw, 0.22), ch);
  } else {
    // Woolly sheep
    c.b.add('prop', sph(0.46, x, gy + 0.64, z, 0xf2efe6, 0.88, 0.78, 1.25, 8), ch);
    for (const [lx, lz] of [[-0.16, 0.26], [0.16, 0.26], [-0.16, -0.26], [0.16, -0.26]]) {
      const [px, pz] = pt(lx, lz);
      c.b.add('prop', box(0.08, 0.44, 0.08, px, gy - 0.02, pz, 0x2a2926, yaw), ch);
    }
    const [hx, hz] = pt(0, 0.62);
    c.b.add('prop', box(0.24, 0.24, 0.32, hx, gy + 0.64, hz, 0x2c2a27, yaw), ch);
  }
}

/** Builds a timber equipment shed, wooden water trough, roadside produce stand & flatbed hay trailer. */
function addFarmyardDetails(c: BCtx, bx: number, bz: number, bSignX: number, bSignZ: number, yaw: number) {
  // 1. Open-bay timber equipment & hay shed
  const sx = bx + bSignX * 22;
  const sz = bz + bSignZ * 26;
  const sy = groundY(sx, sz);
  const sch = c.chunk(sx, sz);
  c.b.add('conc', box(11.4, 0.6, 7.2, sx, sy - 0.3, sz, 0x86817a), sch);
  for (const px of [-5.2, 0, 5.2]) {
    for (const pz of [-3.2, 3.2]) {
      c.b.add('wood', box(0.28, 3.9, 0.28, sx + px, sy + 0.15, sz + pz, 0x62452b), sch);
    }
  }
  c.b.add('prop', box(12.2, 0.32, 8.2, sx, sy + 4.05, sz, 0x4b535c, 0, 0.12), sch);
  c.b.add('prop', box(10.4, 3.7, 0.25, sx, sy + 0.25, sz - 3.3, 0x8c2e26), sch);
  // Stacked square straw bales inside shed
  for (let i = 0; i < 4; i++) {
    c.b.add('prop', box(1.9, 1.0, 1.1, sx - 3.2 + i * 2.1, sy + 0.3, sz - 1.6, 0xd8b454), sch);
    if (i < 3) c.b.add('prop', box(1.9, 1.0, 1.1, sx - 2.2 + i * 2.1, sy + 1.3, sz - 1.6, 0xc7a042), sch);
  }
  c.world.addBox(sx - 5.6, sx + 5.6, sz - 3.6, sz + 3.6, sy + 4.5, 'shed');

  // 2. Wooden livestock water trough with reflective blue water
  const tx = bx + bSignX * 12;
  const tz = bz - bSignZ * 14;
  const ty = groundY(tx, tz);
  const tch = c.chunk(tx, tz);
  c.b.add('wood', box(3.2, 0.72, 1.15, tx, ty - 0.05, tz, 0x6c4c30), tch);
  c.b.add('water', box(2.9, 0.14, 0.92, tx, ty + 0.56, tz, 0x3b8ea8), tch);

  // 3. Flatbed hay wagon trailer parked behind the tractor
  const wx = bx + bSignX * 15;
  const wz = bz + bSignZ * 16;
  const wy = groundY(wx, wz);
  const wch = c.chunk(wx, wz);
  c.b.add('wood', box(2.4, 0.22, 4.6, wx, wy + 0.82, wz, 0x7c5838, yaw * 0.5), wch);
  c.b.add('prop', box(2.1, 1.15, 3.9, wx, wy + 1.04, wz, 0xd4ae4e, yaw * 0.5), wch);
  for (const lx of [-1.15, 1.15]) {
    for (const lz of [-1.4, 1.4]) {
      c.b.add('prop', cyl(0.42, 0.42, 0.28, 0, 0, 0, 0x1c1f24, 10).rotateZ(Math.PI / 2).translate(wx + lx, wy + 0.42, wz + lz), wch);
    }
  }

  // 4. Roadside Farmstand Produce Market Stall with striped awning & fruit crates
  const fx = bx + bSignX * 26;
  const fz = bz + bSignZ * 4;
  const fy = groundY(fx, fz);
  const fch = c.chunk(fx, fz);
  c.b.add('wood', box(4.8, 1.02, 1.8, fx, fy - 0.05, fz, 0x8a643f), fch);
  for (const px of [-2.2, 2.2]) {
    for (const pz of [-0.75, 0.75]) {
      c.b.add('wood', box(0.16, 2.6, 0.16, fx + px, fy + 0.05, fz + pz, 0x624326), fch);
    }
  }
  c.b.add('prop', box(5.2, 0.22, 2.5, fx, fy + 2.62, fz, 0xb83228, 0, 0.18), fch);
  // Colorful farm produce crates (tomatoes, corn, oranges, pumpkins, greens)
  const crateCols = [0xd8432e, 0xe8b828, 0x4b9436, 0xe07824];
  for (let i = 0; i < 4; i++) {
    c.b.add('wood', box(0.95, 0.34, 0.72, fx - 1.5 + i * 1.02, fy + 0.96, fz + 0.25, 0x9b744b), fch);
    c.b.add('prop', sph(0.32, fx - 1.5 + i * 1.02, fy + 1.24, fz + 0.25, crateCols[i], 1.15, 0.55, 0.85, 7), fch);
  }
}

/** Builds a classic tall rural farm windmill tower with cross-braced legs & multi-blade steel rotor wheel. */
function addFarmWindmill(c: BCtx, x: number, z: number) {
  const y0 = groundY(x, z);
  const ch = c.chunk(x, z);
  const steel = 0x7c848e;
  const pale = 0xd2d8de;
  // 4 tapered steel tower legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      c.b.add('propMetal', box(0.24, 15.5, 0.24, x + sx * 1.15, y0 - 0.3, z + sz * 1.15, steel), ch);
    }
  }
  // Horizontal brace platforms
  for (const h of [3.5, 7.2, 11.0, 14.4]) {
    const span = 2.6 - (h / 15.5) * 0.9;
    c.b.add('propMetal', box(span, 0.18, span, x, y0 + h, z, steel), ch);
  }
  // Hub & turbine blades facing south + tail vane
  c.b.add('propMetal', cyl(0.35, 0.35, 1.4, x, y0 + 15.2, z, 0x4b525a, 8), ch);
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    const bx = x + Math.cos(a) * 1.45;
    const by = y0 + 15.4 + Math.sin(a) * 1.45;
    c.b.add('propMetal', box(0.42, 2.1, 0.12, bx, by - 1.0, z + 1.1, pale, 0, 0, a), ch);
  }
  c.b.add('prop', box(0.14, 1.35, 2.4, x, y0 + 14.8, z - 1.8, 0xb8382c), ch);
  c.world.addCircle(x, z, 1.6, y0 + 16, 'windmill');
}

/** Builds a wooden farm paddock fence line segment between two points. */
function addWoodFenceLine(c: BCtx, x0: number, z0: number, x1: number, z1: number) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 4) return;
  const steps = Math.max(2, Math.floor(dist / 6.5));
  const yaw = Math.atan2(dx, dz);
  const segLen = dist / steps;
  const postCol = 0x6f5134;
  const railCol = 0x8a6946;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const pz = z0 + dz * t;
    const gy = groundY(px, pz);
    const ch = c.chunk(px, pz);
    c.b.add('wood', box(0.22, 1.55, 0.22, px, gy - 0.15, pz, postCol), ch);
    if (i < steps) {
      const mx = x0 + dx * ((i + 0.5) / steps);
      const mz = z0 + dz * ((i + 0.5) / steps);
      const mgy = groundY(mx, mz);
      c.b.add('wood', box(0.12, 0.14, segLen, mx, mgy + 0.55, mz, railCol, yaw), ch);
      c.b.add('wood', box(0.12, 0.14, segLen, mx, mgy + 1.08, mz, railCol, yaw), ch);
    }
  }
}

/** Builds a classic rural tractor silhouette parked in the farmyard. */
function addFarmTractor(c: BCtx, x: number, z: number, yaw: number) {
  const gy = groundY(x, z);
  const ch = c.chunk(x, z);
  const green = 0x2d7a36;
  const yellow = 0xe8b923;
  const dark = 0x202328;
  c.b.add('prop', box(1.5, 1.15, 3.1, x, gy + 0.8, z, green, yaw), ch);
  c.b.add('glass', box(1.3, 1.25, 1.35, x, gy + 1.9, z - 0.55, 0x3b5868, yaw), ch);
  c.b.add('prop', box(1.5, 0.18, 1.6, x, gy + 3.1, z - 0.55, green, yaw), ch);
  c.b.add('propMetal', cyl(0.1, 0.1, 1.5, x + 0.55, gy + 1.85, z + 0.9, dark, 6), ch);
  // Big rear wheels + smaller front wheels
  for (const sx of [-0.95, 0.95]) {
    c.b.add('prop', cyl(0.78, 0.78, 0.45, x + sx, gy + 0.36, z - 0.8, dark, 10), ch);
    c.b.add('prop', cyl(0.42, 0.42, 0.5, x + sx, gy + 0.36, z - 0.8, yellow, 8), ch);
    c.b.add('prop', cyl(0.46, 0.46, 0.34, x + sx * 0.88, gy + 0.25, z + 1.15, dark, 10), ch);
  }
  c.world.addBox(x - 1.4, x + 1.4, z - 1.9, z + 1.9, gy + 3.2, 'tractor');
}

/** Builds all 5 Rural Farms, Golden Hay Bales, Furrowed Crop Rows, Forest Undergrowth & Countryside Boulders. */
export function buildRuralFarmsAndForestDetail(c: BCtx, rng: Rng) {
  const ap = DECK.AIRPORT;
  const isClearCountryside = (x: number, z: number): boolean => {
    if (Math.abs(x) < 740 && z > -740 && z < 660) return false;
    if (isOceanAt(x, z)) return false;
    if (isInSuburbanZone(x, z, 26)) return false;
    if (nearestRuralGasStation(x, z).dist < 78) return false;
    if (x >= ap.x0 - 45 && x <= ap.x1 + 45 && z >= ap.z0 - 45 && z <= ap.z1 + 55) return false;
    if (isOnOuterHighway(x, z, 28)) return false;
    return true;
  };

  // 1. Build all 5 Rural Farmsteads with Barns, Silos, Farmhouses, Windmills, Fences, Hay Bales & Crop Rows
  for (const fm of FARM_ZONES) {
    c.places[fm.id] = { x: fm.cx, z: fm.cz };
    const bx = fm.cx + fm.barnOffset[0];
    const bz = fm.cz + fm.barnOffset[1];
    const barnYaw = fm.barnOffset[0] < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Red Barn + twin steel Grain Silos + Country Farmhouse + Windmill + Tractor + Yard Hay Stack
    const bSignX = fm.barnOffset[0] < 0 ? 1 : -1;
    const bSignZ = fm.barnOffset[1] < 0 ? 1 : -1;
    addRedBarn(c, bx, bz, barnYaw);
    addGrainSilo(c, bx - bSignX * 13.5, bz - 6.5, 17.5);
    addGrainSilo(c, bx - bSignX * 13.5, bz + 3.5, 14.0);
    addFarmhouse(c, bx + bSignX * 32, bz - bSignZ * 6);
    addFarmWindmill(c, bx + bSignX * 18, bz - bSignZ * 18);
    addFarmTractor(c, bx + bSignX * 15, bz + bSignZ * 10, barnYaw * 0.5);
    addFarmyardDetails(c, bx, bz, bSignX, bSignZ, barnYaw);

    // Grazing livestock herd (cows, horses, sheep) across the fenced pasture quadrant!
    const pqx = fm.barnOffset[0] >= 0 ? 1 : -1;
    const pqz = fm.barnOffset[1] >= 0 ? 1 : -1;
    for (let li = 0; li < 14; li++) {
      const lx = fm.cx + pqx * rng.range(38, fm.rx - 34);
      const lz = fm.cz + pqz * rng.range(38, fm.rz - 34);
      if (Math.hypot(lx - bx, lz - bz) < 24 || !isClearCountryside(lx, lz)) continue;
      const kind: 'cow' | 'horse' | 'sheep' = li < 6 ? 'cow' : li < 10 ? 'sheep' : 'horse';
      addLivestock(c, kind, lx, lz, rng.range(0, Math.PI * 2));
    }

    // Iconic foreground stacked round hay bales right beside the barn yard
    const hayCol = 0xd6b152;
    const hayDark = 0xb9923a;
    for (const [ox, oz] of [[12, 18], [14.2, 18.6], [13.1, 20.8], [22, 16]] as [number, number][]) {
      const hx = bx + bSignX * ox;
      const hz = bz + bSignZ * oz;
      const hy = groundY(hx, hz);
      c.b.add('prop', cyl(0.95, 0.95, 1.6, 0, 0, 0, hayCol, 10).rotateZ(Math.PI / 2).rotateY(0.35).translate(hx, hy + 0.88, hz), c.chunk(hx, hz));
      c.world.addCircle(hx, hz, 1.05, hy + 1.8, 'haybale');
    }

    // Paddock fence perimeter around the farmstead & rustic split-rail lane fences near crossroads
    const fx0 = fm.cx - fm.rx + 18;
    const fx1 = fm.cx + fm.rx - 18;
    const fz0 = fm.cz - fm.rz + 18;
    const fz1 = fm.cz + fm.rz - 18;
    addWoodFenceLine(c, fx0, fz0, fm.cx - 14, fz0);
    addWoodFenceLine(c, fm.cx + 14, fz0, fx1, fz0);
    addWoodFenceLine(c, fx0, fz1, fm.cx - 14, fz1);
    addWoodFenceLine(c, fm.cx + 14, fz1, fx1, fz1);
    addWoodFenceLine(c, fx0, fz0, fx0, fm.cz - 14);
    addWoodFenceLine(c, fx0, fm.cz + 14, fx0, fz1);
    addWoodFenceLine(c, fx1, fz0, fx1, fm.cz - 14);
    addWoodFenceLine(c, fx1, fm.cz + 14, fx1, fz1);
    // Split-rail fencing bordering the central dirt farm lane near the yard
    addWoodFenceLine(c, fm.cx - 110, fm.cz + 13, fm.cx - 16, fm.cz + 13);
    addWoodFenceLine(c, fm.cx + 16, fm.cz + 13, fm.cx + 110, fm.cz + 13);
    addWoodFenceLine(c, fm.cx + 13, fm.cz - 95, fm.cx + 13, fm.cz - 16);
    addWoodFenceLine(c, fm.cx + 13, fm.cz + 16, fm.cx + 13, fm.cz + 95);

    // Stacked golden round hay bales scattered across the grassy livestock pasture
    const barnQ = (fm.barnOffset[1] >= 0 ? 1 : 0) * 2 + (fm.barnOffset[0] >= 0 ? 1 : 0);
    for (let i = 0; i < 18; i++) {
      const qx = fm.barnOffset[0] >= 0 ? 1 : -1;
      const qz = fm.barnOffset[1] >= 0 ? 1 : -1;
      const hx = fm.cx + qx * rng.range(45, fm.rx - 42);
      const hz = fm.cz + qz * rng.range(45, fm.rz - 42);
      if (Math.hypot(hx - bx, hz - bz) < 28) continue;
      if (!isClearCountryside(hx, hz)) continue;
      const hy = groundY(hx, hz);
      const ch = c.chunk(hx, hz);
      const baleYaw = rng.range(0, Math.PI);
      c.b.add(
        'prop',
        cyl(0.92, 0.92, 1.55, 0, 0, 0, i % 3 === 0 ? hayDark : hayCol, 10)
          .rotateZ(Math.PI / 2)
          .rotateY(baleYaw)
          .translate(hx, hy + 0.85, hz),
        ch,
      );
      if (i % 4 === 0) {
        c.b.add(
          'prop',
          cyl(0.92, 0.92, 1.55, 0, 0, 0, hayCol, 10)
            .rotateZ(Math.PI / 2)
            .rotateY(baleYaw)
            .translate(hx + 1.9, hy + 0.85, hz),
          ch,
        );
      }
      c.world.addCircle(hx, hz, 1.05, hy + 1.8, 'haybale');
    }

    // 3D Furrowed Crop Rows (Golden Wheat, Tall Corn Stalks, Vineyard Trellises, Lush Alfalfa) across the 3 crop quadrants
    const cropColA =
      fm.crop === 'wheat' ? 0xdcb64d :
      fm.crop === 'corn' ? 0x568d34 :
      fm.crop === 'vineyard' ? 0x426e30 :
      0x649a42;
    const cropColB =
      fm.crop === 'wheat' ? 0xc49a38 :
      fm.crop === 'corn' ? 0x6fa43e :
      fm.crop === 'vineyard' ? 0x577e38 :
      0x7fb34d;
    const cropH = fm.crop === 'corn' ? 1.85 : fm.crop === 'vineyard' ? 1.55 : fm.crop === 'wheat' ? 1.18 : 0.86;
    const rowSpacing = fm.crop === 'vineyard' ? 8.5 : 9.2;

    for (let qz = 0; qz <= 1; qz++) {
      for (let qx = 0; qx <= 1; qx++) {
        const idx = qz * 2 + qx;
        if (idx === barnQ) continue; // Keep barn quadrant open pasture
        const xMin = qx === 0 ? fm.cx - fm.rx + 26 : fm.cx + 16;
        const xMax = qx === 0 ? fm.cx - 16 : fm.cx + fm.rx - 26;
        const zMin = qz === 0 ? fm.cz - fm.rz + 26 : fm.cz + 16;
        const zMax = qz === 0 ? fm.cz - 16 : fm.cz + fm.rz - 26;
        const horizontal = idx % 2 === 0;
        if (horizontal) {
          for (let rz = zMin; rz <= zMax; rz += rowSpacing) {
            for (let rx = xMin + 13; rx <= xMax - 13; rx += 26) {
              if (!isClearCountryside(rx, rz)) continue;
              const gy = groundY(rx, rz);
              const ch = c.chunk(rx, rz);
              // Dark tilled soil mound ridge + lush 3D multi-layered crop stalks & golden tassels/blooms
              c.b.add('prop', box(23.5, 0.3, 2.35, rx, gy - 0.08, rz, 0x563f27), ch);
              c.b.add('prop', box(22.8, cropH * 0.72, 1.75, rx, gy + 0.16, rz, ((Math.round(rz) + idx) % 2 === 0) ? cropColA : cropColB), ch);
              // Upper sunlit crop crown (golden wheat ears, corn tassels, or bright sunflowers!)
              const crownCol =
                fm.crop === 'wheat' ? 0xe8c962 :
                fm.crop === 'corn' ? 0xd8c25a :
                fm.crop === 'vineyard' ? 0x583668 :
                0xf4c82e;
              c.b.add('prop', box(22.2, cropH * 0.34, 1.18, rx, gy + 0.16 + cropH * 0.68, rz, crownCol), ch);
              if (fm.crop === 'vineyard') {
                c.b.add('wood', box(0.16, 1.85, 0.16, rx - 11, gy - 0.05, rz, 0x61442a), ch);
                c.b.add('wood', box(0.16, 1.85, 0.16, rx + 11, gy - 0.05, rz, 0x61442a), ch);
              }
            }
          }
        } else {
          for (let rx = xMin; rx <= xMax; rx += rowSpacing) {
            for (let rz = zMin + 13; rz <= zMax - 13; rz += 26) {
              if (!isClearCountryside(rx, rz)) continue;
              const gy = groundY(rx, rz);
              const ch = c.chunk(rx, rz);
              c.b.add('prop', box(2.35, 0.3, 23.5, rx, gy - 0.08, rz, 0x563f27), ch);
              c.b.add('prop', box(1.75, cropH * 0.72, 22.8, rx, gy + 0.16, rz, ((Math.round(rx) + idx) % 2 === 0) ? cropColA : cropColB), ch);
              const crownCol =
                fm.crop === 'wheat' ? 0xe8c962 :
                fm.crop === 'corn' ? 0xd8c25a :
                fm.crop === 'vineyard' ? 0x583668 :
                0xf4c82e;
              c.b.add('prop', box(1.18, cropH * 0.34, 22.2, rx, gy + 0.16 + cropH * 0.68, rz, crownCol), ch);
              if (fm.crop === 'vineyard') {
                c.b.add('wood', box(0.16, 1.85, 0.16, rx, gy - 0.05, rz - 11, 0x61442a), ch);
                c.b.add('wood', box(0.16, 1.85, 0.16, rx, gy - 0.05, rz + 11, 0x61442a), ch);
              }
            }
          }
        }
      }
    }

    // Register clear farm footprint on Google Maps
    c.mapRects.push({
      x0: fm.cx - fm.rx + 16,
      z0: fm.cz - fm.rz + 16,
      x1: fm.cx + fm.rx - 16,
      z1: fm.cz + fm.rz - 16,
      c: fm.crop === 'wheat' ? '#c9b266' : fm.crop === 'vineyard' ? '#7a9e52' : '#96b35e',
    });
  }

  // 2. Dense Forest Floor Detail: Fallen Mossy Logs, Granite Boulders & Lush Undergrowth Ferns/Shrubs
  const rockCols = [0x7e817b, 0x6d706a, 0x8d897e, 0x646b5e];
  const logCol = 0x5a4029;
  for (const fz of FOREST_ZONES) {
    // Forest undergrowth bushes & wild fern clusters
    const bushCount = Math.round(95 * fz.density);
    for (let i = 0; i < bushCount; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const rad = Math.sqrt(rng.range(0.03, 0.96));
      const sx = fz.cx + Math.cos(ang) * fz.rx * rad;
      const sz = fz.cz + Math.sin(ang) * fz.rz * rad;
      if (farmAt(sx, sz, 24) || !isClearCountryside(sx, sz)) continue;
      const gy = groundY(sx, sz);
      if (gy < 0.3 || gy > 48) continue;
      addShrub(c, sx, sz, rng.range(0.85, 1.85));
    }

    // Mossy fallen timber logs & woodland granite boulders
    const propCount = Math.round(38 * fz.density);
    for (let i = 0; i < propCount; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const rad = Math.sqrt(rng.range(0.05, 0.94));
      const rx = fz.cx + Math.cos(ang) * fz.rx * rad;
      const rz = fz.cz + Math.sin(ang) * fz.rz * rad;
      if (farmAt(rx, rz, 28) || !isClearCountryside(rx, rz)) continue;
      const gy = groundY(rx, rz);
      if (gy < 0.4 || gy > 52) continue;
      const ch = c.chunk(rx, rz);
      if (i % 2 === 0) {
        // Multi-part granite boulder cluster
        const rSize = rng.range(1.1, 2.6);
        const col = rockCols[i % rockCols.length];
        c.b.add('prop', sph(rSize, rx, gy + rSize * 0.25, rz, col, 1.25, 0.65, 1.05, 7), ch);
        c.b.add('prop', sph(rSize * 0.62, rx + rSize * 0.85, gy + rSize * 0.14, rz + rSize * 0.35, rockCols[(i + 1) % rockCols.length], 1.15, 0.58, 0.95, 6), ch);
        if (rSize > 1.5) c.world.addCircle(rx, rz, rSize * 0.9, gy + rSize, 'boulder');
      } else {
        // Fallen mossy forest log
        const len = rng.range(4.2, 8.2);
        const radLog = rng.range(0.32, 0.54);
        const yaw = rng.range(0, Math.PI * 2);
        c.b.add(
          'wood',
          cyl(radLog * 0.88, radLog, len, 0, 0, 0, logCol, 8)
            .rotateZ(Math.PI / 2)
            .rotateY(yaw)
            .translate(rx, gy + radLog * 0.72, rz),
          ch,
        );
      }
    }
  }

  // 3. Rural Countryside Terrain Detail: Scattered Hilltop Rock Outcrops, Wild Shrubs & Meadow Boulders
  for (let i = 0; i < 140; i++) {
    const rx = rng.range(-3800, 3800);
    const rz = rng.range(-3700, 1600);
    if (farmAt(rx, rz, 25) || !isClearCountryside(rx, rz)) continue;
    const gy = groundY(rx, rz);
    if (gy < 0.8) continue;
    const ch = c.chunk(rx, rz);
    if (gy > 16 || i % 3 === 0) {
      const sz = rng.range(1.2, 3.2);
      const col = rx < -950 && rz > -500 ? 0xb47f56 : rockCols[i % rockCols.length];
      c.b.add('prop', sph(sz, rx, gy + sz * 0.22, rz, col, 1.35, 0.62, 1.1, 7), ch);
      if (sz > 1.8) c.world.addCircle(rx, rz, sz * 0.95, gy + sz, 'rock');
    } else {
      addShrub(c, rx, rz, rng.range(0.75, 1.5));
    }
  }
}
