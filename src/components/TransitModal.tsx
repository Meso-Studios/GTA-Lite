import React, { useState } from 'react';
import type { Game, HudState } from '../game/Game';
import {
  AIRPORT_FLIGHTS,
  AIRPORT_TICKET_DESK,
  BUS_ROUTES,
  BUS_STOPS,
  TOUR_BOAT_PIERS,
  TOUR_BOAT_ROUTES,
  TRAIN_LINES,
  TRAIN_STATIONS,
  type TransitMode,
} from '../game/transitSystem';
import { BUS_HQ_POS, EXTRA_CITIES } from '../game/config';

interface TransitModalProps {
  game: Game;
  hud: HudState;
}

const TABS: { id: TransitMode; label: string; priceTag: string }[] = [
  { id: 'bus', label: 'Bus Routes', priceTag: '$4–$8' },
  { id: 'train', label: 'Train Lines', priceTag: '$14–$26' },
  { id: 'flight', label: 'Airport Flights', priceTag: '$95–$215' },
  { id: 'boat', label: 'Tour Boats', priceTag: '$35–$45' },
];

export const TransitModal: React.FC<TransitModalProps> = ({ game, hud }) => {
  const initialMode: TransitMode = hud.transitModal?.mode ?? 'bus';
  const [tab, setTab] = useState<TransitMode>(initialMode);
  const [payMethod, setPayMethod] = useState<'auto' | 'cash' | 'card'>('auto');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSetGps = (x: number, z: number, label: string) => {
    game.setWaypointWorld(x, z, label);
    setNotice({ ok: true, text: `GPS route locked to ${label}.` });
  };

  return (
    <div
      data-testid="transit-modal"
      role="dialog"
      aria-modal="true"
      aria-label="GTA STIX Public Transit and Ticketing"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 select-none"
      onClick={() => game.closeTransitModal()}
    >
      <div
        className="flex max-h-[90vh] w-[min(920px,96vw)] flex-col overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#0b121c] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0f1a28] px-6 py-4">
          <div>
            <div className="text-[11px] font-black uppercase tracking-[0.26em] text-emerald-400">
              GTA STIX METROPOLITAN TRANSIT AUTHORITY
            </div>
            <h2 className="mt-0.5 text-2xl font-black tracking-tight text-white">
              {hud.transitModal?.hubName || 'GTA STIX Transit & Ticket Terminal'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-white/10 bg-[#09101a] px-3 py-1.5 text-right tabular-nums">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cash / Debit Card</div>
              <div className="text-sm font-black">
                <span className="text-emerald-400">${hud.money.toLocaleString()}</span>
                <span className="mx-1.5 text-slate-600">/</span>
                <span className="text-sky-300">${hud.bankBalance.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex rounded-lg border border-white/15 bg-[#09101a] p-0.5 text-[11px] font-bold">
              {(['auto', 'cash', 'card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-md px-2.5 py-1 uppercase transition ${
                    payMethod === m ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Close Transit Terminal"
              onClick={() => game.closeTransitModal()}
              className="rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/15"
            >
              Close
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#0d1622] px-6 py-3 sm:grid-cols-4" role="tablist">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`transit-tab-${t.id}`}
                onClick={() => { setTab(t.id); setNotice(null); }}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/18 text-white'
                    : 'border-white/10 bg-[#0a1019] text-slate-300 hover:border-white/25 hover:bg-white/5'
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wider">{t.label}</span>
                <span className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums">{t.priceTag}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            className={`border-b px-6 py-2 text-xs font-bold ${
              notice.ok
                ? 'border-emerald-500/30 bg-emerald-950/70 text-emerald-200'
                : 'border-red-500/30 bg-red-950/70 text-red-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 1. BUSES */}
          {tab === 'bus' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-[#0f2222] px-4 py-3">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-300">
                    CENTRAL DISPATCH LANDMARK
                  </div>
                  <div className="text-base font-black text-white">GTA STIX Bus Headquarters (Green-Dome Glass Complex)</div>
                  <div className="text-xs text-slate-300">
                    Downtown Transit Plaza · All 3 city & regional bus routes depart from the 4-bay glass boarding apron.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetGps(BUS_HQ_POS.x, BUS_HQ_POS.z - 50, 'GTA STIX Bus HQ (Green Dome)')}
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Set GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = game.purchaseAndUseBus('route_101', 'bus_hq', false, payMethod);
                      setNotice({ ok: res.ok, text: res.message });
                    }}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-400 tabular-nums"
                  >
                    Go to Bus HQ ($4)
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
                  LIVE ANIMATED BUS ROUTES
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {BUS_ROUTES.map((route) => (
                    <div key={route.id} className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#101826] p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="rounded px-2 py-0.5 text-[11px] font-black uppercase text-slate-950"
                            style={{ backgroundColor: route.color }}
                          >
                            BUS {route.code}
                          </span>
                          <span className="font-mono text-base font-black text-emerald-300 tabular-nums">${route.fare}</span>
                        </div>
                        <div className="mt-2 text-sm font-black text-white">{route.name}</div>
                        <div className="mt-1 text-xs text-slate-400">
                          {route.busCount} active coaches · Continuous street & highway loop
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = game.purchaseAndUseBus(route.id, 'bus_hq', true, payMethod);
                          setNotice({ ok: res.ok, text: res.message });
                        }}
                        className="mt-4 w-full rounded-lg bg-emerald-500 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-emerald-400 tabular-nums"
                      >
                        Ride Live Bus · ${route.fare}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
                  EXPRESS TICKETS TO ALL 12 BUS STOPS (3 CITIES & 4 SMALL TOWNS)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {BUS_STOPS.map((stop) => {
                    const routeCode = stop.routes[0] ?? '101';
                    const route = BUS_ROUTES.find((r) => r.code === routeCode) ?? BUS_ROUTES[0];
                    return (
                      <div
                        key={stop.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0e1623] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-white">{stop.name}</div>
                          <div className="truncate text-[11px] text-slate-400">
                            {stop.district} · Route {stop.routes.join('/')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const res = game.purchaseAndUseBus(route.id, stop.id, false, payMethod);
                            setNotice({ ok: res.ok, text: res.message });
                          }}
                          className="shrink-0 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-xs font-black text-emerald-200 hover:bg-emerald-500 hover:text-slate-950 tabular-nums"
                        >
                          ${route.fare}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* 2. TRAINS */}
          {tab === 'train' && (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {TRAIN_LINES.map((line) => (
                  <div key={line.id} className="rounded-xl border border-white/12 bg-[#101826] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded px-2.5 py-0.5 text-[11px] font-black uppercase text-white"
                        style={{ backgroundColor: line.color }}
                      >
                        {line.code}
                      </span>
                      <span className="font-mono text-sm font-black text-sky-300 tabular-nums">
                        ${line.baseFare} Metro / ${line.regionalFare} Regional
                      </span>
                    </div>
                    <div className="mt-2 text-base font-black text-white">{line.name}</div>
                    <div className="mt-1 text-xs text-slate-400">
                      Elevated 4-car articulated SkyTrain viaduct · {line.trainCount} live trains cruising at {Math.round(line.speed * 2.237)} mph
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const firstSt = TRAIN_STATIONS.find((s) => s.lineId === line.id) ?? TRAIN_STATIONS[0];
                        const res = game.purchaseAndUseTrain(line.id, firstSt.id, true, payMethod);
                        setNotice({ ok: res.ok, text: res.message });
                      }}
                      className="mt-3.5 w-full rounded-lg bg-sky-500 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-400 tabular-nums"
                    >
                      Board Live Regional Train · ${line.baseFare}
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-2 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
                  REGIONAL RAIL STATIONS & DIRECT TICKETS
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {TRAIN_STATIONS.map((st) => {
                    const line = TRAIN_LINES.find((l) => l.id === st.lineId) ?? TRAIN_LINES[0];
                    const isRegional = st.id !== 'rail_central' && st.id !== 'rail_airport';
                    const fare = isRegional ? line.regionalFare : line.baseFare;
                    return (
                      <div key={st.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0e1623] px-4 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: line.color }} />
                            <div className="truncate text-sm font-black text-white">{st.name}</div>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">{st.city} · {line.code}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSetGps(st.x, st.z, st.name)}
                            className="rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-white/10"
                          >
                            GPS
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = game.purchaseAndUseTrain(line.id, st.id, false, payMethod);
                              setNotice({ ok: res.ok, text: res.message });
                            }}
                            className="rounded-md bg-sky-500 px-3 py-1.5 font-mono text-xs font-black text-slate-950 hover:bg-sky-400 tabular-nums"
                          >
                            Ticket ${fare}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* 3. AIRPORT COMMERCIAL FLIGHTS */}
          {tab === 'flight' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-[#1c170f] px-4 py-3">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                    GTA STIX INTERNATIONAL AIRPORT · DEPARTURES BOARD
                  </div>
                  <div className="text-base font-black text-white">Commercial Airlines & Regional Air Charters</div>
                  <div className="text-xs text-slate-300">
                    Fly direct to Port Stix, Solara City, Nova Keys Resort Island, small-town airfields, or Mount Nova Overlook.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSetGps(AIRPORT_TICKET_DESK.x, AIRPORT_TICKET_DESK.z, 'GTA STIX Intl Airport')}
                  className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25"
                >
                  GPS to Airport
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0d1522]">
                <div className="grid grid-cols-12 border-b border-white/10 bg-[#121e30] px-4 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <div className="col-span-2">Flight / Gate</div>
                  <div className="col-span-4">Destination</div>
                  <div className="col-span-3">Aircraft</div>
                  <div className="col-span-3 text-right">Ticket Price</div>
                </div>
                <div className="divide-y divide-white/8">
                  {AIRPORT_FLIGHTS.map((fl) => (
                    <div key={fl.id} className="grid grid-cols-12 items-center gap-2 px-4 py-3 hover:bg-white/[0.03]">
                      <div className="col-span-2">
                        <div className="font-mono text-sm font-black text-amber-300">{fl.flightNo}</div>
                        <div className="text-[11px] font-bold text-slate-400">Gate {fl.gate}</div>
                      </div>
                      <div className="col-span-4 min-w-0">
                        <div className="truncate text-sm font-black text-white">{fl.destination}</div>
                        <div className="truncate text-xs text-slate-400">{fl.subtitle}</div>
                      </div>
                      <div className="col-span-3">
                        <div className="text-xs font-bold text-slate-200">{fl.aircraft}</div>
                        <div className="text-[11px] text-slate-400">{fl.airline} · {fl.durationLabel}</div>
                      </div>
                      <div className="col-span-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = game.bookAirportFlight(fl.id, payMethod);
                            setNotice({ ok: res.ok, text: res.message });
                          }}
                          className="rounded-lg bg-amber-400 px-3.5 py-2 font-mono text-xs font-black text-slate-950 hover:bg-amber-300 tabular-nums"
                        >
                          Fly · ${fl.price}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 4. COASTAL TOUR BOATS */}
          {tab === 'boat' && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {TOUR_BOAT_ROUTES.map((route) => {
                  const pier = TOUR_BOAT_PIERS.find((p) => p.id === route.pierId) ?? TOUR_BOAT_PIERS[0];
                  return (
                    <div key={route.id} className="flex flex-col justify-between rounded-xl border border-cyan-500/30 bg-[#0d1c26] p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-cyan-400/20 px-2 py-0.5 text-[11px] font-black uppercase text-cyan-300">
                            {route.durationLabel}
                          </span>
                          <span className="font-mono text-lg font-black text-cyan-300 tabular-nums">${route.price}</span>
                        </div>
                        <div className="mt-2 text-base font-black text-white">{route.name}</div>
                        <div className="mt-1 text-xs text-slate-300">{route.subtitle}</div>
                        <div className="mt-2 text-[11px] text-slate-400">
                          Departs: {pier.name} · Double-deck open-air sightseeing vessel
                        </div>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = game.purchaseTourBoatTicket(route.id, true, payMethod);
                            setNotice({ ok: res.ok, text: res.message });
                          }}
                          className="flex-1 rounded-lg bg-cyan-400 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-cyan-300 tabular-nums"
                        >
                          Board Live Tour Boat · ${route.price}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetGps(pier.x, pier.z, pier.name)}
                          className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20"
                        >
                          Pier GPS
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <div className="mb-2 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
                  WATERFRONT TOUR BOAT PIERS & NEW CITIES QUICK GPS
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {TOUR_BOAT_PIERS.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0e1623] px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-white">{p.name}</div>
                        <div className="truncate text-[11px] text-slate-400">{p.district}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = game.purchaseTourBoatTicket(p.routeId, false, payMethod, p.id);
                          setNotice({ ok: res.ok, text: res.message });
                        }}
                        className="shrink-0 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-black text-cyan-200 hover:bg-cyan-400 hover:text-slate-950"
                      >
                        Go to Pier
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quick City GPS:</span>
                {EXTRA_CITIES.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleSetGps(city.cx, city.cz, city.name)}
                    className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/15"
                  >
                    {city.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
