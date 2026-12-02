// 15-Mile World Overhaul Builders: 4 Small Villages, 2 National Parks, Forest Campsite,
// Mount Nova Snow-Capped Alpine Overlook, and Fort Nova Military Base (twin runways + hangars + radar).
import * as THREE from 'three';
import {
  AIRPORT_RUNWAYS,
  CAMPSITE_ZONE,
  MILITARY_BASE,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  Rng,
  VILLAGE_ZONES,
  terrainHeightAt,
} from './config';
import { box, cone, cyl, finish, flat, gable, place, sph } from './geo';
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
  coastal: [0xf4f1e8, 0xdcebf4, 0xf6e6d6, 0xe8f3ec],
  alpine: [0x9e734e, 0x87603e, 0xb88b61, 0xd8cdb8],
  valley: [0xf0eadc, 0xe5d6b8, 0xd8e0cc, 0xedd6c4],
  desert: [0xe6c39a, 0xdba97e, 0xedd4b2, 0xcf9468],
};

const COTTAGE_ROOFS: Record<'coastal' | 'alpine' | 'valley' | 'desert', number[]> = {
  coastal: [0x3d5c74, 0x2c4b62, 0x526b7a],
  alpine: [0x39453c, 0x4b3b2c, 0x2f3b38],
  valley: [0x7e3c2e, 0x56483e, 0x44504a],
  desert: [0xa65336, 0x8c462e, 0x9c6244],
};

/** Builds all 4 small regional villages (Harbor Cove, Pinecrest, Willowbrook, Mesa Springs). */
function buildVillages(c: BCtx, rng: Rng) {
  for (const v of VILLAGE_ZONES) {
    const ch = c.chunk(v.cx, v.cz);
    const y0 = Math.max(0.02, terrainHeightAt(v.cx, v.cz));
    c.places[v.id] = { x: v.cx, z: v.cz };

    // Paved village main street crossroad (4 clean non-overlapping segments meeting a crisp central intersection!)
    const roadLenX = v.rx * 1.75;
    const roadLenZ = v.rz * 1.75;
    const rHalf = 8;
    c.b.add('road', flat(v.cx - roadLenX / 2, v.cz - rHalf, v.cx - rHalf, v.cz + rHalf, y0 + 0.045, (px, pz) => [(pz - v.cz + rHalf) / 16, px / 12]), ch);
    c.b.add('road', flat(v.cx + rHalf, v.cz - rHalf, v.cx + roadLenX / 2, v.cz + rHalf, y0 + 0.045, (px, pz) => [(pz - v.cz + rHalf) / 16, px / 12]), ch);
    c.b.add('road', flat(v.cx - rHalf, v.cz - roadLenZ / 2, v.cx + rHalf, v.cz - rHalf, y0 + 0.045, (px, pz) => [(px - v.cx + rHalf) / 16, pz / 12]), ch);
    c.b.add('road', flat(v.cx - rHalf, v.cz + rHalf, v.cx + rHalf, v.cz + roadLenZ / 2, y0 + 0.045, (px, pz) => [(px - v.cx + rHalf) / 16, pz / 12]), ch);
    c.b.add('inter', flat(v.cx - rHalf, v.cz - rHalf, v.cx + rHalf, v.cz + rHalf, y0 + 0.055, (px, pz) => [(px - (v.cx - rHalf)) / 16, (pz - (v.cz - rHalf)) / 16]), ch);
    // 4 Corner plaza sidewalk pads framing the crossroad cleanly without overlapping asphalt
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px0 = sx < 0 ? v.cx - 32 : v.cx + rHalf;
        const px1 = sx < 0 ? v.cx - rHalf : v.cx + 32;
        const pz0 = sz < 0 ? v.cz - 32 : v.cz + rHalf;
        const pz1 = sz < 0 ? v.cz - rHalf : v.cz + 32;
        c.b.add('g_sidewalk', flat(px0, pz0, px1, pz1, y0 + 0.065, (px, pz) => [px / 4, pz / 4]), ch);
      }
    }
    c.mapRects.push({ x0: v.cx - v.rx * 0.72, z0: v.cz - v.rz * 0.72, x1: v.cx + v.rx * 0.72, z1: v.cz + v.rz * 0.72, c: '#8b8472' });

    // Town Square Monument beside northwest plaza corner (keeps road intersection clear for cars!)
    const fntX = v.cx - 20, fntZ = v.cz - 20;
    c.b.add('prop', cyl(4.2, 4.8, 0.75, fntX, y0 + 0.06, fntZ, 0xb8b2a6, 12), ch);
    c.b.add('pool', cyl(3.5, 3.5, 0.35, fntX, y0 + 0.45, fntZ, 0x35c4e6, 12), ch);
    c.b.add('prop', cyl(0.85, 1.2, 2.8, fntX, y0 + 0.4, fntZ, 0xc8c2b6, 10), ch);
    c.world.addCircle(fntX, fntZ, 4.6, y0 + 3.2, 'fountain');

    // Village General Store (enterable Grocery) & Village Cafe/Tavern (enterable Diner)
    const buildCivicShop = (ox: number, oz: number, w: number, d: number, h: number, wallCol: number, awningCol: number, label: string, kind: 'grocery' | 'diner', doorYaw: number) => {
      const sx = v.cx + ox, sz = v.cz + oz;
      c.b.add('prop', box(w + 1.2, 0.65, d + 1.2, sx, y0 - 0.55, sz, 0x7e8388), ch);
      c.b.add('f_stone', box(w, h, d, sx, y0, sz, wallCol), ch);
      c.b.add('prop', box(w + 0.8, 0.45, d + 0.8, sx, y0 + h, sz, awningCol), ch);
      c.b.add('prop', box(w * 0.78, 0.25, 2.4, sx, y0 + 3.2, sz + (doorYaw === 0 ? d / 2 + 1.1 : -d / 2 - 1.1), awningCol), ch);
      c.b.add('glass', box(w * 0.66, 2.2, 0.14, sx, y0 + 0.5, sz + (doorYaw === 0 ? d / 2 + 0.06 : -d / 2 - 0.06), 0x26485a), ch);
      c.b.add('emit', box(w * 0.55, 0.72, 0.14, sx, y0 + h - 1.1, sz + (doorYaw === 0 ? d / 2 + 0.08 : -d / 2 - 0.08), 0xfff0b8), ch);
      c.world.addBox(sx - w / 2, sx + w / 2, sz - d / 2, sz + d / 2, y0 + h);
      c.doors.push({ x: sx, z: sz + (doorYaw === 0 ? d / 2 + 1.4 : -d / 2 - 1.4), yaw: doorYaw, name: label, kind });
    };

    buildCivicShop(-44, -26, 18, 14, 5.2, 0xefe7d4, 0x1e8449, `${v.name} MARKET`, 'grocery', 0);
    buildCivicShop(44, -26, 17, 14, 5.0, 0xead8c0, 0xc0392b, `${v.name} CAFE`, 'diner', 0);

    // Signature Village Landmark: Coastal Lighthouse at Harbor Cove, Bell Steeple / Water Tower elsewhere
    if (v.biome === 'coastal') {
      const lx = v.cx - 86, lz = v.cz + 68;
      const ly = Math.max(0.2, terrainHeightAt(lx, lz));
      c.b.add('prop', box(12, 1.4, 12, lx, ly - 1.1, lz, 0x868c92), ch);
      c.b.add('prop', cyl(3.4, 4.6, 24, lx, ly, lz, 0xf2f4f7, 14), ch);
      c.b.add('prop', cyl(3.85, 4.1, 4.2, lx, ly + 7, lz, 0xc9352b, 14), ch);
      c.b.add('prop', cyl(3.55, 3.75, 4.2, lx, ly + 15.5, lz, 0xc9352b, 14), ch);
      c.b.add('propMetal', cyl(4.2, 4.2, 0.45, lx, ly + 24, lz, 0x262d36, 14), ch);
      c.b.add('glass', cyl(2.6, 2.6, 3.4, lx, ly + 24.4, lz, 0x3b6e88, 12), ch);
      c.b.add('emit', sph(1.55, lx, ly + 26.1, lz, 0xfff2a6, 1, 1, 1, 10), ch);
      c.b.add('prop', cone(3.2, 2.8, lx, ly + 27.8, lz, 0xb82e24, 12), ch);
      c.world.addCircle(lx, lz, 4.8, ly + 29, 'lighthouse');
      // Wooden harbor fishing pier extending south
      const px = v.cx + 12;
      c.b.add('wood', box(7.5, 0.45, 76, px, y0 + 0.6, v.cz + v.rz * 0.72 + 34, 0x8a643d), ch);
      for (let dz = 0; dz <= 72; dz += 12) {
        for (const s of [-3.2, 3.2]) {
          c.b.add('wood', cyl(0.24, 0.28, 3.2, px + s, y0 - 1.8, v.cz + v.rz * 0.72 + dz, 0x5c4228, 6), ch);
        }
      }
    } else {
      // Village Chapel / Town Hall Steeple + Rustic Water Tower
      const tx = v.cx, tz = v.cz - 52;
      c.b.add('prop', box(15, 0.8, 20, tx, y0 - 0.65, tz, 0x8a8e94), ch);
      c.b.add('f_stone', box(14, 7.6, 18, tx, y0, tz, 0xf2eee4), ch);
      addGableRoof(c, 'prop', 14.8, 3.6, 18.8, tx, y0 + 7.6, tz, COTTAGE_ROOFS[v.biome][0], 0, ch, 0xf2eee4);
      c.b.add('prop', box(4.6, 14.5, 4.6, tx, y0 + 7.6, tz + 5.8, 0xf4f1e8), ch);
      c.b.add('prop', cone(3.1, 7.2, tx, y0 + 22.1, tz + 5.8, COTTAGE_ROOFS[v.biome][0], 8), ch);
      c.world.addBox(tx - 7.2, tx + 7.2, tz - 9.2, tz + 9.2, y0 + 28);

      const wx = v.cx + 88, wz = v.cz - 72;
      for (const [ox, oz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
        c.b.add('propMetal', box(0.42, 12, 0.42, wx + ox, y0 - 0.4, wz + oz, 0x6f7780), ch);
      }
      c.b.add('wood', cyl(4.2, 4.2, 5.4, wx, y0 + 11.4, wz, 0x9b7952, 14), ch);
      c.b.add('prop', cone(4.5, 2.4, wx, y0 + 16.8, wz, 0x5d646b, 14), ch);
      c.world.addCircle(wx, wz, 4.2, y0 + 18, 'watertower');
    }

    // 10 Charming 2-Story Village Homes / Cottages along both avenues
    const plots: [number, number, number][] = [
      [-92, -32, 0], [-92, 32, Math.PI], [-44, 34, Math.PI], [44, 34, Math.PI], [92, -32, 0],
      [92, 32, Math.PI], [-32, -88, Math.PI / 2], [32, -88, -Math.PI / 2], [-32, 86, Math.PI / 2], [32, 86, -Math.PI / 2],
    ];
    const walls = COTTAGE_WALLS[v.biome];
    const roofs = COTTAGE_ROOFS[v.biome];
    plots.forEach(([ox, oz, yaw], idx) => {
      const hx = v.cx + ox, hz = v.cz + oz;
      const hy = Math.max(0.05, terrainHeightAt(hx, hz));
      const w = rng.range(10.5, 13.5), d = rng.range(9.5, 12.0), h = idx % 3 === 0 ? 7.4 : 5.2;
      const wCol = walls[idx % walls.length];
      const rCol = roofs[idx % roofs.length];
      c.b.add('prop', box(w + 1.0, 0.75, d + 1.0, hx, hy - 0.65, hz, 0x80848a, yaw), ch);
      c.b.add('f_apartment', box(w, h, d, hx, hy, hz, wCol, yaw), ch);
      addGableRoof(c, 'prop', w + 1.1, 2.8, d + 1.1, hx, hy + h, hz, rCol, yaw, ch, wCol);
      // Warm glowing cottage front windows & wooden porch
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      c.b.add('wood', box(w * 0.56, 0.25, 2.2, hx + fx * (d / 2 + 1.0), hy + 0.05, hz + fz * (d / 2 + 1.0), 0x825b38, yaw), ch);
      c.b.add('prop', box(1.2, 2.3, 0.14, hx + fx * (d / 2 + 0.06), hy + 0.15, hz + fz * (d / 2 + 0.06), 0x5c361e, yaw), ch);
      c.world.addBox(hx - Math.max(w, d) / 2, hx + Math.max(w, d) / 2, hz - Math.max(w, d) / 2, hz + Math.max(w, d) / 2, hy + h + 2.8);
      if (idx < 3) {
        c.doors.push({ x: hx + fx * (d / 2 + 1.5), z: hz + fz * (d / 2 + 1.5), yaw, name: `${v.name} COTTAGE`, kind: 'house' });
      }
    });

    // Village streetlamps & biome trees lining main street
    for (let s = -120; s <= 120; s += 48) {
      if (Math.abs(s) < 28) continue;
      addLamp(c, v.cx + s, v.cz + 10.5, 0, -1);
      addLamp(c, v.cx + 10.5, v.cz + s, -1, 0);
      const tKind = v.biome === 'coastal' ? 2 : v.biome === 'alpine' ? 1 : 0;
      addTree(c, v.cx + s, v.cz - 14.5, tKind, rng.range(0.9, 1.3));
    }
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
  buildVillages(c, rng);
  buildNationalParks(c, rng);
  buildForestCampsite(c, rng);
  buildMountNovaLandmarks(c);
  buildMilitaryBase(c, rng);
}
