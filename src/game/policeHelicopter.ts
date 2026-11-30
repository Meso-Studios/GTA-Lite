// Police Helicopter (Air Support Unit): pure-math AI/combat state machine + 3D composite Bell-407 PD chopper
// with spinning main/tail rotors, flashing red/blue lightbars, volumetric searchlight beam, and crash physics.
import * as THREE from 'three';

export type PoliceHeliPhase = 'pursuing' | 'orbiting' | 'departing' | 'crashing' | 'crashed';

export interface PoliceHeliState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  hp: number;
  maxHp: number;
  phase: PoliceHeliPhase;
  orbitAngle: number;
  orbitDir: 1 | -1;
  orbitRadius: number;
  cruiseAlt: number;
  fireCooldown: number;
  burstLeft: number;
  burstTimer: number;
  provoked: boolean;
  indoorHideTimer: number;
  spinRate: number;
  crashTimer: number;
  exploded: boolean;
  spottingPlayer: boolean;
  age: number;
}

export interface PoliceHeliInput {
  targetX: number;
  targetY: number;
  targetZ: number;
  targetGroundY: number;
  groundBelowHeli: number;
  wanted: number;
  targetIndoors: boolean;
  playerVehicleSpeed: number;
}

export interface PoliceHeliStepResult {
  firedShot: boolean;
  spottingPlayer: boolean;
  emitSmoke: boolean;
  emitFire: boolean;
  justExploded: boolean;
  despawn: boolean;
}

/** Returns how many police helicopters should be deployed for a given Wanted level. */
export function policeHeliTargetCount(wanted: number): number {
  if (wanted >= 5) return 2;
  if (wanted >= 3) return 1;
  return 0;
}

/** Creates an initial airborne Police Helicopter approaching from the outskirts of the player's position. */
export function createPoliceHeliState(
  id: number,
  targetX: number,
  targetZ: number,
  spawnGroundY: number,
  angleRad: number,
  orbitDir: 1 | -1 = 1,
): PoliceHeliState {
  const spawnDist = 148;
  const x = targetX + Math.cos(angleRad) * spawnDist;
  const z = targetZ + Math.sin(angleRad) * spawnDist;
  const y = Math.max(44, spawnGroundY + 42);
  const yaw = Math.atan2(targetX - x, targetZ - z);
  return {
    id,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    roll: 0,
    hp: 260,
    maxHp: 260,
    phase: 'pursuing',
    orbitAngle: angleRad,
    orbitDir,
    orbitRadius: 46 + (id % 2) * 10,
    cruiseAlt: 36 + (id % 2) * 8,
    fireCooldown: 2.2,
    burstLeft: 0,
    burstTimer: 0,
    provoked: false,
    indoorHideTimer: 0,
    spinRate: 0,
    crashTimer: 0,
    exploded: false,
    spottingPlayer: false,
    age: 0,
  };
}

/** Applies damage to a police helicopter and transitions it to spinning tail-rotor-loss crash when HP reaches 0. */
export function damagePoliceHeli(
  s: PoliceHeliState,
  amount: number,
): { damaged: boolean; startedCrash: boolean } {
  if (s.phase === 'crashed' || s.phase === 'crashing' || amount <= 0) {
    return { damaged: false, startedCrash: false };
  }
  s.hp = Math.max(0, s.hp - amount);
  s.provoked = true;
  if (s.hp <= 0) {
    s.phase = 'crashing';
    s.spinRate = (s.orbitDir >= 0 ? 1 : -1) * 5.2;
    s.vy = Math.min(s.vy, -3.5);
    s.crashTimer = 0;
    s.spottingPlayer = false;
    return { damaged: true, startedCrash: true };
  }
  return { damaged: true, startedCrash: false };
}

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  let d = ((a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Pure deterministic AI + flight + combat step for a Police Helicopter (zero Three.js dependencies). */
export function stepPoliceHeliAI(
  s: PoliceHeliState,
  inp: PoliceHeliInput,
  dt: number,
): PoliceHeliStepResult {
  const res: PoliceHeliStepResult = {
    firedShot: false,
    spottingPlayer: false,
    emitSmoke: false,
    emitFire: false,
    justExploded: false,
    despawn: false,
  };
  if (dt <= 0) return res;
  s.age += dt;

  // Already crashed wreckage lingers briefly then despawns
  if (s.phase === 'crashed') {
    s.crashTimer += dt;
    res.emitSmoke = s.crashTimer < 14;
    res.emitFire = s.crashTimer < 8;
    if (s.crashTimer >= 18) res.despawn = true;
    return res;
  }

  // Spinning tail-rotor failure crash descent
  if (s.phase === 'crashing') {
    s.crashTimer += dt;
    s.spinRate = clampVal(s.spinRate + Math.sign(s.spinRate || 1) * 1.4 * dt, -9.5, 9.5);
    s.yaw += s.spinRate * dt;
    s.pitch = clampVal(s.pitch + 0.42 * dt, -0.8, 0.72);
    s.roll = Math.sin(s.crashTimer * 6.5) * 0.55;
    s.vy -= 11.8 * dt;
    s.vx *= Math.exp(-0.55 * dt);
    s.vz *= Math.exp(-0.55 * dt);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    res.emitSmoke = true;
    res.emitFire = true;

    const floorY = Math.max(-0.5, inp.groundBelowHeli) + 1.2;
    if (s.y <= floorY || s.crashTimer > 9.0) {
      s.y = floorY;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.phase = 'crashed';
      s.crashTimer = 0;
      if (!s.exploded) {
        s.exploded = true;
        res.justExploded = true;
      }
    }
    return res;
  }

  // Track if wanted cleared or player stayed hidden indoors
  if (inp.targetIndoors) {
    s.indoorHideTimer += dt;
  } else {
    s.indoorHideTimer = Math.max(0, s.indoorHideTimer - dt * 2);
  }

  if (inp.wanted < 3 || s.indoorHideTimer > 14) {
    s.phase = 'departing';
  } else if (s.phase === 'departing') {
    s.phase = 'pursuing';
  }

  // Departing climb-out
  if (s.phase === 'departing') {
    s.spottingPlayer = false;
    const awayX = s.x - inp.targetX;
    const awayZ = s.z - inp.targetZ;
    const dist = Math.hypot(awayX, awayZ) || 1;
    const dirX = awayX / dist;
    const dirZ = awayZ / dist;
    const speed = 34;
    s.vx += (dirX * speed - s.vx) * Math.min(1, dt * 1.8);
    s.vz += (dirZ * speed - s.vz) * Math.min(1, dt * 1.8);
    s.vy += (9.5 - s.vy) * Math.min(1, dt * 2.0);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    const targetYaw = Math.atan2(s.vx, s.vz);
    s.yaw += wrapAngle(targetYaw - s.yaw) * Math.min(1, dt * 2.5);
    s.pitch += (0.16 - s.pitch) * Math.min(1, dt * 3);
    s.roll *= Math.exp(-3 * dt);
    if (dist > 320 || s.y > 165) {
      res.despawn = true;
    }
    return res;
  }

  // Active pursuit & orbital hovering around player
  const dxToPlayer = inp.targetX - s.x;
  const dzToPlayer = inp.targetZ - s.z;
  const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);

  if (distToPlayer < s.orbitRadius + 24) {
    s.phase = 'orbiting';
    s.orbitAngle += s.orbitDir * 0.44 * dt;
  } else {
    s.phase = 'pursuing';
    s.orbitAngle = Math.atan2(s.z - inp.targetZ, s.x - inp.targetX);
  }

  const desiredX = inp.targetX + Math.cos(s.orbitAngle) * s.orbitRadius;
  const desiredZ = inp.targetZ + Math.sin(s.orbitAngle) * s.orbitRadius;
  const desiredY = Math.max(
    inp.groundBelowHeli + 24,
    inp.targetGroundY + s.cruiseAlt,
    inp.targetY + 26,
  );

  const ex = desiredX - s.x;
  const ez = desiredZ - s.z;
  const ed = Math.hypot(ex, ez);
  const maxHorizSpd = clampVal(24 + inp.playerVehicleSpeed * 0.92, 24, 58);
  const targetSpeed = Math.min(maxHorizSpd, ed * 0.95);
  const tvx = ed > 0.2 ? (ex / ed) * targetSpeed : 0;
  const tvz = ed > 0.2 ? (ez / ed) * targetSpeed : 0;
  const tvy = clampVal((desiredY - s.y) * 1.4, -14, 16);

  const accel = Math.min(1, dt * 2.2);
  s.vx += (tvx - s.vx) * accel;
  s.vy += (tvy - s.vy) * Math.min(1, dt * 2.8);
  s.vz += (tvz - s.vz) * accel;

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  const minClearY = Math.max(12, inp.groundBelowHeli + 14);
  if (s.y < minClearY) {
    s.y = minClearY;
    if (s.vy < 0) s.vy = 0;
  }

  // Face smoothly toward the player when orbiting, or velocity vector when chasing hard
  const aimYaw =
    distToPlayer > 85
      ? Math.atan2(s.vx || dxToPlayer, s.vz || dzToPlayer)
      : Math.atan2(dxToPlayer, dzToPlayer);
  s.yaw += wrapAngle(aimYaw - s.yaw) * Math.min(1, dt * 2.8);

  // Authentic helicopter fuselage pitch (nose down when accelerating forward) & lateral roll
  const fwdX = Math.sin(s.yaw);
  const fwdZ = Math.cos(s.yaw);
  const rightX = Math.cos(s.yaw);
  const rightZ = -Math.sin(s.yaw);
  const fwdVel = s.vx * fwdX + s.vz * fwdZ;
  const rightVel = s.vx * rightX + s.vz * rightZ;
  const desiredPitch = clampVal(fwdVel * 0.011, -0.22, 0.28);
  const desiredRoll = clampVal(-rightVel * 0.014, -0.34, 0.34);
  s.pitch += (desiredPitch - s.pitch) * Math.min(1, dt * 4.2);
  s.roll += (desiredRoll - s.roll) * Math.min(1, dt * 4.2);

  // Searchlight tracking
  const spotted = !inp.targetIndoors && distToPlayer < 118;
  s.spottingPlayer = spotted;
  res.spottingPlayer = spotted;

  // Smoke warning when heavily damaged (< 45% HP)
  if (s.hp < s.maxHp * 0.45) {
    res.emitSmoke = true;
    if (s.hp < s.maxHp * 0.22) res.emitFire = true;
  }

  // Door-gunner burst combat at Wanted 4-5 or when player fires at the chopper
  const canShoot = spotted && distToPlayer < 96 && (inp.wanted >= 4 || s.provoked);
  if (canShoot) {
    if (s.burstLeft > 0) {
      s.burstTimer -= dt;
      if (s.burstTimer <= 0) {
        s.burstLeft -= 1;
        s.burstTimer = 0.16;
        res.firedShot = true;
      }
    } else {
      s.fireCooldown -= dt;
      if (s.fireCooldown <= 0) {
        s.burstLeft = inp.wanted >= 5 ? 4 : 3;
        s.burstTimer = 0.05;
        s.fireCooldown = inp.wanted >= 5 ? 2.1 : 3.0;
      }
    }
  } else {
    s.burstLeft = 0;
  }

  return res;
}

const _beamStart = new THREE.Vector3();
const _beamEnd = new THREE.Vector3();
const _beamDir = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

/** 3D Visual + AI Wrapper for an active San Nova PD Police Helicopter. */
export class PoliceHelicopter {
  state: PoliceHeliState;
  group: THREE.Group;
  private bodyPivot: THREE.Group;
  private mainRotor: THREE.Group;
  private tailRotor: THREE.Group;
  private redLightMat: THREE.MeshBasicMaterial;
  private blueLightMat: THREE.MeshBasicMaterial;
  private strobeMat: THREE.MeshBasicMaterial;
  private beamMesh: THREE.Mesh;
  private poolMesh: THREE.Mesh;
  private disposables: { dispose: () => void }[] = [];
  private rotorAngle = 0;

  constructor(scene: THREE.Scene, state: PoliceHeliState) {
    this.state = state;
    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };

    const navyMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0f1b33, roughness: 0.34, metalness: 0.45 }),
    );
    const whiteMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.28, metalness: 0.25 }),
    );
    const darkMetal = track(
      new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.42, metalness: 0.72 }),
    );
    const glassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x162b44,
        roughness: 0.12,
        metalness: 0.85,
        transparent: true,
        opacity: 0.82,
      }),
    );
    const stripeMat = track(
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.2 }),
    );

    const addMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      track(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      parent.add(m);
      return m;
    };

    // Main cabin fuselage (Bell-407 / AS350 silhouette, facing +Z)
    addMesh(this.bodyPivot, new THREE.BoxGeometry(2.15, 1.55, 4.1), whiteMat, 0, 1.35, 0.2);
    // Lower navy belly & side doors
    addMesh(this.bodyPivot, new THREE.BoxGeometry(2.22, 0.68, 4.15), navyMat, 0, 0.88, 0.2);
    // Police blue side accent stripes
    addMesh(this.bodyPivot, new THREE.BoxGeometry(2.26, 0.16, 4.0), stripeMat, 0, 1.24, 0.2);
    // Tapered nose cone
    addMesh(this.bodyPivot, new THREE.BoxGeometry(1.75, 0.92, 1.45), navyMat, 0, 1.02, 2.65, 0.24, 0, 0);
    // Wraparound tinted cockpit canopy
    addMesh(this.bodyPivot, new THREE.BoxGeometry(1.94, 0.96, 1.85), glassMat, 0, 1.62, 1.98, 0.38, 0, 0);
    // Side cabin windows
    addMesh(this.bodyPivot, new THREE.BoxGeometry(2.24, 0.56, 1.65), glassMat, 0, 1.66, 0.15);

    // Rooftop turbine engine cowling + twin exhaust pipes
    addMesh(this.bodyPivot, new THREE.BoxGeometry(1.18, 0.58, 2.5), navyMat, 0, 2.32, -0.25);
    addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.16, 0.18, 0.65, 8), darkMetal, -0.34, 2.38, -1.55, Math.PI / 2, 0, 0);
    addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.16, 0.18, 0.65, 8), darkMetal, 0.34, 2.38, -1.55, Math.PI / 2, 0, 0);

    // Tapered tail boom extending to -Z
    addMesh(this.bodyPivot, new THREE.BoxGeometry(0.68, 0.72, 2.4), navyMat, 0, 1.52, -2.75);
    addMesh(this.bodyPivot, new THREE.BoxGeometry(0.42, 0.48, 3.6), whiteMat, 0, 1.64, -5.2);
    // Horizontal stabilizers
    addMesh(this.bodyPivot, new THREE.BoxGeometry(2.2, 0.1, 0.52), navyMat, 0, 1.68, -5.65);
    // Vertical tail fin
    addMesh(this.bodyPivot, new THREE.BoxGeometry(0.18, 1.65, 0.85), navyMat, 0, 2.08, -6.95, -0.22, 0, 0);

    // Twin tubular landing skids + cross struts
    for (const side of [-1, 1]) {
      addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.08, 0.08, 4.4, 8), darkMetal, side * 1.18, 0.08, 0.35, Math.PI / 2, 0, 0);
      addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6), darkMetal, side * 0.95, 0.42, 1.25, 0, 0, side * 0.42);
      addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.06, 0.06, 0.95, 6), darkMetal, side * 0.95, 0.42, -0.65, 0, 0, side * 0.42);
    }

    // Nose-mounted FLIR / spotlight housing
    addMesh(this.bodyPivot, new THREE.SphereGeometry(0.28, 10, 8), darkMetal, 0, 0.56, 3.05);

    // Police lightbar & anti-collision strobe
    this.redLightMat = track(new THREE.MeshBasicMaterial({ color: 0xff2222, toneMapped: false }));
    this.blueLightMat = track(new THREE.MeshBasicMaterial({ color: 0x2563ff, toneMapped: false }));
    this.strobeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    addMesh(this.bodyPivot, new THREE.BoxGeometry(0.55, 0.18, 0.24), this.redLightMat, -0.45, 0.54, 1.55);
    addMesh(this.bodyPivot, new THREE.BoxGeometry(0.55, 0.18, 0.24), this.blueLightMat, 0.45, 0.54, 1.55);
    addMesh(this.bodyPivot, new THREE.SphereGeometry(0.14, 8, 6), this.strobeMat, 0, 2.95, -7.1);

    // Spinning 4-blade Main Rotor Assembly + translucent motion blur disc
    this.mainRotor = new THREE.Group();
    this.mainRotor.position.set(0, 2.86, 0.15);
    addMesh(this.bodyPivot, new THREE.CylinderGeometry(0.14, 0.18, 0.55, 8), darkMetal, 0, 2.66, 0.15);
    addMesh(this.mainRotor, new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), darkMetal, 0, 0, 0);
    const bladeGeo = track(new THREE.BoxGeometry(10.8, 0.045, 0.34));
    const b1 = new THREE.Mesh(bladeGeo, darkMetal);
    const b2 = new THREE.Mesh(bladeGeo, darkMetal);
    b2.rotation.y = Math.PI / 2;
    this.mainRotor.add(b1, b2);
    const discGeo = track(new THREE.CircleGeometry(5.35, 24));
    discGeo.rotateX(-Math.PI / 2);
    const discMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x1e293b,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.mainRotor.add(new THREE.Mesh(discGeo, discMat));
    this.bodyPivot.add(this.mainRotor);

    // Spinning 2-blade Tail Rotor
    this.tailRotor = new THREE.Group();
    this.tailRotor.position.set(0.22, 1.88, -6.95);
    const tailBladeGeo = track(new THREE.BoxGeometry(0.05, 1.65, 0.14));
    this.tailRotor.add(new THREE.Mesh(tailBladeGeo, darkMetal));
    this.bodyPivot.add(this.tailRotor);

    // Volumetric downward searchlight cone (in world space, attached to root scene)
    const beamGeo = track(new THREE.ConeGeometry(4.4, 1.0, 16, 1, true));
    // Tip at y = 0, base at y = -1 so orienting along beam direction aims cleanly from nose to ground
    beamGeo.translate(0, -0.5, 0);
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.beamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.beamMesh.frustumCulled = false;

    // Ground searchlight pool disc
    const poolGeo = track(new THREE.CircleGeometry(5.2, 20));
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.poolMesh = new THREE.Mesh(poolGeo, poolMat);
    this.poolMesh.frustumCulled = false;

    this.group.position.set(state.x, state.y, state.z);
    scene.add(this.group);
    scene.add(this.beamMesh);
    scene.add(this.poolMesh);
  }

  /** Updates 3D chopper transform, rotor spin, police strobe lights, and volumetric searchlight beam. */
  updateVisual(
    dt: number,
    time: number,
    targetX: number,
    targetGroundY: number,
    targetZ: number,
    hideAll: boolean,
  ) {
    const s = this.state;
    this.group.visible = !hideAll;
    this.group.position.set(s.x, s.y, s.z);
    this.group.rotation.y = s.yaw;
    this.bodyPivot.rotation.x = s.pitch;
    this.bodyPivot.rotation.z = s.roll;

    const rotorSpd = s.phase === 'crashed' ? 0 : s.phase === 'crashing' ? 14 : 28;
    this.rotorAngle += rotorSpd * dt;
    this.mainRotor.rotation.y = this.rotorAngle;
    this.tailRotor.rotation.x = s.phase === 'crashing' || s.phase === 'crashed' ? 0 : this.rotorAngle * 2.4;

    // Alternating red/blue police strobes
    const flash = Math.floor(time * 9) % 2 === 0;
    this.redLightMat.color.setHex(s.phase === 'crashed' ? 0x2a0808 : flash ? 0xff2222 : 0x3b0808);
    this.blueLightMat.color.setHex(s.phase === 'crashed' ? 0x08142a : flash ? 0x0b1c48 : 0x3b82f6);
    this.strobeMat.color.setHex(Math.floor(time * 5) % 4 === 0 && s.phase !== 'crashed' ? 0xffffff : 0x334155);

    const showLight = !hideAll && s.spottingPlayer && s.phase !== 'crashing' && s.phase !== 'crashed';
    this.beamMesh.visible = showLight;
    this.poolMesh.visible = showLight;
    if (showLight) {
      const fwdX = Math.sin(s.yaw);
      const fwdZ = Math.cos(s.yaw);
      _beamStart.set(s.x + fwdX * 2.9, s.y + 0.45, s.z + fwdZ * 2.9);
      _beamEnd.set(targetX, targetGroundY + 0.08, targetZ);
      _beamDir.subVectors(_beamEnd, _beamStart);
      const len = Math.max(4, _beamDir.length());
      _beamDir.divideScalar(len);

      this.beamMesh.position.copy(_beamStart);
      // Orient local -Y axis along _beamDir
      this.beamMesh.quaternion.setFromUnitVectors(_upVec, _beamDir.clone().negate());
      const spread = Math.min(2.2, 0.7 + len * 0.015);
      this.beamMesh.scale.set(spread, len, spread);

      this.poolMesh.position.set(targetX, targetGroundY + 0.12, targetZ);
      const poolScale = Math.min(2.0, 0.85 + len * 0.012);
      this.poolMesh.scale.set(poolScale, 1, poolScale);
    }
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    scene.remove(this.beamMesh);
    scene.remove(this.poolMesh);
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // Ignore dispose errors
      }
    }
    this.disposables.length = 0;
  }
}
