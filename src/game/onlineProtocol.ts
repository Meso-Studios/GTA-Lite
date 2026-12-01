// Pure server-authoritative protocol, validation, and room manager for SAN NOVA ONLINE.
// Zero Three.js or ws dependencies so it is shared cleanly between server.ts, client, and unit tests.

export const MAX_PLAYERS_PER_ROOM = 16;
export const DEFAULT_PUBLIC_ROOM = 'PUBLIC-1';

export const PLAYER_COLORS = [
  '#38bdf8', // Sky Blue
  '#f43f5e', // Vice Rose
  '#22c55e', // Emerald
  '#f59e0b', // Amber Gold
  '#a855f7', // Neon Violet
  '#ec4899', // Sunset Pink
  '#14b8a6', // Ocean Teal
  '#fb7185', // Coral
] as const;

export const VALID_ONLINE_VEHICLES = [
  'sedan', 'sports', 'suv', 'pickup', 'taxi', 'police', 'van', 'ebike', 'motorcycle', 'cruiser_moto', 'prop_plane', 'jet', 'seaplane', 'jumbo_jet',
] as const;

export const VALID_ONLINE_WEAPONS = [
  'fists', 'bat', 'katana', 'pistol', 'silenced', 'revolver', 'smg',
  'shotgun', 'autoshotgun', 'rifle', 'carbine', 'lmg', 'sniper', 'rpg', 'grenade',
] as const;

export const ONLINE_EMOTES = {
  wave: '👋 Waves hello!',
  meet: '📍 Meet at my location!',
  race: '🏁 Anyone up for a street race?',
  nice_car: '🔥 Clean ride!',
  gg: '🤝 Good game!',
} as const;

export type OnlineEmoteId = keyof typeof ONLINE_EMOTES;

export interface OnlinePlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  wanted: number;
  weapon: string;
  inVehicle: boolean;
  vehicleType: string;
  vehiclePaint: number;
  vehicleYaw: number;
  vehicleSpeed: number;
  interiorKind: string | null;
  interiorName: string | null;
  district: string;
  crouching: boolean;
  aiming: boolean;
  passive: boolean;
  dead: boolean;
  kills: number;
  deaths: number;
  pingMs: number;
  lastEmote?: { id: OnlineEmoteId; text: string; at: number } | null;
}

export interface OnlineChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  system?: boolean;
  at: number;
}

export interface OnlineKillEntry {
  id: string;
  killerName: string;
  victimName: string;
  weapon: string;
  headshot: boolean;
  at: number;
}

export interface OnlineRoomSummary {
  code: string;
  players: number;
  maxPlayers: number;
  isPrivate: boolean;
  pvpEnabled: boolean;
}

export interface OnlineStateDelta {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp?: number;
  wanted?: number;
  weapon: string;
  inVehicle: boolean;
  vehicleType: string;
  vehiclePaint: number;
  vehicleYaw: number;
  vehicleSpeed: number;
  interiorKind: string | null;
  interiorName: string | null;
  district: string;
  crouching: boolean;
  aiming: boolean;
  dead?: boolean;
}

export interface OnlineHudSnapshot {
  connected: boolean;
  connecting: boolean;
  statusText: string;
  error: string | null;
  selfId: string | null;
  selfName: string;
  selfColor: string;
  roomCode: string | null;
  isPrivate: boolean;
  pvpEnabled: boolean;
  passive: boolean;
  pingMs: number;
  playerCount: number;
  maxPlayers: number;
  players: OnlinePlayerState[];
  chat: OnlineChatMessage[];
  killFeed: OnlineKillEntry[];
  lobbyOpen: boolean;
  chatOpen: boolean;
  unreadChat: number;
}

export function sanitizePlayerName(raw: unknown, fallback = 'Driver'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t\x00-\x1f\x7f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

export function sanitizeColor(raw: unknown, fallbackIndex = 0): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return PLAYER_COLORS[Math.abs(fallbackIndex) % PLAYER_COLORS.length];
}

export function generatePrivateRoomCode(rand: () => number = Math.random): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'SN';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(rand() * chars.length) % chars.length];
  }
  return out;
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
}

export function sanitizePlayerUpdate(raw: Record<string, unknown>, prev: OnlinePlayerState): OnlineStateDelta {
  const weaponStr = typeof raw.weapon === 'string' && (VALID_ONLINE_WEAPONS as readonly string[]).includes(raw.weapon)
    ? raw.weapon
    : prev.weapon;
  const vehStr = typeof raw.vehicleType === 'string' && (VALID_ONLINE_VEHICLES as readonly string[]).includes(raw.vehicleType)
    ? raw.vehicleType
    : prev.vehicleType;
  const interiorKind = typeof raw.interiorKind === 'string' && raw.interiorKind.length > 0
    ? raw.interiorKind.replace(/[^a-z0-9_-]/gi, '').slice(0, 24)
    : null;
  const interiorName = interiorKind && typeof raw.interiorName === 'string'
    ? sanitizeChatText(raw.interiorName).slice(0, 42)
    : null;
  const district = typeof raw.district === 'string'
    ? sanitizeChatText(raw.district).slice(0, 42) || 'SAN NOVA'
    : prev.district;

  return {
    // Allow full 15-mile world (-12000..+12000) AND off-map interiors (+16000..+17600)
    x: clampFinite(raw.x, -12500, 18000, prev.x),
    y: clampFinite(raw.y, -20, 950, prev.y),
    z: clampFinite(raw.z, -12500, 18000, prev.z),
    yaw: clampFinite(raw.yaw, -Math.PI * 4, Math.PI * 4, prev.yaw),
    vx: clampFinite(raw.vx, -180, 180, 0),
    vz: clampFinite(raw.vz, -180, 180, 0),
    wanted: Math.round(clampFinite(raw.wanted, 0, 5, prev.wanted)),
    weapon: weaponStr,
    inVehicle: Boolean(raw.inVehicle),
    vehicleType: vehStr,
    vehiclePaint: Math.trunc(clampFinite(raw.vehiclePaint, 0, 0xffffff, prev.vehiclePaint)),
    vehicleYaw: clampFinite(raw.vehicleYaw, -Math.PI * 4, Math.PI * 4, prev.vehicleYaw),
    vehicleSpeed: clampFinite(raw.vehicleSpeed, -60, 160, 0),
    interiorKind,
    interiorName,
    district,
    crouching: Boolean(raw.crouching),
    aiming: Boolean(raw.aiming),
    dead: typeof raw.dead === 'boolean' ? raw.dead : prev.dead,
  };
}

export interface OnlineRoomEvent {
  seq: number;
  type: 'player:join' | 'player:leave' | 'chat' | 'emote' | 'shoot' | 'player:damaged' | 'player:killed';
  payload: Record<string, unknown>;
}

export interface ServerRoom {
  code: string;
  isPrivate: boolean;
  pvpEnabled: boolean;
  createdAt: number;
  worldHour: number;
  lastClockAt: number;
  players: Map<string, OnlinePlayerState>;
  lastSeenAt: Map<string, number>;
  chat: OnlineChatMessage[];
  events: OnlineRoomEvent[];
  eventSeq: number;
  lastHitByPair: Map<string, number>;
}

export interface HitValidationResult {
  accepted: boolean;
  reason?: string;
  damage: number;
  targetHp: number;
  killed: boolean;
  headshot: boolean;
  attackerName?: string;
  targetName?: string;
  weapon?: string;
}

/**
 * Pure server-authoritative multiplayer room manager.
 * Handles public auto-scaling rooms, private invite-code lobbies, player presence,
 * validated state updates, chat history, synced world clock, and authoritative PvP combat.
 */
export class OnlineRoomManager {
  rooms = new Map<string, ServerRoom>();
  private chatSeq = 0;

  constructor() {
    this.ensureRoom(DEFAULT_PUBLIC_ROOM, false, true);
  }

  ensureRoom(code: string, isPrivate: boolean, pvpEnabled = true, now = Date.now()): ServerRoom {
    const clean = sanitizeRoomCode(code) || DEFAULT_PUBLIC_ROOM;
    let room = this.rooms.get(clean);
    if (!room) {
      room = {
        code: clean,
        isPrivate,
        pvpEnabled,
        createdAt: now,
        worldHour: 11.2,
        lastClockAt: now,
        players: new Map(),
        lastSeenAt: new Map(),
        chat: [],
        events: [],
        eventSeq: 0,
        lastHitByPair: new Map(),
      };
      this.rooms.set(clean, room);
    }
    return room;
  }

  /** Appends a real-time room event to the ring buffer so HTTP-sync peers receive identical live events as WS peers. */
  pushRoomEvent(roomCode: string, type: OnlineRoomEvent['type'], payload: Record<string, unknown>): OnlineRoomEvent | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const ev: OnlineRoomEvent = { seq: ++room.eventSeq, type, payload };
    room.events.push(ev);
    if (room.events.length > 120) {
      room.events.splice(0, room.events.length - 120);
    }
    return ev;
  }

  /** Returns all room events strictly newer than sinceSeq. */
  getRoomEventsSince(roomCode: string, sinceSeq: number): OnlineRoomEvent[] {
    const room = this.rooms.get(roomCode);
    if (!room || room.events.length === 0) return [];
    const safeSeq = Number.isFinite(sinceSeq) ? sinceSeq : 0;
    return room.events.filter((e) => e.seq > safeSeq);
  }

  /** Prunes stale non-WebSocket players that have stopped syncing for longer than maxIdleMs. */
  pruneStalePlayers(
    activeWsPlayerIds: Set<string>,
    maxIdleMs = 14000,
    now = Date.now(),
  ): { roomCode: string; removed: OnlinePlayerState }[] {
    const pruned: { roomCode: string; removed: OnlinePlayerState }[] = [];
    for (const [code, room] of Array.from(this.rooms.entries())) {
      for (const [pid, player] of Array.from(room.players.entries())) {
        if (activeWsPlayerIds.has(pid)) continue;
        const last = room.lastSeenAt.get(pid) ?? room.createdAt;
        if (now - last > maxIdleMs) {
          this.leavePlayer(code, pid);
          pruned.push({ roomCode: code, removed: player });
        }
      }
    }
    return pruned;
  }

  /** Picks an open public lobby with space (< MAX_PLAYERS_PER_ROOM), auto-creating PUBLIC-2 etc. if needed. */
  pickPublicRoom(now = Date.now()): ServerRoom {
    for (let i = 1; i <= 20; i++) {
      const code = `PUBLIC-${i}`;
      const existing = this.rooms.get(code);
      if (existing && !existing.isPrivate && existing.players.size < MAX_PLAYERS_PER_ROOM) {
        return existing;
      }
      if (!existing) {
        return this.ensureRoom(code, false, true, now);
      }
    }
    return this.ensureRoom(DEFAULT_PUBLIC_ROOM, false, true, now);
  }

  /** Advances the room's shared world clock smoothly (24h in ~24 real minutes). */
  advanceClock(room: ServerRoom, now = Date.now()): number {
    const dtSec = Math.max(0, Math.min(30, (now - room.lastClockAt) / 1000));
    room.lastClockAt = now;
    room.worldHour = (room.worldHour + dtSec * 0.016) % 24;
    return room.worldHour;
  }

  /** Idempotently joins or updates a player in a room. */
  joinPlayer(
    roomCode: string | null,
    mode: 'public' | 'private',
    playerId: string,
    rawName: unknown,
    rawColor: unknown,
    passive = false,
    pvpEnabled = true,
    now = Date.now(),
  ): { ok: true; room: ServerRoom; player: OnlinePlayerState } | { ok: false; error: string } {
    const cleanCode = sanitizeRoomCode(roomCode);
    let room: ServerRoom;
    if (mode === 'private') {
      const targetCode = cleanCode.length >= 3 ? cleanCode : generatePrivateRoomCode();
      room = this.ensureRoom(targetCode, true, pvpEnabled, now);
    } else if (cleanCode.length >= 3 && this.rooms.has(cleanCode)) {
      room = this.rooms.get(cleanCode)!;
    } else if (cleanCode.length >= 3 && !cleanCode.startsWith('PUBLIC-')) {
      // Allow joining a private session directly by invite code even if mode defaulted to public
      room = this.ensureRoom(cleanCode, true, pvpEnabled, now);
    } else {
      room = this.pickPublicRoom(now);
    }

    if (!room.players.has(playerId) && room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, error: `Session ${room.code} is full (${MAX_PLAYERS_PER_ROOM}/${MAX_PLAYERS_PER_ROOM}).` };
    }

    const colorIdx = room.players.size;
    const name = sanitizePlayerName(rawName, `Player ${colorIdx + 1}`);
    const color = sanitizeColor(rawColor, colorIdx);
    const spawnOffset = (colorIdx % 6) * 2.2 - 5.5;

    const existing = room.players.get(playerId);
    const player: OnlinePlayerState = existing ?? {
      id: playerId,
      name,
      color,
      x: -24 + spawnOffset,
      y: 0.16,
      z: 36 + (Math.floor(colorIdx / 6) * 2.2),
      yaw: 0,
      vx: 0,
      vz: 0,
      hp: 100,
      maxHp: 100,
      wanted: 0,
      weapon: 'pistol',
      inVehicle: false,
      vehicleType: 'sedan',
      vehiclePaint: 0xdc2626,
      vehicleYaw: 0,
      vehicleSpeed: 0,
      interiorKind: null,
      interiorName: null,
      district: 'DOWNTOWN FINANCIAL CORE',
      crouching: false,
      aiming: false,
      passive: Boolean(passive),
      dead: false,
      kills: 0,
      deaths: 0,
      pingMs: 0,
      lastEmote: null,
    };
    player.name = name;
    player.color = color;
    player.passive = Boolean(passive);

    room.players.set(playerId, player);
    room.lastSeenAt.set(playerId, now);
    return { ok: true, room, player };
  }

  /** Idempotently removes a player from a room and prunes empty private rooms. */
  leavePlayer(roomCode: string, playerId: string): { room: ServerRoom | null; removed: OnlinePlayerState | null } {
    const room = this.rooms.get(roomCode);
    if (!room) return { room: null, removed: null };
    const removed = room.players.get(playerId) ?? null;
    if (removed) {
      room.players.delete(playerId);
      room.lastSeenAt.delete(playerId);
    }
    // Keep PUBLIC-1 always alive; prune empty private rooms or extra empty public rooms
    if (room.players.size === 0 && room.code !== DEFAULT_PUBLIC_ROOM) {
      this.rooms.delete(room.code);
    }
    return { room, removed };
  }

  /** Applies a validated state delta for a connected player. */
  updatePlayer(roomCode: string, playerId: string, raw: Record<string, unknown>, now = Date.now()): OnlinePlayerState | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const p = room.players.get(playerId);
    if (!p) return null;
    room.lastSeenAt.set(playerId, now);
    const clean = sanitizePlayerUpdate(raw, p);
    p.x = clean.x;
    p.y = clean.y;
    p.z = clean.z;
    p.yaw = clean.yaw;
    p.vx = clean.vx;
    p.vz = clean.vz;
    p.wanted = clean.wanted ?? p.wanted;
    p.weapon = clean.weapon;
    p.inVehicle = clean.inVehicle;
    p.vehicleType = clean.vehicleType;
    p.vehiclePaint = clean.vehiclePaint;
    p.vehicleYaw = clean.vehicleYaw;
    p.vehicleSpeed = clean.vehicleSpeed;
    p.interiorKind = clean.interiorKind;
    p.interiorName = clean.interiorName;
    p.district = clean.district;
    p.crouching = clean.crouching;
    p.aiming = clean.aiming;
    // If player respawned after death, restore server-authoritative health
    if (p.dead && clean.dead === false) {
      p.dead = false;
      p.hp = p.maxHp;
    }
    return p;
  }

  addChatMessage(
    roomCode: string,
    senderId: string,
    senderName: string,
    senderColor: string,
    rawText: unknown,
    system = false,
    now = Date.now(),
  ): OnlineChatMessage | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const text = sanitizeChatText(rawText);
    if (!text) return null;
    const msg: OnlineChatMessage = {
      id: `m_${now}_${++this.chatSeq}`,
      senderId,
      senderName: sanitizePlayerName(senderName, 'System'),
      senderColor: sanitizeColor(senderColor, 0),
      text,
      system,
      at: now,
    };
    room.chat.push(msg);
    if (room.chat.length > 40) room.chat.splice(0, room.chat.length - 40);
    return msg;
  }

  /**
   * Server-authoritative PvP hit validation:
   * checks room PvP flag, passive modes, alive state, cooldown, distance plausibility,
   * weapon damage cap, and updates HP/kills/deaths cleanly.
   */
  processHit(
    roomCode: string,
    attackerId: string,
    targetId: string,
    rawDamage: unknown,
    rawWeapon: unknown,
    headshot: boolean,
    now = Date.now(),
  ): HitValidationResult {
    const room = this.rooms.get(roomCode);
    if (!room) return { accepted: false, reason: 'Room not found', damage: 0, targetHp: 100, killed: false, headshot: false };
    if (!room.pvpEnabled) return { accepted: false, reason: 'PvP disabled in session', damage: 0, targetHp: 100, killed: false, headshot: false };
    if (attackerId === targetId) return { accepted: false, reason: 'Self-hit ignored', damage: 0, targetHp: 100, killed: false, headshot: false };

    const attacker = room.players.get(attackerId);
    const target = room.players.get(targetId);
    if (!attacker || !target) return { accepted: false, reason: 'Player missing', damage: 0, targetHp: 100, killed: false, headshot: false };
    if (attacker.dead || target.dead) return { accepted: false, reason: 'Player dead', damage: 0, targetHp: target.hp, killed: false, headshot: false };
    if (attacker.passive || target.passive) return { accepted: false, reason: 'Passive mode active', damage: 0, targetHp: target.hp, killed: false, headshot: false };
    if (attacker.interiorKind !== target.interiorKind) return { accepted: false, reason: 'Different interior', damage: 0, targetHp: target.hp, killed: false, headshot: false };

    // Plausibility check: attacker & target within max rifle/sniper range (260m)
    const dist = Math.hypot(attacker.x - target.x, attacker.z - target.z);
    if (dist > 260) return { accepted: false, reason: 'Out of range', damage: 0, targetHp: target.hp, killed: false, headshot: false };

    // Prevent rapid-fire packet flooding from same attacker to same target (< 70ms)
    const pairKey = `${attackerId}:${targetId}`;
    const lastAt = room.lastHitByPair.get(pairKey) ?? 0;
    if (now - lastAt < 70) return { accepted: false, reason: 'Hit rate limited', damage: 0, targetHp: target.hp, killed: false, headshot: false };
    room.lastHitByPair.set(pairKey, now);

    const weapon = typeof rawWeapon === 'string' && (VALID_ONLINE_WEAPONS as readonly string[]).includes(rawWeapon)
      ? rawWeapon
      : attacker.weapon;
    const maxWeaponDmg = weapon === 'sniper' || weapon === 'rpg' ? 95 : weapon === 'revolver' || weapon === 'shotgun' ? 68 : 42;
    const baseDmg = clampFinite(rawDamage, 4, maxWeaponDmg, 18);
    const finalDmg = Math.round(headshot ? Math.min(100, baseDmg * 1.45) : baseDmg);

    target.hp = Math.max(0, target.hp - finalDmg);
    let killed = false;
    if (target.hp <= 0) {
      target.dead = true;
      target.deaths += 1;
      attacker.kills += 1;
      killed = true;
    }

    return {
      accepted: true,
      damage: finalDmg,
      targetHp: target.hp,
      killed,
      headshot,
      attackerName: attacker.name,
      targetName: target.name,
      weapon,
    };
  }

  /** Lists all discoverable public lobbies sorted by player count descending. */
  listPublicRooms(): OnlineRoomSummary[] {
    const out: OnlineRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      out.push({
        code: room.code,
        players: room.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        isPrivate: false,
        pvpEnabled: room.pvpEnabled,
      });
    }
    out.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    return out;
  }
}
