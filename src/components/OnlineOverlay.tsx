import React, { useEffect, useRef, useState } from 'react';
import {
  ONLINE_EMOTES,
  PLAYER_COLORS,
  type OnlineEmoteId,
  type OnlineHudSnapshot,
  type OnlineRoomSummary,
} from '../game/onlineProtocol';
import { fetchPublicRooms } from '../game/onlineClient';

type IconProps = { className?: string };
const Svg = ({ className = 'w-4 h-4', children }: { className?: string; children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {children}
  </svg>
);
const Globe = ({ className }: IconProps) => <Svg className={className}><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></Svg>;
const Users = ({ className }: IconProps) => <Svg className={className}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Svg>;
const MessageSquare = ({ className }: IconProps) => <Svg className={className}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Svg>;
const Shield = ({ className }: IconProps) => <Svg className={className}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Svg>;
const ShieldOff = ({ className }: IconProps) => <Svg className={className}><path d="M19.69 14a6.9 6.9 0 0 0 .31-2V5l-8-3-3.16 1.18" /><path d="M4.73 4.73 4 5v7c0 6 8 10 8 10a20.29 20.29 0 0 0 5.62-4.38" /><line x1="2" y1="2" x2="22" y2="22" /></Svg>;
const Copy = ({ className }: IconProps) => <Svg className={className}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Svg>;
const Check = ({ className }: IconProps) => <Svg className={className}><polyline points="20 6 9 17 4 12" /></Svg>;
const RefreshCw = ({ className }: IconProps) => <Svg className={className}><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></Svg>;
const Navigation = ({ className }: IconProps) => <Svg className={className}><polygon points="3 11 22 2 13 21 11 13 3 11" /></Svg>;
const MapPin = ({ className }: IconProps) => <Svg className={className}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></Svg>;
const LogOut = ({ className }: IconProps) => <Svg className={className}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></Svg>;
const Send = ({ className }: IconProps) => <Svg className={className}><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></Svg>;
const X = ({ className }: IconProps) => <Svg className={className}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Svg>;
const Lock = ({ className }: IconProps) => <Svg className={className}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Svg>;
const Radio = ({ className }: IconProps) => <Svg className={className}><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49" /></Svg>;
const Crosshair = ({ className }: IconProps) => <Svg className={className}><circle cx="12" cy="12" r="9" /><line x1="22" y1="12" x2="18" y2="12" /><line x1="6" y1="12" x2="2" y2="12" /><line x1="12" y1="6" x2="12" y2="2" /><line x1="12" y1="22" x2="12" y2="18" /></Svg>;

interface OnlineOverlayProps {
  online: OnlineHudSnapshot;
  isPlaying: boolean;
  onJoin: (opts: {
    name: string;
    color: string;
    roomCode?: string;
    mode: 'public' | 'private';
    passive: boolean;
  }) => void;
  onLeave: () => void;
  onSendChat: (text: string) => void;
  onSendEmote: (emoteId: OnlineEmoteId) => void;
  onTogglePassive: (passive: boolean) => void;
  onSetLobbyOpen: (open: boolean) => void;
  onSetChatOpen: (open: boolean) => void;
  onRouteToPlayer: (playerId: string) => void;
  onMeetUpPlayer: (playerId: string) => void;
}

export function OnlineOverlay({
  online,
  isPlaying,
  onJoin,
  onLeave,
  onSendChat,
  onSendEmote,
  onTogglePassive,
  onSetLobbyOpen,
  onSetChatOpen,
  onRouteToPlayer,
  onMeetUpPlayer,
}: OnlineOverlayProps) {
  const [callsign, setCallsign] = useState(online.selfName || 'Viper');
  const [color, setColor] = useState(online.selfColor || PLAYER_COLORS[0]);
  const [joinCode, setJoinCode] = useState('');
  const [rooms, setRooms] = useState<OnlineRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Keep callsign/color synced with saved HUD values when lobby opens
  useEffect(() => {
    if (online.lobbyOpen) {
      if (online.selfName) setCallsign(online.selfName);
      if (online.selfColor) setColor(online.selfColor);
      refreshRooms();
    }
  }, [online.lobbyOpen]);

  // Auto-focus chat input when opened and scroll to newest message
  useEffect(() => {
    if (online.chatOpen) {
      window.setTimeout(() => chatInputRef.current?.focus(), 30);
    }
  }, [online.chatOpen]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [online.chat.length, online.chatOpen]);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await fetchPublicRooms();
      setRooms(list);
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleCopyInvite = () => {
    if (!online.roomCode) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', online.roomCode);
    url.searchParams.delete('autostart');
    navigator.clipboard?.writeText(url.toString()).catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2200);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatDraft('');
  };

  const otherPlayers = online.players.filter((p) => p.id !== online.selfId);

  return (
    <>
      {/* ── Top-Center Compact Online Status Pill (when playing) ── */}
      {isPlaying && (
        <div
          className="fixed top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 pointer-events-auto"
          data-testid="online-hud-bar"
        >
          <button
            type="button"
            onClick={() => onSetLobbyOpen(!online.lobbyOpen)}
            aria-label="Open San Nova Online Session Menu"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold tracking-wider uppercase shadow-lg transition-colors cursor-pointer ${
              online.connected
                ? 'bg-zinc-950/92 border-emerald-500/70 text-emerald-300 hover:bg-zinc-900'
                : online.connecting
                ? 'bg-zinc-950/92 border-amber-500/70 text-amber-300'
                : 'bg-zinc-950/88 border-zinc-700/80 text-zinc-200 hover:border-sky-400/70 hover:text-white'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                online.connected
                  ? 'bg-emerald-400'
                  : online.connecting
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-zinc-500'
              }`}
            />
            {online.connected ? (
              <>
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                <span>{online.roomCode}</span>
                <span className="text-zinc-400">·</span>
                <span className="text-white">{online.playerCount}/{online.maxPlayers}</span>
                {online.pingMs > 0 && (
                  <span className="text-[10px] font-mono text-zinc-400">{online.pingMs}ms</span>
                )}
              </>
            ) : online.connecting ? (
              <span>{online.statusText}</span>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>ONLINE [O]</span>
              </>
            )}
          </button>

          {online.connected && (
            <button
              type="button"
              onClick={() => onSetChatOpen(!online.chatOpen)}
              aria-label="Toggle Online Lobby Chat"
              className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider shadow-lg transition-colors cursor-pointer ${
                online.chatOpen
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-zinc-950/92 border-zinc-700/80 text-zinc-200 hover:border-sky-400/70'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>CHAT [T]</span>
              {online.unreadChat > 0 && !online.chatOpen && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] leading-tight">
                  {online.unreadChat}
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* ── Live Online Kill Feed (top-right below HUD) ── */}
      {isPlaying && online.connected && online.killFeed.length > 0 && (
        <div
          className="fixed top-24 right-4 z-20 flex flex-col items-end gap-1 pointer-events-none"
          aria-live="polite"
        >
          {online.killFeed.slice(-4).map((k) => (
            <div
              key={k.id}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-950/90 border border-rose-500/40 text-[11px] font-semibold text-zinc-100 shadow"
            >
              <Crosshair className="w-3 h-3 text-rose-400" />
              <span className="text-sky-300">{k.killerName}</span>
              <span className="text-zinc-400 uppercase text-[10px]">
                [{k.weapon}{k.headshot ? ' HS' : ''}]
              </span>
              <span className="text-rose-300">{k.victimName}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Live Lobby Chat & Quick Emotes Drawer (left side above minimap) ── */}
      {isPlaying && online.connected && (online.chatOpen || online.chat.length > 0) && (
        <div
          className={`fixed left-4 bottom-60 z-30 w-80 max-w-[calc(100vw-2rem)] transition-all ${
            online.chatOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          data-testid="online-chat-panel"
        >
          {/* Recent ambient messages even when collapsed */}
          <div
            ref={chatScrollRef}
            className={`rounded-t-xl border border-b-0 px-3 py-2 space-y-1 overflow-y-auto ${
              online.chatOpen
                ? 'max-h-52 bg-zinc-950/95 border-zinc-700/90 shadow-2xl'
                : 'max-h-28 bg-zinc-950/75 border-zinc-800/70 rounded-b-xl border-b'
            }`}
          >
            {online.chatOpen && (
              <div className="flex items-center justify-between pb-1 mb-1 border-b border-zinc-800">
                <span className="text-[10px] font-black uppercase tracking-widest text-sky-400 flex items-center gap-1.5">
                  <Radio className="w-3 h-3" />
                  SESSION CHAT · {online.roomCode}
                </span>
                <button
                  type="button"
                  onClick={() => onSetChatOpen(false)}
                  aria-label="Close Online Chat"
                  className="text-zinc-400 hover:text-white p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {(online.chatOpen ? online.chat : online.chat.slice(-3)).map((m) => (
              <div key={m.id} className="text-xs leading-snug break-words">
                {m.system ? (
                  <span className="text-zinc-400 italic">{m.text}</span>
                ) : (
                  <>
                    <span className="font-bold mr-1.5" style={{ color: m.senderColor }}>
                      {m.senderName}:
                    </span>
                    <span className="text-zinc-100">{m.text}</span>
                  </>
                )}
              </div>
            ))}
            {online.chat.length === 0 && online.chatOpen && (
              <p className="text-[11px] text-zinc-500">Say hello to players in {online.roomCode}.</p>
            )}
          </div>

          {online.chatOpen && (
            <div className="bg-zinc-950/95 border border-zinc-700/90 rounded-b-xl p-2 space-y-2 shadow-2xl">
              {/* Quick Emotes */}
              <div className="flex flex-wrap gap-1">
                {(Object.keys(ONLINE_EMOTES) as OnlineEmoteId[]).map((eid) => (
                  <button
                    key={eid}
                    type="button"
                    onClick={() => onSendEmote(eid)}
                    className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[10px] font-semibold text-zinc-200 cursor-pointer"
                  >
                    {eid === 'wave'
                      ? '👋 Wave'
                      : eid === 'meet'
                      ? '📍 Meet Here'
                      : eid === 'race'
                      ? '🏁 Race?'
                      : eid === 'nice_car'
                      ? '🔥 Clean Ride'
                      : '🤝 GG'}
                  </button>
                ))}
              </div>
              <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5">
                <input
                  ref={chatInputRef}
                  type="text"
                  value={chatDraft}
                  maxLength={160}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') onSetChatOpen(false);
                  }}
                  placeholder="Type message and press Enter…"
                  aria-label="Online chat message"
                  className="flex-1 bg-zinc-900 border border-zinc-700 focus:border-sky-400 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send chat message"
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ── SAN NOVA ONLINE Session Modal (O Key / HUD Pill / Title Screen) ── */}
      {online.lobbyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="San Nova Online Multiplayer"
          data-testid="online-lobby-modal"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') onSetLobbyOpen(false);
          }}
        >
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl text-zinc-100">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-900/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center">
                  <Globe className="w-5 h-5 text-sky-400" />
                </div>
                <div>
                  <h2 className="text-lg font-black tracking-wide text-white">SAN NOVA ONLINE</h2>
                  <p className="text-xs text-zinc-400">
                    {online.connected
                      ? `Connected to ${online.roomCode} (${online.isPrivate ? 'Private Invite' : 'Public Free Roam'}) · ${online.playerCount}/${online.maxPlayers} players`
                      : 'Play live with real people in shared public free roam or private invite lobbies'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSetLobbyOpen(false)}
                aria-label="Close Online Menu"
                className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Error banner */}
              {online.error && (
                <div className="px-4 py-3 rounded-xl bg-rose-950/90 border border-rose-500/60 text-xs text-rose-200 font-medium">
                  {online.error}
                </div>
              )}

              {/* Profile & Passive Mode Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-900/80 border border-zinc-800">
                <div>
                  <label htmlFor="online-callsign" className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Your Callsign
                  </label>
                  <input
                    id="online-callsign"
                    type="text"
                    value={callsign}
                    maxLength={18}
                    onChange={(e) => setCallsign(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    placeholder="Enter callsign…"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 focus:border-sky-400 text-sm font-semibold text-white outline-none"
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Avatar &amp; Map Color
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {PLAYER_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColor(hex)}
                        aria-label={`Select player color ${hex}`}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          color === hex ? 'border-white scale-110' : 'border-zinc-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Passive Mode Toggle */}
                <div className="md:col-span-2 flex items-center justify-between pt-2 border-t border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    {online.passive ? (
                      <Shield className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <ShieldOff className="w-4 h-4 text-amber-400" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-white">
                        Passive Mode: {online.passive ? 'ON (Protected from PvP)' : 'OFF (PvP Active)'}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Prevent other players from shooting you while cruising or exploring San Nova.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePassive(!online.passive)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                      online.passive
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    {online.passive ? 'Disable Passive' : 'Enable Passive'}
                  </button>
                </div>
              </div>

              {/* Connected Session View OR Lobby Browser */}
              {online.connected ? (
                <div className="space-y-4">
                  {/* Active Room Banner + Share Invite Link */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black tracking-wider text-emerald-300">
                          SESSION {online.roomCode}
                        </span>
                        {online.isPrivate && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 text-[10px] font-bold text-amber-300">
                            <Lock className="w-3 h-3" /> PRIVATE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300 mt-0.5">
                        Share this room code or invite link with friends to join your exact San Nova lobby.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                      >
                        {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedInvite ? 'Invite Link Copied' : 'Copy Invite Link'}
                      </button>
                      <button
                        type="button"
                        onClick={onLeave}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Leave Session
                      </button>
                    </div>
                  </div>

                  {/* Live Connected Players Roster */}
                  <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800">
                      <span className="text-xs font-black uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                        <Users className="w-4 h-4 text-sky-400" />
                        Players in Session ({online.players.length}/{online.maxPlayers})
                      </span>
                      <span className="text-[11px] text-zinc-400">Ping: {online.pingMs || '—'} ms</span>
                    </div>
                    <div className="divide-y divide-zinc-800/80 max-h-60 overflow-y-auto">
                      {online.players.map((p) => {
                        const isSelf = p.id === online.selfId;
                        return (
                          <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0 border border-white/50"
                                style={{ backgroundColor: p.color }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {p.name} {isSelf && <span className="text-sky-400">(You)</span>}
                                  {p.passive && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-emerald-400 uppercase">
                                      Passive
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {p.interiorName ? `Inside ${p.interiorName}` : p.district} ·{' '}
                                  {p.inVehicle ? `Driving ${p.vehicleType}` : 'On foot'} · K/D {p.kills}/{p.deaths}
                                </div>
                              </div>
                            </div>
                            {!isSelf && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRouteToPlayer(p.id);
                                    onSetLobbyOpen(false);
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-bold text-sky-300 cursor-pointer"
                                >
                                  <Navigation className="w-3 h-3" />
                                  GPS
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onMeetUpPlayer(p.id);
                                    onSetLobbyOpen(false);
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-[11px] font-bold text-sky-200 cursor-pointer"
                                >
                                  <MapPin className="w-3 h-3" />
                                  Meet Up
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {otherPlayers.length === 0 && (
                        <div className="px-4 py-3 text-xs text-zinc-400">
                          You are the first player in {online.roomCode}. Copy the invite link or open another tab to play together live!
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Public Free Roam Card */}
                  <div className="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-black uppercase tracking-wider text-sky-300">
                          Public Free Roam
                        </h3>
                        <button
                          type="button"
                          onClick={refreshRooms}
                          aria-label="Refresh public lobbies"
                          className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                      <p className="text-xs text-zinc-400 mb-3">
                        Drop directly into an open San Nova server with up to 16 live players.
                      </p>

                      {/* Live public room list */}
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {rooms.map((r) => (
                          <button
                            key={r.code}
                            type="button"
                            onClick={() =>
                              onJoin({
                                name: callsign,
                                color,
                                roomCode: r.code,
                                mode: 'public',
                                passive: online.passive,
                              })
                            }
                            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-sky-400/60 text-left transition-colors cursor-pointer"
                          >
                            <span className="text-xs font-bold text-white">{r.code}</span>
                            <span className="text-[11px] font-semibold text-emerald-400">
                              {r.players}/{r.maxPlayers} online
                            </span>
                          </button>
                        ))}
                        {rooms.length === 0 && !loadingRooms && (
                          <div className="text-xs text-zinc-500 py-1">
                            PUBLIC-1 is open and ready to join.
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={online.connecting}
                      onClick={() =>
                        onJoin({
                          name: callsign,
                          color,
                          mode: 'public',
                          passive: online.passive,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 font-black text-xs uppercase tracking-widest cursor-pointer"
                    >
                      {online.connecting ? 'Connecting…' : 'Join Public Free Roam'}
                    </button>
                  </div>

                  {/* Private Invite Session Card */}
                  <div className="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <h3 className="text-sm font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <Lock className="w-4 h-4" />
                        Private Invite Lobby
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Host a private room with a shareable invite code, or enter a friend&apos;s code to join them.
                      </p>
                      <div>
                        <label htmlFor="online-room-code" className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Join by Invite Code
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="online-room-code"
                            type="text"
                            value={joinCode}
                            maxLength={12}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            onKeyDown={(e) => e.stopPropagation()}
                            placeholder="e.g. SN4K9P"
                            className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 focus:border-amber-400 text-xs font-mono font-bold uppercase text-white outline-none"
                          />
                          <button
                            type="button"
                            disabled={online.connecting || joinCode.trim().length < 3}
                            onClick={() =>
                              onJoin({
                                name: callsign,
                                color,
                                roomCode: joinCode.trim(),
                                mode: 'private',
                                passive: online.passive,
                              })
                            }
                            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={online.connecting}
                      onClick={() =>
                        onJoin({
                          name: callsign,
                          color,
                          mode: 'private',
                          passive: online.passive,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-400/50 text-amber-200 font-black text-xs uppercase tracking-widest cursor-pointer"
                    >
                      Create Private Session
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
