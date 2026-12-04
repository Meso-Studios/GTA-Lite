import { useEffect, useState } from 'react';
import titleHeroImg from '../assets/images/title_hero_gta_stix_1796386608882.jpg';
import {
  DLSS_ORDER,
  DLSS_PRESETS,
  type DlssMode,
  type QualityTier,
} from '../game/dlssSim';

export interface TitleScreenProps {
  phase: 'title' | 'loading' | 'playing';
  error: string | null;
  quality: QualityTier;
  setQuality: (q: QualityTier) => void;
  dlssMode: DlssMode;
  setDlssMode: (m: DlssMode) => void;
  setDlssSharpness: (s: number) => void;
  mobileMode: boolean;
  setMobileMode: (updater: (v: boolean) => boolean) => void;
  rtxEnabled: boolean;
  setRtxEnabled: (updater: (v: boolean) => boolean) => void;
  hdGlbMode: boolean;
  setHdGlbMode: (updater: (v: boolean) => boolean) => void;
  microtexturesEnabled: boolean;
  setMicrotexturesEnabled: (updater: (v: boolean) => boolean) => void;
  experimentalBodyLogic: boolean;
  setExperimentalBodyLogic: (updater: (v: boolean) => boolean) => void;
  geminiNpcsEnabled: boolean;
  setGeminiNpcsEnabled: (updater: (v: boolean) => boolean) => void;
  controls: [string, string][];
  onStartSolo: () => void;
  onStartOnline: () => void;
}

type DrawerTab = 'none' | 'graphics' | 'controls';

const LOADING_TIPS = [
  'Board regional buses at Green-Dome Bus HQ, ride flat cross-country rail lines, or charter coastal flights from the airport.',
  'Press Y inside high-rise lobbies to ride elevators directly to rooftop helipads and open-air balconies.',
  'Long-range headshots engage cinematic slowdown across every firearm.',
  'Watch your wanted level — SWAT tactical units deploy heavy rifles and armored support at higher heat.',
];

function GtaStixWordmark() {
  return (
    <div className="select-none">
      <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.38em] text-[#e4be7a]/90">
        <span className="h-[2px] w-7 bg-[#e4be7a]" />
        <span>OPEN WORLD EDITION</span>
      </div>
      <svg
        viewBox="0 0 540 132"
        className="mt-2.5 w-[min(440px,82vw)] overflow-visible drop-shadow-[0_12px_28px_rgba(0,0,0,0.82)]"
        role="img"
        aria-label="GTA STIX"
      >
        <defs>
          <linearGradient id="stixTitleMetal" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="56%" stopColor="#ece7dc" />
            <stop offset="100%" stopColor="#c9bca4" />
          </linearGradient>
          <linearGradient id="stixGoldRule" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f3c46b" />
            <stop offset="65%" stopColor="#d99a3c" />
            <stop offset="100%" stopColor="#d99a3c" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Subtle dark architectural backing stroke */}
        <text
          x="2"
          y="88"
          fill="#070a10"
          stroke="#070a10"
          strokeWidth="12"
          strokeLinejoin="round"
          style={{
            fontFamily: "'Impact', 'Arial Black', 'Oswald', sans-serif",
            fontSize: '96px',
            fontWeight: 900,
            letterSpacing: '0.06em',
          }}
        >
          GTA STIX
        </text>
        {/* Primary metallic alabaster letterform */}
        <text
          x="2"
          y="88"
          fill="url(#stixTitleMetal)"
          stroke="#141923"
          strokeWidth="2.5"
          strokeLinejoin="round"
          style={{
            fontFamily: "'Impact', 'Arial Black', 'Oswald', sans-serif",
            fontSize: '96px',
            fontWeight: 900,
            letterSpacing: '0.06em',
          }}
        >
          GTA STIX
        </text>
        {/* Precision coastal gold horizon bar */}
        <rect x="4" y="104" width="388" height="4" fill="url(#stixGoldRule)" />
        {/* Crisp coastal world subtitle integrated into lockup */}
        <text
          x="4"
          y="126"
          fill="#d2dbe6"
          style={{
            fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
            fontSize: '12.5px',
            fontWeight: 600,
            letterSpacing: '0.32em',
          }}
        >
          SAN NOVA · PORT STIX · SOLARA CITY
        </text>
      </svg>
    </div>
  );
}

interface SettingToggleRowProps {
  label: string;
  desc: string;
  active: boolean;
  dataAttr: Record<string, string>;
  onToggle: () => void;
}

function SettingToggleRow({ label, desc, active, dataAttr, onToggle }: SettingToggleRowProps) {
  return (
    <button
      type="button"
      {...dataAttr}
      onClick={onToggle}
      className="group flex w-full items-center justify-between gap-4 border-b border-white/10 py-3 text-left transition hover:bg-white/[0.04] px-2 cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-white/95">{label}</div>
        <div className="mt-0.5 text-[11px] text-white/55">{desc}</div>
      </div>
      <span
        className={`shrink-0 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] transition ${
          active
            ? 'bg-[#e6b35a] text-[#090c12]'
            : 'border border-white/20 bg-white/[0.05] text-white/60 group-hover:text-white/90'
        }`}
      >
        {active ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}

export function TitleScreen({
  phase,
  error,
  quality,
  setQuality,
  dlssMode,
  setDlssMode,
  setDlssSharpness,
  mobileMode,
  setMobileMode,
  rtxEnabled,
  setRtxEnabled,
  hdGlbMode,
  setHdGlbMode,
  microtexturesEnabled,
  setMicrotexturesEnabled,
  experimentalBodyLogic,
  setExperimentalBodyLogic,
  geminiNpcsEnabled,
  setGeminiNpcsEnabled,
  controls,
  onStartSolo,
  onStartOnline,
}: TitleScreenProps) {
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [tipIndex, setTipIndex] = useState(0);

  // Rotate loading screen tips smoothly while world compiles
  useEffect(() => {
    if (phase !== 'loading') return;
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [phase]);

  // Allow Enter to start solo directly from the main menu when no drawer is open
  useEffect(() => {
    if (phase !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawer !== 'none') {
        setDrawer('none');
      } else if (e.key === 'Enter' && drawer === 'none') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          e.preventDefault();
          onStartSolo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, drawer, onStartSolo]);

  const graphicsSummary = `${quality.toUpperCase()} · RTX ${rtxEnabled ? 'ON' : 'OFF'} · DLSS ${DLSS_PRESETS[dlssMode].shortLabel.toUpperCase()}`;

  return (
    <div className="absolute inset-0 z-40 overflow-hidden bg-[#070b12] text-white select-none">
      {/* Full-bleed golden-hour official key art backdrop with CSS fallback gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#070b12] via-[#131d2d] to-[#2b2019]">
        {heroLoaded && (
          <img
            src={titleHeroImg}
            alt="GTA STIX Coastal Metropolis Overlook"
            onError={() => setHeroLoaded(false)}
            className="h-full w-full object-cover object-center scale-[1.01]"
          />
        )}
      </div>

      {/* Measured asymmetric cinematic scrim: keeps left menu WCAG AA sharp while preserving full right-side art clarity */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(6,9,15,0.94) 0%, rgba(6,9,15,0.80) 30%, rgba(6,9,15,0.34) 56%, rgba(6,9,15,0.06) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,15,0.42) 0%, rgba(6,9,15,0.0) 22%, rgba(6,9,15,0.0) 76%, rgba(6,9,15,0.88) 100%)',
        }}
      />

      {/* Main Content Grid */}
      <div className="relative z-10 flex h-full w-full flex-col justify-between px-8 py-8 sm:px-14 sm:py-11">
        {/* Top quiet studio/region header bar */}
        <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.26em] text-white/55 uppercase">
          <span>15 MI × 15 MI COASTAL SANDBOX</span>
          <span className="hidden sm:inline text-white/45">SAN NOVA COUNTY · FREE ROAM</span>
        </div>

        {/* Center Main Layout: Left AAA Menu Column + Optional Right Settings/Controls Drawer */}
        <div className="my-auto flex w-full items-center justify-between gap-10">
          {/* Left Column: Title Lockup + Primary Menu */}
          <div className="flex w-full max-w-[460px] flex-col">
            <GtaStixWordmark />

            {phase === 'loading' ? (
              <div className="mt-10 max-w-md">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.26em] text-[#f0c26b]">
                  <span>LOADING SAN NOVA</span>
                  <span className="text-white/60">INITIALIZING WORLD</span>
                </div>
                <div className="mt-3 h-[3px] w-full overflow-hidden bg-white/15">
                  <div
                    className="h-full w-2/3 bg-gradient-to-r from-[#d49635] via-[#f7d282] to-[#d49635] animate-pulse"
                  />
                </div>
                <p className="mt-4 text-xs leading-relaxed text-white/75">
                  {LOADING_TIPS[tipIndex]}
                </p>
              </div>
            ) : (
              <nav aria-label="Main Menu" className="mt-9 flex flex-col gap-2.5">
                {/* 1. Primary Play Solo CTA */}
                <button
                  type="button"
                  data-start="true"
                  onClick={onStartSolo}
                  className="group relative flex w-full max-w-[340px] items-center justify-between overflow-hidden border-l-4 border-[#f7d58b] bg-[#e5b054] px-6 py-4 text-left text-[#090c12] shadow-[0_14px_38px_rgba(0,0,0,0.55)] transition duration-150 hover:bg-[#f1be64] hover:translate-x-1 active:translate-x-0 cursor-pointer"
                >
                  <div>
                    <div className="text-lg font-black uppercase tracking-[0.2em]">PLAY SOLO</div>
                    <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#090c12]/70">
                      Story &amp; Free Roam
                    </div>
                  </div>
                  <span className="text-xl font-black transition-transform duration-150 group-hover:translate-x-1">
                    →
                  </span>
                </button>

                {/* 2. Secondary Play Online CTA */}
                <button
                  type="button"
                  data-start-online="true"
                  onClick={onStartOnline}
                  className="group flex w-full max-w-[340px] items-center justify-between border border-white/15 border-l-4 border-l-white/40 bg-[#0d131f]/88 px-6 py-3.5 text-left text-white transition duration-150 hover:border-white/35 hover:border-l-[#e5b054] hover:bg-[#151e30]/95 hover:translate-x-1 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-extrabold uppercase tracking-[0.2em]">PLAY ONLINE</div>
                    <div className="mt-0.5 text-[11px] tracking-[0.1em] text-white/55">
                      Multiplayer Lobby &amp; Sessions
                    </div>
                  </div>
                  <span className="text-sm text-white/50 transition group-hover:translate-x-1 group-hover:text-white">
                    →
                  </span>
                </button>

                {/* 3. Graphics & Engine Drawer Trigger */}
                <button
                  type="button"
                  data-open-graphics="true"
                  onClick={() => setDrawer((d) => (d === 'graphics' ? 'none' : 'graphics'))}
                  className={`group flex w-full max-w-[340px] items-center justify-between border px-6 py-3 text-left transition duration-150 cursor-pointer ${
                    drawer === 'graphics'
                      ? 'border-[#e5b054]/70 bg-[#151e30]/95 text-[#f6cc7b]'
                      : 'border-white/10 bg-[#0a0f18]/78 text-white/85 hover:border-white/25 hover:bg-[#121a29]/90 hover:text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-[0.2em]">GRAPHICS &amp; ENGINE</div>
                    <div className="mt-0.5 truncate text-[10px] font-medium tracking-[0.14em] text-white/50">
                      {graphicsSummary}
                    </div>
                  </div>
                  <span className="text-xs font-bold tracking-widest text-white/55">
                    {drawer === 'graphics' ? 'CLOSE' : 'CONFIGURE'}
                  </span>
                </button>

                {/* 4. Controls Reference Drawer Trigger */}
                <button
                  type="button"
                  data-open-controls="true"
                  onClick={() => setDrawer((d) => (d === 'controls' ? 'none' : 'controls'))}
                  className={`group flex w-full max-w-[340px] items-center justify-between border px-6 py-3 text-left transition duration-150 cursor-pointer ${
                    drawer === 'controls'
                      ? 'border-[#e5b054]/70 bg-[#151e30]/95 text-[#f6cc7b]'
                      : 'border-white/10 bg-[#0a0f18]/78 text-white/85 hover:border-white/25 hover:bg-[#121a29]/90 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-bold uppercase tracking-[0.2em]">CONTROLS</div>
                  <span className="text-xs font-bold tracking-widest text-white/55">
                    {drawer === 'controls' ? 'CLOSE' : 'VIEW'}
                  </span>
                </button>

                {error && (
                  <div className="mt-2 max-w-[340px] border-l-2 border-red-400 bg-red-950/90 px-4 py-2.5 text-xs text-red-100">
                    Could not start: {error}
                  </div>
                )}
              </nav>
            )}
          </div>

          {/* Right Slide-Over Panel (Only visible when GRAPHICS & ENGINE or CONTROLS is opened) */}
          {phase === 'title' && drawer === 'graphics' && (
            <aside
              aria-label="Graphics and Engine Settings"
              className="hidden sm:flex w-full max-w-[460px] max-h-[72vh] flex-col border border-white/15 bg-[#090d15]/94 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-center justify-between border-b border-white/12 px-6 py-4">
                <div>
                  <div className="text-xs font-black uppercase tracking-[0.24em] text-[#f0c26b]">
                    GRAPHICS &amp; ENGINE
                  </div>
                  <div className="mt-0.5 text-[11px] text-white/55">
                    Preset lighting, SSRT shadows, reconstruction &amp; world modules
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawer('none')}
                  className="px-2.5 py-1 text-xs font-bold uppercase tracking-widest text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  ESC
                </button>
              </div>

              <div className="overflow-y-auto px-6 py-4">
                {/* Quality Tier Selector */}
                <div className="pb-4 border-b border-white/10">
                  <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
                    QUALITY PRESET
                  </div>
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        data-quality-tier={q}
                        onClick={() => setQuality(q)}
                        className={`py-2 text-xs font-extrabold uppercase tracking-[0.14em] transition cursor-pointer ${
                          quality === q
                            ? 'bg-[#e6b35a] text-[#090c12]'
                            : 'border border-white/15 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {/* DLSS 5 Reconstruction Selector */}
                <div className="py-4 border-b border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
                      DLSS 5 RECONSTRUCTION
                    </span>
                    <span className="text-[10px] uppercase tracking-widest text-white/45">
                      {DLSS_PRESETS[dlssMode].label}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    {DLSS_ORDER.map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-title-dlss={m}
                        onClick={() => {
                          setDlssMode(m);
                          setDlssSharpness(DLSS_PRESETS[m].defaultSharpness);
                        }}
                        className={`py-1.5 text-[10px] font-extrabold uppercase tracking-wider transition cursor-pointer ${
                          dlssMode === m
                            ? 'bg-[#e6b35a] text-[#090c12]'
                            : 'border border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {DLSS_PRESETS[m].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Individual Engine Feature Toggles */}
                <div className="mt-1">
                  <SettingToggleRow
                    label="Ray-Traced SSRT & GI"
                    desc="Screen-space contact shadows, micro-GTAO, and dynamic HDR reflections"
                    active={rtxEnabled}
                    dataAttr={{ 'data-title-rtx': 'true' }}
                    onToggle={() => setRtxEnabled((v) => !v)}
                  />
                  <SettingToggleRow
                    label="Handcrafted .GLB Models"
                    desc="Stream high-detail binary 3D landmark, vehicle & character meshes"
                    active={hdGlbMode}
                    dataAttr={{ 'data-title-glb': 'true' }}
                    onToggle={() => setHdGlbMode((v) => !v)}
                  />
                  <SettingToggleRow
                    label="PBR Microtextures"
                    desc="Kiln brick, weathered timber, asphalt aggregate & normal detail maps"
                    active={microtexturesEnabled}
                    dataAttr={{ 'data-title-micro': 'true' }}
                    onToggle={() => setMicrotexturesEnabled((v) => !v)}
                  />
                  <SettingToggleRow
                    label="Mobile Touch Controls"
                    desc="On-screen dual-stick movement, driving & combat HUD layout"
                    active={mobileMode}
                    dataAttr={{ 'data-title-mobile': 'true' }}
                    onToggle={() => setMobileMode((v) => !v)}
                  />
                  <SettingToggleRow
                    label="Body-Logic NPCs (Beta)"
                    desc="Experimental skeletal ragdoll & procedural body reaction physics"
                    active={experimentalBodyLogic}
                    dataAttr={{ 'data-title-beta-body': 'true' }}
                    onToggle={() => setExperimentalBodyLogic((v) => !v)}
                  />
                  <SettingToggleRow
                    label="AI Conversational NPCs"
                    desc="Optional live dialogue mode with street pedestrians (press V)"
                    active={geminiNpcsEnabled}
                    dataAttr={{ 'data-title-gemini-npcs': 'true' }}
                    onToggle={() => setGeminiNpcsEnabled((v) => !v)}
                  />
                </div>
              </div>
            </aside>
          )}

          {phase === 'title' && drawer === 'controls' && (
            <aside
              aria-label="Controls Reference"
              className="hidden sm:flex w-full max-w-[520px] max-h-[72vh] flex-col border border-white/15 bg-[#090d15]/94 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-center justify-between border-b border-white/12 px-6 py-4">
                <div className="text-xs font-black uppercase tracking-[0.24em] text-[#f0c26b]">
                  KEYBINDINGS &amp; CONTROLS
                </div>
                <button
                  type="button"
                  onClick={() => setDrawer('none')}
                  className="px-2.5 py-1 text-xs font-bold uppercase tracking-widest text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  ESC
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 overflow-y-auto px-6 py-5 text-xs">
                {controls.map(([keyLabel, action]) => (
                  <div key={keyLabel} className="flex items-baseline justify-between gap-3 border-b border-white/[0.06] pb-1.5">
                    <span className="shrink-0 font-mono text-[11px] font-bold text-[#f0c26b]">{keyLabel}</span>
                    <span className="truncate text-right text-white/80">{action}</span>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Safe-Margin Flat Control Hint (single inline strip, zero borders/pills) */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-medium tracking-[0.14em] text-white/65">
          <span>WASD Move · Mouse Aim · F Vehicles &amp; Doors · E Transit &amp; Services · Y Elevators · Tab Phone · Esc Pause</span>
          {phase === 'title' && (
            <span className="hidden md:inline uppercase tracking-[0.22em] text-[#e4be7a]/80">
              Press Enter to Play
            </span>
          )}
        </div>
      </div>

      {/* Mobile responsive full-screen drawer fallback for small viewports */}
      {phase === 'title' && drawer !== 'none' && (
        <div className="sm:hidden fixed inset-0 z-50 flex flex-col bg-[#080c14]/98 px-5 py-6">
          <div className="flex items-center justify-between border-b border-white/15 pb-3">
            <span className="text-xs font-black uppercase tracking-[0.24em] text-[#f0c26b]">
              {drawer === 'graphics' ? 'GRAPHICS & ENGINE' : 'CONTROLS'}
            </span>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              className="px-3 py-1 text-xs font-bold uppercase tracking-widest text-white/75"
            >
              DONE
            </button>
          </div>
          <div className="mt-4 flex-1 overflow-y-auto">
            {drawer === 'graphics' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuality(q)}
                      className={`py-2 text-xs font-extrabold uppercase ${
                        quality === q ? 'bg-[#e6b35a] text-black' : 'border border-white/15 text-white/75'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <SettingToggleRow
                  label="Ray-Traced SSRT & GI"
                  desc="Contact shadows & reflections"
                  active={rtxEnabled}
                  dataAttr={{}}
                  onToggle={() => setRtxEnabled((v) => !v)}
                />
                <SettingToggleRow
                  label="Mobile Touch Controls"
                  desc="On-screen touch sticks"
                  active={mobileMode}
                  dataAttr={{}}
                  onToggle={() => setMobileMode((v) => !v)}
                />
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {controls.map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-white/10 pb-1.5">
                    <span className="font-mono font-bold text-[#f0c26b]">{k}</span>
                    <span className="text-white/80">{v}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
