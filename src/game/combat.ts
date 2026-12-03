// Ray casting, shooting, melee and explosions.
import * as THREE from 'three';
import { type WeaponId, WEAPONS, clamp, isMeleeWeapon } from './config';
import { muzzleWorld } from './humans';
import { BARE_HAND_MOVES, BARE_HAND_SEQUENCE } from './subAnimations';
import {
  type AimTargetCandidate,
  computeAimAssist,
  registerPlayerShot,
  shouldTriggerHeadshotSlomo,
} from './aimAssist';
import { type HitZone, evaluateBallisticHit } from './dlssSim';
import type { Game } from './Game';
import type { Ped } from './ped';
import type { Prop } from './props';
import type { Vehicle } from './vehicle';
import type { PoliceHelicopter } from './policeHelicopter';

export interface Hit {
  t: number;
  kind: 'none' | 'static' | 'ground' | 'ped' | 'veh' | 'prop' | 'heli';
  ped?: Ped;
  veh?: Vehicle;
  prop?: Prop;
  heli?: PoliceHelicopter;
  head?: boolean;
  zone?: HitZone;
}
// 5 anatomical hitzones: limbs, lower_torso, upper_torso, neck, head
const SPH: [number, number, HitZone][] = [
  [0.44, 0.28, 'limbs'],
  [0.94, 0.27, 'lower_torso'],
  [1.28, 0.26, 'upper_torso'],
  [1.5, 0.14, 'neck'],
  [1.66, 0.145, 'head'],
];
const _m = new THREE.Vector3();

export function castRay(
  g: Game,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxD: number,
  ignoreVeh: Vehicle | null = null,
  ignorePed: Ped | null = null,
  ignoreNearDeckDist = 0,
): Hit {
  const best: Hit = { t: maxD, kind: 'none' };
  const ts = g.world.ray(ox, oy, oz, dx, dy, dz, maxD, 0.5, true, ignoreNearDeckDist);
  if (ts >= 0) { best.t = ts; best.kind = oy + dy * ts < 0.12 ? 'ground' : 'static'; }
  for (const p of g.peds) {
    if (p === ignorePed || p.dead) continue;
    const ex = p.x - ox, ez = p.z - oz;
    if (ex * ex + ez * ez > (best.t + 2) * (best.t + 2)) continue;
    const sc = p.rig.root.scale.y;
    for (let i = 0; i < SPH.length; i++) {
      const cy = p.y + SPH[i][0] * sc, r = SPH[i][1] * sc;
      const ey = cy - oy;
      const tca = ex * dx + ey * dy + ez * dz;
      if (tca < 0) continue;
      const d2 = ex * ex + ey * ey + ez * ez - tca * tca;
      if (d2 > r * r) continue;
      const t0 = tca - Math.sqrt(r * r - d2);
      if (t0 < best.t && t0 > 0) {
        best.t = t0;
        best.kind = 'ped';
        best.ped = p;
        best.zone = SPH[i][2];
        best.head = SPH[i][2] === 'head';
      }
    }
  }
  for (const v of g.vehicles) {
    if (v === ignoreVeh) continue;
    const ex = v.x - ox, ez = v.z - oz;
    if (ex * ex + ez * ez > (best.t + 6) * (best.t + 6)) continue;
    const fx = v.fx, fz = v.fz, rx = -fz, rz = fx;
    const lox = (ox - v.x) * rx + (oz - v.z) * rz, loz = (ox - v.x) * fx + (oz - v.z) * fz;
    const ldx = dx * rx + dz * rz, ldz = dx * fx + dz * fz;
    const hx = v.spec.W / 2, hz = v.spec.L / 2, y0 = v.y + 0.3, y1 = v.y + (v.type === 'van' ? 2.2 : v.type === 'suv' || v.type === 'pickup' ? 1.8 : 1.45);
    let tmin = 0, tmax = best.t;
    const slab = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-6) return o >= lo && o <= hi;
      let t1 = (lo - o) / d, t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      return tmin <= tmax;
    };
    if (slab(lox, ldx, -hx, hx) && slab(oy, dy, y0, y1) && slab(loz, ldz, -hz, hz) && tmin > 0 && tmin < best.t) {
      best.t = tmin; best.kind = 'veh'; best.veh = v;
    }
  }
  for (const pr of g.props) {
    if (!pr.mesh.visible) continue;
    const ex = pr.x - ox, ez = pr.z - oz;
    const ey = pr.y + pr.def.hh - oy;
    const tca = ex * dx + ey * dy + ez * dz;
    if (tca < 0 || tca > best.t) continue;
    const d2 = ex * ex + ey * ey + ez * ez - tca * tca;
    const r = pr.def.r + 0.1;
    if (d2 > r * r) continue;
    const t0 = tca - Math.sqrt(r * r - d2);
    if (t0 < best.t && t0 > 0) { best.t = t0; best.kind = 'prop'; best.prop = pr; }
  }
  for (const h of g.policeHelis) {
    if (h.state.phase === 'crashed') continue;
    const ex = h.state.x - ox, ey = h.state.y + 1.4 - oy, ez = h.state.z - oz;
    const tca = ex * dx + ey * dy + ez * dz;
    if (tca < 0 || tca > best.t) continue;
    const d2 = ex * ex + ey * ey + ez * ez - tca * tca;
    const r = 3.2;
    if (d2 > r * r) continue;
    const t0 = tca - Math.sqrt(r * r - d2);
    if (t0 < best.t && t0 > 0) { best.t = t0; best.kind = 'heli'; best.heli = h; }
  }
  return best;
}

export function applyHit(
  g: Game,
  h: Hit,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  dmg: number,
  byPlayer: boolean,
  shotgun = false,
) {
  const x = ox + dx * h.t, y = oy + dy * h.t, z = oz + dz * h.t;
  switch (h.kind) {
    case 'ped': {
      const targetPed = h.ped!;
      const wasDead = targetPed.dead;
      const zone: HitZone = h.zone ?? (h.head ? 'head' : 'upper_torso');
      const targetArmored = targetPed.kind === 'cop' || targetPed.kind === 'swat' || targetPed.kind === 'guard';
      const ballistic = evaluateBallisticHit({
        baseDamage: dmg,
        distanceMeters: h.t,
        zone,
        weaponKind: byPlayer ? g.player.weapon : 'pistol',
        targetArmored,
      });
      if (ballistic.armorSpark) {
        for (let s = 0; s < 4; s++) g.fx.spark(x, y, z, -dx, 0.35, -dz);
        g.audio.hit(0.45);
      }
      targetPed.hit(g, dmg, dx, dz, byPlayer, ballistic.critical, {
        shotgun,
        zone,
        effectiveDmg: ballistic.finalDamage,
        stumbleSec: ballistic.stumbleSec,
        aimDisruptSec: ballistic.aimDisruptSec,
      });
      if (byPlayer) {
        g.onPlayerHitFeedback(ballistic.critical);
        if (ballistic.critical) {
          g.shake(0.11);
        }
        if (shouldTriggerHeadshotSlomo(g.player.weapon, zone === 'head', h.t)) {
          g.triggerPistolHeadshotSlomo(h.t);
        }
        if (!wasDead && targetPed.dead) {
          g.onPlayerKilledPed(targetPed.x, targetPed.z);
        }
      }
      if (targetPed.dead) {
        const pushMul = ballistic.critical ? 2.6 : zone === 'limbs' ? 1.4 : 2.1;
        targetPed.rvx += dx * pushMul;
        targetPed.rvz += dz * pushMul;
      }
      break;
    }
    case 'veh':
      h.veh!.damage(dmg * 0.7, g, byPlayer);
      for (let i = 0; i < 3; i++) g.fx.spark(x, y, z, -dx, 0.4, -dz);
      g.audio.hit(0.5);
      if (h.veh!.mode === 'ai' || h.veh!.mode === 'racer') { h.veh!.stunned = 0.6; if (h.veh!.hasDriver && byPlayer) g.crime(1, 'attack'); }
      break;
    case 'heli':
      g.damagePoliceHelicopter(h.heli!, dmg, byPlayer);
      for (let i = 0; i < 4; i++) g.fx.spark(x, y, z, -dx, 0.3, -dz);
      g.audio.hit(0.75);
      if (byPlayer) g.onPlayerHitFeedback(false);
      break;
    case 'prop':
      h.prop!.hurt(g, dmg);
      h.prop!.impulse(dx * 4, 2.5, dz * 4, 6);
      g.fx.spark(x, y, z, -dx, 0.3, -dz);
      break;
    case 'static':
      g.fx.spark(x, y, z, -dx, 0.2, -dz);
      g.fx.dust(x, y, z);
      if (g.interior) {
        g.recordIndoorImpact({ kind: 'bullet', x, y, z, nx: -dx, ny: -dy, nz: -dz, radius: 0.14 });
      }
      break;
    case 'ground':
      g.fx.dust(x, y + 0.1, z);
      if (g.interior) {
        g.recordIndoorImpact({ kind: 'bullet', x, y: y + 0.02, z, nx: 0, ny: 1, nz: 0, radius: 0.15 });
      }
      break;
    default: break;
  }
}

export function playerFire(g: Game) {
  const p = g.player;
  const w = WEAPONS[p.weapon];
  if (isMeleeWeapon(p.weapon)) return;
  if (p.ammo[p.weapon] <= 0) { g.audio.beep(300, 0.08); p.fireT = 0.25; return; }
  if (p.weapon === 'grenade') {
    p.ammo[p.weapon]--;
    p.fireT = 1 / w.rate;
    const cd = g.camDir;
    const ox = p.x + cd.x * 1.2 + Math.sin(p.yaw + Math.PI / 2) * 0.25;
    const oy = p.y + 1.35;
    const oz = p.z + cd.z * 1.2 + Math.cos(p.yaw + Math.PI / 2) * 0.25;
    g.throwGrenade(ox, oy, oz, cd.x * 22 + p.vx * 0.6, cd.y * 22 + 5.5, cd.z * 22 + p.vz * 0.6);
    p.rig.pose.aRx = -2.2;
    g.audio.beep(420, 0.05);
    g.playerFiring = true;
    g.firingT = 0.3;
    g.alarm(p.x, p.z, 40, false);
    return;
  }
  if (p.weapon === 'rpg') {
    p.ammo[p.weapon]--;
    p.fireT = 1 / w.rate;
    const cd = g.camDir;
    const mz = muzzleWorld(p.rig, _m);
    g.fireRocket(mz.x + cd.x * 0.4, mz.y + cd.y * 0.2, mz.z + cd.z * 0.4, cd.x, cd.y, cd.z);
    g.fx.muzzle(mz.x, mz.y, mz.z);
    g.fx.smoke(mz.x - cd.x * 1.2, mz.y, mz.z - cd.z * 1.2, 1.0, false);
    g.audio.shot('rpg', 1, 0);
    g.kick(0.08);
    g.shake(0.35);
    g.alarm(p.x, p.z, 95, true);
    g.playerFiring = true;
    g.firingT = 0.5;
    if (g.wanted === 0) {
      for (const o of g.peds) if ((o.kind === 'cop' || o.kind === 'swat') && !o.dead && Math.hypot(o.x - p.x, o.z - p.z) < 75) { g.crime(2, 'gunfire'); break; }
    }
    return;
  }
  p.ammo[p.weapon]--;
  p.fireT = 1 / w.rate;
  const cd = g.camDir;
  const cp = g.camera.position;
  const eyeY = p.y + (p.move.crouching ? 1.05 : 1.52);
  const t0 = Math.max(0, (p.x - cp.x) * cd.x + (eyeY - cp.y) * cd.y + (p.z - cp.z) * cd.z);
  let ox = cp.x + cd.x * t0;
  let oy = cp.y + cd.y * t0;
  let oz = cp.z + cd.z * t0;
  // When standing on a balcony or rooftop near a wall, ensure the ray origin never starts clipped inside the building wall behind the player
  if (g.world.solidAt(ox, oy, oz, true)) {
    ox = p.x + cd.x * 0.48;
    oy = eyeY + cd.y * 0.18;
    oz = p.z + cd.z * 0.48;
  }
  const elevatedShot = !g.interior && p.y > 2.0;
  const ignoreNearDeckDist = elevatedShot ? 3.2 : 0;
  const mz = muzzleWorld(p.rig, _m);
  const mx = mz.x, my = mz.y, mzz = mz.z;
  const rightX = -cd.z, rightZ = cd.x;
  const aimingNow = Boolean(g.input.aim || g.touch.aim || g.scope);
  const recoilBase = ('recoil' in w ? w.recoil : 0.014) ?? 0.014;
  const shotStats = registerPlayerShot(g.recoilState, recoilBase, aimingNow, p.move.crouching);
  const movePenalty = 1 + Math.min(0.45, Math.hypot(p.vx, p.vz) / 14);
  const spreadMul = shotStats.spreadMul * (g.scope ? 0.08 : 1) * movePenalty;

  // Magnetic soft aim-assist: cleanly aligns shots near target torso/head so aiming feels realistic and effortless
  const candidates: AimTargetCandidate[] = [];
  for (const ped of g.peds) {
    if (ped.dead) continue;
    const dxp = ped.x - ox, dzp = ped.z - oz;
    if (dxp * dxp + dzp * dzp > w.range * w.range) continue;
    candidates.push({
      id: ped.id,
      x: ped.x,
      y: ped.y,
      z: ped.z,
      heightScale: ped.rig.root.scale.y,
      hostile: ped.hostile || ped.kind === 'gang' || ped.kind === 'cop' || ped.kind === 'swat' || ped.kind === 'guard',
    });
  }
  const assist = computeAimAssist(ox, oy, oz, cd.x, cd.y, cd.z, candidates, aimingNow, g.scope, w.range);
  const baseDx = assist.dx, baseDy = assist.dy, baseDz = assist.dz;
  const lockedSpreadScale = assist.locked && w.pellets === 1 ? 0.42 : 1.0;

  for (let i = 0; i < w.pellets; i++) {
    const sx = (Math.random() - 0.5) * 2 * w.spread * spreadMul * lockedSpreadScale;
    const sy = (Math.random() - 0.5) * 2 * w.spread * spreadMul * lockedSpreadScale;
    let dx = baseDx + rightX * sx, dy = baseDy + sy, dz = baseDz + rightZ * sx;
    const l = Math.hypot(dx, dy, dz);
    dx /= l; dy /= l; dz /= l;
    const h = castRay(g, ox, oy, oz, dx, dy, dz, w.range, p.vehicle, null, ignoreNearDeckDist);
    const hitOnline = g.hitOnlinePlayerAtRay(ox, oy, oz, dx, dy, dz, h.t, w.dmg, p.weapon);
    if (!hitOnline) {
      applyHit(g, h, ox, oy, oz, dx, dy, dz, w.dmg, true, w.pellets > 1);
    }
    const tx = ox + dx * h.t, ty = oy + dy * h.t, tz = oz + dz * h.t;
    if (i < 3 || w.pellets === 1) g.fx.tracer(mx, my, mzz, tx, ty, tz);
    if (i === 0) g.broadcastOnlineShot(mx, my, mzz, tx, ty, tz, p.weapon);
  }
  const silenced = 'silenced' in w && w.silenced;
  if (!silenced) g.fx.muzzle(mx, my, mzz);
  // Eject spent brass shell casing to the right & slightly upward from receiver breech
  if (p.weapon !== 'revolver') {
    g.fx.spark(
      mx - cd.x * 0.22 + rightX * 0.1,
      my + 0.04,
      mzz - cd.z * 0.22 + rightZ * 0.1,
      rightX * 1.9 - cd.x * 0.35,
      1.35,
      rightZ * 1.9 - cd.z * 0.35,
    );
  }
  g.audio.shot(p.weapon, 1, 0);
  g.alarm(p.x, p.z, silenced ? 16 : p.weapon === 'pistol' ? 45 : 75, !silenced);
  g.onViolenceEvent(p.x, p.z, silenced ? 16 : 44, 'gun', true);
  g.kick(shotStats.pitchKick);
  g.playerFiring = true;
  g.firingT = 0.4;
  if (g.wanted === 0 && !silenced) {
    for (const o of g.peds) if ((o.kind === 'cop' || o.kind === 'swat') && !o.dead && Math.hypot(o.x - p.x, o.z - p.z) < 55) { g.crime(1, 'gunfire'); break; }
  }
}

export function playerMelee(g: Game) {
  const p = g.player;
  const w = WEAPONS[p.weapon];
  const isFists = p.weapon === 'fists';
  let dmgBase: number = w.dmg;
  let reach = p.weapon === 'katana' ? 3.2 : p.weapon === 'bat' ? 2.9 : 2.35;
  let cone = p.weapon === 'katana' ? 0.15 : 0.35;
  let knock = p.weapon === 'katana' ? 4.2 : 3.2;

  if (isFists) {
    const move = BARE_HAND_SEQUENCE[p.comboIdx % BARE_HAND_SEQUENCE.length];
    const spec = BARE_HAND_MOVES[move];
    p.punchMove = move;
    p.punchDur = spec.duration;
    p.punchT = 0.001;
    p.fireT = spec.duration * 0.72;
    p.comboIdx = (p.comboIdx + 1) % BARE_HAND_SEQUENCE.length;
    p.comboResetT = 1.65;
    p.guardT = 2.8;
    dmgBase = spec.damage;
    reach = spec.reach;
    cone = spec.cone;
    knock = spec.knockback;
  } else {
    p.fireT = 1 / w.rate;
    p.punchDur = p.weapon === 'katana' ? 0.34 : 0.38;
    p.punchT = 0.001;
  }

  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  if (g.isBoxingMatchActive()) {
    const moveName = BARE_HAND_MOVES[p.punchMove]?.label ?? 'Jab';
    const hitBoxer = g.handleBoxingPlayerPunch(dmgBase, moveName);
    if (hitBoxer === 'hit') g.audio.punch();
    else if (hitBoxer === 'blocked') g.audio.hit(0.45);
    else g.audio.hit(0.24);
    return;
  }
  let hitAny = false;
  let blockedAny = false;
  const isBlunt = isFists || p.weapon === 'bat';
  for (const o of g.peds) {
    if (o.dead) continue;
    const dx = o.x - p.x, dz = o.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > reach || (dx * fx + dz * fz) / (d || 1) < cone) continue;
    const l = d || 1;
    const wasBlocking = o.state === 'brawl' && (o.meleeAI.blocking || o.meleeAI.phase === 'dodge_slip');
    const wasDeadMelee = o.dead;
    o.hit(g, dmgBase + Math.random() * 5, dx / l, dz / l, true, false, {
      katana: p.weapon === 'katana',
      meleeKind: isFists ? 'fists' : 'melee',
      blunt: isBlunt,
    });
    if (!wasDeadMelee && o.dead) g.onPlayerKilledPed(o.x, o.z);
    if (wasBlocking) {
      blockedAny = true;
      o.vx += (dx / l) * knock * 0.32;
      o.vz += (dz / l) * knock * 0.32;
    } else {
      o.vx += (dx / l) * knock;
      o.vz += (dz / l) * knock;
      if (o.dead) { o.rvx = (dx / l) * (knock + 1.8); o.rvz = (dz / l) * (knock + 1.8); }
    }
    hitAny = true;
    if (p.weapon !== 'katana') break; // katana can cleave multiple targets
  }
  if (p.weapon === 'katana') g.audio.katanaSlash();
  else if (blockedAny) g.audio.hit(0.45);
  else if (hitAny) g.audio.punch();
  else g.audio.hit(0.28);
  g.onViolenceEvent(p.x, p.z, hitAny ? 18 : 10, isFists ? 'fists' : 'melee', true);
}

export function npcShoot(g: Game, p: Ped, acc: number) {
  const m = p.muzzle(_m);
  const mx = m.x, my = m.y, mz = m.z;
  const tx = g.playerX, ty = g.playerOnFoot ? 1.2 : 1.0, tz = g.playerZ;
  const d = Math.hypot(tx - mx, tz - mz);
  const pellets = Math.max(1, p.pellets || 1);
  const weaponSound = (p.weapon && p.weapon !== 'bat' && p.weapon !== 'katana' ? p.weapon : (p.kind === 'cop' ? 'pistol' : 'smg')) as WeaponId;
  if (d < 75) g.fx.muzzle(mx, my, mz);
  g.audio.shot(weaponSound, clamp(1 - d / 115, 0.08, 1), g.panOf(p.x, p.z));
  for (let i = 0; i < pellets; i++) {
    let chance = clamp((pellets > 1 ? 0.44 : 0.58) * acc - d * (pellets > 1 ? 0.015 : 0.011) - g.playerSpeed * 0.022, 0.06, 0.64);
    if (!g.playerOnFoot) chance *= 0.75;
    const hit = Math.random() < chance;
    const spread = pellets > 1 ? 5.2 : 4.0;
    const ex = hit ? tx : tx + (Math.random() - 0.5) * spread;
    const ey = hit ? ty : ty + (Math.random() - 0.5) * 2;
    const ez = hit ? tz : tz + (Math.random() - 0.5) * spread;
    g.fx.tracer(mx, my, mz, ex, ey, ez);
    if (hit) {
      if (g.playerOnFoot) g.hurtPlayer(p.dmg, 'bullet');
      else { g.hurtPlayer(p.dmg * 0.35, 'bullet'); g.player.vehicle?.damage(p.kind === 'swat' ? 3.5 : 2.0, g); }
    } else if (!g.playerOnFoot && i === 0) g.player.vehicle?.damage(0.8, g);
    else if (i === 0) g.fx.spark(ex, 0.3, ez, 0, 1, 0);
  }
}

export function explode(g: Game, x: number, y: number, z: number, radius: number, dmg: number, src: Vehicle | null, byPlayer = true) {
  g.fx.explosion(x, y, z, radius * 0.6);
  if (g.interior) {
    const gy = g.groundAt(x, z, y);
    g.recordIndoorImpact({ kind: 'scorch', x, y: gy + 0.025, z, nx: 0, ny: 1, nz: 0, radius: Math.min(2.6, Math.max(1.1, radius * 0.28)) });
  }
  const cd = Math.hypot(x - g.camX, z - g.camZ);
  g.audio.explosion(clamp(1 - cd / 220, 0.08, 1));
  g.shake(clamp(1.2 - cd / 60, 0, 1.2));
  const R = radius * 1.35;
  for (const p of g.peds) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d > R) continue;
    const k = 1 - d / R;
    const l = d || 1;
    if (p.dead) { p.rvx += (dx / l) * k * 10; p.rvz += (dz / l) * k * 10; p.rvy = 4 * k; p.landed = false; continue; }
    const edmg = dmg * k * 1.35;
    p.hp -= edmg;
    g.fx.bloodBurst(p.x, p.y + 1.1, p.z, dx / l, 0.8, dz / l, edmg, false, true, false, g.groundAt(p.x, p.z));
    if (p.hp <= 0) p.kill(g, (dx / l) * 14 * k + 2, 7.2 + 6.5 * k, (dz / l) * 14 * k, byPlayer, 3.6);
    else p.flee(g, x, z, 10);
  }
  for (const v of g.vehicles) {
    if (v === src) continue;
    const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
    if (d > R * 1.3) continue;
    const k = clamp(1 - d / (R * 1.3), 0, 1);
    const l = d || 1;
    v.vx += (dx / l) * k * 14; v.vz += (dz / l) * k * 14;
    v.omega += (Math.random() - 0.5) * 5 * k;
    v.hop = Math.max(v.hop, k * 3.5);
    v.damage(dmg * k * 1.4, g, byPlayer);
    if (v.mode === 'ai' || v.mode === 'racer') v.stunned = 3;
  }
  for (const pr of g.props) {
    const dx = pr.x - x, dz = pr.z - z, d = Math.hypot(dx, dz);
    if (d > R * 1.5 || !pr.mesh.visible) continue;
    const k = 1 - d / (R * 1.5);
    const l = d || 1;
    pr.impulse((dx / l) * k * 22, 6 + k * 9, (dz / l) * k * 22, 12);
    if (pr.kind === 'xbarrel' && !pr.exploded) pr.hp -= 70 * k + 10;
  }
  for (const h of g.policeHelis) {
    if (h.state.phase === 'crashed') continue;
    const d = Math.hypot(h.state.x - x, h.state.y + 1.4 - y, h.state.z - z);
    if (d > R * 2.2) continue;
    const k = clamp(1 - d / (R * 2.2), 0.25, 1);
    g.damagePoliceHelicopter(h, dmg * k * 3.8, byPlayer);
  }
  const dp = Math.hypot(g.playerX - x, g.playerZ - z);
  if (dp < R) {
    const k = 1 - dp / R;
    g.hurtPlayer(dmg * k * (g.player.vehicle && g.player.vehicle !== src ? 0.4 : 1.1), 'explosion');
    if (g.playerOnFoot) {
      g.player.vx += ((g.playerX - x) / (dp || 1)) * 10 * k;
      g.player.vz += ((g.playerZ - z) / (dp || 1)) * 10 * k;
      g.player.vy = 5 * k;
    }
  }
  g.alarm(x, z, 80, false);
  g.onViolenceEvent(x, z, 55, 'explosion', byPlayer);
}
