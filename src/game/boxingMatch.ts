// Pure deterministic Boxing Ring Match engine (zero Three.js dependencies).
// Drives sanctioned 3-round boxing bouts inside San Nova boxing gyms:
// selectable opponent weight classes, telegraphed boxing AI (footwork, guard, jab/hook windup),
// ring rope boundary clamping, stamina management, knockdowns, KO & decision outcomes, and cash purses.

export type BoxingTierId = 'amateur' | 'contender' | 'champion';

export interface BoxingTierSpec {
  readonly id: BoxingTierId;
  readonly title: string;
  readonly opponentName: string;
  readonly nickname: string;
  readonly weightClass: string;
  readonly purse: number;
  readonly entryFee: number;
  readonly opponentMaxHp: number;
  readonly punchDamage: number;
  readonly heavyDamage: number;
  readonly moveSpeed: number;
  readonly attackCooldown: number;
  readonly windupSec: number;
  readonly guardChance: number;
  readonly shortsHex: number;
  readonly glovesHex: number;
}

export const BOXING_TIERS: readonly BoxingTierSpec[] = [
  {
    id: 'amateur',
    title: 'Amateur Sparring',
    opponentName: 'Mateo "Kid" Vega',
    nickname: 'El Rayo',
    weightClass: 'Welterweight · 3 Rounds',
    purse: 150,
    entryFee: 0,
    opponentMaxHp: 90,
    punchDamage: 7,
    heavyDamage: 12,
    moveSpeed: 2.35,
    attackCooldown: 1.55,
    windupSec: 0.46,
    guardChance: 0.22,
    shortsHex: 0x2563eb,
    glovesHex: 0xdc2626,
  },
  {
    id: 'contender',
    title: 'Contender Bout',
    opponentName: 'Darius "Iron" Vance',
    nickname: 'The Anvil',
    weightClass: 'Middleweight · 3 Rounds',
    purse: 400,
    entryFee: 50,
    opponentMaxHp: 135,
    punchDamage: 11,
    heavyDamage: 18,
    moveSpeed: 2.75,
    attackCooldown: 1.22,
    windupSec: 0.38,
    guardChance: 0.34,
    shortsHex: 0x15803d,
    glovesHex: 0xf59e0b,
  },
  {
    id: 'champion',
    title: 'San Nova Title Fight',
    opponentName: 'Hector "El Campeon" Cruz',
    nickname: 'Undisputed',
    weightClass: 'Heavyweight · 3 Rounds',
    purse: 900,
    entryFee: 120,
    opponentMaxHp: 185,
    punchDamage: 15,
    heavyDamage: 24,
    moveSpeed: 3.05,
    attackCooldown: 0.98,
    windupSec: 0.32,
    guardChance: 0.44,
    shortsHex: 0x991b1b,
    glovesHex: 0xeab308,
  },
];

export interface BoxingRingBounds {
  cx: number;
  cz: number;
  y: number;
  halfW: number;
  halfD: number;
}

export type BoxingPhase = 'intro' | 'fighting' | 'round_break' | 'victory_ko' | 'victory_decision' | 'defeat_ko' | 'defeat_decision';
export type BoxerAiState = 'stalk' | 'circle' | 'guard' | 'windup' | 'punch' | 'recover' | 'stunned' | 'down';

export interface BoxingMatchState {
  tier: BoxingTierSpec;
  ring: BoxingRingBounds;
  phase: BoxingPhase;
  round: number;
  maxRounds: number;
  roundTimeLeft: number;
  roundDuration: number;
  phaseTimer: number;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerPoints: number;
  playerKnockdowns: number;
  opponentHp: number;
  opponentMaxHp: number;
  opponentPoints: number;
  opponentKnockdowns: number;
  opponentX: number;
  opponentZ: number;
  opponentYaw: number;
  aiState: BoxerAiState;
  aiTimer: number;
  aiAttackCd: number;
  aiStrafeDir: 1 | -1;
  aiHeavySwing: boolean;
  aiHitLanded: boolean;
  playerCombo: number;
  comboTimer: number;
  lastCallout: string;
  payoutAwarded: boolean;
  rngState: number;
}

export interface BoxingStepInput {
  playerX: number;
  playerZ: number;
  playerGuarding: boolean;
}

export interface BoxingStepEvents {
  bellRing: boolean;
  opponentTelegraph: boolean;
  opponentLandedHit: boolean;
  opponentHitBlocked: boolean;
  playerDamageTaken: number;
  matchEnded: boolean;
  payoutCash: number;
  callout?: string;
}

export interface BoxingPunchResult {
  inRange: boolean;
  hit: boolean;
  blocked: boolean;
  damage: number;
  knockdown: boolean;
  ko: boolean;
  payoutCash: number;
  callout: string;
}

export function getBoxingTier(id: BoxingTierId): BoxingTierSpec {
  return BOXING_TIERS.find((t) => t.id === id) ?? BOXING_TIERS[0];
}

function nextRand(state: BoxingMatchState): number {
  state.rngState = (state.rngState * 1664525 + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

export function clampInsideRing(
  ring: BoxingRingBounds,
  x: number,
  z: number,
  margin = 0.55,
): { x: number; z: number } {
  const hw = Math.max(0.6, ring.halfW - margin);
  const hd = Math.max(0.6, ring.halfD - margin);
  return {
    x: Math.max(ring.cx - hw, Math.min(ring.cx + hw, x)),
    z: Math.max(ring.cz - hd, Math.min(ring.cz + hd, z)),
  };
}

export function createBoxingMatch(
  tierId: BoxingTierId,
  ring: BoxingRingBounds,
  playerHp = 100,
  seed = 777,
): BoxingMatchState {
  const tier = getBoxingTier(tierId);
  return {
    tier,
    ring,
    phase: 'intro',
    round: 1,
    maxRounds: 3,
    roundTimeLeft: 45,
    roundDuration: 45,
    phaseTimer: 1.4,
    playerHp: Math.max(40, Math.min(100, Math.round(playerHp))),
    playerMaxHp: 100,
    playerStamina: 100,
    playerPoints: 0,
    playerKnockdowns: 0,
    opponentHp: tier.opponentMaxHp,
    opponentMaxHp: tier.opponentMaxHp,
    opponentPoints: 0,
    opponentKnockdowns: 0,
    opponentX: ring.cx,
    opponentZ: ring.cz - Math.min(1.85, ring.halfD * 0.62),
    opponentYaw: 0,
    aiState: 'stalk',
    aiTimer: 0.4,
    aiAttackCd: 0.85,
    aiStrafeDir: 1,
    aiHeavySwing: false,
    aiHitLanded: false,
    playerCombo: 0,
    comboTimer: 0,
    lastCallout: `ROUND 1 — ${tier.opponentName.toUpperCase()}`,
    payoutAwarded: false,
    rngState: seed >>> 0 || 1337,
  };
}

export function registerPlayerPunchOnBoxer(
  state: BoxingMatchState,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  baseDamage: number,
  isHeavy = false,
  gloveBonus = 0,
): BoxingPunchResult {
  if (state.phase !== 'fighting' || state.aiState === 'down') {
    return { inRange: false, hit: false, blocked: false, damage: 0, knockdown: false, ko: false, payoutCash: 0, callout: '' };
  }
  const dx = state.opponentX - playerX;
  const dz = state.opponentZ - playerZ;
  const dist = Math.hypot(dx, dz);
  const reach = isHeavy ? 2.45 : 2.2;
  if (dist > reach) {
    return { inRange: false, hit: false, blocked: false, damage: 0, knockdown: false, ko: false, payoutCash: 0, callout: '' };
  }
  const fx = Math.sin(playerYaw);
  const fz = Math.cos(playerYaw);
  const dot = (dx * fx + dz * fz) / (dist || 1);
  if (dot < 0.28) {
    return { inRange: false, hit: false, blocked: false, damage: 0, knockdown: false, ko: false, payoutCash: 0, callout: '' };
  }

  const staminaCost = isHeavy ? 14 : 8;
  state.playerStamina = Math.max(0, state.playerStamina - staminaCost);

  const counterBonus = state.aiState === 'windup' ? 1.3 : 1.0;
  const blocked = state.aiState === 'guard' && !isHeavy;
  const rawDmg = (baseDamage + gloveBonus) * (isHeavy ? 1.25 : 1.0) * counterBonus;
  const damage = Math.max(2, Math.round(blocked ? rawDmg * 0.25 : rawDmg));

  state.opponentHp = Math.max(0, state.opponentHp - damage);
  state.playerPoints += blocked ? 1 : isHeavy ? 4 : 2;

  // Knockback inside ring ropes
  const nx = dist > 0.01 ? dx / dist : fx;
  const nz = dist > 0.01 ? dz / dist : fz;
  const push = blocked ? 0.18 : isHeavy ? 0.52 : 0.32;
  const clamped = clampInsideRing(state.ring, state.opponentX + nx * push, state.opponentZ + nz * push);
  state.opponentX = clamped.x;
  state.opponentZ = clamped.z;

  if (!blocked) {
    state.playerCombo += 1;
    state.comboTimer = 2.4;
    if (counterBonus > 1.0 || isHeavy || state.playerCombo >= 3) {
      state.aiState = 'stunned';
      state.aiTimer = isHeavy ? 0.55 : 0.36;
      state.aiHitLanded = false;
    }
  }

  let knockdown = false;
  let ko = false;
  let payoutCash = 0;
  let callout = blocked
    ? 'BLOCKED!'
    : counterBonus > 1.0
      ? `COUNTER PUNCH! -${damage}`
      : state.playerCombo >= 3
        ? `${state.playerCombo}x COMBO! -${damage}`
        : isHeavy
          ? `HEAVY HOOK! -${damage}`
          : `CLEAN JAB! -${damage}`;

  if (state.opponentHp <= 0) {
    ko = true;
    knockdown = true;
    state.opponentKnockdowns += 1;
    state.aiState = 'down';
    state.aiTimer = 99;
    state.phase = 'victory_ko';
    state.phaseTimer = 4.5;
    if (!state.payoutAwarded) {
      state.payoutAwarded = true;
      payoutCash = state.tier.purse;
    }
    callout = `KNOCKOUT! YOU WIN $${state.tier.purse.toLocaleString()}!`;
  }

  state.lastCallout = callout;
  return { inRange: true, hit: true, blocked, damage, knockdown, ko, payoutCash, callout };
}

export function stepBoxingMatch(
  state: BoxingMatchState,
  input: BoxingStepInput,
  dt: number,
): BoxingStepEvents {
  const events: BoxingStepEvents = {
    bellRing: false,
    opponentTelegraph: false,
    opponentLandedHit: false,
    opponentHitBlocked: false,
    playerDamageTaken: 0,
    matchEnded: false,
    payoutCash: 0,
  };

  const cdt = Math.min(Math.max(dt, 0), 0.05);

  // Passive stamina regeneration when not spamming punches
  state.playerStamina = Math.min(100, state.playerStamina + (input.playerGuarding ? 11 : 19) * cdt);
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - cdt);
    if (state.comboTimer <= 0) state.playerCombo = 0;
  }

  // Face the player during active & break phases
  const dx = input.playerX - state.opponentX;
  const dz = input.playerZ - state.opponentZ;
  const dist = Math.hypot(dx, dz) || 0.001;
  if (state.aiState !== 'down') {
    state.opponentYaw = Math.atan2(dx, dz);
  }

  if (state.phase === 'intro') {
    state.phaseTimer -= cdt;
    if (state.phaseTimer <= 0) {
      state.phase = 'fighting';
      events.bellRing = true;
      state.lastCallout = `ROUND ${state.round} — FIGHT!`;
      events.callout = state.lastCallout;
    }
    return events;
  }

  if (state.phase === 'round_break') {
    state.phaseTimer -= cdt;
    if (state.phaseTimer <= 0) {
      state.round += 1;
      state.roundTimeLeft = state.roundDuration;
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 18);
      state.opponentHp = Math.min(state.opponentMaxHp, state.opponentHp + Math.round(state.opponentMaxHp * 0.12));
      state.playerStamina = 100;
      state.aiState = 'stalk';
      state.aiTimer = 0.5;
      state.aiAttackCd = 0.8;
      state.phase = 'fighting';
      events.bellRing = true;
      state.lastCallout = `ROUND ${state.round} — FIGHT!`;
      events.callout = state.lastCallout;
    }
    return events;
  }

  if (state.phase !== 'fighting') {
    return events;
  }

  // Round timer
  state.roundTimeLeft = Math.max(0, state.roundTimeLeft - cdt);
  if (state.roundTimeLeft <= 0) {
    events.bellRing = true;
    if (state.round < state.maxRounds) {
      state.phase = 'round_break';
      state.phaseTimer = 2.4;
      state.aiState = 'guard';
      state.lastCallout = `END OF ROUND ${state.round} — CATCH YOUR BREATH`;
      events.callout = state.lastCallout;
    } else {
      const playerPct = state.playerHp / state.playerMaxHp;
      const oppPct = state.opponentHp / state.opponentMaxHp;
      const playerScore = state.playerPoints + playerPct * 35;
      const oppScore = state.opponentPoints + oppPct * 35;
      if (playerScore >= oppScore) {
        state.phase = 'victory_decision';
        if (!state.payoutAwarded) {
          state.payoutAwarded = true;
          events.payoutCash = state.tier.purse;
        }
        state.lastCallout = `UNANIMOUS DECISION! YOU WIN $${state.tier.purse.toLocaleString()}!`;
      } else {
        state.phase = 'defeat_decision';
        state.lastCallout = `DECISION LOSS — ${state.tier.opponentName.toUpperCase()} WINS ON POINTS`;
      }
      events.matchEnded = true;
      events.callout = state.lastCallout;
    }
    return events;
  }

  // Opponent Boxing AI state machine
  state.aiTimer = Math.max(0, state.aiTimer - cdt);
  state.aiAttackCd = Math.max(0, state.aiAttackCd - cdt);
  const nx = dx / dist;
  const nz = dz / dist;
  const px = -nz * state.aiStrafeDir;
  const pz = nx * state.aiStrafeDir;

  switch (state.aiState) {
    case 'stunned': {
      if (state.aiTimer <= 0) {
        state.aiState = nextRand(state) < state.tier.guardChance ? 'guard' : 'circle';
        state.aiTimer = 0.65;
      }
      break;
    }
    case 'guard': {
      // Backpedal slightly while holding gloves up
      if (dist < 1.5) {
        const moved = clampInsideRing(state.ring, state.opponentX - nx * 0.9 * cdt, state.opponentZ - nz * 0.9 * cdt);
        state.opponentX = moved.x;
        state.opponentZ = moved.z;
      }
      if (state.aiTimer <= 0) {
        state.aiState = 'stalk';
        state.aiTimer = 0.8;
      }
      break;
    }
    case 'windup': {
      // Step slightly forward into range while telegraphing punch
      if (dist > 1.55) {
        const moved = clampInsideRing(state.ring, state.opponentX + nx * state.tier.moveSpeed * 0.55 * cdt, state.opponentZ + nz * state.tier.moveSpeed * 0.55 * cdt);
        state.opponentX = moved.x;
        state.opponentZ = moved.z;
      }
      if (state.aiTimer <= 0) {
        state.aiState = 'punch';
        state.aiTimer = 0.24;
        state.aiHitLanded = false;
      }
      break;
    }
    case 'punch': {
      if (!state.aiHitLanded && dist <= 2.15) {
        state.aiHitLanded = true;
        const raw = state.aiHeavySwing ? state.tier.heavyDamage : state.tier.punchDamage;
        const blocked = input.playerGuarding;
        const dmg = blocked ? Math.max(1, Math.round(raw * 0.22)) : raw;
        state.playerHp = Math.max(0, state.playerHp - dmg);
        state.opponentPoints += blocked ? 1 : state.aiHeavySwing ? 4 : 2;
        events.opponentLandedHit = true;
        events.opponentHitBlocked = blocked;
        events.playerDamageTaken = dmg;
        state.lastCallout = blocked ? 'BLOCKED!' : state.aiHeavySwing ? `CAUGHT BY HEAVY HOOK! -${dmg}` : `HIT! -${dmg}`;
        events.callout = state.lastCallout;
        if (state.playerHp <= 0) {
          state.playerKnockdowns += 1;
          state.phase = 'defeat_ko';
          events.matchEnded = true;
          events.bellRing = true;
          state.lastCallout = `KNOCKED OUT BY ${state.tier.opponentName.toUpperCase()}!`;
          events.callout = state.lastCallout;
          return events;
        }
      }
      if (state.aiTimer <= 0) {
        state.aiState = 'recover';
        state.aiTimer = state.aiHeavySwing ? 0.52 : 0.34;
        state.aiAttackCd = state.tier.attackCooldown * (0.85 + nextRand(state) * 0.35);
      }
      break;
    }
    case 'recover': {
      const moved = clampInsideRing(
        state.ring,
        state.opponentX + px * state.tier.moveSpeed * 0.45 * cdt,
        state.opponentZ + pz * state.tier.moveSpeed * 0.45 * cdt,
      );
      state.opponentX = moved.x;
      state.opponentZ = moved.z;
      if (state.aiTimer <= 0) {
        state.aiState = nextRand(state) < state.tier.guardChance ? 'guard' : 'circle';
        state.aiTimer = 0.6 + nextRand(state) * 0.55;
        if (nextRand(state) < 0.5) state.aiStrafeDir = state.aiStrafeDir === 1 ? -1 : 1;
      }
      break;
    }
    case 'circle': {
      const targetDist = 1.85;
      const radial = dist > targetDist + 0.35 ? 0.65 : dist < targetDist - 0.35 ? -0.55 : 0;
      const spd = state.tier.moveSpeed * 0.85;
      const moved = clampInsideRing(
        state.ring,
        state.opponentX + (nx * radial + px * 0.85) * spd * cdt,
        state.opponentZ + (nz * radial + pz * 0.85) * spd * cdt,
      );
      state.opponentX = moved.x;
      state.opponentZ = moved.z;
      if (dist <= 2.25 && state.aiAttackCd <= 0) {
        state.aiHeavySwing = nextRand(state) < 0.32;
        state.aiState = 'windup';
        state.aiTimer = state.tier.windupSec * (state.aiHeavySwing ? 1.25 : 1.0);
        events.opponentTelegraph = true;
      } else if (state.aiTimer <= 0) {
        state.aiState = 'stalk';
        state.aiTimer = 0.85;
      }
      break;
    }
    case 'stalk':
    default: {
      if (dist > 1.75) {
        const moved = clampInsideRing(
          state.ring,
          state.opponentX + (nx * 0.92 + px * 0.28) * state.tier.moveSpeed * cdt,
          state.opponentZ + (nz * 0.92 + pz * 0.28) * state.tier.moveSpeed * cdt,
        );
        state.opponentX = moved.x;
        state.opponentZ = moved.z;
      } else if (dist < 1.15) {
        const moved = clampInsideRing(
          state.ring,
          state.opponentX - nx * state.tier.moveSpeed * 0.6 * cdt,
          state.opponentZ - nz * state.tier.moveSpeed * 0.6 * cdt,
        );
        state.opponentX = moved.x;
        state.opponentZ = moved.z;
      }
      if (dist <= 2.25 && state.aiAttackCd <= 0) {
        state.aiHeavySwing = nextRand(state) < 0.34;
        state.aiState = 'windup';
        state.aiTimer = state.tier.windupSec * (state.aiHeavySwing ? 1.22 : 1.0);
        events.opponentTelegraph = true;
      } else if (state.aiTimer <= 0) {
        state.aiState = nextRand(state) < state.tier.guardChance ? 'guard' : 'circle';
        state.aiTimer = 0.65 + nextRand(state) * 0.55;
      }
      break;
    }
  }

  return events;
}
