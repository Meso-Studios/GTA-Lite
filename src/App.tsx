import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, HudState } from './game/Game';
import { MobileControls } from './components/MobileControls';
import { PhoneOverlay } from './components/PhoneOverlay';
import { BankModal } from './components/BankModal';
import { ServiceShopModal } from './components/ServiceShopModal';
import { ElevatorModal } from './components/ElevatorModal';
import { BOXING_TIERS } from './game/boxingMatch';
import { GeminiNpcTalkModal } from './components/GeminiNpcTalkModal';
import { GoogleMapsModal } from './components/GoogleMapsModal';
import { OnlineOverlay } from './components/OnlineOverlay';
import { TransitModal } from './components/TransitModal';
import {
  DEFAULT_CAMERA_SETTINGS,
  DLSS_ORDER,
  DLSS_PRESETS,
  type CameraViewMode,
  type DlssMode,
  type QualityTier,
} from './game/dlssSim';

type Toast = { id: number; text: string; kind: string };
type Banner = { kind: 'wasted' | 'passed' | 'failed'; title: string; sub?: string } | null;

const CONTROLS: [string, string][] = [
  ['W A S D', 'Move · Drive · Throttle'],
  ['Mouse', 'Look around'],
  ['Shift', 'Sprint (stamina)'],
  ['C / Ctrl', 'Crouch · Sprint Slide'],
  ['X / Alt', 'Combat Dodge-Roll'],
  ['Space', 'Jump · Handbrake'],
  ['N / B', 'Cam View · Shoulder'],
  ['↑ / ↓', 'Plane Dive / Climb'],
  ['Left Click', 'Shoot · Punch · Rocket'],
  ['Right Click', 'Aim'],
  ['Tab', 'iFruit Smartphone'],
  ['E', 'Transit, Services & Banks'],
  ['F', 'Cars, Planes, Doors & Disembark'],
  ['Y', 'Elevator Panel (Multi-Floor)'],
  ['Q / Z / Wheel', '15 weapons · Rudder'],
  ['1–0 / - / =', 'Quick weapon slots'],
  ['R / H', 'Radio station · Horn'],
  ['G / T', 'Scope · Package finder'],
  ['M', '15 mi × 15 mi Map & GPS'],
  ['O', 'Online Mode Lobby · Chat'],
  ['V', 'Talk to Gemini AI NPC'],
  ['Esc / P', 'Pause · ULTRA / DLSS 5'],
];

function Skyline() {
  const rects = useMemo(() => {
    let s = 12345;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const out: { x: number; w: number; h: number; c: string; wins: { x: number; y: number; on: boolean }[] }[] = [];
    let x = 0;
    while (x < 1600) {
      const w = 40 + r() * 70, h = 80 + r() * 330;
      const wins: { x: number; y: number; on: boolean }[] = [];
      for (let yy = 12; yy < h - 8; yy += 14) for (let xx = 8; xx < w - 10; xx += 12) if (r() < 0.8) wins.push({ x: xx, y: yy, on: r() < 0.45 });
      out.push({ x, w, h, c: `hsl(${225 + r() * 30},${20 + r() * 20}%,${7 + r() * 9}%)`, wins });
      x += w + r() * 8;
    }
    return out;
  }, []);
  return (
    <svg className="absolute bottom-0 left-0 h-[60%] w-[200%] skyline-drift" viewBox="0 0 1600 420" preserveAspectRatio="none">
      {[0, 1].map((k) => (
        <g key={k} transform={`translate(${k * 1600},0)`}>
          {rects.map((b, i) => (
            <g key={i} transform={`translate(${b.x},${420 - b.h})`}>
              <rect width={b.w} height={b.h} fill={b.c} />
              {b.wins.map((w, j) => (
                <rect key={j} x={w.x} y={w.y} width={6} height={8} fill={w.on ? '#ffd27a' : '#14182a'} opacity={w.on ? 0.9 : 0.6} />
              ))}
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

function Stars({ n, searching, compact = false }: { n: number; searching: boolean; compact?: boolean }) {
  return (
    <div className={`flex ${compact ? 'gap-0.5' : 'gap-1'}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${compact ? 'h-5 w-5' : 'h-7 w-7'} drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] ${i <= n ? (searching ? 'animate-pulse' : '') : ''}`}>
          <path
            d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.7 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z"
            fill={i <= n ? '#ffd23d' : 'rgba(0,0,0,0.35)'}
            stroke={i <= n ? '#7a5a00' : 'rgba(255,255,255,0.25)'}
            strokeWidth="1.2"
          />
        </svg>
      ))}
    </div>
  );
}

function Bar({ v, color, label, compact = false }: { v: number; color: string; label: string; compact?: boolean }) {
  return (
    <div className={`relative overflow-hidden rounded-sm border border-black/80 bg-black/75 ${compact ? 'h-3 w-[88px]' : 'h-3.5 w-44'}`}>
      <div className="h-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} />
      <span className={`absolute inset-0 flex items-center justify-center font-bold tracking-widest text-white/95 hud-text ${compact ? 'text-[8px]' : 'text-[9px]'}`}>{label}</span>
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const toastId = useRef(1);
  const [phase, setPhase] = useState<'title' | 'loading' | 'playing'>('title');
  const [quality, setQuality] = useState<QualityTier>('medium');
  const [dlssMode, setDlssMode] = useState<DlssMode>('off');
  const [dlssSharpness, setDlssSharpness] = useState<number>(0.65);
  const [mobileMode, setMobileMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = new URLSearchParams(window.location.search);
    if (p.get('mobile') === '1') return true;
    if (p.get('mobile') === '0') return false;
    return window.innerWidth < 820 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  });
  const [rtxEnabled, setRtxEnabled] = useState<boolean>(true);
  const [goreEnabled, setGoreEnabled] = useState<boolean>(true);
  const [voicesEnabled, setVoicesEnabled] = useState<boolean>(true);
  const [hdGlbMode, setHdGlbMode] = useState<boolean>(true);
  const [microtexturesEnabled, setMicrotexturesEnabled] = useState<boolean>(true);
  const [microFidelity, setMicroFidelity] = useState<number>(1.0);
  const [carSensitivity, setCarSensitivity] = useState<number>(1.0);
  const [motionBlurEnabled, setMotionBlurEnabled] = useState<boolean>(false);
  const [motionBlurIntensity, setMotionBlurIntensity] = useState<number>(0.55);
  const [experimentalBodyLogic, setExperimentalBodyLogic] = useState<boolean>(false);
  const [geminiNpcsEnabled, setGeminiNpcsEnabled] = useState<boolean>(false);
  const [hud, setHud] = useState<HudState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<Banner>(null);
  const [error, setError] = useState<string | null>(null);
  const [dayLen, setDayLen] = useState(30);
  const [volume, setVolume] = useState(70);

  const startingRef = useRef(false);
  const startTimerRef = useRef<number | null>(null);
  const openOnlineAfterStartRef = useRef<{ openLobby: boolean; roomCode: string | null }>({ openLobby: false, roomCode: null });

  const start = useCallback((onlineLaunch?: { openLobby?: boolean; roomCode?: string | null }) => {
    if (gameRef.current || startingRef.current) return;
    if (onlineLaunch) {
      openOnlineAfterStartRef.current = {
        openLobby: Boolean(onlineLaunch.openLobby),
        roomCode: onlineLaunch.roomCode ?? null,
      };
    }
    startingRef.current = true;
    setPhase('loading');
    setError(null);
    startTimerRef.current = window.setTimeout(() => {
      startTimerRef.current = null;
      if (gameRef.current || !mountRef.current) return;
      try {
        const g = new Game(mountRef.current, quality, {
          onHud: (h) => setHud(h),
          onToast: (text, kind = 'info') => {
            const id = toastId.current++;
            setToasts((t) => [...t.slice(-4), { id, text, kind }]);
            setTimeout(() => setToasts((t) => t.filter((q) => q.id !== id)), 3600);
          },
          onBanner: (kind, title, sub) => setBanner(kind ? { kind, title: title ?? '', sub } : null),
          onLock: () => {},
        });
        g.setMobileMode(mobileMode);
        g.setRtxEnabled(rtxEnabled);
        g.setDlssMode(dlssMode);
        if (dlssMode !== 'off') g.setDlssSharpness(dlssSharpness);
        g.setGoreEnabled(goreEnabled);
        g.setVoicesEnabled(voicesEnabled);
        g.setHdGlbMode(hdGlbMode);
        g.setMicrotexturesEnabled(microtexturesEnabled);
        g.setMicroFidelity(microFidelity);
        g.setCarSensitivity(carSensitivity);
        g.setMotionBlurEnabled(motionBlurEnabled);
        g.setMotionBlurIntensity(motionBlurIntensity);
        g.setExperimentalBodyLogic(experimentalBodyLogic);
        g.setGeminiNpcsEnabled(geminiNpcsEnabled);
        g.setVoiceVolume(volume / 100);
        gameRef.current = g;
        (window as any).__game = g;
        g.attachMinimap(miniRef.current);
        g.start();
        const launch = openOnlineAfterStartRef.current;
        if (launch.roomCode) {
          g.joinOnline({
            name: g.onlineSelfName,
            color: g.onlineSelfColor,
            roomCode: launch.roomCode,
            mode: launch.roomCode.startsWith('PUBLIC-') ? 'public' : 'private',
            passive: false,
          });
          g.setOnlineLobbyOpen(true);
        } else if (launch.openLobby) {
          g.setOnlineLobbyOpen(true);
        }
        setPhase('playing');
      } catch (e: any) {
        console.error(e);
        startingRef.current = false;
        setError(String(e?.message ?? e));
        setPhase('title');
      }
    }, 60);
  }, [quality, dlssMode, dlssSharpness, mobileMode, rtxEnabled, goreEnabled, voicesEnabled, hdGlbMode, microtexturesEnabled, microFidelity, carSensitivity, motionBlurEnabled, motionBlurIntensity, experimentalBodyLogic, geminiNpcsEnabled, volume]);

  // Support ?autostart=1, ?room=CODE invite links, and Enter/Space to start on title screen
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (phase === 'title') {
      if (roomParam && roomParam.trim().length >= 3) {
        start({ openLobby: true, roomCode: roomParam.trim().toUpperCase() });
      } else if (params.get('autostart') === '1') {
        start();
      }
    }
  }, [phase, start]);

  useEffect(() => {
    if (phase !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, start]);

  // Sync document.body.dataset.state for crisp screen state tracking
  useEffect(() => {
    if (phase !== 'playing') {
      document.body.dataset.state = phase === 'loading' ? 'loading' : 'title';
    } else if (banner?.kind === 'wasted') {
      document.body.dataset.state = 'gameover';
    } else if (hud?.paused) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [phase, hud?.paused, banner?.kind]);

  useEffect(() => () => {
    if (startTimerRef.current !== null) { window.clearTimeout(startTimerRef.current); startTimerRef.current = null; }
    gameRef.current?.destroy();
    gameRef.current = null;
    startingRef.current = false;
  }, []);

  const g = gameRef.current;
  const resume = () => g?.setPaused(false);
  const toggleMobile = () => {
    const next = !(hud?.mobileMode ?? mobileMode);
    setMobileMode(next);
    g?.setMobileMode(next);
  };
  const toggleRtx = () => {
    const next = !(hud?.rtxEnabled ?? rtxEnabled);
    setRtxEnabled(next);
    g?.setRtxEnabled(next);
  };
  const toggleGore = () => {
    const next = !(hud?.goreEnabled ?? goreEnabled);
    setGoreEnabled(next);
    g?.setGoreEnabled(next);
  };
  const toggleVoices = () => {
    const next = !(hud?.voicesEnabled ?? voicesEnabled);
    setVoicesEnabled(next);
    g?.setVoicesEnabled(next);
  };
  const toggleHdGlb = () => {
    const next = !(hud?.hdGlbMode ?? hdGlbMode);
    setHdGlbMode(next);
    g?.setHdGlbMode(next);
  };
  const toggleMicrotextures = () => {
    const next = !(hud?.microtexturesEnabled ?? microtexturesEnabled);
    setMicrotexturesEnabled(next);
    g?.setMicrotexturesEnabled(next);
  };
  const toggleMotionBlur = () => {
    const next = !(hud?.motionBlurEnabled ?? motionBlurEnabled);
    setMotionBlurEnabled(next);
    g?.setMotionBlurEnabled(next);
  };
  const toggleExperimentalBodyLogic = () => {
    const next = !(hud?.experimentalBodyLogic ?? experimentalBodyLogic);
    setExperimentalBodyLogic(next);
    g?.setExperimentalBodyLogic(next);
  };
  const toggleGeminiNpcs = () => {
    const next = !(hud?.geminiNpcsEnabled ?? geminiNpcsEnabled);
    setGeminiNpcsEnabled(next);
    g?.setGeminiNpcsEnabled(next);
  };
  const changeQuality = (q: QualityTier) => {
    setQuality(q);
    g?.setQuality(q);
  };
  const changeDlssMode = (m: DlssMode) => {
    setDlssMode(m);
    setDlssSharpness(DLSS_PRESETS[m].defaultSharpness);
    g?.setDlssMode(m);
  };
  const changeDlssSharpness = (s: number) => {
    setDlssSharpness(s);
    g?.setDlssSharpness(s);
  };
  const playing = phase === 'playing' && hud;
  const isMobileHud = Boolean(hud?.mobileMode);
  const bannerColors = { wasted: 'text-red-600', passed: 'text-amber-300', failed: 'text-red-500' } as const;

  const slomoGray = hud?.slomo.grayscale ?? 0;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white">
      <div
        ref={mountRef}
        className="absolute inset-0"
        style={
          slomoGray > 0.01
            ? { filter: `grayscale(${slomoGray.toFixed(3)}) contrast(${(1 + slomoGray * 0.16).toFixed(3)})` }
            : undefined
        }
      />

      {/* ------------------------------------------------------------ HUD */}
      <div className={`pointer-events-none absolute inset-0 ${phase === 'playing' ? '' : 'hidden'}`}>
        {/* 30ft+ Pistol Headshot Slomo Grayscale Cinematic Overlay */}
        {hud && hud.slomo.active && (
          <div data-testid="slomo-headshot-overlay" className="pointer-events-none absolute inset-0 z-20">
            <div
              className="absolute inset-0"
              style={{
                boxShadow: `inset 0 0 ${Math.round(130 + slomoGray * 120)}px rgba(0,0,0,${(slomoGray * 0.78).toFixed(2)})`,
              }}
            />
            <div className="absolute inset-x-0 top-0 h-10 bg-black/85" />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-black/85" />
            <div className="absolute left-1/2 top-14 -translate-x-1/2 rounded border border-white/40 bg-black/85 px-5 py-1.5 text-center shadow-2xl">
              <div className="gta-font text-lg tracking-[0.28em] text-white">
                {hud.slomo.label || `LONGSHOT HEADSHOT · ${hud.slomo.distFeet} FT`}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.34em] text-zinc-300">
                PISTOL PRECISION KILLCAM · {hud.slomo.timeScale.toFixed(2)}× SLOW-MO
              </div>
            </div>
          </div>
        )}

        {/* hurt vignette */}
        <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${120 + (hud?.hurt ?? 0) * 140}px rgba(190,0,0,${Math.min(0.85, (hud?.hurt ?? 0) * 0.9 + ((hud?.hp ?? 100) < 25 ? 0.25 : 0))})` }} />
        {hud && hud.hp > 0 && hud.hp < 100 && hud.hp <= 25 && <div className="absolute inset-0 animate-pulse bg-red-900/10" />}

        {/* Smart Dynamic Aim-Assist Crosshair & Hitmarker */}
        {hud?.crosshair && (() => {
          const gap = hud.aimLock.spreadPx;
          const tickLen = hud.aiming ? 8 : 6;
          const col = hud.aimLock.headLocked
            ? '#f43f5e'
            : hud.aimLock.locked
              ? '#fbbf24'
              : '#ffffff';
          const hitOn = hud.aimLock.hitmarkerT > 0;
          return (
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" data-testid="smart-crosshair">
              {/* Top / Bottom / Left / Right dynamic spread ticks */}
              <div
                className="absolute left-1/2 -translate-x-1/2 transition-all duration-75"
                style={{ bottom: `${gap}px`, width: 2, height: tickLen, backgroundColor: col, boxShadow: '0 0 3px rgba(0,0,0,0.9)' }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 transition-all duration-75"
                style={{ top: `${gap}px`, width: 2, height: tickLen, backgroundColor: col, boxShadow: '0 0 3px rgba(0,0,0,0.9)' }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 transition-all duration-75"
                style={{ right: `${gap}px`, height: 2, width: tickLen, backgroundColor: col, boxShadow: '0 0 3px rgba(0,0,0,0.9)' }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 transition-all duration-75"
                style={{ left: `${gap}px`, height: 2, width: tickLen, backgroundColor: col, boxShadow: '0 0 3px rgba(0,0,0,0.9)' }}
              />
              {/* Precision center dot (diamond highlight on headshot lock) */}
              <div
                className={`h-1.5 w-1.5 transition-all duration-75 ${hud.aimLock.headLocked ? 'rotate-45 scale-125' : 'rounded-full'}`}
                style={{ backgroundColor: hud.aimLock.headLocked ? '#f43f5e' : hud.aimLock.locked ? '#fbbf24' : '#ef4444', boxShadow: '0 0 4px rgba(0,0,0,0.95)' }}
              />
              {/* Crisp X Hitmarker */}
              {hitOn && (
                <svg viewBox="0 0 28 28" className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2">
                  <line x1="4" y1="4" x2="10" y2="10" stroke={hud.aimLock.hitmarkerHead ? '#f43f5e' : '#ffffff'} strokeWidth="2.2" />
                  <line x1="24" y1="4" x2="18" y2="10" stroke={hud.aimLock.hitmarkerHead ? '#f43f5e' : '#ffffff'} strokeWidth="2.2" />
                  <line x1="4" y1="24" x2="10" y2="18" stroke={hud.aimLock.hitmarkerHead ? '#f43f5e' : '#ffffff'} strokeWidth="2.2" />
                  <line x1="24" y1="24" x2="18" y2="18" stroke={hud.aimLock.hitmarkerHead ? '#f43f5e' : '#ffffff'} strokeWidth="2.2" />
                </svg>
              )}
            </div>
          );
        })()}

        {/* Realistic Tactical FFP Mil-Dot Optical Scope */}
        {hud?.scope && (
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="relative h-[min(84vh,88vw)] w-[min(84vh,88vw)] rounded-full border-[18px] border-[#050608] shadow-[0_0_0_9999px_rgba(2,3,5,0.985),inset_0_0_110px_rgba(0,0,0,0.94),inset_0_0_24px_rgba(0,0,0,0.98)]">
              {/* Subtle realistic optical glass eye-relief vignette & edge anti-reflective coating */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 54%, rgba(4,8,12,0.34) 76%, rgba(0,0,0,0.88) 95%, rgba(0,0,0,0.98) 100%)',
                }}
              />
              {/* Precision etched SVG First-Focal-Plane Mil-Dot Reticle */}
              <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
                {/* Heavy outer duplex posts */}
                <line x1="0" y1="200" x2="112" y2="200" stroke="#080a0c" strokeWidth="3.2" />
                <line x1="288" y1="200" x2="400" y2="200" stroke="#080a0c" strokeWidth="3.2" />
                <line x1="200" y1="0" x2="200" y2="112" stroke="#080a0c" strokeWidth="3.2" />
                <line x1="200" y1="288" x2="200" y2="400" stroke="#080a0c" strokeWidth="3.2" />
                {/* Ultra-fine etched central glass crosshair */}
                <line x1="112" y1="200" x2="288" y2="200" stroke="#0b0d10" strokeWidth="0.9" strokeOpacity="0.92" />
                <line x1="200" y1="112" x2="200" y2="288" stroke="#0b0d10" strokeWidth="0.9" strokeOpacity="0.92" />
                {/* Calibrated Mil-Dot elevation & windage hash marks */}
                {[-72, -54, -36, -18, 18, 36, 54, 72].map((off) => (
                  <g key={`m-${off}`}>
                    <circle cx={200 + off} cy={200} r="1.5" fill="#080a0c" />
                    <line x1={200 + off} y1={196} x2={200 + off} y2={204} stroke="#080a0c" strokeWidth="0.85" />
                    <circle cx={200} cy={200 + off} r="1.5" fill="#080a0c" />
                    <line
                      x1={200 - (off > 0 ? 5 + off * 0.14 : 4)}
                      y1={200 + off}
                      x2={200 + (off > 0 ? 5 + off * 0.14 : 4)}
                      y2={200 + off}
                      stroke="#080a0c"
                      strokeWidth="0.9"
                    />
                  </g>
                ))}
                {/* Illuminated fiber-optic center aiming dot */}
                <circle cx="200" cy="200" r="1.8" fill={hud.scopeHoldingBreath ? '#34d399' : '#ef4444'} />
                {/* Subtle outer optical ring bevel */}
                <circle cx="200" cy="200" r="196" fill="none" stroke="rgba(160,185,205,0.12)" strokeWidth="1" />
              </svg>

              {/* Digital Rangefinder & Optical Telemetry inside lower rim */}
              <div className="absolute bottom-[10%] left-1/2 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded border border-emerald-400/25 bg-black/80 px-4 py-1 font-mono text-[11px] tracking-[0.16em] text-emerald-300/95">
                <span>{hud.scopeZoom.toFixed(1)}× FFP</span>
                <span className="text-emerald-500/40">|</span>
                <span>DIST {hud.scopeRangeM !== null ? `${hud.scopeRangeM}m` : '---'}</span>
                <span className="text-emerald-500/40">|</span>
                <span className="flex items-center gap-1.5">
                  <span>{hud.scopeHoldingBreath ? 'STEADY' : 'BREATH'}</span>
                  <span className="inline-block h-1.5 w-12 overflow-hidden rounded-sm bg-emerald-950">
                    <span
                      className={`block h-full ${hud.scopeHoldingBreath ? 'bg-emerald-400' : 'bg-amber-300/80'}`}
                      style={{ width: `${hud.scopeBreath}%` }}
                    />
                  </span>
                </span>
              </div>
              <div className="absolute left-1/2 top-[9%] -translate-x-1/2 font-mono text-[9px] tracking-[0.26em] text-white/50">
                WHEEL / Q: ZOOM 4×–8× · SHIFT: HOLD BREATH · G: EXIT
              </div>
            </div>
          </div>
        )}

        {/* top right: money / time / wanted / weapon */}
        {hud && (
          <div className={`absolute flex flex-col items-end ${isMobileHud ? 'right-2.5 top-[62px] gap-0.5' : 'right-6 top-4 gap-1'}`}>
            <div className={`flex items-center gap-1.5 font-bold tracking-[0.14em] text-amber-200/90 hud-text ${isMobileHud ? 'text-[10px]' : 'text-xs tracking-[0.18em]'}`}>
              <span className={isMobileHud ? 'max-w-[195px] truncate' : ''}>{hud.district}</span>
              <span className="text-white/50">·</span>
              <span className={`gta-font text-white ${isMobileHud ? 'text-sm' : 'text-lg'}`}>{hud.time}</span>
            </div>
            <div className={`gta-font text-[#8ee06c] hud-text ${isMobileHud ? 'text-2xl leading-none' : 'text-4xl'}`}>${hud.money.toLocaleString()}</div>
            <div className={`font-bold tracking-wider text-sky-300/95 hud-text ${isMobileHud ? 'text-[10px]' : 'text-xs'}`}>
              CARD ${hud.bankBalance.toLocaleString()}
            </div>
            <Stars n={hud.wanted} searching={hud.searching} compact={isMobileHud} />
            {(hud.wanted > 0 || hud.policeInvestigation) && (
              <div className="flex flex-col items-end gap-0.5">
                <div
                  data-testid="police-investigation-status"
                  className={`text-[10px] font-bold tracking-[0.22em] hud-text ${
                    hud.policeInvestigation?.phase === 'witness_reporting'
                      ? 'text-amber-300'
                      : hud.policeInvestigation?.phase === 'investigating' || hud.searching
                        ? 'text-sky-300'
                        : 'text-red-400'
                  }`}
                >
                  {hud.policeInvestigation ? hud.policeInvestigation.label : hud.searching ? 'EVADING' : 'WANTED'}
                </div>
                {hud.policeInvestigation && !isMobileHud && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-white/80 hud-text">
                    <span>{hud.policeInvestigation.detail}</span>
                    {hud.policeInvestigation.disguised && (
                      <span className="rounded bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white">
                        DISGUISED
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className={`flex items-center gap-2 rounded bg-black/75 border border-white/15 ${isMobileHud ? 'px-2 py-0.5' : 'mt-1 px-3 py-1 gap-3'}`}>
              {!isMobileHud && <span className="text-[10px] font-bold text-white/55">{hud.weaponIdx}/{hud.weaponCount}</span>}
              <span className={`gta-font tracking-wider text-white ${isMobileHud ? 'text-xs' : 'text-sm'}`}>{hud.weapon.toUpperCase()}</span>
              {hud.ammo !== null && <span className={`gta-font text-amber-300 ${isMobileHud ? 'text-sm' : 'text-lg'}`}>{hud.ammo}</span>}
            </div>
            <div
              data-testid="hud-kill-count"
              className={`mt-1 flex items-center gap-2 rounded border border-rose-400/35 bg-black/75 font-bold tracking-[0.18em] text-rose-300 hud-text ${isMobileHud ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-0.5 text-[11px]'}`}
            >
              <span>KILLS</span>
              <span className={`gta-font text-white ${isMobileHud ? 'text-sm' : 'text-base'}`}>{hud.kills}</span>
            </div>
            {!isMobileHud && (
              <>
                <div className="text-[11px] font-semibold tracking-wider text-orange-300/95 hud-text">PACKAGES {hud.packages[0]}/{hud.packages[1]}</div>
                <div className="mt-0.5 flex items-center gap-3 rounded bg-black/70 px-3 py-1 text-[11px]">
                  <span className="text-sky-300">CREW {hud.allies}/3</span>
                  <span className="text-lime-300">GRENADES {hud.grenades}</span>
                  {hud.qualityName === 'ultra' && <span className="font-black text-amber-300">ULTRA</span>}
                  {hud.dlssMode !== 'off' && <span className="font-bold text-emerald-300">DLSS 5 SIM</span>}
                  {hud.rtxEnabled && <span className="font-bold text-fuchsia-300">RT-RTX</span>}
                  {hud.experimentalBodyLogic && <span className="font-bold text-amber-300">BETA IK</span>}
                  {hud.geminiNpcsEnabled && <span className="font-bold text-cyan-300">GEMINI AI</span>}
                </div>
              </>
            )}
            {hud.scope && <div className="animate-pulse rounded bg-emerald-600/90 px-3 py-1 text-[10px] font-bold tracking-[0.3em]">SCOPE ACTIVE</div>}
          </div>
        )}

        {/* mission panel */}
        {hud && !hud.scope && !isMobileHud && (
          <div className="absolute left-6 top-4 w-[360px]">
            {hud.mission ? (
              <div className="rounded-md border-l-4 border-amber-400 bg-black/75 px-4 py-3">
                <div className="gta-font text-xs tracking-[0.25em] text-amber-300">MISSION</div>
                <div className="gta-font text-2xl leading-none text-white hud-text">{hud.mission.title.toUpperCase()}</div>
                {hud.mission.objective && <div className="mt-2 text-[15px] font-medium leading-snug text-white/95 hud-text">{hud.mission.objective}</div>}
                {hud.mission.timer !== null && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[10px] font-bold tracking-widest text-white/60">{hud.mission.timerLabel}</span>
                    <span className={`gta-font text-2xl ${hud.mission.timer < 20 ? 'animate-pulse text-red-400' : 'text-white'}`}>
                      {Math.floor(hud.mission.timer / 60)}:{String(Math.floor(hud.mission.timer % 60)).padStart(2, '0')}
                    </span>
                  </div>
                )}
                {hud.mission.progress !== null && (
                  <div className="mt-2 h-2 overflow-hidden rounded bg-white/15">
                    <div className="h-full bg-amber-400 transition-[width]" style={{ width: `${hud.mission.progress}%` }} />
                  </div>
                )}
              </div>
            ) : (
              hud.nextMission && (
                <div className="rounded-md border-l-4 border-white/40 bg-black/70 px-4 py-2">
                  <div className="text-[10px] font-bold tracking-[0.25em] text-white/65">NEXT CONTRACT</div>
                  <div className="gta-font text-lg text-amber-200">{hud.nextMission.toUpperCase()}</div>
                  <div className="text-xs text-white/75">Follow the pink GPS line or open Phone → Contracts.</div>
                </div>
              )
            )}

            {/* Active Side Quest Tracker */}
            {hud.sideQuests.active && (
              <div
                data-testid="side-quest-hud"
                className="mt-2.5 rounded-md border-l-4 border-indigo-400 bg-black/80 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.24em] text-indigo-300">
                    SIDE QUEST · {hud.sideQuests.active.category}
                  </span>
                  <span className="rounded bg-emerald-600/85 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    +${hud.sideQuests.active.reward.toLocaleString()}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-white">{hud.sideQuests.active.title}</div>
                <div className="text-xs leading-snug text-white/80">{hud.sideQuests.active.objectiveText}</div>
                {hud.sideQuests.active.requiredCount > 1 && (
                  <div className="mt-1 text-[10px] font-bold text-sky-300">
                    Progress: {hud.sideQuests.active.progress} / {hud.sideQuests.active.requiredCount}
                  </div>
                )}
              </div>
            )}

            {/* Random World Event Tracker */}
            {hud.activeEvent && !hud.bankOpen && (
              <div
                data-testid="random-event-hud"
                className="mt-2.5 rounded-md border-l-4 border-amber-400 bg-black/80 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.24em] text-amber-300">
                    ? RANDOM EVENT · {hud.activeEvent.dist}M
                  </span>
                  <span className="rounded bg-emerald-600/85 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    +${hud.activeEvent.rewardCash}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-white">{hud.activeEvent.title}</div>
                <div className="text-xs leading-snug text-white/75">{hud.activeEvent.headline}</div>
                {hud.activeEvent.dist <= 11 && (
                  <div className="mt-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Press [E] to Interact
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Active Bank Robbery Heist HUD */}
        {hud && hud.heist.active && !hud.scope && (
          <div
            data-testid="heist-hud"
            className={`absolute left-1/2 w-[min(460px,88vw)] -translate-x-1/2 rounded-lg border border-red-500/60 bg-[#18070a]/95 px-4 py-2.5 shadow-xl ${
              isMobileHud ? 'top-[160px]' : 'top-4'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.28em] text-red-400">
                BANK ROBBERY · {hud.heist.stage.toUpperCase()}
              </span>
              <span className="gta-font text-lg text-emerald-400">
                ${hud.heist.lootCollected.toLocaleString()} / ${hud.heist.maxLoot.toLocaleString()}
              </span>
            </div>
            <div className="mt-0.5 text-xs font-bold text-white">{hud.heist.promptText}</div>
            <div className="mt-1.5 h-2 overflow-hidden rounded bg-white/15">
              <div
                className="h-full bg-gradient-to-r from-red-500 to-amber-400 transition-[width] duration-150"
                style={{ width: `${Math.round(hud.heist.progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* compact mission chip in mobile mode */}
        {hud && !hud.scope && isMobileHud && hud.mission && (
          <div className="absolute left-1/2 top-[198px] max-w-[86vw] -translate-x-1/2 truncate rounded border-l-2 border-amber-400 bg-black/75 px-3 py-1 text-[11px] font-semibold text-white">
            <span className="mr-1.5 font-extrabold text-amber-300">{hud.mission.title.toUpperCase()}:</span>
            {hud.mission.objective}
          </div>
        )}

        {/* minimap + bars */}
        <div
          className={`absolute flex transition-opacity ${hud?.scope ? 'opacity-20' : 'opacity-100'} ${
            isMobileHud ? 'left-2.5 top-[62px] flex-col items-start gap-1.5' : 'bottom-6 left-6 items-end gap-3'
          }`}
        >
          <div
            className={`relative rounded-full shadow-[0_0_0_3px_rgba(0,0,0,0.75),0_8px_24px_rgba(0,0,0,0.65)] ${
              isMobileHud ? 'h-[88px] w-[88px]' : 'h-[210px] w-[210px]'
            }`}
          >
            <canvas ref={miniRef} width={210} height={210} className="h-full w-full rounded-full" />
            <div className="gta-font absolute left-1/2 top-0.5 -translate-x-1/2 text-[10px] text-white/85">N</div>
          </div>
          {hud && (
            <div className={`flex flex-col ${isMobileHud ? 'gap-1' : 'mb-2 gap-1.5'}`}>
              {!isMobileHud && (
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-widest text-white/80 hud-text">
                  <span>{hud.coords[0]}m, {hud.coords[1]}m</span>
                  {hud.sliding && <span className="rounded bg-amber-500/90 px-1.5 py-0.5 text-[9px] text-black">SLIDE</span>}
                  {!hud.sliding && hud.crouching && <span className="rounded bg-sky-500/85 px-1.5 py-0.5 text-[9px] text-black">CROUCH</span>}
                  {hud.sandGrip && <span className="rounded bg-amber-300/90 px-1.5 py-0.5 text-[9px] text-black">SOFT SAND</span>}
                </div>
              )}
              <Bar compact={isMobileHud} v={hud.stamina} color="linear-gradient(#facc15,#ca8a04)" label={isMobileHud ? `STA ${hud.stamina}` : `STAMINA ${hud.stamina}`} />
              <Bar compact={isMobileHud} v={hud.armor} color="linear-gradient(#6aa8ff,#2a62d8)" label={isMobileHud ? `ARM ${hud.armor}` : `ARMOR ${hud.armor}`} />
              <Bar compact={isMobileHud} v={hud.hp} color={hud.hp > 35 ? 'linear-gradient(#ff6b6b,#c0262d)' : 'linear-gradient(#ff2a2a,#8a0000)'} label={isMobileHud ? `HP ${hud.hp}` : `HEALTH ${hud.hp}`} />
            </div>
          )}
        </div>

        {/* vehicle / aircraft HUD */}
        {hud && hud.speed !== null && (
          <div
            className={`absolute flex flex-col gap-1 ${
              isMobileHud
                ? 'left-1/2 top-[204px] -translate-x-1/2 items-center rounded-lg border border-white/15 bg-black/75 px-3 py-1.5'
                : 'bottom-6 right-6 items-end'
            }`}
          >
            {hud.aircraft ? (
              <>
                {hud.aircraft.stalling && (
                  <div className="animate-pulse rounded bg-red-600 px-2.5 py-0.5 text-[11px] font-black tracking-[0.25em] text-white">
                    STALL WARNING
                  </div>
                )}
                <div className="flex items-baseline gap-3 whitespace-nowrap">
                  <div className={`gta-font leading-none text-white hud-text ${isMobileHud ? 'text-2xl' : 'text-6xl'}`}>
                    {hud.aircraft.airspeed}
                    <span className="ml-1 text-xs text-sky-300 sm:text-base">KM/H</span>
                  </div>
                  <div className={`gta-font leading-none text-amber-300 hud-text ${isMobileHud ? 'text-2xl' : 'text-4xl'}`}>
                    {hud.aircraft.altitude}
                    <span className="ml-1 text-[11px] text-white/70 sm:text-xs">M ALT</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.22em]">
                  <span className={`rounded px-1.5 py-0.5 ${hud.aircraft.onGround ? 'bg-amber-400 text-black' : 'bg-sky-500 text-black'}`}>
                    {hud.aircraft.onGround ? 'RUNWAY' : 'AIRBORNE'}
                  </span>
                  <span className="text-white/85 hud-text">{hud.vehicleName?.toUpperCase()}</span>
                </div>
                <div className={`flex items-center gap-2 ${isMobileHud ? 'w-44' : 'w-56'}`}>
                  <span className="text-[10px] font-bold tracking-widest text-emerald-300">THR {hud.aircraft.throttle}%</span>
                  <div className="h-2 flex-1 overflow-hidden rounded bg-black/80 border border-white/15">
                    <div className="h-full bg-emerald-400" style={{ width: `${hud.aircraft.throttle}%` }} />
                  </div>
                </div>
                {!isMobileHud && (
                  <div className="text-[10px] tracking-wider text-white/70">W/S Throttle · Space/↑/↓ Pitch · A/D Bank · Q/E Rudder</div>
                )}
              </>
            ) : (
              <>
                <div className={`gta-font leading-none text-white hud-text ${isMobileHud ? 'text-3xl' : 'text-7xl'}`}>
                  {hud.speed}
                  <span className="ml-1 text-base text-white/70">KM/H</span>
                </div>
                <div className="flex items-center gap-2">
                  {hud.sandGrip && <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold tracking-widest text-black">SAND DRIFT</span>}
                  <span className="text-xs font-bold tracking-[0.22em] text-white/80 hud-text">{hud.vehicleName?.toUpperCase()}</span>
                </div>
              </>
            )}
            <div className={`h-2 overflow-hidden rounded bg-black/75 ${isMobileHud ? 'w-36' : 'w-52'}`}>
              <div className="h-full" style={{ width: `${hud.vehicleHp}%`, background: (hud.vehicleHp ?? 0) > 40 ? '#4ade80' : '#ef4444' }} />
            </div>
            {!isMobileHud && (
              <div className="mt-1 rounded bg-black/70 px-3 py-1 text-xs tracking-wider text-fuchsia-200">♪ {hud.radio === 'OFF' ? 'RADIO OFF (press R)' : hud.radio}</div>
            )}
          </div>
        )}

        {/* package finder */}
        {hud?.finder && (
          <div className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-orange-400/60 bg-black/80 px-5 py-2 ${isMobileHud ? 'top-[224px]' : 'top-4'}`}>
            <div className="relative h-9 w-9 rounded-full border border-orange-400/70">
              <div className="absolute left-1/2 top-1/2 h-0 w-0" style={{ transform: `translate(-50%,-50%) rotate(${(-hud.finder.angle * 180) / Math.PI + 180}deg)` }}>
                <div className="absolute -top-4 -left-[5px] h-0 w-0 border-x-[5px] border-b-[14px] border-x-transparent border-b-orange-400" />
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold tracking-[0.3em] text-orange-300">PACKAGE FINDER</div>
              <div className="gta-font text-lg text-white">{hud.finder.dist < 0 ? 'ALL COLLECTED' : `${Math.round(hud.finder.dist)} m`}</div>
            </div>
          </div>
        )}

        {hud?.indoor && (
          <div className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-teal-300/50 bg-black/85 px-4 py-1 text-[11px] font-bold tracking-[0.3em] text-teal-200 ${isMobileHud ? 'top-[198px]' : 'top-[132px] sm:top-12'}`}>
            INTERIOR · {hud.indoor}{hud.indoorFloor ? ` · ${hud.indoorFloor.label.toUpperCase()}` : ''}
          </div>
        )}

        {/* Compact Multi-Story Elevator HUD Control (opens full pushable 24-floor Elevator Keypad) */}
        {playing && hud?.indoor && hud.indoorFloor && !hud.paused && !hud.serviceShop && !hud.elevatorOpen && !hud.bankOpen && !hud.phoneOpen && !hud.mapOpen && g && (
          <div
            data-testid="indoor-floor-panel"
            className="pointer-events-auto absolute right-6 top-1/2 -translate-y-1/2 flex w-[212px] flex-col gap-2 rounded-xl border border-amber-400/50 bg-[#0d121c]/95 p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-300">
                ELEVATOR PANEL
              </span>
              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-black text-black">
                {hud.indoorFloor.current === 1 ? 'L' : `${hud.indoorFloor.current}F`} / {hud.indoorFloor.total}F
              </span>
            </div>
            <div className="truncate text-[11px] font-bold text-white">
              {hud.indoorFloor.label}
            </div>
            <button
              type="button"
              data-testid="open-elevator-btn"
              onClick={() => g.openElevatorPanel()}
              className="cursor-pointer rounded-lg bg-amber-400 px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider text-black transition hover:bg-amber-300 active:scale-95"
            >
              PUSH BUTTONS (Y)
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="hud-floor-up"
                disabled={hud.indoorFloor.current >= hud.indoorFloor.total}
                onClick={() => g.useIndoorElevator(Math.min(hud.indoorFloor!.total, hud.indoorFloor!.current + 1))}
                className="cursor-pointer rounded-md bg-white/10 py-1 text-[10px] font-bold text-white transition hover:bg-white/20 disabled:opacity-40"
              >
                ▲ UP (])
              </button>
              <button
                type="button"
                data-testid="hud-floor-down"
                disabled={hud.indoorFloor.current <= 1}
                onClick={() => g.useIndoorElevator(Math.max(1, hud.indoorFloor!.current - 1))}
                className="cursor-pointer rounded-md bg-white/10 py-1 text-[10px] font-bold text-white transition hover:bg-white/20 disabled:opacity-40"
              >
                ▼ DN ([)
              </button>
            </div>
            {hud.indoorFloor.hasRealBalcony && (
              <button
                type="button"
                data-testid="hud-balcony-btn"
                onClick={() => g.goToBuildingBalcony()}
                className="cursor-pointer rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1.5 text-center text-[10px] font-black uppercase tracking-wider text-emerald-200 transition hover:bg-emerald-400 hover:text-black"
              >
                REAL BALCONY VIEW
              </button>
            )}
            <button
              type="button"
              data-testid="hud-rooftop-btn"
              onClick={() => g.goToBuildingRooftop()}
              className="cursor-pointer rounded-lg border border-sky-400/60 bg-sky-500/20 px-2.5 py-1.5 text-center text-[10px] font-black uppercase tracking-wider text-sky-200 transition hover:bg-sky-400 hover:text-black"
            >
              REAL ROOFTOP DECK
            </button>
          </div>
        )}

        {/* Compact Skydiving / Parachute HUD (Zero backdrop-filter) */}
        {playing && hud && !hud.indoor && !hud.paused && (hud.skydive.phase !== 'none' || hud.skydive.hasParachute) && (
          <div
            data-testid="skydive-hud"
            className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 flex flex-col items-center gap-1.5"
          >
            {hud.skydive.phase !== 'none' ? (
              <div className="rounded-xl border border-amber-400/70 bg-[#0b1019]/92 px-5 py-2.5 text-center shadow-2xl">
                <div className="flex items-center justify-center gap-4 font-mono text-xs font-black tracking-wider">
                  <span className={hud.skydive.phase === 'gliding' ? 'text-emerald-300' : 'text-amber-300'}>
                    {hud.skydive.phase === 'gliding' ? 'PARACHUTE GLIDING' : 'SKYDIVING FREEFALL'}
                  </span>
                  <span className="text-white">{hud.skydive.altitudeFt} FT</span>
                  <span className="text-sky-300">{hud.skydive.speedMph} MPH</span>
                </div>
                <div className="mt-1 text-[11px] font-bold text-slate-200">
                  {hud.skydive.phase === 'freefall'
                    ? hud.skydive.hasParachute
                      ? 'Press SPACE or E to DEPLOY PARACHUTE'
                      : 'NO PARACHUTE EQUIPPED — Grab one from the Rooftop Closet!'
                    : 'W / S Dive & Flare  ·  A / D Steer  ·  Land safely on any rooftop or beach'}
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-orange-400/60 bg-[#0b1019]/90 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-orange-300">
                PARACHUTE EQUIPPED · {hud.skydive.altitudeFt} FT
              </div>
            )}
          </div>
        )}

        {/* Compact Championship Boxing Ring Scorecard HUD */}
        {playing && hud?.boxingHud && !hud.paused && (
          <div
            data-testid="boxing-scorecard-hud"
            className="pointer-events-auto absolute left-1/2 top-24 -translate-x-1/2 w-[min(520px,92vw)] rounded-xl border-2 border-red-500/70 bg-[#0c1018]/95 px-4 py-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em]">
              <span className="text-red-400">{hud.boxingHud.tierName}</span>
              <span className="rounded bg-amber-400 px-2 py-0.5 font-mono text-black">
                RD {hud.boxingHud.round}/{hud.boxingHud.maxRounds} · {hud.boxingHud.roundTimer}s
              </span>
              <span className="text-emerald-400">PURSE ${hud.boxingHud.purse}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] font-extrabold">
                  <span className="text-sky-300">YOU (BLUE)</span>
                  <span>{hud.boxingHud.playerHp}%</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded bg-white/10">
                  <div className="h-full bg-sky-400 transition-all" style={{ width: `${hud.boxingHud.playerHp}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-extrabold">
                  <span className="truncate text-rose-300">{hud.boxingHud.opponentName}</span>
                  <span>{Math.round((hud.boxingHud.opponentHp / Math.max(1, hud.boxingHud.opponentMaxHp)) * 100)}%</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded bg-white/10">
                  <div
                    className="h-full bg-rose-500 transition-all"
                    style={{ width: `${Math.round((hud.boxingHud.opponentHp / Math.max(1, hud.boxingHud.opponentMaxHp)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-amber-200">
              <span>{hud.boxingHud.callout}</span>
              {hud.boxingHud.finished && g ? (
                <button
                  type="button"
                  onClick={() => g.stopBoxingMatch()}
                  className="cursor-pointer rounded bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-black"
                >
                  CLOSE
                </button>
              ) : (
                <span className="text-[10px] text-slate-400">LMB Punch · RMB Guard · ESC Leave</span>
              )}
            </div>
          </div>
        )}

        {hud?.indoor && hud.policeBreach && (
          <div
            data-testid="police-breach-hud"
            className={`absolute left-1/2 -translate-x-1/2 w-[min(380px,86vw)] rounded-md border px-3.5 py-2 bg-black/90 ${
              hud.policeBreach.stage === 'stacking'
                ? 'border-red-500/80'
                : hud.policeBreach.stage === 'clearing_floors'
                  ? 'border-orange-500/80'
                  : 'border-amber-400/70'
            } ${isMobileHud ? 'top-[228px]' : 'top-[164px] sm:top-[84px]'}`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold tracking-[0.16em]">
              <span
                className={
                  hud.policeBreach.stage === 'stacking'
                    ? 'text-red-400'
                    : hud.policeBreach.stage === 'clearing_floors'
                      ? 'text-orange-400'
                      : 'text-amber-300'
                }
              >
                {hud.policeBreach.label}
              </span>
              <span className="gta-font text-sm text-white">
                {hud.policeBreach.remainingSec.toFixed(1)}s
              </span>
            </div>
            <div className="mt-0.5 text-[10px] font-medium text-white/75">
              {hud.policeBreach.detail}
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.policeBreach.stage === 'stacking'
                    ? 'bg-red-500'
                    : hud.policeBreach.stage === 'clearing_floors'
                      ? 'bg-orange-400'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${Math.round(hud.policeBreach.progress01 * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* interaction prompt */}
        {hud?.prompt && !hud.scope && (
          <div className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/85 px-4 py-1.5 text-xs font-semibold tracking-wide text-white hud-text ${isMobileHud ? 'bottom-[242px]' : 'bottom-[26%] text-sm py-2'}`}>{hud.prompt}</div>
        )}

        {/* subtitles (story/mission takes priority over ambient NPC chatter) */}
        {hud?.subtitle && !hud.scope && !hud.geminiTalk && (
          <div className={`absolute left-1/2 w-[min(780px,88vw)] -translate-x-1/2 text-center ${isMobileHud ? 'bottom-[228px]' : 'bottom-20'}`}>
            <span className={`rounded bg-black/75 px-3 py-1 font-semibold leading-snug text-white hud-text ${isMobileHud ? 'text-xs' : 'text-base leading-relaxed'}`}>
              <span className="mr-1.5 font-black text-amber-300">{hud.subtitle.who}:</span>
              {hud.subtitle.text}
            </span>
          </div>
        )}
        {!hud?.subtitle && hud?.ambientSubtitle && !hud.scope && !hud.geminiTalk && (
          <div
            data-ambient-subtitle="true"
            className={`absolute left-1/2 w-[min(680px,86vw)] -translate-x-1/2 text-center ${isMobileHud ? 'bottom-[228px]' : 'bottom-20'}`}
          >
            <span className={`inline-block rounded-md border border-white/15 bg-black/75 px-3.5 py-1.5 font-medium leading-snug text-white/95 shadow-lg hud-text ${isMobileHud ? 'text-xs' : 'text-[15px]'}`}>
              <span
                className={`mr-1.5 font-extrabold uppercase tracking-wider ${
                  hud.ambientSubtitle.kind === 'cop'
                    ? 'text-sky-300'
                    : hud.ambientSubtitle.kind === 'tourist'
                      ? 'text-cyan-300'
                      : hud.ambientSubtitle.kind === 'gang'
                        ? 'text-rose-300'
                        : hud.ambientSubtitle.kind === 'ally'
                          ? 'text-emerald-300'
                          : 'text-amber-200'
                }`}
              >
                {hud.ambientSubtitle.who}:
              </span>
              <span className="italic">“{hud.ambientSubtitle.text}”</span>
              {hud.voicesEnabled && hud.speakingVoice && (
                <span className="ml-2 inline-block rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  ♪ {hud.speakingVoice}
                </span>
              )}
            </span>
          </div>
        )}

        {/* toasts */}
        <div className={`absolute flex flex-col items-end gap-1.5 ${isMobileHud ? 'right-2.5 top-[210px]' : hud?.scope ? 'right-6 top-4' : 'right-6 top-[292px]'}`}>
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`toast-in rounded px-3 py-1.5 text-xs font-semibold shadow-lg sm:text-sm ${
                t.kind === 'cash' ? 'bg-emerald-600/95' : t.kind === 'warn' ? 'bg-red-700/95' : t.kind === 'good' ? 'bg-sky-600/95' : 'bg-zinc-900/95'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>

        {/* banners */}
        {banner && (
          <div className={`pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center ${banner.kind === 'wasted' ? 'bg-black/50' : ''}`}>
            <div className={`banner-in gta-font text-[clamp(56px,11vw,150px)] leading-none hud-text ${bannerColors[banner.kind]}`}>{banner.title}</div>
            {banner.sub && <div className="banner-in mt-3 text-xl font-semibold tracking-wider text-white hud-text">{banner.sub}</div>}
          </div>
        )}

        {/* Active Public Transit Ride Banner (Live Bus / SkyTrain / Coastal Tour Boat) */}
        {playing && hud.activeTransitRide && !hud.paused && !hud.mapOpen && !hud.transitModal && g && (
          <div
            data-testid="active-transit-banner"
            className="pointer-events-auto absolute left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-emerald-400/50 bg-[#09131e] px-4 py-2 shadow-xl"
          >
            <div className="text-left">
              <div className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-300">
                ABOARD {hud.activeTransitRide.kind.toUpperCase()}
              </div>
              <div className="text-xs font-extrabold text-white">{hud.activeTransitRide.label}</div>
            </div>
            <button
              type="button"
              onClick={() => g.disembarkTransit()}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-emerald-400"
            >
              Disembark (F)
            </button>
          </div>
        )}

        {/* click to capture (desktop only) */}
        {phase === 'playing' && hud && !hud.mobileMode && !hud.locked && !hud.paused && !hud.mapOpen && !hud.phoneOpen && !hud.bankOpen && !hud.transitModal && !hud.serviceShop && !hud.geminiTalk && !hud.online.lobbyOpen && !hud.online.chatOpen && !banner && !hud.scope && (
          <div className="pointer-events-auto absolute inset-x-0 bottom-4 flex justify-center">
            <div className="rounded-full bg-black/80 px-5 py-1.5 text-center text-[11px] tracking-wide border border-white/15">
              <span className="font-bold text-amber-300">CLICK TO CAPTURE MOUSE</span>
              <span className="ml-2 text-white/70">O for Online · Tab for Phone · E for Transit/Services/Banks{hud.geminiNpcsEnabled ? ' · V to Talk to NPCs' : ''} · Esc for Settings</span>
            </div>
          </div>
        )}

        {/* Quick Transit & Phone Buttons */}
        {playing && !hud.phoneOpen && !hud.paused && !hud.mapOpen && !hud.bankOpen && !hud.transitModal && !hud.serviceShop && !hud.geminiTalk && !hud.online.lobbyOpen && !hud.scope && !isMobileHud && (
          <div
            className={`pointer-events-auto absolute right-6 flex items-center gap-2 ${
              hud.speed !== null ? 'bottom-44' : 'bottom-8'
            }`}
          >
            <button
              type="button"
              aria-label="Open GTA STIX Transit and Tickets"
              data-testid="open-transit-btn"
              onClick={() => g?.openTransitModal(hud.nearbyTransitHub?.mode ?? 'bus', hud.nearbyTransitHub?.name ?? 'GTA STIX Transit & Ticket Terminal')}
              className="flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-[#0a181c] px-3.5 py-2 text-xs font-extrabold tracking-wider text-white shadow-lg transition hover:border-emerald-300 hover:bg-[#10262c]"
            >
              <span className="text-emerald-300">TRANSIT</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">$4+</span>
            </button>
            <button
              type="button"
              aria-label="Open Smartphone"
              data-testid="open-phone-btn"
              onClick={() => g?.togglePhone(true)}
              className="flex items-center gap-2 rounded-xl border border-white/20 bg-[#0d1422] px-3.5 py-2 text-xs font-extrabold tracking-wider text-white shadow-lg transition hover:border-amber-300 hover:bg-[#162138]"
            >
              <span className="text-amber-300">PHONE</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/80">Tab</span>
              {hud.phoneUnread > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
                  {hud.phoneUnread}
                </span>
              )}
            </button>
          </div>
        )}

        {hud && !isMobileHud && <div className="absolute bottom-1 right-2 text-[10px] text-white/45">{hud.fps} FPS · {hud.storeCount} STORES · {hud.randomEventsTotal} EVENTS</div>}
      </div>

      {/* ------------------------------------------------------------ GTA 5 iFruit Smartphone */}
      {playing && hud.phoneOpen && !hud.paused && g && (
        <PhoneOverlay
          game={g}
          hud={hud}
          onToggleRtx={toggleRtx}
          onToggleGlb={toggleHdGlb}
          onToggleMicro={toggleMicrotextures}
          onToggleGore={toggleGore}
          onToggleVoices={toggleVoices}
          onToggleBetaBody={toggleExperimentalBodyLogic}
          onToggleGeminiNpcs={toggleGeminiNpcs}
          onSetQuality={changeQuality}
          onSetDlssMode={changeDlssMode}
          onSetDlssSharpness={changeDlssSharpness}
        />
      )}

      {/* ------------------------------------------------------------ Live Gemini NPC Conversation */}
      {playing && hud.geminiTalk && !hud.paused && g && (
        <GeminiNpcTalkModal game={g} hud={hud} />
      )}

      {/* ------------------------------------------------------------ NovaBank / ATM Modal */}
      {playing && hud.bankOpen && !hud.paused && g && <BankModal game={g} hud={hud} />}

      {/* ------------------------------------------------------------ GTA STIX Public Transit, Trains, Flights & Tour Boats Modal */}
      {playing && hud.transitModal && !hud.paused && g && <TransitModal game={g} hud={hud} />}

      {/* ------------------------------------------------------------ City Services, Grocery & Bike/Moto Showroom Modal */}
      {playing && hud.serviceShop && !hud.paused && g && <ServiceShopModal game={g} hud={hud} />}
      {playing && hud.elevatorOpen && !hud.paused && g && <ElevatorModal game={g} hud={hud} />}

      {/* ------------------------------------------------------------ Championship Boxing Bout Selector Modal */}
      {playing && hud.boxingModalOpen && !hud.paused && g && (
        <div
          data-testid="boxing-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 select-none"
          onClick={() => g.closeBoxingModal()}
        >
          <div
            className="w-[min(560px,94vw)] rounded-2xl border-2 border-red-500/60 bg-[#0d111a] p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.26em] text-red-400">
                  EL CAMPEON BOXING RING
                </div>
                <h2 className="mt-0.5 text-xl font-black">Step Into the Ring</h2>
                <p className="text-xs text-slate-300">
                  Bare-knuckle / gloved 3-round bouts. Left-click to throw combos, Right-click to guard, win cash purses!
                </p>
              </div>
              <button
                type="button"
                onClick={() => g.closeBoxingModal()}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
              >
                Close (Esc)
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {BOXING_TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`boxing-tier-${t.id}`}
                  onClick={() => g.startBoxingMatch(t.id)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/15 bg-[#151c2b] px-4 py-3 text-left transition hover:border-amber-400 hover:bg-[#1e273a]"
                >
                  <div>
                    <div className="text-sm font-black text-white">{t.title}</div>
                    <div className="text-xs text-slate-300">
                      Opponent: {t.opponentName} · {t.opponentMaxHp} HP · {t.weightClass}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="gta-font text-xl text-emerald-400">${t.purse}</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">FIGHT</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------ mobile touch controls */}
      {playing && hud.mobileMode && !hud.paused && !hud.mapOpen && !hud.phoneOpen && !hud.bankOpen && !hud.serviceShop && !banner && g && (
        <MobileControls game={g} hud={hud} />
      )}

      {/* ------------------------------------------------------------ Google Maps-style Zoomable 15 mi x 15 mi Explorer */}
      {playing && hud.mapOpen && !hud.paused && g && (
        <GoogleMapsModal game={g} onClose={() => g.setMapOpen(false)} />
      )}

      {/* ------------------------------------------------------------ SAN NOVA ONLINE Multiplayer Overlay */}
      {playing && g && (
        <OnlineOverlay
          online={hud.online}
          isPlaying={!hud.paused && !hud.mapOpen}
          onJoin={(opts) => g.joinOnline(opts)}
          onLeave={() => g.leaveOnline()}
          onSendChat={(text) => g.sendOnlineChat(text)}
          onSendEmote={(id) => g.sendOnlineEmote(id)}
          onTogglePassive={(passive) => g.setOnlinePassive(passive)}
          onSetLobbyOpen={(open) => g.setOnlineLobbyOpen(open)}
          onSetChatOpen={(open) => g.setOnlineChatOpen(open)}
          onRouteToPlayer={(id) => g.routeToOnlinePlayer(id)}
          onMeetUpPlayer={(id) => g.teleportToOnlinePlayer(id)}
        />
      )}

      {/* ------------------------------------------------------------ pause */}
      {playing && hud.paused && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-4 overflow-y-auto">
          <div className="w-[min(880px,94vw)] max-h-[92vh] overflow-y-auto rounded-xl border border-white/15 bg-zinc-950 p-6 sm:p-8 shadow-2xl">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="gta-font text-4xl sm:text-5xl text-amber-300">PAUSED</div>
                <div className="text-sm text-white/65">GTA STIX · {hud.district} · {hud.time} · {hud.trafficSummary} · {hud.storeCount} Stores</div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => g?.setOnlineLobbyOpen(true)}
                  className="rounded-lg border border-sky-400/70 bg-sky-500/20 px-4 py-2.5 text-sm font-extrabold tracking-wider text-sky-200 transition hover:bg-sky-500/30"
                >
                  {hud.online.connected ? `ONLINE (${hud.online.roomCode})` : 'PLAY ONLINE'}
                </button>
                <button onClick={resume} className="rounded-lg bg-amber-400 px-7 py-2.5 text-base sm:text-lg font-extrabold tracking-wider text-black transition hover:bg-amber-300">RESUME</button>
              </div>
            </div>

            {/* Graphics Quality & Simulated DLSS 5 (Non-AI Super-Resolution) */}
            <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-amber-400/35 bg-white/5 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                    GRAPHICS QUALITY PRESET
                  </div>
                  <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-black uppercase text-amber-200">
                    {hud.qualityName}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      data-pause-quality={q}
                      onClick={() => changeQuality(q)}
                      className={`rounded-md py-1.5 text-xs font-black uppercase tracking-wider transition ${
                        hud.qualityName === q
                          ? q === 'ultra'
                            ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black'
                            : 'bg-sky-400 text-black'
                          : q === 'ultra'
                            ? 'border border-amber-400/45 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                            : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px] text-white/60">
                  ULTRA enables 4096px soft shadows, 400m view distance, crisp micro-contrast & max traffic/crowds.
                </div>
              </div>

              <div className="rounded-lg border border-emerald-400/35 bg-white/5 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-emerald-300">
                    SIMULATED DLSS 5 (NON-AI)
                  </div>
                  <span className="font-mono text-[11px] font-bold text-emerald-200">
                    {Math.round(hud.dlssScale * 100)}% SCALE
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {DLSS_ORDER.map((m) => (
                    <button
                      key={m}
                      type="button"
                      data-pause-dlss={m}
                      onClick={() => changeDlssMode(m)}
                      className={`rounded py-1 text-[10px] font-black uppercase tracking-wide transition ${
                        hud.dlssMode === m
                          ? 'bg-emerald-400 text-black'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {DLSS_PRESETS[m].shortLabel}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px] text-white/65">
                  {DLSS_PRESETS[hud.dlssMode].description}
                </div>
                {hud.dlssMode !== 'off' && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                      <span>CAS Reconstruction Sharpness</span>
                      <span>{Math.round(hud.dlssSharpness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Simulated DLSS 5 Sharpness"
                      data-slider-dlss-sharp="true"
                      min={0}
                      max={1}
                      step={0.05}
                      value={hud.dlssSharpness}
                      onChange={(e) => changeDlssSharpness(+e.target.value)}
                      className="mt-0.5 w-full accent-emerald-400"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Quick Mode & Graphics Toggles */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <button
                type="button"
                data-toggle-mobile="true"
                onClick={toggleMobile}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.mobileMode
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">MOBILE MODE</div>
                  <div className="text-[11px] text-white/60">Touch thumbstick & HUD</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.mobileMode ? 'bg-amber-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.mobileMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-rtx="true"
                onClick={toggleRtx}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.rtxEnabled
                    ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">RAY-TRACED RTX</div>
                  <div className="text-[11px] text-white/60">SSR reflections, RTAO & sun shadows</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.rtxEnabled ? 'bg-fuchsia-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.rtxEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-glb="true"
                onClick={toggleHdGlb}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.hdGlbMode
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">HANDCRAFTED .GLB PACK</div>
                  <div className="text-[11px] text-white/60">22 custom 3D cars, banks, props & NPCs</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.hdGlbMode ? 'bg-cyan-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.hdGlbMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-micro="true"
                onClick={toggleMicrotextures}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.microtexturesEnabled
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">PBR MICROTEXTURES</div>
                  <div className="text-[11px] text-white/60">Normal, roughness & paint-flake maps</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.microtexturesEnabled ? 'bg-sky-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.microtexturesEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-gore="true"
                onClick={toggleGore}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.goreEnabled
                    ? 'border-red-400 bg-red-500/20 text-red-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">REALISTIC GORE</div>
                  <div className="text-[11px] text-white/60">Kinetic impact blood & wound physics</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.goreEnabled ? 'bg-red-500 text-white' : 'bg-white/15 text-white/70'}`}>
                  {hud.goreEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-voices="true"
                onClick={toggleVoices}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.voicesEnabled
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">NPC VOICES</div>
                  <div className="text-[11px] text-white/60">Natural volume ambient speech</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.voicesEnabled ? 'bg-emerald-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.voicesEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-motion-blur="true"
                onClick={toggleMotionBlur}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                  hud.motionBlurEnabled
                    ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold tracking-widest">MOTION BLUR</div>
                  <div className="text-[11px] text-white/60">Optional camera & speed blur ({Math.round(hud.motionBlurIntensity * 100)}%)</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs font-black ${hud.motionBlurEnabled ? 'bg-violet-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.motionBlurEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-beta-body="true"
                onClick={toggleExperimentalBodyLogic}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition sm:col-span-2 lg:col-span-3 ${
                  hud.experimentalBodyLogic
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-extrabold tracking-widest">
                    <span>EXPERIMENTAL BODY-LOGIC NPCS</span>
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-black">BETA</span>
                  </div>
                  <div className="text-[11px] text-white/65">
                    Eliminates canned NPC animations — drives joints via real-time ZMP balance, 2-bone IK & intent physics
                  </div>
                </div>
                <span className={`rounded px-2.5 py-0.5 text-xs font-black ${hud.experimentalBodyLogic ? 'bg-amber-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.experimentalBodyLogic ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                data-toggle-gemini-npcs="true"
                onClick={toggleGeminiNpcs}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition sm:col-span-2 lg:col-span-3 ${
                  hud.geminiNpcsEnabled
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-extrabold tracking-widest">
                    <span>GEMINI AI NPCS</span>
                    <span className="rounded bg-cyan-400 px-1.5 py-0.5 text-[9px] font-black text-black">OPTIONAL</span>
                  </div>
                  <div className="text-[11px] text-white/65">
                    Every nearby NPC thinks, reacts & speaks via Gemini — press V (or tap TALK) near any citizen to converse live
                  </div>
                </div>
                <span className={`rounded px-2.5 py-0.5 text-xs font-black ${hud.geminiNpcsEnabled ? 'bg-cyan-400 text-black' : 'bg-white/15 text-white/70'}`}>
                  {hud.geminiNpcsEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            <div className="mt-6 grid gap-8 md:grid-cols-2">
              <div>
                <div className="mb-2 text-xs font-bold tracking-[0.3em] text-white/50">CONTROLS</div>
                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  {CONTROLS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <span className="rounded bg-white/10 px-2 py-0.5 text-center font-mono text-xs text-amber-200">{k}</span>
                      <span className="text-white/85">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-5">
                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.3em] text-white/50">DAY LENGTH · {dayLen}s per hour</div>
                  <input type="range" min={6} max={120} value={dayLen} onChange={(e) => { setDayLen(+e.target.value); if (g) g.dayLength = +e.target.value; }} className="w-full accent-amber-400" />
                </div>
                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.3em] text-white/50">TIME OF DAY · {hud.time}</div>
                  <input type="range" min={0} max={23.9} step={0.1} defaultValue={g?.hour ?? 11.2} onChange={(e) => { if (g) g.hour = +e.target.value; }} className="w-full accent-amber-400" />
                </div>
                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.26em] text-amber-300">
                    CAR PHYSICS SENSITIVITY · {hud.carSensitivity.toFixed(2)}×
                  </div>
                  <input
                    type="range"
                    data-slider-car-sens="true"
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    value={hud.carSensitivity}
                    onChange={(e) => {
                      const v = +e.target.value;
                      setCarSensitivity(v);
                      g?.setCarSensitivity(v);
                    }}
                    className="w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.26em] text-violet-300">
                    MOTION BLUR INTENSITY · {Math.round(hud.motionBlurIntensity * 100)}% {hud.motionBlurEnabled ? '(ON)' : '(OFF)'}
                  </div>
                  <input
                    type="range"
                    data-slider-motion-blur="true"
                    min={0}
                    max={1}
                    step={0.05}
                    value={hud.motionBlurIntensity}
                    onChange={(e) => {
                      const v = +e.target.value;
                      setMotionBlurIntensity(v);
                      g?.setMotionBlurIntensity(v);
                    }}
                    className="w-full accent-violet-400"
                  />
                </div>
                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.26em] text-sky-300">
                    PBR MICROTEXTURE FIDELITY · {Math.round(hud.microFidelity * 100)}% ({hud.microResolution}px)
                  </div>
                  <input
                    type="range"
                    data-slider-micro-fidelity="true"
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    value={hud.microFidelity}
                    onChange={(e) => {
                      const v = +e.target.value;
                      setMicroFidelity(v);
                      g?.setMicroFidelity(v);
                    }}
                    className="w-full accent-sky-400"
                  />
                </div>
                {/* Expanded Camera Settings Panel */}
                <div
                  data-testid="camera-settings-panel"
                  className="space-y-2.5 rounded-lg border border-sky-400/30 bg-white/5 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-extrabold uppercase tracking-[0.26em] text-sky-300">
                      CAMERA SETTINGS
                    </div>
                    <button
                      type="button"
                      onClick={() => g?.setCameraSettings(DEFAULT_CAMERA_SETTINGS)}
                      className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/80 hover:bg-white/20"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['third_person', 'Third-Person'],
                      ['close_cinematic', 'Close Cine'],
                      ['hood_first_person', 'First-Person'],
                    ] as [CameraViewMode, string][]).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        data-cam-view={mode}
                        onClick={() => g?.setCameraSettings({ viewMode: mode })}
                        className={`rounded py-1.5 text-[10px] font-extrabold uppercase tracking-wide transition ${
                          hud.cameraSettings.viewMode === mode
                            ? 'bg-sky-400 text-black'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      [-1, 'Left Shoulder'],
                      [0, 'Center'],
                      [1, 'Right Shoulder'],
                    ] as [-1 | 0 | 1, string][]).map(([side, label]) => (
                      <button
                        key={label}
                        type="button"
                        data-cam-shoulder={String(side)}
                        onClick={() => g?.setCameraSettings({ shoulderSide: side })}
                        className={`rounded py-1 text-[10px] font-bold uppercase tracking-wide transition ${
                          hud.cameraSettings.shoulderSide === side
                            ? 'bg-amber-400 text-black'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                      <span>Field of View (FOV)</span>
                      <span className="text-sky-300">{hud.cameraSettings.fov}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Camera Field of View"
                      min={50}
                      max={95}
                      step={1}
                      value={hud.cameraSettings.fov}
                      onChange={(e) => g?.setCameraSettings({ fov: +e.target.value })}
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                        <span>Distance</span>
                        <span className="text-sky-300">{hud.cameraSettings.followDist.toFixed(1)}m</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Camera Follow Distance"
                        min={3.2}
                        max={7.5}
                        step={0.1}
                        value={hud.cameraSettings.followDist}
                        onChange={(e) => g?.setCameraSettings({ followDist: +e.target.value })}
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                        <span>Height</span>
                        <span className="text-sky-300">{hud.cameraSettings.heightOffset >= 0 ? '+' : ''}{hud.cameraSettings.heightOffset.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Camera Height Offset"
                        min={-0.4}
                        max={0.9}
                        step={0.05}
                        value={hud.cameraSettings.heightOffset}
                        onChange={(e) => g?.setCameraSettings({ heightOffset: +e.target.value })}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                        <span>Cam Shake</span>
                        <span className="text-amber-300">{Math.round(hud.cameraSettings.shakeScale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Camera Shake Intensity"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={hud.cameraSettings.shakeScale}
                        onChange={(e) => g?.setCameraSettings({ shakeScale: +e.target.value })}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                        <span>Auto-Center</span>
                        <span className="text-amber-300">{Math.round(hud.cameraSettings.autoCenterSpeed * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Camera Auto-Center Speed"
                        min={0}
                        max={2.0}
                        step={0.1}
                        value={hud.cameraSettings.autoCenterSpeed}
                        onChange={(e) => g?.setCameraSettings({ autoCenterSpeed: +e.target.value })}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-xs font-bold tracking-[0.3em] text-white/50">VOLUME · {volume}%</div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={volume}
                    onChange={(e) => {
                      const v = +e.target.value;
                      setVolume(v);
                      if (g?.audio.master) g.audio.master.gain.value = (v / 100) * 0.9;
                      g?.setVoiceVolume(v / 100);
                    }}
                    className="w-full accent-amber-400"
                  />
                </div>
                <div className="rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-white/75">
                  <b className="text-white">Tips:</b> Press <b>X</b> to combat dodge-roll, <b>B</b> to swap camera shoulder, <b>N</b> to cycle 3rd/Close/1st-person view, or open your <b>iFruit Phone (Tab)</b> for live ULTRA & DLSS 5 Sim controls!
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------ title screen */}
      {phase !== 'playing' && (
        <div className="absolute inset-0 z-40 overflow-y-auto bg-gradient-to-b from-[#1b1040] via-[#5b1d63] to-[#ff7a45]">
          <div className="absolute left-1/2 top-[34%] h-56 w-56 -translate-x-1/2 rounded-full bg-gradient-to-b from-yellow-200 to-pink-500 blur-[1px]" />
          <div className="absolute left-1/2 top-[34%] h-56 w-56 -translate-x-1/2 overflow-hidden rounded-full">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="absolute left-0 w-full bg-[#5b1d63]" style={{ top: 100 + i * 20, height: 2 + i * 1.6 }} />)}
          </div>
          <Skyline />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/45" />
          <div className="relative z-10 flex min-h-full flex-col items-center justify-center px-4 py-6 text-center">
            <div className="neon-flicker gta-font text-[clamp(58px,12vw,160px)] leading-none text-white drop-shadow-[0_0_30px_rgba(255,60,160,0.8)]" style={{ WebkitTextStroke: '3px #ff3da0' }}>
              GTA STIX
            </div>
            <div className="mt-2 text-xs font-semibold tracking-[0.42em] text-cyan-200 sm:text-lg">15 MI × 15 MI COASTAL OPEN WORLD SANDBOX</div>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[10px] font-bold tracking-[0.18em] text-white/90">
              {['3 FULL CITIES & 4 TOWNS', 'GREEN-DOME BUS HQ & STOPS', 'FLAT REGIONAL RAIL LINES', 'BOOKABLE AIRPORT FLIGHTS', 'COASTAL TOUR BOATS', 'KILN BRICK & TIMBER PBR', 'CATHEDRAL OF COMMERCE', 'ULTRA REALISM & DLSS 5'].map((f) => (
                <span key={f} className="rounded border border-white/25 bg-black/55 px-2.5 py-1">{f}</span>
              ))}
            </div>

            {phase === 'loading' ? (
              <div className="mt-10 flex flex-col items-center gap-4">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-amber-300" />
                <div className="gta-font text-xl tracking-widest text-amber-200">BUILDING GTA STIX…</div>
                <div className="text-xs text-white/75">Generating 3 cities, 4 small towns, Green-Dome Bus HQ, flat rail lines, wooded highways & cruising clouds</div>
              </div>
            ) : (
              <>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  {/* Quality including ULTRA */}
                  <div className="flex items-center gap-1 rounded-lg border border-white/20 bg-black/70 p-1">
                    {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        data-quality-tier={q}
                        onClick={() => setQuality(q)}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider transition ${
                          quality === q
                            ? q === 'ultra'
                              ? 'bg-gradient-to-b from-amber-300 to-orange-500 text-black shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                              : 'bg-amber-400 text-black'
                            : q === 'ultra'
                              ? 'border border-amber-400/50 text-amber-200 hover:bg-amber-400/20'
                              : 'text-white/80 hover:bg-white/10'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  {/* Simulated DLSS 5 (Non-AI) Selector */}
                  <div className="flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-black/70 p-1">
                    <span className="px-2 text-[10px] font-black uppercase tracking-widest text-emerald-300">
                      DLSS 5 SIM
                    </span>
                    {DLSS_ORDER.map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-title-dlss={m}
                        onClick={() => {
                          setDlssMode(m);
                          setDlssSharpness(DLSS_PRESETS[m].defaultSharpness);
                        }}
                        className={`rounded px-2 py-1.5 text-[10px] font-extrabold uppercase tracking-wider transition ${
                          dlssMode === m
                            ? 'bg-emerald-400 text-black'
                            : 'text-white/75 hover:bg-white/10'
                        }`}
                      >
                        {DLSS_PRESETS[m].shortLabel}
                      </button>
                    ))}
                  </div>

                  {/* Mobile Mode Menu Toggle */}
                  <button
                    type="button"
                    data-title-mobile="true"
                    onClick={() => setMobileMode((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      mobileMode
                        ? 'border-amber-300 bg-amber-400 text-black'
                        : 'border-white/20 bg-black/65 text-white hover:bg-white/15'
                    }`}
                  >
                    <span>MOBILE MODE:</span>
                    <span>{mobileMode ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Ray-Traced RTX Menu Toggle */}
                  <button
                    type="button"
                    data-title-rtx="true"
                    onClick={() => setRtxEnabled((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      rtxEnabled
                        ? 'border-fuchsia-300 bg-fuchsia-500 text-white'
                        : 'border-white/20 bg-black/65 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>RAY-TRACED RTX:</span>
                    <span>{rtxEnabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Handcrafted .GLB Pack Toggle */}
                  <button
                    type="button"
                    data-title-glb="true"
                    onClick={() => setHdGlbMode((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      hdGlbMode
                        ? 'border-cyan-300 bg-cyan-400 text-black'
                        : 'border-white/20 bg-black/65 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>HANDCRAFTED .GLB:</span>
                    <span>{hdGlbMode ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Real PBR Microtextures Toggle */}
                  <button
                    type="button"
                    data-title-micro="true"
                    onClick={() => setMicrotexturesEnabled((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      microtexturesEnabled
                        ? 'border-sky-300 bg-sky-400 text-black'
                        : 'border-white/20 bg-black/65 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>PBR MICROTEXTURES:</span>
                    <span>{microtexturesEnabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Optional Beta Body-Logic NPCs Toggle */}
                  <button
                    type="button"
                    data-title-beta-body="true"
                    onClick={() => setExperimentalBodyLogic((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      experimentalBodyLogic
                        ? 'border-amber-300 bg-amber-400 text-black'
                        : 'border-white/20 bg-black/65 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>BODY-LOGIC NPCS (BETA):</span>
                    <span>{experimentalBodyLogic ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Optional Gemini AI NPCs Toggle */}
                  <button
                    type="button"
                    data-title-gemini-npcs="true"
                    onClick={() => setGeminiNpcsEnabled((v) => !v)}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold tracking-widest transition ${
                      geminiNpcsEnabled
                        ? 'border-cyan-300 bg-cyan-400 text-black'
                        : 'border-white/20 bg-black/65 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span>GEMINI AI NPCS:</span>
                    <span>{geminiNpcsEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                <div className="mt-1.5 text-[11px] text-white/75">Graphics quality · toggle Mobile Mode, Ray-Traced RTX, Handcrafted .GLB Pack, PBR Microtextures, Beta Body-Logic & Optional Gemini AI NPCs</div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => start()}
                    className="gta-font rounded-md bg-gradient-to-b from-amber-300 to-orange-500 px-12 py-3.5 text-3xl tracking-[0.2em] text-black shadow-[0_8px_40px_rgba(255,140,0,0.55)] transition hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    PLAY SOLO
                  </button>
                  <button
                    type="button"
                    data-start-online="true"
                    onClick={() => start({ openLobby: true })}
                    className="gta-font rounded-md border-2 border-sky-300 bg-gradient-to-b from-sky-400 to-blue-600 px-10 py-3.5 text-3xl tracking-[0.18em] text-white shadow-[0_8px_40px_rgba(56,189,248,0.45)] transition hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    PLAY ONLINE
                  </button>
                </div>
                {error && <div className="mt-4 max-w-xl rounded bg-red-900/90 px-4 py-2 text-sm">Could not start: {error}</div>}
                <div className="mt-6 grid max-w-3xl grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-black/65 px-5 py-3.5 text-left text-xs text-white/85 sm:grid-cols-3">
                  {CONTROLS.slice(0, 12).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="min-w-[74px] rounded bg-white/10 px-1.5 py-0.5 text-center font-mono text-[10px] text-amber-200">{k}</span>
                      <span className="truncate">{v}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
