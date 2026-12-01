// Interactive Google Maps-style Zoomable & Pannable 10km x 10km San Nova Explorer (M key)
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MapLayerStyle,
  MapViewportState,
  computeScaleBar,
  createInitialMapViewport,
  panMapByPixels,
  screenToWorld,
  worldToScreen,
  zoomMapAtPoint,
} from '../game/mapViewport';
import { districtNameAt, terrainHeightAt } from '../game/config';
import type { MapPoi, MapPoiCategory } from '../game/minimap';
import type { Game } from '../game/Game';

interface GoogleMapsModalProps {
  game: Game;
  onClose: () => void;
}

const CATEGORIES: { id: MapPoiCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'beaches', label: 'Beaches' },
  { id: 'forests', label: 'Forests & Hills' },
  { id: 'services', label: 'Hospital & Banks' },
  { id: 'entertainment', label: 'Casinos & Cars' },
  { id: 'missions', label: 'Missions' },
];

function formatDist(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const miles = meters / 1609.34;
  return `${miles.toFixed(1)} mi (${(meters / 1000).toFixed(1)} km)`;
}

export const GoogleMapsModal: React.FC<GoogleMapsModalProps> = ({ game, onClose }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [canvasSize, setCanvasSize] = useState({ w: 1200, h: 780 });
  const [viewport, setViewport] = useState<MapViewportState>(() =>
    createInitialMapViewport(game.playerX, game.playerZ, 1.05),
  );
  const [layer, setLayer] = useState<MapLayerStyle>('default');
  const [category, setCategory] = useState<MapPoiCategory>('all');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedPoi, setSelectedPoi] = useState<MapPoi | null>(null);
  const [pinnedPoint, setPinnedPoint] = useState<{ x: number; z: number; name: string; subtitle: string } | null>(
    () => (game.waypoint ? { x: game.waypoint.x, z: game.waypoint.z, name: 'Dropped GPS Pin', subtitle: districtNameAt(game.waypoint.x, game.waypoint.z) } : null),
  );
  const [hoverCoords, setHoverCoords] = useState<{ x: number; z: number } | null>(null);

  // Pointer drag tracking
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });

  const pois = useMemo(() => game.mapR.getMapPois(game), [game]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pois.slice(0, 8);
    return pois
      .filter((p) => p.name.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q) || p.category.includes(q))
      .slice(0, 10);
  }, [pois, query]);

  // Keep canvas sized crisply to container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(320, Math.floor(rect.height));
      setCanvasSize({ w, h });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render map canvas whenever viewport, layer, category, selection, or size changes
  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== canvasSize.w || c.height !== canvasSize.h) {
      c.width = canvasSize.w;
      c.height = canvasSize.h;
    }
    game.mapR.drawGoogleMap(c, game, viewport, layer, pois, selectedPoi?.id ?? null, category);
  }, [canvasSize.h, canvasSize.w, category, game, layer, pois, selectedPoi?.id, viewport]);

  useEffect(() => {
    redraw();
    const id = window.setInterval(redraw, 250);
    return () => window.clearInterval(id);
  }, [redraw, pinnedPoint]);

  // Smooth zoom helper anchored to canvas center or cursor
  const zoomAt = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const ax = cx ?? canvasSize.w * 0.5;
      const ay = cy ?? canvasSize.h * 0.5;
      setViewport((prev) => zoomMapAtPoint(prev, canvasSize.w, canvasSize.h, ax, ay, factor));
    },
    [canvasSize.h, canvasSize.w],
  );

  // Attach native non-passive wheel listener to prevent page scroll & weapon scroll
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = c.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.24 : 1 / 1.24;
      zoomAt(factor, cx, cy);
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    setSearchFocused(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (c) {
      const rect = c.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const [wx, wz] = screenToWorld(viewport, canvasSize.w, canvasSize.h, px, py);
      setHoverCoords({ x: wx, z: wz });
    }
    const dr = dragRef.current;
    if (!dr.active) return;
    const dx = e.clientX - dr.lastX;
    const dy = e.clientY - dr.lastY;
    if (Math.hypot(e.clientX - dr.startX, e.clientY - dr.startY) > 5) {
      dr.moved = true;
    }
    dr.lastX = e.clientX;
    dr.lastY = e.clientY;
    if (dr.moved) {
      setViewport((prev) => panMapByPixels(prev, canvasSize.w, canvasSize.h, dx, dy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const dr = dragRef.current;
    dragRef.current.active = false;
    if (dr.moved) return;

    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Hit-test visible POIs first (18px radius)
    let hitPoi: MapPoi | null = null;
    let bestD = 18;
    for (const poi of pois) {
      if (category !== 'all' && poi.category !== category) continue;
      const [sx, sy] = worldToScreen(viewport, canvasSize.w, canvasSize.h, poi.x, poi.z);
      const dist = Math.hypot(sx - px, sy - py);
      if (dist < bestD) {
        bestD = dist;
        hitPoi = poi;
      }
    }

    if (hitPoi) {
      setSelectedPoi(hitPoi);
      setPinnedPoint({ x: hitPoi.x, z: hitPoi.z, name: hitPoi.name, subtitle: hitPoi.subtitle });
      game.setWaypointWorld(hitPoi.x, hitPoi.z, hitPoi.name);
      return;
    }

    const [wx, wz] = screenToWorld(viewport, canvasSize.w, canvasSize.h, px, py);
    const area = districtNameAt(wx, wz);
    setSelectedPoi(null);
    setPinnedPoint({ x: wx, z: wz, name: area, subtitle: `Dropped Pin · ${Math.round(wx)}m, ${Math.round(wz)}m` });
    game.setWaypointWorld(wx, wz, area);
  };

  const handleSelectSearchPoi = (poi: MapPoi) => {
    setSelectedPoi(poi);
    setPinnedPoint({ x: poi.x, z: poi.z, name: poi.name, subtitle: poi.subtitle });
    setQuery(poi.name);
    setSearchFocused(false);
    setViewport((prev) => createInitialMapViewport(poi.x, poi.z, Math.max(prev.zoom, 3.2)));
    game.setWaypointWorld(poi.x, poi.z, poi.name);
  };

  const handleRecenter = () => {
    setViewport(createInitialMapViewport(game.playerX, game.playerZ, Math.max(viewport.zoom, 2.4)));
  };

  const handleClearPin = () => {
    setSelectedPoi(null);
    setPinnedPoint(null);
    game.clearWaypoint();
  };

  const scaleBar = computeScaleBar(canvasSize.w, canvasSize.h, viewport.zoom, 110);
  const activePinDist = pinnedPoint ? Math.hypot(pinnedPoint.x - game.playerX, pinnedPoint.z - game.playerZ) : 0;
  const activePinElev = pinnedPoint ? Math.max(0, Math.round(terrainHeightAt(pinnedPoint.x, pinnedPoint.z))) : 0;
  const estDriveMin = Math.max(1, Math.round(activePinDist / 650));

  return (
    <div
      data-google-maps-modal="true"
      className="fixed inset-0 z-30 flex flex-col bg-[#a2d3fc] select-none"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Full-Bleed Interactive Map Canvas */}
      <div ref={containerRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => { dragRef.current.active = false; }}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Top-Left Floating Google Maps Search Box + Category Chips */}
        <div className="pointer-events-none absolute top-4 left-4 right-20 z-10 flex flex-col gap-2.5 sm:flex-row sm:items-start">
          {/* Search Input Card */}
          <div className="pointer-events-auto relative w-full max-w-[340px]">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
              <span className="text-base font-bold text-[#1a73e8]" aria-hidden="true">G</span>
              <input
                type="text"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => { setQuery(e.target.value); setSearchFocused(true); }}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Search 15-mi San Nova (airport, military base, Mount Nova, villages)..."
                aria-label="Search San Nova map"
                className="w-full bg-transparent text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); setSearchFocused(false); }}
                  className="rounded px-1.5 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {searchFocused && searchResults.length > 0 && (
              <div className="mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
                {searchResults.map((poi) => {
                  const d = Math.hypot(poi.x - game.playerX, poi.z - game.playerZ);
                  return (
                    <button
                      key={poi.id}
                      type="button"
                      onClick={() => handleSelectSearchPoi(poi)}
                      className="flex w-full items-center gap-3 px-3.5 py-2 text-left transition hover:bg-slate-100"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: poi.color }}
                      >
                        {poi.badge}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-800">{poi.name}</div>
                        <div className="truncate text-xs text-slate-500">{poi.subtitle}</div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-slate-500">{formatDist(d)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Horizontal Category Filter Chips */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-md transition ${
                    active
                      ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Top-Right Close Button */}
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow-lg transition hover:bg-slate-100"
          >
            <span>Close</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-500">M</span>
          </button>
        </div>

        {/* Bottom-Left Google Maps Layer Switcher (Map / Terrain / Satellite) */}
        <div className="absolute bottom-5 left-4 z-10 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {(
            [
              { id: 'default', label: 'Map', swatch: 'bg-[#f2efe9] border-[#a2d3fc]' },
              { id: 'terrain', label: 'Terrain', swatch: 'bg-[#c9ddb8] border-[#7aa86a]' },
              { id: 'satellite', label: 'Satellite', swatch: 'bg-[#1f4d3a] border-[#0f3d61]' },
            ] as const
          ).map((opt) => {
            const active = layer === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-map-layer={opt.id}
                onClick={() => setLayer(opt.id)}
                className={`flex flex-col items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                  active ? 'bg-[#e8f0fe] text-[#1a73e8] ring-2 ring-[#1a73e8]' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className={`h-6 w-10 rounded border-2 ${opt.swatch}`} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Center Selected Place / Dropped Pin Card */}
        {pinnedPoint && (
          <div className="absolute bottom-5 left-1/2 z-10 flex w-[min(420px,calc(100vw-320px))] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xl">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#ea4335]" />
                <div className="truncate text-sm font-bold text-slate-900">{pinnedPoint.name}</div>
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-500">
                {pinnedPoint.subtitle} · {formatDist(activePinDist)} ({estDriveMin} min drive) · Elev {activePinElev}m
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewport(createInitialMapViewport(pinnedPoint.x, pinnedPoint.z, Math.max(viewport.zoom, 3.6)))}
                className="rounded-lg bg-[#1a73e8] px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-[#1557b0]"
              >
                Focus
              </button>
              <button
                type="button"
                onClick={handleClearPin}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Bottom-Right Google Maps Zoom Controls + Recenter + Metric Scale Bar */}
        <div className="absolute right-4 bottom-5 z-10 flex flex-col items-end gap-2.5">
          {/* Recenter on Player GPS */}
          <button
            type="button"
            onClick={handleRecenter}
            title="Center on my location"
            aria-label="Center on my location"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg font-bold text-[#1a73e8] shadow-lg transition hover:bg-slate-50"
          >
            ⌖
          </button>

          {/* Zoom + / - Stack */}
          <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            <button
              type="button"
              data-map-zoom-in="true"
              onClick={() => zoomAt(1.45)}
              disabled={viewport.zoom >= MAP_MAX_ZOOM - 0.01}
              aria-label="Zoom in"
              className="flex h-9 w-10 items-center justify-center border-b border-slate-200 text-lg font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
            >
              +
            </button>
            <div className="flex h-6 w-10 items-center justify-center border-b border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-500">
              {viewport.zoom.toFixed(1)}×
            </div>
            <button
              type="button"
              data-map-zoom-out="true"
              onClick={() => zoomAt(1 / 1.45)}
              disabled={viewport.zoom <= MAP_MIN_ZOOM + 0.01}
              aria-label="Zoom out"
              className="flex h-9 w-10 items-center justify-center text-lg font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
            >
              −
            </button>
          </div>

          {/* Live Metric Scale Bar + Cursor Coordinates */}
          <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-md">
            {hoverCoords && (
              <span className="hidden text-slate-500 sm:inline">
                {districtNameAt(hoverCoords.x, hoverCoords.z)} · {Math.round(hoverCoords.x)}m, {Math.round(hoverCoords.z)}m
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <span>{scaleBar.label}</span>
              <span
                className="inline-block h-2 border-r-2 border-b-2 border-l-2 border-slate-700"
                style={{ width: `${scaleBar.widthPx}px` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
