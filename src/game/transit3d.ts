// 3D Builders & Live Animated Fleet for GTA STIX Public Transportation:
// - Green-Dome & Glass-Building GTA STIX Bus Headquarters
// - Modern Glass Bus Stops across all 3 cities & 4 small towns
// - Elevated SkyTrain Viaduct Rail Lines, Covered Stations & Articulated 4-Car Trains
// - Coastal Sightseeing Tour Boat Piers & Animated Double-Deck Tour Boats
import * as THREE from 'three';
import { BUS_HQ_POS, OCEAN_WATER_Y, terrainHeightAt } from './config';
import { box, cone, cyl, flat, sph } from './geo';
import { BCtx, addTree } from './buildings';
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

/**
 * Builds the iconic GTA STIX Metro Transit Bus Headquarters at block (114, 114):
 * Modern curtain-wall glass building crowned by a translucent emerald-green ribbed glass dome,
 * covered 4-bay bus boarding apron, illuminated transit frieze, and landscaped plaza.
 */
export function buildBusHeadquarters(c: BCtx, cx: number = BUS_HQ_POS.x, cz: number = BUS_HQ_POS.z) {
  const ch = c.chunk(cx, cz);
  const y0 = 0.16;
  c.places.bus_hq = { x: cx, z: cz - 50 };
  c.mapRects.push({ x0: cx - 44, z0: cz - 44, x1: cx + 44, z1: cz + 44, c: '#10b981' });

  // Landscaped Transit Plaza & Bus Drive-Through Apron on North/West frontage
  c.b.add('g_sidewalk', flat(cx - 46, cz - 46, cx + 46, cz + 46, y0 + 0.02, (px, pz) => [px / 4, pz / 4]), ch);
  c.b.add('g_asph', flat(cx - 42, cz - 43, cx + 42, cz - 23, y0 + 0.04, (px, pz) => [px / 6, pz / 6]), ch);
  // Crisp white bus bay lane markings
  for (let i = -3; i <= 3; i++) {
    c.b.add('prop', box(0.22, 0.03, 14, cx + i * 11, y0 + 0.05, cz - 33, 0xe8edf2), ch);
  }

  // ---- MAIN MODERN GLASS BUILDING BODY (Curtain-Wall Wings + Central Circular Rotunda) ----
  const bZ = cz + 8;
  // Architectural granite/concrete podium plinth
  c.b.add('conc', box(68, 1.4, 44, cx, y0, bZ, 0xc8cfd6), ch);

  // Left & Right 4-Story Sleek Curtain-Wall Glass Wings (modern blue-green architectural glass + brushed steel mullions)
  for (const side of [-1, 1]) {
    const wx = cx + side * 22;
    c.b.add('f_glass', box(22, 16.5, 34, wx, y0 + 1.4, bZ, 0xc4e2e8), ch);
    c.b.add('glass', box(22.4, 15.6, 34.4, wx, y0 + 1.8, bZ, 0x7fd4c4), ch);
    // Horizontal brushed-silver architectural spandrel bands & vertical steel mullions
    for (let fl = 0; fl <= 4; fl++) {
      c.b.add('propMetal', box(23.1, 0.45, 35.1, wx, y0 + 1.4 + fl * 4.1, bZ, 0xd4dce2), ch);
    }
    for (let mx = -9; mx <= 9; mx += 4.5) {
      c.b.add('propMetal', box(0.26, 16.6, 35.2, wx + mx, y0 + 1.4, bZ, 0x9aa7b2), ch);
    }
    // Roof parapet + emerald accent trim strip
    c.b.add('propMetal', box(23.4, 0.7, 35.4, wx, y0 + 17.9, bZ, 0x10b981), ch);
    c.world.addBox(wx - 11.4, wx + 11.4, bZ - 17.4, bZ + 17.4, y0 + 18.8);
  }

  // Central Circular Glass Rotunda Drum (supports the iconic Emerald Green Dome!)
  const drumR = 19.2;
  const drumH = 24.0;
  c.b.add('f_glass', cyl(drumR, drumR + 0.4, drumH, cx, y0 + 1.4, bZ, 0xd8f0ea, 24), ch);
  // Outer structural steel colonnade ribs around the glass drum
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = cx + Math.cos(a) * (drumR + 0.35);
    const rz = bZ + Math.sin(a) * (drumR + 0.35);
    c.b.add('propMetal', box(0.48, drumH + 0.4, 0.78, rx, y0 + 1.4, rz, 0xdce4ea, -a), ch);
  }
  // Upper silver compression ring + emerald glowing collar band beneath the dome
  c.b.add('propMetal', cyl(drumR + 1.2, drumR + 1.2, 1.2, cx, y0 + 1.4 + drumH, bZ, 0xdbe3e8, 24), ch);
  c.b.add('emit', cyl(drumR + 0.9, drumR + 0.9, 0.65, cx, y0 + 2.6 + drumH, bZ, 0x34d399, 24), ch);

  // ---- ICONIC EMERALD GREEN GLASS ARCHITECTURAL DOME ----
  const domeBaseY = y0 + 3.0 + drumH;
  const domeR = 20.4;
  // Translucent emerald-green dome shell (renders with dedicated physical emerald glass material!)
  c.b.add('greenDome', sph(domeR, cx, domeBaseY, bZ, 0x10b981, 1, 0.94, 1, 24), ch);
  // Warm sunlit golden inner atrium core glowing subtly inside the green glass dome
  c.b.add('emit', sph(domeR * 0.48, cx, domeBaseY + 1.5, bZ, 0xfef08a, 1, 0.72, 1, 14), ch);
  // Sleek concentric architectural silver rings hugging the curved emerald glass dome cleanly
  for (const phi of [0.28, 0.62, 0.96]) {
    const rr = Math.cos(phi) * (domeR + 0.14);
    const yy = domeBaseY + Math.sin(phi) * (domeR * 0.94);
    c.b.add('propMetal', cyl(rr, rr + 0.24, 0.42, cx, yy, bZ, 0xe5edf2, 24), ch);
  }
  // Rooftop Glass Lantern Cupola + Emerald Spire crowning the dome
  const lanternY = domeBaseY + domeR * 0.92;
  c.b.add('propMetal', cyl(3.8, 4.5, 0.75, cx, lanternY, bZ, 0xdbe4ea, 16), ch);
  c.b.add('greenDome', cyl(3.1, 3.1, 3.8, cx, lanternY + 0.75, bZ, 0x34d399, 14), ch);
  c.b.add('emit', cyl(2.0, 2.0, 2.9, cx, lanternY + 1.1, bZ, 0xa7f3d0, 12), ch);
  c.b.add('propMetal', cone(3.5, 3.0, cx, lanternY + 4.55, bZ, 0x059669, 14), ch);
  c.b.add('propMetal', cyl(0.18, 0.36, 9.2, cx, lanternY + 7.2, bZ, 0xe2e8f0, 8), ch);
  c.b.add('emit', sph(0.62, cx, lanternY + 16.6, bZ, 0x34d399, 1, 1, 1, 8), ch);
  c.world.addCircle(cx, bZ, drumR + 0.6, lanternY + 6, 'bus_hq_rotunda');

  // Grand Cantilevered Glass Arrival Canopy & Illuminated Transit HQ Frieze (North Facade)
  const canopyZ = bZ - 21;
  c.b.add('propMetal', box(32, 0.48, 9.5, cx, y0 + 5.6, canopyZ, 0xd4dde4), ch);
  c.b.add('greenDome', box(30, 0.22, 8.5, cx, y0 + 5.9, canopyZ, 0x10b981), ch);
  c.b.add('emit', box(24, 0.78, 0.22, cx, y0 + 6.2, canopyZ - 4.75, 0x6ee7b7), ch);
  for (const sx of [-13, -4.5, 4.5, 13]) {
    c.b.add('propMetal', cyl(0.22, 0.26, 5.6, cx + sx, y0, canopyZ - 3.6, 0xb8c4cc, 8), ch);
  }
  // Covered 4-Bay Bus Boarding Canopies along the north apron
  for (const bx of [-27, -9, 9, 27]) {
    const bayX = cx + bx;
    const bayZ = cz - 42;
    c.b.add('propMetal', box(12, 0.28, 3.6, bayX, y0 + 3.6, bayZ, 0x0f766e), ch);
    c.b.add('glass', box(11.4, 0.12, 3.2, bayX, y0 + 3.85, bayZ, 0x5eead4), ch);
    c.b.add('propMetal', cyl(0.14, 0.16, 3.6, bayX - 4.8, y0, bayZ, 0x334155, 8), ch);
    c.b.add('propMetal', cyl(0.14, 0.16, 3.6, bayX + 4.8, y0, bayZ, 0x334155, 8), ch);
    c.b.add('wood', box(3.4, 0.45, 0.65, bayX, y0 + 0.1, bayZ + 0.3, 0x8d633b), ch);
  }

  // Landscaped corner trees framing the Glass & Green-Dome Bus HQ
  for (const [tx, tz] of [[-38, 34], [38, 34], [-38, -14], [38, -14]] as [number, number][]) {
    addTree(c, cx + tx, cz + tz, 2, 1.05);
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

    // Ground concrete pad
    c.b.add('conc', box(5.4, 0.16, 2.8, stop.x, y0 - 0.04, stop.z, 0xb8bec4, yaw), ch);
    // Charcoal steel shelter posts + cantilevered emerald-trimmed glass roof
    for (const sx of [-2.1, 2.1]) {
      const px = stop.x + rx * sx - fx * 0.72;
      const pz = stop.z + rz * sx - fz * 0.72;
      c.b.add('propMetal', box(0.14, 2.85, 0.14, px, y0 + 0.08, pz, 0x1e293b, yaw), ch);
    }
    c.b.add('propMetal', box(4.8, 0.14, 2.1, stop.x - fx * 0.05, y0 + 2.85, stop.z - fz * 0.05, 0x059669, yaw), ch);
    c.b.add('glass', box(4.4, 0.08, 1.85, stop.x - fx * 0.05, y0 + 2.98, stop.z - fz * 0.05, 0x6ee7b7, yaw), ch);
    // Tinted glass rear wind-screen + timber passenger bench
    c.b.add('glass', box(4.1, 2.1, 0.08, stop.x - fx * 0.74, y0 + 0.45, stop.z - fz * 0.74, 0x7bc2d4, yaw), ch);
    c.b.add('wood', box(3.0, 0.12, 0.52, stop.x - fx * 0.36, y0 + 0.56, stop.z - fz * 0.36, 0x8b6038, yaw), ch);
    // Glowing emerald Bus Stop Totem & Ticket Kiosk beside the shelter
    const kx = stop.x + rx * 2.85;
    const kz = stop.z + rz * 2.85;
    c.b.add('propMetal', box(0.62, 2.95, 0.36, kx, y0 + 0.08, kz, 0x0f172a, yaw), ch);
    c.b.add('emit', box(0.54, 0.62, 0.40, kx, y0 + 2.25, kz, 0x34d399, yaw), ch);
    c.b.add('emit', box(0.46, 0.78, 0.38, kx, y0 + 1.15, kz, 0xfef08a, yaw), ch);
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

        // Concrete viaduct box girder + side safety parapets + color line trim
        c.b.add('conc', box(5.4, 1.15, spanLen + 0.8, mx, deckY - 1.15, mz, 0xbec5cc, yaw), ch);
        c.b.add('prop', box(0.28, 0.78, spanLen + 0.6, mx + Math.cos(yaw) * 2.55, deckY, mz - Math.sin(yaw) * 2.55, 0x9aa3ad, yaw), ch);
        c.b.add('prop', box(0.28, 0.78, spanLen + 0.6, mx - Math.cos(yaw) * 2.55, deckY, mz + Math.sin(yaw) * 2.55, 0x9aa3ad, yaw), ch);
        c.b.add('prop', box(5.6, 0.24, spanLen + 0.6, mx, deckY - 0.55, mz, accent, yaw), ch);

        // Twin metallic steel rails running cleanly atop the deck
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        c.b.add('propMetal', box(0.16, 0.18, spanLen + 0.5, mx + rx * 0.92, deckY + 0.08, mz + rz * 0.92, 0xcad2da, yaw), ch);
        c.b.add('propMetal', box(0.16, 0.18, spanLen + 0.5, mx - rx * 0.92, deckY + 0.08, mz - rz * 0.92, 0xcad2da, yaw), ch);

        // Timber railway sleepers (crossties) spaced along the span
        const tieCount = Math.max(2, Math.floor(spanLen / 4.2));
        for (let k = 0; k < tieCount; k++) {
          const tt = t0 + ((k + 0.5) / tieCount) * (t1 - t0);
          const tx = a.x + (b.x - a.x) * tt;
          const tz = a.z + (b.z - a.z) * tt;
          c.b.add('wood', box(2.8, 0.12, 0.42, tx, deckY + 0.01, tz, 0x5c422a, yaw), ch);
        }

        // Grounded concrete T-pier column at segment start (anchored 3m into terrain so it never floats!)
        const px = a.x + (b.x - a.x) * t0;
        const pz = a.z + (b.z - a.z) * t0;
        const pgy = Math.max(0, terrainHeightAt(px, pz));
        const pDeckY = pgy + line.trackClearanceY;
        const pH = pDeckY - (pgy - 3.0);
        const pCh = c.chunk(px, pz);
        c.b.add('conc', box(1.8, pH, 1.8, px, pgy - 3.0, pz, 0xaab2ba, yaw), pCh);
        c.b.add('conc', box(4.8, 0.9, 2.2, px, pDeckY - 1.9, pz, 0xb8c0c8, yaw), pCh);
      }
    }
  }

  // 2. Covered Elevated Train Stations + Ground-Level Ticket Booths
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
    c.b.add('conc', box(6.8, 1.1, 44, px, py - 0.6, pz, 0xd4dbe2, st.yaw), ch);
    c.b.add('prop', box(0.45, 0.08, 43.5, px - rx * st.platformSide * 3.1, py + 0.52, pz - rz * st.platformSide * 3.1, 0xfacc15, st.yaw), ch);
    // Support columns under platform
    for (const dz of [-16, 0, 16]) {
      const colX = px + Math.sin(st.yaw) * dz;
      const colZ = pz + Math.cos(st.yaw) * dz;
      c.b.add('conc', box(1.6, line.trackClearanceY + 2, 1.6, colX, gy - 2, colZ, 0x9fa8b2, st.yaw), ch);
    }
    // Modern arched steel & glass canopy over the station platform
    c.b.add('propMetal', box(7.6, 0.38, 42, px, py + 5.2, pz, line.hexColor, st.yaw), ch);
    c.b.add('glass', box(6.8, 0.14, 40, px, py + 5.55, pz, 0x93c5fd, st.yaw), ch);
    c.b.add('emit', box(0.35, 0.35, 34, px, py + 4.9, pz, 0xfef3c7, st.yaw), ch);
    for (const dz of [-18, -6, 6, 18]) {
      const colX = px + Math.sin(st.yaw) * dz;
      const colZ = pz + Math.cos(st.yaw) * dz;
      c.b.add('propMetal', cyl(0.18, 0.22, 4.8, colX, py + 0.5, colZ, 0x334155, 8), ch);
    }
    // Ground-level Rail Ticketing Concourse & Glass Entry Pavilion
    const gx = px + rx * st.platformSide * 6.5;
    const gz = pz + rz * st.platformSide * 6.5;
    c.b.add('brickWall', box(12, 4.6, 10, gx, gy, gz, 0xd4a488, st.yaw), ch);
    c.b.add('glass', box(12.2, 2.4, 8.2, gx, gy + 0.9, gz, 0x38bdf8, st.yaw), ch);
    c.b.add('propMetal', box(13.2, 0.55, 11.2, gx, gy + 4.6, gz, line.hexColor, st.yaw), ch);
    c.b.add('emit', box(9.5, 0.62, 0.22, gx + rx * st.platformSide * 6.1, gy + 3.8, gz + rz * st.platformSide * 6.1, 0xfef08a, st.yaw), ch);
    c.world.addBox(gx - 6.2, gx + 6.2, gz - 5.2, gz + 5.2, gy + 5.2, 'train_station_booth');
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
    c.b.add('wood', box(9.5, 0.48, pierLen, psPier.x, 0.72, midZ, 0x8f6740), ch);
    // Timber railing posts & pilings
    for (let z = pierStartZ; z <= pierEndZ; z += 14) {
      for (const sx of [-4.2, 4.2]) {
        c.b.add('wood', cyl(0.24, 0.28, 4.4, psPier.x + sx, -2.8, z, 0x563c24, 8), ch);
        c.b.add('wood', box(0.18, 1.05, 0.18, psPier.x + sx, 1.18, z, 0x765232), ch);
      }
    }
    c.b.add('wood', box(0.16, 0.12, pierLen, psPier.x - 4.2, 2.15, midZ, 0x8d633b), ch);
    c.b.add('wood', box(0.16, 0.12, pierLen, psPier.x + 4.2, 2.15, midZ, 0x8d633b), ch);
    c.mapRects.push({ x0: psPier.x - 6, z0: pierStartZ, x1: psPier.x + 6, z1: pierEndZ, c: '#8f6740' });
  }

  // Nautical Wood-Clad Tour Boat Ticketing Kiosks at every pier
  for (const pier of TOUR_BOAT_PIERS) {
    const ch = c.chunk(pier.x, pier.z);
    const gy = pier.id === 'pier_ocean_beach' ? 0.52 : pier.id === 'pier_port_stix' ? 1.18 : Math.max(0.45, terrainHeightAt(pier.x, pier.z) + 0.5);
    c.places[pier.id] = { x: pier.x, z: pier.z };
    const bx = pier.x + 2.8;
    const bz = pier.z - 6;
    c.b.add('woodSiding', box(3.8, 3.1, 3.2, bx, gy, bz, 0xe8dfd0), ch);
    c.b.add('prop', box(4.4, 0.35, 3.8, bx, gy + 3.1, bz, 0x0284c7), ch);
    c.b.add('emit', box(3.0, 0.52, 0.14, bx, gy + 2.35, bz + 1.65, 0x67e8f9), ch);
    c.b.add('prop', cyl(0.55, 0.55, 0.16, bx - 1.96, gy + 1.5, bz, 0xf97316, 12), ch);
    c.world.addBox(bx - 2.0, bx + 2.0, bz - 1.7, bz + 1.7, gy + 3.5, 'tour_boat_booth');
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

function createBusMesh(accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.42, metalness: 0.12 });
  const liveryMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.38, metalness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x162b3a, roughness: 0.14, metalness: 0.25, clearcoat: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.82 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });

  // Lower chassis + upper coach cabin
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.15, 11.8), liveryMat);
  lower.position.y = 1.05;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.65, 11.7), bodyMat);
  upper.position.y = 2.42;
  g.add(upper);

  // Panoramic dark tinted passenger windows + front windshield
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.15, 10.6), glassMat);
  sideWin.position.y = 2.42;
  g.add(sideWin);
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.38, 0.14), glassMat);
  frontWin.position.set(0, 2.28, 5.84);
  g.add(frontWin);

  // Illuminated LED destination header bar
  const led = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 0.16), ledMat);
  led.position.set(0, 3.06, 5.85);
  g.add(led);

  // Roof AC pod + green dome transit badge stripe
  const ac = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 4.4), bodyMat);
  ac.position.set(0, 3.4, -0.4);
  g.add(ac);

  // Headlights & Taillights
  for (const sx of [-0.95, 0.95]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), headMat);
    hl.position.set(sx, 0.92, 5.92);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.1), tailMat);
    tl.position.set(sx, 1.02, -5.92);
    g.add(tl);
  }

  // 4 Heavy Transit Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.24, 3.6], [1.24, 3.6], [-1.24, -3.5], [1.24, -3.5]]) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.52, wz);
    g.add(w);
  }
  return g;
}

function createTrainCarMesh(accentHex: number, isLead: boolean): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.32, metalness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.36, metalness: 0.24 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1e3a52, emissive: 0xffd28a, emissiveIntensity: 0.38, roughness: 0.18, metalness: 0.22 });
  const bogieMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.78 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false });

  // Main sleek coach fuselage
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.05, 3.25, 14.8), hullMat);
  body.position.y = 2.25;
  g.add(body);

  // Bold transit line livery stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.11, 0.58, 14.9), stripeMat);
  stripe.position.y = 1.48;
  g.add(stripe);

  // Glowing side windows band
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.12, 1.05, 13.4), winMat);
  win.position.y = 2.55;
  g.add(win);

  // Roof HVAC shroud
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 12.2), bogieMat);
  roof.position.y = 4.02;
  g.add(roof);

  // Twin bogie trucks
  for (const bz of [-4.6, 4.6]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 2.8), bogieMat);
    bogie.position.set(0, 0.42, bz);
    g.add(bogie);
  }

  if (isLead) {
    // Aerodynamic sloped front cab + twin bright train headlights
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.6, 2.2), stripeMat);
    nose.position.set(0, 1.95, 7.9);
    g.add(nose);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.15, 0.4), winMat);
    cabGlass.position.set(0, 2.65, 8.95);
    g.add(cabGlass);
    for (const sx of [-0.88, 0.88]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.16), headMat);
      hl.position.set(sx, 1.35, 9.04);
      g.add(hl);
    }
  }
  return g;
}

function createTourBoatMesh(accentHex: number): { boat: THREE.Group; wake: THREE.Mesh } {
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x0f2b46, roughness: 0.38, metalness: 0.18 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08 });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x9b6d3f, roughness: 0.72, metalness: 0.02 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.56 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1c4b66, roughness: 0.12, metalness: 0.2, clearcoat: 0.4, transparent: true, opacity: 0.78 });
  const lifeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const navGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e, toneMapped: false });
  const navRed = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });

  // Sculpted Navy Hull + Pointed Bow Prow
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.55, 12.8), hullMat);
  hull.position.set(0, 0.42, -0.6);
  boat.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(3.45, 4.4, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.0, 1.0, 0.44);
  bow.position.set(0, 0.52, 7.6);
  boat.add(bow);

  // Crisp White Upper Gunwale & Teak Main Deck
  const sheer = new THREE.Mesh(new THREE.BoxGeometry(5.16, 0.45, 13.0), whiteMat);
  sheer.position.set(0, 1.32, -0.5);
  boat.add(sheer);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.14, 13.6), teakMat);
  deck.position.set(0, 1.58, 0.0);
  boat.add(deck);

  // Lower Glass-Enclosed Sightseeing Salon
  const salon = new THREE.Mesh(new THREE.BoxGeometry(4.1, 2.05, 8.2), whiteMat);
  salon.position.set(0, 2.65, -0.8);
  boat.add(salon);
  const salonWin = new THREE.Mesh(new THREE.BoxGeometry(4.22, 1.32, 7.4), glassMat);
  salonWin.position.set(0, 2.75, -0.8);
  boat.add(salonWin);

  // Upper Teak Observation Viewing Deck + Passenger Benches
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.16, 9.2), teakMat);
  upperDeck.position.set(0, 3.74, -0.9);
  boat.add(upperDeck);
  for (const bz of [-3.4, -1.6, 0.2]) {
    for (const sx of [-1.25, 1.25]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.55), whiteMat);
      bench.position.set(sx, 4.02, bz);
      boat.add(bench);
    }
  }

  // Shaded Open-Air Sightseeing Canopy & Supports
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 7.8), canopyMat);
  canopy.position.set(0, 5.75, -1.3);
  boat.add(canopy);
  for (const [px, pz] of [[-1.95, -4.8], [1.95, -4.8], [-1.95, 2.2], [1.95, 2.2]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 6), whiteMat);
    post.position.set(px, 4.75, pz);
    boat.add(post);
  }

  // Captain's Wheelhouse Forward on Upper Deck + Mast & Port/Starboard Nav Lights
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 2.4), whiteMat);
  bridge.position.set(0, 4.55, 2.9);
  boat.add(bridge);
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.85, 2.0), glassMat);
  bridgeWin.position.set(0, 4.78, 3.05);
  boat.add(bridgeWin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.4, 6), whiteMat);
  mast.position.set(0, 6.45, 2.8);
  boat.add(mast);
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), navRed);
  portLight.position.set(-1.38, 5.2, 3.4);
  boat.add(portLight);
  const starLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), navGreen);
  starLight.position.set(1.38, 5.2, 3.4);
  boat.add(starLight);

  // Orange Life Rings mounted on sides
  for (const sx of [-2.12, 2.12]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 8, 12), lifeMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx, 2.2, 2.2);
    boat.add(ring);
  }

  // Trailing White Water Wake V-Foam
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xe6f8ff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeGeo = new THREE.PlaneGeometry(6.8, 18);
  wakeGeo.rotateX(-Math.PI / 2);
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.set(0, 0.18, -14.5);
  boat.add(wake);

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
    return { x: unit.x, y: unit.y + 3.45, z: unit.z, yaw: unit.yaw };
  }
}
