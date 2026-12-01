// Pure deterministic San Nova PD Investigation, Witness Dispatch & Search-Zone Logic.
// Replaces instant omniscient wanted stars with realistic witness reporting,
// Last Known Position (LKP) canvassing, line-of-sight pursuit, and vehicle disguise cooldowns.

export type PolicePhase =
  | 'clear'
  | 'witness_reporting' // A civilian witnessed a crime and is calling 911 (short delay before dispatch)
  | 'investigating'     // Units dispatched to crime scene / LKP, scanning the area with vision cones
  | 'pursuit'           // Active visual contact — units actively chasing/engaging
  | 'searching';        // Visual broken — officers sweep shrinking perimeter around LKP

export interface PoliceInvestigationState {
  phase: PolicePhase;
  lkpX: number;
  lkpZ: number;
  searchRadius: number;
  witnessTimer: number;         // seconds remaining before 911 report completes
  pendingStars: number;
  pendingReason: string;
  phaseTimer: number;           // elapsed seconds in current phase
  losHoldSec: number;           // continuous seconds cops have held visual (needed to re-ID disguised vehicle)
  lastKnownVehicleId: number | null; // null = on foot
  vehicleDisguised: boolean;    // player switched vehicle out of police sight
  lastRadioChatter: string;
  chatterCooldown: number;
}

export interface ReportCrimeInput {
  x: number;
  z: number;
  severity: number;             // 1..5 stars
  reason: string;
  directCopWitness: boolean;    // cop directly saw the offense -> instant pursuit
  civilianWitnessNear: boolean; // civilian nearby to dial 911
  currentWanted: number;
  vehicleId: number | null;
}

export interface ReportCrimeResult {
  newWanted: number;
  radioBanner: string | null;
  startedWitnessCall: boolean;
}

export interface PoliceStepInput {
  dt: number;
  wanted: number;
  inInterior: boolean;
  playerX: number;
  playerZ: number;
  playerVehicleId: number | null;
  playerCrouching: boolean;
  copDirectSight: boolean;      // at least one officer/cruiser/heli has clear LOS in vision cone
  copProximitySight: boolean;   // officer is right next to player (< 16m)
  copAtLkp: boolean;            // at least one officer has arrived near LKP to canvass
}

export interface PoliceStepResult {
  wantedDelta: number;          // +1..5 on witness dispatch, -1 on evasion tick, 0 otherwise
  clearWanted: boolean;
  radioMessage: string | null;
  hudStatus: {
    phase: PolicePhase;
    label: string;
    detail: string;
    lkpX: number;
    lkpZ: number;
    searchRadius: number;
    disguised: boolean;
    progress01: number;         // evasion or witness-call progress
  } | null;
}

export function createPoliceInvestigationState(): PoliceInvestigationState {
  return {
    phase: 'clear',
    lkpX: 0,
    lkpZ: 0,
    searchRadius: 60,
    witnessTimer: 0,
    pendingStars: 0,
    pendingReason: '',
    phaseTimer: 0,
    losHoldSec: 0,
    lastKnownVehicleId: null,
    vehicleDisguised: false,
    lastRadioChatter: '',
    chatterCooldown: 0,
  };
}

export function resetPoliceInvestigation(st: PoliceInvestigationState): void {
  st.phase = 'clear';
  st.witnessTimer = 0;
  st.pendingStars = 0;
  st.pendingReason = '';
  st.phaseTimer = 0;
  st.losHoldSec = 0;
  st.lastKnownVehicleId = null;
  st.vehicleDisguised = false;
  st.lastRadioChatter = '';
}

/**
 * Registers a criminal act into the investigation pipeline.
 * - Direct cop witness or heavy felony (severity >= 3): immediate pursuit/investigation.
 * - Unseen minor/moderate crime with civilian witness nearby: 911 witness call delay (2.8s).
 * - Unseen minor crime with zero witnesses in remote farm/alley: no instant magic stars!
 */
export function registerCrimeIncident(
  st: PoliceInvestigationState,
  inp: ReportCrimeInput,
): ReportCrimeResult {
  const sev = Math.max(1, Math.min(5, Math.round(inp.severity)));

  // Severe crimes (gunfire on cops, bank robbery, explosions) or direct police witness escalate immediately
  if (inp.directCopWitness || sev >= 3 || inp.currentWanted > 0) {
    const newWanted = Math.max(inp.currentWanted, sev);
    st.lkpX = inp.x;
    st.lkpZ = inp.z;
    st.searchRadius = 55 + newWanted * 18;
    st.witnessTimer = 0;
    st.pendingStars = 0;
    st.lastKnownVehicleId = inp.vehicleId;
    st.vehicleDisguised = false;
    st.phase = inp.directCopWitness ? 'pursuit' : 'investigating';
    st.phaseTimer = 0;
    const msg = inp.directCopWitness
      ? `SNPD Dispatch: Officer visually confirms ${inp.reason} — units in active pursuit!`
      : `SNPD Dispatch: All units respond to ${inp.reason} — canvassing crime scene.`;
    st.lastRadioChatter = msg;
    return { newWanted, radioBanner: msg, startedWitnessCall: false };
  }

  // No cop directly saw it & wanted === 0: requires a civilian witness nearby to call 911!
  if (!inp.civilianWitnessNear) {
    return { newWanted: 0, radioBanner: null, startedWitnessCall: false };
  }

  st.phase = 'witness_reporting';
  st.lkpX = inp.x;
  st.lkpZ = inp.z;
  st.searchRadius = 58 + sev * 14;
  st.pendingStars = Math.max(st.pendingStars, sev);
  st.pendingReason = inp.reason;
  st.lastKnownVehicleId = inp.vehicleId;
  st.vehicleDisguised = false;
  if (st.witnessTimer <= 0) {
    st.witnessTimer = 2.8;
  }
  const msg = `Witness dialing 911 (${inp.reason}) — leave the scene before dispatch locks on!`;
  st.lastRadioChatter = msg;
  return { newWanted: 0, radioBanner: msg, startedWitnessCall: true };
}

/**
 * Checks whether an officer at (copX, copZ, copYaw) has the suspect inside a realistic
 * directional field-of-view cone (or close-range peripheral awareness).
 */
export function isWithinPoliceVisionCone(
  copX: number,
  copZ: number,
  copYaw: number,
  targetX: number,
  targetZ: number,
  maxRange: number,
  disguised: boolean,
): boolean {
  const dx = targetX - copX;
  const dz = targetZ - copZ;
  const dist = Math.hypot(dx, dz);
  const effRange = disguised ? maxRange * 0.56 : maxRange;
  if (dist > effRange) return false;
  if (dist < (disguised ? 9.5 : 14.5)) return true; // Close-range peripheral notice
  const fx = Math.sin(copYaw);
  const fz = Math.cos(copYaw);
  const dot = (dx / dist) * fx + (dz / dist) * fz;
  // ~116° forward visual cone (cos 58° ≈ 0.53)
  return dot >= 0.52;
}

/** Advances the police investigation state machine by dt seconds. */
export function stepPoliceInvestigation(
  st: PoliceInvestigationState,
  inp: PoliceStepInput,
): PoliceStepResult {
  const dt = Math.max(0, inp.dt);
  st.chatterCooldown = Math.max(0, st.chatterCooldown - dt);

  let wantedDelta = 0;
  let clearWanted = false;
  let radioMessage: string | null = null;

  // 1. Pending 911 witness call countdown
  if (st.phase === 'witness_reporting' && inp.wanted === 0) {
    st.witnessTimer -= dt;
    const distFromScene = Math.hypot(inp.playerX - st.lkpX, inp.playerZ - st.lkpZ);
    // If player quickly slips far away (> 75m) before the witness finishes describing them, call goes cold!
    if (distFromScene > 82) {
      resetPoliceInvestigation(st);
      return {
        wantedDelta: 0,
        clearWanted: false,
        radioMessage: 'Witness lost sight of you — 911 report incomplete.',
        hudStatus: null,
      };
    }
    if (st.witnessTimer <= 0) {
      const stars = Math.max(1, st.pendingStars);
      st.phase = 'investigating';
      st.phaseTimer = 0;
      st.pendingStars = 0;
      wantedDelta = stars;
      radioMessage = `SNPD Dispatch: 911 report logged (${st.pendingReason || 'disturbance'}) — patrol cars investigating scene!`;
      st.lastRadioChatter = radioMessage;
    } else {
      return {
        wantedDelta: 0,
        clearWanted: false,
        radioMessage: null,
        hudStatus: {
          phase: 'witness_reporting',
          label: 'WITNESS CALLING 911',
          detail: `Flee area (${Math.ceil(st.witnessTimer)}s)`,
          lkpX: st.lkpX,
          lkpZ: st.lkpZ,
          searchRadius: st.searchRadius,
          disguised: false,
          progress01: Math.max(0, Math.min(1, 1 - st.witnessTimer / 2.8)),
        },
      };
    }
  }

  const effectiveWanted = Math.max(0, inp.wanted + wantedDelta);
  if (effectiveWanted <= 0) {
    if (st.phase !== 'clear') resetPoliceInvestigation(st);
    return { wantedDelta, clearWanted: false, radioMessage, hudStatus: null };
  }

  // Track vehicle disguise: switching vehicles (or exiting to a different vehicle) out of visual contact hides your APB!
  const visualContactRaw = !inp.inInterior && (inp.copDirectSight || inp.copProximitySight);
  if (!visualContactRaw && inp.playerVehicleId !== st.lastKnownVehicleId && st.phase !== 'pursuit') {
    if (!st.vehicleDisguised) {
      st.vehicleDisguised = true;
      if (st.chatterCooldown <= 0) {
        radioMessage = inp.playerVehicleId !== null
          ? 'Switched vehicles out of sight — APB vehicle description broken!'
          : 'Ditched suspect vehicle out of sight — officers searching for old car!';
        st.chatterCooldown = 6;
      }
    }
  }

  // Re-identification check: if disguised, cops need 1.1s of clear visual hold (or immediate close proximity) to ID you
  let confirmedSight = visualContactRaw;
  if (visualContactRaw && st.vehicleDisguised && !inp.copProximitySight) {
    st.losHoldSec += dt;
    if (st.losHoldSec < 1.1) {
      confirmedSight = false;
    } else {
      st.vehicleDisguised = false;
      st.lastKnownVehicleId = inp.playerVehicleId;
      radioMessage = 'SNPD Patrol: Positive visual ID on suspect in new vehicle!';
    }
  } else if (!visualContactRaw) {
    st.losHoldSec = Math.max(0, st.losHoldSec - dt * 1.5);
  }

  if (confirmedSight) {
    const wasSearching = st.phase !== 'pursuit';
    st.phase = 'pursuit';
    st.phaseTimer = 0;
    st.lkpX = inp.playerX;
    st.lkpZ = inp.playerZ;
    st.lastKnownVehicleId = inp.playerVehicleId;
    st.vehicleDisguised = false;
    st.searchRadius = 60 + effectiveWanted * 18;
    if (wasSearching && st.chatterCooldown <= 0) {
      radioMessage = 'SNPD Air/Ground: Suspect spotted! Re-engaging pursuit!';
      st.chatterCooldown = 5.5;
    }
  } else {
    // Out of direct visual sight -> investigating crime scene or searching LKP perimeter
    if (st.phase === 'pursuit' || st.phase === 'clear') {
      st.phase = 'searching';
      st.phaseTimer = 0;
      if (st.chatterCooldown <= 0) {
        radioMessage = 'Line of sight broken — SNPD units sweeping Last Known Position.';
        st.chatterCooldown = 5.5;
      }
    }

    // Cooldown speed scales realistically: faster when crouching, disguised, or far from LKP
    const distFromLkp = Math.hypot(inp.playerX - st.lkpX, inp.playerZ - st.lkpZ);
    let evadeSpeed = 1.0;
    if (st.vehicleDisguised) evadeSpeed *= 1.38;
    if (inp.playerCrouching && !inp.inInterior) evadeSpeed *= 1.25;
    if (distFromLkp > st.searchRadius * 1.15) evadeSpeed *= 1.35;
    if (inp.inInterior) evadeSpeed *= 0.45; // Indoors slows passive fade while breach team stages

    st.phaseTimer += dt * evadeSpeed;
    // Slowly tighten search cone as cops finish sweeping LKP
    if (inp.copAtLkp || st.phase === 'searching') {
      st.searchRadius = Math.max(24, st.searchRadius - dt * 1.2);
    }

    const starDropSec = st.phase === 'investigating' ? 11 + effectiveWanted * 2.5 : 13 + effectiveWanted * 3.0;
    if (st.phaseTimer >= starDropSec) {
      st.phaseTimer = 0;
      wantedDelta -= 1;
      if (effectiveWanted - 1 <= 0) {
        clearWanted = true;
        resetPoliceInvestigation(st);
        radioMessage = 'All units stand down — suspect evaded San Nova PD.';
        return { wantedDelta, clearWanted, radioMessage, hudStatus: null };
      } else {
        radioMessage = 'Search cooling down — wanted level reduced.';
      }
    }
  }

  const starDropSec = st.phase === 'investigating' ? 11 + effectiveWanted * 2.5 : 13 + effectiveWanted * 3.0;
  const label =
    st.phase === 'pursuit'
      ? 'ACTIVE PURSUIT'
      : st.phase === 'investigating'
        ? 'CRIME SCENE INVESTIGATION'
        : 'POLICE SEARCHING LKP';
  const detail =
    st.phase === 'pursuit'
      ? 'Break line of sight to escape'
      : st.vehicleDisguised
        ? 'Vehicle unidentified — keep low profile'
        : `Evading (${Math.max(1, Math.ceil(starDropSec - st.phaseTimer))}s)`;

  return {
    wantedDelta,
    clearWanted,
    radioMessage,
    hudStatus: {
      phase: st.phase,
      label,
      detail,
      lkpX: st.lkpX,
      lkpZ: st.lkpZ,
      searchRadius: Math.round(st.searchRadius),
      disguised: st.vehicleDisguised,
      progress01: st.phase === 'pursuit' ? 0 : Math.max(0, Math.min(1, st.phaseTimer / starDropSec)),
    },
  };
}
