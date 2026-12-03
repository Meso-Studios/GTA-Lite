// 15-Mile World Overhaul Builders: 2 Full Regional Cities (Port Stix & Solara City),
// 4 Distinctly-Themed Small Towns, 2 National Parks, Forest Campsite,
// Mount Nova Snow-Capped Alpine Overlook, and Fort Nova Military Base.
import * as THREE from 'three';
import {
  AIRPORT_RUNWAYS,
  CAMPSITE_ZONE,
  EXTRA_CITIES,
  MILITARY_BASE,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  Rng,
  VILLAGE_ZONES,
  terrainHeightAt,
} from './config';
import { box, cone, curbFrame, cyl, finish, flat, gable, place, sph } from './geo';
import { BCtx, addLamp, addTree } from './buildings';

function addGableRoof(
  c: BCtx,
  mat: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  roofCol: number,
  yaw: number,
  ch: string,
  wallCol = roofCol,
) {
  const [slopes, ends] = gable(w, d, h, 0.35, roofCol, wallCol);
  c.b.add(mat, place(slopes, x, y, z, yaw), ch);
  c.b.add(mat, place(ends, x, y, z, yaw), ch);
  slopes.dispose();
  ends.dispose();
}

const COTTAGE_WALLS: Record<'coastal' | 'alpine' | 'valley' | 'desert', number[]> = {
  coastal: [0xe6f0f5, 0xf2efe6, 0xd4e6ee, 0xe8efe8],
  alpine: [0x9c6e46, 0x825836, 0xb08156, 0x765032],
  valley: [0xd99e86, 0xe8dfd0, 0xc98a72, 0xe2ceb8],
  desert: [0xe5b88a, 0xd89e70, 0xecd0a8, 0xc9845a],
};

const COTTAGE_ROOFS: Record<'coastal' | 'alpine' | 'valley' | 'desert', number[]> = {
  coastal: [0x2a4d68, 0x3b5e76, 0x1e3c54],
  alpine: [0x26382d, 0x3a2c20, 0x1f302b],
  valley: [0x7e3428, 0x4b4038, 0x3b4d42],
  desert: [0xa65336, 0x8c462e, 0x9c6244],
};

/**
 * Builds all 4 small regional towns with unmistakably distinct architectural & cultural vibes:
 * - Harbor Cove: Weathered cedar fishing village on pilings, striped lighthouse, fish market & boats
 * - Pinecrest: Steep A-frame log chalets, stone chimneys, timber street arch & alpine pines
 * - Willowbrook: Kiln-fired red-brick general store, white gazebo & farmers market, gambrel barn + silo
 * - Mesa Springs: Flat-roofed terracotta adobe cantinas with projecting wood vigas, turquoise doors, cacti & mission bell arch
 */
function buildVillages(c: BCtx, rng: Rng) {
  for (const v of VILLAGE_ZONES) {
    const ch = c.chunk(v.cx, v.cz);
    const y0 = Math.max(0.02, terrainHeightAt(v.cx, v.cz));
    c.places[v.id] = { x: v.cx, z: v.cz };

    // Paved village main street crossroad (4 clean non-overlapping segments meeting a crisp central intersection)
    const roadLenX = v.rx * 1.75;
    const roadLenZ = v.rz * 1.75;
    const rHalf = 8;
    c.b.add('road', flat(v.cx - roadLenX / 2, v.cz - rHalf, v.cx - rHalf, v.cz + rHalf, y0 + 0.045, (px, pz) => [(pz - v.cz + rHalf) / 16, px / 12]), ch);
    c.b.add('road', flat(v.cx + rHalf, v.cz - rHalf, v.cx + roadLenX / 2, v.cz + rHalf, y0 + 0.045, (px, pz) => [(pz - v.cz + rHalf) / 16, px / 12]), ch);
    c.b.add('road', flat(v.cx - rHalf, v.cz - roadLenZ / 2, v.cx + rHalf, v.cz - rHalf, y0 + 0.045, (px, pz) => [(px - v.cx + rHalf) / 16, pz / 12]), ch);
    c.b.add('road', flat(v.cx - rHalf, v.cz + rHalf, v.cx + rHalf, v.cz + roadLenZ / 2, y0 + 0.045, (px, pz) => [(px - v.cx + rHalf) / 16, pz / 12]), ch);
    c.b.add('inter', flat(v.cx - rHalf, v.cz - rHalf, v.cx + rHalf, v.cz + rHalf, y0 + 0.055, (px, pz) => [(px - (v.cx - rHalf)) / 16, (pz - (v.cz - rHalf)) / 16]), ch);

    // Corner plaza pads tailored to town ground vibe (wood boardwalks for coastal, stone/brick/sandstone elsewhere)
    const plazaMat = v.biome === 'coastal' ? 'wood' : v.biome === 'desert' ? 'g_sand' : 'g_sidewalk';
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px0 = sx < 0 ? v.cx - 34 : v.cx + rHalf;
        const px1 = sx < 0 ? v.cx - rHalf : v.cx + 34;
        const pz0 = sz < 0 ? v.cz - 34 : v.cz + rHalf;
        const pz1 = sz < 0 ? v.cz - rHalf : v.cz + 34;
        c.b.add(plazaMat, flat(px0, pz0, px1, pz1, y0 + 0.065, (px, pz) => [px / 4, pz / 4]), ch);
      }
    }
    const mapCol = v.biome === 'coastal' ? '#6c8b9c' : v.biome === 'alpine' ? '#6e7b62' : v.biome === 'valley' ? '#9e7d64' : '#c49664';
    c.mapRects.push({ x0: v.cx - v.rx * 0.72, z0: v.cz - v.rz * 0.72, x1: v.cx + v.rx * 0.72, z1: v.cz + v.rz * 0.72, c: mapCol });

    // ---- BESPOKE TOWN-SQUARE CENTERPIECE & LANDMARKS PER BIOME ----
    const sqX = v.cx - 21, sqZ = v.cz - 21;
    if (v.biome === 'coastal') {
      // HARBOR COVE: Nautical Harbor Bell & Anchor Monument + Lighthouse + Cedar Fish Market Pier
      c.b.add('wood', cyl(4.8, 5.2, 0.55, sqX, y0 + 0.06, sqZ, 0x7c5b3b, 10), ch);
      c.b.add('propMetal', cyl(0.28, 0.36, 4.4, sqX, y0 + 0.6, sqZ, 0x1e3a52, 8), ch);
      c.b.add('prop', box(2.4, 0.4, 0.4, sqX, y0 + 4.4, sqZ, 0x1e3a52), ch);
      c.b.add('emit', sph(0.55, sqX, y0 + 5.1, sqZ, 0xfff0a6, 1, 1, 1, 8), ch);
      c.world.addCircle(sqX, sqZ, 4.8, y0 + 5.4, 'harbor_monument');

      // Iconic Red-and-White Striped Rotating-Look Lighthouse
      const lx = v.cx - 86, lz = v.cz + 68;
      const ly = Math.max(0.2, terrainHeightAt(lx, lz));
      c.b.add('prop', box(12, 1.4, 12, lx, ly - 1.1, lz, 0x868c92), ch);
      c.b.add('prop', cyl(3.4, 4.6, 26, lx, ly, lz, 0xf2f4f7, 14), ch);
      c.b.add('prop', cyl(3.85, 4.1, 4.4, lx, ly + 7, lz, 0xc9352b, 14), ch);
      c.b.add('prop', cyl(3.55, 3.75, 4.4, lx, ly + 16, lz, 0xc9352b, 14), ch);
      c.b.add('propMetal', cyl(4.4, 4.4, 0.45, lx, ly + 26, lz, 0x262d36, 14), ch);
      c.b.add('glass', cyl(2.6, 2.6, 3.4, lx, ly + 26.4, lz, 0x3b6e88, 12), ch);
      c.b.add('emit', sph(1.65, lx, ly + 28.2, lz, 0xfff2a6, 1, 1, 1, 10), ch);
      c.b.add('prop', cone(3.2, 2.8, lx, ly + 29.8, lz, 0xb82e24, 12), ch);
      c.world.addCircle(lx, lz, 4.8, ly + 31, 'lighthouse');

      // Cedar Fish-Market Pier + Mooring Bollards + Wooden Lobster Traps
      const px = v.cx + 12;
      c.b.add('wood', box(8.2, 0.48, 86, px, y0 + 0.65, v.cz + v.rz * 0.72 + 39, 0x8a643d), ch);
      for (let dz = 0; dz <= 80; dz += 12) {
        for (const s of [-3.6, 3.6]) {
          c.b.add('wood', cyl(0.24, 0.28, 3.6, px + s, y0 - 2.0, v.cz + v.rz * 0.72 + dz, 0x563d24, 6), ch);
          c.b.add('prop', cyl(0.22, 0.26, 0.75, px + s, y0 + 1.12, v.cz + v.rz * 0.72 + dz, 0x2c3e50, 6), ch);
        }
      }
      // Wooden fish crates & stacked traps along the pier entrance
      for (let k = 0; k < 5; k++) {
        c.b.add('wood', box(1.3, 0.9, 1.1, px - 5.2, y0 + 0.08, v.cz + 112 + k * 2.2, 0xa17a4d, k * 0.2), ch);
      }
    } else if (v.biome === 'alpine') {
      // PINECREST: Timber Entrance Archway + Stone Hearth Plaza + Log Firewood Racks + Alpine Chalet Lodge
      for (const side of [-1, 1]) {
        c.b.add('prop', box(2.0, 1.8, 2.0, v.cx + side * 11, y0 - 0.2, v.cz + 38, 0x6b6f75), ch);
        c.b.add('wood', cyl(0.62, 0.78, 8.4, v.cx + side * 11, y0 + 1.4, v.cz + 38, 0x5c3a20, 10), ch);
      }
      c.b.add('wood', box(25, 1.1, 1.2, v.cx, y0 + 9.2, v.cz + 38, 0x4c301a), ch);
      c.b.add('prop', box(15, 1.9, 0.3, v.cx, y0 + 9.9, v.cz + 38, 0x1f3a29), ch);
      c.b.add('emit', box(12.5, 0.75, 0.36, v.cx, y0 + 10.4, v.cz + 38, 0xfde68a), ch);

      // Glowing Stone Campfire Hearth in Town Square
      c.b.add('prop', cyl(3.2, 3.6, 0.85, sqX, y0 + 0.08, sqZ, 0x686e73, 10), ch);
      c.b.add('emit', cone(1.1, 2.1, sqX, y0 + 0.9, sqZ, 0xff7b1c, 8), ch);
      c.b.add('emit', cone(0.58, 1.35, sqX, y0 + 1.0, sqZ, 0xffe066, 8), ch);
      c.world.addCircle(sqX, sqZ, 3.6, y0 + 2.5, 'alpine_hearth');

      // Grand Timber Alpine Town Lodge (north end of main street)
      const tx = v.cx, tz = v.cz - 54;
      c.b.add('prop', box(19, 1.1, 21, tx, y0 - 0.8, tz, 0x6c7278), ch);
      c.b.add('woodSiding', box(17.5, 8.2, 19, tx, y0, tz, 0x8b5e38), ch);
      addGableRoof(c, 'prop', 20.5, 6.4, 21.5, tx, y0 + 8.2, tz, 0x26382d, 0, ch, 0x7b5230);
      // Tall stacked river-stone chimney
      c.b.add('f_stone', box(2.8, 16.5, 2.8, tx + 7.2, y0, tz - 4, 0x787e85), ch);
      c.b.add('emit', box(9.5, 3.2, 0.16, tx, y0 + 1.4, tz + 9.6, 0xffd584), ch);
      c.world.addBox(tx - 9.2, tx + 9.2, tz - 10, tz + 10, y0 + 15);
    } else if (v.biome === 'valley') {
      // WILLOWBROOK: White Heritage Gazebo + Farmers Market Stalls + Brick Town Hall + Red Gambrel Barn & Silo
      c.b.add('wood', cyl(4.8, 5.1, 0.55, sqX, y0 + 0.06, sqZ, 0x9b7248, 8), ch);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.b.add('prop', box(0.24, 3.4, 0.24, sqX + Math.cos(a) * 4.3, y0 + 0.6, sqZ + Math.sin(a) * 4.3, 0xf6f3ec), ch);
      }
      c.b.add('prop', cone(5.6, 2.8, sqX, y0 + 4.0, sqZ, 0x3b5944, 8), ch);
      c.world.addCircle(sqX, sqZ, 5.0, y0 + 6.8, 'valley_gazebo');

      // Colorful Farmers Market Stalls on opposite corner
      const mCols = [0xc0392b, 0x1e8449, 0xd4ac0d];
      for (let k = 0; k < 3; k++) {
        const mx = v.cx + 16 + k * 6.2, mz = v.cz - 22;
        c.b.add('wood', box(4.2, 1.0, 2.0, mx, y0 + 0.06, mz, 0x8f663e), ch);
        c.b.add('prop', box(4.8, 0.28, 2.6, mx, y0 + 2.8, mz, mCols[k]), ch);
        c.b.add('wood', box(0.14, 2.8, 0.14, mx - 2.0, y0 + 0.06, mz - 0.9, 0x6b4a2a), ch);
        c.b.add('wood', box(0.14, 2.8, 0.14, mx + 2.0, y0 + 0.06, mz - 0.9, 0x6b4a2a), ch);
      }

      // Kiln-Fired Red-Brick Heritage Town Hall & Clock Steeple
      const tx = v.cx, tz = v.cz - 54;
      c.b.add('prop', box(17, 0.9, 20, tx, y0 - 0.65, tz, 0x8a8e94), ch);
      c.b.add('brickWall', box(15.5, 8.2, 18.5, tx, y0, tz, 0xd89882), ch);
      addGableRoof(c, 'prop', 16.5, 3.8, 19.5, tx, y0 + 8.2, tz, 0x4b4038, 0, ch, 0xd89882);
      c.b.add('prop', box(4.4, 13.5, 4.4, tx, y0 + 8.2, tz + 5.6, 0xf4f0e6), ch);
      c.b.add('emit', box(2.4, 2.4, 4.6, tx, y0 + 17.5, tz + 5.6, 0xfef3c7), ch);
      c.b.add('prop', cone(3.0, 6.2, tx, y0 + 21.7, tz + 5.6, 0x3b4d42, 8), ch);
      c.world.addBox(tx - 8.2, tx + 8.2, tz - 9.6, tz + 9.6, y0 + 27);

      // Classic Valley Red Barn + Silver Grain Silo on Northeast Edge
      const bx = v.cx + 88, bz = v.cz - 72;
      c.b.add('woodSiding', box(18, 8.5, 24, bx, y0, bz, 0xb8352a), ch);
      addGableRoof(c, 'prop', 19.5, 5.2, 25.5, bx, y0 + 8.5, bz, 0x3e4449, 0, ch, 0xb8352a);
      c.b.add('propMetal', cyl(4.2, 4.2, 16.5, bx + 13.5, y0, bz - 4, 0xcad2d8, 14), ch);
      c.b.add('propMetal', sph(4.2, bx + 13.5, y0 + 16.5, bz - 4, 0xdce3e8, 1, 0.72, 1, 14), ch);
      c.world.addBox(bx - 9.5, bx + 18, bz - 12.5, bz + 12.5, y0 + 18);
    } else {
      // MESA SPRINGS: Turquoise Desert Oasis Spring + Spanish Mission Bell Archway + Saguaro Cactus Planters
      c.b.add('prop', cyl(5.6, 6.2, 0.72, sqX, y0 + 0.06, sqZ, 0xc98a5b, 14), ch);
      c.b.add('pool', cyl(4.8, 4.8, 0.36, sqX, y0 + 0.48, sqZ, 0x14b8a6, 14), ch);
      c.world.addCircle(sqX, sqZ, 5.6, y0 + 1.2, 'oasis_spring');

      // Adobe Mission Bell Archway at North Plaza
      const tx = v.cx, tz = v.cz - 52;
      c.b.add('prop', box(17, 1.0, 18, tx, y0 - 0.7, tz, 0xb6865e), ch);
      c.b.add('f_stone', box(16, 8.0, 16, tx, y0, tz, 0xe5b88a), ch);
      // Adobe mission stepped bell gable + projecting dark timber vigas
      c.b.add('prop', box(9.5, 6.8, 1.6, tx, y0 + 8.0, tz + 7.2, 0xe5b88a), ch);
      c.b.add('prop', box(5.2, 3.8, 1.6, tx, y0 + 14.8, tz + 7.2, 0xe5b88a), ch);
      c.b.add('propMetal', cyl(0.7, 1.15, 1.4, tx, y0 + 12.6, tz + 7.2, 0xb47b35, 10), ch);
      // Turquoise mission double doors
      c.b.add('prop', box(3.4, 4.2, 0.25, tx, y0 + 0.1, tz + 8.12, 0x0d9488), ch);
      for (let vx = -6.5; vx <= 6.5; vx += 2.6) {
        c.b.add('wood', cyl(0.14, 0.14, 1.4, tx + vx, y0 + 7.2, tz + 8.35, 0x5c3a20, 6), ch);
      }
      c.world.addBox(tx - 8.4, tx + 8.4, tz - 8.4, tz + 8.4, y0 + 18);

      // Sculpted Saguaro Cacti around Mesa Springs Plaza
      for (const [cxOff, czOff] of [[-14, 16], [16, -15], [18, 18], [-28, -28], [28, 28]] as [number, number][]) {
        const cx2 = v.cx + cxOff, cz2 = v.cz + czOff;
        c.b.add('prop', cyl(0.36, 0.42, 4.6, cx2, y0, cz2, 0x3f7a44, 8), ch);
        c.b.add('prop', cyl(0.24, 0.28, 1.9, cx2 + 0.85, y0 + 2.1, cz2, 0x3f7a44, 7), ch);
        c.b.add('prop', cyl(0.22, 0.26, 1.6, cx2 - 0.82, y0 + 1.6, cz2, 0x3f7a44, 7), ch);
      }
    }

    // ---- BESPOKE CIVIC SHOPS (Market + Local Cafe/Cantina/Tavern) ----
    const buildCivicShop = (ox: number, oz: number, w: number, d: number, h: number, wallMat: string, wallCol: number, awningCol: number, label: string, kind: 'grocery' | 'diner', doorYaw: number) => {
      const sx = v.cx + ox, sz = v.cz + oz;
      c.b.add('prop', box(w + 1.2, 0.65, d + 1.2, sx, y0 - 0.55, sz, 0x7e8388), ch);
      c.b.add(wallMat, box(w, h, d, sx, y0, sz, wallCol), ch);
      if (v.biome === 'alpine') {
        addGableRoof(c, 'prop', w + 1.6, 3.4, d + 1.6, sx, y0 + h, sz, 0x26382d, 0, ch, wallCol);
      } else {
        c.b.add('prop', box(w + 0.8, 0.55, d + 0.8, sx, y0 + h, sz, awningCol), ch);
      }
      c.b.add('prop', box(w * 0.78, 0.25, 2.4, sx, y0 + 3.2, sz + (doorYaw === 0 ? d / 2 + 1.1 : -d / 2 - 1.1), awningCol), ch);
      c.b.add('glass', box(w * 0.66, 2.2, 0.14, sx, y0 + 0.5, sz + (doorYaw === 0 ? d / 2 + 0.06 : -d / 2 - 0.06), 0x26485a), ch);
      c.b.add('emit', box(w * 0.55, 0.72, 0.14, sx, y0 + h - 1.1, sz + (doorYaw === 0 ? d / 2 + 0.08 : -d / 2 - 0.08), 0xfff0b8), ch);
      c.world.addBox(sx - w / 2, sx + w / 2, sz - d / 2, sz + d / 2, y0 + h);
      c.doors.push({ x: sx, z: sz + (doorYaw === 0 ? d / 2 + 1.4 : -d / 2 - 1.4), yaw: doorYaw, name: label, kind });
    };

    const shopMat = v.biome === 'coastal' ? 'woodSiding' : v.biome === 'alpine' ? 'woodSiding' : v.biome === 'valley' ? 'brickWall' : 'f_stone';
    const shopCol1 = v.biome === 'coastal' ? 0xdcebf4 : v.biome === 'alpine' ? 0x9b6d44 : v.biome === 'valley' ? 0xd8927a : 0xe8be90;
    const shopCol2 = v.biome === 'coastal' ? 0xf2efe6 : v.biome === 'alpine' ? 0x7e5434 : v.biome === 'valley' ? 0xc87e66 : 0xdca072;
    const awn1 = v.biome === 'coastal' ? 0x1e5c82 : v.biome === 'alpine' ? 0x24563a : v.biome === 'valley' ? 0x1e8449 : 0x0d9488;
    const awn2 = v.biome === 'coastal' ? 0xc0392b : v.biome === 'alpine' ? 0x9c4221 : v.biome === 'valley' ? 0x9c2f24 : 0xc05621;
    const shopName1 = v.biome === 'coastal' ? 'HARBOR COVE FISH MARKET' : v.biome === 'alpine' ? 'PINECREST TIMBER OUTFITTER' : v.biome === 'valley' ? 'WILLOWBROOK BRICK GENERAL STORE' : 'MESA SPRINGS TRADING POST';
    const shopName2 = v.biome === 'coastal' ? 'LIGHTHOUSE CHOWDER HOUSE' : v.biome === 'alpine' ? 'PINECREST LOG TAVERN' : v.biome === 'valley' ? 'WILLOWBROOK ORCHARD CAFE' : 'MESA ADOBE CANTINA';

    buildCivicShop(-46, -26, 18, 14, 5.4, shopMat, shopCol1, awn1, shopName1, 'grocery', 0);
    buildCivicShop(46, -26, 17, 14, 5.2, shopMat, shopCol2, awn2, shopName2, 'diner', 0);

    // ---- 10 DISTINCTIVE TOWN HOMES MATCHING EACH TOWN'S ARCHITECTURE ----
    const plots: [number, number, number][] = [
      [-92, -32, 0], [-92, 32, Math.PI], [-44, 34, Math.PI], [44, 34, Math.PI], [92, -32, 0],
      [92, 32, Math.PI], [-32, -88, Math.PI / 2], [32, -88, -Math.PI / 2], [-32, 86, Math.PI / 2], [32, 86, -Math.PI / 2],
    ];
    const walls = COTTAGE_WALLS[v.biome];
    const roofs = COTTAGE_ROOFS[v.biome];
    plots.forEach(([ox, oz, yaw], idx) => {
      const hx = v.cx + ox, hz = v.cz + oz;
      const hy = Math.max(0.05, terrainHeightAt(hx, hz));
      const w = rng.range(10.5, 13.5), d = rng.range(9.5, 12.0), h = idx % 3 === 0 ? 7.2 : 5.0;
      const wCol = walls[idx % walls.length];
      const rCol = roofs[idx % roofs.length];
      const fx = Math.sin(yaw), fz = Math.cos(yaw);

      if (v.biome === 'coastal') {
        // Cedar Clapboard Coastal Cottages elevated slightly on wooden beach pilings with blue shutters
        c.b.add('wood', box(w + 1.0, 1.15, d + 1.0, hx, hy - 0.35, hz, 0x6b4e32, yaw), ch);
        c.b.add('woodSiding', box(w, h, d, hx, hy + 0.75, hz, wCol, yaw), ch);
        addGableRoof(c, 'prop', w + 1.2, 3.0, d + 1.2, hx, hy + h + 0.75, hz, rCol, yaw, ch, wCol);
        c.b.add('wood', box(w * 0.72, 0.28, 2.6, hx + fx * (d / 2 + 1.2), hy + 0.78, hz + fz * (d / 2 + 1.2), 0x8a643d, yaw), ch);
        c.b.add('prop', box(1.25, 2.3, 0.14, hx + fx * (d / 2 + 0.07), hy + 0.9, hz + fz * (d / 2 + 0.07), 0x1e5c82, yaw), ch);
      } else if (v.biome === 'alpine') {
        // Steep Alpine A-Frame & Log Chalets with River-Stone Chimneys
        c.b.add('prop', box(w + 1.0, 0.85, d + 1.0, hx, hy - 0.65, hz, 0x6d7278, yaw), ch);
        c.b.add('woodSiding', box(w, h * 0.78, d, hx, hy, hz, wCol, yaw), ch);
        addGableRoof(c, 'prop', w + 2.0, 5.2, d + 1.8, hx, hy + h * 0.78, hz, rCol, yaw, ch, wCol);
        c.b.add('f_stone', box(1.6, h + 5.8, 1.6, hx + Math.cos(yaw) * (w * 0.44), hy, hz - Math.sin(yaw) * (w * 0.44), 0x7a8088, yaw), ch);
        c.b.add('emit', box(3.4, 2.1, 0.16, hx + fx * (d / 2 + 0.07), hy + 1.3, hz + fz * (d / 2 + 0.07), 0xffd584, yaw), ch);
      } else if (v.biome === 'valley') {
        // Heritage Red-Brick & Clapboard Farmhouses with White Picket Front Fences
        c.b.add('prop', box(w + 1.0, 0.75, d + 1.0, hx, hy - 0.65, hz, 0x80848a, yaw), ch);
        c.b.add(idx % 2 === 0 ? 'brickWall' : 'woodSiding', box(w, h, d, hx, hy, hz, wCol, yaw), ch);
        addGableRoof(c, 'prop', w + 1.2, 3.0, d + 1.2, hx, hy + h, hz, rCol, yaw, ch, wCol);
        c.b.add('wood', box(w * 0.6, 0.25, 2.2, hx + fx * (d / 2 + 1.0), hy + 0.05, hz + fz * (d / 2 + 1.0), 0x8a613a, yaw), ch);
        // White picket fence line facing the street
        c.b.add('prop', box(w + 1.8, 1.05, 0.16, hx + fx * (d / 2 + 3.4), hy + 0.05, hz + fz * (d / 2 + 3.4), 0xf6f3ec, yaw), ch);
      } else {
        // Southwestern Flat-Roofed Adobe Homes with Terracotta Parapet, Projecting Wood Vigas & Turquoise Doors
        c.b.add('prop', box(w + 1.0, 0.75, d + 1.0, hx, hy - 0.65, hz, 0xb88c66, yaw), ch);
        c.b.add('f_stone', box(w, h, d, hx, hy, hz, wCol, yaw), ch);
        c.b.add('prop', box(w + 0.5, 0.65, d + 0.5, hx, hy + h, hz, 0xd89f72, yaw), ch);
        c.b.add('prop', box(1.3, 2.35, 0.16, hx + fx * (d / 2 + 0.07), hy + 0.15, hz + fz * (d / 2 + 0.07), 0x0d9488, yaw), ch);
        // Projecting wooden vigas along roof line
        for (let vx = -w * 0.36; vx <= w * 0.36; vx += 2.2) {
          c.b.add('wood', box(0.22, 0.22, 1.2, hx + Math.cos(yaw) * vx + fx * (d / 2 + 0.4), hy + h - 0.35, hz - Math.sin(yaw) * vx + fz * (d / 2 + 0.4), 0x5c3a20, yaw), ch);
        }
      }

      c.world.addBox(hx - Math.max(w, d) / 2, hx + Math.max(w, d) / 2, hz - Math.max(w, d) / 2, hz + Math.max(w, d) / 2, hy + h + 3.0);
      if (idx < 3) {
        c.doors.push({ x: hx + fx * (d / 2 + 1.8), z: hz + fz * (d / 2 + 1.8), yaw, name: `${v.name} HOME`, kind: 'house' });
      }
    });

    // Village streetlamps & biome trees lining main street
    for (let s = -120; s <= 120; s += 48) {
      if (Math.abs(s) < 28) continue;
      addLamp(c, v.cx + s, v.cz + 10.5, 0, -1);
      addLamp(c, v.cx + 10.5, v.cz + s, -1, 0);
      const tKind = v.biome === 'coastal' || v.biome === 'desert' ? 2 : v.biome === 'alpine' ? 1 : 0;
      addTree(c, v.cx + s, v.cz - 14.5, tKind, rng.range(0.95, 1.38));
    }
  }
}

/**
 * Builds TWO FULL REGIONAL CITIES added to the 15-mile GTA STIX map:
 * 1. PORT STIX (Eastern Maritime Brick-and-Glass Harbor City at 4380, -480)
 * 2. SOLARA CITY (Western Sunbelt Desert-Modern Art-Deco Metropolis at -3600, 1380)
 */
function buildExtraCities(c: BCtx, rng: Rng) {
  for (const ec of EXTRA_CITIES) {
    const ch = c.chunk(ec.cx, ec.cz);
    const y0 = 0.04;
    c.places[ec.id] = { x: ec.cx, z: ec.cz };
    const isPort = ec.theme === 'maritime_brick';
    const cityMapColor = isPort ? '#9c5240' : '#d49a5a';

    // 5x5 Paved Avenue Grid (step = 108m, 4x4 full buildable blocks spanning 540m x 540m!)
    const step = 108;
    const roadHalf = 9.5;
    const gridMin = -2 * step;
    const gridMax = 2 * step;

    // Horizontal & Vertical Avenues + Clean Intersections + Zebra Crosswalks
    for (let i = -2; i <= 2; i++) {
      const zLine = ec.cz + i * step;
      const xLine = ec.cx + i * step;
      for (let j = -2; j < 2; j++) {
        const ax0 = ec.cx + j * step + roadHalf;
        const ax1 = ec.cx + (j + 1) * step - roadHalf;
        c.b.add('road', flat(ax0, zLine - roadHalf, ax1, zLine + roadHalf, y0 + 0.04, (px, pz) => [(pz - zLine + roadHalf) / 19, px / 12]), c.chunk((ax0 + ax1) / 2, zLine));

        const az0 = ec.cz + j * step + roadHalf;
        const az1 = ec.cz + (j + 1) * step - roadHalf;
        c.b.add('road', flat(xLine - roadHalf, az0, xLine + roadHalf, az1, y0 + 0.04, (px, pz) => [(px - xLine + roadHalf) / 19, pz / 12]), c.chunk(xLine, (az0 + az1) / 2));
      }
      for (let j = -2; j <= 2; j++) {
        const ix = ec.cx + j * step;
        const iCh = c.chunk(ix, zLine);
        c.b.add('inter', flat(ix - roadHalf, zLine - roadHalf, ix + roadHalf, zLine + roadHalf, y0 + 0.05, (px, pz) => [(px - (ix - roadHalf)) / 19, (pz - (zLine - roadHalf)) / 19]), iCh);
        // Crisp pedestrian zebra crosswalks framing every interior intersection
        if (Math.abs(i) < 2 && Math.abs(j) < 2) {
          c.b.add('xwalk', flat(ix - roadHalf + 1.2, zLine - roadHalf - 3.0, ix + roadHalf - 1.2, zLine - roadHalf - 0.3, y0 + 0.07, (px, pz) => [(px - ix) / 3.2, (pz - zLine) / 2.6]), iCh);
          c.b.add('xwalk', flat(ix - roadHalf + 1.2, zLine + roadHalf + 0.3, ix + roadHalf - 1.2, zLine + roadHalf + 3.0, y0 + 0.07, (px, pz) => [(px - ix) / 3.2, (pz - zLine) / 2.6]), iCh);
          c.b.add('xwalk', flat(ix - roadHalf - 3.0, zLine - roadHalf + 1.2, ix - roadHalf - 0.3, zLine + roadHalf - 1.2, y0 + 0.07, (px, pz) => [(pz - zLine) / 3.2, (px - ix) / 2.6]), iCh);
          c.b.add('xwalk', flat(ix + roadHalf + 0.3, zLine - roadHalf + 1.2, ix + roadHalf + 3.0, zLine + roadHalf - 1.2, y0 + 0.07, (px, pz) => [(pz - zLine) / 3.2, (px - ix) / 2.6]), iCh);
        }
      }
    }

    // Direct Highway Connector Avenues so players can drive smoothly off I-95 / SR-1 / SR-1A into each new city!
    if (isPort) {
      // Port Stix Harbor Boulevard heading south to I-95 (z=0) and further south toward Emerald Cove Marina!
      c.b.add('road', flat(ec.cx - 10, ec.cz + gridMax + roadHalf, ec.cx + 10, 468, y0 + 0.04, (px, pz) => [(px - (ec.cx - 10)) / 20, pz / 12]), c.chunk(ec.cx, 120));
    } else {
      // Solara Grand Palm Boulevard connecting north to SR-1A (z=560) and south to SR-1 (z=2200)!
      c.b.add('road', flat(ec.cx - 10, 574, ec.cx + 10, ec.cz + gridMin - roadHalf, y0 + 0.04, (px, pz) => [(px - (ec.cx - 10)) / 20, pz / 12]), c.chunk(ec.cx, 850));
      c.b.add('road', flat(ec.cx - 10, ec.cz + gridMax + roadHalf, ec.cx + 10, 2186, y0 + 0.04, (px, pz) => [(px - (ec.cx - 10)) / 20, pz / 12]), c.chunk(ec.cx, 1900));
    }

    c.mapRects.push({ x0: ec.cx - 260, z0: ec.cz - 260, x1: ec.cx + 260, z1: ec.cz + 260, c: cityMapColor });

    const portAwningCols = [0x1e5c52, 0x8f2d26, 0x1e4b6e, 0x3b4d5a];
    const solaraAwningCols = [0x0d9488, 0xc2612b, 0xb45309, 0x1e6b78];

    // Populate all 16 City Blocks (bi, bj in 0..3) around the 5x5 grid
    for (let bi = 0; bi < 4; bi++) {
      for (let bj = 0; bj < 4; bj++) {
        const bx = ec.cx + (bi - 1.5) * step;
        const bz = ec.cz + (bj - 1.5) * step;
        const bCh = c.chunk(bx, bz);
        const halfB = step * 0.5 - roadHalf;

        // Crisp raised sidewalk slab + beveled stone perimeter curb frame flush with road edge
        c.b.add('g_sidewalk', flat(bx - halfB, bz - halfB, bx + halfB, bz + halfB, y0 + 0.18, (px, pz) => [px / 4, pz / 4]), bCh);
        c.b.add('conc', curbFrame(bx - halfB, bz - halfB, bx + halfB, bz + halfB, y0 - 0.04, y0 + 0.18, isPort ? 0xb4bcc2 : 0xd6c7b2), bCh);

        // ---- CENTRAL CIVIC LANDMARK PLAZA (Block (1,1)) ----
        if (bi === 1 && bj === 1) {
          if (isPort) {
            // PORT STIX BRICK CLOCKTOWER SQUARE with recessed stone plinth, corner buttresses, arched base & café tables
            c.b.add('prop', box(15.6, 0.65, 15.6, bx, y0 + 0.16, bz, 0x262f36), bCh);
            c.b.add('conc', box(14.8, 1.4, 14.8, bx, y0 + 0.45, bz, 0xc4beb2), bCh);
            c.b.add('brickWall', box(13.8, 37, 13.8, bx, y0 + 1.8, bz, 0xd48e76), bCh);
            // 4 Vertical Limestone Corner Pilasters & Belt Courses framing the clocktower shaft
            for (const sx of [-6.95, 6.95]) {
              for (const sz of [-6.95, 6.95]) {
                c.b.add('prop', box(1.3, 37.6, 1.3, bx + sx, y0 + 1.6, bz + sz, 0xc8bfb0), bCh);
              }
            }
            for (const bh of [14, 26, 38.6]) {
              c.b.add('prop', box(15.4, 1.1, 15.4, bx, y0 + bh, bz, 0xc8bfb0), bCh);
            }
            c.b.add('brickWall', box(10.5, 11.2, 10.5, bx, y0 + 39.7, bz, 0xc9826c), bCh);
            c.b.add('propMetal', box(10.9, 5.8, 5.8, bx, y0 + 42.2, bz, 0x1e293b), bCh);
            c.b.add('propMetal', box(5.8, 5.8, 10.9, bx, y0 + 42.2, bz, 0x1e293b), bCh);
            c.b.add('emit', box(11.1, 4.8, 4.8, bx, y0 + 42.7, bz, 0xfef08a), bCh);
            c.b.add('emit', box(4.8, 4.8, 11.1, bx, y0 + 42.7, bz, 0xfef08a), bCh);
            c.b.add('propMetal', cone(7.6, 11.8, bx, y0 + 50.9, bz, 0x1e5c52, 4), bCh);
            c.b.add('propMetal', cyl(0.18, 0.34, 5.5, bx, y0 + 62.2, bz, 0xe2e8f0, 8), bCh);
            c.world.addBox(bx - 7.8, bx + 7.8, bz - 7.8, bz + 7.8, y0 + 64);
            for (const [tx, tz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]] as [number, number][]) {
              addTree(c, bx + tx, bz + tz, 0, 1.2);
              c.b.add('wood', box(3.6, 0.48, 0.85, bx + tx * 0.62, y0 + 0.22, bz + tz * 0.62, 0x865d38), bCh);
              c.b.add('propMetal', cyl(0.06, 0.06, 2.4, bx + tx * 0.42, y0 + 0.2, bz + tz * 0.42, 0x26323d, 6), bCh);
              c.b.add('prop', cone(1.75, 0.55, bx + tx * 0.42, y0 + 2.45, bz + tz * 0.42, 0x1e5c52, 8), bCh);
            }
          } else {
            // SOLARA CITY SUNBELT BOTANICAL FOUNTAIN PLAZA with stepped sandstone tiers, pergola shade & palms
            c.b.add('prop', cyl(19.6, 20.6, 0.55, bx, y0 + 0.16, bz, 0x3b2c22, 24), bCh);
            c.b.add('prop', cyl(18.2, 19.4, 0.95, bx, y0 + 0.32, bz, 0xe6be8a, 24), bCh);
            c.b.add('pool', cyl(16.4, 16.4, 0.45, bx, y0 + 0.85, bz, 0x14b8a6, 24), bCh);
            c.b.add('prop', cyl(5.6, 7.2, 3.8, bx, y0 + 1.0, bz, 0xdca06a, 16), bCh);
            c.b.add('propMetal', cyl(3.4, 3.8, 0.55, bx, y0 + 4.8, bz, 0xc89642, 16), bCh);
            c.b.add('emit', sph(2.8, bx, y0 + 6.9, bz, 0xfde047, 1, 1, 1, 14), bCh);
            c.world.addCircle(bx, bz, 19.0, y0 + 9.0, 'solara_fountain');
            for (let p = 0; p < 8; p++) {
              const a = (p / 8) * Math.PI * 2;
              addTree(c, bx + Math.cos(a) * 29, bz + Math.sin(a) * 29, 3, 1.38);
              c.b.add('wood', box(3.0, 0.48, 0.72, bx + Math.cos(a) * 22.5, y0 + 0.22, bz + Math.sin(a) * 22.5, 0x8f623c, -a), bCh);
            }
          }
          continue;
        }

        // ---- 2 TO 3 BESPOKE ARCHITECTURALLY ARTICULATED TOWERS / LOFTS PER BLOCK ----
        const isCore = (bi === 1 || bi === 2) && (bj === 1 || bj === 2);
        const layouts: [number, number, number, number][] = isCore
          ? [[-18, -14, 27, 31], [18, 12, 27, 33]]
          : [[-19, -18, 27, 27], [19, -18, 25, 27], [0, 19, 52, 23]];

        layouts.forEach(([ox, oz, w, d], lIdx) => {
          const tx = bx + ox, tz = bz + oz;
          const floors = isCore ? rng.int(11, 20) : rng.int(4, 11);
          const h = floors * 3.5;

          // Recessed dark ground-contact AO shadow plinth anchoring every building firmly to the sidewalk!
          c.b.add('prop', box(w + 0.85, 0.42, d + 0.85, tx, y0 + 0.16, tz, 0x1e252d), bCh);

          if (isPort) {
            // PORT STIX: Authentic Kiln-Fired Brick Towers, Timber-Trimmed Harbor Lofts & Reflective Maritime Skyscrapers
            const useGlass = isCore && lIdx === 0;
            const useRawBrick = !useGlass && (bi + bj + lIdx) % 3 === 0;
            const mat = useGlass ? 'f_glass' : useRawBrick ? 'brickWall' : 'f_brick';
            const col = useGlass ? 0x9ec4d8 : useRawBrick ? 0xcf8972 : (lIdx % 2 ? 0xd99a84 : 0xc6826c);
            const awnCol = portAwningCols[(bi + bj + lIdx) % portAwningCols.length];

            // Main shaft
            c.b.add(mat, box(w, h, d, tx, y0 + 0.32, tz, col), bCh);

            // Ground-floor architectural timber/stone storefront arcade with recessed glass, warm interior glow & projecting fabric awnings!
            c.b.add(useGlass ? 'propMetal' : 'woodSiding', box(w + 0.45, 4.0, d + 0.45, tx, y0 + 0.32, tz, useGlass ? 0x2c3a46 : 0x7a5436), bCh);
            c.b.add('glass', box(w * 0.78, 2.75, d + 0.56, tx, y0 + 0.85, tz, 0x264d62), bCh);
            c.b.add('glass', box(w + 0.56, 2.75, d * 0.72, tx, y0 + 0.85, tz, 0x264d62), bCh);
            c.b.add('emit', box(w * 0.62, 0.55, d + 0.48, tx, y0 + 3.15, tz, 0xffe8b6), bCh);
            // Projecting storefront awnings on front & back facades
            c.b.add('prop', box(w * 0.82, 0.24, 1.9, tx, y0 + 3.85, tz + d / 2 + 0.85, awnCol), bCh);
            c.b.add('prop', box(w * 0.82, 0.24, 1.9, tx, y0 + 3.85, tz - d / 2 - 0.85, awnCol), bCh);
            // Storefront cornice ledge separating ground arcade from upper tower
            c.b.add('prop', box(w + 1.1, 0.58, d + 1.1, tx, y0 + 4.25, tz, 0xc6bdb0), bCh);

            // Vertical Architectural Corner Pilasters & Mid-Height Stone Stringcourses (breaks up box silhouettes!)
            const pilCol = useGlass ? 0xcad4de : 0xc8bfb0;
            const pilMat = useGlass ? 'propMetal' : 'prop';
            for (const sx of [-w / 2, w / 2]) {
              for (const sz of [-d / 2, d / 2]) {
                c.b.add(pilMat, box(0.95, h + 0.3, 0.95, tx + sx, y0 + 0.32, tz + sz, pilCol), bCh);
              }
            }
            if (floors >= 7) {
              const midY = y0 + 0.32 + Math.floor(floors * 0.55) * 3.5;
              c.b.add('prop', box(w + 0.75, 0.52, d + 0.75, tx, midY, tz, 0xc8bfb0), bCh);
              // Projecting cast-iron harbor loft balconies on upper levels
              for (const bFl of [Math.floor(floors * 0.45), Math.floor(floors * 0.75)]) {
                const by = y0 + 0.32 + bFl * 3.5;
                c.b.add('propMetal', box(w * 0.46, 0.18, 1.45, tx, by, tz + d / 2 + 0.68, 0x26323d), bCh);
                c.b.add('propMetal', box(w * 0.46, 0.92, 0.08, tx, by + 0.18, tz + d / 2 + 1.36, 0x1e293b), bCh);
              }
            }

            // Detailed Roofline: Deep Cornice + Parapet Coping + Mechanical Penthouse + HVAC Units / Timber Water Tank
            c.b.add('prop', box(w + 1.25, 0.92, d + 1.25, tx, y0 + 0.32 + h, tz, 0xc8bfb0), bCh);
            c.b.add('roof', box(w - 0.8, 0.25, d - 0.8, tx, y0 + 1.1 + h, tz, 0x4b5158), bCh);
            // Rooftop HVAC chiller box with dark louver face
            c.b.add('propMetal', box(4.4, 1.65, 3.6, tx - w * 0.22, y0 + 1.25 + h, tz - d * 0.16, 0x9aa4ae), bCh);
            c.b.add('prop', box(3.8, 1.1, 0.18, tx - w * 0.22, y0 + 1.55 + h, tz - d * 0.16 + 1.82, 0x262f38), bCh);
            if (floors >= 8) {
              c.b.add(useGlass ? 'f_glass' : 'brickWall', box(w * 0.58, 5.8, d * 0.58, tx, y0 + 1.2 + h, tz, col), bCh);
              c.b.add('prop', box(w * 0.62, 0.55, d * 0.62, tx, y0 + 7.0 + h, tz, 0xc8bfb0), bCh);
              if (useGlass) {
                c.b.add('propMetal', cyl(0.24, 0.52, 12.5, tx, y0 + 7.5 + h, tz, 0xdce4ea, 8), bCh);
              } else {
                // Classic wooden rooftop water tower on steel stilt legs
                for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
                  c.b.add('propMetal', cyl(0.14, 0.16, 2.6, tx + w * 0.2 + lx, y0 + 1.2 + h, tz + lz, 0x334155, 6), bCh);
                }
                c.b.add('wood', cyl(2.6, 2.6, 3.8, tx + w * 0.2, y0 + 3.6 + h, tz, 0x8a603b, 12), bCh);
                c.b.add('propMetal', cyl(2.68, 2.68, 0.16, tx + w * 0.2, y0 + 4.5 + h, tz, 0x26323d, 12), bCh);
                c.b.add('propMetal', cyl(2.68, 2.68, 0.16, tx + w * 0.2, y0 + 6.1 + h, tz, 0x26323d, 12), bCh);
                c.b.add('prop', cone(2.95, 1.85, tx + w * 0.2, y0 + 7.4 + h, tz, 0x3b444c, 12), bCh);
              }
            }
          } else {
            // SOLARA CITY: Sunbelt Stepped Art-Deco Sandstone Towers, Bronze Solar Glass & Shaded Brise-Soleil Balconies
            const useSolarGlass = isCore && lIdx === 1;
            const mat = useSolarGlass ? 'f_glass' : (bi + bj + lIdx) % 2 === 0 ? 'f_stone' : 'f_apartment';
            const col = useSolarGlass ? 0xe5c488 : lIdx % 2 === 0 ? 0xecd2ab : 0xe2b285;
            const awnCol = solaraAwningCols[(bi + bj + lIdx) % solaraAwningCols.length];

            // Main tower body
            c.b.add(mat, box(w, h, d, tx, y0 + 0.32, tz, col), bCh);

            // Sunbelt terracotta colonnade arcade podium with deep recessed turquoise/amber storefront glass & shade awnings
            c.b.add('prop', box(w + 0.5, 4.0, d + 0.5, tx, y0 + 0.32, tz, 0xc97b4b), bCh);
            c.b.add('glass', box(w * 0.80, 2.7, d + 0.62, tx, y0 + 0.85, tz, 0x14b8a6), bCh);
            c.b.add('glass', box(w + 0.62, 2.7, d * 0.72, tx, y0 + 0.85, tz, 0x14b8a6), bCh);
            c.b.add('emit', box(w * 0.64, 0.52, d + 0.54, tx, y0 + 3.15, tz, 0xfef08a), bCh);
            c.b.add('prop', box(w * 0.82, 0.22, 2.1, tx, y0 + 3.85, tz + d / 2 + 0.95, awnCol), bCh);
            c.b.add('prop', box(w * 0.82, 0.22, 2.1, tx, y0 + 3.85, tz - d / 2 - 0.95, awnCol), bCh);
            c.b.add('prop', box(w + 1.2, 0.56, d + 1.2, tx, y0 + 4.25, tz, 0xe8cca0), bCh);

            // Art-Deco Vertical Fluted Sandstone Fin Pilasters rising above the parapet!
            for (const sx of [-w / 2, 0, w / 2]) {
              c.b.add('prop', box(0.95, h + 1.8, 0.85, tx + sx, y0 + 0.32, tz + d / 2 + 0.18, 0xf0dac0), bCh);
              c.b.add('prop', box(0.95, h + 1.8, 0.85, tx + sx, y0 + 0.32, tz - d / 2 - 0.18, 0xf0dac0), bCh);
            }
            // Projecting desert sun-shade brise-soleil ledges & bronze-railed terraces
            for (let fl = 3; fl < floors; fl += 3) {
              const fy = y0 + 0.32 + fl * 3.5;
              c.b.add('prop', box(w + 0.95, 0.34, d + 0.95, tx, fy, tz, 0xdca06a), bCh);
            }

            // Stepped Art-Deco Ziggurat Sunset Crown, Glowing Gold Frieze & Bronze Spire
            c.b.add('prop', box(w + 1.1, 0.95, d + 1.1, tx, y0 + 0.32 + h, tz, 0xd48e58), bCh);
            c.b.add('roof', box(w - 0.8, 0.25, d - 0.8, tx, y0 + 1.15 + h, tz, 0x8b7d6b), bCh);
            if (floors >= 7) {
              c.b.add('f_stone', box(w * 0.64, 6.8, d * 0.64, tx, y0 + 1.2 + h, tz, 0xf2dfc2), bCh);
              c.b.add('emit', box(w * 0.67, 0.62, d * 0.67, tx, y0 + 7.45 + h, tz, 0xfbbf24), bCh);
              c.b.add('prop', box(w * 0.38, 4.6, d * 0.38, tx, y0 + 8.1 + h, tz, 0xc87444), bCh);
              c.b.add('propMetal', cyl(0.20, 0.42, 8.5, tx, y0 + 12.6 + h, tz, 0xd4a24c, 8), bCh);
            } else {
              c.b.add('propMetal', box(4.2, 1.5, 3.4, tx + w * 0.18, y0 + 1.25 + h, tz, 0xb8a894), bCh);
            }
          }

          c.world.addBox(tx - w / 2, tx + w / 2, tz - d / 2, tz + d / 2, y0 + h + 8);
          c.mapRects.push({ x0: tx - w / 2, z0: tz - d / 2, x1: tx + w / 2, z1: tz + d / 2, c: isPort ? '#b36b56' : '#d9a46c' });

          // Interactive Enterable Shops, Banks, Diners, Nightclubs & Apartments in BOTH new cities!
          if (lIdx === 0) {
            const doorPool: { kind: 'diner' | 'bank' | 'shop' | 'nightclub' | 'apartment' | 'boxing' | 'casino' | 'barber'; label: string }[] = isPort
              ? [
                  { kind: 'bank', label: 'PORT STIX MARITIME BANK' },
                  { kind: 'diner', label: 'PORT STIX BRICKHOUSE DINER' },
                  { kind: 'boxing', label: 'PORT STIX DOCKSIDE BOXING' },
                  { kind: 'nightclub', label: 'HARBOR LOFT NIGHTCLUB' },
                  { kind: 'shop', label: 'PORT STIX GENERAL MARKET' },
                  { kind: 'apartment', label: 'BRICKWORKS WATERFRONT LOFTS' },
                ]
              : [
                  { kind: 'casino', label: 'SOLARA SUNSET CASINO' },
                  { kind: 'bank', label: 'SOLARA DESERT RESERVE BANK' },
                  { kind: 'diner', label: 'SOLARA PALM DINER' },
                  { kind: 'barber', label: 'SOLARA ART-DECO BARBER' },
                  { kind: 'nightclub', label: 'MIRAGE ROOFTOP CLUB' },
                  { kind: 'apartment', label: 'SOLARA TERRACE RESIDENCES' },
                ];
            const pick = doorPool[(bi * 4 + bj) % doorPool.length];
            c.doors.push({ x: tx, z: tz + d / 2 + 1.8, yaw: 0, name: pick.label, kind: pick.kind });
          }
        });

        // Rich Street-Level Furniture: Streetlamps, Corner Trees, Timber Benches, Cast-Iron Bollards & Sidewalk Café Umbrellas!
        addLamp(c, bx - halfB + 1.8, bz + halfB - 1.8, 1, -1);
        addLamp(c, bx + halfB - 1.8, bz - halfB + 1.8, -1, 1);
        addTree(c, bx - halfB + 4.8, bz - halfB + 4.8, isPort ? 0 : 3, 1.15);
        addTree(c, bx + halfB - 4.8, bz + halfB - 4.8, isPort ? 0 : 3, 1.15);
        addTree(c, bx - halfB + 4.8, bz + halfB - 4.8, isPort ? 0 : 3, 1.0);
        // Sidewalk benches & bollards along avenue frontage
        c.b.add('wood', box(2.8, 0.45, 0.65, bx, y0 + 0.22, bz + halfB - 2.2, 0x865d38), bCh);
        c.b.add('wood', box(2.8, 0.45, 0.65, bx, y0 + 0.22, bz - halfB + 2.2, 0x865d38), bCh);
        for (const ox of [-10, 10]) {
          c.b.add('propMetal', cyl(0.11, 0.12, 0.85, bx + ox, y0 + 0.18, bz + halfB - 1.4, 0x26323d, 6), bCh);
          c.b.add('propMetal', cyl(0.11, 0.12, 0.85, bx + ox, y0 + 0.18, bz - halfB + 1.4, 0x26323d, 6), bCh);
        }
        // Corner fire hydrant + café patio sun umbrella on alternating blocks
        c.b.add('prop', cyl(0.18, 0.22, 0.78, bx + halfB - 1.8, y0 + 0.18, bz + halfB - 6.0, 0xc8372d, 8), bCh);
        if ((bi + bj) % 2 === 0) {
          const ux = bx + halfB - 5.2, uz = bz - 4;
          c.b.add('propMetal', cyl(0.05, 0.05, 2.35, ux, y0 + 0.2, uz, 0x26323d, 6), bCh);
          c.b.add('wood', cyl(0.68, 0.68, 0.08, ux, y0 + 0.92, uz, 0x8d633b, 10), bCh);
          c.b.add('prop', cone(1.65, 0.52, ux, y0 + 2.42, uz, isPort ? 0x1e5c52 : 0x0d9488, 8), bCh);
        }
      }
    }

    // Extra Maritime Harbor Cranes on Port Stix Southeast Edge
    if (isPort) {
      for (let k = 0; k < 2; k++) {
        const kx = ec.cx + 286, kz = ec.cz + 60 + k * 95;
        const kCh = c.chunk(kx, kz);
        c.b.add('propMetal', box(1.2, 24, 1.2, kx - 5, y0, kz - 4, 0xd9483b), kCh);
        c.b.add('propMetal', box(1.2, 24, 1.2, kx + 5, y0, kz - 4, 0xd9483b), kCh);
        c.b.add('propMetal', box(1.2, 24, 1.2, kx - 5, y0, kz + 4, 0xd9483b), kCh);
        c.b.add('propMetal', box(1.2, 24, 1.2, kx + 5, y0, kz + 4, 0xd9483b), kCh);
        c.b.add('propMetal', box(34, 2.2, 9.5, kx + 4, y0 + 23.5, kz, 0xe05344), kCh);
        c.world.addBox(kx - 6, kx + 6, kz - 5, kz + 5, y0 + 25);
      }
    }
    void ch;
  }
}

/** Builds both National Parks (Redwood Crest NP & Emerald Canyon NP). */
function buildNationalParks(c: BCtx, rng: Rng) {
  for (const np of NATIONAL_PARKS) {
    c.places[np.id] = { x: np.visitorX, z: np.visitorZ };
    const ch = c.chunk(np.visitorX, np.visitorZ);
    const vy = Math.max(0.05, terrainHeightAt(np.visitorX, np.visitorZ));

    // Park Entrance Timber / Sandstone Archway spanning the park entry drive off Hwy 18
    const ax = np.visitorX, az = np.visitorZ - 140;
    const ay = Math.max(0.05, terrainHeightAt(ax, az));
    const archCh = c.chunk(ax, az);
    const pillarCol = np.biome === 'redwood' ? 0x6b4428 : 0xb86a46;
    const beamCol = np.biome === 'redwood' ? 0x4f321c : 0x8c4d32;
    for (const side of [-1, 1]) {
      c.b.add('prop', box(2.8, 3.2, 2.8, ax + side * 12.5, ay - 0.5, az, 0x7c756c), archCh);
      c.b.add('wood', cyl(0.95, 1.15, 9.6, ax + side * 12.5, ay + 2.4, az, pillarCol, 10), archCh);
      c.world.addCircle(ax + side * 12.5, az, 1.5, ay + 12, 'park_gate');
    }
    c.b.add('wood', box(28.5, 1.4, 1.8, ax, ay + 10.6, az, beamCol), archCh);
    c.b.add('prop', box(20, 2.4, 0.35, ax, ay + 11.4, az, 0x2c4b34), archCh);
    c.b.add('emit', box(17.5, 0.9, 0.42, ax, ay + 12.1, az, 0xf7e3a8), archCh);

    // Park Visitor Center & Ranger Lodge + Parking Apron
    c.b.add('g_asph', flat(np.visitorX - 46, np.visitorZ - 36, np.visitorX + 46, np.visitorZ + 38, vy + 0.05, (px, pz) => [px / 6, pz / 6]), ch);
    c.b.add('prop', box(30, 1.1, 18, np.visitorX, vy - 0.9, np.visitorZ - 8, 0x7d7a74), ch);
    c.b.add('wood', box(28, 7.2, 16, np.visitorX, vy, np.visitorZ - 8, np.biome === 'redwood' ? 0x7d5232 : 0xc47e54), ch);
    addGableRoof(c, 'prop', 31, 4.6, 19, np.visitorX, vy + 7.2, np.visitorZ - 8, 0x2f4837, 0, ch, np.biome === 'redwood' ? 0x7d5232 : 0xc47e54);
    c.b.add('glass', box(18, 4.2, 0.16, np.visitorX, vy + 0.8, np.visitorZ + 0.1, 0x2a5064), ch);
    c.b.add('emit', box(12, 0.7, 0.16, np.visitorX, vy + 5.8, np.visitorZ + 0.14, 0xfff0be), ch);
    c.world.addBox(np.visitorX - 14.5, np.visitorX + 14.5, np.visitorZ - 16.5, np.visitorZ + 0.5, vy + 11.5);
    c.doors.push({
      x: np.visitorX,
      z: np.visitorZ + 1.8,
      yaw: 0,
      name: np.biome === 'redwood' ? 'REDWOOD VISITOR CENTER' : 'EMERALD CANYON LODGE',
      kind: np.biome === 'redwood' ? 'shop' : 'diner',
    });
    c.mapRects.push({ x0: np.visitorX - 48, z0: np.visitorZ - 38, x1: np.visitorX + 48, z1: np.visitorZ + 40, c: '#6e7b64' });

    if (np.biome === 'redwood') {
      // GIANT SEQUOIA CATHEDRAL GROVE (massive redwood trunks + towering crowns)
      for (let i = 0; i < 64; i++) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = Math.sqrt(rng.range(0.06, 0.92));
        const tx = np.cx + Math.cos(ang) * np.rx * 0.78 * rad;
        const tz = np.cz + Math.sin(ang) * np.rz * 0.78 * rad;
        if (Math.hypot(tx - np.visitorX, tz - np.visitorZ) < 75) continue;
        if (Math.abs(tz - -7800) < 42) continue;
        const gy = terrainHeightAt(tx, tz);
        if (gy < 0.2) continue;
        const tCh = c.chunk(tx, tz);
        const h = rng.range(34, 58);
        const rBase = rng.range(2.2, 3.6);
        c.b.add('wood', cyl(rBase * 0.52, rBase, h, tx, gy - 1.2, tz, 0x6e3622, 10), tCh);
        // Layered lush sequoia canopy tiers
        for (let tier = 0; tier < 3; tier++) {
          const ty = gy + h * (0.48 + tier * 0.19);
          const cr = rBase * (4.4 - tier * 0.95);
          c.b.add('prop', cone(cr, h * 0.34, tx, ty, tz, tier === 2 ? 0x244c2a : 0x1d4023, 9), tCh);
        }
        c.world.addCircle(tx, tz, rBase * 0.85, gy + h, 'sequoia');
      }
      // Iconic Fallen Redwood Drive-Through Log near visitor trail
      const lx = np.visitorX - 65, lz = np.visitorZ + 42;
      const ly = Math.max(0.2, terrainHeightAt(lx, lz));
      const logG = new THREE.CylinderGeometry(2.6, 3.1, 24, 12);
      logG.rotateZ(Math.PI / 2);
      logG.translate(lx, ly + 2.2, lz);
      c.b.add('wood', finish(logG, 0x6b3824), c.chunk(lx, lz));
    } else {
      // EMERALD CANYON NATIONAL PARK: Giant Natural Red-Rock Stone Arch + Emerald Alpine Lake + Hoodoos
      const ax2 = np.cx + 180, az2 = np.cz + 140;
      const ay2 = Math.max(0.5, terrainHeightAt(ax2, az2));
      const aCh = c.chunk(ax2, az2);
      // Natural Sandstone Arch spanning 44 meters wide & 32 meters high!
      for (const side of [-1, 1]) {
        c.b.add('prop', cyl(7.5, 11.5, 28, ax2 + side * 22, ay2 - 3, az2, 0xb86442, 10), aCh);
        c.b.add('prop', box(11, 12, 12, ax2 + side * 19, ay2 + 18, az2, 0xc4704c), aCh);
        c.world.addCircle(ax2 + side * 22, az2, 10.5, ay2 + 30, 'arch_pillar');
      }
      // Sculpted segmented rock arch span
      for (let i = -3; i <= 3; i++) {
        const t = i / 3;
        const py = ay2 + 24 + (1 - t * t) * 7.5;
        c.b.add('prop', box(10.5, 6.2 - Math.abs(t) * 1.2, 9.5, ax2 + t * 18, py, az2, i % 2 === 0 ? 0xc8744e : 0xb46240), aCh);
      }

      // Shimmering Emerald Alpine Canyon Lake
      const lakeX = np.cx - 260, lakeZ = np.cz + 460;
      const lakeY = Math.max(0.4, terrainHeightAt(lakeX, lakeZ)) + 0.35;
      const lCh = c.chunk(lakeX, lakeZ);
      c.b.add('pool', cyl(135, 135, 0.35, lakeX, lakeY, lakeZ, 0x1eb9a6, 24), lCh);
      c.b.add('wood', box(18, 0.4, 34, lakeX + 128, lakeY + 0.6, lakeZ, 0x87623d), lCh);
      c.mapRects.push({ x0: lakeX - 135, z0: lakeZ - 135, x1: lakeX + 135, z1: lakeZ + 135, c: '#1ca69a' });

      // Red-rock sandstone spires / hoodoos across the canyon
      for (let i = 0; i < 34; i++) {
        const ang = rng.range(0, Math.PI * 2);
        const rad = Math.sqrt(rng.range(0.14, 0.88));
        const hx = np.cx + Math.cos(ang) * np.rx * 0.72 * rad;
        const hz = np.cz + Math.sin(ang) * np.rz * 0.72 * rad;
        if (Math.hypot(hx - np.visitorX, hz - np.visitorZ) < 90) continue;
        if (Math.hypot(hx - lakeX, hz - lakeZ) < 165) continue;
        if (Math.abs(hz - -7800) < 48) continue;
        const hy = terrainHeightAt(hx, hz);
        const h = rng.range(16, 44);
        const r = rng.range(4.2, 9.5);
        const hCh = c.chunk(hx, hz);
        c.b.add('prop', cyl(r * 0.58, r, h, hx, hy - 2.5, hz, i % 2 ? 0xc26e48 : 0xa85838, 8), hCh);
        c.b.add('prop', cyl(r * 0.78, r * 0.56, 3.2, hx, hy + h - 3, hz, 0xd48458, 8), hCh);
        c.world.addCircle(hx, hz, r * 0.9, hy + h, 'hoodoo');
      }
    }
  }
}

/** Builds Whispering Pines Forest Campsite (tents, A-frame cabins, glowing campfires, picnic tables, trailhead). */
function buildForestCampsite(c: BCtx, rng: Rng) {
  const cz = CAMPSITE_ZONE;
  const ch = c.chunk(cz.cx, cz.cz);
  const y0 = Math.max(0.08, terrainHeightAt(cz.cx, cz.cz));
  c.places.campsite = { x: cz.cx, z: cz.cz };

  // Gravel campsite loop & central campfire clearing
  c.b.add('prop', cyl(68, 72, 0.24, cz.cx, y0 - 0.12, cz.cz, 0x8c7b60, 20), ch);
  c.mapRects.push({ x0: cz.cx - 80, z0: cz.cz - 80, x1: cz.cx + 80, z1: cz.cz + 80, c: '#7a8a5e' });

  // Central Trailhead Information Kiosk & Ranger Cabin
  c.b.add('wood', box(11, 4.6, 8.5, cz.cx, y0, cz.cz - 46, 0x7c5432), ch);
  addGableRoof(c, 'prop', 12.2, 3.2, 9.6, cz.cx, y0 + 4.6, cz.cz - 46, 0x2d4834, 0, ch, 0x7c5432);
  c.world.addBox(cz.cx - 5.6, cz.cx + 5.6, cz.cz - 50.5, cz.cz - 41.5, y0 + 7.5);
  c.doors.push({ x: cz.cx, z: cz.cz - 40.5, yaw: 0, name: 'CAMPSITE RANGER STATION', kind: 'house' });

  // 4 Rustic A-Frame Wooden Camper Cabins
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const kx = cz.cx + Math.cos(a) * 58, kz = cz.cz + Math.sin(a) * 58;
    const ky = Math.max(0.05, terrainHeightAt(kx, kz));
    const yaw = Math.atan2(cz.cx - kx, cz.cz - kz);
    c.b.add('wood', box(7.6, 0.6, 9.4, kx, ky - 0.25, kz, 0x6b472a, yaw), ch);
    addGableRoof(c, 'wood', 7.2, 5.4, 8.8, kx, ky + 0.3, kz, 0x5c3c24, yaw, ch, 0x754e30);
    c.b.add('emit', box(2.2, 1.4, 0.15, kx + Math.sin(yaw) * 4.45, ky + 1.8, kz + Math.cos(yaw) * 4.45, 0xffd584, yaw), ch);
    c.world.addBox(kx - 4.2, kx + 4.2, kz - 4.2, kz + 4.2, ky + 5.6);
  }

  // 10 Colorful Pitched Camping Tents + Wooden Picnic Tables
  const tentCols = [0xe0533c, 0x2b8cbe, 0xe6a119, 0x2e9c68, 0xd45b88];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rad = i % 2 === 0 ? 32 : 44;
    const tx = cz.cx + Math.cos(a) * rad, tz = cz.cz + Math.sin(a) * rad;
    const ty = Math.max(0.05, terrainHeightAt(tx, tz));
    const yaw = a + Math.PI / 2;
    addGableRoof(c, 'prop', 3.4, 2.1, 4.4, tx, ty, tz, tentCols[i % tentCols.length], yaw, ch);
    // Wooden picnic table beside each tent
    const px = tx + Math.cos(a + 0.22) * 5.2, pz = tz + Math.sin(a + 0.22) * 5.2;
    c.b.add('wood', box(2.2, 0.12, 1.1, px, ty + 0.78, pz, 0x8e633c, yaw), ch);
    c.b.add('wood', box(2.2, 0.08, 0.34, px, ty + 0.44, pz + 0.78, 0x8e633c, yaw), ch);
    c.b.add('wood', box(2.2, 0.08, 0.34, px, ty + 0.44, pz - 0.78, 0x8e633c, yaw), ch);
  }

  // 5 Stone-Ringed Glowing Campfires + Log Benches
  const fireSpots: [number, number][] = [[0, 0], [-20, -14], [22, -12], [-18, 18], [20, 18]];
  for (const [ox, oz] of fireSpots) {
    const fx = cz.cx + ox, fz = cz.cz + oz;
    const fy = Math.max(0.05, terrainHeightAt(fx, fz));
    c.b.add('prop', cyl(1.35, 1.55, 0.32, fx, fy, fz, 0x6b6f75, 10), ch);
    c.b.add('wood', box(1.2, 0.24, 0.28, fx, fy + 0.14, fz, 0x4d311c, 0.6), ch);
    c.b.add('wood', box(1.2, 0.24, 0.28, fx, fy + 0.14, fz, 0x4d311c, -0.7), ch);
    c.b.add('emit', cone(0.58, 1.15, fx, fy + 0.22, fz, 0xff7b1c, 7), ch);
    c.b.add('emit', cone(0.32, 0.78, fx, fy + 0.32, fz, 0xffe066, 7), ch);
    // Split log benches around fire
    c.b.add('wood', box(2.6, 0.42, 0.48, fx, fy, fz + 2.6, 0x704a2b), ch);
    c.b.add('wood', box(2.6, 0.42, 0.48, fx, fy, fz - 2.6, 0x704a2b), ch);
  }

  // Dense Tall Pine Ring framing Whispering Pines Campsite
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const r = rng.range(76, 155);
    addTree(c, cz.cx + Math.cos(a) * r, cz.cz + Math.sin(a) * r, 1, rng.range(1.25, 2.05), true);
  }
}

/** Builds Mount Nova Alpine Overlook Lodge, Summit Weather Spire & Mountain Trailhead. */
function buildMountNovaLandmarks(c: BCtx) {
  const m = MOUNT_NOVA;
  c.places.mount_nova = { x: m.overlookX, z: m.overlookZ };

  // Alpine Overlook Lodge & Cantilevered Viewing Deck on Mount Nova's southern shoulder
  const ox = m.overlookX, oz = m.overlookZ;
  const oy = Math.max(1.0, terrainHeightAt(ox, oz));
  const oCh = c.chunk(ox, oz);
  c.b.add('prop', box(34, 8.0, 24, ox, oy - 7.6, oz, 0x6f747a), oCh);
  c.b.add('wood', box(26, 7.6, 16, ox, oy, oz, 0x7a5131), oCh);
  addGableRoof(c, 'prop', 29, 5.2, 19, ox, oy + 7.6, oz, 0x323b42, 0, oCh, 0x7a5131);
  c.b.add('glass', box(16, 4.4, 0.16, ox, oy + 1.2, oz + 8.1, 0x3b6478), oCh);
  c.b.add('emit', box(14, 0.6, 0.18, ox, oy + 6.0, oz + 8.15, 0xffe4a0), oCh);
  // Cantilevered alpine viewing balcony
  c.b.add('wood', box(28, 0.45, 9, ox, oy + 0.1, oz + 12.5, 0x8c603a), oCh);
  c.b.add('propMetal', box(28, 1.05, 0.16, ox, oy + 0.55, oz + 16.9, 0x323a42), oCh);
  c.world.addBox(ox - 13.5, ox + 13.5, oz - 8.5, oz + 8.5, oy + 12);
  c.doors.push({ x: ox, z: oz + 9.4, yaw: 0, name: 'MOUNT NOVA ALPINE LODGE', kind: 'diner' });
  c.mapRects.push({ x0: ox - 24, z0: oz - 16, x1: ox + 24, z1: oz + 20, c: '#a4b2c2' });

  // Summit Snow-Capped Weather Observatory & Aviation Red/White Spire at the 340m Peak!
  const px = m.cx, pz = m.cz;
  const py = terrainHeightAt(px, pz);
  const pCh = c.chunk(px, pz);
  c.b.add('prop', cyl(14, 18, 12, px, py - 10, pz, 0x707780, 12), pCh);
  c.b.add('prop', box(16, 6.2, 12, px, py, pz, 0xd8dfe6), pCh);
  c.b.add('prop', sph(5.2, px - 4, py + 6.2, pz, 0xf2f6fa, 1, 0.9, 1, 12), pCh);
  c.b.add('propMetal', cyl(0.45, 1.15, 36, px + 5, py + 6, pz, 0xd8322a, 8), pCh);
  c.b.add('propMetal', cyl(0.75, 0.95, 10, px + 5, py + 16, pz, 0xf4f6f8, 8), pCh);
  c.b.add('red', sph(1.1, px + 5, py + 42.5, pz, 0xff2a2a, 1, 1, 1, 8), pCh);
  c.world.addCircle(px, pz, 12, py + 42, 'summit_station');
}

/** Builds Fort Nova Military Base: twin runways, hardened hangars, radar domes, barracks, watchtowers & gatehouse. */
function buildMilitaryBase(c: BCtx, rng: Rng) {
  const m = MILITARY_BASE;
  const ch = c.chunk(m.cx, m.cz);
  const y0 = 0.04;
  c.places.military_base = { x: m.gateX + 180, z: m.gateZ };

  // Massive Concrete Base Tarmac & Apron (clean vertical hierarchy: 0.02 concrete -> 0.09 apron/taxiways -> 0.10 road -> 0.16 runways)
  c.b.add('conc', flat(m.x0, m.z0, m.x1, m.z1, 0.02, (px, pz) => [px / 18, pz / 18]), ch);
  c.mapRects.push({ x0: m.x0, z0: m.z0, x1: m.x1, z1: m.z1, c: '#545d56' });

  // Twin Military Tactical Runways (MIL-1 at z=-920, MIL-2 at z=-1240) + Disjoint Cross Taxiways
  const milRunways = AIRPORT_RUNWAYS.filter((r) => r.military);
  for (const rwy of milRunways) {
    const rCh = c.chunk(rwy.cx, rwy.cz);
    const rx0 = rwy.cx - rwy.length / 2;
    const rx1 = rwy.cx + rwy.length / 2;
    const rw = rwy.width / 2;
    c.b.add('runway', flat(rx0, rwy.cz - rw, rx1, rwy.cz + rw, 0.16, (px, pz) => [(pz - (rwy.cz - rw)) / rwy.width, (px - rx0) / 140]), rCh);
    // Runway edge lights & arrestor cables
    for (let x = rx0 + 40; x <= rx1 - 40; x += 110) {
      c.b.add('emit', box(0.45, 0.22, 0.45, x, 0.18, rwy.cz - rw - 0.8, 0xffe488), rCh);
      c.b.add('emit', box(0.45, 0.22, 0.45, x, 0.18, rwy.cz + rw + 0.8, 0xffe488), rCh);
    }
    c.mapRects.push({ x0: rx0, z0: rwy.cz - rw, x1: rx1, z1: rwy.cz + rw, c: '#262b30' });
  }
  // Taxiways linking MIL-1, MIL-2 and the Hardened Hangar Apron (disjoint segments stop cleanly at apron & runway edges!)
  c.b.add('g_asph', flat(6620, -680, 8380, -540, 0.09, (px, pz) => [px / 10, pz / 10]), ch);
  for (const tx of [6850, 7500, 8150]) {
    c.b.add('g_asph', flat(tx - 16, -897, tx + 16, -680, 0.09, (px, pz) => [px / 8, pz / 8]), ch);
    c.b.add('g_asph', flat(tx - 16, -1220, tx + 16, -943, 0.09, (px, pz) => [px / 8, pz / 8]), ch);
  }
  // Main base interior boulevard from Gatehouse east across barracks/HQ
  c.b.add('road', flat(m.x0 - 140, m.gateZ - 11, m.x1 - 120, m.gateZ + 11, 0.10, (px, pz) => [(pz - (m.gateZ - 11)) / 22, px / 12]), ch);

  // 4 Hardened Arched Concrete Fighter Hangars (open front facing runways at z = -520)
  for (let i = 0; i < 4; i++) {
    const hx = 6820 + i * 320, hz = -495;
    const hCh = c.chunk(hx, hz);
    const w = 52, d = 44, h = 15.5;
    // Left, right, back reinforced blast walls + arched steel-clad concrete roof (open front -Z facing taxiway!)
    c.b.add('prop', box(3.2, h, d, hx - w / 2, y0, hz, 0x626b62), hCh);
    c.b.add('prop', box(3.2, h, d, hx + w / 2, y0, hz, 0x626b62), hCh);
    c.b.add('prop', box(w + 3.2, h, 3.2, hx, y0, hz + d / 2, 0x5c645c), hCh);
    c.b.add('propMetal', box(w + 5, 2.2, d + 4, hx, y0 + h, hz, 0x4f5950), hCh);
    c.b.add('propMetal', box(w * 0.72, 2.8, d + 2, hx, y0 + h + 2.1, hz, 0x5d675e), hCh);
    c.b.add('emit', box(14, 0.7, 0.25, hx, y0 + h - 1.4, hz - d / 2 - 0.2, 0xfbbf24), hCh);
    c.world.addBox(hx - w / 2 - 1.6, hx - w / 2 + 1.6, hz - d / 2, hz + d / 2, h + 4);
    c.world.addBox(hx + w / 2 - 1.6, hx + w / 2 + 1.6, hz - d / 2, hz + d / 2, h + 4);
    c.world.addBox(hx - w / 2, hx + w / 2, hz + d / 2 - 1.6, hz + d / 2 + 1.6, h + 4);
  }

  // Fort Nova Command Bunker & HQ + Tactical ATC Tower + 2 Geodesic Radar Domes
  const hqX = 7200, hqZ = -180;
  const hqCh = c.chunk(hqX, hqZ);
  c.b.add('f_stone', box(64, 14, 34, hqX, y0, hqZ, 0x747c72), hqCh);
  c.b.add('prop', box(68, 1.4, 38, hqX, y0 + 14, hqZ, 0x555e55), hqCh);
  c.b.add('glass', box(44, 3.4, 0.2, hqX, y0 + 8.6, hqZ - 17.1, 0x1d3544), hqCh);
  c.b.add('emit', box(18, 0.85, 0.22, hqX, y0 + 12.6, hqZ - 17.15, 0xf59e0b), hqCh);
  c.world.addBox(hqX - 32, hqX + 32, hqZ - 17, hqZ + 17, 15.5);
  c.doors.push({ x: hqX, z: hqZ - 19, yaw: Math.PI, name: 'FORT NOVA COMMAND HQ', kind: 'office' });

  // Military ATC Control Tower
  const atcX = 7520, atcZ = -610;
  const atcCh = c.chunk(atcX, atcZ);
  c.b.add('prop', box(9.5, 32, 9.5, atcX, y0, atcZ, 0x6c756c), atcCh);
  c.b.add('glass', box(14, 5.2, 14, atcX, y0 + 32, atcZ, 0x1a384a), atcCh);
  c.b.add('propMetal', box(16, 1.4, 16, atcX, y0 + 37.2, atcZ, 0x454e48), atcCh);
  c.b.add('propMetal', cyl(0.3, 0.5, 11, atcX, y0 + 38.5, atcZ, 0xc2c8ce, 8), atcCh);
  c.b.add('red', sph(0.95, atcX, y0 + 50, atcZ, 0xff2a2a, 1, 1, 1, 8), atcCh);
  c.world.addBox(atcX - 5, atcX + 5, atcZ - 5, atcZ + 5, 40);

  // 2 White Geodesic Radar Domes on Elevated Concrete Pedestals
  for (const [rx, rz] of [[7880, -240], [8240, -1420]] as [number, number][]) {
    const rCh = c.chunk(rx, rz);
    c.b.add('prop', cyl(9.5, 11.2, 12, rx, y0, rz, 0x767f76, 12), rCh);
    c.b.add('prop', sph(11.5, rx, y0 + 20, rz, 0xeef2f6, 1, 1, 1, 16), rCh);
    c.b.add('red', sph(0.75, rx, y0 + 32, rz, 0xff2a2a, 1, 1, 1, 8), rCh);
    c.world.addCircle(rx, rz, 11.5, 32, 'radar_dome');
  }

  // 6 Olive-Drab Troop Barracks & Munitions Bunkers
  for (let i = 0; i < 6; i++) {
    const bx = 6680 + (i % 3) * 145;
    const bz = i < 3 ? -85 : 75;
    const bCh = c.chunk(bx, bz);
    c.b.add('f_industrial', box(42, 7.6, 16, bx, y0, bz, 0x5c6956), bCh);
    addGableRoof(c, 'prop', 43.5, 2.6, 17.5, bx, y0 + 7.6, bz, 0x3e473c, 0, bCh, 0x5c6956);
    c.world.addBox(bx - 21.5, bx + 21.5, bz - 8.5, bz + 8.5, 10.5);
  }
  // Reinforced Ammunition Igloo Bunkers on Northeast Pad
  for (let i = 0; i < 4; i++) {
    const ix = 7680 + i * 115, iz = -1460;
    const iCh = c.chunk(ix, iz);
    c.b.add('prop', box(28, 7.2, 22, ix, y0, iz, 0x626960), iCh);
    c.b.add('propMetal', box(6, 5.2, 0.6, ix, y0, iz + 11.1, 0x3a403a), iCh);
    c.world.addBox(ix - 14.5, ix + 14.5, iz - 11.5, iz + 11.5, 7.5);
  }

  // Perimeter Security Concrete Wall + 4 Corner Guard Watchtowers + Main Gate Checkpoint (wide open road gap!)
  const wallH = 3.8;
  // North & South Perimeter Walls
  c.b.add('prop', box(m.x1 - m.x0, wallH, 1.2, m.cx, y0, m.z0, 0x757b74), ch);
  c.b.add('prop', box(m.x1 - m.x0, wallH, 1.2, m.cx, y0, m.z1, 0x757b74), ch);
  // East Perimeter Wall
  c.b.add('prop', box(1.2, wallH, m.z1 - m.z0, m.x1, y0, m.cz, 0x757b74), ch);
  // West Perimeter Wall with a clean 36m Main Gate opening centered at gateZ (-380)
  const wTopLen = (m.gateZ - 18) - m.z0;
  const wBotLen = m.z1 - (m.gateZ + 18);
  c.b.add('prop', box(1.2, wallH, wTopLen, m.x0, y0, m.z0 + wTopLen / 2, 0x757b74), ch);
  c.b.add('prop', box(1.2, wallH, wBotLen, m.x0, y0, m.gateZ + 18 + wBotLen / 2, 0x757b74), ch);

  // Main Gate Checkpoint Guardhouses + Overhead Restricted Banner
  const gx = m.gateX, gz = m.gateZ;
  const gCh = c.chunk(gx, gz);
  for (const s of [-1, 1]) {
    c.b.add('prop', box(6.5, 4.2, 5.5, gx, y0, gz + s * 15, 0x626b62), gCh);
    c.b.add('glass', box(6.7, 1.5, 4.2, gx, y0 + 2.1, gz + s * 15, 0x1e3848), gCh);
    c.world.addBox(gx - 3.4, gx + 3.4, gz + s * 15 - 2.9, gz + s * 15 + 2.9, 4.5);
  }
  c.b.add('propMetal', box(4.2, 1.6, 36, gx, y0 + 7.4, gz, 0x454d47), gCh);
  c.b.add('emit', box(4.4, 0.9, 22, gx, y0 + 7.7, gz, 0xef4444), gCh);

  // 4 Corner Guard Watchtowers
  const towers: [number, number][] = [
    [m.x0 + 24, m.z0 + 24],
    [m.x1 - 24, m.z0 + 24],
    [m.x0 + 24, m.z1 - 24],
    [m.x1 - 24, m.z1 - 24],
  ];
  for (const [tx, tz] of towers) {
    const tCh = c.chunk(tx, tz);
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      c.b.add('propMetal', box(0.4, 14, 0.4, tx + ox, y0, tz + oz, 0x4f5650), tCh);
    }
    c.b.add('prop', box(6.2, 3.2, 6.2, tx, y0 + 13.5, tz, 0x5c655c), tCh);
    c.b.add('glass', box(6.4, 1.4, 6.4, tx, y0 + 14.8, tz, 0x223b4a), tCh);
    c.b.add('prop', box(7.0, 0.5, 7.0, tx, y0 + 16.7, tz, 0x3b423c), tCh);
    c.b.add('emit', sph(0.55, tx, y0 + 17.5, tz, 0xffe488, 1, 1, 1, 8), tCh);
    c.world.addBox(tx - 3.2, tx + 3.2, tz - 3.2, tz + 3.2, 17.5);
  }
  void rng;
}

export function buildWorldOverhaul(c: BCtx, rng: Rng) {
  buildExtraCities(c, rng);
  buildVillages(c, rng);
  buildNationalParks(c, rng);
  buildForestCampsite(c, rng);
  buildMountNovaLandmarks(c);
  buildMilitaryBase(c, rng);
}
