// Pure deterministic LSPD Indoor Tactical Breach State Machine.
// Ensures police take realistic staging & ramming time before breaching a building,
// AND in multi-story towers (Cathedral of Commerce, Apartment Towers, Homes) officers
// must clear and breach EVERY FLOOR sequentially up to the player's floor!

export type PoliceBreachStage = 'idle' | 'perimeter' | 'clearing_floors' | 'stacking' | 'breaching' | 'cooldown';

export interface PoliceBreachState {
  stage: PoliceBreachStage;
  timer: number;
  totalDuration: number;
  wave: number;
  knockCount: number;
  nextKnockAt: number;
  lastRoomKey: string;
  copCurrentFloor: number;   // 1-indexed floor officers have currently reached
  targetFloor: number;       // 1-indexed floor player is on
  perFloorDuration: number;  // seconds required to sweep each intermediate floor
}

export interface PoliceBreachStepInput {
  inInterior: boolean;
  roomKey: string;
  wanted: number;
  activeIndoorCops: number;
  dt: number;
  /** 1-indexed floor the player is currently on (1 = Ground, 2..6 = upper floors). Defaults to 1. */
  playerFloor?: number;
  /** Total navigable floors in this building. Defaults to 1. */
  totalFloors?: number;
}

export interface PoliceBreachStepResult {
  spawnBatch: number;
  spawnFloor: number;        // 1-indexed floor where officers breach in
  playDoorRam: boolean;
  playBreachSlam: boolean;
  announcement: { text: string; tone: 'warn' | 'info' } | null;
  hudBanner: {
    stage: PoliceBreachStage;
    label: string;
    detail: string;
    remainingSec: number;
    progress01: number;
    copFloor: number;
    targetFloor: number;
  } | null;
}

/** Realistic staging duration (seconds) before LSPD enters the ground lobby. */
export function computeBreachPerimeterSec(wanted: number, wave: number): number {
  const w = Math.max(1, Math.min(5, Math.floor(wanted)));
  if (wave === 0) {
    return Math.max(5.5, 11.8 - w * 1.15);
  }
  return Math.max(11.0, 18.5 - w * 1.3);
}

/** Realistic sweep + stairwell climb time (seconds) to breach each intermediate floor. */
export function computePerFloorClearSec(wanted: number): number {
  const w = Math.max(1, Math.min(5, Math.floor(wanted)));
  // ~11.5s per floor at 1 star down to ~7.5s per floor at 5 stars
  // So reaching Floor 6 of the 750ft Cathedral of Commerce takes 5 floors × ~8-11s + perimeter + stacking (~50-68s)!
  return Math.max(7.2, 12.2 - w * 0.95);
}

export const BREACH_STACKING_SEC = 3.6;

export function createPoliceBreachState(): PoliceBreachState {
  return {
    stage: 'idle',
    timer: 0,
    totalDuration: 0,
    wave: 0,
    knockCount: 0,
    nextKnockAt: 0,
    lastRoomKey: '',
    copCurrentFloor: 1,
    targetFloor: 1,
    perFloorDuration: 9.0,
  };
}

export function resetPoliceBreach(state: PoliceBreachState): void {
  state.stage = 'idle';
  state.timer = 0;
  state.totalDuration = 0;
  state.wave = 0;
  state.knockCount = 0;
  state.nextKnockAt = 0;
  state.lastRoomKey = '';
  state.copCurrentFloor = 1;
  state.targetFloor = 1;
  state.perFloorDuration = 9.0;
}

export function stepPoliceBreach(
  state: PoliceBreachState,
  inp: PoliceBreachStepInput,
): PoliceBreachStepResult {
  const playerFloor = Math.max(1, Math.round(inp.playerFloor ?? 1));
  const totalFloors = Math.max(playerFloor, Math.round(inp.totalFloors ?? 1));

  const out: PoliceBreachStepResult = {
    spawnBatch: 0,
    spawnFloor: playerFloor,
    playDoorRam: false,
    playBreachSlam: false,
    announcement: null,
    hudBanner: null,
  };

  if (!inp.inInterior || inp.wanted <= 0) {
    if (state.stage !== 'idle') resetPoliceBreach(state);
    return out;
  }

  // Entered a different building — restart staging cleanly from Floor 1
  if (state.lastRoomKey !== inp.roomKey) {
    resetPoliceBreach(state);
    state.lastRoomKey = inp.roomKey;
  }

  state.targetFloor = playerFloor;
  state.perFloorDuration = computePerFloorClearSec(inp.wanted);

  // If the player climbed to a HIGHER floor while cops were stacking on a lower floor,
  // officers must resume floor-by-floor clearing up the stairwell!
  if (state.stage === 'stacking' && playerFloor > state.copCurrentFloor) {
    state.stage = 'clearing_floors';
    state.timer = state.perFloorDuration;
    state.totalDuration = state.perFloorDuration;
    out.announcement = {
      text: `Suspect moved up to Floor ${playerFloor} — SNPD clearing stairwell from Floor ${state.copCurrentFloor}!`,
      tone: 'info',
    };
  }

  const maxIndoorCops = Math.min(totalFloors >= 4 ? 8 : 6, inp.wanted + 1);
  if (inp.activeIndoorCops >= maxIndoorCops) {
    state.stage = 'cooldown';
    state.timer = 2.5;
    state.totalDuration = 2.5;
    return out;
  }

  const dt = Math.max(0, inp.dt);
  const floorsAboveGround = Math.max(0, playerFloor - 1);

  if (state.stage === 'idle' || state.stage === 'cooldown') {
    const dur = computeBreachPerimeterSec(inp.wanted, state.wave);
    state.stage = 'perimeter';
    state.timer = dur;
    state.totalDuration = dur;
    state.copCurrentFloor = 1;
    state.knockCount = 0;
    state.nextKnockAt = 0;
    const estTotal = Math.ceil(dur + floorsAboveGround * state.perFloorDuration + BREACH_STACKING_SEC);
    out.announcement = {
      text:
        floorsAboveGround > 0
          ? `SNPD units breaching Lobby (1F) — clearing ${floorsAboveGround} floor${floorsAboveGround > 1 ? 's' : ''} up to Floor ${playerFloor} (~${estTotal}s)!`
          : state.wave === 0
            ? `SNPD units surrounding the building — breach in ~${estTotal}s!`
            : `SNPD backup regrouping outside — next breach in ~${estTotal}s`,
      tone: 'warn',
    };
  } else if (state.stage === 'perimeter') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.copCurrentFloor = 1;
      if (playerFloor > 1) {
        // Multi-story floor-by-floor sweep!
        state.stage = 'clearing_floors';
        state.timer = state.perFloorDuration;
        state.totalDuration = state.perFloorDuration;
        out.playDoorRam = true;
        out.announcement = {
          text: `SNPD breached Ground Lobby (1F) — sweeping floor by floor toward Floor ${playerFloor}!`,
          tone: 'warn',
        };
      } else {
        state.stage = 'stacking';
        state.timer = BREACH_STACKING_SEC;
        state.totalDuration = BREACH_STACKING_SEC;
        state.knockCount = 0;
        state.nextKnockAt = BREACH_STACKING_SEC - 0.35;
        out.playDoorRam = true;
        out.announcement = {
          text: 'SAN NOVA PD! Stacking up on the entrance — BREACH IMMINENT!',
          tone: 'warn',
        };
      }
    }
  } else if (state.stage === 'clearing_floors') {
    state.timer -= dt;
    if (state.timer <= 0) {
      if (state.copCurrentFloor < playerFloor) {
        state.copCurrentFloor += 1;
        out.playDoorRam = true;
        if (state.copCurrentFloor < playerFloor) {
          state.timer = state.perFloorDuration;
          state.totalDuration = state.perFloorDuration;
          out.announcement = {
            text: `SNPD cleared Floor ${state.copCurrentFloor - 1} — advancing up stairwell to Floor ${state.copCurrentFloor} (target: ${playerFloor}F)!`,
            tone: 'warn',
          };
        } else {
          // Officers have finally reached the player's floor! Now stack at the stairwell/elevator doors.
          state.stage = 'stacking';
          state.timer = BREACH_STACKING_SEC;
          state.totalDuration = BREACH_STACKING_SEC;
          state.knockCount = 0;
          state.nextKnockAt = BREACH_STACKING_SEC - 0.35;
          out.announcement = {
            text: `SNPD reached Floor ${playerFloor} stairwell doors — BREACH IMMINENT!`,
            tone: 'warn',
          };
        }
      } else {
        // Player descended to or below cops' current floor
        state.copCurrentFloor = playerFloor;
        state.stage = 'stacking';
        state.timer = BREACH_STACKING_SEC;
        state.totalDuration = BREACH_STACKING_SEC;
        state.knockCount = 0;
        state.nextKnockAt = BREACH_STACKING_SEC - 0.35;
      }
    }
  } else if (state.stage === 'stacking') {
    state.timer -= dt;
    if (state.timer <= state.nextKnockAt && state.knockCount < 3 && state.timer > 0.25) {
      state.knockCount++;
      state.nextKnockAt = state.timer - 1.05;
      out.playDoorRam = true;
    }
    if (state.timer <= 0) {
      const remainingSlots = Math.max(1, maxIndoorCops - inp.activeIndoorCops);
      out.spawnBatch = Math.min(remainingSlots, inp.wanted >= 3 ? 2 : 1);
      out.spawnFloor = playerFloor;
      out.playBreachSlam = true;
      out.announcement = {
        text:
          playerFloor > 1
            ? `San Nova PD tactical team breached onto Floor ${playerFloor}!`
            : 'San Nova PD officers breached the doorway!',
        tone: 'warn',
      };
      state.wave++;
      const nextDur = computeBreachPerimeterSec(inp.wanted, state.wave);
      state.stage = 'perimeter';
      state.timer = nextDur;
      state.totalDuration = nextDur;
      state.copCurrentFloor = 1;
      state.knockCount = 0;
      state.nextKnockAt = 0;
      return out;
    }
  }

  // Build live HUD telemetry banner during perimeter, clearing_floors & stacking stages
  if (state.stage === 'perimeter') {
    const remainingFloors = Math.max(0, playerFloor - 1);
    const totalRemaining = Math.max(0, state.timer + remainingFloors * state.perFloorDuration + BREACH_STACKING_SEC);
    const fullCycle = state.totalDuration + remainingFloors * state.perFloorDuration + BREACH_STACKING_SEC;
    out.hudBanner = {
      stage: 'perimeter',
      label: remainingFloors > 0 ? `SNPD BREACHING LOBBY (1F → ${playerFloor}F)` : 'SNPD SURROUNDING BUILDING',
      detail: `Estimated arrival on ${playerFloor}F in ${Math.ceil(totalRemaining)}s`,
      remainingSec: Math.ceil(totalRemaining),
      progress01: Math.max(0, Math.min(1, 1 - totalRemaining / Math.max(1, fullCycle))),
      copFloor: 1,
      targetFloor: playerFloor,
    };
  } else if (state.stage === 'clearing_floors') {
    const remainingSteps = Math.max(0, playerFloor - state.copCurrentFloor - 1);
    const totalRemaining = Math.max(0, state.timer + remainingSteps * state.perFloorDuration + BREACH_STACKING_SEC);
    const totalClimb = Math.max(1, (playerFloor - 1) * state.perFloorDuration + BREACH_STACKING_SEC);
    out.hudBanner = {
      stage: 'clearing_floors',
      label: `SNPD CLEARING FLOOR ${state.copCurrentFloor} OF ${playerFloor}`,
      detail: `Advancing up stairwell — ${Math.ceil(totalRemaining)}s to ${playerFloor}F`,
      remainingSec: Math.ceil(totalRemaining),
      progress01: Math.max(0, Math.min(1, 1 - totalRemaining / totalClimb)),
      copFloor: state.copCurrentFloor,
      targetFloor: playerFloor,
    };
  } else if (state.stage === 'stacking') {
    const rem = Math.max(0, state.timer);
    out.hudBanner = {
      stage: 'stacking',
      label: playerFloor > 1 ? `POLICE STACKING AT ${playerFloor}F DOORS` : 'POLICE STACKING AT DOOR',
      detail: `BREACHING IN ${Math.max(1, Math.ceil(rem))}s — TAKE COVER`,
      remainingSec: Math.ceil(rem),
      progress01: Math.max(0, Math.min(1, 1 - rem / BREACH_STACKING_SEC)),
      copFloor: playerFloor,
      targetFloor: playerFloor,
    };
  }

  return out;
}
