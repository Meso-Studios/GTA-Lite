// Real-time multiplayer client for SAN NOVA ONLINE with primary WebSocket transport,
// automatic seamless HTTP-sync fallback (for proxies/hosts where WS upgrades drop),
// ping/pong latency tracking, and crash-proof callback isolation.

import type {
  OnlineChatMessage,
  OnlineEmoteId,
  OnlinePlayerState,
  OnlineRoomEvent,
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
  private handshakeTimer: number | null = null;
  private pingTimer: number | null = null;
  private httpPollTimer: number | null = null;
  private httpInFlight = false;
  private reconnectAttempt = 0;
  private lastStateSentAt = 0;
  private latestState: OnlineStateDelta | null = null;
  private httpEventSeq = 0;
  private httpFailCount = 0;
  private unloadHandler: (() => void) | null = null;

  transport: 'ws' | 'http' | null = null;
  connected = false;
  connecting = false;
  selfId: string | null = null;
  roomCode: string | null = null;

  constructor(cb: OnlineClientCallbacks) {
    this.cb = cb;
  }

  private safeCall(fn: () => void) {
    try {
      fn();
    } catch {
      // Never allow UI/scene errors to break the multiplayer transport loop
    }
  }

  connect(opts: OnlineConnectOptions) {
    this.disconnect(false);
    this.opts = { ...opts };
    this.intentionalClose = false;
    this.reconnectAttempt = 0;
    this.httpFailCount = 0;
    this.openSocket();
  }

  disconnect(notify = true) {
    this.intentionalClose = true;
    const prevTransport = this.transport;
    const prevRoom = this.roomCode;
    const prevSelf = this.selfId;

    this.clearTimers();
    if (this.unloadHandler) {
      window.removeEventListener('beforeunload', this.unloadHandler);
      this.unloadHandler = null;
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

    if (prevTransport === 'http' && prevRoom && prevSelf) {
      fetch('/api/online/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode: prevRoom, playerId: prevSelf }),
        keepalive: true,
      }).catch(() => {});
    }

    this.transport = null;
    this.connected = false;
    this.connecting = false;
    this.selfId = null;
    this.roomCode = null;
    this.latestState = null;
    if (notify) {
      this.safeCall(() =>
        this.cb.onStatusChange({ connected: false, connecting: false, statusText: 'Offline (Solo)', error: null }),
      );
    }
  }

  private clearTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.handshakeTimer !== null) {
      window.clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.httpPollTimer !== null) {
      window.clearInterval(this.httpPollTimer);
      this.httpPollTimer = null;
    }
  }

  private openSocket() {
    if (!this.opts || this.intentionalClose) return;
    this.connecting = true;
    this.connected = false;
    this.safeCall(() =>
      this.cb.onStatusChange({
        connected: false,
        connecting: true,
        statusText: this.reconnectAttempt > 0 ? 'Reconnecting to San Nova Online…' : 'Connecting to San Nova Online…',
        error: null,
      }),
    );

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/api/online`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      void this.connectHttpFallback();
      return;
    }
    this.ws = ws;
    let welcomed = false;

    // If WebSocket handshake doesn't complete within 2.8s (e.g. proxy blocks WS), fall back cleanly to real HTTP sync
    this.handshakeTimer = window.setTimeout(() => {
      this.handshakeTimer = null;
      if (!welcomed && this.ws === ws && !this.intentionalClose) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onclose = null;
          ws.onerror = null;
          ws.close();
        } catch {
          // Ignore close errors
        }
        this.ws = null;
        void this.connectHttpFallback();
      }
    }, 2800);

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
        if (this.connected && this.transport === 'ws') this.sendRaw({ type: 'ping', t: Date.now() });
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

      if (msg.type === 'welcome') {
        welcomed = true;
        if (this.handshakeTimer !== null) {
          window.clearTimeout(this.handshakeTimer);
          this.handshakeTimer = null;
        }
        this.transport = 'ws';
        this.connected = true;
        this.connecting = false;
        this.selfId = String(msg.selfId ?? '');
        this.roomCode = String(msg.roomCode ?? '');
        if (this.opts) this.opts.roomCode = this.roomCode;
        this.safeCall(() =>
          this.cb.onStatusChange({
            connected: true,
            connecting: false,
            statusText: `Online · ${this.roomCode}`,
            error: null,
          }),
        );
        this.safeCall(() =>
          this.cb.onWelcome({
            selfId: this.selfId!,
            roomCode: this.roomCode!,
            isPrivate: Boolean(msg.isPrivate),
            pvpEnabled: msg.pvpEnabled !== false,
            worldHour: Number(msg.worldHour ?? 11.2),
            players: Array.isArray(msg.players) ? (msg.players as OnlinePlayerState[]) : [],
            chat: Array.isArray(msg.chat) ? (msg.chat as OnlineChatMessage[]) : [],
          }),
        );
        this.sendRaw({ type: 'ping', t: Date.now() });
        return;
      }

      if (msg.type === 'error') {
        const errText = String(msg.error ?? 'Connection rejected by server');
        this.safeCall(() =>
          this.cb.onStatusChange({ connected: false, connecting: false, statusText: 'Session Error', error: errText }),
        );
        this.intentionalClose = true;
        ws.close();
        return;
      }

      this.dispatchIncomingMessage(msg);
    };

    ws.onerror = () => {
      // Handled cleanly in onclose
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.handshakeTimer !== null) {
        window.clearTimeout(this.handshakeTimer);
        this.handshakeTimer = null;
      }
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.intentionalClose || !this.opts) return;

      // If WebSocket failed before ever receiving welcome, immediately fall back to real HTTP sync
      if (!welcomed) {
        void this.connectHttpFallback();
        return;
      }

      this.connected = false;
      this.connecting = false;
      this.transport = null;
      this.reconnectAttempt += 1;
      if (this.reconnectAttempt > 3) {
        // After 3 WS reconnect attempts, fall back seamlessly to HTTP sync instead of kicking player offline
        void this.connectHttpFallback();
        return;
      }
      const delay = Math.min(3500, 800 * Math.pow(1.5, this.reconnectAttempt - 1));
      this.safeCall(() =>
        this.cb.onStatusChange({
          connected: false,
          connecting: true,
          statusText: `Reconnecting (${this.reconnectAttempt}/3)…`,
          error: null,
        }),
      );
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.openSocket();
      }, delay);
    };
  }

  /** Seamless real-time HTTP sync transport backed by the exact same server rooms when WS upgrades are unavailable. */
  private async connectHttpFallback() {
    if (!this.opts || this.intentionalClose) return;
    this.clearTimers();
    this.connecting = true;
    this.connected = false;
    try {
      const t0 = performance.now();
      const res = await fetch('/api/online/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.opts.name,
          color: this.opts.color,
          roomCode: this.roomCode || this.opts.roomCode || '',
          mode: this.opts.mode,
          passive: this.opts.passive,
          pvpEnabled: this.opts.pvpEnabled ?? true,
        }),
      });
      if (this.intentionalClose) return;
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        this.connecting = false;
        this.safeCall(() =>
          this.cb.onStatusChange({
            connected: false,
            connecting: false,
            statusText: 'Online unavailable',
            error: errBody.error || 'Could not reach the San Nova Online server. Try again in a moment.',
          }),
        );
        return;
      }
      const data = (await res.json()) as {
        selfId: string;
        roomCode: string;
        isPrivate: boolean;
        pvpEnabled: boolean;
        worldHour: number;
        players: OnlinePlayerState[];
        chat: OnlineChatMessage[];
        eventSeq: number;
      };
      if (this.intentionalClose) return;

      this.transport = 'http';
      this.connected = true;
      this.connecting = false;
      this.selfId = data.selfId;
      this.roomCode = data.roomCode;
      this.httpEventSeq = Number(data.eventSeq ?? 0);
      this.httpFailCount = 0;
      if (this.opts) this.opts.roomCode = this.roomCode;

      const rtt = Math.max(1, Math.min(999, Math.round(performance.now() - t0)));
      this.safeCall(() => this.cb.onPong(rtt));
      this.safeCall(() =>
        this.cb.onStatusChange({
          connected: true,
          connecting: false,
          statusText: `Online · ${this.roomCode}`,
          error: null,
        }),
      );
      this.safeCall(() =>
        this.cb.onWelcome({
          selfId: data.selfId,
          roomCode: data.roomCode,
          isPrivate: Boolean(data.isPrivate),
          pvpEnabled: data.pvpEnabled !== false,
          worldHour: Number(data.worldHour ?? 11.2),
          players: Array.isArray(data.players) ? data.players : [],
          chat: Array.isArray(data.chat) ? data.chat : [],
        }),
      );

      this.unloadHandler = () => {
        if (this.roomCode && this.selfId) {
          navigator.sendBeacon?.(
            '/api/online/leave',
            new Blob([JSON.stringify({ roomCode: this.roomCode, playerId: this.selfId })], {
              type: 'application/json',
            }),
          );
        }
      };
      window.addEventListener('beforeunload', this.unloadHandler);

      this.httpPollTimer = window.setInterval(() => {
        void this.pollHttpSync();
      }, 220);
    } catch {
      this.connecting = false;
      this.connected = false;
      this.safeCall(() =>
        this.cb.onStatusChange({
          connected: false,
          connecting: false,
          statusText: 'Disconnected',
          error: 'Could not reach the San Nova Online server. Check connection and try again.',
        }),
      );
    }
  }

  private async pollHttpSync() {
    if (this.intentionalClose || this.transport !== 'http' || !this.roomCode || !this.selfId || this.httpInFlight) {
      return;
    }
    this.httpInFlight = true;
    const t0 = performance.now();
    try {
      const res = await fetch('/api/online/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: this.roomCode,
          playerId: this.selfId,
          sinceSeq: this.httpEventSeq,
          state: this.latestState,
        }),
      });
      if (this.intentionalClose || this.transport !== 'http') return;
      if (res.status === 404) {
        // Server restarted or session expired — seamlessly re-join the same room!
        this.httpInFlight = false;
        void this.connectHttpFallback();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        worldHour: number;
        players: OnlinePlayerState[];
        events?: OnlineRoomEvent[];
        eventSeq?: number;
      };
      this.httpFailCount = 0;
      const rtt = Math.max(1, Math.min(999, Math.round(performance.now() - t0)));
      this.safeCall(() => this.cb.onPong(rtt));
      this.safeCall(() =>
        this.cb.onWorldTick({
          worldHour: Number(data.worldHour ?? 11.2),
          players: Array.isArray(data.players) ? data.players : [],
        }),
      );
      if (Array.isArray(data.events)) {
        for (const ev of data.events) {
          if (ev.seq <= this.httpEventSeq) continue;
          this.httpEventSeq = ev.seq;
          // Avoid echoing our own join/shoot events
          if (ev.type === 'player:join' && (ev.payload.player as OnlinePlayerState | undefined)?.id === this.selfId) {
            continue;
          }
          if (ev.type === 'shoot' && ev.payload.shooterId === this.selfId) continue;
          this.dispatchIncomingMessage({ type: ev.type, ...ev.payload });
        }
      }
      if (typeof data.eventSeq === 'number' && data.eventSeq > this.httpEventSeq) {
        this.httpEventSeq = data.eventSeq;
      }
    } catch {
      this.httpFailCount += 1;
      if (this.httpFailCount >= 8) {
        this.clearTimers();
        this.connected = false;
        this.connecting = false;
        this.safeCall(() =>
          this.cb.onStatusChange({
            connected: false,
            connecting: false,
            statusText: 'Disconnected',
            error: 'Lost connection to San Nova Online server.',
          }),
        );
      }
    } finally {
      this.httpInFlight = false;
    }
  }

  private dispatchIncomingMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'world:tick': {
        this.safeCall(() =>
          this.cb.onWorldTick({
            worldHour: Number(msg.worldHour ?? 11.2),
            players: Array.isArray(msg.players) ? (msg.players as OnlinePlayerState[]) : [],
          }),
        );
        break;
      }
      case 'player:join': {
        if (msg.player) this.safeCall(() => this.cb.onPlayerJoin(msg.player as OnlinePlayerState));
        break;
      }
      case 'player:leave': {
        this.safeCall(() => this.cb.onPlayerLeave(String(msg.id ?? ''), String(msg.name ?? 'Player')));
        break;
      }
      case 'chat': {
        if (msg.message) this.safeCall(() => this.cb.onChat(msg.message as OnlineChatMessage));
        break;
      }
      case 'shoot': {
        this.safeCall(() =>
          this.cb.onShoot({
            shooterId: String(msg.shooterId ?? ''),
            weapon: String(msg.weapon ?? 'pistol'),
            ox: Number(msg.ox ?? 0),
            oy: Number(msg.oy ?? 1),
            oz: Number(msg.oz ?? 0),
            tx: Number(msg.tx ?? 0),
            ty: Number(msg.ty ?? 1),
            tz: Number(msg.tz ?? 0),
          }),
        );
        break;
      }
      case 'player:damaged': {
        this.safeCall(() =>
          this.cb.onDamaged({
            attackerId: String(msg.attackerId ?? ''),
            attackerName: String(msg.attackerName ?? 'Player'),
            targetId: String(msg.targetId ?? ''),
            damage: Number(msg.damage ?? 0),
            targetHp: Number(msg.targetHp ?? 100),
            weapon: String(msg.weapon ?? 'pistol'),
            headshot: Boolean(msg.headshot),
          }),
        );
        break;
      }
      case 'player:killed': {
        this.safeCall(() =>
          this.cb.onKilled({
            attackerId: String(msg.attackerId ?? ''),
            attackerName: String(msg.attackerName ?? 'Player'),
            victimId: String(msg.victimId ?? ''),
            victimName: String(msg.victimName ?? 'Player'),
            weapon: String(msg.weapon ?? 'pistol'),
            headshot: Boolean(msg.headshot),
          }),
        );
        break;
      }
      case 'emote': {
        this.safeCall(() =>
          this.cb.onEmote({
            playerId: String(msg.playerId ?? ''),
            playerName: String(msg.playerName ?? 'Player'),
            emoteId: (msg.emoteId as OnlineEmoteId) ?? 'wave',
            text: String(msg.text ?? ''),
          }),
        );
        break;
      }
      case 'pong': {
        const sentAt = Number(msg.t ?? 0);
        if (sentAt > 0) {
          const rtt = Math.max(1, Math.min(999, Date.now() - sentAt));
          this.safeCall(() => this.cb.onPong(rtt));
        }
        break;
      }
    }
  }

  private sendRaw(payload: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing socket
    }
  }

  private sendHttpAction(action: string, extra: Record<string, unknown>) {
    if (!this.roomCode || !this.selfId) return;
    fetch('/api/online/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomCode: this.roomCode,
        playerId: this.selfId,
        action,
        ...extra,
      }),
    }).catch(() => {});
  }

  sendState(delta: OnlineStateDelta, force = false) {
    if (!this.connected) return;
    this.latestState = delta;
    if (this.transport === 'http') return; // Sent automatically on the 220ms sync cadence
    const now = performance.now();
    if (!force && now - this.lastStateSentAt < 64) return;
    this.lastStateSentAt = now;
    this.sendRaw({ type: 'state', ...delta });
  }

  sendChat(text: string) {
    if (!this.connected) return;
    const clean = text.trim();
    if (!clean) return;
    if (this.transport === 'http') this.sendHttpAction('chat', { text: clean });
    else this.sendRaw({ type: 'chat', text: clean });
  }

  sendShoot(weapon: string, ox: number, oy: number, oz: number, tx: number, ty: number, tz: number) {
    if (!this.connected) return;
    if (this.transport === 'http') this.sendHttpAction('shoot', { weapon, ox, oy, oz, tx, ty, tz });
    else this.sendRaw({ type: 'shoot', weapon, ox, oy, oz, tx, ty, tz });
  }

  sendHit(targetId: string, damage: number, weapon: string, headshot: boolean) {
    if (!this.connected) return;
    if (this.transport === 'http') this.sendHttpAction('hit', { targetId, damage, weapon, headshot });
    else this.sendRaw({ type: 'hit', targetId, damage, weapon, headshot });
  }

  sendEmote(emoteId: OnlineEmoteId) {
    if (!this.connected) return;
    if (this.transport === 'http') this.sendHttpAction('emote', { emoteId });
    else this.sendRaw({ type: 'emote', emoteId });
  }

  sendPassive(passive: boolean) {
    if (this.opts) this.opts.passive = passive;
    if (!this.connected) return;
    if (this.transport === 'http') this.sendHttpAction('passive', { passive });
    else this.sendRaw({ type: 'passive', passive });
  }
}
