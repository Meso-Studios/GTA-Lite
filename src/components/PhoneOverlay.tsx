import { useEffect, useRef, useState } from 'react';
import type { Game, HudState } from '../game/Game';
import type { PhoneAppId, SnapNovaPost } from '../game/phoneSystem';
import {
  DLSS_ORDER,
  DLSS_PRESETS,
  type CameraViewMode,
  type DlssMode,
  type QualityTier,
} from '../game/dlssSim';
import { MISSIONS } from '../game/missions';
import { SIDE_QUESTS, type SideQuestCategory } from '../game/sideQuests';

interface PhoneOverlayProps {
  game: Game;
  hud: HudState;
  onToggleRtx: () => void;
  onToggleGlb: () => void;
  onToggleMicro: () => void;
  onToggleGore: () => void;
  onToggleVoices: () => void;
  onToggleBetaBody: () => void;
  onToggleGeminiNpcs: () => void;
  onSetQuality?: (q: QualityTier) => void;
  onSetDlssMode?: (m: DlssMode) => void;
  onSetDlssSharpness?: (s: number) => void;
}

const FILTER_CSS: Record<SnapNovaPost['filter'], string> = {
  none: 'none',
  vice: 'saturate(1.45) hue-rotate(-14deg) contrast(1.08)',
  noir: 'grayscale(1) contrast(1.28) brightness(0.95)',
  golden: 'sepia(0.38) saturate(1.35) brightness(1.06)',
  chrome: 'contrast(1.22) saturate(0.85) hue-rotate(8deg)',
};

const FILTER_LABELS: { id: SnapNovaPost['filter']; label: string }[] = [
  { id: 'none', label: 'Original' },
  { id: 'vice', label: 'Vice' },
  { id: 'golden', label: 'Golden' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'noir', label: 'Noir' },
];

const QUALITY_TIERS: QualityTier[] = ['low', 'medium', 'high', 'ultra'];

function IFruitAppGlyph({ id }: { id: PhoneAppId }) {
  switch (id) {
    case 'messages':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.45.38-1.15.06-1.15-.53V16A2.5 2.5 0 0 1 4 13.5v-8Z" />
          <circle cx="9" cy="9.5" r="1.2" fill="#059669" />
          <circle cx="12.5" cy="9.5" r="1.2" fill="#059669" />
          <circle cx="16" cy="9.5" r="1.2" fill="#059669" />
        </svg>
      );
    case 'contacts':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M6.6 10.8a15.3 15.3 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.6 21 3 13.4 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.02l-2.22 2.2Z" />
        </svg>
      );
    case 'missions':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M9 4a2 2 0 0 0-2 2v1H4.5A1.5 1.5 0 0 0 3 8.5v9A2.5 2.5 0 0 0 5.5 20h13a2.5 2.5 0 0 0 2.5-2.5v-9A1.5 1.5 0 0 0 19.5 7H17V6a2 2 0 0 0-2-2H9Zm0 3V6h6v1H9Zm3 4 1.1 2.2 2.4.35-1.75 1.7.41 2.4L12 16.5l-2.16 1.15.41-2.4L8.5 13.55l2.4-.35L12 11Z" />
        </svg>
      );
    case 'quests':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.9 6.1-2.3 5.5-5.5 2.3 2.3-5.5 5.5-2.3Zm-3.9 2.8a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z" />
        </svg>
      );
    case 'camera':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M9 4.5 7.6 6.5H5A2.5 2.5 0 0 0 2.5 9v8.5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5V9A2.5 2.5 0 0 0 19 6.5h-2.6L15 4.5H9Zm3 4.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4Zm0 2.2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
        </svg>
      );
    case 'snapnova':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-13Zm3 10.5h10l-3.2-4.3-2.5 3.2-1.7-2.1L7 16Zm2.5-6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        </svg>
      );
    case 'bank':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M12 3 3 7.5V9.5h18V7.5L12 3Zm-6.5 8v6.5H4V20h16v-2.5h-1.5V11h-2.5v6.5h-2.75V11h-2.5v6.5H8V11H5.5Z" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <path d="M19.4 13a7.8 7.8 0 0 0 .06-1 7.8 7.8 0 0 0-.06-1l2.1-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.6-.22l-2.49 1a7.4 7.4 0 0 0-1.73-1l-.38-2.65A.5.5 0 0 0 13.92 2h-3.84a.5.5 0 0 0-.5.42l-.38 2.65a7.4 7.4 0 0 0-1.73 1l-2.49-1a.5.5 0 0 0-.6.22l-2 3.46a.5.5 0 0 0 .12.64L4.6 11a7.8 7.8 0 0 0-.06 1 7.8 7.8 0 0 0 .06 1l-2.1 1.65a.5.5 0 0 0-.12.64l2 3.46a.5.5 0 0 0 .6.22l2.49-1a7.4 7.4 0 0 0 1.73 1l.38 2.65a.5.5 0 0 0 .5.42h3.84a.5.5 0 0 0 .5-.42l.38-2.65a7.4 7.4 0 0 0 1.73-1l2.49 1a.5.5 0 0 0 .6-.22l2-3.46a.5.5 0 0 0-.12-.64L19.4 13ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z" />
        </svg>
      );
    default:
      return null;
  }
}

export function PhoneOverlay({
  game,
  hud,
  onToggleRtx,
  onToggleGlb,
  onToggleMicro,
  onToggleGore,
  onToggleVoices,
  onToggleBetaBody,
  onToggleGeminiNpcs,
  onSetQuality,
  onSetDlssMode,
  onSetDlssSharpness,
}: PhoneOverlayProps) {
  const phone = game.phone;
  const banking = game.banking;
  const app: PhoneAppId = phone.activeApp;
  const [smsInput, setSmsInput] = useState('');
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [photoFilter, setPhotoFilter] = useState<SnapNovaPost['filter']>('none');
  const [photoCaption, setPhotoCaption] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [questCat, setQuestCat] = useState<'all' | SideQuestCategory>('all');
  const [, setTick] = useState(0);
  const msgEndRef = useRef<HTMLDivElement>(null);

  const activeContact = phone.contacts.find((c) => c.id === phone.selectedContactId) ?? phone.contacts[0];
  const activeThread = phone.threads[activeContact.id] ?? [];

  useEffect(() => {
    if (app === 'messages') {
      msgEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [app, activeThread.length, activeContact.id]);

  // Keep call timer display live while a call is connected
  useEffect(() => {
    if (!phone.activeCall) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 500);
    return () => window.clearInterval(id);
  }, [phone.activeCall]);

  const stopKeys = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') e.stopPropagation();
  };

  const handleSendSms = (textOverride?: string) => {
    const body = (textOverride ?? smsInput).trim();
    if (!body) return;
    game.sendPhoneSms(activeContact.id, body);
    if (!textOverride) setSmsInput('');
    setTick((t) => t + 1);
  };

  const handleSnap = () => {
    const dataUrl = game.captureCanvasPhoto();
    if (dataUrl) {
      setCapturedUrl(dataUrl);
      setStatusNote('Snapmatic photo captured from San Nova lens.');
    } else {
      setStatusNote('Camera preview ready — add a caption to post.');
    }
  };

  const handlePostPhoto = () => {
    const img = capturedUrl ?? game.captureCanvasPhoto();
    game.postSnapNovaPhoto(
      photoCaption.trim() || `Out in ${hud.district}`,
      photoFilter,
      img,
    );
    setCapturedUrl(null);
    setPhotoCaption('');
    setStatusNote(null);
    game.setPhoneApp('snapnova');
    setTick((t) => t + 1);
  };

  const handleQualityChange = (q: QualityTier) => {
    if (onSetQuality) onSetQuality(q);
    else game.setQuality(q);
    setTick((t) => t + 1);
  };

  const handleDlssChange = (m: DlssMode) => {
    if (onSetDlssMode) onSetDlssMode(m);
    else game.setDlssMode(m);
    setTick((t) => t + 1);
  };

  const handleDlssSharpness = (s: number) => {
    if (onSetDlssSharpness) onSetDlssSharpness(s);
    else game.setDlssSharpness(s);
    setTick((t) => t + 1);
  };

  const fmtCallSec = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  const apps: { id: PhoneAppId; label: string; tileBg: string; border: string; badge?: number }[] = [
    {
      id: 'messages',
      label: 'Texts',
      tileBg: 'bg-gradient-to-b from-[#3ad45e] to-[#138c34]',
      border: 'border-[#7bf097]/50',
      badge: hud.phoneUnread,
    },
    {
      id: 'contacts',
      label: 'Contacts',
      tileBg: 'bg-gradient-to-b from-[#39a8ff] to-[#1666c4]',
      border: 'border-[#8ed0ff]/50',
    },
    {
      id: 'missions',
      label: 'Job List',
      tileBg: 'bg-gradient-to-b from-[#ffb82e] to-[#c96e08]',
      border: 'border-[#ffd985]/50',
      badge: MISSIONS.length - hud.completedMissions.length,
    },
    {
      id: 'quests',
      label: 'Side Jobs',
      tileBg: 'bg-gradient-to-b from-[#6c75ff] to-[#3c3eb8]',
      border: 'border-[#b0b5ff]/50',
      badge: SIDE_QUESTS.length - hud.sideQuests.completedIds.length,
    },
    {
      id: 'camera',
      label: 'Snapmatic',
      tileBg: 'bg-gradient-to-b from-[#ff7a33] to-[#c43a0c]',
      border: 'border-[#ffb88f]/50',
    },
    {
      id: 'snapnova',
      label: 'SnapNova',
      tileBg: 'bg-gradient-to-b from-[#f4438f] to-[#a61658]',
      border: 'border-[#ff99c6]/50',
    },
    {
      id: 'bank',
      label: 'NovaBank',
      tileBg: 'bg-gradient-to-b from-[#dc2626] to-[#88131d]',
      border: 'border-[#fca5a5]/50',
    },
    {
      id: 'settings',
      label: 'Settings',
      tileBg: 'bg-gradient-to-b from-[#6e7787] to-[#3b414d]',
      border: 'border-[#b5becd]/45',
    },
  ];

  const cam = hud.cameraSettings;

  return (
    <aside
      aria-label="San Nova iFruit Smartphone"
      data-testid="phone-overlay"
      className="pointer-events-auto fixed bottom-3 left-1/2 z-30 flex h-[min(604px,86dvh)] w-[min(346px,calc(100vw-20px))] -translate-x-1/2 flex-col rounded-[36px] border-[3px] border-[#8b95a5]/70 bg-gradient-to-b from-[#3a404c] via-[#1f232c] to-[#14171e] p-[7px] text-white shadow-[0_26px_70px_rgba(0,0,0,0.92),inset_0_1px_1px_rgba(255,255,255,0.35)] sm:bottom-5 sm:left-auto sm:right-5 sm:w-[330px] sm:translate-x-0"
    >
      {/* Tactile side metallic volume & power hardware buttons */}
      <div className="pointer-events-none absolute -left-[5px] top-24 h-8 w-[4px] rounded-l bg-[#6b7485]" />
      <div className="pointer-events-none absolute -left-[5px] top-36 h-8 w-[4px] rounded-l bg-[#6b7485]" />
      <div className="pointer-events-none absolute -right-[5px] top-28 h-12 w-[4px] rounded-r bg-[#6b7485]" />

      {/* Inner Dark Glass Screen Bezel */}
      <div className="flex h-full w-full flex-col overflow-hidden rounded-[29px] border border-black bg-[#090d16]">
        {/* iFruit Top Hardware Forehead (Speaker Slot + Camera Lens) */}
        <div className="flex items-center justify-center gap-3 bg-[#090b10] px-4 pt-2 pb-1">
          <div className="h-2 w-2 rounded-full border border-zinc-700 bg-[#10203a]" />
          <div className="h-1.5 w-14 rounded-full bg-zinc-800 shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]" />
          <div className="text-[8px] font-black uppercase tracking-[0.26em] text-zinc-500">iFruit</div>
        </div>

        {/* GTA V iFruit Carrier & Status Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0d1320] px-3.5 py-1.5 text-[10px] font-bold text-white/90">
          <div className="flex items-center gap-1.5">
            {/* Signal Bars */}
            <svg viewBox="0 0 18 12" className="h-2.5 w-3.5 fill-emerald-400">
              <rect x="0" y="8" width="3" height="4" rx="0.5" />
              <rect x="4.5" y="5.5" width="3" height="6.5" rx="0.5" />
              <rect x="9" y="3" width="3" height="9" rx="0.5" />
              <rect x="13.5" y="0.5" width="3" height="11.5" rx="0.5" />
            </svg>
            <span className="tracking-wider text-sky-300">BADGER 5G</span>
          </div>
          <span className="font-mono text-[11px] font-extrabold tabular-nums text-white">{hud.time}</span>
          <div className="flex items-center gap-2">
            {/* Battery Icon */}
            <div className="flex items-center gap-0.5">
              <div className="flex h-2.5 w-5 items-center rounded-[2px] border border-white/60 p-[1px]">
                <div className="h-full w-4/5 bg-emerald-400" />
              </div>
              <div className="h-1.5 w-[2px] rounded-r bg-white/60" />
            </div>
            <button
              type="button"
              aria-label="Close Phone"
              onClick={() => game.togglePhone(false)}
              className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-red-600"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Active Voice Call Banner */}
        {phone.activeCall && (
          <div
            data-testid="phone-active-call"
            className="border-b border-emerald-500/40 bg-[#0b271f] px-3.5 py-2"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                  BADGER CALL · {fmtCallSec(phone.activeCall.elapsedSec)}
                </div>
                <div className="text-sm font-bold text-white">{phone.activeCall.contactName}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  game.hangUpPhone();
                  setTick((t) => t + 1);
                }}
                className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-red-500"
              >
                End Call
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-emerald-100/90">
              “{phone.activeCall.transcript}”
            </p>
          </div>
        )}

        {/* App Header Bar (GTA iFruit Blue/Charcoal Title Strip when inside an app) */}
        {app !== 'home' && (
          <div
            className={`flex items-center justify-between border-b px-3 py-2 ${
              app === 'bank'
                ? 'border-red-900 bg-[#b91c26] text-white'
                : 'border-white/15 bg-gradient-to-b from-[#1e3557] to-[#122038] text-white'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                game.setPhoneApp('home');
                setTick((t) => t + 1);
              }}
              className="rounded bg-black/30 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-black/50"
            >
              ‹ Home
            </button>
            <span className="text-xs font-extrabold uppercase tracking-[0.2em]">
              {app === 'snapnova'
                ? 'SnapNova'
                : app === 'bank'
                  ? 'NovaBank'
                  : app === 'missions'
                    ? 'Job List'
                    : app === 'quests'
                      ? 'Side Jobs'
                      : app === 'camera'
                        ? 'Snapmatic'
                        : app}
            </span>
            <div className="w-12 text-right">
              {app === 'snapnova' && (
                <button
                  type="button"
                  onClick={() => {
                    game.setPhoneApp('camera');
                    setTick((t) => t + 1);
                  }}
                  className="rounded bg-pink-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-pink-500"
                >
                  +Snap
                </button>
              )}
            </div>
          </div>
        )}

        {/* Screen Content */}
        <div className="flex-1 overflow-y-auto bg-[#0d1422]">
          {/* ---------------- HOME (GTA V iFRUIT WALLPAPER + 3×3 ICON GRID) ---------------- */}
          {app === 'home' && (
            <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#0b2a4a] via-[#133252] to-[#0a1626] p-3.5">
              <div>
                {/* iFruit Coastal District & Maze/NovaBank Balance Widget */}
                <div className="rounded-xl border border-sky-300/25 bg-[#091526]/95 p-3 shadow-inner">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                      {hud.district}
                    </span>
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-sky-200">
                      {hud.qualityName.toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-white/55">CASH</div>
                      <div className="gta-font text-xl leading-none text-emerald-400">
                        ${hud.money.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] font-bold uppercase tracking-wider text-red-300/80">NOVABANK</div>
                      <div className="gta-font text-xl leading-none text-white">
                        ${hud.bankBalance.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Classic GTA V iFruit 3×3 Glossy App Icon Grid */}
                <div className="mt-4 grid grid-cols-3 gap-x-2.5 gap-y-3">
                  {apps.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      data-phone-app={a.id}
                      onClick={() => {
                        game.setPhoneApp(a.id);
                        setTick((t) => t + 1);
                      }}
                      className="group relative flex flex-col items-center gap-1 rounded-xl p-1 transition hover:bg-white/10"
                    >
                      <div
                        className={`relative flex h-14 w-14 items-center justify-center rounded-[15px] border ${a.border} ${a.tileBg} shadow-[0_6px_14px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.5)] transition group-hover:scale-105`}
                      >
                        <IFruitAppGlyph id={a.id} />
                        {a.badge ? (
                          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-white/60 bg-red-600 px-1 text-[10px] font-black text-white shadow">
                            {a.badge}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[10px] font-bold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {a.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact iFruit Career Status Strip */}
              <div className="rounded-xl border border-white/15 bg-[#08101c]/95 px-3 py-2 text-[10px] text-white/75">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Story Jobs</span>
                  <span className="font-extrabold text-emerald-300">
                    {hud.completedMissions.length} / {MISSIONS.length}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between">
                  <span className="font-semibold">Side Quests</span>
                  <span className="font-extrabold text-indigo-300">
                    {hud.sideQuests.completedIds.length} / {hud.sideQuests.totalCount}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between">
                  <span className="font-semibold">Random Events</span>
                  <span className="font-extrabold text-amber-300">
                    {hud.randomEventsDone} / {hud.randomEventsTotal}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between">
                  <span className="font-semibold">DLSS 5 Sim</span>
                  <span className="font-extrabold text-sky-300">
                    {DLSS_PRESETS[hud.dlssMode].shortLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ---------------- MESSAGES ---------------- */}
          {app === 'messages' && (
            <div className="flex h-full flex-col">
              {/* Contact tabs */}
              <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-[#0a101b] px-2.5 py-2">
                {phone.contacts.map((c) => {
                  const selected = c.id === activeContact.id;
                  const unread = phone.unreadByContact[c.id] || 0;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        game.selectPhoneContact(c.id);
                        setTick((t) => t + 1);
                      }}
                      className={`relative shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                        selected
                          ? 'border-emerald-400 bg-emerald-600/30 text-white'
                          : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      {c.name.split(' ')[0]}
                      {unread > 0 && (
                        <span className="ml-1 inline-block h-2 w-2 rounded-full bg-red-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Thread messages */}
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                <div className="text-center text-[10px] font-semibold uppercase tracking-widest text-white/45">
                  {activeContact.name} · {activeContact.role}
                </div>
                {activeThread.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'player' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                        m.sender === 'player'
                          ? 'rounded-br-sm bg-[#1d8cf8] text-white'
                          : 'rounded-bl-sm bg-[#1f293a] text-white/95'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="mt-0.5 text-[9px] text-white/45">{m.timestamp}</span>
                  </div>
                ))}
                <div ref={msgEndRef} />
              </div>

              {/* Quick replies */}
              <div className="flex gap-1.5 overflow-x-auto border-t border-white/10 bg-[#0b101a] px-2.5 py-1.5">
                {activeContact.quickTexts.map((qt) => (
                  <button
                    key={qt}
                    type="button"
                    onClick={() => handleSendSms(qt)}
                    className="shrink-0 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-medium text-white/85 hover:bg-white/15"
                  >
                    {qt}
                  </button>
                ))}
              </div>

              {/* Compose input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendSms();
                }}
                className="flex items-center gap-1.5 border-t border-white/10 bg-[#080c14] p-2.5"
              >
                <input
                  type="text"
                  aria-label="Message text"
                  value={smsInput}
                  onKeyDown={stopKeys}
                  onChange={(e) => setSmsInput(e.target.value)}
                  placeholder={`Text ${activeContact.name.split(' ')[0]}...`}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  Send
                </button>
              </form>
            </div>
          )}

          {/* ---------------- CONTACTS ---------------- */}
          {app === 'contacts' && (
            <div className="divide-y divide-white/10 p-2">
              {phone.contacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 px-2 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white shadow"
                      style={{ background: c.avatarColor }}
                    >
                      {c.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{c.name}</div>
                      <div className="truncate text-[10px] text-white/55">
                        {c.role} · {c.phoneNumber}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      aria-label={`Call ${c.name}`}
                      onClick={() => {
                        game.callPhoneContact(c.id);
                        setTick((t) => t + 1);
                      }}
                      className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-500"
                    >
                      Call
                    </button>
                    <button
                      type="button"
                      aria-label={`Text ${c.name}`}
                      onClick={() => {
                        game.selectPhoneContact(c.id);
                        game.setPhoneApp('messages');
                        setTick((t) => t + 1);
                      }}
                      className="rounded bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 hover:bg-white/20"
                    >
                      Text
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ---------------- SNAPMATIC CAMERA ---------------- */}
          {app === 'camera' && (
            <div className="flex h-full flex-col justify-between p-3">
              <div>
                <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-lg border border-white/20 bg-black">
                  {capturedUrl ? (
                    <img
                      src={capturedUrl}
                      alt="Captured San Nova snapshot"
                      className="h-full w-full object-cover"
                      style={{ filter: FILTER_CSS[photoFilter] }}
                    />
                  ) : (
                    <div className="px-4 text-center">
                      <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
                        SNAPMATIC 12MP
                      </div>
                      <p className="mt-1 text-[11px] text-white/65">
                        Tap Snap Photo to capture your live San Nova view and post to SnapNova.
                      </p>
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/90">
                    {hud.district}
                  </div>
                </div>

                {/* Filter Picker */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {FILTER_LABELS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPhotoFilter(f.id)}
                      className={`rounded border px-2 py-1 text-[10px] font-bold transition ${
                        photoFilter === f.id
                          ? 'border-amber-400 bg-amber-400 text-black'
                          : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5">
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/60">
                    SnapNova Caption
                  </label>
                  <input
                    type="text"
                    aria-label="Photo caption"
                    value={photoCaption}
                    onKeyDown={stopKeys}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Write a caption..."
                    className="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-pink-400 focus:outline-none"
                  />
                </div>

                {statusNote && (
                  <div className="mt-2 text-[11px] font-medium text-emerald-300">{statusNote}</div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSnap}
                  className="rounded-lg bg-amber-400 py-2 text-xs font-extrabold text-black hover:bg-amber-300"
                >
                  {capturedUrl ? 'Retake Photo' : 'Snap Photo'}
                </button>
                <button
                  type="button"
                  onClick={handlePostPhoto}
                  className="rounded-lg bg-pink-600 py-2 text-xs font-extrabold text-white hover:bg-pink-500"
                >
                  Post Online
                </button>
              </div>
            </div>
          )}

          {/* ---------------- SNAPNOVA FEED ---------------- */}
          {app === 'snapnova' && (
            <div className="space-y-3 p-3">
              {phone.posts.map((post) => (
                <article
                  key={post.id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#121928]"
                >
                  <div className="flex items-center justify-between px-3 py-2">
                    <div>
                      <div className="text-xs font-bold text-white">{post.author}</div>
                      <div className="text-[10px] text-white/55">
                        {post.handle} · {post.location}
                      </div>
                    </div>
                    <span className="text-[10px] text-white/45">{post.timestamp}</span>
                  </div>

                  {post.imageDataUrl ? (
                    <img
                      src={post.imageDataUrl}
                      alt={post.caption}
                      className="h-36 w-full object-cover"
                      style={{ filter: FILTER_CSS[post.filter] }}
                    />
                  ) : (
                    <div
                      className="flex h-28 w-full items-end p-3"
                      style={{ background: post.accentGradient }}
                    >
                      <span className="rounded bg-black/55 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">
                        {post.location}
                      </span>
                    </div>
                  )}

                  <div className="p-3">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          game.likeSnapNovaPost(post.id);
                          setTick((t) => t + 1);
                        }}
                        className={`rounded-md px-2 py-0.5 text-xs font-bold transition ${
                          post.likedByPlayer
                            ? 'bg-pink-600 text-white'
                            : 'bg-white/10 text-white/80 hover:bg-white/20'
                        }`}
                      >
                        ♥ {post.likes}
                      </button>
                      {post.filter !== 'none' && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white/65">
                          {post.filter}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-snug text-white/95">{post.caption}</p>
                    {post.comments.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
                        {post.comments.map((cm, idx) => (
                          <div key={idx} className="text-[10px] leading-snug text-white/75">
                            <span className="mr-1 font-bold text-sky-300">{cm.author}</span>
                            {cm.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* ---------------- NOVABANK MOBILE (GTA MAZE BANK STYLE) ---------------- */}
          {app === 'bank' && (
            <div className="space-y-3 bg-[#f3f4f6] p-3 text-zinc-900 min-h-full">
              <div className="rounded-lg border-t-4 border-[#b91c26] bg-white p-3 shadow-sm">
                <div className="text-[9px] font-black uppercase tracking-[0.22em] text-[#b91c26]">
                  NOVABANK · INVEST IN SAN NOVA
                </div>
                <div className="gta-font mt-0.5 text-3xl text-zinc-900">
                  ${hud.bankBalance.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-zinc-600">
                  Cash on Hand: <b className="text-emerald-700">${hud.money.toLocaleString()}</b>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-zinc-600">
                  Deposit Cash
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      game.bankDeposit(100);
                      setTick((t) => t + 1);
                    }}
                    className="rounded bg-[#b91c26] py-1.5 text-xs font-extrabold text-white hover:bg-[#991b1b]"
                  >
                    +$100
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      game.bankDeposit(500);
                      setTick((t) => t + 1);
                    }}
                    className="rounded bg-[#b91c26] py-1.5 text-xs font-extrabold text-white hover:bg-[#991b1b]"
                  >
                    +$500
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      game.bankDeposit(hud.money);
                      setTick((t) => t + 1);
                    }}
                    className="rounded bg-zinc-900 py-1.5 text-xs font-extrabold text-white hover:bg-zinc-800"
                  >
                    ALL CASH
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-zinc-600">
                  Withdraw Cash
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      game.bankWithdraw(100);
                      setTick((t) => t + 1);
                    }}
                    className="rounded border border-zinc-300 bg-white py-1.5 text-xs font-extrabold text-zinc-900 hover:bg-zinc-100"
                  >
                    -$100 Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      game.bankWithdraw(500);
                      setTick((t) => t + 1);
                    }}
                    className="rounded border border-zinc-300 bg-white py-1.5 text-xs font-extrabold text-zinc-900 hover:bg-zinc-100"
                  >
                    -$500 Cash
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-zinc-600">
                  Transaction Log
                </div>
                <div className="space-y-1">
                  {banking.transactions.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 truncate">
                        <div className="truncate font-bold text-zinc-800">{tx.label}</div>
                        <div className="font-mono text-[9px] text-zinc-500">{tx.timestamp}</div>
                      </div>
                      <span
                        className={`ml-2 shrink-0 font-mono font-extrabold ${
                          tx.amount >= 0 ? 'text-emerald-700' : 'text-[#b91c26]'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : '-'}${Math.abs(tx.amount).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ---------------- CONTRACTS / MISSIONS ---------------- */}
          {app === 'missions' && (
            <div className="space-y-2.5 p-3">
              {hud.mission && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      ACTIVE CONTRACT
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        game.cancelActiveMission();
                        setTick((t) => t + 1);
                      }}
                      className="rounded bg-red-600/90 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-red-500"
                    >
                      Abort
                    </button>
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold text-white">{hud.mission.title}</div>
                  <div className="text-[11px] text-white/80">{hud.mission.objective}</div>
                </div>
              )}

              <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-widest text-white/55">
                <span>{MISSIONS.length} San Nova Jobs</span>
                <span className="text-emerald-300">{hud.completedMissions.length} Completed</span>
              </div>

              {MISSIONS.map((m, idx) => {
                const done = hud.completedMissions.includes(m.id);
                const isActive = hud.mission?.title === m.title;
                return (
                  <div
                    key={m.id}
                    data-mission-card={m.id}
                    className={`rounded-xl border p-2.5 transition ${
                      isActive
                        ? 'border-amber-400 bg-amber-500/15'
                        : done
                          ? 'border-emerald-500/35 bg-emerald-950/25'
                          : 'border-white/10 bg-[#121928]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-black text-white/45">#{idx + 1}</span>
                          <span className="truncate text-xs font-extrabold text-white">{m.title}</span>
                          {done && (
                            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-black">
                              DONE
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                          {m.category} · {m.district} · {m.giver.name}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-emerald-600/25 px-2 py-0.5 text-[11px] font-black text-emerald-300">
                        ${m.reward.toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-white/75">{m.summary}</p>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        data-start-mission={m.id}
                        onClick={() => {
                          game.launchMissionById(m.id);
                        }}
                        className={`rounded-lg px-3 py-1 text-[11px] font-extrabold transition ${
                          isActive
                            ? 'bg-white/15 text-white/75'
                            : 'bg-amber-400 text-black hover:bg-amber-300'
                        }`}
                      >
                        {isActive ? 'Restart' : done ? 'Replay' : 'Start Contract'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ---------------- SIDE QUESTS ---------------- */}
          {app === 'quests' && (
            <div className="space-y-2.5 p-3" data-testid="phone-side-quests">
              {hud.sideQuests.active && (
                <div className="rounded-xl border border-sky-400/60 bg-sky-500/15 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      TRACKING · {hud.sideQuests.active.category}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        game.cancelSideQuest();
                        setTick((t) => t + 1);
                      }}
                      className="rounded bg-red-600/90 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-red-500"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold text-white">{hud.sideQuests.active.title}</div>
                  <div className="text-[11px] text-white/80">{hud.sideQuests.active.objectiveText}</div>
                  {hud.sideQuests.active.requiredCount > 1 && (
                    <div className="mt-1.5 text-[10px] font-bold text-sky-300">
                      Progress: {hud.sideQuests.active.progress} / {hud.sideQuests.active.requiredCount}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-widest text-white/55">
                <span>{SIDE_QUESTS.length} San Nova Side Quests</span>
                <span className="text-emerald-300">{hud.sideQuests.completedIds.length} Done</span>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['all', 'casino', 'dealership', 'marksman', 'vigilante', 'courier', 'motorsport', 'rescue'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setQuestCat(cat)}
                    className={`rounded px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider transition ${
                      questCat === cat
                        ? 'bg-indigo-500 text-white'
                        : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {SIDE_QUESTS.filter((q) => questCat === 'all' || q.category === questCat).map((q) => {
                const done = hud.sideQuests.completedIds.includes(q.id);
                const isActive = hud.sideQuests.active?.id === q.id;
                return (
                  <div
                    key={q.id}
                    data-sidequest-card={q.id}
                    className={`rounded-xl border p-2.5 transition ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/15'
                        : done
                          ? 'border-emerald-500/35 bg-emerald-950/25'
                          : 'border-white/10 bg-[#121928]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-white">{q.title}</span>
                          {done && (
                            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-black">
                              DONE
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                          {q.category} · {q.district} · {q.giver}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-emerald-600/25 px-2 py-0.5 text-[11px] font-black text-emerald-300">
                        ${q.reward.toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-white/75">{q.summary}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-semibold text-sky-200/85">{q.objectiveText}</span>
                      <button
                        type="button"
                        data-accept-sidequest={q.id}
                        onClick={() => {
                          game.acceptSideQuest(q.id);
                          setTick((t) => t + 1);
                        }}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                          isActive
                            ? 'bg-sky-400 text-black'
                            : 'bg-indigo-500 text-white hover:bg-indigo-400'
                        }`}
                      >
                        {isActive ? 'Tracking' : done ? 'Replay' : 'Accept'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ---------------- SETTINGS (QUALITY, SIMULATED DLSS 5, CAMERA & WORLD) ---------------- */}
          {app === 'settings' && (
            <div className="space-y-2.5 p-3">
              {/* Graphics Quality */}
              <div className="rounded-xl border border-amber-400/25 bg-[#121a2a] p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  <span>Graphics Quality</span>
                  <span className="text-white">{hud.qualityName.toUpperCase()}</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {QUALITY_TIERS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleQualityChange(q)}
                      className={`rounded py-1 text-[10px] font-black uppercase transition ${
                        hud.qualityName === q
                          ? q === 'ultra'
                            ? 'bg-amber-400 text-black'
                            : 'bg-sky-400 text-black'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {q === 'medium' ? 'MED' : q.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Simulated DLSS 5 (Non-AI) */}
              <div className="rounded-xl border border-emerald-400/25 bg-[#101c24] p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                  <span>Simulated DLSS 5</span>
                  <span className="font-mono text-white">{Math.round(hud.dlssScale * 100)}% Scale</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {DLSS_ORDER.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleDlssChange(m)}
                      className={`rounded py-1 text-[9px] font-black uppercase transition ${
                        hud.dlssMode === m
                          ? 'bg-emerald-400 text-black'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {DLSS_PRESETS[m].shortLabel}
                    </button>
                  ))}
                </div>
                {hud.dlssMode !== 'off' && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-white/70">
                      <span>CAS Edge Sharpness</span>
                      <span className="text-emerald-300">{Math.round(hud.dlssSharpness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="DLSS 5 Sharpness"
                      min={0}
                      max={1}
                      step={0.05}
                      value={hud.dlssSharpness}
                      onChange={(e) => handleDlssSharpness(+e.target.value)}
                      className="mt-0.5 w-full accent-emerald-400"
                    />
                  </div>
                )}
              </div>

              {/* Camera Quick Controls */}
              <div className="rounded-xl border border-sky-400/25 bg-[#101829] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                  <span>Camera</span>
                  <span className="text-white/80">FOV {cam.fov}°</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['third_person', '3RD'],
                    ['close_cinematic', 'CLOSE'],
                    ['hood_first_person', '1ST'],
                  ] as [CameraViewMode, string][]).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        game.setCameraSettings({ viewMode: mode });
                        setTick((t) => t + 1);
                      }}
                      className={`rounded py-1 text-[9px] font-black uppercase ${
                        cam.viewMode === mode ? 'bg-sky-400 text-black' : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    [-1, 'LEFT'],
                    [0, 'CENTER'],
                    [1, 'RIGHT'],
                  ] as [-1 | 0 | 1, string][]).map(([side, lbl]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        game.setCameraSettings({ shoulderSide: side });
                        setTick((t) => t + 1);
                      }}
                      className={`rounded py-1 text-[9px] font-bold uppercase ${
                        cam.shoulderSide === side ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  aria-label="Camera Field of View"
                  min={50}
                  max={95}
                  step={1}
                  value={cam.fov}
                  onChange={(e) => {
                    game.setCameraSettings({ fov: +e.target.value });
                    setTick((t) => t + 1);
                  }}
                  className="w-full accent-sky-400"
                />
              </div>

              {/* World & Render Toggles */}
              {[
                {
                  label: 'Ray-Traced RTX',
                  sub: 'SSR reflections, AO & sun contact shadows',
                  on: hud.rtxEnabled,
                  toggle: onToggleRtx,
                  beta: false,
                },
                {
                  label: 'Handcrafted .GLB Models',
                  sub: `${hud.glbLoaded}/${hud.glbTotal} loaded · ${hud.glbFailed} failed`,
                  on: hud.hdGlbMode,
                  toggle: onToggleGlb,
                  beta: false,
                },
                {
                  label: 'PBR Microtextures',
                  sub: 'Surface normal & roughness maps',
                  on: hud.microtexturesEnabled,
                  toggle: onToggleMicro,
                  beta: false,
                },
                {
                  label: 'Gemini AI NPCs',
                  sub: 'Nearby NPCs think, react & talk via Gemini',
                  on: hud.geminiNpcsEnabled,
                  toggle: onToggleGeminiNpcs,
                  beta: false,
                },
                {
                  label: 'Body-Logic NPCs',
                  sub: 'Drives NPC joints via real-time IK physics',
                  on: hud.experimentalBodyLogic,
                  toggle: onToggleBetaBody,
                  beta: true,
                },
                {
                  label: 'Realistic Gore & Blood',
                  sub: 'Kinetic impact scaling',
                  on: hud.goreEnabled,
                  toggle: onToggleGore,
                  beta: false,
                },
                {
                  label: 'NPC Voices',
                  sub: 'Ambient speech & dialogue',
                  on: hud.voicesEnabled,
                  toggle: onToggleVoices,
                  beta: false,
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.toggle}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:bg-white/10"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <span>{item.label}</span>
                      {item.beta && (
                        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-black">
                          BETA
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-white/55">{item.sub}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black ${
                      item.on ? 'bg-emerald-500 text-black' : 'bg-white/15 text-white/70'
                    }`}
                  >
                    {item.on ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}

              <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
                <div>
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                    <span>Car Steering Sensitivity</span>
                    <span className="text-amber-300">{hud.carSensitivity.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Car Steering Sensitivity"
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    value={hud.carSensitivity}
                    onChange={(e) => {
                      game.setCarSensitivity(+e.target.value);
                      setTick((t) => t + 1);
                    }}
                    className="mt-1 w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                    <span>PBR Microtexture Fidelity</span>
                    <span className="text-sky-300">{Math.round(hud.microFidelity * 100)}% ({hud.microResolution}px)</span>
                  </div>
                  <input
                    type="range"
                    aria-label="PBR Microtexture Fidelity"
                    min={0.25}
                    max={2.0}
                    step={0.05}
                    value={hud.microFidelity}
                    onChange={(e) => {
                      game.setMicroFidelity(+e.target.value);
                      setTick((t) => t + 1);
                    }}
                    className="mt-1 w-full accent-sky-400"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
                    <span>Motion Blur ({Math.round(hud.motionBlurIntensity * 100)}%)</span>
                    <button
                      type="button"
                      onClick={() => {
                        game.setMotionBlurEnabled(!hud.motionBlurEnabled);
                        setTick((t) => t + 1);
                      }}
                      className={`rounded px-2 py-0.5 text-[10px] font-black ${
                        hud.motionBlurEnabled ? 'bg-emerald-500 text-black' : 'bg-white/15 text-white/70'
                      }`}
                    >
                      {hud.motionBlurEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <input
                    type="range"
                    aria-label="Motion Blur Intensity"
                    min={0}
                    max={1}
                    step={0.05}
                    value={hud.motionBlurIntensity}
                    onChange={(e) => {
                      game.setMotionBlurIntensity(+e.target.value);
                      setTick((t) => t + 1);
                    }}
                    className="mt-1 w-full accent-fuchsia-400"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Classic GTA V iFruit Bottom Hardware Navigation Strip */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#090c12] px-6 py-2">
          <button
            type="button"
            aria-label="Phone Back"
            onClick={() => {
              if (app !== 'home') {
                game.setPhoneApp('home');
                setTick((t) => t + 1);
              } else {
                game.togglePhone(false);
              }
            }}
            className="rounded px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:bg-white/10 hover:text-white"
          >
            ‹ Back
          </button>
          <button
            type="button"
            aria-label="Phone Home"
            onClick={() => {
              game.setPhoneApp('home');
              setTick((t) => t + 1);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-[#151a24] text-white/75 transition hover:border-white/70 hover:text-white"
          >
            <span className="block h-2.5 w-2.5 rounded-[3px] border border-current" />
          </button>
          <button
            type="button"
            aria-label="Put Away Phone"
            onClick={() => game.togglePhone(false)}
            className="rounded px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:bg-white/10 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </aside>
  );
}
