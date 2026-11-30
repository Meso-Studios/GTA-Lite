// Pure deterministic LSPD Indoor Tactical Breach State Machine.
// Ensures police take realistic staging & ramming time before breaching a building
// instead of spawning instantaneously on top of the player.

export type PoliceBreachStage = 'idle' | 'perimeter' | 'stacking' | 'breaching' | 'cooldown';

export interface PoliceBreachState {
  stage: PoliceBreachStage;
  timer: number;
  totalDuration: number;
  wave: number;
  knockCount: number;
  nextKnockAt: number;
  lastRoomKey: string;
}

export interface PoliceBreachStepInput {
  inInterior: boolean;
  roomKey: string;
  wanted: number;
  activeIndoorCops: number;
  dt: number;
}

export interface PoliceBreachStepResult {
  spawnBatch: number;
  playDoorRam: boolean;
  playBreachSlam: boolean;
  announcement: { text: string; tone: 'warn' | 'info' } | null;
  hudBanner: {
    stage: PoliceBreachStage;
    label: string;
    detail: string;
    remainingSec: number;
    progress01: number;
  } | null;
}

/** Realistic staging duration (seconds) before LSPD finishes surrounding the building and stacks up. */
export function computeBreachPerimeterSec(wanted: number, wave: number): number {
  const w = Math.max(1, Math.min(5, Math.floor(wanted)));
  if (wave === 0) {
    // Initial response: ~10.5s at 1 star down to ~6.0s at 5 stars (plus 3.5s stacking = 9.5s..14s total!)
    return Math.max(5.5, 11.8 - w * 1.15);
  }
  // Subsequent backup waves wait longer to regroup outside (~12s..18s + 3.5s stacking)
  return Math.max(11.0, 18.5 - w * 1.3);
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
}

export function stepPoliceBreach(
  state: PoliceBreachState,
  inp: PoliceBreachStepInput,
): PoliceBreachStepResult {
  const out: PoliceBreachStepResult = {
    spawnBatch: 0,
    playDoorRam: false,
    playBreachSlam: false,
    announcement: null,
    hudBanner: null,
  };

  if (!inp.inInterior || inp.wanted <= 0) {
    if (state.stage !== 'idle') resetPoliceBreach(state);
    return out;
  }

  // Entered a different building — restart staging cleanly so cops don't instantly teleport in
  if (state.lastRoomKey !== inp.roomKey) {
    resetPoliceBreach(state);
    state.lastRoomKey = inp.roomKey;
  }

  const maxIndoorCops = Math.min(6, inp.wanted + 1);
  if (inp.activeIndoorCops >= maxIndoorCops) {
    // Hold in cooldown while building is already saturated with officers
    state.stage = 'cooldown';
    state.timer = 2.5;
    state.totalDuration = 2.5;
    return out;
  }

  const dt = Math.max(0, inp.dt);

  if (state.stage === 'idle' || state.stage === 'cooldown') {
    const dur = computeBreachPerimeterSec(inp.wanted, state.wave);
    state.stage = 'perimeter';
    state.timer = dur;
    state.totalDuration = dur;
    state.knockCount = 0;
    state.nextKnockAt = 0;
    out.announcement = {
      text:
        state.wave === 0
          ? `LSPD units surrounding the building — breach in ~${Math.ceil(dur + BREACH_STACKING_SEC)}s!`
          : `LSPD backup regrouping outside — next breach in ~${Math.ceil(dur + BREACH_STACKING_SEC)}s`,
      tone: 'warn',
    };
  } else if (state.stage === 'perimeter') {
    state.timer -= dt;
    if (state.timer <= 0) {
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
  } else if (state.stage === 'stacking') {
    state.timer -= dt;
    // Audible heavy tactical door rams while stacking
    if (state.timer <= state.nextKnockAt && state.knockCount < 3 && state.timer > 0.25) {
      state.knockCount++;
      state.nextKnockAt = state.timer - 1.05;
      out.playDoorRam = true;
    }
    if (state.timer <= 0) {
      const remainingSlots = Math.max(1, maxIndoorCops - inp.activeIndoorCops);
      out.spawnBatch = Math.min(remainingSlots, inp.wanted >= 3 ? 2 : 1);
      out.playBreachSlam = true;
      out.announcement = {
        text: 'San Nova PD officers breached the doorway!',
        tone: 'warn',
      };
      state.wave++;
      const nextDur = computeBreachPerimeterSec(inp.wanted, state.wave);
      state.stage = 'perimeter';
      state.timer = nextDur;
      state.totalDuration = nextDur;
      state.knockCount = 0;
      state.nextKnockAt = 0;
      return out;
    }
  }

  // Build live HUD telemetry banner during perimeter & stacking stages
  if (state.stage === 'perimeter') {
    const totalRemaining = Math.max(0, state.timer + BREACH_STACKING_SEC);
    const fullCycle = state.totalDuration + BREACH_STACKING_SEC;
    out.hudBanner = {
      stage: 'perimeter',
      label: 'LSPD SURROUNDING BUILDING',
      detail: `Tactical breach in ${Math.ceil(totalRemaining)}s`,
      remainingSec: Math.ceil(totalRemaining),
      progress01: Math.max(0, Math.min(1, 1 - totalRemaining / Math.max(1, fullCycle))),
    };
  } else if (state.stage === 'stacking') {
    const rem = Math.max(0, state.timer);
    out.hudBanner = {
      stage: 'stacking',
      label: 'POLICE STACKING AT DOOR',
      detail: `BREACHING IN ${Math.max(1, Math.ceil(rem))}s — TAKE COVER`,
      remainingSec: Math.ceil(rem),
      progress01: Math.max(0, Math.min(1, 1 - rem / BREACH_STACKING_SEC)),
    };
  }

  return out;
}
