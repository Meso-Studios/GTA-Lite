import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import crypto from 'crypto';
import {
  OnlineRoomManager,
  ONLINE_EMOTES,
  sanitizeChatText,
  type OnlineEmoteId,
} from './src/game/onlineProtocol';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_LIVE_MODEL = 'gemini-3.8-live';
const VALID_LIVE_VOICES = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'] as const;

const VALID_INTENTS = [
  'stroll',
  'approach_player',
  'follow_player',
  'flee',
  'confront',
  'photo',
  'chat_nearby',
  'wave',
  'shop',
  'watch',
] as const;

const VALID_MOODS = ['chill', 'excited', 'suspicious', 'scared', 'angry', 'friendly'] as const;

let cachedAi: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;
  if (!cachedAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown Gemini API error');
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Gemini API key was rejected. Please check your API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Gemini API rate limit or quota reached. Please wait a moment or check Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Gemini model "${GEMINI_MODEL}" was not found.`,
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: `Gemini NPC request failed: ${msg.slice(0, 180)}`,
  };
}

interface BatchNpcInput {
  id: number;
  name: string;
  role: string;
  occupation: string;
  personality: string;
  mood: string;
  dist: number;
  indoor: boolean;
  hostile: boolean;
  lastLine?: string;
}

interface WorldSnapInput {
  district: string;
  timeStr: string;
  isNight: boolean;
  wanted: number;
  playerArmed: boolean;
  playerWeapon: string;
  playerInVehicle: boolean;
  playerVehicleName: string;
  playerSpeedKmh: number;
  playerFiring: boolean;
  playerFighting: boolean;
  recentEvent?: string;
}

interface TalkHistoryEntry {
  from: 'player' | 'npc';
  text: string;
}

function sanitizeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/gemini-npc/status', (_req, res) => {
    const configured = Boolean((process.env.GEMINI_API_KEY ?? '').trim());
    res.json({ configured, model: GEMINI_MODEL, liveModel: GEMINI_LIVE_MODEL });
  });

  app.post('/api/gemini-npc/batch', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable Gemini AI NPCs.',
      });
      return;
    }

    const body = req.body as { world?: WorldSnapInput; npcs?: BatchNpcInput[] } | undefined;
    if (!body || !body.world || !Array.isArray(body.npcs) || body.npcs.length === 0) {
      res.status(400).json({ code: 'INVALID_REQUEST', error: 'Expected world context and a non-empty npcs array.' });
      return;
    }

    const npcs = body.npcs.slice(0, 6).map((n) => ({
      id: Math.trunc(sanitizeNum(n.id, 0)),
      name: sanitizeStr(n.name, 36) || 'Citizen',
      role: sanitizeStr(n.role, 24) || 'civ',
      occupation: sanitizeStr(n.occupation, 36) || 'local',
      personality: sanitizeStr(n.personality, 60) || 'streetwise',
      mood: sanitizeStr(n.mood, 20) || 'chill',
      dist: Math.round(sanitizeNum(n.dist, 12) * 10) / 10,
      indoor: Boolean(n.indoor),
      hostile: Boolean(n.hostile),
      lastLine: sanitizeStr(n.lastLine, 80),
    })).filter((n) => n.id > 0);

    if (npcs.length === 0) {
      res.status(400).json({ code: 'INVALID_REQUEST', error: 'No valid NPC IDs provided.' });
      return;
    }

    const w: WorldSnapInput = {
      district: sanitizeStr(body.world.district, 48) || 'SAN NOVA',
      timeStr: sanitizeStr(body.world.timeStr, 12) || '12:00',
      isNight: Boolean(body.world.isNight),
      wanted: Math.max(0, Math.min(5, Math.trunc(sanitizeNum(body.world.wanted, 0)))),
      playerArmed: Boolean(body.world.playerArmed),
      playerWeapon: sanitizeStr(body.world.playerWeapon, 32) || 'Fists',
      playerInVehicle: Boolean(body.world.playerInVehicle),
      playerVehicleName: sanitizeStr(body.world.playerVehicleName, 36),
      playerSpeedKmh: Math.round(sanitizeNum(body.world.playerSpeedKmh, 0)),
      playerFiring: Boolean(body.world.playerFiring),
      playerFighting: Boolean(body.world.playerFighting),
      recentEvent: sanitizeStr(body.world.recentEvent, 90),
    };

    const prompt = [
      `Location: ${w.district} at ${w.timeStr} (${w.isNight ? 'night' : 'day'}).`,
      `Player status: wanted=${w.wanted} stars, ${w.playerInVehicle ? `driving ${w.playerVehicleName || 'a car'} at ${w.playerSpeedKmh} km/h` : `on foot holding ${w.playerArmed ? w.playerWeapon : 'nothing'}`}${w.playerFiring ? ', ACTIVELY SHOOTING' : ''}${w.playerFighting ? ', IN A FIGHT' : ''}.`,
      w.recentEvent ? `Nearby event: ${w.recentEvent}.` : '',
      `Nearby NPCs to direct right now:`,
      ...npcs.map(
        (n) =>
          `- ID ${n.id}: ${n.name} (${n.role}, ${n.occupation}, trait: ${n.personality}, mood: ${n.mood}, ${n.dist}m away${n.indoor ? ', indoors' : ''}${n.hostile ? ', hostile' : ''}${n.lastLine ? `, prev line: "${n.lastLine}"` : ''})`,
      ),
      `Return one live decision JSON entry for EVERY NPC ID listed above.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are the live AI director controlling every NPC in SAN NOVA, a sunny Vice-City / Leonida open-world crime sandbox. For each NPC, decide an authentic real-time physical action (intent), brief internal thought (<= 55 chars), emotional mood, and ONE punchy, realistic, varied spoken line (6 to 16 words) that directly reacts to the player, their car/weapon/wanted stars, the district, or nearby events. Never break character, never mention AI or video games, never repeat their previous line. Use confront only for bold/hostile/cop/gang NPCs when provoked; use flee if the player is shooting or recklessly speeding close by; use photo for flashy cars or wild moments; use wave or approach_player for friendly locals.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              decisions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.INTEGER, description: 'Exact numeric NPC ID from input' },
                    intent: {
                      type: Type.STRING,
                      enum: [...VALID_INTENTS],
                      description: 'Physical steering behavior to execute right now',
                    },
                    mood: {
                      type: Type.STRING,
                      enum: [...VALID_MOODS],
                      description: 'Current emotional state',
                    },
                    thought: {
                      type: Type.STRING,
                      description: 'Brief inner reasoning under 55 characters',
                    },
                    speech: {
                      type: Type.STRING,
                      description: 'Short natural spoken line in character (6-16 words)',
                    },
                  },
                  required: ['id', 'intent', 'mood', 'thought', 'speech'],
                },
              },
            },
            required: ['decisions'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as { decisions?: unknown[] };
      res.json({
        model: GEMINI_MODEL,
        decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      });
    } catch (err) {
      const info = classifyGeminiError(err);
      res.status(info.status).json({ code: info.code, error: info.message });
    }
  });

  app.post('/api/gemini-npc/talk', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to talk with Gemini AI NPCs.',
      });
      return;
    }

    const body = req.body as {
      npc?: BatchNpcInput;
      world?: WorldSnapInput;
      message?: string;
      history?: TalkHistoryEntry[];
    } | undefined;

    const playerMsg = sanitizeStr(body?.message, 220);
    if (!body?.npc || !body?.world || !playerMsg) {
      res.status(400).json({ code: 'INVALID_REQUEST', error: 'Expected npc, world, and message.' });
      return;
    }

    const n = body.npc;
    const w = body.world;
    const hist = Array.isArray(body.history)
      ? body.history.slice(-6).map((h) => `${h.from === 'player' ? 'Player' : sanitizeStr(n.name, 32)}: ${sanitizeStr(h.text, 160)}`)
      : [];

    const prompt = [
      `You are ${sanitizeStr(n.name, 36) || 'a local citizen'}, a ${sanitizeStr(n.occupation, 36) || 'resident'} (${sanitizeStr(n.role, 20) || 'civ'}) in ${sanitizeStr(w.district, 48) || 'San Nova'} at ${sanitizeStr(w.timeStr, 12) || '12:00'}.`,
      `Your personality: ${sanitizeStr(n.personality, 60) || 'streetwise'}. Current mood: ${sanitizeStr(n.mood, 20) || 'chill'}.`,
      `Player nearby: wanted=${Math.trunc(sanitizeNum(w.wanted, 0))} stars, ${w.playerArmed ? `visibly holding ${sanitizeStr(w.playerWeapon, 32)}` : 'unarmed'}${w.playerInVehicle ? `, near ${sanitizeStr(w.playerVehicleName, 36)}` : ''}.`,
      hist.length ? `Conversation so far:\n${hist.join('\n')}` : '',
      `Player just said to you: "${playerMsg}"`,
      `Respond naturally in character (1-2 short spoken sentences max, lively San Nova street voice) and choose your immediate physical reaction.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are roleplaying a living citizen inside the open-world city of San Nova (Vice City / Miami inspired). Reply directly to what the player said in 1 to 2 crisp spoken sentences. Never break character, never mention being an AI or in a game. React realistically: if threatened or robbed while unarmed, either flee or hand over a small tipCash ($20-$150) nervously; if asked to hang out/team up nicely, you may follow_player; if insulted or challenged and you are bold/gang/guard, confront; if complimented or asked for local tips, wave or chat_nearby and give colorful San Nova neighborhood gossip (Ocean Beach, Golden Dunes, Little Havana, NovaBank, Wynwood, Airport).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'In-character spoken reply (1-2 concise sentences)' },
              intent: {
                type: Type.STRING,
                enum: [...VALID_INTENTS],
                description: 'Immediate physical reaction after replying',
              },
              mood: {
                type: Type.STRING,
                enum: [...VALID_MOODS],
                description: 'Updated emotional state',
              },
              thought: {
                type: Type.STRING,
                description: 'Short internal thought (<= 55 chars)',
              },
              tipCash: {
                type: Type.INTEGER,
                description: 'Optional cash handed to player (0 normally; 20-150 only if generously tipping or intimidated into handing over wallet)',
              },
            },
            required: ['reply', 'intent', 'mood', 'thought', 'tipCash'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        model: GEMINI_MODEL,
        reply: sanitizeStr(parsed.reply, 240) || 'Hey, watch yourself out here in San Nova.',
        intent: VALID_INTENTS.includes(parsed.intent as (typeof VALID_INTENTS)[number]) ? parsed.intent : 'watch',
        mood: VALID_MOODS.includes(parsed.mood as (typeof VALID_MOODS)[number]) ? parsed.mood : 'chill',
        thought: sanitizeStr(parsed.thought, 64),
        tipCash: Math.max(0, Math.min(200, Math.trunc(sanitizeNum(parsed.tipCash, 0)))),
      });
    } catch (err) {
      const info = classifyGeminiError(err);
      res.status(info.status).json({ code: info.code, error: info.message });
    }
  });

  // ── SAN NOVA ONLINE: Real-Time Server-Authoritative Multiplayer (WS + HTTP fallback) ──
  const onlineManager = new OnlineRoomManager();

  interface OnlineSocketMeta {
    ws: WebSocket;
    playerId: string;
    roomCode: string | null;
    isAlive: boolean;
    lastChatAt: number;
    lastShootAt: number;
    lastEmoteAt: number;
    stateCountWindowStart: number;
    stateCountInWindow: number;
  }

  const roomSockets = new Map<string, Set<OnlineSocketMeta>>();
  const activeWsIds = new Set<string>();
  const httpRateLimits = new Map<string, { lastChatAt: number; lastShootAt: number; lastEmoteAt: number }>();

  const broadcastRoom = (roomCode: string, payload: Record<string, unknown>, excludePlayerId?: string) => {
    const set = roomSockets.get(roomCode);
    if (!set || set.size === 0) return;
    const raw = JSON.stringify(payload);
    for (const meta of set) {
      if (excludePlayerId && meta.playerId === excludePlayerId) continue;
      if (meta.ws.readyState === WebSocket.OPEN) {
        try {
          meta.ws.send(raw);
        } catch {
          // Ignore send errors
        }
      }
    }
  };

  const emitRoomEvent = (
    roomCode: string,
    type: 'player:join' | 'player:leave' | 'chat' | 'emote' | 'shoot' | 'player:damaged' | 'player:killed',
    payload: Record<string, unknown>,
    excludeWsPlayerId?: string,
  ) => {
    onlineManager.pushRoomEvent(roomCode, type, payload);
    broadcastRoom(roomCode, { type, ...payload }, excludeWsPlayerId);
  };

  app.get('/api/online/rooms', (_req, res) => {
    res.json({ rooms: onlineManager.listPublicRooms() });
  });

  // Real HTTP fallback endpoints for environments/proxies that block WebSocket upgrades
  app.post('/api/online/join', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const now = Date.now();
      const playerId = typeof body.playerId === 'string' && /^p_[a-zA-Z0-9_-]{6,24}$/.test(body.playerId)
        ? body.playerId
        : `p_${crypto.randomBytes(6).toString('hex')}`;
      const mode = body.mode === 'private' ? 'private' : 'public';
      const requestedCode = typeof body.roomCode === 'string' ? body.roomCode : null;
      const passive = Boolean(body.passive);
      const pvpEnabled = body.pvpEnabled !== false;

      const joined = onlineManager.joinPlayer(
        requestedCode,
        mode,
        playerId,
        body.name,
        body.color,
        passive,
        pvpEnabled,
        now,
      );
      if (!joined.ok) {
        res.status(409).json({ error: joined.error });
        return;
      }
      const { room, player } = joined;
      const worldHour = onlineManager.advanceClock(room, now);
      emitRoomEvent(room.code, 'player:join', { player }, player.id);
      const joinMsg = onlineManager.addChatMessage(
        room.code,
        'system',
        'SAN NOVA',
        '#38bdf8',
        `${player.name} joined ${room.code}.`,
        true,
        now,
      );
      if (joinMsg) emitRoomEvent(room.code, 'chat', { message: joinMsg });

      res.json({
        selfId: player.id,
        roomCode: room.code,
        isPrivate: room.isPrivate,
        pvpEnabled: room.pvpEnabled,
        worldHour,
        players: Array.from(room.players.values()),
        chat: room.chat,
        eventSeq: room.eventSeq,
      });
    } catch {
      res.status(500).json({ error: 'Failed to join session.' });
    }
  });

  app.post('/api/online/sync', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const roomCode = typeof body.roomCode === 'string' ? body.roomCode : '';
      const playerId = typeof body.playerId === 'string' ? body.playerId : '';
      const sinceSeq = Number(body.sinceSeq ?? 0);
      const now = Date.now();

      const room = onlineManager.rooms.get(roomCode);
      if (!room || !room.players.has(playerId)) {
        res.status(404).json({ error: 'Session expired' });
        return;
      }
      if (body.state && typeof body.state === 'object') {
        onlineManager.updatePlayer(roomCode, playerId, body.state as Record<string, unknown>, now);
      } else {
        room.lastSeenAt.set(playerId, now);
      }
      const worldHour = onlineManager.advanceClock(room, now);
      const events = onlineManager.getRoomEventsSince(roomCode, sinceSeq);
      res.json({
        worldHour,
        players: Array.from(room.players.values()),
        events,
        eventSeq: room.eventSeq,
      });
    } catch {
      res.status(500).json({ error: 'Sync error' });
    }
  });

  app.post('/api/online/action', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const roomCode = typeof body.roomCode === 'string' ? body.roomCode : '';
      const playerId = typeof body.playerId === 'string' ? body.playerId : '';
      const action = typeof body.action === 'string' ? body.action : '';
      const now = Date.now();
      const room = onlineManager.rooms.get(roomCode);
      const sender = room?.players.get(playerId);
      if (!room || !sender) {
        res.status(404).json({ error: 'Session expired' });
        return;
      }
      room.lastSeenAt.set(playerId, now);
      let rl = httpRateLimits.get(playerId);
      if (!rl) {
        rl = { lastChatAt: 0, lastShootAt: 0, lastEmoteAt: 0 };
        httpRateLimits.set(playerId, rl);
      }

      if (action === 'chat') {
        if (now - rl.lastChatAt < 500) { res.json({ ok: true }); return; }
        rl.lastChatAt = now;
        const cleanText = sanitizeChatText(body.text);
        if (cleanText) {
          const chatMsg = onlineManager.addChatMessage(roomCode, sender.id, sender.name, sender.color, cleanText, false, now);
          if (chatMsg) emitRoomEvent(roomCode, 'chat', { message: chatMsg });
        }
      } else if (action === 'emote') {
        if (now - rl.lastEmoteAt < 1000) { res.json({ ok: true }); return; }
        rl.lastEmoteAt = now;
        const emoteId = typeof body.emoteId === 'string' && body.emoteId in ONLINE_EMOTES
          ? (body.emoteId as OnlineEmoteId)
          : 'wave';
        const text = ONLINE_EMOTES[emoteId];
        sender.lastEmote = { id: emoteId, text, at: now };
        emitRoomEvent(roomCode, 'emote', { playerId: sender.id, playerName: sender.name, emoteId, text });
      } else if (action === 'passive') {
        sender.passive = Boolean(body.passive);
      } else if (action === 'shoot') {
        if (now - rl.lastShootAt < 70 || sender.dead) { res.json({ ok: true }); return; }
        rl.lastShootAt = now;
        const ox = Number(body.ox), oy = Number(body.oy), oz = Number(body.oz);
        const tx = Number(body.tx), ty = Number(body.ty), tz = Number(body.tz);
        if ([ox, oy, oz, tx, ty, tz].every(Number.isFinite)) {
          emitRoomEvent(
            roomCode,
            'shoot',
            {
              shooterId: sender.id,
              weapon: sender.weapon,
              ox: Math.max(-5200, Math.min(7500, ox)),
              oy: Math.max(-20, Math.min(600, oy)),
              oz: Math.max(-5200, Math.min(7500, oz)),
              tx: Math.max(-5200, Math.min(7500, tx)),
              ty: Math.max(-20, Math.min(600, ty)),
              tz: Math.max(-5200, Math.min(7500, tz)),
            },
            sender.id,
          );
        }
      } else if (action === 'hit') {
        const targetId = typeof body.targetId === 'string' ? body.targetId : '';
        const hitRes = onlineManager.processHit(
          roomCode,
          playerId,
          targetId,
          body.damage,
          body.weapon,
          Boolean(body.headshot),
          now,
        );
        if (hitRes.accepted) {
          emitRoomEvent(roomCode, 'player:damaged', {
            attackerId: playerId,
            attackerName: hitRes.attackerName,
            targetId,
            damage: hitRes.damage,
            targetHp: hitRes.targetHp,
            weapon: hitRes.weapon,
            headshot: hitRes.headshot,
          });
          if (hitRes.killed) {
            emitRoomEvent(roomCode, 'player:killed', {
              attackerId: playerId,
              attackerName: hitRes.attackerName,
              victimId: targetId,
              victimName: hitRes.targetName,
              weapon: hitRes.weapon,
              headshot: hitRes.headshot,
            });
          }
        }
      }
      res.json({ ok: true, eventSeq: room.eventSeq });
    } catch {
      res.status(500).json({ error: 'Action error' });
    }
  });

  app.post('/api/online/leave', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const roomCode = typeof body.roomCode === 'string' ? body.roomCode : '';
      const playerId = typeof body.playerId === 'string' ? body.playerId : '';
      httpRateLimits.delete(playerId);
      const { room, removed } = onlineManager.leavePlayer(roomCode, playerId);
      if (removed) {
        emitRoomEvent(roomCode, 'player:leave', { id: removed.id, name: removed.name });
        if (room && room.players.size > 0) {
          const sysMsg = onlineManager.addChatMessage(
            roomCode,
            'system',
            'SAN NOVA',
            '#94a3b8',
            `${removed.name} left the session.`,
            true,
          );
          if (sysMsg) emitRoomEvent(roomCode, 'chat', { message: sysMsg });
        }
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const onlineWss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname === '/api/gemini-live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else if (pathname === '/api/online') {
      onlineWss.handleUpgrade(req, socket, head, (ws) => {
        onlineWss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  const npcWorldReactionTool: FunctionDeclaration = {
    name: 'setNpcReaction',
    description: 'Update the NPC physical action and mood in the 3D city based on what the player just said.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        intent: {
          type: Type.STRING,
          enum: [...VALID_INTENTS],
          description: 'Physical reaction to execute in the open world',
        },
        mood: {
          type: Type.STRING,
          enum: [...VALID_MOODS],
          description: 'Updated emotional state',
        },
        thought: {
          type: Type.STRING,
          description: 'Short internal thought under 50 characters',
        },
      },
      required: ['intent', 'mood', 'thought'],
    },
  };

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let initializing = false;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      clientWs.send(JSON.stringify(payload));
    };

    const cleanupSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('close', () => {
      closed = true;
      cleanupSession();
    });

    clientWs.on('error', () => {
      closed = true;
      cleanupSession();
    });

    clientWs.on('message', async (raw) => {
      if (closed) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'init') {
        if (liveSession || initializing) return;
        const ai = getGeminiClient();
        if (!ai) {
          safeSend({
            type: 'error',
            code: 'MISSING_API_KEY',
            error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
          });
          clientWs.close();
          return;
        }

        initializing = true;
        const npc = (msg.npc ?? {}) as Partial<BatchNpcInput>;
        const world = (msg.world ?? {}) as Partial<WorldSnapInput>;
        const reqVoice = sanitizeStr(msg.voiceName, 16);
        const voiceName = VALID_LIVE_VOICES.includes(reqVoice as (typeof VALID_LIVE_VOICES)[number])
          ? reqVoice
          : 'Zephyr';

        const npcName = sanitizeStr(npc.name, 36) || 'San Nova Local';
        const npcRole = sanitizeStr(npc.role, 24) || 'civ';
        const npcOcc = sanitizeStr(npc.occupation, 36) || 'resident';
        const npcPers = sanitizeStr(npc.personality, 60) || 'streetwise';
        const npcMood = sanitizeStr(npc.mood, 20) || 'chill';
        const district = sanitizeStr(world.district, 48) || 'San Nova';
        const timeStr = sanitizeStr(world.timeStr, 12) || '12:00';
        const wanted = Math.max(0, Math.min(5, Math.trunc(sanitizeNum(world.wanted, 0))));

        const systemInstruction = [
          `You are ${npcName}, a living ${npcOcc} (${npcRole}) in the sunny coastal city of San Nova (${district} at ${timeStr}).`,
          `Personality: ${npcPers}. Current mood: ${npcMood}.`,
          `Context right now: Player has ${wanted} wanted stars, ${world.playerArmed ? `visibly carrying a ${sanitizeStr(world.playerWeapon, 28)}` : 'unarmed'}${world.playerInVehicle ? `, near ${sanitizeStr(world.playerVehicleName, 32)}` : ''}${npc.indoor ? ', and you are currently indoors' : ''}.`,
          'Speak naturally and concisely in 1-2 short, lively spoken sentences as if talking face-to-face on the street. Never break character and never mention AI, prompts, or video games.',
          'Whenever the player threatens you, tells you to run, asks you to follow/hang out, insults you, or changes your mood, call setNpcReaction with an appropriate intent (flee, confront, follow_player, wave, chat_nearby, watch) and mood while speaking naturally.',
        ].join(' ');

        try {
          const session = await ai.live.connect({
            model: GEMINI_LIVE_MODEL,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: [npcWorldReactionTool] }],
              systemInstruction,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const sc = message.serverContent;
                if (sc?.inputTranscription?.text) {
                  safeSend({ type: 'inputTranscript', text: sc.inputTranscription.text });
                }
                if (sc?.outputTranscription?.text) {
                  safeSend({ type: 'outputTranscript', text: sc.outputTranscription.text });
                }
                for (const part of sc?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (sc?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }
                if (sc?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }
                if (message.toolCall?.functionCalls?.length) {
                  const responses = message.toolCall.functionCalls.map((call) => {
                    const args = (call.args ?? {}) as Record<string, unknown>;
                    const intent = VALID_INTENTS.includes(args.intent as (typeof VALID_INTENTS)[number])
                      ? String(args.intent)
                      : 'watch';
                    const mood = VALID_MOODS.includes(args.mood as (typeof VALID_MOODS)[number])
                      ? String(args.mood)
                      : 'chill';
                    const thought = sanitizeStr(args.thought, 60);
                    safeSend({ type: 'reaction', intent, mood, thought });
                    return {
                      id: call.id,
                      name: call.name,
                      response: { ok: true, applied: intent },
                    };
                  });
                  try {
                    session.sendToolResponse({ functionResponses: responses });
                  } catch {
                    // Ignore tool response send errors on closed session
                  }
                }
              },
              onerror: (err: unknown) => {
                const info = classifyGeminiError(err);
                safeSend({ type: 'error', code: info.code, error: info.message });
              },
              onclose: () => {
                if (!closed && clientWs.readyState === WebSocket.OPEN) {
                  clientWs.close();
                }
              },
            },
          });

          if (closed) {
            session.close();
            return;
          }
          liveSession = session;
          initializing = false;
          safeSend({ type: 'ready', voiceName, model: GEMINI_LIVE_MODEL });
        } catch (err) {
          initializing = false;
          const info = classifyGeminiError(err);
          safeSend({ type: 'error', code: info.code, error: info.message });
          clientWs.close();
        }
        return;
      }

      if (!liveSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // Ignore send errors on closing session
        }
      } else if (msg.type === 'text' && typeof msg.text === 'string') {
        const clean = sanitizeStr(msg.text, 220);
        if (clean) {
          try {
            liveSession.sendRealtimeInput({ text: clean });
          } catch {
            // Ignore send errors on closing session
          }
        }
      }
    });
  });

  // ── SAN NOVA ONLINE: WebSocket connection & authoritative room tick ──
  const sendToSocket = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  };

  const detachSocket = (meta: OnlineSocketMeta) => {
    activeWsIds.delete(meta.playerId);
    if (!meta.roomCode) return;
    const prevRoom = meta.roomCode;
    meta.roomCode = null;
    const set = roomSockets.get(prevRoom);
    if (set) {
      set.delete(meta);
      if (set.size === 0) roomSockets.delete(prevRoom);
    }
    const { room, removed } = onlineManager.leavePlayer(prevRoom, meta.playerId);
    if (removed) {
      emitRoomEvent(prevRoom, 'player:leave', { id: removed.id, name: removed.name });
      if (room && room.players.size > 0) {
        const sysMsg = onlineManager.addChatMessage(
          prevRoom,
          'system',
          'SAN NOVA',
          '#94a3b8',
          `${removed.name} left the session.`,
          true,
        );
        if (sysMsg) emitRoomEvent(prevRoom, 'chat', { message: sysMsg });
      }
    }
  };

  onlineWss.on('connection', (ws: WebSocket) => {
    const meta: OnlineSocketMeta = {
      ws,
      playerId: `p_${crypto.randomBytes(6).toString('hex')}`,
      roomCode: null,
      isAlive: true,
      lastChatAt: 0,
      lastShootAt: 0,
      lastEmoteAt: 0,
      stateCountWindowStart: Date.now(),
      stateCountInWindow: 0,
    };
    activeWsIds.add(meta.playerId);

    ws.on('pong', () => {
      meta.isAlive = true;
    });
    ws.on('close', () => detachSocket(meta));
    ws.on('error', () => detachSocket(meta));

    ws.on('message', (raw) => {
      try {
        meta.isAlive = true;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        const now = Date.now();
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'ping') {
          const sentAt = Number(msg.t ?? 0);
          if (meta.roomCode) {
            const r = onlineManager.rooms.get(meta.roomCode);
            const p = r?.players.get(meta.playerId);
            if (p && Number.isFinite(sentAt) && sentAt > 0) {
              p.pingMs = Math.max(1, Math.min(999, Math.abs(now - sentAt)));
            }
          }
          sendToSocket(ws, { type: 'pong', t: sentAt });
          return;
        }

        if (type === 'hello') {
          detachSocket(meta);
          activeWsIds.add(meta.playerId);
          const mode = msg.mode === 'private' ? 'private' : 'public';
          const requestedCode = typeof msg.roomCode === 'string' ? msg.roomCode : null;
          const passive = Boolean(msg.passive);
          const pvpEnabled = msg.pvpEnabled !== false;
          const res = onlineManager.joinPlayer(
            requestedCode,
            mode,
            meta.playerId,
            msg.name,
            msg.color,
            passive,
            pvpEnabled,
            now,
          );
          if (!res.ok) {
            sendToSocket(ws, { type: 'error', error: res.error });
            return;
          }
          const { room, player } = res;
          meta.roomCode = room.code;
          let set = roomSockets.get(room.code);
          if (!set) {
            set = new Set();
            roomSockets.set(room.code, set);
          }
          set.add(meta);

          const worldHour = onlineManager.advanceClock(room, now);
          sendToSocket(ws, {
            type: 'welcome',
            selfId: player.id,
            roomCode: room.code,
            isPrivate: room.isPrivate,
            pvpEnabled: room.pvpEnabled,
            worldHour,
            players: Array.from(room.players.values()),
            chat: room.chat,
          });

          emitRoomEvent(room.code, 'player:join', { player }, player.id);
          const joinMsg = onlineManager.addChatMessage(
            room.code,
            'system',
            'SAN NOVA',
            '#38bdf8',
            `${player.name} joined ${room.code}.`,
            true,
            now,
          );
          if (joinMsg) emitRoomEvent(room.code, 'chat', { message: joinMsg });
          return;
        }

        if (!meta.roomCode) return;

        if (type === 'state') {
          if (now - meta.stateCountWindowStart >= 1000) {
            meta.stateCountWindowStart = now;
            meta.stateCountInWindow = 0;
          }
          meta.stateCountInWindow += 1;
          if (meta.stateCountInWindow > 28) return; // per-socket state flood cap
          onlineManager.updatePlayer(meta.roomCode, meta.playerId, msg, now);
          return;
        }

        if (type === 'chat') {
          if (now - meta.lastChatAt < 650) return;
          meta.lastChatAt = now;
          const room = onlineManager.rooms.get(meta.roomCode);
          const sender = room?.players.get(meta.playerId);
          if (!sender) return;
          const cleanText = sanitizeChatText(msg.text);
          if (!cleanText) return;
          const chatMsg = onlineManager.addChatMessage(
            meta.roomCode,
            sender.id,
            sender.name,
            sender.color,
            cleanText,
            false,
            now,
          );
          if (chatMsg) emitRoomEvent(meta.roomCode, 'chat', { message: chatMsg });
          return;
        }

        if (type === 'emote') {
          if (now - meta.lastEmoteAt < 1200) return;
          meta.lastEmoteAt = now;
          const room = onlineManager.rooms.get(meta.roomCode);
          const sender = room?.players.get(meta.playerId);
          if (!sender) return;
          const emoteId = typeof msg.emoteId === 'string' && msg.emoteId in ONLINE_EMOTES
            ? (msg.emoteId as OnlineEmoteId)
            : 'wave';
          const text = ONLINE_EMOTES[emoteId];
          sender.lastEmote = { id: emoteId, text, at: now };
          emitRoomEvent(meta.roomCode, 'emote', {
            playerId: sender.id,
            playerName: sender.name,
            emoteId,
            text,
          });
          return;
        }

        if (type === 'passive') {
          const room = onlineManager.rooms.get(meta.roomCode);
          const sender = room?.players.get(meta.playerId);
          if (!sender) return;
          sender.passive = Boolean(msg.passive);
          return;
        }

        if (type === 'shoot') {
          if (now - meta.lastShootAt < 70) return;
          meta.lastShootAt = now;
          const room = onlineManager.rooms.get(meta.roomCode);
          const sender = room?.players.get(meta.playerId);
          if (!sender || sender.dead) return;
          const ox = Number(msg.ox);
          const oy = Number(msg.oy);
          const oz = Number(msg.oz);
          const tx = Number(msg.tx);
          const ty = Number(msg.ty);
          const tz = Number(msg.tz);
          if (![ox, oy, oz, tx, ty, tz].every(Number.isFinite)) return;
          emitRoomEvent(
            meta.roomCode,
            'shoot',
            {
              shooterId: sender.id,
              weapon: sender.weapon,
              ox: Math.max(-5200, Math.min(7500, ox)),
              oy: Math.max(-20, Math.min(600, oy)),
              oz: Math.max(-5200, Math.min(7500, oz)),
              tx: Math.max(-5200, Math.min(7500, tx)),
              ty: Math.max(-20, Math.min(600, ty)),
              tz: Math.max(-5200, Math.min(7500, tz)),
            },
            sender.id,
          );
          return;
        }

        if (type === 'hit') {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const res = onlineManager.processHit(
            meta.roomCode,
            meta.playerId,
            targetId,
            msg.damage,
            msg.weapon,
            Boolean(msg.headshot),
            now,
          );
          if (!res.accepted) return;
          emitRoomEvent(meta.roomCode, 'player:damaged', {
            attackerId: meta.playerId,
            attackerName: res.attackerName,
            targetId,
            damage: res.damage,
            targetHp: res.targetHp,
            weapon: res.weapon,
            headshot: res.headshot,
          });
          if (res.killed) {
            emitRoomEvent(meta.roomCode, 'player:killed', {
              attackerId: meta.playerId,
              attackerName: res.attackerName,
              victimId: targetId,
              victimName: res.targetName,
              weapon: res.weapon,
              headshot: res.headshot,
            });
          }
        }
      } catch {
        // Isolate malformed client packets so the server never crashes
      }
    });
  });

  // Authoritative 15 Hz state broadcast + stale HTTP player cleanup
  let pruneTick = 0;
  const onlineTickInterval = setInterval(() => {
    const now = Date.now();
    pruneTick += 1;
    if (pruneTick % 30 === 0) {
      const pruned = onlineManager.pruneStalePlayers(activeWsIds, 14000, now);
      for (const item of pruned) {
        httpRateLimits.delete(item.removed.id);
        emitRoomEvent(item.roomCode, 'player:leave', { id: item.removed.id, name: item.removed.name });
      }
    }
    for (const [code, set] of roomSockets.entries()) {
      if (set.size === 0) continue;
      const room = onlineManager.rooms.get(code);
      if (!room || room.players.size === 0) continue;
      const worldHour = onlineManager.advanceClock(room, now);
      // Expire stale emote bubbles after 5s
      for (const p of room.players.values()) {
        if (p.lastEmote && now - p.lastEmote.at > 5000) {
          p.lastEmote = null;
        }
      }
      broadcastRoom(code, {
        type: 'world:tick',
        worldHour,
        players: Array.from(room.players.values()),
      });
    }
  }, 66);

  // WebSocket keepalive heartbeat so proxies/Cloud Run never drop idle connections
  const wsHeartbeatInterval = setInterval(() => {
    for (const set of roomSockets.values()) {
      for (const meta of Array.from(set)) {
        if (!meta.isAlive) {
          try {
            meta.ws.terminate();
          } catch {
            // Ignore terminate errors
          }
          detachSocket(meta);
          continue;
        }
        meta.isAlive = false;
        try {
          if (meta.ws.readyState === WebSocket.OPEN) meta.ws.ping();
        } catch {
          detachSocket(meta);
        }
      }
    }
  }, 20000);

  server.on('close', () => {
    clearInterval(onlineTickInterval);
    clearInterval(wsHeartbeatInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SAN NOVA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAN NOVA server:', err);
  process.exit(1);
});
