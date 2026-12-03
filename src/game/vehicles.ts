// Procedural vehicle & aircraft models: extruded side-profiles, composite aircraft, clearcoat PBR, wheels, lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, finish, sph } from './geo';
import type { AircraftSpec } from './physics';
import { makeGlow, makeVehicleShadow } from './textures';
import {
  cloneAircraftGlb,
  cloneCarGlb,
  cloneCarWheelGlb,
  desiredAircraftGlbSource,
  desiredCarGlbSource,
  isCarWheelGlbLoaded,
  isGlbWorldMode,
  repaintGlbRoot,
} from './glbAssets';
import { microtextures } from './microtextures';
import { SWAT_VAN_PAINT } from './policeUnits';

export type VehicleType =
  | 'sedan' | 'sports' | 'suv' | 'pickup' | 'taxi' | 'police' | 'van'
  | 'ebike' | 'motorcycle' | 'cruiser_moto'
  | 'prop_plane' | 'jet' | 'seaplane' | 'jumbo_jet';

export interface VehicleSpec {
  name: string;
  L: number;
  W: number;
  wheelR: number;
  wheelBase: number;
  maxSpeed: number;
  accel: number;
  grip: number;
  mass: number;
  hp: number;
  steer: number;
  seat: [number, number, number];
  radius: number;
  isAircraft?: boolean;
  isTwoWheeler?: boolean;
  flight?: AircraftSpec;
}

export const SPECS: Record<VehicleType, VehicleSpec> = {
  sedan: { name: 'Orion LX', L: 4.7, W: 1.85, wheelR: 0.34, wheelBase: 2.8, maxSpeed: 42, accel: 11.5, grip: 7, mass: 1400, hp: 100, steer: 0.56, seat: [0.42, 0.7, 0.2], radius: 0.95 },
  sports: { name: 'Vortex GT', L: 4.5, W: 1.92, wheelR: 0.35, wheelBase: 2.7, maxSpeed: 64, accel: 18, grip: 9, mass: 1300, hp: 90, steer: 0.55, seat: [0.42, 0.6, 0.15], radius: 0.97 },
  suv: { name: 'Titan SUV', L: 4.8, W: 1.96, wheelR: 0.4, wheelBase: 2.9, maxSpeed: 39, accel: 10, grip: 6.5, mass: 2100, hp: 150, steer: 0.5, seat: [0.45, 0.98, 0.2], radius: 1.0 },
  pickup: { name: 'Bison Pickup', L: 5.4, W: 2.0, wheelR: 0.41, wheelBase: 3.3, maxSpeed: 37, accel: 9.5, grip: 6, mass: 2200, hp: 150, steer: 0.5, seat: [0.46, 0.98, 0.5], radius: 1.02 },
  taxi: { name: 'Metro Cab', L: 4.7, W: 1.85, wheelR: 0.34, wheelBase: 2.8, maxSpeed: 39, accel: 11, grip: 7, mass: 1450, hp: 110, steer: 0.56, seat: [0.42, 0.7, 0.2], radius: 0.95 },
  police: { name: 'Patrol Cruiser', L: 4.8, W: 1.9, wheelR: 0.35, wheelBase: 2.85, maxSpeed: 50, accel: 14.5, grip: 8, mass: 1700, hp: 140, steer: 0.55, seat: [0.42, 0.7, 0.2], radius: 0.96 },
  van: { name: 'Hauler Van', L: 5.2, W: 2.0, wheelR: 0.38, wheelBase: 3.2, maxSpeed: 33, accel: 8, grip: 5.5, mass: 2800, hp: 170, steer: 0.5, seat: [0.46, 1.2, 1.5], radius: 1.02 },
  ebike: { name: 'Volt City E-Bike', L: 1.92, W: 0.72, wheelR: 0.34, wheelBase: 1.24, maxSpeed: 24.5, accel: 14.5, grip: 9.4, mass: 115, hp: 58, steer: 0.66, seat: [0, 0.96, -0.14], radius: 0.48, isTwoWheeler: true },
  cruiser_moto: { name: 'Leonida Iron Cruiser', L: 2.34, W: 0.86, wheelR: 0.33, wheelBase: 1.56, maxSpeed: 54, accel: 19.5, grip: 9.6, mass: 280, hp: 78, steer: 0.62, seat: [0, 0.82, -0.22], radius: 0.54, isTwoWheeler: true },
  motorcycle: { name: 'Apex RR-1000 Superbike', L: 2.18, W: 0.82, wheelR: 0.33, wheelBase: 1.44, maxSpeed: 74, accel: 26.0, grip: 10.6, mass: 215, hp: 72, steer: 0.64, seat: [0, 0.86, -0.18], radius: 0.52, isTwoWheeler: true },
  prop_plane: {
    name: 'Dodo Classic', L: 8.6, W: 11.4, wheelR: 0.36, wheelBase: 3.4, maxSpeed: 76, accel: 22, grip: 5, mass: 1650, hp: 140, steer: 0.45, seat: [0, 1.25, 0.4], radius: 2.4,
    isAircraft: true,
    flight: {
      maxThrust: 26, maxSpeed: 76, takeoffSpeed: 22, stallSpeed: 15, liftCoeff: 1.05, dragCoeff: 0.0042,
      pitchRate: 1.35, rollRate: 1.9, yawRate: 0.85, ceilingY: 780, gearHeight: 0.0,
    },
  },
  jet: {
    name: 'Viper Strike Jet', L: 11.8, W: 9.8, wheelR: 0.34, wheelBase: 4.6, maxSpeed: 138, accel: 46, grip: 6, mass: 4800, hp: 220, steer: 0.42, seat: [0, 1.35, 1.6], radius: 2.6,
    isAircraft: true,
    flight: {
      maxThrust: 54, maxSpeed: 138, takeoffSpeed: 30, stallSpeed: 20, liftCoeff: 1.08, dragCoeff: 0.0026,
      pitchRate: 1.85, rollRate: 2.75, yawRate: 1.05, ceilingY: 1250, gearHeight: 0.0,
    },
  },
  seaplane: {
    name: 'Keys Seaplane', L: 9.0, W: 11.8, wheelR: 0.35, wheelBase: 3.6, maxSpeed: 72, accel: 21, grip: 4.5, mass: 1850, hp: 150, steer: 0.45, seat: [0, 1.55, 0.35], radius: 2.5,
    isAircraft: true,
    flight: {
      maxThrust: 25, maxSpeed: 72, takeoffSpeed: 21, stallSpeed: 14, liftCoeff: 1.08, dragCoeff: 0.0044,
      pitchRate: 1.3, rollRate: 1.75, yawRate: 0.9, ceilingY: 740, gearHeight: 0.0,
    },
  },
  jumbo_jet: {
    name: 'San Nova 747 Jumbo', L: 34.0, W: 36.0, wheelR: 0.62, wheelBase: 14.5, maxSpeed: 128, accel: 34, grip: 5.5, mass: 185000, hp: 520, steer: 0.34, seat: [0, 4.9, 12.2], radius: 4.8,
    isAircraft: true,
    flight: {
      maxThrust: 44, maxSpeed: 128, takeoffSpeed: 34, stallSpeed: 23, liftCoeff: 1.12, dragCoeff: 0.0029,
      pitchRate: 1.05, rollRate: 1.25, yawRate: 0.65, ceilingY: 1100, gearHeight: 0.0,
    },
  },
};

interface Prof { lower: number[][]; lr: number[]; cabin: number[][]; cr: number[]; cw: number; roof: [number, number, number]; }
const PROF: Record<string, Prof> = {
  sedan: {
    lower: [[0, 0.38], [0, 0.82], [0.35, 0.99], [3.5, 0.99], [4.45, 0.88], [4.7, 0.72], [4.7, 0.38]], lr: [0.1, 0.2, 0.25, 0.5, 0.3, 0.15, 0.1],
    cabin: [[1.05, 0.96], [1.6, 1.46], [2.95, 1.46], [3.65, 0.96]], cr: [0.03, 0.35, 0.35, 0.03], cw: 0.9, roof: [1.6, 2.95, 1.46],
  },
  sports: {
    lower: [[0, 0.36], [0, 0.7], [0.4, 0.92], [3.0, 0.92], [4.1, 0.78], [4.5, 0.58], [4.5, 0.36]], lr: [0.1, 0.25, 0.3, 0.6, 0.4, 0.2, 0.1],
    cabin: [[1.1, 0.9], [1.85, 1.27], [2.85, 1.27], [3.45, 0.9]], cr: [0.03, 0.3, 0.3, 0.03], cw: 0.88, roof: [1.85, 2.85, 1.27],
  },
  suv: {
    lower: [[0, 0.45], [0, 1.05], [0.2, 1.12], [3.7, 1.1], [4.6, 0.98], [4.8, 0.8], [4.8, 0.45]], lr: [0.1, 0.15, 0.2, 0.4, 0.3, 0.2, 0.1],
    cabin: [[0.3, 1.1], [0.45, 1.8], [3.0, 1.8], [3.85, 1.1]], cr: [0.05, 0.2, 0.35, 0.05], cw: 0.92, roof: [0.45, 3.0, 1.8],
  },
  pickup: {
    lower: [[0, 0.45], [0, 1.08], [2.4, 1.08], [3.9, 1.08], [5.2, 0.98], [5.4, 0.8], [5.4, 0.45]], lr: [0.1, 0.1, 0.05, 0.1, 0.3, 0.2, 0.1],
    cabin: [[2.45, 1.06], [2.6, 1.8], [3.35, 1.8], [3.98, 1.06]], cr: [0.03, 0.2, 0.2, 0.03], cw: 0.92, roof: [2.6, 3.35, 1.8],
  },
  van: {
    lower: [[0, 0.42], [0, 2.15], [3.9, 2.15], [4.9, 1.45], [5.2, 1.0], [5.2, 0.42]], lr: [0.1, 0.25, 0.45, 0.3, 0.15, 0.1],
    cabin: [[3.75, 1.5], [3.9, 2.05], [4.55, 1.68], [4.85, 1.5]], cr: [0.03, 0.1, 0.1, 0.03], cw: 1.02, roof: [0, 0, 0],
  },
};
const PMAP: Record<string, string> = { sedan: 'sedan', sports: 'sports', suv: 'suv', pickup: 'pickup', taxi: 'sedan', police: 'sedan', van: 'van' };

function roundedShape(pts: number[][], rad: number[], dx: number): THREE.Shape {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(rad[i] ?? 0.1, la / 2.2, lb / 2.2);
    const pa = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r];
    const pb = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
    if (i === 0) s.moveTo(pa[0] + dx, pa[1]);
    else s.lineTo(pa[0] + dx, pa[1]);
    s.quadraticCurveTo(p[0] + dx, p[1], pb[0] + dx, pb[1]);
  }
  s.closePath();
  return s;
}
function extruded(pts: number[][], rad: number[], L: number, width: number, bevel = 0.09): THREE.BufferGeometry {
  const shape = roundedShape(pts, rad, -L / 2);
  const depth = Math.max(0.05, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 5 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

// shared PBR / Simulated-RTX materials -------------------------------------------------------
let vehicleRtxOn = true;
const paintCache = new Map<number, THREE.MeshPhysicalMaterial>();
export function paintMat(color: number) {
  let m = paintCache.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({
      color,
      vertexColors: true,
      metalness: vehicleRtxOn ? 0.68 : 0.38,
      roughness: vehicleRtxOn ? 0.14 : 0.3,
      clearcoat: vehicleRtxOn ? 1.0 : 0.25,
      clearcoatRoughness: 0.035,
      reflectivity: 1.0,
      envMapIntensity: vehicleRtxOn ? 2.35 : 0.95,
    });
    microtextures.registerVehiclePaint(m);
    paintCache.set(color, m);
  }
  return m;
}
export const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x09131d,
  metalness: 0.95,
  roughness: 0.035,
  clearcoat: 1.0,
  clearcoatRoughness: 0.025,
  envMapIntensity: 2.55,
});
export const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.54, roughness: 0.36, envMapIntensity: 1.15 });
export const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.44, envMapIntensity: 1.1 });
export const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xfff0c0, emissiveIntensity: 0.15, roughness: 0.2 });
export const tailDim = new THREE.MeshStandardMaterial({ color: 0x7a0a0a, emissive: 0xff1010, emissiveIntensity: 0.15, roughness: 0.3 });
export const tailBright = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2.5, roughness: 0.3 });
export const sirenRed = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff0000, emissiveIntensity: 0.1 });
export const sirenBlue = new THREE.MeshStandardMaterial({ color: 0x000055, emissive: 0x1030ff, emissiveIntensity: 0.1 });
export const taxiSignMat = new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xffe9a0, emissiveIntensity: 0.6 });
export const wreckMat = new THREE.MeshStandardMaterial({ color: 0x151515, vertexColors: true, metalness: 0.3, roughness: 0.9 });
export const afterburnerMat = new THREE.MeshBasicMaterial({
  color: 0xff9a30,
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
});

export function setVehicleRtx(enabled: boolean) {
  vehicleRtxOn = enabled;
  for (const m of paintCache.values()) {
    m.metalness = enabled ? 0.66 : 0.36;
    m.clearcoat = enabled ? 1.0 : 0.0;
    m.clearcoatRoughness = enabled ? 0.04 : 0.28;
    m.envMapIntensity = enabled ? 2.15 : 0.85;
    m.roughness = enabled ? 0.15 : 0.32;
    m.needsUpdate = true;
  }
  glassMat.clearcoat = enabled ? 1.0 : 0.0;
  glassMat.roughness = enabled ? 0.04 : 0.18;
  glassMat.envMapIntensity = enabled ? 2.35 : 0.9;
  glassMat.needsUpdate = true;
}

let glowTex: THREE.Texture | null = null;
const beamMat = () => {
  if (!glowTex) glowTex = makeGlow();
  return new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xfff1c8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
};
export const beamMaterial = beamMat();

let vehicleShadowMat: THREE.MeshBasicMaterial | null = null;
function getVehicleShadowMat() {
  if (!vehicleShadowMat) {
    vehicleShadowMat = new THREE.MeshBasicMaterial({
      map: makeVehicleShadow(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
  }
  return vehicleShadowMat;
}

export const PAINTS = [0xc0392b, 0x2c3e8f, 0xe8e8e8, 0x15171a, 0x7f8c8d, 0x27ae60, 0xf39c12, 0x8e44ad, 0x5b6b7a, 0xb03a2e, 0x0e6e8c, 0xd7ccc8];

const wheelGeoCache = new Map<number, THREE.BufferGeometry>();
function wheelGeo(R: number) {
  const k = Math.round(R * 100);
  let g = wheelGeoCache.get(k);
  if (!g) {
    // Realistic beveled rubber tire + dark inner barrel + metallic brake rotor + caliper + split-spoke alloy rim
    const tire = new THREE.CylinderGeometry(R, R, 0.27, 24).rotateZ(Math.PI / 2);
    const sidewall = new THREE.CylinderGeometry(R * 0.92, R * 0.92, 0.285, 22).rotateZ(Math.PI / 2);
    const barrel = new THREE.CylinderGeometry(R * 0.68, R * 0.68, 0.286, 18).rotateZ(Math.PI / 2);
    const rotor = new THREE.CylinderGeometry(R * 0.49, R * 0.49, 0.292, 16).rotateZ(Math.PI / 2);
    const caliper = new THREE.BoxGeometry(0.295, R * 0.24, R * 0.16);
    caliper.translate(0, R * 0.18, R * 0.34);
    const rimLip = new THREE.TorusGeometry(R * 0.65, R * 0.055, 8, 20).rotateY(Math.PI / 2);
    rimLip.translate(0.125, 0, 0);
    const hub = new THREE.CylinderGeometry(R * 0.17, R * 0.17, 0.308, 12).rotateZ(Math.PI / 2);
    const parts = [
      finish(tire, 0x111317),
      finish(sidewall, 0x1a1d22),
      finish(barrel, 0x12151a),
      finish(rotor, 0x8e96a0),
      finish(caliper, 0xb83028),
      finish(rimLip, 0xd8dee6),
      finish(hub, 0x454a52),
    ];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const sp1 = new THREE.BoxGeometry(0.298, R * 0.068, R * 0.62);
      sp1.translate(0, 0, R * 0.31);
      sp1.rotateX(ang + 0.11);
      parts.push(finish(sp1, 0xcad1db));
      const sp2 = new THREE.BoxGeometry(0.298, R * 0.068, R * 0.62);
      sp2.translate(0, 0, R * 0.31);
      sp2.rotateX(ang - 0.11);
      parts.push(finish(sp2, 0xcad1db));
    }
    g = mergeGeometries(parts, false)!;
    wheelGeoCache.set(k, g);
  }
  return g;
}

export interface VehicleModel {
  group: THREE.Group;
  body: THREE.Mesh;
  glass: THREE.Mesh;
  wheels: { pivot: THREE.Group; spin: THREE.Group; front: boolean; mesh?: THREE.Mesh; glbWheel?: THREE.Group | null }[];
  tail: THREE.Mesh;
  beam: THREE.Mesh;
  bar: THREE.Mesh[] | null;
  driver: THREE.Mesh | null;
  parts: THREE.Mesh[];
  dented: boolean;
  paint: number;
  tiltGroup: THREE.Group;
  propeller?: THREE.Group;
  afterburner?: THREE.Mesh;
  glbShell?: THREE.Group | null;
  glbModeUsed?: boolean;
  heroSiteUsed?: boolean;
  glbSource?: string | null;
  integratedWheelsUsed?: boolean;
  vehicleType?: VehicleType;
}

function buildAircraft(type: 'prop_plane' | 'jet' | 'seaplane' | 'jumbo_jet', paint: number): VehicleModel {
  const sp = SPECS[type];
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glassGeo: THREE.BufferGeometry[] = [];
  const white = 0xffffff;
  const dark = 0x1c2026;
  const metal = 0x9aa4b2;
  const isJet = type === 'jet';
  const isSea = type === 'seaplane';
  const isJumbo = type === 'jumbo_jet';
  const paintColor = isJumbo ? 0xf6f8fc : isJet ? 0x3b4450 : isSea ? 0xf5f2e8 : paint;
  const stripeCol = isJumbo ? 0x0b4ea2 : isJet ? 0xd93829 : isSea ? 0x00b4d8 : 0xe63946;

  const cylZ = (r1: number, r2: number, h: number, x: number, y: number, z: number, col: number, seg = 14) =>
    cyl(r1, r2, h, 0, 0, 0, col, seg).rotateX(Math.PI / 2).translate(x, y, z);
  const cylZc = (r1: number, r2: number, h: number, x: number, y: number, z: number, col: number, seg = 16) =>
    cyl(r1, r2, h, 0, -h / 2, 0, col, seg).rotateX(Math.PI / 2).translate(x, y, z);

  let propeller: THREE.Group | undefined;
  let afterburner: THREE.Mesh | undefined;

  if (isJumbo) {
    // Colossal Boeing-747-inspired 4-engine double-deck commercial Jumbo Jet (L: 34m, W: 36m)
    const fy = 3.45;
    const navy = 0x0b3c7a;
    const sky = 0x2596e8;
    const silverBelly = 0xcfd6df;

    // 1. Seamless widebody cylindrical main fuselage + aerodynamic radome nose + tapered tailcone
    // Note: in Three.js after rotateX(+PI/2), cylinder top (r1) is at +Z and bottom (r2) is at -Z!
    body.push(cylZc(2.26, 2.26, 21.4, 0, fy, 0.8, white, 20)); // z: -9.9 .. +11.5
    body.push(cylZc(1.42, 2.26, 3.6, 0, fy - 0.14, 13.3, white, 18)); // z: +11.5 .. +15.1
    body.push(cylZc(0.42, 1.42, 2.0, 0, fy - 0.34, 16.1, 0xe8edf4, 16)); // z: +15.1 .. +17.1
    body.push(sph(0.46, 0, fy - 0.36, 17.05, 0xdfe5ee, 0.96, 0.9, 1.3, 14)); // nose radome
    body.push(cylZc(2.26, 1.12, 6.4, 0, fy + 0.34, -13.1, white, 18)); // z: -9.9 .. -16.3
    body.push(cylZc(1.12, 0.34, 2.6, 0, fy + 0.72, -17.6, 0xd8dfe8, 14)); // z: -16.3 .. -18.9
    trim.push(cylZc(0.26, 0.2, 0.45, 0, fy + 0.76, -19.0, dark, 10)); // APU exhaust

    // 2. Iconic 747 upper-deck cockpit hump & smooth dorsal spine fairing
    body.push(cylZc(1.42, 1.56, 7.6, 0, fy + 1.52, 7.8, white, 16)); // z: +4.0 .. +11.6
    body.push(cylZc(1.56, 0.42, 4.8, 0, fy + 1.42, 1.6, white, 16)); // dorsal fairing z: -0.8 .. +4.0
    body.push(cylZc(0.48, 1.42, 2.4, 0, fy + 1.24, 12.8, white, 14)); // front crown fairing z: +11.6 .. +14.0

    // 3. Airline livery cheatline stripes (navy + sky blue) & metallic belly fairing
    trim.push(box(4.58, 0.36, 22.8, 0, fy - 0.28, 0.6, navy));
    trim.push(box(4.6, 0.16, 22.4, 0, fy + 0.1, 0.6, sky));
    trim.push(box(4.2, 0.75, 14.8, 0, fy - 2.32, 0.8, silverBelly)); // wing-to-body center fairing

    // 4. Flight-deck wrap-around cockpit windshield + dual rows of cabin passenger windows
    glassGeo.push(box(2.15, 0.54, 1.3, 0, fy + 1.72, 12.65, white, 0, -0.32));
    glassGeo.push(box(2.68, 0.44, 1.15, 0, fy + 1.72, 11.75, white));
    // Upper-deck passenger windows
    for (let z = 4.6; z <= 10.6; z += 0.92) {
      glassGeo.push(box(3.16, 0.3, 0.44, 0, fy + 1.58, z, white));
    }
    // Main-deck passenger windows along full cabin
    for (let z = -8.6; z <= 11.8; z += 0.92) {
      if (Math.abs(z - 10.4) < 0.5 || Math.abs(z - 3.0) < 0.5 || Math.abs(z + 4.8) < 0.5) {
        trim.push(box(4.58, 1.5, 0.78, 0, fy - 0.72, z, 0xd0d7e2));
        continue;
      }
      glassGeo.push(box(4.6, 0.34, 0.44, 0, fy + 0.38, z, white));
    }

    // 5. Swept 36m wings with upturned winglets & flap track fairings
    for (const s of [-1, 1]) {
      // Inner thick swept wing section
      body.push(box(8.8, 0.62, 6.2, s * 5.8, fy - 1.25, -0.35, 0xedf1f6, s * 0.34, 0, s * 0.04));
      // Outer tapered swept wing section
      body.push(box(9.4, 0.38, 3.8, s * 13.7, fy - 0.82, -3.55, 0xe8edf4, s * 0.38, 0, s * 0.05));
      // Leading-edge polished silver slat strip
      trim.push(box(16.8, 0.22, 0.42, s * 9.8, fy - 0.95, 0.35, metal, s * 0.36, 0, s * 0.045));
      // Upturned aerodynamic winglet in airline navy/sky livery
      trim.push(box(0.22, 2.35, 1.65, s * 18.1, fy - 0.55, -5.3, navy, 0, 0, -s * 0.22));
      trim.push(box(0.24, 0.42, 1.52, s * 18.28, fy + 0.85, -5.32, sky, 0, 0, -s * 0.22));
      // Under-wing flap track canoes
      for (const [fx, fz] of [[4.6, -2.5], [8.8, -3.9], [13.2, -5.2]] as [number, number][]) {
        trim.push(cylZc(0.18, 0.12, 2.2, s * fx, fy - 1.32, fz, silverBelly, 8));
      }

      // 6. Four underslung high-bypass turbofan engines (2 per wing)
      for (const [ex, ey, ez] of [[6.0, fy - 2.08, 1.25], [11.6, fy - 1.68, -1.45]] as [number, number, number][]) {
        // Wing-to-engine pylon
        trim.push(box(0.38, 1.15, 2.9, s * ex, ey + 0.22, ez - 0.35, 0xd8dfe8));
        // Outer painted fan cowling
        body.push(cylZc(1.06, 0.98, 3.35, s * ex, ey, ez, white, 16));
        // Navy livery stripe around engine nacelle
        trim.push(cylZc(1.08, 1.07, 0.65, s * ex, ey, ez + 0.45, navy, 16));
        // Polished aluminum intake lip
        trim.push(cylZc(1.05, 1.08, 0.34, s * ex, ey, ez + 1.72, 0xdce2ea, 16));
        // Dark turbofan core intake & titanium spinner cone
        trim.push(cylZc(0.92, 0.88, 0.22, s * ex, ey, ez + 1.62, 0x12161d, 14));
        trim.push(cylZc(0.06, 0.28, 0.55, s * ex, ey, ez + 1.66, metal, 10));
        // Rear core exhaust nozzle
        trim.push(cylZc(0.72, 0.52, 1.15, s * ex, ey, ez - 2.05, 0x3b424d, 14));
      }

      // 7. Swept horizontal tailplanes (seated cleanly into aft tailcone)
      body.push(box(6.4, 0.26, 2.8, s * 3.6, fy + 0.48, -15.4, 0xedf1f6, s * 0.36, 0, s * 0.04));
    }

    // 8. Towering BACKWARD-SWEPT vertical tail fin seated directly into the aft fuselage spine
    // Note: in Three.js rotateX(rx), z' = y*sin(rx), so NEGATIVE rx tilts top (+Y) backward toward -Z.
    const finBaseY = fy + 1.15;
    const finBaseZ = -13.6;
    const finSweep = 0.34;
    const cosF = Math.cos(finSweep), sinF = Math.sin(finSweep);
    body.push(box(0.54, 1.85, 5.2, 0, fy + 0.92, -12.1, white, 0, -0.18)); // dorsal fin fillet
    body.push(box(0.46, 7.4, 4.8, 0, finBaseY, finBaseZ, white, 0, -finSweep));
    // Livery stripes positioned strictly along the swept fin axis so every band sits flush inside the stabilizer
    const finStripe = (s: number, h: number, d: number, w: number, col: number) =>
      box(w, h, d, 0, finBaseY + s * cosF, finBaseZ - s * sinF - 0.12, col, 0, -finSweep);
    trim.push(finStripe(0.85, 5.85, 3.85, 0.5, navy));
    trim.push(finStripe(2.45, 1.22, 3.9, 0.52, sky));
    trim.push(finStripe(3.98, 0.52, 3.9, 0.52, 0xf59e0b));

    // 9. Heavy multi-wheel landing gear struts (nose + 4 main bogie struts)
    trim.push(cyl(0.16, 0.16, 2.2, 0, 0.62, 11.6, metal, 10));
    trim.push(box(0.72, 0.16, 0.22, 0, 0.54, 11.6, dark));
    for (const [gx, gz] of [[3.2, -1.4], [-3.2, -1.4], [1.45, -3.5], [-1.45, -3.5]] as [number, number][]) {
      trim.push(cyl(0.18, 0.18, 2.3, gx, 0.62, gz, metal, 10));
      trim.push(box(0.84, 0.2, 1.38, gx, 0.54, gz, dark));
    }

    // Subtle heat-haze exhaust glow mesh behind inner engines (toggled on high thrust)
    const abGeo = mergeGeometries([
      new THREE.ConeGeometry(0.46, 3.2, 10).rotateX(-Math.PI / 2).translate(6.0, fy - 2.08, -2.8),
      new THREE.ConeGeometry(0.46, 3.2, 10).rotateX(-Math.PI / 2).translate(-6.0, fy - 2.08, -2.8),
    ], false)!;
    afterburner = new THREE.Mesh(abGeo, afterburnerMat.clone());
    tilt.add(afterburner);
  } else if (isJet) {
    // Sleek supersonic strike jet fuselage, nose cone, swept delta wings, twin angled fins
    const fy = 1.45;
    body.push(cylZ(0.55, 0.72, 4.4, 0, fy, 1.2, white, 14));
    body.push(cylZ(0.72, 0.56, 4.4, 0, fy, -3.2, white, 14));
    body.push(cylZ(0.06, 0.55, 2.4, 0, fy - 0.04, 4.6, 0x2a303a, 14)); // radar nose cone
    // Twin side air intakes
    for (const s of [-1, 1]) {
      body.push(box(0.52, 0.58, 3.6, s * 0.72, fy - 0.05, -0.3, white));
      trim.push(box(0.46, 0.48, 0.25, s * 0.72, fy - 0.05, 1.52, 0x101318));
      // Swept main wings
      body.push(box(4.4, 0.14, 2.3, s * 2.55, fy - 0.12, -1.35, white, s * 0.26));
      trim.push(box(0.28, 0.1, 1.55, s * 4.7, fy - 0.12, -1.9, stripeCol)); // wingtip rails
      // Horizontal tailplanes
      body.push(box(1.9, 0.1, 1.25, s * 1.45, fy - 0.06, -4.6, white, s * 0.22));
      // Twin canted vertical stabilizers
      body.push(box(0.12, 1.65, 1.6, s * 0.92, fy + 0.85, -4.3, white, 0, 0, -s * 0.22));
      trim.push(box(0.14, 0.28, 1.2, s * 1.05, fy + 1.42, -4.35, stripeCol, 0, 0, -s * 0.22));
      // Twin exhaust nozzles
      trim.push(cylZ(0.32, 0.26, 0.7, s * 0.36, fy - 0.04, -5.6, dark, 12));
    }
    // Bubble cockpit canopy
    glassGeo.push(sph(1, 0, fy + 0.54, 1.85, white, 0.46, 0.44, 1.65, 14));
    trim.push(box(0.95, 0.14, 2.9, 0, fy + 0.28, 1.85, dark));
    // Tricycle landing gear struts
    trim.push(cyl(0.06, 0.06, 1.1, 0, 0.68, 3.1, metal, 8));
    for (const s of [-1, 1]) trim.push(cyl(0.07, 0.07, 1.1, s * 1.55, 0.68, -1.3, metal, 8));

    // Afterburner glow cone
    const abGeo = new THREE.ConeGeometry(0.45, 2.8, 12).rotateX(-Math.PI / 2);
    afterburner = new THREE.Mesh(abGeo, afterburnerMat.clone());
    afterburner.position.set(0, fy - 0.04, -7.2);
    tilt.add(afterburner);
  } else {
    // Classic high-wing prop plane or tropical twin-pontoon seaplane
    const fy = isSea ? 1.85 : 1.38;
    // Fuselage cabin + tapered tail boom + engine cowling
    body.push(box(1.42, 1.28, 3.2, 0, fy, 0.35, white));
    body.push(cylZ(0.62, 0.26, 4.1, 0, fy + 0.08, -3.25, white, 12));
    body.push(cylZ(0.48, 0.68, 1.6, 0, fy - 0.02, 2.7, white, 12));
    trim.push(box(1.46, 0.18, 6.4, 0, fy - 0.15, -0.8, stripeCol));
    trim.push(box(0.85, 0.35, 0.12, 0, fy - 0.18, 3.52, 0x12151a)); // intake grille
    // High monoplane wings + struts + wingtip strobes
    body.push(box(sp.W, 0.18, 1.85, 0, fy + 0.72, 0.4, white));
    trim.push(box(sp.W + 0.15, 0.12, 0.35, 0, fy + 0.72, -0.45, stripeCol)); // flaps/ailerons
    for (const s of [-1, 1]) {
      trim.push(box(0.08, 1.55, 0.1, s * 1.6, fy + 0.04, 0.4, metal, 0, 0, -s * 0.65)); // wing strut
    }
    // Tail fin & horizontal stabilizer
    body.push(box(3.8, 0.12, 1.0, 0, fy + 0.18, -4.9, white));
    body.push(box(0.14, 1.75, 1.25, 0, fy + 0.98, -4.75, white));
    trim.push(box(0.16, 0.45, 0.9, 0, fy + 1.55, -4.8, stripeCol));
    // Panoramic wrap-around cockpit glass
    glassGeo.push(box(1.36, 0.56, 1.95, 0, fy + 0.34, 0.9, white));
    glassGeo.push(box(1.26, 0.52, 0.6, 0, fy + 0.32, 1.85, white, 0, -0.42));

    if (isSea) {
      // Twin pontoon floats + crossbars
      for (const s of [-1, 1]) {
        body.push(box(0.62, 0.52, 5.4, s * 1.45, 0.34, 0.4, 0xf2f4f7));
        trim.push(box(0.66, 0.14, 5.45, s * 1.45, 0.12, 0.4, stripeCol));
        trim.push(box(0.08, 1.15, 0.1, s * 1.05, 0.98, 1.15, metal, 0, 0, s * 0.28));
        trim.push(box(0.08, 1.15, 0.1, s * 1.05, 0.98, -0.65, metal, 0, 0, s * 0.28));
      }
      trim.push(box(2.9, 0.08, 0.12, 0, 0.66, 1.1, metal));
      trim.push(box(2.9, 0.08, 0.12, 0, 0.66, -0.6, metal));
    } else {
      // 3-point tricycle gear
      trim.push(cyl(0.055, 0.055, 1.0, 0, 0.68, 2.6, metal, 8));
      for (const s of [-1, 1]) {
        trim.push(box(0.08, 0.92, 0.14, s * 1.12, 0.72, -0.2, metal, 0, 0, s * 0.32));
      }
    }

    // Rotating nose propeller group
    propeller = new THREE.Group();
    propeller.position.set(0, fy - 0.02, 3.62);
    const propGeo = mergeGeometries([
      cylZ(0.06, 0.2, 0.36, 0, 0, 0.12, stripeCol, 10),
      box(2.25, 0.18, 0.04, 0, 0, 0.06, dark),
      box(0.18, 2.25, 0.04, 0, 0, 0.06, dark),
    ], false)!;
    const propMesh = new THREE.Mesh(propGeo, trimMat);
    propeller.add(propMesh);
    tilt.add(propeller);
  }

  const bodyMesh = new THREE.Mesh(mergeGeometries(body, false)!, paintMat(paintColor));
  bodyMesh.castShadow = true;
  tilt.add(bodyMesh);
  const glass = new THREE.Mesh(mergeGeometries(glassGeo.map((x) => (x.attributes.color ? x : finish(x, white))), false)!, glassMat);
  tilt.add(glass);
  const trimMesh = new THREE.Mesh(mergeGeometries(trim, false)!, trimMat);
  trimMesh.castShadow = true;
  tilt.add(trimMesh);

  // Navigation strobes (wingtip red/green + landing light)
  const headMesh = new THREE.Mesh(
    box(isJumbo ? 0.65 : 0.28, isJumbo ? 0.26 : 0.14, 0.12, 0, isJumbo ? 1.9 : 1.15, sp.L * 0.42, white),
    headMat,
  );
  const tail = new THREE.Mesh(
    box(isJumbo ? 0.45 : 0.24, isJumbo ? 0.35 : 0.18, 0.12, 0, isJumbo ? 11.4 : 2.2, -sp.L * 0.46, white),
    tailDim,
  );
  tilt.add(headMesh, tail);

  // Landing wheels (hidden on seaplane floats)
  const wheels: VehicleModel['wheels'] = [];
  if (!isSea) {
    const wg = wheelGeo(sp.wheelR);
    const gearCoords: [number, number, boolean][] = isJumbo
      ? [
          [0.34, 11.6, true], [-0.34, 11.6, true],
          [3.55, -0.9, false], [2.85, -1.9, false],
          [-3.55, -0.9, false], [-2.85, -1.9, false],
          [1.8, -3.5, false], [-1.8, -3.5, false],
        ]
      : isJet
        ? [[0, 3.1, true], [1.55, -1.3, false], [-1.55, -1.3, false]]
        : [[0, 2.6, true], [1.45, -0.2, false], [-1.45, -0.2, false]];
    for (const [wx, wz, fr] of gearCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, sp.wheelR, wz);
      const spin = new THREE.Group();
      const m = new THREE.Mesh(wg, wheelMat);
      m.castShadow = true;
      spin.add(m);
      pivot.add(spin);
      g.add(pivot);
      wheels.push({ pivot, spin, front: fr, mesh: m, glbWheel: null });
    }
  }

  const beam = new THREE.Mesh(new THREE.PlaneGeometry(isJumbo ? 22 : 10, isJumbo ? 46 : 22), beamMaterial);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.08, sp.L / 2 + (isJumbo ? 18 : 9));
  beam.visible = false;
  g.add(beam);

  const model: VehicleModel = {
    group: g, body: bodyMesh, glass, wheels, tail, beam, bar: null, driver: null,
    parts: [bodyMesh, trimMesh, glass], dented: false, paint: paintColor, tiltGroup: tilt,
    propeller, afterburner, glbShell: null, vehicleType: type,
  };
  upgradeVehicleToGlb(model, type, isGlbWorldMode(), false);
  return model;
}

function bikeWheelGeo(radius: number, tireW: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tire = new THREE.TorusGeometry(radius * 0.78, Math.max(0.045, tireW * 0.45), 10, 22);
  tire.rotateY(Math.PI / 2);
  parts.push(finish(tire, 0x16181c));
  const rim = new THREE.TorusGeometry(radius * 0.62, 0.022, 8, 18);
  rim.rotateY(Math.PI / 2);
  parts.push(finish(rim, 0xcfd6df));
  const hub = cyl(radius * 0.18, radius * 0.18, tireW * 0.9, 0, 0, 0, 0x38404a, 10);
  hub.rotateZ(Math.PI / 2);
  parts.push(hub);
  for (let i = 0; i < 6; i++) {
    const spk = new THREE.BoxGeometry(0.016, radius * 1.18, 0.018);
    spk.rotateX((i / 6) * Math.PI);
    parts.push(finish(spk, 0xbec7d2));
  }
  return mergeGeometries(parts, false)!;
}

function buildTwoWheeler(type: 'ebike' | 'motorcycle' | 'cruiser_moto', paint: number): VehicleModel {
  const sp = SPECS[type];
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);

  const isEbike = type === 'ebike';
  const isCruiser = type === 'cruiser_moto';
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glassGeo: THREE.BufferGeometry[] = [];
  const white = 0xffffff;
  const frontZ = sp.wheelBase * 0.5;
  const rearZ = -sp.wheelBase * 0.5;
  const wr = sp.wheelR;

  if (isEbike) {
    // Sleek urban commuter e-bike tubular diamond frame + integrated downtube battery
    body.push(box(0.08, 0.09, 0.86, 0, 0.68, -0.02, white, 0, 0.34)); // down-tube w/ battery pack
    body.push(box(0.06, 0.06, 0.72, 0, 0.88, 0.06, white, 0, -0.10)); // top tube
    body.push(box(0.06, 0.54, 0.06, 0, 0.62, -0.22, white, 0, 0.16)); // seat tube
    body.push(box(0.08, 0.05, 0.58, 0, 0.64, -0.48, white, 0, -0.45)); // rear stays
    // Front & rear fenders + rear cargo rack
    body.push(box(0.10, 0.04, 0.44, 0, wr * 2.08, rearZ + 0.06, white));
    trim.push(box(0.18, 0.04, 0.46, 0, 0.78, rearZ + 0.04, 0x1a1e24));
    // Crankset, pedals, chainstay & rear hub motor
    trim.push(cyl(0.11, 0.11, 0.06, 0, 0.36, -0.16, 0x262b32, 12));
    trim.push(box(0.24, 0.04, 0.05, 0, 0.36, -0.16, 0x2e343c));
    // Padded ergonomic saddle
    trim.push(box(0.18, 0.07, 0.28, 0, 0.94, -0.22, 0x181a1e));
    // Front fork, stem & commuter handlebars
    trim.push(box(0.14, 0.66, 0.05, 0, 0.68, frontZ - 0.10, 0x22262e, 0, -0.24));
    trim.push(box(0.64, 0.04, 0.04, 0, 1.04, frontZ - 0.22, 0x1e2228));
    // Subtle translucent acrylic battery badge
    glassGeo.push(finish(box(0.09, 0.05, 0.24, 0, 0.70, 0.04, 0x38bdf8, 0, 0.34), white));
  } else if (isCruiser) {
    // Classic V-twin Chrome Cruiser: long raked fork, teardrop fuel tank, low stitched saddle, dual chrome pipes
    body.push(box(0.36, 0.24, 0.62, 0, 0.86, 0.14, white)); // teardrop fuel tank
    body.push(box(0.22, 0.08, 0.56, 0, 0.66, rearZ + 0.08, white)); // deep rear fender
    body.push(box(0.18, 0.07, 0.48, 0, 0.64, frontZ - 0.06, white)); // front fender
    // V-twin engine block + cooling fins + chrome side covers
    trim.push(box(0.36, 0.38, 0.52, 0, 0.48, -0.02, 0x22262c));
    trim.push(box(0.42, 0.20, 0.36, 0, 0.46, 0.02, 0xcad2dc));
    // Twin swept chrome exhaust pipes along lower sides
    for (const s of [-1, 1]) {
      const pipe = cyl(0.042, 0.048, 1.18, 0, 0, 0, 0xd4dce6, 10);
      pipe.rotateX(Math.PI / 2);
      pipe.translate(s * 0.24, 0.34, -0.32);
      trim.push(pipe);
    }
    // Low sculpted cruiser saddle + passenger pillion + sissy bar
    trim.push(box(0.34, 0.10, 0.56, 0, 0.74, -0.34, 0x1a1412));
    trim.push(box(0.24, 0.34, 0.05, 0, 0.92, -0.68, 0xc8d0da));
    // Raked telescopic chrome forks + wide swept cruiser handlebars
    for (const s of [-0.11, 0.11]) {
      trim.push(box(0.05, 0.78, 0.05, s, 0.70, frontZ - 0.16, 0xd4dce6, 0, -0.40));
    }
    trim.push(box(0.82, 0.045, 0.05, 0, 1.08, frontZ - 0.38, 0xd0d8e2));
    glassGeo.push(finish(box(0.38, 0.28, 0.04, 0, 1.12, frontZ - 0.32, 0xcce8ff, 0, -0.28), white));
  } else {
    // Apex RR-1000 Superbike: aggressive aero front fairing, sculpted tank, underbelly cowl, high tail, tinted windscreen
    body.push(box(0.42, 0.46, 0.76, 0, 0.76, frontZ - 0.24, white)); // aero nose fairing
    body.push(box(0.38, 0.26, 0.62, 0, 0.88, 0.06, white)); // sculpted race fuel tank
    body.push(box(0.36, 0.22, 0.82, 0, 0.36, -0.02, white)); // lower aero bellypan
    body.push(box(0.28, 0.16, 0.64, 0, 0.90, rearZ + 0.06, white, 0, -0.22)); // upswept race tail
    // Exposed aluminum twin-spar frame, engine, swingarm, clip-on bars, titanium exhaust
    trim.push(box(0.36, 0.34, 0.68, 0, 0.56, -0.04, 0x20242b));
    trim.push(box(0.26, 0.10, 0.58, 0, 0.40, rearZ + 0.26, 0x626b78));
    trim.push(box(0.28, 0.08, 0.42, 0, 0.82, -0.24, 0x16181c)); // sport saddle
    for (const s of [-0.11, 0.11]) {
      trim.push(box(0.05, 0.66, 0.05, s, 0.66, frontZ - 0.12, 0xd8a836, 0, -0.28)); // gold USD forks
    }
    trim.push(box(0.66, 0.045, 0.05, 0, 0.96, frontZ - 0.30, 0x1a1e24));
    const ex = cyl(0.055, 0.065, 0.68, 0, 0, 0, 0x8b95a2, 10);
    ex.rotateX(Math.PI / 2 - 0.24);
    ex.translate(0.24, 0.52, -0.44);
    trim.push(ex);
    // Smoked aero bubble windscreen
    glassGeo.push(finish(box(0.34, 0.26, 0.34, 0, 1.06, frontZ - 0.28, 0x142230, 0, -0.58), white));
  }

  const bodyMesh = new THREE.Mesh(mergeGeometries(body, false)!, paintMat(paint));
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  tilt.add(bodyMesh);
  const glass = new THREE.Mesh(mergeGeometries(glassGeo, false)!, glassMat);
  glass.castShadow = false;
  tilt.add(glass);
  const trimMesh = new THREE.Mesh(mergeGeometries(trim, false)!, trimMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  tilt.add(trimMesh);

  // LED Headlight & Crimson Taillight
  const headY = isEbike ? 0.96 : isCruiser ? 0.90 : 0.86;
  const headMesh = new THREE.Mesh(box(isEbike ? 0.10 : 0.24, 0.11, 0.06, 0, headY, frontZ + 0.02, white), headMat);
  const tail = new THREE.Mesh(box(isEbike ? 0.10 : 0.22, 0.08, 0.06, 0, headY - 0.04, rearZ - 0.18, white), tailDim);
  tilt.add(headMesh, tail);

  // Two sculpted inline wheels parented to tiltGroup so the whole bike + wheels bank realistically into turns!
  const wheels: VehicleModel['wheels'] = [];
  const wg = bikeWheelGeo(wr, isEbike ? 0.075 : isCruiser ? 0.15 : 0.16);
  for (const [wz, fr] of [[frontZ, true], [rearZ, false]] as [number, boolean][]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, wr, wz);
    const spin = new THREE.Group();
    const m = new THREE.Mesh(wg, wheelMat);
    m.castShadow = true;
    m.receiveShadow = true;
    spin.add(m);
    pivot.add(spin);
    tilt.add(pivot);
    wheels.push({ pivot, spin, front: fr, mesh: m, glbWheel: null });
  }

  // Ground contact shadow + road headlight beam
  const vShadow = new THREE.Mesh(new THREE.PlaneGeometry(sp.W * 1.4, sp.L * 1.1), getVehicleShadowMat());
  vShadow.rotation.x = -Math.PI / 2;
  vShadow.position.set(0, 0.06, 0);
  vShadow.renderOrder = 2;
  g.add(vShadow);

  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12), beamMaterial);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.085, sp.L / 2 + 5.5);
  beam.visible = false;
  g.add(beam);

  return {
    group: g, body: bodyMesh, glass, wheels, tail, beam, bar: null, driver: null,
    parts: [bodyMesh, trimMesh, glass], dented: false, paint, tiltGroup: tilt,
    glbShell: null, vehicleType: type, glbModeUsed: isGlbWorldMode(), glbSource: 'two_wheeler',
  };
}

export function buildVehicle(type: VehicleType, paint: number, allowHeroSite = false): VehicleModel {
  if (type === 'prop_plane' || type === 'jet' || type === 'seaplane' || type === 'jumbo_jet') {
    return buildAircraft(type, paint);
  }
  if (type === 'ebike' || type === 'motorcycle' || type === 'cruiser_moto') {
    return buildTwoWheeler(type, paint);
  }
  const sp = SPECS[type];
  const pf = PROF[PMAP[type]];
  const { L, W } = sp;
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const zs = (z: number) => z - L / 2; // from rear-based to centred
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const white = 0xffffff;
  let paintColor = paint;
  if (type === 'taxi') paintColor = 0xf2b705;
  if (type === 'police') paintColor = 0x101114;
  const isVan = type === 'van';

  body.push(finish(extruded(pf.lower, pf.lr, L, W), white));
  const glassGeo: THREE.BufferGeometry[] = [];
  glassGeo.push(extruded(pf.cabin, pf.cr, L, W * pf.cw, 0.05));
  if (!isVan) {
    const [z0, z1, y] = pf.roof;
    body.push(box(W * pf.cw * 0.98, 0.07, z1 - z0 - 0.05, 0, y - 0.03, zs((z0 + z1) / 2), white));
    // B pillar
    const zp = type === 'pickup' ? 3.0 : type === 'suv' ? 1.85 : (z0 + z1) / 2 + 0.1;
    body.push(box(W * pf.cw + 0.02, y - 1.0, 0.08, 0, 1.0, zs(zp), white));
    if (type === 'sedan' || type === 'taxi' || type === 'police') body.push(box(W * pf.cw + 0.02, y - 1.0, 0.07, 0, 1.0, zs(z0 + 0.05), white, 0, -0.65));
  } else {
    // windscreen plate
    glassGeo.push(box(W * 0.88, 0.04, 1.25, 0, 1.82, zs(4.42), 0x000000, 0, 0.61));
    glassGeo[glassGeo.length - 1] = finish(glassGeo[glassGeo.length - 1], white);
  }
  if (type === 'sports') {
    body.push(box(W * 0.9, 0.05, 0.4, 0, 1.0, zs(0.18), white));
    body.push(box(0.06, 0.2, 0.3, W * 0.36, 0.84, zs(0.2), white));
    body.push(box(0.06, 0.2, 0.3, -W * 0.36, 0.84, zs(0.2), white));
  }
  if (type === 'pickup') {
    body.push(box(0.09, 0.4, 2.35, W / 2 - 0.1, 1.06, zs(1.2), white));
    body.push(box(0.09, 0.4, 2.35, -W / 2 + 0.1, 1.06, zs(1.2), white));
    body.push(box(W - 0.1, 0.4, 0.09, 0, 1.06, zs(0.05), white));
    body.push(box(W - 0.1, 0.55, 0.09, 0, 1.06, zs(2.38), white));
    trim.push(box(W - 0.3, 0.04, 2.2, 0, 1.0, zs(1.2), 0x1b1b1b));
  }
  // sculpted side mirrors on stalks
  const mz = isVan ? 4.0 : pf.cabin[3][0] - 0.25;
  const my = isVan ? 1.7 : pf.cabin[3][1] + 0.12;
  for (const s of [-1, 1]) {
    body.push(box(0.14, 0.085, 0.14, s * (W / 2 + 0.09), my + 0.02, zs(mz), white));
    trim.push(box(0.08, 0.04, 0.06, s * (W / 2 + 0.02), my, zs(mz), 0x16181c));
  }

  // trim: recessed grille + chrome slat, chin splitter, rear diffuser, twin exhausts, plates, arches, door seams
  const trimC = 0x15171b;
  trim.push(box(W - 0.04, 0.2, 0.22, 0, 0.36, L / 2 - 0.04, trimC));
  trim.push(box(W + 0.04, 0.05, 0.26, 0, 0.28, L / 2 + 0.03, 0x0e1014)); // front chin splitter
  trim.push(box(W - 0.04, 0.22, 0.22, 0, 0.36, -L / 2 + 0.04, trimC));
  // radiator grille + horizontal chrome accent bars
  const grilleY = isVan ? 0.72 : 0.62;
  trim.push(box(W * 0.58, 0.22, 0.06, 0, grilleY, L / 2 + 0.025, 0x090a0d));
  trim.push(box(W * 0.56, 0.024, 0.08, 0, grilleY + 0.05, L / 2 + 0.035, 0xcfd4dc));
  trim.push(box(W * 0.52, 0.02, 0.08, 0, grilleY - 0.04, L / 2 + 0.035, 0xb8bfc8));
  // rear diffuser & twin chrome exhaust tips
  trim.push(box(W * 0.74, 0.12, 0.14, 0, 0.3, -L / 2 - 0.01, 0x0d0e12));
  for (const s of [-1, 1]) {
    const ex = cyl(0.048, 0.048, 0.18, 0, 0, 0, 0xd4dae2, 10);
    ex.rotateX(Math.PI / 2);
    ex.translate(s * (W * 0.28), 0.3, -L / 2 - 0.05);
    trim.push(ex);
  }
  // license plates
  trim.push(box(0.5, 0.12, 0.03, 0, 0.48, L / 2 + 0.11, 0xeeeeee));
  trim.push(box(0.5, 0.12, 0.03, 0, 0.62, -L / 2 - 0.03, 0xeeeeee));
  trim.push(box(W + 0.03, 0.07, L * 0.56, 0, 0.34, 0, 0x16181c)); // sculpted side skirts
  // subtle hood accent crease & chrome window beltline
  if (!isVan) {
    trim.push(box(W * 0.03, 0.015, 1.1, 0, pf.cabin[3][1] - 0.02, zs(pf.cabin[3][0] + 0.55), 0x202226));
  }
  const seamY = 0.5, seamH = isVan ? 1.3 : 0.5;
  const seamZ = type === 'pickup' ? [2.5, 3.2] : isVan ? [2.0, 4.0] : [1.2, 2.3, 3.5];
  for (const s of [-1, 1]) for (const z of seamZ) trim.push(box(0.012, seamH, 0.012, s * (W / 2 + 0.004), seamY + (isVan ? 0.4 : 0.38), zs(z), 0x101010));
  const hz = type === 'pickup' ? 2.7 : isVan ? 3.7 : 2.0;
  for (const s of [-1, 1]) {
    trim.push(box(0.028, 0.022, 0.14, s * (W / 2 + 0.01), isVan ? 1.35 : 0.96, zs(hz), 0xd8dde4));
    for (const wz of [-sp.wheelBase / 2, sp.wheelBase / 2]) {
      const d = cyl(sp.wheelR * 1.24, sp.wheelR * 1.24, 0.025, 0, 0, 0, 0x08090c, 16);
      d.rotateZ(Math.PI / 2);
      d.translate(s * (W / 2 + 0.005), sp.wheelR, wz + (type === 'pickup' ? 0.1 : 0));
      trim.push(d);
    }
  }
  if (type === 'police') {
    for (const s of [-1, 1]) {
      trim.push(box(0.02, 0.5, 2.0, s * (W / 2 + 0.014), 0.5, zs(2.35), 0xf4f4f4));
      trim.push(box(0.02, 0.28, 0.75, s * (W / 2 + 0.014), 0.52, zs(0.75), 0xf4f4f4));
    }
    trim.push(box(W * 0.8, 0.02, 1.3, 0, 0.995, zs(3.8), 0xf4f4f4));
    // police push-bumper bullbar
    trim.push(box(W * 0.52, 0.36, 0.08, 0, 0.56, L / 2 + 0.14, 0x14161a));
  }
  if (type === 'taxi') {
    trim.push(box(0.02, 0.1, 1.8, W / 2 + 0.014, 0.65, zs(2.35), 0x111111));
    trim.push(box(0.02, 0.1, 1.8, -W / 2 - 0.014, 0.65, zs(2.35), 0x111111));
  }
  const isSwatVan = type === 'van' && paint === SWAT_VAN_PAINT;
  if (isSwatVan) {
    // Armored SWAT Tactical Response Van: steel ramming bullbar, white SWAT side stripe & roof hatch
    trim.push(box(W + 0.04, 0.18, 3.8, 0, 1.36, zs(1.9), 0xe2e8f0));
    trim.push(box(W * 0.72, 0.52, 0.16, 0, 0.64, L / 2 + 0.16, 0x141820));
    trim.push(box(W * 0.55, 0.09, 0.9, 0, 2.28, zs(1.6), 0x1b212b));
    trim.push(box(W * 0.86, 0.08, 0.34, 0, 0.38, -L / 2 - 0.16, 0x202630));
  } else if (type === 'van') {
    trim.push(box(W + 0.02, 0.05, 3.6, 0, 1.28, zs(1.8), 0xdddddd));
  }

  const bodyMesh = new THREE.Mesh(mergeGeometries(body, false)!, paintMat(paintColor));
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  tilt.add(bodyMesh);
  const glass = new THREE.Mesh(mergeGeometries(glassGeo.map((x) => (x.attributes.color ? x : finish(x, white))), false)!, glassMat);
  glass.castShadow = false;
  tilt.add(glass);
  const trimMesh = new THREE.Mesh(mergeGeometries(trim, false)!, trimMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  tilt.add(trimMesh);

  // lights
  const hl: THREE.BufferGeometry[] = [], tl: THREE.BufferGeometry[] = [];
  const hy = isVan ? 0.95 : sp.seat[1] + 0.12 > 1 ? 0.95 : 0.8;
  for (const s of [-1, 1]) {
    hl.push(box(0.42, 0.13, 0.06, s * (W / 2 - 0.34), hy, L / 2 + 0.01, white));
    tl.push(box(0.44, 0.12, 0.06, s * (W / 2 - 0.3), hy + 0.05, -L / 2 - 0.01, white));
  }
  const headMesh = new THREE.Mesh(mergeGeometries(hl, false)!, headMat);
  const tail = new THREE.Mesh(mergeGeometries(tl, false)!, tailDim);
  tilt.add(headMesh);
  tilt.add(tail);

  // wheels
  const wheels: VehicleModel['wheels'] = [];
  const wg = wheelGeo(sp.wheelR);
  const wx = W / 2 - 0.1;
  const frontZ = sp.wheelBase / 2 + (type === 'pickup' ? 0.35 : type === 'van' ? 0.55 : 0.1);
  for (const [sx, wz, fr] of [[1, frontZ, true], [-1, frontZ, true], [1, frontZ - sp.wheelBase, false], [-1, frontZ - sp.wheelBase, false]] as [number, number, boolean][]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * wx, sp.wheelR, wz);
    const spin = new THREE.Group();
    const m = new THREE.Mesh(wg, wheelMat);
    m.castShadow = true;
    m.receiveShadow = true;
    if (sx < 0) m.rotation.y = Math.PI;
    spin.add(m);
    pivot.add(spin);
    g.add(pivot);
    wheels.push({ pivot, spin, front: fr, mesh: m, glbWheel: null });
  }

  // grounded underbody ambient-occlusion contact shadow
  const vShadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.24, L * 1.14), getVehicleShadowMat());
  vShadow.rotation.x = -Math.PI / 2;
  vShadow.position.set(0, 0.06, 0);
  vShadow.renderOrder = 2;
  g.add(vShadow);

  // headlight beam on the road
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 15), beamMaterial);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.085, L / 2 + 6.5);
  beam.visible = false;
  g.add(beam);

  let bar: THREE.Mesh[] | null = null;
  if (type === 'police' || isSwatVan) {
    const y = isSwatVan ? 2.24 : pf.roof[2];
    const zc = isSwatVan ? zs(3.55) : zs((pf.roof[0] + pf.roof[1]) / 2);
    const barW = isSwatVan ? 1.35 : 1.0;
    const base = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.06, 0.32), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    base.position.set(0, y + 0.05, zc);
    const r = new THREE.Mesh(new THREE.BoxGeometry(barW * 0.48, 0.13, 0.28), sirenRed);
    r.position.set(barW * 0.25, y + 0.14, zc);
    const b = new THREE.Mesh(new THREE.BoxGeometry(barW * 0.48, 0.13, 0.28), sirenBlue);
    b.position.set(-barW * 0.25, y + 0.14, zc);
    tilt.add(base, r, b);
    bar = [r, b];
  }
  if (type === 'taxi') {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.28), taxiSignMat);
    s.position.set(0, pf.roof[2] + 0.15, zs((pf.roof[0] + pf.roof[1]) / 2));
    tilt.add(s);
  }

  let driver: THREE.Mesh | null = null;
  const model: VehicleModel = {
    group: g, body: bodyMesh, glass, wheels, tail, beam, bar, driver,
    parts: [bodyMesh, trimMesh, glass], dented: false, paint: paintColor, tiltGroup: tilt,
    glbShell: null, vehicleType: type,
  };
  upgradeVehicleToGlb(model, type, isGlbWorldMode(), allowHeroSite);
  return model;
}

/** Upgrades/switches a vehicle's chassis & wheels cleanly between procedural, local .glb, and full Model-Site .glb packs. */
export function upgradeVehicleToGlb(
  m: VehicleModel,
  type: VehicleType,
  hdGlbMode = isGlbWorldMode(),
  allowHeroSite = true,
): boolean {
  const sp = SPECS[type];
  if (sp.isTwoWheeler) return false;
  const wantHero = hdGlbMode && allowHeroSite;
  const desiredSrc = sp.isAircraft
    ? desiredAircraftGlbSource(type, hdGlbMode)
    : desiredCarGlbSource(type, hdGlbMode, allowHeroSite);
  const wheelsReady =
    !hdGlbMode ||
    Boolean(m.integratedWheelsUsed) ||
    !isCarWheelGlbLoaded() ||
    m.wheels.every((w) => Boolean(w.glbWheel));

  if (
    m.glbModeUsed === hdGlbMode &&
    m.glbSource === desiredSrc &&
    (type !== 'sports' || m.heroSiteUsed === wantHero) &&
    wheelsReady
  ) {
    return Boolean(m.glbShell);
  }

  if (m.glbShell && m.glbSource !== desiredSrc) {
    m.tiltGroup.remove(m.glbShell);
    m.glbShell = null;
  }

  let glb: THREE.Group | null = m.glbShell ?? null;
  let integratedWheels = Boolean(m.integratedWheelsUsed);
  let sourceTag: string | null = m.glbSource ?? null;

  if (!glb || m.glbSource !== desiredSrc) {
    glb = null;
    integratedWheels = false;
    sourceTag = null;
    if (sp.isAircraft) {
      if (hdGlbMode) {
        glb = cloneAircraftGlb(type);
        sourceTag = (glb?.userData?.glbSource as string | undefined) ?? null;
      }
    } else {
      const res = cloneCarGlb(type, m.paint, hdGlbMode, allowHeroSite);
      if (res) {
        glb = res.group;
        integratedWheels = res.integratedWheels;
        sourceTag = res.sourceTag;
      }
    }
  }

  m.glbModeUsed = hdGlbMode;
  m.heroSiteUsed = wantHero;
  m.glbSource = sourceTag;
  m.integratedWheelsUsed = integratedWheels;

  if (glb) {
    m.glbShell = glb;
    m.tiltGroup.add(glb);
    for (const part of m.parts) part.visible = false;
  } else {
    for (const part of m.parts) part.visible = true;
  }

  // Update wheels: hide procedural wheels on models with integrated wheels (Ferrari/MilkTruck),
  // use sculpted alloy car_wheel.glb when hdGlbMode is ON, otherwise restore procedural wheels.
  for (const w of m.wheels) {
    if (integratedWheels) {
      if (w.mesh) w.mesh.visible = false;
      if (w.glbWheel) w.glbWheel.visible = false;
    } else if (hdGlbMode) {
      if (!w.glbWheel) {
        const wg = cloneCarWheelGlb(sp.wheelR);
        if (wg) {
          if (w.pivot.position.x < 0) wg.rotation.y = Math.PI;
          w.spin.add(wg);
          w.glbWheel = wg;
        }
      }
      if (w.glbWheel) {
        w.glbWheel.visible = true;
        if (w.mesh) w.mesh.visible = false;
      } else if (w.mesh) {
        w.mesh.visible = true;
      }
    } else {
      if (w.glbWheel) w.glbWheel.visible = false;
      if (w.mesh) w.mesh.visible = true;
    }
  }

  return Boolean(glb);
}

export function repaintVehicleGlb(m: VehicleModel, paintHex: number): void {
  m.paint = paintHex;
  if (m.glbShell) repaintGlbRoot(m.glbShell, paintHex);
}

/** Releases GLB shell & wheel attachments cleanly on vehicle despawn (shared geometries/materials stay cached). */
export function disposeVehicleModel(m: VehicleModel): void {
  if (m.glbShell) {
    m.tiltGroup.remove(m.glbShell);
    m.glbShell = null;
  }
  for (const w of m.wheels) {
    if (w.glbWheel) {
      w.spin.remove(w.glbWheel);
      w.glbWheel = null;
    }
  }
  if (m.dented) {
    m.body.geometry.dispose();
    m.dented = false;
  }
}

/** Push vertices of the body inward near a local impact point (fender dents). */
export function dentModel(m: VehicleModel, lx: number, lz: number, amount: number) {
  if (!m.dented) {
    m.body.geometry = m.body.geometry.clone();
    m.dented = true;
  }
  const pos = m.body.geometry.attributes.position as THREE.BufferAttribute;
  const R = 1.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const dx = x - lx, dz = z - lz;
    const d = Math.hypot(dx, dz);
    if (d < R) {
      const f = (1 - d / R) * amount * (0.6 + 0.4 * Math.sin(i * 12.9898));
      // push towards the car centre axis
      const l = Math.hypot(x, z) || 1;
      pos.setX(i, x - (x / l) * f * 0.6 * (Math.abs(lx) > Math.abs(lz) ? 1 : 0.3));
      pos.setZ(i, z - (z / l) * f * 0.6 * (Math.abs(lz) >= Math.abs(lx) ? 1 : 0.3));
      pos.setY(i, pos.getY(i) - f * 0.12);
    }
  }
  pos.needsUpdate = true;
}
