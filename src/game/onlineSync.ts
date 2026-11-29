// 3D Remote Player & Vehicle Synchronization for SAN NOVA ONLINE.
// Smoothly interpolates remote players (on foot & inside vehicles), renders crisp floating
// nameplates/HP/emote bubbles, filters by active interior, and supports PvP raycast hit detection.

import * as THREE from 'three';
import {
  animateHuman,
  createHuman,
  disposeHumanRig,
  setWeapon,
  type GunKind,
  type HumanRig,
  type Look,
} from './humans';
import {
  buildVehicle,
  disposeVehicleModel,
  type VehicleModel,
  type VehicleType,
} from './vehicles';
import type { OnlinePlayerState } from './onlineProtocol';

const VALID_GUN_KINDS = new Set<GunKind>([
  'bat', 'katana', 'pistol', 'silenced', 'revolver', 'smg',
  'shotgun', 'autoshotgun', 'rifle', 'carbine', 'lmg', 'sniper', 'rpg', 'grenade',
]);

const VALID_VEH_TYPES = new Set<VehicleType>([
  'sedan', 'sports', 'suv', 'pickup', 'taxi', 'police', 'van', 'prop_plane', 'jet', 'seaplane',
]);

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeOnlinePlayerLook(id: string, colorHex: string): Look {
  const h = hashString(id);
  const topColor = parseInt(colorHex.replace('#', ''), 16) || 0x38bdf8;
  const skins = [0xf4cfb0, 0xe5b28b, 0xca8b4c, 0x945b2c, 0xffdfba, 0xdba36b];
  const hairs = [0x15110e, 0x2b1d14, 0x4a3020, 0xb08a4a, 0x0a0a0a];
  const styles: Look['hairStyle'][] = ['short', 'crew', 'long', 'pony', 'afro'];
  const tops: Look['topStyle'][] = ['jacket', 'tee', 'long', 'hawaiian'];
  return {
    gender: h % 3 === 0 ? 'f' : 'm',
    skin: skins[h % skins.length],
    hair: hairs[(h >> 3) % hairs.length],
    hairStyle: styles[(h >> 5) % styles.length],
    top: topColor,
    topStyle: tops[(h >> 7) % tops.length],
    bottom: 0x1e293b,
    bottomStyle: 'jeans',
    shoe: 0xf8fafc,
    build: 0.98 + ((h % 9) / 100),
    glasses: (h % 4) === 0,
    height: 1.01 + ((h % 7) - 3) * 0.012,
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

interface RemoteEntity {
  id: string;
  state: OnlinePlayerState;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  curVehYaw: number;
  rig: HumanRig;
  veh: VehicleModel | null;
  vehType: VehicleType | null;
  vehPaint: number;
  wheelAngle: number;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  lastLabelKey: string;
  emoteText: string | null;
  emoteUntil: number;
  recoil: number;
  flinch: number;
}

export interface RemoteHitResult {
  playerId: string;
  playerName: string;
  distance: number;
  headshot: boolean;
  hitPoint: THREE.Vector3;
}

export class OnlineWorldSync {
  private scene: THREE.Scene;
  private entities = new Map<string, RemoteEntity>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  get count(): number {
    return this.entities.size;
  }

  syncPlayers(players: OnlinePlayerState[], selfId: string | null) {
    const aliveIds = new Set<string>();
    for (const p of players) {
      if (selfId && p.id === selfId) continue;
      aliveIds.add(p.id);
      const existing = this.entities.get(p.id);
      if (!existing) {
        this.spawnEntity(p);
      } else {
        existing.state = p;
        // Snap immediately on large teleports (> 45m) or interior transitions
        const distSq = (existing.curX - p.x) ** 2 + (existing.curZ - p.z) ** 2;
        if (distSq > 45 * 45) {
          existing.curX = p.x;
          existing.curY = p.y;
          existing.curZ = p.z;
          existing.curYaw = p.yaw;
          existing.curVehYaw = p.vehicleYaw;
        }
        if (p.lastEmote && p.lastEmote.text) {
          existing.emoteText = p.lastEmote.text;
          existing.emoteUntil = Date.now() + 4500;
        }
      }
    }

    for (const [id] of this.entities) {
      if (!aliveIds.has(id)) {
        this.removePlayer(id);
      }
    }
  }

  triggerEmote(playerId: string, text: string) {
    const e = this.entities.get(playerId);
    if (!e) return;
    e.emoteText = text;
    e.emoteUntil = Date.now() + 4500;
    this.redrawLabel(e, true);
  }

  triggerShootRecoil(playerId: string) {
    const e = this.entities.get(playerId);
    if (!e) return;
    e.recoil = 1;
  }

  triggerFlinch(playerId: string) {
    const e = this.entities.get(playerId);
    if (!e) return;
    e.flinch = 1;
  }

  removePlayer(id: string) {
    const e = this.entities.get(id);
    if (!e) return;
    this.scene.remove(e.rig.root);
    disposeHumanRig(e.rig);
    if (e.veh) {
      this.scene.remove(e.veh.group);
      disposeVehicleModel(e.veh);
    }
    this.scene.remove(e.labelSprite);
    e.labelTex.dispose();
    (e.labelSprite.material as THREE.SpriteMaterial).dispose();
    this.entities.delete(id);
  }

  clear() {
    for (const id of Array.from(this.entities.keys())) {
      this.removePlayer(id);
    }
  }

  private spawnEntity(p: OnlinePlayerState) {
    const rig = createHuman(makeOnlinePlayerLook(p.id, p.color));
    rig.root.position.set(p.x, p.y, p.z);
    rig.root.rotation.y = p.yaw;
    this.scene.add(rig.root);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 144;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 50;
    sprite.scale.set(2.05, 0.58, 1);
    sprite.position.set(p.x, p.y + 2.38, p.z);
    this.scene.add(sprite);

    const entity: RemoteEntity = {
      id: p.id,
      state: p,
      curX: p.x,
      curY: p.y,
      curZ: p.z,
      curYaw: p.yaw,
      curVehYaw: p.vehicleYaw,
      rig,
      veh: null,
      vehType: null,
      vehPaint: p.vehiclePaint,
      wheelAngle: 0,
      labelSprite: sprite,
      labelCanvas: canvas,
      labelTex: tex,
      lastLabelKey: '',
      emoteText: p.lastEmote?.text ?? null,
      emoteUntil: p.lastEmote ? Date.now() + 4500 : 0,
      recoil: 0,
      flinch: 0,
    };

    this.redrawLabel(entity, true);
    this.entities.set(p.id, entity);
  }

  private redrawLabel(e: RemoteEntity, force = false) {
    const now = Date.now();
    const activeEmote = e.emoteText && now < e.emoteUntil ? e.emoteText : '';
    const hpPct = Math.max(0, Math.min(1, e.state.hp / Math.max(1, e.state.maxHp)));
    const key = `${e.state.name}|${e.state.color}|${Math.round(hpPct * 20)}|${e.state.passive ? 1 : 0}|${e.state.dead ? 1 : 0}|${e.state.inVehicle ? 1 : 0}|${activeEmote}`;
    if (!force && key === e.lastLabelKey) return;
    e.lastLabelKey = key;

    const ctx = e.labelCanvas.getContext('2d');
    if (!ctx) return;
    const w = e.labelCanvas.width;
    const h = e.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Optional emote speech bubble above the nameplate
    if (activeEmote) {
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      const tw = Math.min(w - 40, ctx.measureText(activeEmote).width + 36);
      const bx = (w - tw) / 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = e.state.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx, 6, tw, 42, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(activeEmote, w / 2, 27, tw - 20);
    }

    // Nameplate pill
    const badgeW = 310;
    const badgeH = 56;
    const bx = (w - badgeW) / 2;
    const by = 64;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
    ctx.strokeStyle = e.state.passive ? '#94a3b8' : e.state.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 12);
    ctx.fill();
    ctx.stroke();

    // Color dot
    ctx.fillStyle = e.state.color;
    ctx.beginPath();
    ctx.arc(bx + 22, by + 23, 7, 0, Math.PI * 2);
    ctx.fill();

    // Player callsign + passive / KO tag
    const suffix = e.state.dead ? ' · KO' : e.state.passive ? ' · PASSIVE' : '';
    ctx.font = '800 23px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${e.state.name}${suffix}`, bx + 38, by + 23, badgeW - 50);

    // Health bar track
    const barX = bx + 16;
    const barY = by + 40;
    const barW = badgeW - 32;
    const barH = 8;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#f59e0b' : '#ef4444';
    if (hpPct > 0) {
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(6, barW * hpPct), barH, 4);
      ctx.fill();
    }

    e.labelTex.needsUpdate = true;
  }

  update(dt: number, localInteriorKind: string | null, cameraPos: THREE.Vector3) {
    const smooth = 1 - Math.exp(-Math.min(0.2, dt) * 12);
    const now = Date.now();

    for (const e of this.entities.values()) {
      const s = e.state;
      // Smooth interpolation with light dead-reckoning
      e.curX += (s.x - e.curX) * smooth;
      e.curY += (s.y - e.curY) * smooth;
      e.curZ += (s.z - e.curZ) * smooth;
      e.curYaw = lerpAngle(e.curYaw, s.yaw, smooth);
      e.curVehYaw = lerpAngle(e.curVehYaw, s.vehicleYaw, smooth);
      e.recoil = Math.max(0, e.recoil - dt * 6);
      e.flinch = Math.max(0, e.flinch - dt * 5);

      const sameSpace = (s.interiorKind ?? null) === (localInteriorKind ?? null);

      if (!sameSpace) {
        e.rig.root.visible = false;
        if (e.veh) e.veh.group.visible = false;
        e.labelSprite.visible = false;
        continue;
      }

      if (s.inVehicle) {
        const vType: VehicleType = VALID_VEH_TYPES.has(s.vehicleType as VehicleType)
          ? (s.vehicleType as VehicleType)
          : 'sedan';
        if (!e.veh || e.vehType !== vType || e.vehPaint !== s.vehiclePaint) {
          if (e.veh) {
            this.scene.remove(e.veh.group);
            disposeVehicleModel(e.veh);
          }
          e.veh = buildVehicle(vType, s.vehiclePaint || 0x2563eb, false);
          e.vehType = vType;
          e.vehPaint = s.vehiclePaint;
          this.scene.add(e.veh.group);
        }
        e.rig.root.visible = false;
        e.veh.group.visible = true;
        e.veh.group.position.set(e.curX, e.curY, e.curZ);
        e.veh.group.rotation.y = e.curVehYaw;
        e.wheelAngle += s.vehicleSpeed * dt * 2.4;
        for (const w of e.veh.wheels) {
          w.spin.rotation.x = e.wheelAngle;
        }
        e.labelSprite.position.set(e.curX, e.curY + 2.92, e.curZ);
      } else {
        if (e.veh) e.veh.group.visible = false;
        e.rig.root.visible = true;
        e.rig.root.position.set(e.curX, e.curY, e.curZ);
        e.rig.root.rotation.y = e.curYaw;

        const gunKind: GunKind | null = VALID_GUN_KINDS.has(s.weapon as GunKind)
          ? (s.weapon as GunKind)
          : null;
        setWeapon(e.rig, s.dead ? null : gunKind);

        const speed = Math.hypot(s.vx, s.vz);
        animateHuman(e.rig, dt, {
          mode: s.dead ? 'dead' : 'stand',
          speed,
          aim: s.aiming ? 1 : gunKind ? 0.35 : 0,
          aimPitch: 0,
          punch: 0,
          crouch: s.crouching,
          recoil: e.recoil,
          flinch: e.flinch,
          waveGreet: Boolean(e.emoteText && now < e.emoteUntil && s.lastEmote?.id === 'wave'),
        });
        e.labelSprite.position.set(e.curX, e.curY + (s.crouching ? 1.85 : 2.38), e.curZ);
      }

      // Scale nameplate subtly with camera distance so it stays legible up to ~120m
      const dist = cameraPos.distanceTo(e.labelSprite.position);
      e.labelSprite.visible = dist < 140;
      if (e.labelSprite.visible) {
        const sc = Math.max(0.8, Math.min(2.3, 0.8 + dist * 0.02));
        e.labelSprite.scale.set(2.05 * sc, 0.58 * sc, 1);
        this.redrawLabel(e, false);
      }
    }
  }

  /** Raycast against visible remote players (on foot or in vehicle) for PvP hits. */
  raycastPlayers(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    localInteriorKind: string | null,
  ): RemoteHitResult | null {
    let best: RemoteHitResult | null = null;
    for (const e of this.entities.values()) {
      const s = e.state;
      if (s.dead || s.passive) continue;
      if ((s.interiorKind ?? null) !== (localInteriorKind ?? null)) continue;

      const radius = s.inVehicle ? 1.45 : 0.46;
      const height = s.inVehicle ? 1.65 : s.crouching ? 1.32 : 1.82;
      const cx = e.curX;
      const cz = e.curZ;
      const baseY = e.curY;

      const toX = cx - ox;
      const toY = baseY + height * 0.55 - oy;
      const toZ = cz - oz;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj < 0.3 || proj > maxDist) continue;
      if (best && proj >= best.distance) continue;

      const hx = ox + dx * proj;
      const hy = oy + dy * proj;
      const hz = oz + dz * proj;
      const horizDist = Math.hypot(hx - cx, hz - cz);
      if (horizDist <= radius && hy >= baseY - 0.1 && hy <= baseY + height + 0.15) {
        const headshot = !s.inVehicle && hy >= baseY + height * 0.78;
        best = {
          playerId: e.id,
          playerName: s.name,
          distance: proj,
          headshot,
          hitPoint: new THREE.Vector3(hx, hy, hz),
        };
      }
    }
    return best;
  }
}
