// Regional Hospitals and Intercity Highway Waystations (diners, motels, rest plazas, EMS outposts, farmstands)
// populating outer cities and intercity corridors across the 15-mile × 15-mile GTA STIX map.

import { terrainHeightAt } from './config';
import { box, cyl } from './geo';
import type { BCtx } from './buildings';
import {
  INTERCITY_HOSPITALS,
  INTERCITY_WAYSTATIONS,
  type IntercityWaystationDef,
  type RegionalHospitalDef,
} from './intercityMath';

function addRegionalHospital(c: BCtx, h: RegionalHospitalDef) {
  const ch = c.chunk(h.x, h.z);
  const gy = Math.max(0.06, terrainHeightAt(h.x, h.z));
  const cos = Math.cos(h.yaw), sin = Math.sin(h.yaw);
  const wx = (lx: number, lz: number) => h.x + lx * cos + lz * sin;
  const wz = (lx: number, lz: number) => h.z - lx * sin + lz * cos;

  // Paved medical campus, dark asphalt parking lot & highway access driveway apron (sits cleanly above grass)
  c.b.add('conc', box(56, 0.42, 46, h.x, gy - 0.08, h.z, 0xc8cfd6, h.yaw), ch);
  c.b.add('prop', box(48, 0.16, 38, wx(0, 4), gy + 0.16, wz(0, 4), 0x353b42, h.yaw), ch);
  c.b.add('prop', box(14, 0.16, 26, wx(0, 28), gy + 0.12, wz(0, 28), 0x353b42, h.yaw), ch);

  // Main 3-story architectural hospital block (warm limestone/stucco + modern curtain-wall glass bands + pilasters)
  c.b.add('prop', box(36, 13.6, 20, wx(0, -5), gy + 0.18, wz(0, -5), 0xeef2f6, h.yaw), ch);
  c.b.add('brickWall', box(36.4, 3.2, 20.4, wx(0, -5), gy + 0.18, wz(0, -5), 0x8f9aa6, h.yaw), ch);
  c.b.add('glass', box(34.6, 2.2, 20.3, wx(0, -5), gy + 4.5, wz(0, -5), 0x2563eb, h.yaw), ch);
  c.b.add('glass', box(34.6, 2.2, 20.3, wx(0, -5), gy + 8.7, wz(0, -5), 0x2563eb, h.yaw), ch);
  for (const mx of [-14, -7, 7, 14]) {
    c.b.add('prop', box(1.1, 13.5, 20.8, wx(mx, -5), gy + 0.2, wz(mx, -5), 0xdbe2ea, h.yaw), ch);
  }
  c.b.add('prop', box(37.2, 0.9, 21.2, wx(0, -5), gy + 13.6, wz(0, -5), 0xc5ced8, h.yaw), ch);

  // Bold Red-Cross Hospital Tower Emblem (visible from highways & air)
  const signX = wx(0, 5.25), signZ = wz(0, 5.25);
  c.b.add('prop', box(8.2, 5.6, 0.45, signX, gy + 11.4, signZ, 0xf8fafc, h.yaw), ch);
  c.b.add('emit', box(1.25, 4.0, 0.56, signX, gy + 12.2, signZ, 0xef4444, h.yaw), ch);
  c.b.add('emit', box(4.0, 1.25, 0.56, signX, gy + 13.58, signZ, 0xef4444, h.yaw), ch);

  // Covered Ambulance Emergency Bay Canopy + Glowing ER Entrance
  const bayX = wx(0, 11.0), bayZ = wz(0, 11.0);
  c.b.add('propMetal', box(16, 0.65, 11, bayX, gy + 4.8, bayZ, 0x1e3a5f, h.yaw), ch);
  c.b.add('emit', box(12.2, 0.48, 0.3, wx(0, 16.55), gy + 5.0, wz(0, 16.55), 0xef4444, h.yaw), ch);
  for (const px of [-7.0, 7.0]) {
    c.b.add('prop', box(0.75, 4.8, 0.75, wx(px, 15.6), gy + 0.05, wz(px, 15.6), 0xdbe2ea, h.yaw), ch);
  }
  c.b.add('glass', box(6.8, 3.3, 0.35, wx(0, 5.15), gy + 0.1, wz(0, 5.15), 0x7dd3fc, h.yaw), ch);

  // Rooftop Medevac Helipad (octagonal pad + yellow H marking + corner beacons)
  c.b.add('prop', cyl(7.2, 7.4, 0.35, wx(0, -5), gy + 14.3, wz(0, -5), 0x3b424c, 12), ch);
  c.b.add('emit', box(0.6, 0.08, 4.6, wx(-1.6, -5), gy + 14.68, wz(-1.6, -5), 0xfacc15, h.yaw), ch);
  c.b.add('emit', box(0.6, 0.08, 4.6, wx(1.6, -5), gy + 14.68, wz(1.6, -5), 0xfacc15, h.yaw), ch);
  c.b.add('emit', box(3.2, 0.08, 0.6, wx(0, -5), gy + 14.68, wz(0, -5), 0xfacc15, h.yaw), ch);

  // Collision volume for main hospital building (leaves ambulance drive-through & ER doorway open)
  c.world.addBox(h.x - 18.5, h.x + 18.5, h.z - 16.5, h.z + 6.5, gy + 14.6, 'regional_hospital', gy);
  c.doors.push({ x: wx(0, 7.4), z: wz(0, 7.4), yaw: h.yaw, name: h.name, kind: 'hospital' });
  c.places[h.id] = { x: h.respawnX, z: h.respawnZ };
  c.mapRects.push({ x0: h.x - 24, z0: h.z - 20, x1: h.x + 24, z1: h.z + 20, c: '#ef4444' });
}

function addWaystation(c: BCtx, ws: IntercityWaystationDef) {
  const ch = c.chunk(ws.x, ws.z);
  const gy = Math.max(0.05, terrainHeightAt(ws.x, ws.z));
  const cos = Math.cos(ws.yaw), sin = Math.sin(ws.yaw);
  const wx = (lx: number, lz: number) => ws.x + lx * cos + lz * sin;
  const wz = (lx: number, lz: number) => ws.z - lx * sin + lz * cos;

  // Grounded gravel/asphalt roadside pull-off apron
  c.b.add('conc', box(38, 0.30, 28, ws.x, gy - 0.12, ws.z, 0x9aa2ab, ws.yaw), ch);

  if (ws.kind === 'diner') {
    // Classic roadside highway diner: warm brick + chrome roof band + neon sign + front awning
    c.b.add('brickWall', box(22, 4.6, 12, wx(0, -4), gy + 0.05, wz(0, -4), 0xc88464, ws.yaw), ch);
    c.b.add('propMetal', box(23.2, 0.9, 13.0, wx(0, -4), gy + 4.55, wz(0, -4), 0xe2e8f0, ws.yaw), ch);
    c.b.add('emit', box(18.0, 0.32, 0.28, wx(0, 2.55), gy + 4.88, wz(0, 2.55), 0xf97316, ws.yaw), ch);
    c.b.add('glass', box(18.5, 2.2, 0.25, wx(0, 2.1), gy + 1.1, wz(0, 2.1), 0xfef3c7, ws.yaw), ch);
    c.b.add('prop', box(16, 0.35, 3.2, wx(0, 3.5), gy + 3.4, wz(0, 3.5), 0xdc2626, ws.yaw), ch);
    // Tall roadside diner pylon sign visible from the highway
    c.b.add('propMetal', cyl(0.24, 0.30, 11.5, wx(-14, 7), gy, wz(-14, 7), 0x475569, 6), ch);
    c.b.add('prop', box(5.4, 2.6, 0.55, wx(-14, 7), gy + 9.2, wz(-14, 7), 0x1e293b, ws.yaw), ch);
    c.b.add('emit', box(4.8, 1.8, 0.62, wx(-14, 7), gy + 9.6, wz(-14, 7), 0xfbbf24, ws.yaw), ch);
    c.world.addBox(ws.x - 11.5, ws.x + 11.5, ws.z - 10.5, ws.z + 2.5, gy + 5.6, 'waystation_diner', gy);
    c.doors.push({ x: wx(0, 4.2), z: wz(0, 4.2), yaw: ws.yaw, name: ws.name, kind: 'diner' });
  } else if (ws.kind === 'motel') {
    // 2-story Interstate Motor Lodge with exterior corridor, timber trim & illuminated sign
    c.b.add('woodSiding', box(28, 7.6, 11, wx(0, -5), gy + 0.05, wz(0, -5), 0xd9c2a3, ws.yaw), ch);
    c.b.add('prop', box(29.2, 0.65, 12.2, wx(0, -5), gy + 7.55, wz(0, -5), 0x3f4b57, ws.yaw), ch);
    // Exterior second-floor walkway deck + iron railing
    c.b.add('conc', box(28.2, 0.35, 2.4, wx(0, 1.5), gy + 3.8, wz(0, 1.5), 0xcbd5e1, ws.yaw), ch);
    c.b.add('propMetal', box(28.2, 0.95, 0.14, wx(0, 2.65), gy + 4.15, wz(0, 2.65), 0x334155, ws.yaw), ch);
    c.b.add('glass', box(24, 1.6, 0.24, wx(0, 0.6), gy + 1.4, wz(0, 0.6), 0x93c5fd, ws.yaw), ch);
    c.b.add('glass', box(24, 1.6, 0.24, wx(0, 0.6), gy + 5.1, wz(0, 0.6), 0x93c5fd, ws.yaw), ch);
    // Tall Vacancy sign
    c.b.add('propMetal', cyl(0.24, 0.30, 11.2, wx(15, 7), gy, wz(15, 7), 0x334155, 6), ch);
    c.b.add('emit', box(4.4, 2.2, 0.55, wx(15, 7), gy + 9.2, wz(15, 7), 0x38bdf8, ws.yaw), ch);
    c.world.addBox(ws.x - 14.5, ws.x + 14.5, ws.z - 11.0, ws.z + 2.8, gy + 8.3, 'waystation_motel', gy);
    c.doors.push({ x: wx(0, 3.8), z: wz(0, 3.8), yaw: ws.yaw, name: ws.name, kind: 'apartment' });
  } else if (ws.kind === 'rest_plaza') {
    // Highway Service Plaza: fuel canopy + convenience market + picnic grove
    c.b.add('propMetal', box(18, 0.72, 11, wx(-5, 4), gy + 5.2, wz(-5, 4), 0x0f766e, ws.yaw), ch);
    c.b.add('emit', box(17.2, 0.28, 0.24, wx(-5, 9.55), gy + 5.45, wz(-5, 9.55), 0x34d399, ws.yaw), ch);
    for (const px of [-11, 1]) {
      c.b.add('propMetal', box(0.6, 5.2, 0.6, wx(px, 4), gy + 0.05, wz(px, 4), 0xe2e8f0, ws.yaw), ch);
      c.b.add('prop', box(1.1, 1.85, 0.85, wx(px + 2.4, 4), gy + 0.05, wz(px + 2.4, 4), 0xef4444, ws.yaw), ch);
    }
    // Convenience mart building
    c.b.add('brickWall', box(14, 4.4, 10, wx(10, -5), gy + 0.05, wz(10, -5), 0xd4a382, ws.yaw), ch);
    c.b.add('glass', box(10, 2.3, 0.28, wx(10, 0.1), gy + 1.0, wz(10, 0.1), 0x7dd3fc, ws.yaw), ch);
    c.world.addBox(ws.x + 2.5, ws.x + 17.5, ws.z - 10.5, ws.z + 0.5, gy + 5.0, 'waystation_plaza', gy);
    c.doors.push({ x: wx(10, 2.2), z: wz(10, 2.2), yaw: ws.yaw, name: ws.name, kind: 'shop' });
  } else if (ws.kind === 'ems_outpost') {
    // Highway Patrol & EMS Outpost with twin response bays & radio tower
    c.b.add('brickWall', box(20, 5.4, 13, wx(0, -4), gy + 0.05, wz(0, -4), 0x7c8692, ws.yaw), ch);
    c.b.add('prop', box(21.2, 0.6, 14.0, wx(0, -4), gy + 5.35, wz(0, -4), 0x1e3a8a, ws.yaw), ch);
    c.b.add('propMetal', box(5.2, 3.6, 0.28, wx(-4.4, 2.6), gy + 0.05, wz(-4.4, 2.6), 0x334155, ws.yaw), ch);
    c.b.add('propMetal', box(5.2, 3.6, 0.28, wx(4.4, 2.6), gy + 0.05, wz(4.4, 2.6), 0x334155, ws.yaw), ch);
    // Red/blue emergency roof beacons + tall comms mast
    c.b.add('emit', box(2.4, 0.42, 0.42, wx(-4.4, 2.6), gy + 5.7, wz(-4.4, 2.6), 0xef4444, ws.yaw), ch);
    c.b.add('emit', box(2.4, 0.42, 0.42, wx(4.4, 2.6), gy + 5.7, wz(4.4, 2.6), 0x3b82f6, ws.yaw), ch);
    c.b.add('propMetal', cyl(0.10, 0.26, 15.0, wx(8.5, -8.5), gy + 5.2, wz(8.5, -8.5), 0x94a3b8, 6), ch);
    c.world.addBox(ws.x - 10.5, ws.x + 10.5, ws.z - 11.0, ws.z + 3.0, gy + 6.0, 'waystation_ems', gy);
  } else {
    // Roadside Orchard Farmstand: timber cabin + striped canopy + fruit crates
    c.b.add('woodSiding', box(14, 3.9, 8.5, wx(0, -4), gy + 0.05, wz(0, -4), 0x9c6f44, ws.yaw), ch);
    c.b.add('prop', box(15.6, 0.55, 10.4, wx(0, -4), gy + 3.95, wz(0, -4), 0xb91c1c, ws.yaw), ch);
    c.b.add('wood', box(12.2, 0.95, 1.6, wx(0, 1.4), gy + 0.05, wz(0, 1.4), 0x7c5432, ws.yaw), ch);
    c.b.add('prop', box(2.0, 0.65, 1.1, wx(-3.5, 1.4), gy + 1.0, wz(-3.5, 1.4), 0xf97316, ws.yaw), ch);
    c.b.add('prop', box(2.0, 0.65, 1.1, wx(0, 1.4), gy + 1.0, wz(0, 1.4), 0x84cc16, ws.yaw), ch);
    c.b.add('prop', box(2.0, 0.65, 1.1, wx(3.5, 1.4), gy + 1.0, wz(3.5, 1.4), 0xef4444, ws.yaw), ch);
    c.world.addBox(ws.x - 7.5, ws.x + 7.5, ws.z - 8.5, ws.z + 1.8, gy + 4.6, 'waystation_farm', gy);
  }

  c.mapRects.push({
    x0: ws.x - 16,
    z0: ws.z - 14,
    x1: ws.x + 16,
    z1: ws.z + 14,
    c: ws.kind === 'ems_outpost' ? '#2563eb' : ws.kind === 'rest_plaza' ? '#14b8a6' : '#f59e0b',
  });
}

/** Builds all outer Regional Hospitals and Intercity Highway Waystations across the 15-mile world. */
export function buildIntercityFacilities(c: BCtx) {
  for (const h of INTERCITY_HOSPITALS) {
    if (h.isDowntown) continue; // Downtown hospital is already constructed on its dedicated block
    addRegionalHospital(c, h);
  }
  for (const ws of INTERCITY_WAYSTATIONS) {
    addWaystation(c, ws);
  }
}
