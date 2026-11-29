// Real-time WebSocket multiplayer client for SAN NOVA ONLINE with auto-reconnect,
// ping/pong latency tracking, and idempotent room state synchronization.

import type {
  OnlineChatMessage,
  OnlineEmoteId,
  OnlinePlayerState,
  OnlineRoomSummary,
  OnlineStateDelta,
} from './onlineProtocol';

export interface OnlineClientCallbacks {
  onStatusChange(status: { connected: boolean; connecting: boolean; statusText: string; error: string | null }): void;
  onWelcome(data: {
    selfId: string;
    roomCode: string;
    isPrivate: boolean;
    pvpEnabled: boolean;
    worldHour: number;
    players: OnlinePlayerState[];
    chat: OnlineChatMessage[];
  }): void;
  onWorldTick(data: { worldHour: number; players: OnlinePlayerState[] }): void;
  onPlayerJoin(player: OnlinePlayerState): void;
  onPlayerLeave(id: string, name: string): void;
  onChat(msg: OnlineChatMessage): void;
  onShoot(ev: {
    shooterId: string;
    weapon: string;
    ox: number;
    oy: number;
    oz: number;
    tx: number;
    ty: number;
    tz: number;
  }): void;
  onDamaged(ev: {
    attackerId: string;
    attackerName: string;
    targetId: string;
    damage: number;
    targetHp: number;
    weapon: string;
    headshot: boolean;
  }): void;
  onKilled(ev: {
    attackerId: string;
    attackerName: string;
    victimId: string;
    victimName: string;
    weapon: string;
    headshot: boolean;
  }): void;
  onEmote(ev: { playerId: string; playerName: string; emoteId: OnlineEmoteId; text: string }): void;
  onPong(pingMs: number): void;
}

export interface OnlineConnectOptions {
  name: string;
  color: string;
  roomCode?: string;
  mode: 'public' | 'private';
  passive: boolean;
  pvpEnabled?: boolean;
}

export async function fetchPublicRooms(): Promise<OnlineRoomSummary[]> {
  try {
    const res = await fetch('/api/online/rooms', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: OnlineRoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private cb: OnlineClientCallbacks;
  private opts: OnlineConnectOptions | null = null;
  private intentionalClose = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastStateSentAt = 0;

  connected = false;
  connecting = false;
  selfId: string | null = null;
  roomCode: string | null = null;

  constructor(cb: OnlineClientCallbacks) {
    this.cb = cb;
  }

  connect(opts: OnlineConnectOptions) {
    this.disconnect(false);
    this.opts = { ...opts };
    this.intentionalClose = false;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  disconnect(notify = true) {
    this.intentionalClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.connected = false;
    this.connecting = false;
    this.selfId = null;
    this.roomCode = null;
    if (notify) {
      this.cb.onStatusChange({ connected: false, connecting: false, statusText: 'Offline (Solo)', error: null });
    }
  }

  private openSocket() {
    if (!this.opts) return;
    this.connecting = true;
    this.connected = false;
    this.cb.onStatusChange({
      connected: false,
      connecting: true,
      statusText: this.reconnectAttempt > 0 ? 'Reconnecting to San Nova Online…' : 'Connecting to San Nova Online…',
      error: null,
    });

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/api/online`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.connecting = false;
      this.cb.onStatusChange({
        connected: false,
        connecting: false,
        statusText: 'Online unavailable',
        error: 'WebSocket connection could not be opened on this host.',
      });
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws || !this.opts) return;
      this.reconnectAttempt = 0;
      this.sendRaw({
        type: 'hello',
        name: this.opts.name,
        color: this.opts.color,
        roomCode: this.roomCode || this.opts.roomCode || '',
        mode: this.opts.mode,
        passive: this.opts.passive,
        pvpEnabled: this.opts.pvpEnabled ?? true,
      });
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.connected) this.sendRaw({ type: 'ping', t: Date.now() });
      }, 4000);
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'welcome': {
          this.connected = true;
          this.connecting = false;
          this.selfId = String(msg.selfId ?? '');
          this.roomCode = String(msg.roomCode ?? '');
          if (this.opts) this.opts.roomCode = this.roomCode;
          this.cb.onStatusChange({
            connected: true,
            connecting: false,
            statusText: `Online · ${this.roomCode}`,
            error: null,
          });
          this.cb.onWelcome({
            selfId: this.selfId,
            roomCode: this.roomCode,
            isPrivate: Boolean(msg.isPrivate),
            pvpEnabled: msg.pvpEnabled !== false,
            worldHour: Number(msg.worldHour ?? 11.2),
            players: Array.isArray(msg.players) ? (msg.players as OnlinePlayerState[]) : [],
            chat: Array.isArray(msg.chat) ? (msg.chat as OnlineChatMessage[]) : [],
          });
          this.sendRaw({ type: 'ping', t: Date.now() });
          break;
        }
        case 'world:tick': {
          this.cb.onWorldTick({
            worldHour: Number(msg.worldHour ?? 11.2),
            players: Array.isArray(msg.players) ? (msg.players as OnlinePlayerState[]) : [],
          });
          break;
        }
        case 'player:join': {
          if (msg.player) this.cb.onPlayerJoin(msg.player as OnlinePlayerState);
          break;
        }
        case 'player:leave': {
          this.cb.onPlayerLeave(String(msg.id ?? ''), String(msg.name ?? 'Player'));
          break;
        }
        case 'chat': {
          if (msg.message) this.cb.onChat(msg.message as OnlineChatMessage);
          break;
        }
        case 'shoot': {
          this.cb.onShoot({
            shooterId: String(msg.shooterId ?? ''),
            weapon: String(msg.weapon ?? 'pistol'),
            ox: Number(msg.ox ?? 0),
            oy: Number(msg.oy ?? 1),
            oz: Number(msg.oz ?? 0),
            tx: Number(msg.tx ?? 0),
            ty: Number(msg.ty ?? 1),
            tz: Number(msg.tz ?? 0),
          });
          break;
        }
        case 'player:damaged': {
          this.cb.onDamaged({
            attackerId: String(msg.attackerId ?? ''),
            attackerName: String(msg.attackerName ?? 'Player'),
            targetId: String(msg.targetId ?? ''),
            damage: Number(msg.damage ?? 0),
            targetHp: Number(msg.targetHp ?? 100),
            weapon: String(msg.weapon ?? 'pistol'),
            headshot: Boolean(msg.headshot),
          });
          break;
        }
        case 'player:killed': {
          this.cb.onKilled({
            attackerId: String(msg.attackerId ?? ''),
            attackerName: String(msg.attackerName ?? 'Player'),
            victimId: String(msg.victimId ?? ''),
            victimName: String(msg.victimName ?? 'Player'),
            weapon: String(msg.weapon ?? 'pistol'),
            headshot: Boolean(msg.headshot),
          });
          break;
        }
        case 'emote': {
          this.cb.onEmote({
            playerId: String(msg.playerId ?? ''),
            playerName: String(msg.playerName ?? 'Player'),
            emoteId: (msg.emoteId as OnlineEmoteId) ?? 'wave',
            text: String(msg.text ?? ''),
          });
          break;
        }
        case 'pong': {
          const sentAt = Number(msg.t ?? 0);
          if (sentAt > 0) {
            const rtt = Math.max(1, Math.min(999, Date.now() - sentAt));
            this.cb.onPong(rtt);
          }
          break;
        }
        case 'error': {
          const errText = String(msg.error ?? 'Connection rejected by server');
          this.cb.onStatusChange({ connected: false, connecting: false, statusText: 'Session Error', error: errText });
          this.intentionalClose = true;
          ws.close();
          break;
        }
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect / error display cleanly
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      this.connecting = false;
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.intentionalClose || !this.opts) return;

      this.reconnectAttempt += 1;
      if (this.reconnectAttempt > 5) {
        this.cb.onStatusChange({
          connected: false,
          connecting: false,
          statusText: 'Disconnected',
          error: 'Could not reach the San Nova Online server. Check connection and try again.',
        });
        return;
      }
      const delay = Math.min(5000, 900 * Math.pow(1.6, this.reconnectAttempt - 1));
      this.cb.onStatusChange({
        connected: false,
        connecting: true,
        statusText: `Reconnecting (${this.reconnectAttempt}/5)…`,
        error: null,
      });
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.openSocket();
      }, delay);
    };
  }

  private sendRaw(payload: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing socket
    }
  }

  sendState(delta: OnlineStateDelta, force = false) {
    if (!this.connected) return;
    const now = performance.now();
    if (!force && now - this.lastStateSentAt < 64) return; // ~15.6 Hz smooth cadence
    this.lastStateSentAt = now;
    this.sendRaw({ type: 'state', ...delta });
  }

  sendChat(text: string) {
    if (!this.connected) return;
    const clean = text.trim();
    if (!clean) return;
    this.sendRaw({ type: 'chat', text: clean });
  }

  sendShoot(weapon: string, ox: number, oy: number, oz: number, tx: number, ty: number, tz: number) {
    if (!this.connected) return;
    this.sendRaw({ type: 'shoot', weapon, ox, oy, oz, tx, ty, tz });
  }

  sendHit(targetId: string, damage: number, weapon: string, headshot: boolean) {
    if (!this.connected) return;
    this.sendRaw({ type: 'hit', targetId, damage, weapon, headshot });
  }

  sendEmote(emoteId: OnlineEmoteId) {
    if (!this.connected) return;
    this.sendRaw({ type: 'emote', emoteId });
  }

  sendPassive(passive: boolean) {
    if (this.opts) this.opts.passive = passive;
    if (!this.connected) return;
    this.sendRaw({ type: 'passive', passive });
  }
}
