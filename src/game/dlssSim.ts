// Pure deterministic math for Simulated DLSS 5 (non-AI edge-directed super-resolution),
// expanded Camera Settings, and Realistic Anatomical Combat Ballistics.
// Zero Three.js dependencies so every rule is fast and unit-testable under node:test.

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export type DlssMode =
  | 'off'
  | 'native_aa'
  | 'ultra_quality'
  | 'quality'
  | 'balanced'
  | 'performance';

export interface DlssPreset {
  id: DlssMode;
  label: string;
  shortLabel: string;
  scale: number;
  defaultSharpness: number;
  description: string;
}

export const DLSS_ORDER: DlssMode[] = [
  'off',
  'native_aa',
  'ultra_quality',
  'quality',
  'balanced',
  'performance',
];

export const DLSS_PRESETS: Record<DlssMode, DlssPreset> = {
  off: {
    id: 'off',
    label: 'Off (Native)',
    shortLabel: 'OFF',
    scale: 1.0,
    defaultSharpness: 0.0,
    description: 'Native rendering without super-resolution reconstruction.',
  },
  native_aa: {
    id: 'native_aa',
    label: 'DLSS 5 Sim — Native AA',
    shortLabel: 'NATIVE AA',
    scale: 1.0,
    defaultSharpness: 0.45,
    description: '100% scale with edge-directed sub-pixel anti-aliasing & micro-detail sharpen.',
  },
  ultra_quality: {
    id: 'ultra_quality',
    label: 'DLSS 5 Sim — Ultra Quality',
    shortLabel: 'ULTRA Q',
    scale: 0.85,
    defaultSharpness: 0.6,
    description: '85% internal scale reconstructed with directional edge sharpening.',
  },
  quality: {
    id: 'quality',
    label: 'DLSS 5 Sim — Quality',
    shortLabel: 'QUALITY',
    scale: 0.75,
    defaultSharpness: 0.68,
    description: '75% internal scale with Contrast-Adaptive Super-Resolution (best balance).',
  },
  balanced: {
    id: 'balanced',
    label: 'DLSS 5 Sim — Balanced',
    shortLabel: 'BALANCED',
    scale: 0.67,
    defaultSharpness: 0.76,
    description: '67% internal scale for higher FPS with crisp edge reconstruction.',
  },
  performance: {
    id: 'performance',
    label: 'DLSS 5 Sim — Performance',
    shortLabel: 'PERF',
    scale: 0.55,
    defaultSharpness: 0.84,
    description: '55% internal scale maximizing frame rate via analytical super-resolution.',
  },
};

export function clampDlssSharpness(value: number): number {
  if (!Number.isFinite(value)) return 0.65;
  return Math.max(0, Math.min(1, value));
}

export function computeDlssRenderSize(
  viewportWidth: number,
  viewportHeight: number,
  pixelRatio: number,
  mode: DlssMode,
  isUltra = false,
): { width: number; height: number; scale: number; outputWidth: number; outputHeight: number } {
  const safeW = Math.max(16, Math.floor(viewportWidth || 1280));
  const safeH = Math.max(16, Math.floor(viewportHeight || 720));
  const capPr = isUltra ? 1.5 : 1.15;
  const effPr = Math.max(0.5, Math.min(pixelRatio || 1, capPr));
  const outputWidth = Math.max(16, Math.floor(safeW * effPr));
  const outputHeight = Math.max(16, Math.floor(safeH * effPr));
  const preset = DLSS_PRESETS[mode] ?? DLSS_PRESETS.off;
  const scale = preset.scale;
  const width = Math.max(16, Math.floor(outputWidth * scale));
  const height = Math.max(16, Math.floor(outputHeight * scale));
  return { width, height, scale, outputWidth, outputHeight };
}

// ---------------------------------------------------------------------------
// Expanded Camera Settings (FOV, Follow Distance, Height, Shoulder, Shake, Auto-Center, View Mode)
// ---------------------------------------------------------------------------

export type CameraViewMode = 'third_person' | 'close_cinematic' | 'hood_first_person';

export interface CameraSettings {
  fov: number;              // 50..95 degrees (default 62)
  followDist: number;       // 3.2..7.5 meters (default 4.6)
  heightOffset: number;     // -0.4..+0.9 meters (default 0.0)
  shoulderSide: -1 | 0 | 1; // -1 Left, 0 Center, +1 Right (default 1)
  shakeScale: number;       // 0.0..1.5 (default 1.0)
  autoCenterSpeed: number;  // 0.0..2.0 (default 1.0)
  viewMode: CameraViewMode;
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  fov: 62,
  followDist: 4.6,
  heightOffset: 0.0,
  shoulderSide: 1,
  shakeScale: 1.0,
  autoCenterSpeed: 1.0,
  viewMode: 'third_person',
};

export function clampCameraSettings(partial: Partial<CameraSettings>, base: CameraSettings = DEFAULT_CAMERA_SETTINGS): CameraSettings {
  const rawFov = partial.fov ?? base.fov;
  const rawDist = partial.followDist ?? base.followDist;
  const rawH = partial.heightOffset ?? base.heightOffset;
  const rawShoulder = partial.shoulderSide ?? base.shoulderSide;
  const rawShake = partial.shakeScale ?? base.shakeScale;
  const rawAuto = partial.autoCenterSpeed ?? base.autoCenterSpeed;
  const rawMode = partial.viewMode ?? base.viewMode;

  const shoulderSide: -1 | 0 | 1 = rawShoulder < 0 ? -1 : rawShoulder > 0 ? 1 : 0;
  const viewMode: CameraViewMode =
    rawMode === 'close_cinematic' || rawMode === 'hood_first_person' ? rawMode : 'third_person';

  return {
    fov: Math.round(Math.max(50, Math.min(95, Number.isFinite(rawFov) ? rawFov : 62))),
    followDist: Math.round(Math.max(3.2, Math.min(7.5, Number.isFinite(rawDist) ? rawDist : 4.6)) * 10) / 10,
    heightOffset: Math.round(Math.max(-0.4, Math.min(0.9, Number.isFinite(rawH) ? rawH : 0)) * 100) / 100,
    shoulderSide,
    shakeScale: Math.round(Math.max(0, Math.min(1.5, Number.isFinite(rawShake) ? rawShake : 1.0)) * 100) / 100,
    autoCenterSpeed: Math.round(Math.max(0, Math.min(2.0, Number.isFinite(rawAuto) ? rawAuto : 1.0)) * 100) / 100,
    viewMode,
  };
}

export function cycleCameraViewMode(current: CameraViewMode): CameraViewMode {
  if (current === 'third_person') return 'close_cinematic';
  if (current === 'close_cinematic') return 'hood_first_person';
  return 'third_person';
}

export function cycleShoulderSide(current: -1 | 0 | 1): -1 | 0 | 1 {
  if (current === 1) return -1;
  if (current === -1) return 0;
  return 1;
}

/** True vertical look bounds: -1.48 rad (~84.8° nearly straight up) to +1.32 rad (~75.6° down). */
export const CAM_PITCH_MIN = -1.48;
export const CAM_PITCH_MAX = 1.32;

export function clampCamPitch(pitch: number): number {
  if (!Number.isFinite(pitch)) return 0.2;
  return Math.max(CAM_PITCH_MIN, Math.min(CAM_PITCH_MAX, pitch));
}

export interface VerticalLookResult {
  /** Smooth 0..1 upward-look factor (0 when horizontal/down, 1 at near-vertical upward look). */
  upFactor: number;
  /** Adjusted follow distance so 3rd-person camera glides smoothly beside the player instead of slamming into terrain. */
  followDist: number;
  /** Extra lateral shoulder offset so the player's torso never blocks the overhead sky view. */
  extraShoulder: number;
  /** Slight pivot height lift for clear skyward sightlines. */
  extraPivotY: number;
}

/**
 * Computes smooth 3rd-person camera pull-in and shoulder clearance when pitching steeply upward
 * (e.g., looking straight up at the 750ft Cathedral of Commerce or 200ft Giant Redwoods).
 */
export function computeVerticalLookParams(
  pitch: number,
  baseDist: number,
  shoulderSide: -1 | 0 | 1,
  isFirstPerson: boolean,
  inVehicle: boolean,
): VerticalLookResult {
  const clamped = clampCamPitch(pitch);
  const rawUp = Math.max(0, Math.min(1, (-clamped - 0.18) / (Math.abs(CAM_PITCH_MIN) - 0.18)));
  const u = rawUp * rawUp * (3 - 2 * rawUp);

  if (isFirstPerson) {
    return { upFactor: u, followDist: baseDist, extraShoulder: 0, extraPivotY: 0 };
  }

  if (inVehicle) {
    return {
      upFactor: u,
      followDist: baseDist * (1 - 0.32 * u),
      extraShoulder: 0,
      extraPivotY: 0.72 * u,
    };
  }

  const targetUpDist = Math.min(baseDist, 1.75);
  const followDist = baseDist + (targetUpDist - baseDist) * u;
  const side = shoulderSide === 0 ? 1 : shoulderSide;
  const extraShoulder = side * 0.44 * u;
  const extraPivotY = 0.26 * u;

  return { upFactor: u, followDist, extraShoulder, extraPivotY };
}

// ---------------------------------------------------------------------------
// Realistic Combat Ballistics & Anatomical Hitzones
// ---------------------------------------------------------------------------

export type HitZone = 'head' | 'neck' | 'upper_torso' | 'lower_torso' | 'limbs';

export interface BallisticHitInput {
  baseDamage: number;
  distanceMeters: number;
  weaponKind: string;
  zone: HitZone;
  targetArmored: boolean;
}

export interface BallisticHitResult {
  finalDamage: number;
  zone: HitZone;
  zoneMultiplier: number;
  falloffMultiplier: number;
  armorSpark: boolean;
  stumbleSec: number;       // leg/limb hits cause brief realistic stumble/slowdown
  aimDisruptSec: number;    // upper torso/limb hits briefly disrupt enemy aim
  critical: boolean;
}

export const HITZONE_MULTIPLIERS: Record<HitZone, number> = {
  head: 2.6,
  neck: 1.85,
  upper_torso: 1.12,
  lower_torso: 0.95,
  limbs: 0.68,
};

/** Evaluates realistic distance falloff, anatomical hitzone multiplier, kevlar absorption & stagger effects. */
export function evaluateBallisticHit(inp: BallisticHitInput): BallisticHitResult {
  const dist = Math.max(0, inp.distanceMeters);
  const w = inp.weaponKind;

  // Realistic effective range falloff curves by weapon class
  let falloffStart = 28;
  let falloffEnd = 85;
  let minFactor = 0.55;
  if (w === 'shotgun' || w === 'autoshotgun') {
    falloffStart = 12;
    falloffEnd = 42;
    minFactor = 0.34;
  } else if (w === 'pistol' || w === 'silenced' || w === 'smg') {
    falloffStart = 22;
    falloffEnd = 70;
    minFactor = 0.5;
  } else if (w === 'revolver') {
    falloffStart = 30;
    falloffEnd = 90;
    minFactor = 0.58;
  } else if (w === 'sniper') {
    falloffStart = 90;
    falloffEnd = 240;
    minFactor = 0.85;
  } else {
    // rifles / carbine / lmg
    falloffStart = 42;
    falloffEnd = 135;
    minFactor = 0.62;
  }

  let falloffMultiplier = 1.0;
  if (dist > falloffStart) {
    const t = Math.min(1, (dist - falloffStart) / Math.max(1, falloffEnd - falloffStart));
    falloffMultiplier = 1 - t * (1 - minFactor);
  }

  const zoneMultiplier = HITZONE_MULTIPLIERS[inp.zone] ?? 1.0;
  const armorApplies = inp.targetArmored && (inp.zone === 'upper_torso' || inp.zone === 'lower_torso');
  const armorFactor = armorApplies ? 0.68 : 1.0;

  const finalDamage = Math.max(1, Math.round(inp.baseDamage * zoneMultiplier * falloffMultiplier * armorFactor * 10) / 10);
  const stumbleSec = inp.zone === 'limbs' ? 1.35 : inp.zone === 'lower_torso' ? 0.6 : 0;
  const aimDisruptSec = inp.zone === 'head' || inp.zone === 'neck' ? 1.1 : inp.zone === 'limbs' ? 0.85 : 0.45;

  return {
    finalDamage,
    zone: inp.zone,
    zoneMultiplier,
    falloffMultiplier: Math.round(falloffMultiplier * 1000) / 1000,
    armorSpark: armorApplies,
    stumbleSec,
    aimDisruptSec,
    critical: inp.zone === 'head' || inp.zone === 'neck',
  };
}
