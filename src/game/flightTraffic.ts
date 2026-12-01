// Real departing commercial & military flights for San Nova Intl Airport (3 runways) & Fort Nova Military Base (2 runways).
// Pure flight-phase simulation exported for deterministic node:test verification alongside composite 3D aircraft rendering.
import * as THREE from 'three';
import { AIRPORT_RUNWAYS, type AirportRunwayDef } from './terrain';
import { box, cyl, finish } from './geo';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type FlightPhase = 'taxi_lineup' | 'takeoff_roll' | 'rotate' | 'climb' | 'cruise';
export type FlightAircraftKind = 'airliner' | 'jumbo' | 'fighter';

export interface DepartingFlightState {
  id: number;
  callsign: string;
  runwayId: string;
  kind: FlightAircraftKind;
  military: boolean;
  phase: FlightPhase;
  phaseT: number;
  /** Runway start point (threshold) */
  startX: number;
  startZ: number;
  /** Runway unit forward direction */
  dirX: number;
  dirZ: number;
  runwayYaw: number;
  runwayLen: number;
  /** Current world position & orientation */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  distAlongRunway: number;
  turnDir: 1 | -1;
  cruiseAlt: number;
  departuresCompleted: number;
}

export function createDepartingFlightState(
  id: number,
  callsign: string,
  runway: AirportRunwayDef,
  kind: FlightAircraftKind,
  initialPhaseOffsetSec = 0,
): DepartingFlightState {
  // Direction along the runway: yaw = Math.PI/2 points +X (east); we depart east or west depending on runway
  const departWest = runway.id === '28L';
  const yaw = departWest ? runway.yaw + Math.PI : runway.yaw;
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);
  const halfRun = Math.max(220, runway.length * 0.44);
  const startX = runway.cx - dirX * halfRun;
  const startZ = runway.cz - dirZ * halfRun;

  const st: DepartingFlightState = {
    id,
    callsign,
    runwayId: runway.id,
    kind,
    military: Boolean(runway.military),
    phase: 'taxi_lineup',
    phaseT: 0,
    startX,
    startZ,
    dirX,
    dirZ,
    runwayYaw: yaw,
    runwayLen: runway.length,
    x: startX,
    y: 0.25,
    z: startZ,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 6,
    distAlongRunway: 0,
    turnDir: id % 2 === 0 ? 1 : -1,
    cruiseAlt: kind === 'fighter' ? 420 : kind === 'jumbo' ? 540 : 480,
    departuresCompleted: 0,
  };

  // Pre-advance staggered flights so players see active takeoffs and climbing jets immediately
  const steps = Math.floor(Math.max(0, initialPhaseOffsetSec) / 0.5);
  for (let i = 0; i < steps; i++) stepDepartingFlight(st, 0.5);
  return st;
}

/** Deterministic pure step for a real departing flight: lineup -> takeoff roll -> rotate -> climb -> cruise -> cycle. */
export function stepDepartingFlight(s: DepartingFlightState, dt: number): void {
  const safeDt = Math.min(Math.max(0, dt), 0.5);
  s.phaseT += safeDt;

  const maxTakeoffSpeed = s.kind === 'fighter' ? 98 : s.kind === 'jumbo' ? 76 : 72;
  const accel = s.kind === 'fighter' ? 14.5 : s.kind === 'jumbo' ? 5.8 : 6.8;
  const liftoffDist = Math.min(s.runwayLen * 0.72, s.kind === 'fighter' ? 560 : 960);

  if (s.phase === 'taxi_lineup') {
    const taxiSp = 9;
    s.speed = taxiSp;
    s.distAlongRunway += taxiSp * safeDt;
    s.x = s.startX + s.dirX * s.distAlongRunway;
    s.z = s.startZ + s.dirZ * s.distAlongRunway;
    s.y = 0.25;
    s.yaw = s.runwayYaw;
    s.pitch = 0;
    s.roll = 0;
    if (s.phaseT >= 5.5) {
      s.phase = 'takeoff_roll';
      s.phaseT = 0;
    }
    return;
  }

  if (s.phase === 'takeoff_roll') {
    s.speed = Math.min(maxTakeoffSpeed, s.speed + accel * safeDt);
    s.distAlongRunway += s.speed * safeDt;
    s.x = s.startX + s.dirX * s.distAlongRunway;
    s.z = s.startZ + s.dirZ * s.distAlongRunway;
    s.y = 0.25;
    s.yaw = s.runwayYaw;
    s.pitch = 0;
    s.roll = 0;
    if (s.speed >= maxTakeoffSpeed * 0.88 || s.distAlongRunway >= liftoffDist) {
      s.phase = 'rotate';
      s.phaseT = 0;
    }
    return;
  }

  if (s.phase === 'rotate') {
    s.speed = Math.min(maxTakeoffSpeed * 1.15, s.speed + accel * 0.65 * safeDt);
    const targetPitch = s.kind === 'fighter' ? 0.34 : 0.22;
    s.pitch += (targetPitch - s.pitch) * Math.min(1, safeDt * 1.8);
    const vx = Math.sin(s.yaw) * Math.cos(s.pitch) * s.speed;
    const vz = Math.cos(s.yaw) * Math.cos(s.pitch) * s.speed;
    const vy = Math.sin(s.pitch) * s.speed;
    s.x += vx * safeDt;
    s.z += vz * safeDt;
    s.y = Math.max(0.25, s.y + vy * safeDt);
    s.roll = 0;
    if (s.y >= 42 || s.phaseT >= 5.5) {
      s.phase = 'climb';
      s.phaseT = 0;
    }
    return;
  }

  if (s.phase === 'climb') {
    const climbSp = s.kind === 'fighter' ? 148 : 96;
    s.speed += (climbSp - s.speed) * Math.min(1, safeDt * 0.6);
    const targetPitch = s.kind === 'fighter' ? 0.28 : 0.16;
    s.pitch += (targetPitch - s.pitch) * Math.min(1, safeDt * 1.1);
    // Gentle departure heading turn after clearing runway corridor
    if (s.phaseT > 8) {
      const turnRate = (s.kind === 'fighter' ? 0.095 : 0.055) * s.turnDir;
      s.yaw += turnRate * safeDt;
      const targetRoll = -s.turnDir * (s.kind === 'fighter' ? 0.38 : 0.20);
      s.roll += (targetRoll - s.roll) * Math.min(1, safeDt * 1.2);
    }
    s.x += Math.sin(s.yaw) * Math.cos(s.pitch) * s.speed * safeDt;
    s.z += Math.cos(s.yaw) * Math.cos(s.pitch) * s.speed * safeDt;
    s.y += Math.sin(s.pitch) * s.speed * safeDt;
    if (s.y >= s.cruiseAlt) {
      s.phase = 'cruise';
      s.phaseT = 0;
    }
    return;
  }

  // Cruise phase: level off, fly out across the 15-mile coastal airspace, then schedule next departure
  const cruiseSp = s.kind === 'fighter' ? 185 : 122;
  s.speed += (cruiseSp - s.speed) * Math.min(1, safeDt * 0.5);
  s.pitch += (0 - s.pitch) * Math.min(1, safeDt * 1.2);
  s.roll += (0 - s.roll) * Math.min(1, safeDt * 1.0);
  s.x += Math.sin(s.yaw) * s.speed * safeDt;
  s.z += Math.cos(s.yaw) * s.speed * safeDt;

  if (s.phaseT > 44 || Math.hypot(s.x, s.z) > 13500) {
    // Cycle a fresh departing flight onto the runway
    s.phase = 'taxi_lineup';
    s.phaseT = 0;
    s.distAlongRunway = 0;
    s.x = s.startX;
    s.z = s.startZ;
    s.y = 0.25;
    s.yaw = s.runwayYaw;
    s.pitch = 0;
    s.roll = 0;
    s.speed = 6;
    s.departuresCompleted++;
  }
}

// ------------------------------------------------------------------ 3D Composite Aircraft Renderer

function buildFlightMesh(kind: FlightAircraftKind, liveryCol: number, stripeCol: number): {
  root: THREE.Group;
  strobe: THREE.Mesh;
  contrail: THREE.Mesh;
} {
  const root = new THREE.Group();
  const bodyParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];

  if (kind === 'fighter') {
    // Sleek supersonic military fighter jet (twin-tail F-22/F-18 silhouette)
    bodyParts.push(
      box(1.5, 0.95, 11.2, 0, 1.35, 0, liveryCol),
      box(0.85, 0.65, 3.8, 0, 1.32, 7.0, 0x3b424b),
      box(9.6, 0.22, 3.4, 0, 1.45, -1.2, liveryCol),
      box(4.8, 0.18, 1.8, 0, 1.5, -5.2, liveryCol),
      box(0.22, 2.35, 2.1, -1.0, 1.85, -4.8, stripeCol, 0.18),
      box(0.22, 2.35, 2.1, 1.0, 1.85, -4.8, stripeCol, -0.18),
    );
    darkParts.push(
      box(1.05, 0.65, 2.8, 0, 2.02, 2.6, 0x162430), // tinted canopy
      cyl(0.42, 0.48, 1.5, -0.52, 1.35, -6.0, 0x262c34, 8),
      cyl(0.42, 0.48, 1.5, 0.52, 1.35, -6.0, 0x262c34, 8),
    );
  } else {
    // Commercial Jetliner (Airliner or Widebody 747 Jumbo)
    const sc = kind === 'jumbo' ? 1.38 : 1.0;
    const fuseL = 26 * sc;
    const fuseR = 2.05 * sc;
    const wingSpan = 26 * sc;

    const fuse = new THREE.CylinderGeometry(fuseR * 0.88, fuseR, fuseL, 12);
    fuse.rotateX(Math.PI / 2);
    fuse.translate(0, 3.1 * sc, 0);
    bodyParts.push(finish(fuse, liveryCol));

    // Nose cone & tail cone
    const nose = new THREE.ConeGeometry(fuseR * 0.88, 4.4 * sc, 12);
    nose.rotateX(Math.PI / 2);
    nose.translate(0, 3.05 * sc, fuseL * 0.5 + 2.2 * sc);
    bodyParts.push(finish(nose, liveryCol));

    const tailCone = new THREE.ConeGeometry(fuseR, 5.2 * sc, 12);
    tailCone.rotateX(-Math.PI / 2);
    tailCone.translate(0, 3.35 * sc, -fuseL * 0.5 - 2.6 * sc);
    bodyParts.push(finish(tailCone, liveryCol));

    // Swept wings, horizontal stabilizer & painted vertical tail fin
    bodyParts.push(
      box(wingSpan, 0.42 * sc, 4.2 * sc, 0, 2.65 * sc, -0.5 * sc, 0xd8dfe8),
      box(wingSpan * 0.38, 0.32 * sc, 2.4 * sc, 0, 3.6 * sc, -fuseL * 0.48, 0xd8dfe8),
      box(0.42 * sc, 6.8 * sc, 4.6 * sc, 0, 4.4 * sc, -fuseL * 0.45, stripeCol),
      box(fuseR * 2.04, 0.42 * sc, fuseL * 0.86, 0, 3.1 * sc, 0, stripeCol),
    );
    if (kind === 'jumbo') {
      // Iconic 747 upper deck hump
      bodyParts.push(box(2.8 * sc, 1.55 * sc, 10.5 * sc, 0, 4.8 * sc, 5.5 * sc, liveryCol));
    }

    // Under-wing jet engines + cockpit windshield
    const engCount = kind === 'jumbo' ? [-8.2, -4.6, 4.6, 8.2] : [-5.4, 5.4];
    for (const ex of engCount) {
      const pod = new THREE.CylinderGeometry(0.82 * sc, 0.72 * sc, 3.4 * sc, 10);
      pod.rotateX(Math.PI / 2);
      pod.translate(ex * sc, 1.75 * sc, 1.0 * sc);
      darkParts.push(finish(pod, 0x3b4552));
    }
    darkParts.push(box(2.3 * sc, 0.75 * sc, 1.8 * sc, 0, 3.95 * sc, fuseL * 0.47, 0x102030));
  }

  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.58 });
  const bodyMesh = new THREE.Mesh(mergeGeometries(bodyParts, false)!, bodyMat);
  const darkMesh = new THREE.Mesh(mergeGeometries(darkParts, false)!, darkMat);
  root.add(bodyMesh, darkMesh);

  // Navigation strobe & bright landing light nose beacon
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(kind === 'fighter' ? 0.32 : 0.65, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff4c4, toneMapped: false }),
  );
  strobe.position.set(0, kind === 'fighter' ? 1.2 : 2.6, kind === 'fighter' ? 6.2 : 14.5);
  root.add(strobe);

  // High-altitude white contrail ribbon behind engines
  const contrail = new THREE.Mesh(
    new THREE.PlaneGeometry(kind === 'fighter' ? 1.8 : 4.2, kind === 'fighter' ? 90 : 160).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  );
  contrail.position.set(0, kind === 'fighter' ? 1.4 : 2.6, kind === 'fighter' ? -52 : -96);
  contrail.visible = false;
  root.add(contrail);

  return { root, strobe, contrail };
}

export class DepartingFlightManager {
  readonly group = new THREE.Group();
  readonly flights: { state: DepartingFlightState; mesh: THREE.Group; strobe: THREE.Mesh; contrail: THREE.Mesh }[] = [];

  constructor() {
    const rw28L = AIRPORT_RUNWAYS.find((r) => r.id === '28L') ?? AIRPORT_RUNWAYS[0];
    const rw28R = AIRPORT_RUNWAYS.find((r) => r.id === '28R') ?? AIRPORT_RUNWAYS[0];
    const rw04 = AIRPORT_RUNWAYS.find((r) => r.id === '04') ?? AIRPORT_RUNWAYS[0];
    const mil1 = AIRPORT_RUNWAYS.find((r) => r.id === 'MIL-1') ?? AIRPORT_RUNWAYS[0];
    const mil2 = AIRPORT_RUNWAYS.find((r) => r.id === 'MIL-2') ?? AIRPORT_RUNWAYS[0];

    const schedule: { callsign: string; runway: AirportRunwayDef; kind: FlightAircraftKind; offset: number; body: number; stripe: number }[] = [
      { callsign: 'SN-104', runway: rw28L, kind: 'jumbo',    offset: 12, body: 0xf6f8fc, stripe: 0x1d4ed8 },
      { callsign: 'SN-218', runway: rw28R, kind: 'airliner', offset: 32, body: 0xf8fafc, stripe: 0xdc2626 },
      { callsign: 'SN-409', runway: rw04,  kind: 'airliner', offset: 4,  body: 0xf1f5f9, stripe: 0x059669 },
      { callsign: 'VIPER-1', runway: mil1, kind: 'fighter',  offset: 18, body: 0x525b66, stripe: 0x3b444f },
      { callsign: 'VIPER-2', runway: mil2, kind: 'fighter',  offset: 42, body: 0x4b5344, stripe: 0x363d30 },
    ];

    schedule.forEach((item, idx) => {
      const state = createDepartingFlightState(idx + 1, item.callsign, item.runway, item.kind, item.offset);
      const built = buildFlightMesh(item.kind, item.body, item.stripe);
      built.root.position.set(state.x, state.y, state.z);
      this.group.add(built.root);
      this.flights.push({ state, mesh: built.root, strobe: built.strobe, contrail: built.contrail });
    });
  }

  update(dt: number, time: number) {
    const pulse = Math.sin(time * 9) > 0.25;
    for (const f of this.flights) {
      stepDepartingFlight(f.state, dt);
      f.mesh.position.set(f.state.x, f.state.y, f.state.z);
      f.mesh.rotation.order = 'YXZ';
      f.mesh.rotation.set(-f.state.pitch, f.state.yaw, f.state.roll);
      f.strobe.visible = pulse || f.state.phase === 'takeoff_roll' || f.state.phase === 'rotate';
      f.contrail.visible = f.state.y > 75;
    }
  }
}
