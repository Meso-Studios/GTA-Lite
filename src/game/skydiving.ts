// Pure deterministic Skydiving, Parachute Gliding & Real-World Rooftop Access helpers.
// Zero Three.js dependencies so Game, UI, and node:test unit tests share one authoritative physics model.

export type SkydivePhase = 'none' | 'freefall' | 'gliding';

export interface SkydiveState {
  hasParachute: boolean;
  phase: SkydivePhase;
  altitude: number;
  fallStartY: number;
  deployT: number;
  canopyTiltX: number;
  canopyTiltZ: number;
  verticalSpeed: number;
  glideSpeed: number;
  totalJumps: number;
  closetGrabbed: boolean;
}

export interface SkydiveInput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  camYaw: number;
  groundY: number;
  onGround: boolean;
  forwardIn: number; // -1..+1 (W/S)
  strafeIn: number;  // -1..+1 (A/D)
  deployPressed: boolean;
  cutPressed?: boolean;
  inInterior: boolean;
}

export interface SkydiveStepResult {
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  y: number;
  yaw: number;
  onGround: boolean;
  justEnteredFreefall: boolean;
  justDeployed: boolean;
  justLanded: boolean;
  fallDamage: number;
  landedSoft: boolean;
}

export interface BalconyAnchor {
  floorIndex: number; // 0-based indoor floor index
  floorLabel: string;
  x: number;
  y: number;
  z: number;
  yaw: number; // outward view yaw over live San Nova
  doorX: number;
  doorZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RooftopAnchor {
  cx: number;
  cz: number;
  y: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  doorX: number;
  doorZ: number;
  doorYaw: number;
  hasBrokenFence?: boolean;
  closetX?: number;
  closetZ?: number;
  balconies?: BalconyAnchor[];
}

export function createSkydiveState(): SkydiveState {
  return {
    hasParachute: false,
    phase: 'none',
    altitude: 0,
    fallStartY: 0,
    deployT: 0,
    canopyTiltX: 0,
    canopyTiltZ: 0,
    verticalSpeed: 0,
    glideSpeed: 0,
    totalJumps: 0,
    closetGrabbed: false,
  };
}

export function equipParachuteFromCloset(state: SkydiveState): { newlyEquipped: boolean; message: string } {
  const newlyEquipped = !state.hasParachute;
  state.hasParachute = true;
  state.closetGrabbed = true;
  return {
    newlyEquipped,
    message: newlyEquipped
      ? 'Skydiving Parachute equipped from closet! Head for the broken fence & press SPACE mid-air to deploy.'
      : 'Parachute harness checked & ready — jump through the broken fence and press SPACE in freefall!',
  };
}

export function stepSkydiving(
  state: SkydiveState,
  inp: SkydiveInput,
  dt: number,
): SkydiveStepResult {
  const cdt = Math.min(Math.max(dt, 0), 0.05);
  const alt = Math.max(0, inp.y - inp.groundY);
  state.altitude = alt;

  const passthrough: SkydiveStepResult = {
    active: false,
    vx: inp.vx,
    vy: inp.vy,
    vz: inp.vz,
    y: inp.y,
    yaw: inp.yaw,
    onGround: inp.onGround,
    justEnteredFreefall: false,
    justDeployed: false,
    justLanded: false,
    fallDamage: 0,
    landedSoft: false,
  };

  if (inp.inInterior) {
    state.phase = 'none';
    state.deployT = 0;
    return passthrough;
  }

  // Trigger freefall when airborne high above ground and descending past jump apex
  if (state.phase === 'none') {
    if (!inp.onGround && alt >= 4.5 && inp.vy <= -5.2) {
      state.phase = 'freefall';
      state.fallStartY = inp.y;
      state.deployT = 0;
      state.totalJumps += 1;
      passthrough.justEnteredFreefall = true;
    } else {
      state.verticalSpeed = inp.vy;
      state.glideSpeed = Math.hypot(inp.vx, inp.vz);
      return passthrough;
    }
  }

  let vx = inp.vx;
  let vy = inp.vy;
  let vz = inp.vz;
  let y = inp.y;
  let yaw = inp.yaw;
  let justDeployed = false;

  // Deploy parachute while in freefall
  if (state.phase === 'freefall' && inp.deployPressed && state.hasParachute && alt > 2.2) {
    state.phase = 'gliding';
    state.deployT = 1.0;
    vy = Math.max(vy, -5.2);
    yaw = inp.camYaw;
    justDeployed = true;
  } else if (state.phase === 'gliding' && inp.cutPressed && alt > 4.0) {
    state.phase = 'freefall';
    state.deployT = 0;
  }

  if (state.phase === 'freefall') {
    // Realistic terminal velocity & skydiver tracking air control
    const gravity = 24.0;
    const termV = inp.forwardIn > 0.2 ? -42.0 : -34.0;
    vy = Math.max(termV, vy - gravity * cdt);

    const sinY = Math.sin(inp.camYaw);
    const cosY = Math.cos(inp.camYaw);
    const wishVx = (sinY * inp.forwardIn - cosY * inp.strafeIn) * 12.5;
    const wishVz = (cosY * inp.forwardIn + sinY * inp.strafeIn) * 12.5;
    const steerBlend = Math.min(1, cdt * 3.4);
    vx += (wishVx - vx) * steerBlend;
    vz += (wishVz - vz) * steerBlend;
    yaw = inp.camYaw;
    state.canopyTiltX += (inp.forwardIn * 0.45 - state.canopyTiltX) * Math.min(1, cdt * 5);
    state.canopyTiltZ += (-inp.strafeIn * 0.42 - state.canopyTiltZ) * Math.min(1, cdt * 5);
  } else if (state.phase === 'gliding') {
    // Ram-Air Parachute Canopy Gliding: steerable, flareable for precision rooftop landings!
    state.deployT = Math.max(0, state.deployT - cdt * 1.8);
    // Smooth steering via A/D + gentle camera alignment
    yaw -= inp.strafeIn * 1.45 * cdt;
    // Also nudge gently toward camera look when not actively turning
    if (Math.abs(inp.strafeIn) < 0.05) {
      let diff = inp.camYaw - yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yaw += diff * Math.min(1, cdt * 1.25);
    }
    const targetForward = inp.forwardIn > 0.15 ? 19.5 : inp.forwardIn < -0.15 ? 6.2 : 13.5;
    const targetSink = inp.forwardIn > 0.15 ? -7.2 : inp.forwardIn < -0.15 ? -2.3 : -4.4;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const targetVx = sinY * targetForward;
    const targetVz = cosY * targetForward;
    const blend = Math.min(1, cdt * 4.2);
    vx += (targetVx - vx) * blend;
    vz += (targetVz - vz) * blend;
    vy += (targetSink - vy) * Math.min(1, cdt * 5.0);

    state.canopyTiltX += (inp.forwardIn * 0.24 - state.canopyTiltX) * Math.min(1, cdt * 6);
    state.canopyTiltZ += (-inp.strafeIn * 0.38 - state.canopyTiltZ) * Math.min(1, cdt * 6);
  }

  y += vy * cdt;
  state.verticalSpeed = vy;
  state.glideSpeed = Math.hypot(vx, vz);

  // Touchdown check on ground OR any walkable building rooftop!
  if (y <= inp.groundY + 0.06) {
    const wasGliding = state.phase === 'gliding';
    const impactSpeed = Math.abs(vy);
    const dropHeight = Math.max(0, state.fallStartY - inp.groundY);
    y = inp.groundY;
    vy = 0;
    vx *= wasGliding ? 0.32 : 0.15;
    vz *= wasGliding ? 0.32 : 0.15;
    state.phase = 'none';
    state.deployT = 0;
    state.altitude = 0;

    let fallDamage = 0;
    if (!wasGliding && (impactSpeed > 15 || dropHeight > 12)) {
      fallDamage = Math.min(100, Math.round(Math.max((impactSpeed - 13) * 4.5, (dropHeight - 10) * 1.8)));
    }

    return {
      active: true,
      vx,
      vy,
      vz,
      y,
      yaw,
      onGround: true,
      justEnteredFreefall: passthrough.justEnteredFreefall,
      justDeployed,
      justLanded: true,
      fallDamage,
      landedSoft: wasGliding,
    };
  }

  return {
    active: true,
    vx,
    vy,
    vz,
    y,
    yaw,
    onGround: false,
    justEnteredFreefall: passthrough.justEnteredFreefall,
    justDeployed,
    justLanded: false,
    fallDamage: 0,
    landedSoft: false,
  };
}
