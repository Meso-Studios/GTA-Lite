import { useEffect } from 'react';
import type { Game, HudState } from '../game/Game';

interface Props {
  game: Game;
  hud: HudState;
}

export function ElevatorModal({ game, hud }: Props) {
  const floorInfo = hud.indoorFloor;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        game.closeElevatorPanel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  if (!floorInfo || !hud.indoor) return null;

  const current = floorInfo.current;
  const total = floorInfo.total;
  const floors = floorInfo.floors;
  const isSkyscraper = total >= 12;

  const sections = isSkyscraper
    ? [
        {
          title: 'SKY APARTMENTS, BALCONIES & 750FT PENTHOUSE',
          accent: 'text-amber-300 border-amber-400/30',
          items: floors.filter((f) => f.floor >= 15).reverse(),
        },
        {
          title: 'CORPORATE SUITES & MEETING TOWERS',
          accent: 'text-sky-300 border-sky-400/30',
          items: floors.filter((f) => f.floor >= 9 && f.floor <= 14).reverse(),
        },
        {
          title: 'GRAND LOBBY PLAZA, MALL & CLOTHING STORES',
          accent: 'text-emerald-300 border-emerald-400/30',
          items: floors.filter((f) => f.floor <= 8).reverse(),
        },
      ]
    : [
        {
          title: 'SELECT FLOOR',
          accent: 'text-teal-300 border-teal-400/30',
          items: [...floors].reverse(),
        },
      ];

  const handlePress = (floorNum: number) => {
    game.useIndoorElevator(floorNum);
  };

  return (
    <div
      data-testid="elevator-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) game.closeElevatorPanel();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-amber-400/50 bg-[#12161f] text-white shadow-[0_24px_80px_rgba(0,0,0,0.9)]">
        {/* Brushed Brass & Steel Header + Digital Floor LED */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#1a202c] px-5 py-4">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-300">
              EXPRESS ELEVATOR PANEL · {hud.indoor.toUpperCase()}
            </div>
            <div className="mt-1 flex items-center gap-3">
              <div
                data-testid="elevator-current-readout"
                className="flex h-11 min-w-[64px] items-center justify-center rounded-lg border border-amber-400/60 bg-black px-3 font-mono text-2xl font-black text-amber-300 shadow-inner"
              >
                {current === 1 ? 'L' : `${current}F`}
              </div>
              <div>
                <div className="text-sm font-extrabold text-white">{floorInfo.label}</div>
                <div className="text-[11px] text-white/60">
                  Floor {current} of {total} · Click any illuminated button to ride
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="elevator-close-btn"
            onClick={() => game.closeElevatorPanel()}
            className="cursor-pointer rounded-lg border border-emerald-400/60 bg-emerald-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-black transition hover:bg-emerald-400"
          >
            STEP OUT (ESC)
          </button>
        </div>

        {/* Quick Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0e121a] px-5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="elevator-up-btn"
              disabled={current >= total}
              onClick={() => handlePress(Math.min(total, current + 1))}
              className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ▲ UP 1 FLOOR
            </button>
            <button
              type="button"
              data-testid="elevator-down-btn"
              disabled={current <= 1}
              onClick={() => handlePress(Math.max(1, current - 1))}
              className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ▼ DOWN 1 FLOOR
            </button>
            <button
              type="button"
              data-testid="elevator-lobby-btn"
              onClick={() => handlePress(1)}
              className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
            >
              LOBBY (L)
            </button>
            {floorInfo.hasRealBalcony && (
              <button
                type="button"
                data-testid="elevator-balcony-btn"
                onClick={() => game.goToBuildingBalcony()}
                className="cursor-pointer rounded-lg border border-emerald-400/70 bg-emerald-500/25 px-3 py-1.5 text-xs font-black text-emerald-100 transition hover:bg-emerald-400 hover:text-black"
              >
                REAL BALCONY VIEW
              </button>
            )}
            <button
              type="button"
              data-testid="elevator-rooftop-btn"
              onClick={() => game.goToBuildingRooftop()}
              className="cursor-pointer rounded-lg border border-sky-400/70 bg-sky-500/25 px-3 py-1.5 text-xs font-black text-sky-100 transition hover:bg-sky-400 hover:text-black"
            >
              {isSkyscraper ? '750FT OPEN-AIR ROOFTOP DECK' : 'REAL ROOFTOP DECK'}
            </button>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/50">
            Tip: [ / ] quick step · G toggles panel
          </span>
        </div>

        {/* Illuminated Push-Button Matrix */}
        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-5 py-4">
          {sections.map((sec) => (
            <div key={sec.title}>
              <div className={`mb-2 border-b pb-1 text-[10px] font-black uppercase tracking-[0.22em] ${sec.accent}`}>
                {sec.title}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {sec.items.map((fl) => {
                  const active = fl.floor === current;
                  return (
                    <button
                      key={fl.floor}
                      type="button"
                      data-testid={`elevator-btn-${fl.floor}`}
                      onClick={() => handlePress(fl.floor)}
                      className={`group flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition active:scale-95 ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.45)]'
                          : 'border-white/15 bg-[#1b2230] text-white hover:border-amber-300/70 hover:bg-[#252f42]'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-black ${
                          active
                            ? 'border-black bg-black text-amber-300'
                            : 'border-amber-300/60 bg-black/60 text-amber-200 group-hover:border-amber-300'
                        }`}
                      >
                        {fl.floor === 1 ? 'L' : fl.floor}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11px] font-bold leading-tight">
                        {fl.label.replace(/^(?:\d+F|L|1F\s*Lobby)\s*[·—-]\s*/i, '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
