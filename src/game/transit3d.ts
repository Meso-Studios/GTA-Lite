// 3D Builders & Live Animated Fleet for GTA STIX Public Transportation:
// - Green-Dome & Glass-Building GTA STIX Bus Headquarters (architectural curtain walls, dome ribs, glowing atrium)
// - Modern Glass Bus Stops across all 3 cities & 4 small towns
// - Elevated SkyTrain Viaduct Rail Lines, Covered Stations & Articulated 4-Car Trains
// - Coastal Sightseeing Tour Boat Piers & High-Detail Double-Deck Tour Boats
import * as THREE from 'three';
import { BUS_HQ_POS, OCEAN_WATER_Y, terrainHeightAt } from './config';
import { box, cone, cyl, flat, sph } from './geo';
import { BCtx, addTree } from './buildings';
import * as T from './textures';
import {
  BUS_ROUTES,
  BUS_STOPS,
  TOUR_BOAT_PIERS,
  TOUR_BOAT_ROUTES,
  TRAIN_LINES,
  TRAIN_STATIONS,
  polylineLoopLength,
  samplePolylineLoop,
} from './transitSystem';

export interface ActiveTransitRide {
  kind: 'bus' | 'train' | 'boat';
  routeId: string;
  unitIndex: number;
  label: string;
  exitX: number;
  exitZ: number;
}

export interface RideCameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

// ------------------------------------------------------------------ CACHED PROCEDURAL TRANSIT TEXTURES

let _contactShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 10, 16, 0.72)');
  g.addColorStop(0.55, 'rgba(6, 10, 16, 0.44)');
  g.addColorStop(0.82, 'rgba(6, 10, 16, 0.14)');
  g.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  _contactShadowTex = tex;
  return tex;
}

let _wakeTex: THREE.CanvasTexture | null = null;
function getBoatWakeTexture(): THREE.CanvasTexture {
  if (_wakeTex) return _wakeTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);
  // Central prop-wash foam ribbon
  const centerG = ctx.createLinearGradient(0, 0, 0, 256);
  centerG.addColorStop(0, 'rgba(245, 252, 255, 0.85)');
  centerG.addColorStop(0.45, 'rgba(225, 246, 255, 0.42)');
  centerG.addColorStop(1, 'rgba(215, 242, 255, 0.0)');
  ctx.fillStyle = centerG;
  ctx.beginPath();
  ctx.moveTo(50, 0);
  ctx.lineTo(78, 0);
  ctx.lineTo(94, 248);
  ctx.lineTo(34, 248);
  ctx.closePath();
  ctx.fill();
  // Twin V-shaped Kelvin wake foam crests
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(240, 251, 255, 0.72)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64 + side * 14, 4);
    ctx.quadraticCurveTo(64 + side * 38, 110, 64 + side * 56, 240);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(215, 245, 255, 0.35)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(64 + side * 16, 12);
    ctx.quadraticCurveTo(64 + side * 42, 120, 64 + side * 58, 248);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _wakeTex = tex;
  return tex;
}

let _teakDeckMat: THREE.MeshStandardMaterial | null = null;
function getTeakDeckMaterial(): THREE.MeshStandardMaterial {
  if (_teakDeckMat) return _teakDeckMat;
  const map = T.makeFloorboards();
  map.repeat.set(2.2, 4.5);
  const bump = T.makeFloorboardsBump();
  bump.repeat.set(2.2, 4.5);
  _teakDeckMat = new THREE.MeshStandardMaterial({
    color: 0xc29362,
    map,
    bumpMap: bump,
    bumpScale: 0.14,
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
  return _teakDeckMat;
}

/**
 * Builds the iconic GTA STIX Metro Transit Bus Headquarters at block (114, 114):
 * Modern curtain-wall glass building crowned by a translucent emerald-green ribbed glass dome,
 * recessed dark ground-contact shadow plinths, glowing lobby atrium, skybridges,
 * covered 4-bay bus boarding apron, granite planters, and landscaped plaza.
 */
export function buildBusHeadquarters(c: BCtx, cx: number = BUS_HQ_POS.x, cz: number = BUS_HQ_POS.z) {
  const ch = c.chunk(cx, cz);
  const y0 = 0.16;
  c.places.bus_hq = { x: cx, z: cz - 50 };
  c.mapRects.push({ x0: cx - 44, z0: cz - 44, x1: cx + 44, z1: cz + 44, c: '#10b981' });

  // Landscaped Transit Plaza & Bus Drive-Through Apron on North/West frontage
  c.b.add('g_sidewalk', flat(cx - 46, cz - 46, cx + 46, cz + 46, y0 + 0.02, (px, pz) => [px / 4, pz / 4]), ch);
  c.b.add('g_asph', flat(cx - 42, cz - 43, cx + 42, cz - 22, y0 + 0.04, (px, pz) => [px / 6, pz / 6]), ch);
  // Crisp white bus bay lane markings + tactile yellow passenger curb edge
  for (let i = -3; i <= 3; i++) {
    c.b.add('prop', box(0.24, 0.03, 15, cx + i * 11, y0 + 0.05, cz - 32.5, 0xe8edf2), ch);
  }
  c.b.add('prop', box(84, 0.06, 0.45, cx, y0 + 0.04, cz - 22.1, 0xf59e0b), ch);
  c.b.add('prop', box(84, 0.06, 0.45, cx, y0 + 0.04, cz - 42.8, 0xf59e0b), ch);

  // ---- MAIN MODERN GLASS BUILDING BODY (Curtain-Wall Wings + Central Circular Rotunda) ----
  const bZ = cz + 8;
  // Dark recessed ground-contact shadow-reveal plinth + light granite stepped podium
  c.b.add('prop', box(70.5, 0.45, 46.5, cx, y0 - 0.02, bZ, 0x262f38), ch);
  c.b.add('conc', box(68.5, 1.35, 44.5, cx, y0 + 0.25, bZ, 0xcbd2da), ch);
  // Wide granite entrance steps on north frontage
  for (let s = 0; s < 3; s++) {
    c.b.add('conc', box(26 - s * 1.4, 0.34, 2.2, cx, y0 + 0.1 + s * 0.34, bZ - 23.0 + s * 0.72, 0xd8dfe6), ch);
  }

  // Left & Right 4-Story Sleek Curtain-Wall Glass Wings with deep dark structural mullions & warm lit floors
  for (const side of [-1, 1]) {
    const wx = cx + side * 23;
    // Inner warm-lit architectural office core visible subtly through glass
    c.b.add('prop', box(20.6, 16.0, 32.2, wx, y0 + 1.6, bZ, 0x3b4d5c), ch);
    for (let fl = 0; fl < 4; fl++) {
      c.b.add('emit', box(21.0, 0.55, 32.6, wx, y0 + 3.2 + fl * 4.05, bZ, 0xfff3d4), ch);
    }
    // Outer high-gloss curtain wall facade + emerald tinted glazing layer
    c.b.add('f_glass', box(22.2, 16.6, 34.0, wx, y0 + 1.5, bZ, 0xc2e2ec), ch);
    c.b.add('glass', box(22.5, 15.8, 34.3, wx, y0 + 1.9, bZ, 0x52c4b4), ch);
    // Deep charcoal recessed shadow-spandrels & brushed-silver floor cornice fins
    for (let fl = 0; fl <= 4; fl++) {
      c.b.add('prop', box(23.1, 0.24, 35.0, wx, y0 + 1.45 + fl * 4.1, bZ, 0x1f2933), ch);
      c.b.add('propMetal', box(23.5, 0.42, 35.4, wx, y0 + 1.68 + fl * 4.1, bZ, 0xdbe3ea), ch);
    }
    // Vertical architectural curtain-wall fin mullions (project outward for crisp shadow lines!)
    for (let mx = -9.6; mx <= 9.6; mx += 3.2) {
      c.b.add('propMetal', box(0.26, 16.8, 35.4, wx + mx, y0 + 1.5, bZ, 0x8d9aa6), ch);
    }
    for (let mz = -14; mz <= 14; mz += 4.66) {
      c.b.add('propMetal', box(23.4, 16.8, 0.26, wx, y0 + 1.5, bZ + mz, 0x8d9aa6), ch);
    }
    // Roof parapet + emerald architectural crown band + rooftop HVAC louvers
    c.b.add('prop', box(23.6, 0.55, 35.6, wx, y0 + 18.1, bZ, 0x26323d), ch);
    c.b.add('propMetal', box(23.8, 0.48, 35.8, wx, y0 + 18.65, bZ, 0x10b981), ch);
    c.b.add('propMetal', box(6.5, 1.8, 9.0, wx + side * 2, y0 + 18.6, bZ + 4, 0x9aa6b2), ch);
    c.b.add('prop', box(5.8, 1.2, 0.3, wx + side * 2, y0 + 18.9, bZ - 0.6, 0x28323c), ch);
    c.world.addBox(wx - 11.6, wx + 11.6, bZ - 17.6, bZ + 17.6, y0 + 19.2);
  }

  // Central Circular Glass Rotunda Drum (supports the iconic Emerald Green Dome!)
  const drumR = 19.2;
  const drumH = 24.2;
  // Dark ground shadow skirt around rotunda base
  c.b.add('prop', cyl(drumR + 1.1, drumR + 1.3, 0.9, cx, y0 + 1.2, bZ, 0x222c36, 24), ch);
  // Warm interior circular atrium core + glowing horizontal concourse rings
  c.b.add('prop', cyl(drumR - 0.8, drumR - 0.8, drumH - 0.6, cx, y0 + 1.8, bZ, 0x2c424d, 20), ch);
  for (let fl = 0; fl < 5; fl++) {
    c.b.add('emit', cyl(drumR - 0.35, drumR - 0.35, 0.55, cx, y0 + 3.6 + fl * 4.4, bZ, 0xfef3c7, 20), ch);
  }
  c.b.add('f_glass', cyl(drumR, drumR + 0.35, drumH, cx, y0 + 1.5, bZ, 0xd4f0ea, 28), ch);
  // Outer structural brushed-steel colonnade ribs + horizontal glass-drum spandrel rings
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rx = cx + Math.cos(a) * (drumR + 0.42);
    const rz = bZ + Math.sin(a) * (drumR + 0.42);
    c.b.add('propMetal', box(0.42, drumH + 0.6, 0.82, rx, y0 + 1.4, rz, 0xdce4ec, -a), ch);
  }
  for (let fl = 1; fl <= 5; fl++) {
    c.b.add('propMetal', cyl(drumR + 0.55, drumR + 0.55, 0.36, cx, y0 + 1.5 + fl * 4.4, bZ, 0xcad4de, 28), ch);
  }
  // Upper silver compression ring + charcoal shadow groove + emerald glowing collar band beneath the dome
  c.b.add('prop', cyl(drumR + 1.1, drumR + 1.1, 0.45, cx, y0 + 1.2 + drumH, bZ, 0x1f2933, 28), ch);
  c.b.add('propMetal', cyl(drumR + 1.45, drumR + 1.45, 1.15, cx, y0 + 1.65 + drumH, bZ, 0xe2e8f0, 28), ch);
  c.b.add('emit', cyl(drumR + 1.0, drumR + 1.0, 0.62, cx, y0 + 2.8 + drumH, bZ, 0x34d399, 28), ch);

  // ---- ICONIC EMERALD GREEN GLASS ARCHITECTURAL DOME ----
  const domeBaseY = y0 + 3.2 + drumH;
  const domeR = 20.5;
  // Translucent physical emerald-green glass dome shell (high clearcoat + HDR reflection!)
  c.b.add('greenDome', sph(domeR, cx, domeBaseY, bZ, 0x10b981, 1, 0.94, 1, 28), ch);
  // Warm sunlit golden inner atrium chandelier core glowing inside the green glass dome
  c.b.add('emit', sph(domeR * 0.44, cx, domeBaseY + 1.8, bZ, 0xfef08a, 1, 0.68, 1, 14), ch);
  // Sleek concentric architectural silver latitude rings hugging the curved emerald glass dome cleanly
  for (const phi of [0.22, 0.48, 0.74, 1.02]) {
    const rr = Math.cos(phi) * (domeR + 0.16);
    const yy = domeBaseY + Math.sin(phi) * (domeR * 0.94);
    c.b.add('propMetal', cyl(rr, rr + 0.22, 0.36, cx, yy, bZ, 0xe6edf4, 28), ch);
  }
  // Rooftop Glass Lantern Cupola + Emerald Spire crowning the dome
  const lanternY = domeBaseY + domeR * 0.92;
  c.b.add('propMetal', cyl(4.0, 4.7, 0.85, cx, lanternY, bZ, 0xe2e8f0, 18), ch);
  c.b.add('greenDome', cyl(3.2, 3.2, 4.0, cx, lanternY + 0.85, bZ, 0x34d399, 16), ch);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.b.add('propMetal', box(0.22, 4.1, 0.28, cx + Math.cos(a) * 3.3, lanternY + 0.85, bZ + Math.sin(a) * 3.3, 0xe2e8f0, -a), ch);
  }
  c.b.add('emit', cyl(2.0, 2.0, 3.0, cx, lanternY + 1.2, bZ, 0xa7f3d0, 12), ch);
  c.b.add('propMetal', cone(3.6, 3.2, cx, lanternY + 4.85, bZ, 0x059669, 16), ch);
  c.b.add('propMetal', cyl(0.16, 0.36, 9.6, cx, lanternY + 7.5, bZ, 0xe2e8f0, 8), ch);
  c.b.add('emit', sph(0.65, cx, lanternY + 17.2, bZ, 0x34d399, 1, 1, 1, 8), ch);
  c.world.addCircle(cx, bZ, drumR + 0.6, lanternY + 6, 'bus_hq_rotunda');

  // Grand Cantilevered Glass Arrival Canopy & Illuminated Transit HQ Frieze (North Facade)
  const canopyZ = bZ - 21.2;
  c.b.add('propMetal', box(34, 0.52, 10.0, cx, y0 + 5.8, canopyZ, 0xd8e2ea), ch);
  c.b.add('prop', box(34.2, 0.20, 10.2, cx, y0 + 5.65, canopyZ, 0x1e293b), ch);
  c.b.add('greenDome', box(31.5, 0.22, 8.8, cx, y0 + 6.18, canopyZ, 0x10b981), ch);
  // Structural glass-canopy steel crossbeams
  for (let rx = -14; rx <= 14; rx += 3.5) {
    c.b.add('propMetal', box(0.22, 0.34, 9.8, cx + rx, y0 + 5.75, canopyZ, 0x94a3b8), ch);
  }
  c.b.add('emit', box(26, 0.82, 0.24, cx, y0 + 6.45, canopyZ - 5.02, 0x6ee7b7), ch);
  for (const sx of [-14, -4.8, 4.8, 14]) {
    c.b.add('prop', cyl(0.40, 0.44, 0.75, cx + sx, y0 + 0.04, canopyZ - 3.8, 0x26323d, 10), ch);
    c.b.add('propMetal', cyl(0.22, 0.28, 5.8, cx + sx, y0 + 0.1, canopyZ - 3.8, 0xcad4de, 10), ch);
  }
  // Architectural Plaza Planter Boxes & Warm Steel Bollards flanking arrival promenade
  for (const sx of [-18.5, 18.5]) {
    c.b.add('conc', box(6.4, 0.85, 3.2, cx + sx, y0 + 0.04, canopyZ - 2.6, 0xbec7d0), ch);
    c.b.add('prop', box(5.8, 0.18, 2.6, cx + sx, y0 + 0.82, canopyZ - 2.6, 0x423526), ch);
    for (const ox of [-1.8, 0, 1.8]) {
      c.b.add('leaf', sph(0.92, cx + sx + ox, y0 + 1.45, canopyZ - 2.6, 0x2f7d44, 1, 0.78, 1, 8), ch);
    }
  }
  for (let bx = -12; bx <= 12; bx += 4) {
    c.b.add('propMetal', cyl(0.11, 0.12, 0.92, cx + bx, y0 + 0.04, cz - 21.4, 0x334155, 8), ch);
    c.b.add('emit', cyl(0.10, 0.10, 0.12, cx + bx, y0 + 0.84, cz - 21.4, 0xfef08a, 8), ch);
  }

  // Covered 4-Bay Bus Boarding Canopies along the north apron with route boards & benches
  for (const bx of [-27, -9, 9, 27]) {
    const bayX = cx + bx;
    const bayZ = cz - 42;
    c.b.add('prop', box(12.6, 0.16, 4.0, bayX, y0 + 0.02, bayZ, 0x334155), ch);
    c.b.add('propMetal', box(12.4, 0.30, 3.8, bayX, y0 + 3.65, bayZ, 0x0f766e), ch);
    c.b.add('glass', box(11.6, 0.12, 3.3, bayX, y0 + 3.92, bayZ, 0x5eead4), ch);
    c.b.add('emit', box(9.4, 0.12, 0.32, bayX, y0 + 3.52, bayZ, 0xfef9c3), ch);
    for (const ox of [-5.0, 5.0]) {
      c.b.add('propMetal', cyl(0.15, 0.18, 3.65, bayX + ox, y0 + 0.04, bayZ, 0x1e293b, 8), ch);
    }
    // Timber slatted bench with metal legs + illuminated route info display
    c.b.add('wood', box(3.8, 0.12, 0.62, bayX, y0 + 0.56, bayZ + 0.3, 0x8d633b), ch);
    c.b.add('wood', box(3.8, 0.38, 0.10, bayX, y0 + 0.82, bayZ + 0.58, 0x7c5430), ch);
    c.b.add('propMetal', box(0.12, 0.52, 0.54, bayX - 1.5, y0 + 0.06, bayZ + 0.3, 0x1e293b), ch);
    c.b.add('propMetal', box(0.12, 0.52, 0.54, bayX + 1.5, y0 + 0.06, bayZ + 0.3, 0x1e293b), ch);
    c.b.add('propMetal', box(1.2, 2.2, 0.22, bayX - 3.6, y0 + 0.1, bayZ + 0.4, 0x0f172a), ch);
    c.b.add('emit', box(0.95, 1.35, 0.25, bayX - 3.6, y0 + 1.15, bayZ + 0.4, 0x99f6e4), ch);
  }

  // Landscaped corner palm trees framing the Glass & Green-Dome Bus HQ
  for (const [tx, tz] of [[-38, 34], [38, 34], [-38, -14], [38, -14]] as [number, number][]) {
    addTree(c, cx + tx, cz + tz, 3, 1.12);
  }

  // Enterable Bus HQ Lobby Door
  c.doors.push({
    x: cx,
    z: bZ - 19.2,
    yaw: Math.PI,
    name: 'GTA STIX BUS HEADQUARTERS',
    kind: 'office',
  });
}

/** Builds grounded modern glass-and-emerald-steel Bus Stop shelters across all cities & small towns. */
export function buildBusStops(c: BCtx) {
  for (const stop of BUS_STOPS) {
    const ch = c.chunk(stop.x, stop.z);
    const y0 = Math.max(0.08, terrainHeightAt(stop.x, stop.z));
    const yaw = stop.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    // Recessed curb foundation + tactile warning strip
    c.b.add('prop', box(5.8, 0.12, 3.1, stop.x, y0 - 0.06, stop.z, 0x2a333e, yaw), ch);
    c.b.add('conc', box(5.5, 0.16, 2.85, stop.x, y0 - 0.02, stop.z, 0xc2c8cf, yaw), ch);
    c.b.add('prop', box(5.3, 0.04, 0.26, stop.x + fx * 1.24, y0 + 0.13, stop.z + fz * 1.24, 0xf59e0b, yaw), ch);

    // Charcoal steel shelter posts, mullion bars & cantilevered emerald-trimmed glass roof
    for (const sx of [-2.15, 0, 2.15]) {
      const px = stop.x + rx * sx - fx * 0.74;
      const pz = stop.z + rz * sx - fz * 0.74;
      c.b.add('propMetal', box(0.14, 2.9, 0.16, px, y0 + 0.08, pz, 0x1e293b, yaw), ch);
    }
    c.b.add('propMetal', box(4.95, 0.16, 2.2, stop.x - fx * 0.04, y0 + 2.88, stop.z - fz * 0.04, 0x059669, yaw), ch);
    c.b.add('glass', box(4.5, 0.08, 1.9, stop.x - fx * 0.04, y0 + 3.02, stop.z - fz * 0.04, 0x6ee7b7, yaw), ch);
    c.b.add('emit', box(3.4, 0.06, 0.22, stop.x - fx * 0.04, y0 + 2.82, stop.z - fz * 0.04, 0xfef3c7, yaw), ch);

    // Tinted glass rear wind-screen + side glass panel + slatted timber bench with backrest
    c.b.add('glass', box(4.2, 2.15, 0.08, stop.x - fx * 0.76, y0 + 0.45, stop.z - fz * 0.76, 0x7bc2d4, yaw), ch);
    c.b.add('glass', box(0.08, 2.15, 1.55, stop.x - rx * 2.15 - fx * 0.02, y0 + 0.45, stop.z - rz * 2.15 - fz * 0.02, 0x7bc2d4, yaw), ch);
    c.b.add('wood', box(3.1, 0.12, 0.54, stop.x - fx * 0.34, y0 + 0.54, stop.z - fz * 0.34, 0x8b6038, yaw), ch);
    c.b.add('wood', box(3.1, 0.34, 0.08, stop.x - fx * 0.58, y0 + 0.78, stop.z - fz * 0.58, 0x78502c, yaw), ch);
    c.b.add('propMetal', box(0.10, 0.48, 0.46, stop.x - rx * 1.2 - fx * 0.34, y0 + 0.1, stop.z - rz * 1.2 - fz * 0.34, 0x1e293b, yaw), ch);
    c.b.add('propMetal', box(0.10, 0.48, 0.46, stop.x + rx * 1.2 - fx * 0.34, y0 + 0.1, stop.z + rz * 1.2 - fz * 0.34, 0x1e293b, yaw), ch);

    // Glowing emerald Bus Stop Totem & Illuminated Transit Map Kiosk beside the shelter
    const kx = stop.x + rx * 2.9;
    const kz = stop.z + rz * 2.9;
    c.b.add('propMetal', box(0.68, 3.05, 0.38, kx, y0 + 0.08, kz, 0x0f172a, yaw), ch);
    c.b.add('emit', box(0.56, 0.62, 0.42, kx, y0 + 2.32, kz, 0x34d399, yaw), ch);
    c.b.add('emit', box(0.48, 0.86, 0.40, kx, y0 + 1.16, kz, 0xfef08a, yaw), ch);
    c.world.addBox(stop.x - 2.6, stop.x + 2.6, stop.z - 2.2, stop.z + 2.2, y0 + 3.1, 'bus_stop_shelter');
  }
}

/** Builds elevated SkyTrain viaduct tracks, timber ties, steel rails, and 6 covered train stations. */
export function buildTrainNetwork(c: BCtx) {
  // 1. Continuous elevated viaduct girders, concrete piers, timber crossties & twin steel rails
  for (const line of TRAIN_LINES) {
    const pts = line.waypoints;
    const accent = line.hexColor;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const steps = Math.max(2, Math.ceil(segLen / 42));
      const spanLen = segLen / steps;

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const tm = (t0 + t1) * 0.5;
        const mx = a.x + (b.x - a.x) * tm;
        const mz = a.z + (b.z - a.z) * tm;
        const ch = c.chunk(mx, mz);
        const gy = Math.max(0, terrainHeightAt(mx, mz));
        const deckY = gy + line.trackClearanceY;

        // Concrete viaduct box girder + acoustic side safety parapets + color line trim
        c.b.add('conc', box(5.4, 1.18, spanLen + 0.8, mx, deckY - 1.18, mz, 0xbec5cc, yaw), ch);
        c.b.add('prop', box(0.30, 0.82, spanLen + 0.6, mx + Math.cos(yaw) * 2.55, deckY, mz - Math.sin(yaw) * 2.55, 0x9aa3ad, yaw), ch);
        c.b.add('prop', box(0.30, 0.82, spanLen + 0.6, mx - Math.cos(yaw) * 2.55, deckY, mz + Math.sin(yaw) * 2.55, 0x9aa3ad, yaw), ch);
        c.b.add('prop', box(5.64, 0.26, spanLen + 0.6, mx, deckY - 0.55, mz, accent, yaw), ch);

        // Twin metallic steel rails running cleanly atop the deck
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        c.b.add('propMetal', box(0.16, 0.20, spanLen + 0.5, mx + rx * 0.92, deckY + 0.08, mz + rz * 0.92, 0xd4dce4, yaw), ch);
        c.b.add('propMetal', box(0.16, 0.20, spanLen + 0.5, mx - rx * 0.92, deckY + 0.08, mz - rz * 0.92, 0xd4dce4, yaw), ch);

        // Timber railway sleepers (crossties) spaced along the span
        const tieCount = Math.max(2, Math.floor(spanLen / 4.2));
        for (let k = 0; k < tieCount; k++) {
          const tt = t0 + ((k + 0.5) / tieCount) * (t1 - t0);
          const tx = a.x + (b.x - a.x) * tt;
          const tz = a.z + (b.z - a.z) * tt;
          c.b.add('wood', box(2.85, 0.12, 0.42, tx, deckY + 0.01, tz, 0x5c422a, yaw), ch);
        }

        // Grounded concrete T-pier column with base pedestal collar (anchored 3m into terrain so it never floats!)
        const px = a.x + (b.x - a.x) * t0;
        const pz = a.z + (b.z - a.z) * t0;
        const pgy = Math.max(0, terrainHeightAt(px, pz));
        const pDeckY = pgy + line.trackClearanceY;
        const pH = pDeckY - (pgy - 3.0);
        const pCh = c.chunk(px, pz);
        c.b.add('prop', box(2.5, 0.85, 2.5, px, pgy - 0.1, pz, 0x38414a, yaw), pCh);
        c.b.add('conc', box(1.85, pH, 1.85, px, pgy - 3.0, pz, 0xaab2ba, yaw), pCh);
        c.b.add('conc', box(5.0, 0.95, 2.3, px, pDeckY - 1.95, pz, 0xb8c0c8, yaw), pCh);
      }
    }
  }

  // 2. Covered Elevated Train Stations + Ground-Level Brick & Glass Ticketing Concourses
  for (const st of TRAIN_STATIONS) {
    const ch = c.chunk(st.x, st.z);
    const line = TRAIN_LINES.find((l) => l.id === st.lineId) ?? TRAIN_LINES[0];
    const gy = Math.max(0, terrainHeightAt(st.x, st.z));
    const py = gy + line.trackClearanceY;
    const rx = Math.cos(st.yaw), rz = -Math.sin(st.yaw);
    const px = st.x + rx * st.platformSide * 6.4;
    const pz = st.z + rz * st.platformSide * 6.4;

    c.places[st.id] = { x: px, z: pz };
    c.mapRects.push({ x0: px - 22, z0: pz - 22, x1: px + 22, z1: pz + 22, c: line.color });

    // Elevated platform slab + safety yellow tactile edge strip
    c.b.add('conc', box(6.8, 1.15, 44, px, py - 0.62, pz, 0xd4dbe2, st.yaw), ch);
    c.b.add('prop', box(0.48, 0.08, 43.5, px - rx * st.platformSide * 3.1, py + 0.54, pz - rz * st.platformSide * 3.1, 0xfacc15, st.yaw), ch);
    // Support columns under platform
    for (const dz of [-16, 0, 16]) {
      const colX = px + Math.sin(st.yaw) * dz;
      const colZ = pz + Math.cos(st.yaw) * dz;
      c.b.add('prop', box(2.2, 0.7, 2.2, colX, gy - 0.1, colZ, 0x2c343e, st.yaw), ch);
      c.b.add('conc', box(1.6, line.trackClearanceY + 2, 1.6, colX, gy - 2, colZ, 0x9fa8b2, st.yaw), ch);
    }
    // Modern arched steel & glass canopy over the station platform
    c.b.add('propMetal', box(7.8, 0.40, 42, px, py + 5.2, pz, line.hexColor, st.yaw), ch);
    c.b.add('glass', box(6.9, 0.14, 40, px, py + 5.58, pz, 0x93c5fd, st.yaw), ch);
    c.b.add('emit', box(0.38, 0.36, 35, px, py + 4.92, pz, 0xfef3c7, st.yaw), ch);
    for (const dz of [-18, -6, 6, 18]) {
      const colX = px + Math.sin(st.yaw) * dz;
      const colZ = pz + Math.cos(st.yaw) * dz;
      c.b.add('propMetal', cyl(0.18, 0.22, 4.8, colX, py + 0.5, colZ, 0x334155, 8), ch);
    }
    // Ground-level Rail Ticketing Concourse & Glass Entry Pavilion with recessed plinth + cornice
    const gx = px + rx * st.platformSide * 6.5;
    const gz = pz + rz * st.platformSide * 6.5;
    c.b.add('prop', box(12.6, 0.45, 10.6, gx, gy - 0.05, gz, 0x252c34, st.yaw), ch);
    c.b.add('brickWall', box(12, 4.7, 10, gx, gy + 0.2, gz, 0xd4a488, st.yaw), ch);
    c.b.add('glass', box(12.2, 2.5, 8.2, gx, gy + 1.0, gz, 0x38bdf8, st.yaw), ch);
    c.b.add('propMetal', box(13.4, 0.58, 11.4, gx, gy + 4.85, gz, line.hexColor, st.yaw), ch);
    c.b.add('emit', box(9.5, 0.62, 0.24, gx + rx * st.platformSide * 6.1, gy + 3.9, gz + rz * st.platformSide * 6.1, 0xfef08a, st.yaw), ch);
    c.world.addBox(gx - 6.2, gx + 6.2, gz - 5.2, gz + 5.2, gy + 5.4, 'train_station_booth');
  }
}

/** Builds coastal Tour Boat Ticket Booths & Port Stix Timber Marina Pier. */
export function buildTourBoatPiers(c: BCtx) {
  // Build dedicated Port Stix Waterfront Timber Marina Pier extending into Emerald Cove Lagoon
  const psPier = TOUR_BOAT_PIERS.find((p) => p.id === 'pier_port_stix');
  if (psPier) {
    const ch = c.chunk(psPier.x, psPier.z);
    const pierStartZ = 470;
    const pierEndZ = 785;
    const pierLen = pierEndZ - pierStartZ;
    const midZ = (pierStartZ + pierEndZ) * 0.5;
    c.b.add('wood', box(9.6, 0.48, pierLen, psPier.x, 0.72, midZ, 0x8f6740), ch);
    // Timber railing posts, mooring cleats, warm dock lanterns & submerged pilings
    for (let z = pierStartZ; z <= pierEndZ; z += 14) {
      for (const sx of [-4.3, 4.3]) {
        c.b.add('wood', cyl(0.24, 0.28, 4.5, psPier.x + sx, -2.8, z, 0x523820, 8), ch);
        c.b.add('wood', box(0.18, 1.08, 0.18, psPier.x + sx, 1.18, z, 0x765232), ch);
        if ((z - pierStartZ) % 42 === 0) {
          c.b.add('propMetal', box(0.26, 0.34, 0.26, psPier.x + sx, 2.26, z, 0x1e293b), ch);
          c.b.add('emit', box(0.18, 0.24, 0.18, psPier.x + sx, 2.30, z, 0xfef08a), ch);
        }
      }
    }
    c.b.add('wood', box(0.16, 0.12, pierLen, psPier.x - 4.3, 2.18, midZ, 0x8d633b), ch);
    c.b.add('wood', box(0.16, 0.12, pierLen, psPier.x + 4.3, 2.18, midZ, 0x8d633b), ch);
    c.b.add('wood', box(0.12, 0.08, pierLen, psPier.x - 4.3, 1.65, midZ, 0x7a5432), ch);
    c.b.add('wood', box(0.12, 0.08, pierLen, psPier.x + 4.3, 1.65, midZ, 0x7a5432), ch);
    c.mapRects.push({ x0: psPier.x - 6, z0: pierStartZ, x1: psPier.x + 6, z1: pierEndZ, c: '#8f6740' });
  }

  // Nautical Wood-Clad Tour Boat Ticketing Kiosks at every pier
  for (const pier of TOUR_BOAT_PIERS) {
    const ch = c.chunk(pier.x, pier.z);
    const gy = pier.id === 'pier_ocean_beach' ? 0.52 : pier.id === 'pier_port_stix' ? 1.18 : Math.max(0.45, terrainHeightAt(pier.x, pier.z) + 0.5);
    c.places[pier.id] = { x: pier.x, z: pier.z };
    const bx = pier.x + 2.8;
    const bz = pier.z - 6;
    c.b.add('prop', box(4.1, 0.26, 3.5, bx, gy - 0.04, bz, 0x2c3640), ch);
    c.b.add('woodSiding', box(3.8, 3.1, 3.2, bx, gy + 0.06, bz, 0xe8dfd0), ch);
    c.b.add('glass', box(2.4, 1.15, 0.14, bx, gy + 1.45, bz + 1.62, 0x38bdf8), ch);
    c.b.add('wood', box(2.6, 0.14, 0.45, bx, gy + 1.12, bz + 1.78, 0x8b6038), ch);
    c.b.add('prop', box(4.5, 0.36, 3.9, bx, gy + 3.16, bz, 0x0284c7), ch);
    c.b.add('emit', box(3.0, 0.52, 0.14, bx, gy + 2.55, bz + 1.66, 0x67e8f9), ch);
    c.b.add('prop', cyl(0.52, 0.52, 0.16, bx - 1.96, gy + 1.55, bz, 0xf97316, 12), ch);
    c.world.addBox(bx - 2.0, bx + 2.0, bz - 1.7, bz + 1.7, gy + 3.6, 'tour_boat_booth');
  }
}

// ------------------------------------------------------------------ ANIMATED 3D TRANSIT FLEET

interface LiveBus {
  routeId: string;
  unitIndex: number;
  mesh: THREE.Group;
  dist: number;
  totalLen: number;
  speed: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface LiveTrain {
  lineId: string;
  unitIndex: number;
  cars: THREE.Group[];
  dist: number;
  totalLen: number;
  speed: number;
  clearanceY: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface LiveTourBoat {
  routeId: string;
  unitIndex: number;
  mesh: THREE.Group;
  wake: THREE.Mesh;
  dist: number;
  totalLen: number;
  speed: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

function enableTransitShadows(root: THREE.Group) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material as THREE.Material;
      if (mat instanceof THREE.MeshBasicMaterial || mat.transparent) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    }
  });
}

/** High-detail composite GTA STIX City Transit Coach with clearcoat paint, framed window mullions, wing mirrors, 6 alloy wheels, roof HVAC & contact shadow. */
function createBusMesh(accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f7fa, roughness: 0.28, metalness: 0.12, clearcoat: 0.65, clearcoatRoughness: 0.16, envMapIntensity: 0.85 });
  const liveryMat = new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.26, metalness: 0.18, clearcoat: 0.72, clearcoatRoughness: 0.14, envMapIntensity: 0.90 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f2436, roughness: 0.08, metalness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.08, envMapIntensity: 1.05 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b222a, roughness: 0.65, metalness: 0.18 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.92, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ec, roughness: 0.18, metalness: 0.88, envMapIntensity: 1.0 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x2a3542, emissive: 0xffd599, emissiveIntensity: 0.22, roughness: 0.8 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });

  // Grounded soft radial contact shadow plane directly beneath the bus (eliminates floating look!)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 13.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  shadowPlane.position.y = 0.05;
  g.add(shadowPlane);

  // Dark under-chassis skirting & heavy rubber front/rear bumpers
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.34, 11.75), trimMat);
  skirt.position.y = 0.56;
  g.add(skirt);
  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.42, 0.36), trimMat);
  fBumper.position.set(0, 0.66, 5.95);
  g.add(fBumper);
  const rBumper = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.42, 0.32), trimMat);
  rBumper.position.set(0, 0.66, -5.94);
  g.add(rBumper);

  // Lower metallic livery belt & upper sculpted white coach body + chamfered roof cap
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.02, 11.88), liveryMat);
  lower.position.y = 1.18;
  g.add(lower);
  const rubStrip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.12, 11.78), trimMat);
  rubStrip.position.y = 1.05;
  g.add(rubStrip);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.64, 1.48, 11.80), bodyMat);
  upper.position.y = 2.42;
  g.add(upper);
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.16, 11.45), bodyMat);
  roofCap.position.y = 3.22;
  g.add(roofCap);

  // Subtle warm interior passenger cabin depth visible behind panoramic windows
  const innerCabin = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.02, 10.4), interiorMat);
  innerCabin.position.y = 2.40;
  g.add(innerCabin);

  // Recessed panoramic tinted glass window bands + crisp vertical charcoal window mullions
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.69, 1.12, 10.65), glassMat);
  sideWin.position.y = 2.42;
  g.add(sideWin);
  for (let pz = -4.6; pz <= 4.6; pz += 1.54) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(2.73, 1.16, 0.14), trimMat);
    mullion.position.set(0, 2.42, pz);
    g.add(mullion);
  }
  // Curbside front & mid bi-fold passenger doors with metallic door frames
  for (const dz of [4.2, -0.3]) {
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 1.24), trimMat);
    doorFrame.position.set(1.33, 1.82, dz);
    g.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.68, 1.02), glassMat);
    doorGlass.position.set(1.34, 1.92, dz);
    g.add(doorGlass);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.10, 0.05), chromeMat);
    seam.position.set(1.35, 1.82, dz);
    g.add(seam);
  }

  // Panoramic Front Windshield + Twin Windshield Wipers + Swept Side Wing Mirrors
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.38, 0.14), glassMat);
  frontWin.position.set(0, 2.24, 5.88);
  g.add(frontWin);
  const fDivider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.40, 0.18), trimMat);
  fDivider.position.set(0, 2.24, 5.90);
  g.add(fDivider);
  for (const sx of [-1.42, 1.42]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), trimMat);
    arm.position.set(sx, 2.25, 5.75);
    g.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.16), trimMat);
    mirror.position.set(sx + Math.sign(sx) * 0.12, 2.08, 5.82);
    g.add(mirror);
  }

  // Front Chrome Radiator Grille + Illuminated Amber LED Route Signboard + Roof Brow
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.44, 0.10), trimMat);
  grille.position.set(0, 1.12, 5.96);
  g.add(grille);
  for (const gy of [1.0, 1.12, 1.24]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.14), chromeMat);
    slat.position.set(0, gy, 5.98);
    g.add(slat);
  }
  const ledBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.34, 0.18), trimMat);
  ledBox.position.set(0, 3.06, 5.88);
  g.add(ledBox);
  const led = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 0.20), ledMat);
  led.position.set(0, 3.06, 5.90);
  g.add(led);

  // Sculpted Dual Roof HVAC Pods & Rear Exhaust Vent
  const acFront = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.32, 3.2), bodyMat);
  acFront.position.set(0, 3.42, 1.4);
  g.add(acFront);
  const acRear = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.32, 3.6), liveryMat);
  acRear.position.set(0, 3.42, -2.5);
  g.add(acRear);
  const acLouver = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 2.6), trimMat);
  acLouver.position.set(0, 3.59, -2.5);
  g.add(acLouver);

  // Rear Engine Louver Panel + Detailed Headlights, Amber Indicators & Taillight Clusters
  const rearVent = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.08), trimMat);
  rearVent.position.set(0, 1.18, -5.95);
  g.add(rearVent);
  for (const sx of [-0.96, 0.96]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.10), trimMat);
    bezel.position.set(sx, 0.98, 5.95);
    g.add(bezel);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.12), headMat);
    hl.position.set(sx - Math.sign(sx) * 0.06, 0.98, 5.97);
    g.add(hl);
    const turn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.12), amberMat);
    turn.position.set(sx + Math.sign(sx) * 0.18, 0.98, 5.97);
    g.add(turn);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.12), tailMat);
    tl.position.set(sx, 1.04, -5.96);
    g.add(tl);
    const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.10), tailMat);
    topMarker.position.set(sx, 3.04, -5.94);
    g.add(topMarker);
  }

  // 6 Heavy Transit Wheels (Steer Front + Dual Rear Axle) with Dark Wheel-Arch Wells, Silver Alloy Rims & Center Hubs
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.38, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.41, 8);
  hubGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.24, 3.65], [1.24, 3.65], [-1.24, -2.65], [1.24, -2.65], [-1.24, -4.05], [1.24, -4.05]]) {
    const well = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 1.24), rubberMat);
    well.position.set(wx * 0.95, 0.68, wz);
    g.add(well);
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.position.set(wx, 0.52, wz);
    g.add(w);
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    rim.position.set(wx, 0.52, wz);
    g.add(rim);
    const hub = new THREE.Mesh(hubGeo, trimMat);
    hub.position.set(wx, 0.52, wz);
    g.add(hub);
  }
  enableTransitShadows(g);
  return g;
}

/** Sleek Aerodynamic Brushed-Aluminum SkyTrain Coach with framed warm-lit windows, pantograph, bogie steel wheels & sloped lead cab. */
function createTrainCarMesh(accentHex: number, isLead: boolean): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({ color: 0xe6edf4, roughness: 0.24, metalness: 0.60, clearcoat: 0.45, clearcoatRoughness: 0.16, envMapIntensity: 0.95 });
  const stripeMat = new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.28, metalness: 0.26, clearcoat: 0.65, clearcoatRoughness: 0.14, envMapIntensity: 0.85 });
  const winMat = new THREE.MeshPhysicalMaterial({ color: 0x16324a, emissive: 0xffd28a, emissiveIntensity: 0.45, roughness: 0.10, metalness: 0.24, clearcoat: 0.85, envMapIntensity: 1.0 });
  const bogieMat = new THREE.MeshStandardMaterial({ color: 0x1f262e, roughness: 0.78, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc8d2dc, roughness: 0.26, metalness: 0.84, envMapIntensity: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });

  // Main brushed-aluminum coach fuselage + lower aerodynamic apron skirt + tapered roof crown
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.06, 3.12, 14.8), hullMat);
  body.position.y = 2.26;
  g.add(body);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.45, 14.6), bogieMat);
  skirt.position.y = 0.72;
  g.add(skirt);
  const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, 14.4), hullMat);
  roofCrown.position.y = 3.92;
  g.add(roofCrown);

  // Bold transit line livery stripe + chrome belt trim
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.56, 14.88), stripeMat);
  stripe.position.y = 1.48;
  g.add(stripe);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.08, 14.9), steelMat);
  belt.position.y = 1.78;
  g.add(belt);

  // Glowing panoramic side windows separated by crisp structural steel mullions & sliding doors
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.12, 1.08, 13.6), winMat);
  win.position.y = 2.58;
  g.add(win);
  for (let pz = -6.0; pz <= 6.0; pz += 2.0) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(3.16, 1.14, 0.24), bogieMat);
    pil.position.set(0, 2.58, pz);
    g.add(pil);
  }
  for (const dz of [-3.6, 3.6]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.15, 1.38), steelMat);
    door.position.set(0, 1.98, dz);
    g.add(door);
    const dGlass = new THREE.Mesh(new THREE.BoxGeometry(3.18, 1.35, 1.02), winMat);
    dGlass.position.set(0, 2.38, dz);
    g.add(dGlass);
  }

  // Roof HVAC Shroud + Scissor Pantograph Assembly + Inter-Car Rubber Bellows
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 10.6), bogieMat);
  roof.position.y = 4.18;
  g.add(roof);
  // Pantograph arms & collector shoe
  const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.5), steelMat);
  pantoBase.position.set(0, 4.38, -4.4);
  g.add(pantoBase);
  const pantoArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), steelMat);
  pantoArm.position.set(0, 4.78, -4.4);
  pantoArm.rotation.x = 0.45;
  g.add(pantoArm);
  const pantoShoe = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.24), steelMat);
  pantoShoe.position.set(0, 5.18, -4.2);
  g.add(pantoShoe);
  // Rear inter-car accordion bellows
  const bellows = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.65, 0.85), bogieMat);
  bellows.position.set(0, 2.18, -7.65);
  g.add(bellows);

  // Twin Bogie Trucks with 4 visible flanged steel rail wheels each
  const railWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12);
  railWheelGeo.rotateZ(Math.PI / 2);
  for (const bz of [-4.6, 4.6]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.56, 2.85), bogieMat);
    bogie.position.set(0, 0.46, bz);
    g.add(bogie);
    for (const wz of [-0.95, 0.95]) {
      for (const wx of [-0.96, 0.96]) {
        const w = new THREE.Mesh(railWheelGeo, steelMat);
        w.position.set(wx, 0.42, bz + wz);
        g.add(w);
      }
    }
  }

  if (isLead) {
    // Sleek Aerodynamic Raked Nose Cone + Wraparound Panoramic Cab Glass + Twin LED Headlights
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.55, 2.35), stripeMat);
    noseLower.position.set(0, 1.55, 8.05);
    g.add(noseLower);
    const noseUpper = new THREE.Mesh(new THREE.BoxGeometry(2.78, 1.32, 1.75), hullMat);
    noseUpper.position.set(0, 2.90, 7.82);
    noseUpper.rotation.x = 0.22;
    g.add(noseUpper);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.60, 1.18, 0.36), winMat);
    cabGlass.position.set(0, 2.68, 8.82);
    cabGlass.rotation.x = -0.24;
    g.add(cabGlass);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.10), steelMat);
    badge.position.set(0, 1.85, 9.24);
    g.add(badge);
    for (const sx of [-0.92, 0.92]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.14), headMat);
      hl.position.set(sx, 1.32, 9.24);
      g.add(hl);
      const mrk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.10), tailMat);
      mrk.position.set(sx, 3.45, 8.38);
      g.add(mrk);
    }
  }
  enableTransitShadows(g);
  return g;
}

/** High-detail Coastal Sightseeing Double-Deck Tour Boat with teak plank decks, full stanchion railings, cushioned benches, framed glass salon, radar arch, flags & smooth Kelvin V-wake. */
function createTourBoatMesh(accentHex: number): { boat: THREE.Group; wake: THREE.Mesh } {
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({ color: 0x0c2744, roughness: 0.24, metalness: 0.20, clearcoat: 0.80, clearcoatRoughness: 0.12, envMapIntensity: 0.95 });
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.30, metalness: 0.08, clearcoat: 0.55, clearcoatRoughness: 0.18, envMapIntensity: 0.80 });
  const teakMat = getTeakDeckMaterial();
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 });
  const cushionAccent = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.62 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.54, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x16425c, roughness: 0.08, metalness: 0.24, clearcoat: 0.88, transparent: true, opacity: 0.80, envMapIntensity: 1.05 });
  const rubRailMat = new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ec, roughness: 0.20, metalness: 0.86, envMapIntensity: 1.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.28, metalness: 0.82 });
  const lifeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 });
  const warmGlow = new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false });
  const navGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e, toneMapped: false });
  const navRed = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });

  // Sculpted Navy Clearcoat Hull + Boot Stripe + Heavy Black Rub-Rail + Flush Extruded Maritime Bow Prow
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.55, 13.0), hullMat);
  hull.position.set(0, 0.42, -0.5);
  boat.add(hull);
  const bootStripe = new THREE.Mesh(new THREE.BoxGeometry(5.18, 0.16, 13.1), whiteMat);
  bootStripe.position.set(0, 0.22, -0.5);
  boat.add(bootStripe);
  const rubRail = new THREE.Mesh(new THREE.BoxGeometry(5.28, 0.18, 13.2), rubRailMat);
  rubRail.position.set(0, 1.18, -0.5);
  boat.add(rubRail);

  // Flush pointed ship bow shape extruded cleanly in XZ (zero diagonal tilt artifacts!)
  const bowShape = new THREE.Shape();
  bowShape.moveTo(-2.55, 0);
  bowShape.quadraticCurveTo(-2.15, 2.35, 0, 4.35);
  bowShape.quadraticCurveTo(2.15, 2.35, 2.55, 0);
  bowShape.closePath();

  const bowHullGeo = new THREE.ExtrudeGeometry(bowShape, { depth: 1.55, bevelEnabled: false });
  bowHullGeo.rotateX(Math.PI / 2);
  const bowHull = new THREE.Mesh(bowHullGeo, hullMat);
  bowHull.position.set(0, 1.20, 6.0);
  boat.add(bowHull);

  const bowSheerGeo = new THREE.ExtrudeGeometry(bowShape, { depth: 0.46, bevelEnabled: false });
  bowSheerGeo.rotateX(Math.PI / 2);
  const bowSheer = new THREE.Mesh(bowSheerGeo, whiteMat);
  bowSheer.scale.set(1.02, 1, 1.02);
  bowSheer.position.set(0, 1.60, 6.0);
  boat.add(bowSheer);

  const bowDeckGeo = new THREE.ExtrudeGeometry(bowShape, { depth: 0.12, bevelEnabled: false });
  bowDeckGeo.rotateX(Math.PI / 2);
  const bowDeck = new THREE.Mesh(bowDeckGeo, teakMat);
  bowDeck.scale.set(0.94, 1, 0.94);
  bowDeck.position.set(0, 1.69, 6.0);
  boat.add(bowDeck);

  // Crisp White Upper Gunwale Bulwarks & Real Textured Teak Plank Main Deck
  const sheer = new THREE.Mesh(new THREE.BoxGeometry(5.20, 0.46, 13.2), whiteMat);
  sheer.position.set(0, 1.36, -0.45);
  boat.add(sheer);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.14, 13.1), teakMat);
  deck.position.set(0, 1.62, -0.45);
  boat.add(deck);

  // Stainless Bow Pulpit Railings + Bollard Cleats on Foredeck
  for (const sx of [-2.1, 2.1]) {
    const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 3.6), steelMat);
    railSide.position.set(sx, 2.38, 5.1);
    boat.add(railSide);
    for (const pz of [3.5, 5.1, 6.7]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), steelMat);
      st.position.set(sx, 1.98, pz);
      boat.add(st);
    }
  }
  const bowRailFront = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 0.06), steelMat);
  bowRailFront.position.set(0, 2.38, 6.85);
  boat.add(bowRailFront);

  // Lower Glass-Enclosed Sightseeing Salon with Real White Mullions & Warm Interior Glow
  const salon = new THREE.Mesh(new THREE.BoxGeometry(4.18, 2.08, 8.6), whiteMat);
  salon.position.set(0, 2.68, -0.75);
  boat.add(salon);
  const salonWin = new THREE.Mesh(new THREE.BoxGeometry(4.28, 1.28, 7.8), glassMat);
  salonWin.position.set(0, 2.76, -0.75);
  boat.add(salonWin);
  for (let mz = -4.2; mz <= 2.8; mz += 1.4) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(4.32, 1.34, 0.14), whiteMat);
    mullion.position.set(0, 2.76, mz);
    boat.add(mullion);
  }
  const salonGlow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 6.8), warmGlow);
  salonGlow.position.set(0, 3.50, -0.75);
  boat.add(salonGlow);

  // Upper Teak Observation Viewing Deck + Full White Perimeter Stanchion Safety Railings
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(4.48, 0.18, 9.6), teakMat);
  upperDeck.position.set(0, 3.78, -0.85);
  boat.add(upperDeck);
  const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.20, 9.68), whiteMat);
  deckTrim.position.set(0, 3.72, -0.85);
  boat.add(deckTrim);

  // Upper Deck Perimeter Handrails (Top + Mid Rails + Vertical Stanchions)
  for (const sx of [-2.18, 2.18]) {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 9.2), steelMat);
    topRail.position.set(sx, 4.72, -0.95);
    boat.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 9.2), steelMat);
    midRail.position.set(sx, 4.28, -0.95);
    boat.add(midRail);
    for (let pz = -5.4; pz <= 3.6; pz += 1.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.90, 6), steelMat);
      post.position.set(sx, 4.28, pz);
      boat.add(post);
    }
  }
  const sternTopRail = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.06, 0.06), steelMat);
  sternTopRail.position.set(0, 4.72, -5.55);
  boat.add(sternTopRail);

  // Cushioned Upper-Deck Passenger Benches with Angled Backrests & Accent Piping
  for (const bz of [-4.2, -2.5, -0.8, 0.9]) {
    for (const sx of [-1.22, 1.22]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.34, 0.56), whiteMat);
      base.position.set(sx, 4.02, bz);
      boat.add(base);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 0.52), cushionAccent);
      seat.position.set(sx, 4.22, bz);
      boat.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 0.10), cushionMat);
      back.position.set(sx, 4.42, bz - 0.24);
      boat.add(back);
    }
  }

  // Shaded Open-Air Sightseeing Canopy + Scalloped Accent Valance + Stainless Struts + Warm Brass Lanterns
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.14, 8.0), canopyMat);
  canopy.position.set(0, 5.82, -1.35);
  boat.add(canopy);
  const valance = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.22, 8.06), whiteMat);
  valance.position.set(0, 5.72, -1.35);
  boat.add(valance);
  for (const [px, pz] of [[-2.02, -5.0], [2.02, -5.0], [-2.02, -1.4], [2.02, -1.4], [-2.02, 2.2], [2.02, 2.2]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.0, 8), steelMat);
    post.position.set(px, 4.82, pz);
    boat.add(post);
  }
  for (const lz of [-3.6, 0.6]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), warmGlow);
    lamp.position.set(0, 5.66, lz);
    boat.add(lamp);
  }

  // Sculpted Captain's Wheelhouse Bridge + Radar Arch + Marine Radome + Signal Flags + Nav Lights
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.72, 2.55), whiteMat);
  bridge.position.set(0, 4.62, 2.95);
  boat.add(bridge);
  const bridgeVisor = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.16, 2.90), whiteMat);
  bridgeVisor.position.set(0, 5.54, 3.08);
  boat.add(bridgeVisor);
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.88, 2.15), glassMat);
  bridgeWin.position.set(0, 4.86, 3.12);
  boat.add(bridgeWin);
  // Brass bridge helm wheel visible inside
  const helm = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 12), brassMat);
  helm.position.set(0, 4.78, 3.45);
  boat.add(helm);
  // Radar Arch, White Radome & Mast with Pennant Flag
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.55, 8), steelMat);
  mast.position.set(0, 6.75, 2.85);
  boat.add(mast);
  const radome = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12), whiteMat);
  radome.position.set(0, 6.22, 2.85);
  boat.add(radome);
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.06), steelMat);
  crossArm.position.set(0, 7.15, 2.85);
  boat.add(crossArm);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.85), canopyMat);
  flag.position.set(0, 7.65, 2.42);
  boat.add(flag);
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), navRed);
  portLight.position.set(-1.46, 5.26, 3.48);
  boat.add(portLight);
  const starLight = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), navGreen);
  starLight.position.set(1.46, 5.26, 3.48);
  boat.add(starLight);

  // Twin Stern Outboard/Jet Propulsion Drives & Boarding Swim Platform
  const swimDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.05), teakMat);
  swimDeck.position.set(0, 0.62, -7.35);
  boat.add(swimDeck);
  for (const sx of [-1.2, 1.2]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.96, 0.72), rubRailMat);
    pod.position.set(sx, 0.92, -7.25);
    boat.add(pod);
  }

  // Orange Life Rings mounted cleanly on salon sides
  for (const sx of [-2.18, 2.18]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.10, 8, 14), lifeMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx, 2.22, 2.35);
    boat.add(ring);
  }

  // Soft Blended Kelvin V-Wake Foam Plume (smooth alpha texture, zero rectangular edges!)
  const wakeMat = new THREE.MeshBasicMaterial({
    map: getBoatWakeTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeGeo = new THREE.PlaneGeometry(8.8, 24);
  wakeGeo.rotateX(-Math.PI / 2);
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(0, 0.14, -18.5);
  boat.add(wake);

  enableTransitShadows(boat);
  return { boat, wake };
}

export class TransitFleetManager {
  group = new THREE.Group();
  buses: LiveBus[] = [];
  trains: LiveTrain[] = [];
  boats: LiveTourBoat[] = [];

  constructor() {
    // 1. Spawn animated transit buses along all 3 bus routes
    for (const route of BUS_ROUTES) {
      const totalLen = polylineLoopLength(route.waypoints);
      for (let i = 0; i < route.busCount; i++) {
        const mesh = createBusMesh(route.hexColor);
        this.group.add(mesh);
        const startDist = (i / route.busCount) * totalLen;
        this.buses.push({
          routeId: route.id,
          unitIndex: i,
          mesh,
          dist: startDist,
          totalLen,
          speed: route.speed,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
        });
      }
    }

    // 2. Spawn animated 4-car articulated SkyTrains along both rail lines
    for (const line of TRAIN_LINES) {
      const totalLen = polylineLoopLength(line.waypoints);
      for (let i = 0; i < line.trainCount; i++) {
        const cars: THREE.Group[] = [];
        for (let cIdx = 0; cIdx < 4; cIdx++) {
          const car = createTrainCarMesh(line.hexColor, cIdx === 0);
          this.group.add(car);
          cars.push(car);
        }
        const startDist = (i / line.trainCount) * totalLen;
        this.trains.push({
          lineId: line.id,
          unitIndex: i,
          cars,
          dist: startDist,
          totalLen,
          speed: line.speed,
          clearanceY: line.trackClearanceY,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
        });
      }
    }

    // 3. Spawn animated double-deck sightseeing tour boats across coastal bay loops
    for (const route of TOUR_BOAT_ROUTES) {
      const totalLen = polylineLoopLength(route.waypoints);
      for (let i = 0; i < route.boatCount; i++) {
        const { boat, wake } = createTourBoatMesh(route.hexColor);
        this.group.add(boat);
        const startDist = (i / route.boatCount) * totalLen;
        this.boats.push({
          routeId: route.id,
          unitIndex: i,
          mesh: boat,
          wake,
          dist: startDist,
          totalLen,
          speed: route.speed,
          x: 0,
          y: OCEAN_WATER_Y,
          z: 0,
          yaw: 0,
        });
      }
    }

    // Run 1 immediate update so all meshes start positioned cleanly on their routes
    this.update(0, 0);
  }

  update(dt: number, time: number) {
    // Advance Transit Buses
    for (const b of this.buses) {
      const route = BUS_ROUTES.find((r) => r.id === b.routeId)!;
      b.dist = (b.dist + b.speed * dt) % b.totalLen;
      const pose = samplePolylineLoop(route.waypoints, b.dist);
      const gy = Math.max(0.06, terrainHeightAt(pose.x, pose.z));
      b.x = pose.x;
      b.y = gy;
      b.z = pose.z;
      b.yaw = pose.yaw;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.y = b.yaw;
    }

    // Advance 4-Car SkyTrains (each car tracks the spline independently so trains articulate around bends!)
    for (const tr of this.trains) {
      const line = TRAIN_LINES.find((l) => l.id === tr.lineId)!;
      tr.dist = (tr.dist + tr.speed * dt) % tr.totalLen;
      for (let cIdx = 0; cIdx < tr.cars.length; cIdx++) {
        const carDist = tr.dist - cIdx * 15.6;
        const pose = samplePolylineLoop(line.waypoints, carDist);
        const gy = Math.max(0, terrainHeightAt(pose.x, pose.z));
        const cy = gy + tr.clearanceY + 0.16;
        tr.cars[cIdx].position.set(pose.x, cy, pose.z);
        tr.cars[cIdx].rotation.y = pose.yaw;
        if (cIdx === 0) {
          tr.x = pose.x;
          tr.y = cy;
          tr.z = pose.z;
          tr.yaw = pose.yaw;
        }
      }
    }

    // Advance Coastal Sightseeing Tour Boats with gentle ocean wave bobbing
    for (const bt of this.boats) {
      const route = TOUR_BOAT_ROUTES.find((r) => r.id === bt.routeId)!;
      bt.dist = (bt.dist + bt.speed * dt) % bt.totalLen;
      const pose = samplePolylineLoop(route.waypoints, bt.dist);
      const bob = Math.sin(time * 1.65 + bt.unitIndex * 2.4) * 0.18;
      const roll = Math.sin(time * 1.15 + bt.unitIndex * 1.7) * 0.032;
      const pitch = Math.cos(time * 1.4 + bt.unitIndex) * 0.018;
      bt.x = pose.x;
      bt.y = OCEAN_WATER_Y + bob;
      bt.z = pose.z;
      bt.yaw = pose.yaw;
      bt.mesh.position.set(bt.x, bt.y, bt.z);
      bt.mesh.rotation.set(pitch, bt.yaw, roll);
      const wakeScale = 0.92 + Math.sin(time * 3.8 + bt.unitIndex) * 0.1;
      bt.wake.scale.set(wakeScale, 1, 1);
    }
  }

  /** Returns live camera/player ride pose for an active bus, train, or tour boat ticket ride. */
  getRidePose(ride: ActiveTransitRide): RideCameraPose | null {
    if (ride.kind === 'bus') {
      const unit = this.buses.find((b) => b.routeId === ride.routeId && b.unitIndex === ride.unitIndex) ?? this.buses[0];
      if (!unit) return null;
      return { x: unit.x, y: unit.y + 3.9, z: unit.z, yaw: unit.yaw };
    }
    if (ride.kind === 'train') {
      const unit = this.trains.find((t) => t.lineId === ride.routeId && t.unitIndex === ride.unitIndex) ?? this.trains[0];
      if (!unit) return null;
      return { x: unit.x, y: unit.y + 4.4, z: unit.z, yaw: unit.yaw };
    }
    const unit = this.boats.find((b) => b.routeId === ride.routeId && b.unitIndex === ride.unitIndex) ?? this.boats[0];
    if (!unit) return null;
    // Stand right on the double-deck tour boat's open-air upper sightseeing deck
    return { x: unit.x, y: unit.y + 3.55, z: unit.z, yaw: unit.yaw };
  }
}
