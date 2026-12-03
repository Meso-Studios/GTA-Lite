// 15 mi x 15 mi (24km x 24km) Minimap, Google Maps-style Zoomable Explorer (Default / Terrain / Satellite),
// and GPS route rendering backed by crisp rugged-coastline offscreen raster layers.
import {
  AIRPORT_RUNWAYS,
  BEACH_ZONES,
  CAMPSITE_ZONE,
  COASTAL_ISLETS,
  DECK,
  EXTRA_CITIES,
  FARM_ZONES,
  FOREST_ZONES,
  HALF,
  HIGHWAY_EXITS,
  HILL_ZONES,
  MILITARY_BASE,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  NB,
  OUTER_HIGHWAYS,
  P,
  RURAL_GAS_STATIONS,
  SUBURBAN_ZONES,
  VILLAGE_ZONES,
  WORLD_HALF,
  beachAt,
  farmAt,
  farmCropFieldAt,
  forestAt,
  isInMilitaryBase,
  isOceanAt,
  nationalParkAt,
  roadLine,
  surfaceAt,
  terrainHeightAt,
} from './config';
import { ATM_LOCATIONS, BANK_BRANCHES } from './bankingSystem';
import { BUS_STOPS, TOUR_BOAT_PIERS, TOUR_BOAT_ROUTES, TRAIN_LINES, TRAIN_STATIONS } from './transitSystem';
import {
  MapLayerStyle,
  MapViewportState,
  pixelsPerMeter,
  worldToScreen,
} from './mapViewport';
import type { CityData } from './city';
import type { Game } from './Game';

const MIN_X = -WORLD_HALF, MIN_Z = -WORLD_HALF, MAX_X = WORLD_HALF, MAX_Z = WORLD_HALF;
const MW = MAX_X - MIN_X; // 10000 x 10000 m
const TEX = 1024; // Crisp fast offscreen raster resolution (1px ≈ 9.76m) + vector overlays at native DPR
const SCALE = TEX / MW;
const SLABS = new Set(['#5b6b4a', '#6c675e', '#4f7a3a', '#5b5d60', '#8a8160', '#55575c']);

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k), g = Math.min(255, ((n >> 8) & 255) * k), b = Math.min(255, (n & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
const toX = (x: number) => (x - MIN_X) * SCALE;
const toZ = (z: number) => (z - MIN_Z) * SCALE;

export type MapPoiCategory =
  | 'all'
  | 'beaches'
  | 'forests'
  | 'services'
  | 'entertainment'
  | 'missions';

export interface MapPoi {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<MapPoiCategory, 'all'>;
  kind: string;
  x: number;
  z: number;
  badge: string;
  color: string;
  minZoom: number;
}

function renderTerrainPixels(
  d: CanvasRenderingContext2D,
  style: MapLayerStyle,
) {
  // Sample terrain at 512x512 (~19.5m/px) and scale cleanly into 1024x1024 for fast smooth coastlines (<25ms!)
  const S = 512;
  const off = document.createElement('canvas');
  off.width = S;
  off.height = S;
  const od = off.getContext('2d')!;
  const img = od.createImageData(S, S);
  const data = img.data;
  const step = MW / S;

  for (let py = 0; py < S; py++) {
    const wz = MIN_Z + (py + 0.5) * step;
    for (let px = 0; px < S; px++) {
      const wx = MIN_X + (px + 0.5) * step;
      const idx = (py * S + px) * 4;
      const ocean = isOceanAt(wx, wz);

      if (ocean) {
        const h = terrainHeightAt(wx, wz);
        const shoal = Math.max(0, Math.min(1, (h + 4.8) / 4.5));
        if (style === 'default') {
          data[idx] = Math.round(162 + shoal * 24);
          data[idx + 1] = Math.round(211 + shoal * 18);
          data[idx + 2] = Math.round(252);
        } else if (style === 'terrain') {
          data[idx] = Math.round(148 + shoal * 30);
          data[idx + 1] = Math.round(199 + shoal * 22);
          data[idx + 2] = Math.round(244);
        } else {
          // Satellite deep navy fading to vibrant turquoise coastal shoals
          data[idx] = Math.round(14 + shoal * 24);
          data[idx + 1] = Math.round(58 + shoal * 88);
          data[idx + 2] = Math.round(96 + shoal * 72);
        }
        data[idx + 3] = 255;
        continue;
      }

      const h = terrainHeightAt(wx, wz);
      const surf = surfaceAt(wx, wz, h);
      const fz = forestAt(wx, wz);
      const bz = beachAt(wx, wz);
      const farm = farmAt(wx, wz);
      const farmPlot = farm ? farmCropFieldAt(wx, wz)?.plot ?? null : null;
      const np = nationalParkAt(wx, wz);
      const inMil = isInMilitaryBase(wx, wz, 0);

      let r = 242, g = 239, b = 233;

      if (style === 'default') {
        if (inMil) {
          r = 216; g = 220; b = 212;
        } else if (h > 215) {
          r = 248; g = 250; b = 254; // Snow-capped Mount Nova summit
        } else if (bz || surf === 'sand' || surf === 'wet_sand') {
          r = bz ? 248 : 244;
          g = bz ? 236 : 228;
          b = bz ? 200 : 194;
        } else if (np?.biome === 'canyon') {
          r = 238; g = 208; b = 182;
        } else if (np?.biome === 'redwood') {
          r = 160; g = 208; b = 162;
        } else if (farmPlot === 'crop') {
          r = farm?.crop === 'wheat' ? 244 : farm?.crop === 'corn' ? 228 : farm?.crop === 'vineyard' ? 208 : 216;
          g = farm?.crop === 'wheat' ? 232 : farm?.crop === 'corn' ? 234 : farm?.crop === 'vineyard' ? 230 : 234;
          b = farm?.crop === 'wheat' ? 186 : farm?.crop === 'corn' ? 188 : farm?.crop === 'vineyard' ? 184 : 186;
        } else if (farmPlot === 'pasture') {
          r = 214; g = 236; b = 198;
        } else if (farmPlot === 'lane' || farmPlot === 'yard') {
          r = 234; g = 224; b = 204;
        } else if (fz) {
          r = fz.biome === 'redwood' ? 168 : 184;
          g = fz.biome === 'redwood' ? 214 : 226;
          b = fz.biome === 'redwood' ? 168 : 182;
        } else if (h > 24) {
          const t = Math.min(1, (h - 24) / 150);
          r = Math.round(234 - t * 28);
          g = Math.round(236 - t * 30);
          b = Math.round(226 - t * 24);
        } else {
          r = 242; g = 240; b = 234;
        }
      } else if (style === 'terrain') {
        const hx = terrainHeightAt(wx + 32, wz) - h;
        const hz = terrainHeightAt(wx, wz + 32) - h;
        const shadeFactor = Math.max(0.74, Math.min(1.18, 1.0 - (hx * 0.018 + hz * 0.018)));
        const contour = h > 8 && Math.abs((h % 20) - 10) < 0.75 ? 0.91 : 1.0;

        if (inMil) {
          r = 204; g = 208; b = 198;
        } else if (h > 215) {
          r = 250; g = 252; b = 255;
        } else if (bz || surf === 'sand' || surf === 'wet_sand') {
          r = 247; g = 235; b = 198;
        } else if (np?.biome === 'canyon') {
          r = 226; g = 186; b = 152;
        } else if (np?.biome === 'redwood') {
          r = 148; g = 198; b = 142;
        } else if (farmPlot === 'crop') {
          r = farm?.crop === 'wheat' ? 232 : 206;
          g = farm?.crop === 'wheat' ? 216 : 224;
          b = 158;
        } else if (farmPlot === 'pasture') {
          r = 198; g = 226; b = 176;
        } else if (fz) {
          r = 162; g = 206; b = 150;
        } else if (h > 60) {
          const t = Math.min(1, (h - 60) / 150);
          r = Math.round(208 + t * 28);
          g = Math.round(202 + t * 28);
          b = Math.round(192 + t * 34);
        } else if (h > 10) {
          const t = Math.min(1, (h - 10) / 50);
          r = Math.round(202 + t * 14);
          g = Math.round(224 - t * 16);
          b = Math.round(186 + t * 8);
        } else {
          r = 226; g = 236; b = 212;
        }
        r = Math.min(255, Math.round(r * shadeFactor * contour));
        g = Math.min(255, Math.round(g * shadeFactor * contour));
        b = Math.min(255, Math.round(b * shadeFactor * contour));
      } else {
        const hx = terrainHeightAt(wx + 30, wz) - h;
        const hz = terrainHeightAt(wx, wz + 30) - h;
        const sh = Math.max(0.74, Math.min(1.18, 1.0 - (hx * 0.02 + hz * 0.02)));
        const grain = ((Math.sin(wx * 0.07 + wz * 0.05) + Math.cos(wx * 0.03 - wz * 0.08)) * 5);
        if (inMil) {
          r = 88; g = 94; b = 82;
        } else if (h > 215) {
          r = 232; g = 238; b = 246;
        } else if (bz || surf === 'sand' || surf === 'wet_sand') {
          r = surf === 'wet_sand' ? 168 : 214;
          g = surf === 'wet_sand' ? 150 : 194;
          b = surf === 'wet_sand' ? 108 : 144;
        } else if (np?.biome === 'canyon') {
          r = 164; g = 98; b = 68;
        } else if (np?.biome === 'redwood') {
          r = 26; g = 68; b = 32;
        } else if (farmPlot === 'crop') {
          const furrow = Math.sin(wz * 0.65) * 9;
          r = (farm?.crop === 'wheat' ? 174 : farm?.crop === 'corn' ? 114 : 96) + furrow;
          g = (farm?.crop === 'wheat' ? 152 : farm?.crop === 'corn' ? 142 : 132) + furrow;
          b = (farm?.crop === 'wheat' ? 76 : 64) + furrow * 0.5;
        } else if (farmPlot === 'pasture') {
          r = 88; g = 136; b = 64;
        } else if (farmPlot === 'lane' || farmPlot === 'yard') {
          r = 152; g = 132; b = 98;
        } else if (fz) {
          r = fz.biome === 'redwood' ? 32 : 38;
          g = fz.biome === 'redwood' ? 74 : 88;
          b = fz.biome === 'redwood' ? 36 : 44;
        } else if (h > 55) {
          const t = Math.min(1, (h - 55) / 145);
          r = Math.round(108 + t * 56);
          g = Math.round(112 + t * 54);
          b = Math.round(104 + t * 58);
        } else {
          r = 82; g = 122; b = 68;
        }
        r = Math.max(0, Math.min(255, Math.round(r * sh + grain)));
        g = Math.max(0, Math.min(255, Math.round(g * sh + grain)));
        b = Math.max(0, Math.min(255, Math.round(b * sh + grain)));
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  od.putImageData(img, 0, 0);
  d.imageSmoothingEnabled = true;
  d.drawImage(off, 0, 0, TEX, TEX);
}

function drawRoadsAndCity(
  d: CanvasRenderingContext2D,
  city: CityData,
  style: MapLayerStyle,
) {
  const isSat = style === 'satellite';

  // Core city blocks, parks & urban footprint
  for (const r of city.mapRects) {
    if (r.c === '#2a2d33') {
      d.fillStyle = isSat ? '#586270' : '#ffffff';
    } else if (r.c === '#4f7a3a') {
      d.fillStyle = isSat ? '#3c7a38' : '#b7e4b2';
    } else if (r.c === '#3b6f90') {
      d.fillStyle = isSat ? '#216e96' : '#aadaff';
    } else if (SLABS.has(r.c)) {
      d.fillStyle = isSat ? shade(r.c, 0.55) : '#e5e7eb';
    } else {
      d.fillStyle = isSat ? shade(r.c, 0.82) : '#dcdfe4';
    }
    d.fillRect(toX(r.x0), toZ(r.z0), Math.max(1, (r.x1 - r.x0) * SCALE), Math.max(1, (r.z1 - r.z0) * SCALE));
  }

  // Pier
  d.fillStyle = isSat ? '#8d6a42' : '#d6c6a8';
  d.fillRect(toX(-154.5), toZ(606), Math.max(1.5, 9 * SCALE), 99 * SCALE);

  // Outer 10km Expressways & Outer Beltway (Google Maps highway amber-yellow with casing!)
  for (const h of OUTER_HIGHWAYS) {
    const pad = isSat ? 0 : 1.4;
    if (h.axis === 'x') {
      const x = toX(h.a0);
      const y = toZ(h.fixed - h.halfW);
      const w = (h.a1 - h.a0) * SCALE;
      const ht = Math.max(2.6, h.halfW * 2 * SCALE);
      if (!isSat) {
        d.fillStyle = '#e5b143';
        d.fillRect(x, y - pad * 0.5, w, ht + pad);
      }
      d.fillStyle = isSat ? '#6f7885' : '#fde293';
      d.fillRect(x, y, w, ht);
    } else {
      const x = toX(h.fixed - h.halfW);
      const y = toZ(h.a0);
      const w = Math.max(2.6, h.halfW * 2 * SCALE);
      const ht = (h.a1 - h.a0) * SCALE;
      if (!isSat) {
        d.fillStyle = '#e5b143';
        d.fillRect(x - pad * 0.5, y, w + pad, ht);
      }
      d.fillStyle = isSat ? '#6f7885' : '#fde293';
      d.fillRect(x, y, w, ht);
    }
  }

  // Cable-stayed Nova Keys Causeway Bridge
  d.fillStyle = isSat ? '#7a8390' : '#fde293';
  d.fillRect(toX(DECK.BRIDGE.x - 14), toZ(DECK.BRIDGE.z0), Math.max(2.4, 28 * SCALE), (DECK.BRIDGE.z1 - DECK.BRIDGE.z0) * SCALE);

  // San Nova International Airport (3 Runways) & Fort Nova Military Base (2 Runways)
  d.fillStyle = isSat ? '#404650' : '#dfe3e8';
  d.fillRect(toX(DECK.AIRPORT.x0), toZ(DECK.AIRPORT.z0), (DECK.AIRPORT.x1 - DECK.AIRPORT.x0) * SCALE, (DECK.AIRPORT.z1 - DECK.AIRPORT.z0) * SCALE);

  d.fillStyle = isSat ? '#3e463a' : '#d2d8cc';
  d.fillRect(toX(MILITARY_BASE.x0), toZ(MILITARY_BASE.z0), (MILITARY_BASE.x1 - MILITARY_BASE.x0) * SCALE, (MILITARY_BASE.z1 - MILITARY_BASE.z0) * SCALE);
  d.strokeStyle = isSat ? '#ef4444' : '#b91c1c';
  d.lineWidth = 1.6;
  d.strokeRect(toX(MILITARY_BASE.x0), toZ(MILITARY_BASE.z0), (MILITARY_BASE.x1 - MILITARY_BASE.x0) * SCALE, (MILITARY_BASE.z1 - MILITARY_BASE.z0) * SCALE);

  for (const rwy of AIRPORT_RUNWAYS) {
    d.save();
    d.translate(toX(rwy.cx), toZ(rwy.cz));
    // Runway yaw: 0 = +Z, PI/2 = +X -> canvas rotation relative to +X axis is (PI/2 - yaw)
    d.rotate(Math.PI / 2 - rwy.yaw);
    const rwLen = rwy.length * SCALE;
    const rwWid = Math.max(2.6, rwy.width * SCALE);
    d.fillStyle = rwy.military ? (isSat ? '#272c28' : '#7f897e') : (isSat ? '#22272f' : '#94a3b8');
    d.fillRect(-rwLen / 2, -rwWid / 2, rwLen, rwWid);
    d.strokeStyle = 'rgba(255,255,255,0.88)';
    d.lineWidth = 1.0;
    d.setLineDash([3, 3]);
    d.beginPath();
    d.moveTo(-rwLen / 2 + 2, 0);
    d.lineTo(rwLen / 2 - 2, 0);
    d.stroke();
    d.setLineDash([]);
    d.restore();
  }
}

export class MapRenderer {
  base: HTMLCanvasElement;
  private city: CityData;
  private layers: Partial<Record<MapLayerStyle, HTMLCanvasElement>> = {};

  constructor(city: CityData) {
    this.city = city;
    // Build satellite/dark radar base immediately for the circular HUD minimap
    this.base = this.getLayerCanvas('satellite');
  }

  /** Lazily generates and caches the 1024x1024 rugged-world base canvas for Default, Terrain, or Satellite view. */
  getLayerCanvas(style: MapLayerStyle): HTMLCanvasElement {
    const existing = this.layers[style];
    if (existing) return existing;
    const c = document.createElement('canvas');
    c.width = TEX;
    c.height = TEX;
    const d = c.getContext('2d')!;
    renderTerrainPixels(d, style);
    drawRoadsAndCity(d, this.city, style);
    this.layers[style] = c;
    return c;
  }

  /** Returns all searchable & clickable POIs across the 10km San Nova region for the Google Maps modal. */
  getMapPois(g: Game): MapPoi[] {
    const list: MapPoi[] = [];
    const seen = new Set<string>();
    const add = (poi: MapPoi) => {
      const k = `${poi.kind}_${Math.round(poi.x / 10)}_${Math.round(poi.z / 10)}`;
      if (seen.has(k)) return;
      seen.add(k);
      list.push(poi);
    };

    // Missions
    for (const m of g.missionGivers()) {
      add({
        id: `mission_${m.def.id}`,
        name: m.def.title || m.name || 'Mission Giver',
        subtitle: `Story Mission · ${m.name}`,
        category: 'missions',
        kind: 'mission',
        x: m.x,
        z: m.z,
        badge: 'M',
        color: '#f59e0b',
        minZoom: 0.85,
      });
    }
    if (g.randomEvents?.active && !g.randomEvents.active.resolved) {
      add({
        id: 'active_event',
        name: g.randomEvents.active.def.title || 'Live World Event',
        subtitle: 'Active Random Event',
        category: 'missions',
        kind: 'event',
        x: g.randomEvents.active.x,
        z: g.randomEvents.active.z,
        badge: '?',
        color: '#eab308',
        minZoom: 0.85,
      });
    }

    // Beaches (6 distinct natural beaches)
    for (const bz of BEACH_ZONES) {
      add({
        id: `beach_${bz.id}`,
        name: bz.name,
        subtitle: bz.style === 'island' ? 'Island Beach' : 'Coastal Beach',
        category: 'beaches',
        kind: 'beach',
        x: bz.cx,
        z: bz.cz,
        badge: '☀',
        color: '#0284c7',
        minZoom: 0.85,
      });
    }

    // Forests & Hills
    for (const fz of FOREST_ZONES) {
      add({
        id: `forest_${fz.id}`,
        name: fz.name,
        subtitle: `${fz.biome.charAt(0).toUpperCase() + fz.biome.slice(1)} Forest Reserve`,
        category: 'forests',
        kind: 'forest',
        x: fz.cx,
        z: fz.cz,
        badge: '♣',
        color: '#16a34a',
        minZoom: 0.85,
      });
    }
    for (const hz of HILL_ZONES) {
      add({
        id: `hill_${hz.id}`,
        name: hz.name,
        subtitle: `Peak Elevation ${hz.peakHeight}m`,
        category: 'forests',
        kind: 'hill',
        x: hz.cx,
        z: hz.cz,
        badge: '▲',
        color: '#65a30d',
        minZoom: 1.0,
      });
    }
    for (const isl of COASTAL_ISLETS) {
      add({
        id: `islet_${isl.id}`,
        name: isl.name,
        subtitle: 'Offshore Islet',
        category: 'beaches',
        kind: 'beach',
        x: isl.cx,
        z: isl.cz,
        badge: '☀',
        color: '#0ea5e9',
        minZoom: 1.15,
      });
    }

    // Rural Agricultural Farmsteads
    for (const fm of FARM_ZONES) {
      add({
        id: `farm_${fm.id}`,
        name: fm.name,
        subtitle: `${fm.crop.charAt(0).toUpperCase() + fm.crop.slice(1)} Farmstead · Barns & Fields`,
        category: 'forests',
        kind: 'landmark',
        x: fm.cx,
        z: fm.cz,
        badge: 'F',
        color: '#ca8a04',
        minZoom: 0.85,
      });
    }

    // City Services, Casinos, Dealerships, Airport, Bus HQ, Landmarks & Gas Stations
    for (const [n, p] of Object.entries(g.city.places)) {
      if (n === 'hospital') add({ id: 'hospital', name: 'GTA STIX General Hospital', subtitle: '24/7 ER · Patient Rooms & Level 2 Wing', category: 'services', kind: 'hospital', x: p.x, z: p.z, badge: 'H', color: '#dc2626', minZoom: 0.85 });
      else if (n === 'police') add({ id: 'police', name: 'GTA STIX Police HQ', subtitle: 'Law Enforcement Precinct', category: 'services', kind: 'police', x: p.x, z: p.z, badge: 'P', color: '#2563eb', minZoom: 0.85 });
      else if (n === 'bus_hq') add({ id: 'bus_hq', name: 'GTA STIX Bus HQ (Green Dome)', subtitle: 'Metro Public Transit Hub · Buses, Routes & Tickets', category: 'services', kind: 'landmark', x: p.x, z: p.z, badge: 'B', color: '#10b981', minZoom: 0.85 });
      else if (n === 'payspray') add({ id: 'payspray', name: "Pay 'n' Spray Customs", subtitle: 'Repair & Repaint Garage', category: 'services', kind: 'spray', x: p.x, z: p.z, badge: 'S', color: '#ea580c', minZoom: 1.4 });
      else if (n === 'gunshop') add({ id: 'gunshop', name: 'Ammu-Nation Armory', subtitle: 'Firearms & Tactical Gear', category: 'services', kind: 'gun', x: p.x, z: p.z, badge: 'G', color: '#475569', minZoom: 1.4 });
      else if (n === 'parking') add({ id: 'parking', name: 'Downtown Parking Garage', subtitle: 'Multi-Floor Structure', category: 'services', kind: 'parking', x: p.x, z: p.z, badge: 'PK', color: '#0284c7', minZoom: 1.8 });
      else if (n === 'airport') add({ id: 'airport', name: 'GTA STIX International Airport', subtitle: '3 Runways · Commercial Flights ($95–$215) & 747 Jet', category: 'services', kind: 'airport', x: p.x, z: p.z, badge: '✈', color: '#0369a1', minZoom: 0.85 });
      else if (n === 'cathedral') add({ id: 'cathedral', name: 'Cathedral of Commerce (750 ft)', subtitle: 'Twisted Steel & Glass Mall · 6 Floors · Elevator & Balconies', category: 'entertainment', kind: 'landmark', x: p.x, z: p.z, badge: 'C', color: '#0284c7', minZoom: 0.85 });
      else if (n === 'grocery') add({ id: 'grocery', name: 'FreshMart 24/7 Grocery', subtitle: 'Produce, Deli, Snacks & Pharmacy', category: 'services', kind: 'shop', x: p.x, z: p.z, badge: 'G', color: '#15803d', minZoom: 1.0 });
      else if (n === 'bikeshop') add({ id: 'bikeshop', name: 'GTA STIX Cycles & Moto', subtitle: 'E-Bikes, Cruisers & Superbikes Showroom', category: 'entertainment', kind: 'dealership', x: p.x, z: p.z, badge: 'M', color: '#0ea5e9', minZoom: 1.0 });
      else if (n === 'resort') add({ id: 'resort', name: 'Nova Keys Ocean Resort', subtitle: 'Island Luxury Hotel', category: 'entertainment', kind: 'landmark', x: p.x, z: p.z, badge: 'R', color: '#0d9488', minZoom: 0.85 });
      else if (n === 'oasis') add({ id: 'oasis', name: 'Golden Dunes Oasis Motel', subtitle: 'Western Desert Outpost', category: 'entertainment', kind: 'landmark', x: p.x, z: p.z, badge: 'O', color: '#d97706', minZoom: 0.9 });
      else if (n === 'observatory') add({ id: 'observatory', name: 'North Ridge Observatory', subtitle: 'Mountain Peak Overlook', category: 'forests', kind: 'landmark', x: p.x, z: p.z, badge: '★', color: '#7c3aed', minZoom: 0.85 });
    }
    // Two New Full Regional Cities (Port Stix & Solara City)
    for (const ec of EXTRA_CITIES) {
      add({
        id: `city_${ec.id}`,
        name: ec.name,
        subtitle: ec.subtitle,
        category: 'entertainment',
        kind: 'landmark',
        x: ec.cx,
        z: ec.cz,
        badge: ec.id === 'port_stix' ? 'PS' : 'SC',
        color: ec.id === 'port_stix' ? '#b45309' : '#d97706',
        minZoom: 0.85,
      });
    }
    // Elevated SkyTrain Stations, Tour Boat Piers & Major Bus Stops
    for (const st of TRAIN_STATIONS) {
      add({
        id: `poi_${st.id}`,
        name: st.name,
        subtitle: `${st.city} · SkyTrain Rail Line ($14–$26)`,
        category: 'services',
        kind: 'landmark',
        x: st.x,
        z: st.z,
        badge: 'T',
        color: st.lineId === 'coastal_express' ? '#0284c7' : '#d97706',
        minZoom: 0.95,
      });
    }
    for (const pier of TOUR_BOAT_PIERS) {
      add({
        id: `poi_${pier.id}`,
        name: pier.name,
        subtitle: `${pier.district} · Sightseeing Tour Boats ($35–$45)`,
        category: 'beaches',
        kind: 'landmark',
        x: pier.x,
        z: pier.z,
        badge: '⚓',
        color: '#06b6d4',
        minZoom: 0.95,
      });
    }
    for (const stop of BUS_STOPS) {
      if (stop.isHQ) continue;
      add({
        id: `poi_${stop.id}`,
        name: stop.name,
        subtitle: `Bus Stop · Routes ${stop.routes.join(', ')} ($4–$8)`,
        category: 'services',
        kind: 'landmark',
        x: stop.x,
        z: stop.z,
        badge: 'B',
        color: '#059669',
        minZoom: 1.65,
      });
    }
    // Major 15-Mile Overhaul Destinations: Military Base, Mount Nova, 2 National Parks, Campsite & 4 Villages
    add({
      id: 'poi_fort_nova',
      name: 'Fort Nova Military Base',
      subtitle: 'Restricted Airfield · 2 Runways · Fighter Jets & Garrison',
      category: 'services',
      kind: 'airport',
      x: MILITARY_BASE.cx,
      z: MILITARY_BASE.cz,
      badge: '★',
      color: '#b91c1c',
      minZoom: 0.85,
    });
    add({
      id: 'poi_mount_nova',
      name: 'Mount Nova Alpine Peak (340m)',
      subtitle: 'Snow-Capped Summit, Weather Station & Alpine Lodge',
      category: 'forests',
      kind: 'hill',
      x: MOUNT_NOVA.cx,
      z: MOUNT_NOVA.cz,
      badge: '▲',
      color: '#475569',
      minZoom: 0.85,
    });
    for (const np of NATIONAL_PARKS) {
      add({
        id: `poi_np_${np.id}`,
        name: np.name,
        subtitle: np.subtitle,
        category: 'forests',
        kind: 'forest',
        x: np.visitorX,
        z: np.visitorZ,
        badge: 'NP',
        color: np.biome === 'canyon' ? '#c2410c' : '#15803d',
        minZoom: 0.85,
      });
    }
    add({
      id: 'poi_campsite',
      name: 'Whispering Pines Campsite',
      subtitle: 'Forest Tents, A-Frame Cabins & Campfires',
      category: 'forests',
      kind: 'forest',
      x: CAMPSITE_ZONE.cx,
      z: CAMPSITE_ZONE.cz,
      badge: '⛺',
      color: '#d97706',
      minZoom: 0.85,
    });
    for (const v of VILLAGE_ZONES) {
      add({
        id: `poi_vil_${v.id}`,
        name: v.name,
        subtitle: v.subtitle,
        category: 'entertainment',
        kind: 'suburb',
        x: v.cx,
        z: v.cz,
        badge: 'V',
        color: '#0f766e',
        minZoom: 0.85,
      });
    }
    add({
      id: 'poi_jumbo_jet',
      name: 'GTA STIX 747 Jumbo Jet',
      subtitle: 'Flyable 4-Engine Airliner · RWY 28L',
      category: 'services',
      kind: 'airport',
      x: 1940,
      z: -240,
      badge: '747',
      color: '#0284c7',
      minZoom: 0.95,
    });

    // Enterable Casinos & Luxury Car Dealerships from doors
    for (const door of g.city.doors) {
      if (door.kind === 'casino') {
        add({ id: `casino_${Math.round(door.x)}_${Math.round(door.z)}`, name: door.name, subtitle: 'Grand Casino & VIP Lounge', category: 'entertainment', kind: 'casino', x: door.x, z: door.z, badge: '♠', color: '#9333ea', minZoom: 1.1 });
      } else if (door.kind === 'dealership') {
        add({ id: `dealer_${Math.round(door.x)}_${Math.round(door.z)}`, name: door.name, subtitle: 'Exotic Car Dealership', category: 'entertainment', kind: 'dealership', x: door.x, z: door.z, badge: '🚗', color: '#db2777', minZoom: 1.1 });
      }
    }

    // Banks
    for (const b of BANK_BRANCHES) {
      add({ id: `bank_${b.id}`, name: b.name, subtitle: 'NovaBank Branch & Vault', category: 'services', kind: 'bank', x: b.x, z: b.z, badge: '$', color: '#059669', minZoom: 1.1 });
    }
    // Rural Gas Stations
    for (const st of RURAL_GAS_STATIONS) {
      add({ id: st.id, name: st.name, subtitle: 'Highway Fuel & Convenience', category: 'services', kind: 'gas', x: st.x, z: st.z, badge: '⛽', color: '#ea580c', minZoom: 1.3 });
    }
    // Suburbs
    for (const sub of SUBURBAN_ZONES) {
      add({
        id: `sub_${sub.id}`,
        name: sub.name,
        subtitle: 'Residential Suburb',
        category: 'entertainment',
        kind: 'suburb',
        x: (sub.x0 + sub.x1) * 0.5,
        z: (sub.z0 + sub.z1) * 0.5,
        badge: '⌂',
        color: '#64748b',
        minZoom: 1.25,
      });
    }

    return list;
  }

  private blips(g: Game) {
    const list: { x: number; z: number; kind: string; label?: string }[] = [];
    for (const m of g.missionGivers()) list.push({ x: m.x, z: m.z, kind: 'mission', label: 'M' });
    for (const m of g.goals) list.push({ x: m.x, z: m.z, kind: m.kind, label: m.label });
    for (const [n, p] of Object.entries(g.city.places)) {
      if (n === 'hospital') list.push({ x: p.x, z: p.z, kind: 'hospital', label: '+' });
      else if (n === 'police') list.push({ x: p.x, z: p.z, kind: 'police', label: 'P' });
      else if (n === 'payspray') list.push({ x: p.x, z: p.z, kind: 'spray', label: 'S' });
      else if (n === 'gunshop') list.push({ x: p.x, z: p.z, kind: 'gun', label: 'G' });
      else if (n === 'bank') list.push({ x: p.x, z: p.z, kind: 'bank', label: '$' });
      else if (n === 'parking') list.push({ x: p.x, z: p.z, kind: 'parking', label: 'PK' });
      else if (n === 'resort') list.push({ x: p.x, z: p.z, kind: 'landmark', label: 'R' });
      else if (n === 'oasis') list.push({ x: p.x, z: p.z, kind: 'landmark', label: 'O' });
      else if (n === 'observatory') list.push({ x: p.x, z: p.z, kind: 'landmark', label: '★' });
      else if (n === 'airport') list.push({ x: p.x, z: p.z, kind: 'airport', label: '✈' });
      else if (n.startsWith('gas_')) list.push({ x: p.x, z: p.z, kind: 'gas', label: 'F' });
    }
    for (const b of BANK_BRANCHES) list.push({ x: b.x, z: b.z, kind: 'bank', label: '$' });
    for (const a of ATM_LOCATIONS) list.push({ x: a.x, z: a.z, kind: 'atm', label: 'A' });
    if (g.randomEvents?.active && !g.randomEvents.active.resolved) {
      list.push({ x: g.randomEvents.active.x, z: g.randomEvents.active.z, kind: 'event', label: '?' });
    }
    if (g.waypoint) list.push({ x: g.waypoint.x, z: g.waypoint.z, kind: 'waypoint' });
    if (g.finderOn) for (const pk of g.pickups) if (pk.kind === 'package' && !pk.taken && Math.hypot(pk.x - g.playerX, pk.z - g.playerZ) < 200) list.push({ x: pk.x, z: pk.z, kind: 'package' });
    if (g.wanted > 0) for (const p of g.peds) if ((p.kind === 'cop' || p.kind === 'swat') && !p.dead) list.push({ x: p.x, z: p.z, kind: p.kind === 'swat' ? 'swat' : 'cop' });
    if (g.wanted > 0) for (const v of g.vehicles) if (v.mode === 'police') list.push({ x: v.x, z: v.z, kind: v.tag === 'swat-van' ? 'swat' : 'cop' });
    for (const h of g.policeHelis) if (h.state.phase !== 'crashed') list.push({ x: h.state.x, z: h.state.z, kind: 'heli' });
    return list;
  }

  private icon(d: CanvasRenderingContext2D, kind: string, label: string | undefined, s: number, t: number) {
    const colors: Record<string, string> = {
      mission: '#ffd23d', goal: '#ffd23d', enemy: '#ff4040', vehicle: '#3dd6ff', item: '#ffd23d',
      hospital: '#ff5a5a', police: '#4a90ff', spray: '#ffb347', gun: '#e0e0e0', bank: '#34d399',
      parking: '#0ea5e9', atm: '#38bdf8', event: '#fbbf24',
      waypoint: '#ea4335', package: '#ff9d2e', cop: '#ff3030', landmark: '#38d9a9', airport: '#38bdf8', gas: '#ff7b2e',
    };
    const col = colors[kind] ?? '#fff';
    d.fillStyle = col;
    d.strokeStyle = '#000';
    d.lineWidth = 2;
    if (kind === 'event') {
      const pulse = 1 + 0.18 * Math.sin(t * 6.5);
      d.beginPath(); d.arc(0, 0, 6.5 * s * pulse, 0, 7); d.fill(); d.stroke();
      d.fillStyle = '#000';
      d.font = `bold ${9 * s}px sans-serif`;
      d.textAlign = 'center'; d.textBaseline = 'middle';
      d.fillText('?', 0, 0.5);
      return;
    }
    if (kind === 'cop') {
      d.fillStyle = Math.floor(t * 4) % 2 ? '#ff2a2a' : '#2a6aff';
      d.beginPath(); d.arc(0, 0, 3.5 * s, 0, 7); d.fill();
      return;
    }
    if (kind === 'swat') {
      d.fillStyle = Math.floor(t * 6) % 2 ? '#38bdf8' : '#f8fafc';
      d.strokeStyle = '#0f172a';
      d.lineWidth = 2.2;
      d.beginPath();
      d.moveTo(0, -5.2 * s); d.lineTo(4.6 * s, 0); d.lineTo(0, 5.2 * s); d.lineTo(-4.6 * s, 0);
      d.closePath();
      d.fill(); d.stroke();
      return;
    }
    if (kind === 'heli') {
      const flash = Math.floor(t * 8) % 2 === 0;
      const colH = flash ? '#ff2a2a' : '#2a75ff';
      d.save();
      d.rotate(t * 7.5);
      d.strokeStyle = '#000000';
      d.lineWidth = 3.2 * s;
      d.beginPath();
      d.moveTo(-6.5 * s, 0); d.lineTo(6.5 * s, 0);
      d.moveTo(0, -6.5 * s); d.lineTo(0, 6.5 * s);
      d.stroke();
      d.strokeStyle = '#ffffff';
      d.lineWidth = 1.6 * s;
      d.beginPath();
      d.moveTo(-6.2 * s, 0); d.lineTo(6.2 * s, 0);
      d.moveTo(0, -6.2 * s); d.lineTo(0, 6.2 * s);
      d.stroke();
      d.restore();
      d.fillStyle = colH;
      d.strokeStyle = '#000';
      d.lineWidth = 1.4;
      d.beginPath(); d.arc(0, 0, 3.2 * s, 0, Math.PI * 2); d.fill(); d.stroke();
      return;
    }
    if (kind === 'enemy') {
      d.beginPath(); d.moveTo(0, -5 * s); d.lineTo(4 * s, 3 * s); d.lineTo(-4 * s, 3 * s); d.closePath(); d.fill(); d.stroke();
      return;
    }
    if (kind === 'waypoint') {
      d.beginPath(); d.arc(0, 0, 5.2 * s, 0, 7); d.fill(); d.stroke();
      d.fillStyle = '#fff'; d.beginPath(); d.arc(0, 0, 2 * s, 0, 7); d.fill();
      return;
    }
    d.beginPath(); d.arc(0, 0, 6 * s, 0, 7); d.fill(); d.stroke();
    if (label) {
      d.fillStyle = '#000';
      d.font = `bold ${8 * s}px sans-serif`;
      d.textAlign = 'center'; d.textBaseline = 'middle';
      d.fillText(label, 0, 0.5);
    }
  }

  private route(d: CanvasRenderingContext2D, g: Game, lw: number) {
    const r = g.route;
    if (!r || r.length < 2) return;
    d.strokeStyle = '#1a73e8';
    d.lineWidth = lw;
    d.lineJoin = 'round';
    d.lineCap = 'round';
    d.beginPath();
    r.forEach(([x, z], i) => (i ? d.lineTo(toX(x), toZ(z)) : d.moveTo(toX(x), toZ(z))));
    d.stroke();
  }

  drawMini(canvas: HTMLCanvasElement, g: Game) {
    const d = canvas.getContext('2d')!;
    const W = canvas.width, H = canvas.height;
    d.clearRect(0, 0, W, H);
    if (g.interior) {
      const room = g.interior.room;
      d.save();
      d.beginPath(); d.arc(W / 2, H / 2, W / 2 - 3, 0, Math.PI * 2); d.clip();
      d.fillStyle = '#1b1f24'; d.fillRect(0, 0, W, H);
      const sc = (W * 0.72) / room.w;
      d.translate(W / 2, H / 2);
      d.fillStyle = '#39434d';
      d.fillRect(-room.w * sc / 2, -room.d * sc / 2, room.w * sc, room.d * sc);
      d.strokeStyle = '#7fd6c8'; d.lineWidth = 3;
      d.strokeRect(-room.w * sc / 2, -room.d * sc / 2, room.w * sc, room.d * sc);
      const box = (x: number, z: number, w: number, dd: number, col: string) => { d.fillStyle = col; d.fillRect(x * sc, z * sc, w * sc, dd * sc); };
      d.strokeStyle = 'rgba(255,255,255,0.07)';
      d.lineWidth = 1;
      for (let gx = -room.w / 2; gx < room.w / 2; gx += 2) { d.beginPath(); d.moveTo(gx * sc, -room.d / 2 * sc); d.lineTo(gx * sc, room.d / 2 * sc); d.stroke(); }
      for (let gz = -room.d / 2; gz < room.d / 2; gz += 2) { d.beginPath(); d.moveTo(-room.w / 2 * sc, gz * sc); d.lineTo(room.w / 2 * sc, gz * sc); d.stroke(); }
      switch (room.kind) {
        case 'bank': for (let i = 0; i < 4; i++) box(-9.5 + i * 5, -3.9, 4.2, 1, '#8d6e34'); box(-3, 5.2, 6, 1, '#7a2f2f'); break;
        case 'diner': box(-7.5, 2.2, 11, 1, '#7d3c3c'); for (let i = 0; i < 3; i++) box(-8.2 + i * 7, -4.4, 2.4, 2.2, '#8a6a45'); break;
        case 'office': box(-4, 1.8, 8, 1, '#2f4858'); for (let i = 0; i < 4; i++) box(-7.2 + (i % 2) * 6, -3.6 + Math.floor(i / 2) * 3.6, 2.4, 1.2, '#9a8a74'); break;
        case 'apartment': box(-8.4, -6.5, 4.8, 3.2, '#8a6a45'); box(3.8, 0.8, 3.6, 1.4, '#3f5a6a'); box(-8, 3.5, 6, 1.4, '#8a6a45'); break;
        case 'police': box(-4.5, 2.9, 9, 1, '#24365c'); for (let i = 0; i < 7; i++) box(2.4 + i * 0.55, -6.6, 0.1, 3.2, '#9aa0a5'); break;
        case 'hospital': box(-4, 2.9, 8, 1, '#9fd6cf'); for (let i = 0; i < 3; i++) box(-8.5 + i * 5.6, -9.8, 3.2, 2.1, '#cfd4d8'); break;
        case 'gun': box(-6.6, 2.1, 10, 1, '#6b2b2b'); for (let i = 0; i < 5; i++) box(-8.15 + i * 1.9, -7.5, 1.5, 0.5, '#5a4434'); break;
        case 'garage': box(-3.4, -4, 6.8, 3.2, '#3a3d42'); for (let i = 0; i < 5; i++) box(-8.6 + (i % 3) * 2.6, -7 + Math.floor(i / 3) * 1.4, 2.4, 0.7, '#6b5a3a'); break;
        case 'parking': for (let i = 0; i < 4; i++) box(-12 + i * 6.5, -8.5, 3.6, 5.2, '#5a6370'); box(-12.5, 4.8, 3.8, 3.2, '#1e3a8a'); break;
        default: box(-6.5, 2.7, 7, 1, '#7d3c3c'); for (let i = 0; i < 2; i++) box(i ? 3.8 : -9.5, -5.5, 6, 1.2, '#6c5844');
      }
      for (const n of room.npcSpots) {
        d.fillStyle = n.role === 'guard'
          ? '#ff5a5a'
          : n.role === 'doctor' || n.role === 'nurse'
            ? '#38d9a9'
            : n.role === 'patient'
              ? '#93c5fd'
              : n.role === 'chef' || n.role === 'attendant' || n.role === 'clerk' || n.role === 'server'
                ? '#ffd23d'
                : '#8fd6c0';
        d.beginPath(); d.arc((n.x - room.cx) * sc, (n.z - room.cz) * sc, 3.4, 0, 7); d.fill();
      }
      // Live online players inside the same interior
      if (g.onlineClient?.connected) {
        for (const op of g.onlinePlayers) {
          if (op.id === g.onlineClient.selfId) continue;
          if (op.interiorKind !== room.kind) continue;
          const ox = (op.x - room.cx) * sc, oz = (op.z - room.cz) * sc;
          d.fillStyle = op.color;
          d.strokeStyle = '#ffffff';
          d.lineWidth = 2;
          d.beginPath(); d.arc(ox, oz, 5, 0, Math.PI * 2); d.fill(); d.stroke();
        }
      }
      const px = (g.playerX - room.cx) * sc, pz = (g.playerZ - room.cz) * sc;
      d.fillStyle = '#ffffff';
      d.beginPath(); d.moveTo(px, pz - 7); d.lineTo(px + 5, pz + 6); d.lineTo(px, pz + 2.5); d.lineTo(px - 5, pz + 6); d.closePath(); d.fill();
      d.restore();
      d.lineWidth = 4; d.strokeStyle = '#10151b';
      d.beginPath(); d.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); d.stroke();
      return;
    }

    d.save();
    d.beginPath();
    d.arc(W / 2, H / 2, W / 2 - 3, 0, Math.PI * 2);
    d.clip();
    d.fillStyle = '#0c2d48';
    d.fillRect(0, 0, W, H);
    const pxPerMeter = g.playerVehicle ? 0.56 : 0.85;
    const zoom = pxPerMeter / SCALE;
    const px = toX(g.playerX), pz = toZ(g.playerZ);
    d.translate(W / 2, H / 2);
    const rot = g.camYaw - Math.PI;
    d.rotate(rot);
    d.scale(zoom, zoom);
    d.translate(-px, -pz);
    d.drawImage(this.base, 0, 0);
    // Police Investigation LKP Search Perimeter Ring on minimap
    if (g.policeInvHud && g.policeInvHud.phase !== 'clear') {
      const lx = toX(g.policeInvHud.lkpX), lz = toZ(g.policeInvHud.lkpZ);
      const rad = g.policeInvHud.searchRadius * SCALE;
      d.fillStyle = g.policeInvHud.phase === 'witness_reporting' ? 'rgba(245,158,11,0.18)' : 'rgba(239,68,68,0.16)';
      d.strokeStyle = g.policeInvHud.phase === 'witness_reporting' ? 'rgba(251,191,36,0.85)' : 'rgba(59,130,246,0.85)';
      d.lineWidth = 2 / zoom;
      d.beginPath();
      d.arc(lx, lz, rad, 0, Math.PI * 2);
      d.fill();
      d.stroke();
    }
    this.route(d, g, 4 / zoom);
    const t = performance.now() / 1000;
    // Live departing flights on minimap
    for (const fl of g.city.flights) {
      const fx = toX(fl.state.x), fz = toZ(fl.state.z);
      d.save();
      d.translate(fx, fz);
      d.rotate(-fl.state.yaw + Math.PI);
      d.scale(1 / zoom, 1 / zoom);
      d.fillStyle = fl.state.military ? '#cbd5e1' : '#38bdf8';
      d.strokeStyle = '#0f172a';
      d.lineWidth = 1.2;
      d.beginPath();
      d.moveTo(0, -6); d.lineTo(5, 3); d.lineTo(0, 1); d.lineTo(-5, 3); d.closePath();
      d.fill(); d.stroke();
      d.restore();
    }
    for (const b of this.blips(g)) {
      const bx = toX(b.x), bz = toZ(b.z);
      const dx = bx - px, dz = bz - pz;
      const dist = Math.hypot(dx, dz);
      const lim = (W / 2 - 14) / zoom;
      let x = bx, z = bz;
      if (dist > lim) { x = px + (dx / dist) * lim; z = pz + (dz / dist) * lim; }
      d.save();
      d.translate(x, z);
      d.rotate(-rot);
      d.scale(1 / zoom, 1 / zoom);
      this.icon(d, b.kind, b.label, 1, t);
      d.restore();
    }
    // Live online players on outdoor circular minimap
    if (g.onlineClient?.connected) {
      for (const op of g.onlinePlayers) {
        if (op.id === g.onlineClient.selfId) continue;
        if (op.interiorKind) continue;
        const bx = toX(op.x), bz = toZ(op.z);
        const dx = bx - px, dz = bz - pz;
        const dist = Math.hypot(dx, dz);
        const lim = (W / 2 - 14) / zoom;
        let x = bx, z = bz;
        if (dist > lim) { x = px + (dx / dist) * lim; z = pz + (dz / dist) * lim; }
        d.save();
        d.translate(x, z);
        d.rotate(-rot);
        d.scale(1 / zoom, 1 / zoom);
        d.fillStyle = op.color;
        d.strokeStyle = '#ffffff';
        d.lineWidth = 2.2;
        d.beginPath(); d.arc(0, 0, 5.8, 0, Math.PI * 2); d.fill(); d.stroke();
        d.font = 'bold 8.5px system-ui, sans-serif';
        d.textAlign = 'center';
        d.textBaseline = 'top';
        d.strokeStyle = '#000000';
        d.lineWidth = 2.5;
        d.strokeText(op.name.slice(0, 10), 0, 7.5);
        d.fillStyle = '#ffffff';
        d.fillText(op.name.slice(0, 10), 0, 7.5);
        d.restore();
      }
    }
    d.restore();

    // Player arrow
    d.save();
    d.translate(W / 2, H / 2);
    const heading = (g.playerVehicle ? g.playerVehicle.yaw : g.player.yaw) - g.camYaw;
    d.rotate(-heading);
    d.fillStyle = '#ffffff';
    d.strokeStyle = '#000';
    d.lineWidth = 2;
    d.beginPath();
    d.moveTo(0, -9); d.lineTo(6, 7); d.lineTo(0, 3.5); d.lineTo(-6, 7); d.closePath();
    d.fill(); d.stroke();
    d.restore();

    // Outer ring
    d.lineWidth = 4;
    d.strokeStyle = g.wanted > 0 && Math.floor(t * 3) % 2 ? (Math.floor(t * 6) % 2 ? '#ff2a2a' : '#2a6aff') : '#10151b';
    d.beginPath(); d.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); d.stroke();
  }

  /**
   * Renders the interactive Google Maps-style full map at arbitrary zoom (0.85x - 14x) and pan,
   * with Default / Terrain / Satellite layers, crisp vector labels, POI markers, GPS route & red pin.
   */
  drawGoogleMap(
    canvas: HTMLCanvasElement,
    g: Game,
    vp: MapViewportState,
    style: MapLayerStyle,
    pois: MapPoi[],
    selectedPoiId: string | null,
    activeCategory: MapPoiCategory,
  ) {
    const d = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    const isSat = style === 'satellite';

    // Fill outer ocean background matching layer style
    d.fillStyle = style === 'default' ? '#a2d3fc' : style === 'terrain' ? '#94c7f4' : '#0e3a60';
    d.fillRect(0, 0, W, H);

    // Draw cached rugged-world raster layer transformed cleanly to viewport
    const layerImg = this.getLayerCanvas(style);
    const [x0, y0] = worldToScreen(vp, W, H, MIN_X, MIN_Z);
    const [x1, y1] = worldToScreen(vp, W, H, MAX_X, MAX_Z);
    d.imageSmoothingEnabled = true;
    d.drawImage(layerImg, x0, y0, x1 - x0, y1 - y0);

    // Crisp vector core street grid lines when zoomed in (> 2.2x)
    const ppm = pixelsPerMeter(W, H, vp.zoom);
    if (vp.zoom >= 2.0) {
      d.save();
      d.strokeStyle = isSat ? 'rgba(255,255,255,0.22)' : 'rgba(218,220,224,0.85)';
      d.lineWidth = Math.max(1, 2.2 * ppm);
      for (let k = 0; k <= NB; k++) {
        const rx = roadLine(k);
        const [sx0, sy0] = worldToScreen(vp, W, H, rx, -HALF);
        const [sx1, sy1] = worldToScreen(vp, W, H, rx, HALF);
        d.beginPath(); d.moveTo(sx0, sy0); d.lineTo(sx1, sy1); d.stroke();
        const [hx0, hy0] = worldToScreen(vp, W, H, -HALF, rx);
        const [hx1, hy1] = worldToScreen(vp, W, H, HALF, rx);
        d.beginPath(); d.moveTo(hx0, hy0); d.lineTo(hx1, hy1); d.stroke();
      }
      d.restore();
    }

    // Elevated SkyTrain Rail Lines & Coastal Tour Boat Routes overlay
    d.save();
    for (const line of TRAIN_LINES) {
      d.beginPath();
      line.waypoints.forEach((pt, idx) => {
        const [sx, sy] = worldToScreen(vp, W, H, pt.x, pt.z);
        if (idx === 0) d.moveTo(sx, sy);
        else d.lineTo(sx, sy);
      });
      d.closePath();
      d.strokeStyle = line.color;
      d.lineWidth = Math.max(2, Math.min(4.2, vp.zoom * 1.4));
      d.setLineDash([8, 4]);
      d.stroke();
    }
    for (const bt of TOUR_BOAT_ROUTES) {
      d.beginPath();
      bt.waypoints.forEach((pt, idx) => {
        const [sx, sy] = worldToScreen(vp, W, H, pt.x, pt.z);
        if (idx === 0) d.moveTo(sx, sy);
        else d.lineTo(sx, sy);
      });
      d.closePath();
      d.strokeStyle = isSat ? 'rgba(103,232,249,0.72)' : 'rgba(6,182,212,0.72)';
      d.lineWidth = 2;
      d.setLineDash([5, 6]);
      d.stroke();
    }
    d.setLineDash([]);
    d.restore();

    // Screen-space bounding-box collision tracker so map labels never pile on top of each other
    const placedBoxes: [number, number, number, number][] = [];
    const overlapsBox = (x0: number, y0: number, x1: number, y1: number) => {
      for (const [bx0, by0, bx1, by1] of placedBoxes) {
        if (x0 < bx1 && x1 > bx0 && y0 < by1 && y1 > by0) return true;
      }
      return false;
    };
    const claimBox = (x0: number, y0: number, x1: number, y1: number) => {
      placedBoxes.push([x0, y0, x1, y1]);
    };

    // Highway route shield pills & numbered Exits (15-mile freeway network)
    const shields: { label: string; x: number; z: number }[] = [
      { label: 'I-105', x: 0, z: -3100 },
      { label: 'I-105', x: 0, z: -6500 },
      { label: 'I-95', x: -3400, z: 0 },
      { label: 'I-95', x: 3800, z: 0 },
      { label: 'I-95', x: 8800, z: 0 },
      { label: 'I-405', x: -5200, z: -2600 },
      { label: 'I-405', x: 5200, z: -2600 },
      { label: 'I-405', x: 2400, z: -5200 },
      { label: 'HWY 18', x: -2800, z: -7800 },
      { label: 'HWY 18', x: 3200, z: -7800 },
      { label: 'SR-1', x: -6400, z: 2200 },
      { label: 'CAUSEWAY', x: 300, z: 1320 },
    ];
    d.save();
    d.font = 'bold 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    for (const sh of shields) {
      const [sx, sy] = worldToScreen(vp, W, H, sh.x, sh.z);
      if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) continue;
      const tw = d.measureText(sh.label).width + 12;
      d.fillStyle = '#ffffff';
      d.strokeStyle = '#9aa0a6';
      d.lineWidth = 1;
      d.beginPath();
      d.roundRect(sx - tw / 2, sy - 9, tw, 18, 4);
      d.fill();
      d.stroke();
      d.fillStyle = '#202124';
      d.fillText(sh.label, sx, sy + 0.5);
      claimBox(sx - tw / 2 - 4, sy - 11, sx + tw / 2 + 4, sy + 11);
    }
    // Highway Exit green badges when zoomed in moderately
    if (vp.zoom >= 1.35) {
      d.font = 'bold 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      for (const ex of HIGHWAY_EXITS) {
        const [sx, sy] = worldToScreen(vp, W, H, ex.x, ex.z);
        if (sx < -50 || sx > W + 50 || sy < -20 || sy > H + 20) continue;
        const tw = d.measureText(ex.exitNo).width + 10;
        if (overlapsBox(sx - tw / 2 - 2, sy - 8, sx + tw / 2 + 2, sy + 8)) continue;
        d.fillStyle = '#0f6a3f';
        d.strokeStyle = '#ffffff';
        d.lineWidth = 1;
        d.beginPath();
        d.roundRect(sx - tw / 2, sy - 7.5, tw, 15, 3);
        d.fill();
        d.stroke();
        d.fillStyle = '#ffffff';
        d.fillText(ex.exitNo, sx, sy + 0.5);
        claimBox(sx - tw / 2 - 2, sy - 9, sx + tw / 2 + 2, sy + 9);
      }
    }
    d.restore();

    // Regional & coastal watermark labels across the 15-mile world
    const regionLabels: { text: string; x: number; z: number; kind: 'city' | 'nature' | 'water' | 'beach'; minZ: number; dy?: number }[] = [
      { text: 'GTA STIX METRO', x: 0, z: -20, kind: 'city', minZ: 0.85, dy: -22 },
      { text: 'PORT STIX CITY', x: EXTRA_CITIES[0].cx, z: EXTRA_CITIES[0].cz, kind: 'city', minZ: 0.85, dy: -22 },
      { text: 'SOLARA CITY', x: EXTRA_CITIES[1].cx, z: EXTRA_CITIES[1].cz, kind: 'city', minZ: 0.85, dy: -22 },
      { text: 'FORT NOVA MILITARY BASE', x: MILITARY_BASE.cx, z: MILITARY_BASE.cz, kind: 'city', minZ: 0.85, dy: 24 },
      { text: 'MOUNT NOVA PEAK (340m)', x: MOUNT_NOVA.cx, z: MOUNT_NOVA.cz, kind: 'nature', minZ: 0.85, dy: 22 },
      { text: 'REDWOOD CREST NATIONAL PARK', x: -6400, z: -7200, kind: 'nature', minZ: 0.85, dy: 22 },
      { text: 'EMERALD CANYON NATIONAL PARK', x: 6400, z: -6800, kind: 'nature', minZ: 0.85, dy: 22 },
      { text: 'WHISPERING PINES CAMPSITE', x: CAMPSITE_ZONE.cx, z: CAMPSITE_ZONE.cz, kind: 'nature', minZ: 0.85, dy: 20 },
      { text: 'HARBOR COVE VILLAGE', x: -3800, z: 2850, kind: 'city', minZ: 0.85, dy: 20 },
      { text: 'PINECREST VILLAGE', x: -4600, z: -4400, kind: 'city', minZ: 0.85, dy: 20 },
      { text: 'WILLOWBROOK VILLAGE', x: 4600, z: -4200, kind: 'city', minZ: 0.85, dy: 20 },
      { text: 'MESA SPRINGS VILLAGE', x: -7600, z: -620, kind: 'city', minZ: 0.85, dy: 20 },
      { text: 'GTA STIX BAY', x: -200, z: 1450, kind: 'water', minZ: 0.85 },
      { text: 'PACIFIC COAST SEA', x: 3400, z: 4200, kind: 'water', minZ: 0.85 },
      { text: 'NOVA KEYS ISLAND', x: 300, z: 2420, kind: 'city', minZ: 0.85, dy: 22 },
      { text: 'GOLDEN DUNES', x: -2550, z: 1050, kind: 'nature', minZ: 1.0 },
      { text: 'OCEAN BEACH', x: -40, z: 575, kind: 'beach', minZ: 1.3, dy: 20 },
    ];
    d.save();
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    for (const lb of regionLabels) {
      if (vp.zoom < lb.minZ) continue;
      // When zoomed well into downtown, hide macro GTA STIX METRO watermark so street POIs shine
      if (lb.text === 'GTA STIX METRO' && vp.zoom >= 3.2) continue;
      const [sx, rawSy] = worldToScreen(vp, W, H, lb.x, lb.z);
      const sy = rawSy + (lb.dy ?? 0);
      if (sx < -120 || sx > W + 120 || sy < -30 || sy > H + 30) continue;
      const size = lb.kind === 'city' ? 13 : lb.kind === 'water' ? 12 : 11;
      d.font = `${lb.kind === 'water' ? 'italic ' : ''}700 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      const tw = d.measureText(lb.text).width;
      const bx0 = sx - tw / 2 - 4, by0 = sy - size * 0.65;
      const bx1 = sx + tw / 2 + 4, by1 = sy + size * 0.65;
      if (overlapsBox(bx0, by0, bx1, by1)) continue;
      const fill = isSat
        ? lb.kind === 'water' ? '#bae6fd' : '#ffffff'
        : lb.kind === 'water' ? '#1967d2' : lb.kind === 'nature' ? '#137333' : lb.kind === 'beach' ? '#b06000' : '#202124';
      d.lineWidth = 3.2;
      d.strokeStyle = isSat ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.88)';
      d.strokeText(lb.text, sx, sy);
      d.fillStyle = fill;
      d.fillText(lb.text, sx, sy);
      claimBox(bx0, by0, bx1, by1);
    }
    d.restore();

    // Google Maps #1a73e8 GPS Route Polyline with darker blue casing
    if (g.route && g.route.length >= 2) {
      d.save();
      d.lineJoin = 'round';
      d.lineCap = 'round';
      d.beginPath();
      g.route.forEach(([rx, rz], i) => {
        const [sx, sy] = worldToScreen(vp, W, H, rx, rz);
        if (i === 0) d.moveTo(sx, sy);
        else d.lineTo(sx, sy);
      });
      d.strokeStyle = '#1557b0';
      d.lineWidth = 7.5;
      d.stroke();
      d.strokeStyle = '#4285f4';
      d.lineWidth = 4.5;
      d.stroke();
      d.restore();
    }

    // Google Maps POI Markers (prioritize selected POI + collision-free text labels)
    const visiblePois: { poi: MapPoi; sx: number; sy: number; isSelected: boolean }[] = [];
    for (const poi of pois) {
      if (activeCategory !== 'all' && poi.category !== activeCategory) continue;
      if (activeCategory === 'all' && vp.zoom < poi.minZoom && poi.id !== selectedPoiId) continue;
      const [sx, sy] = worldToScreen(vp, W, H, poi.x, poi.z);
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
      visiblePois.push({ poi, sx, sy, isSelected: poi.id === selectedPoiId });
    }
    // Selected POI claims label priority first, followed by major landmarks
    const labelPriority = (p: MapPoi) =>
      p.id === selectedPoiId ? 0
        : p.kind === 'hospital' || p.kind === 'airport' || p.kind === 'mission' || p.kind === 'event' ? 1
          : p.kind === 'casino' || p.kind === 'dealership' || p.kind === 'bank' ? 2
            : 3;

    d.save();
    // Pass 1: draw circular POI pins (unselected first, selected on top)
    const drawOrder = [...visiblePois].sort((a, b) => (a.isSelected ? 1 : 0) - (b.isSelected ? 1 : 0));
    for (const { poi, sx, sy, isSelected } of drawOrder) {
      const rad = isSelected ? 12 : 9.5;
      d.fillStyle = 'rgba(0,0,0,0.22)';
      d.beginPath(); d.arc(sx, sy + 2, rad, 0, Math.PI * 2); d.fill();
      d.fillStyle = poi.color;
      d.strokeStyle = '#ffffff';
      d.lineWidth = isSelected ? 2.6 : 1.8;
      d.beginPath(); d.arc(sx, sy, rad, 0, Math.PI * 2); d.fill(); d.stroke();

      d.fillStyle = '#ffffff';
      d.font = `bold ${isSelected ? 11 : 9.5}px -apple-system, BlinkMacSystemFont, sans-serif`;
      d.textAlign = 'center';
      d.textBaseline = 'middle';
      d.fillText(poi.badge, sx, sy + 0.5);
    }

    // Pass 2: draw collision-free POI text labels (never overlapping watermarks or other POI names)
    const labelOrder = [...visiblePois].sort((a, b) => labelPriority(a.poi) - labelPriority(b.poi));
    d.font = `600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    d.textAlign = 'left';
    d.textBaseline = 'middle';
    for (const { poi, sx, sy, isSelected } of labelOrder) {
      if (!(isSelected || vp.zoom >= 2.2 || activeCategory !== 'all')) continue;
      // Avoid redundant text next to beaches/forests/hills that already display their regional watermark directly below
      if (!isSelected && activeCategory === 'all' && (poi.kind === 'beach' || poi.kind === 'forest' || poi.kind === 'hill') && vp.zoom < 3.8) continue;
      const rad = isSelected ? 12 : 9.5;
      const lx = sx + rad + 5;
      const ly = sy + 1;
      const tw = d.measureText(poi.name).width;
      const bx0 = lx - 3, by0 = ly - 8, bx1 = lx + tw + 4, by1 = ly + 8;
      if (!isSelected && overlapsBox(bx0, by0, bx1, by1)) continue;
      d.lineWidth = 3;
      d.strokeStyle = isSat ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.92)';
      d.strokeText(poi.name, lx, ly);
      d.fillStyle = isSat ? '#ffffff' : '#202124';
      d.fillText(poi.name, lx, ly);
      claimBox(bx0, by0, bx1, by1);
    }
    d.restore();

    // Red Google Maps Teardrop Waypoint Pin (#ea4335)
    if (g.waypoint) {
      const [wx, wy] = worldToScreen(vp, W, H, g.waypoint.x, g.waypoint.z);
      d.save();
      d.translate(wx, wy);
      // Ground shadow
      d.fillStyle = 'rgba(0,0,0,0.28)';
      d.beginPath(); d.ellipse(0, 1, 7, 3, 0, 0, Math.PI * 2); d.fill();
      // Classic Google Maps red teardrop
      d.fillStyle = '#ea4335';
      d.strokeStyle = '#b31412';
      d.lineWidth = 1.6;
      d.beginPath();
      d.moveTo(0, 0);
      d.bezierCurveTo(-11, -12, -13, -24, 0, -28);
      d.bezierCurveTo(13, -24, 11, -12, 0, 0);
      d.closePath();
      d.fill();
      d.stroke();
      // Inner dark-red dot
      d.fillStyle = '#7f1d1d';
      d.beginPath(); d.arc(0, -18, 4.2, 0, Math.PI * 2); d.fill();
      d.restore();
    }

    // Live SAN NOVA ONLINE Remote Players on Google Maps Explorer
    if (g.onlineClient?.connected && g.onlinePlayers.length > 0) {
      d.save();
      for (const op of g.onlinePlayers) {
        if (op.id === g.onlineClient.selfId) continue;
        const [ox, oy] = worldToScreen(vp, W, H, op.x, op.z);
        if (ox < -40 || ox > W + 40 || oy < -40 || oy > H + 40) continue;
        // Soft colored pulse ring
        d.fillStyle = `${op.color}38`;
        d.beginPath(); d.arc(ox, oy, 15, 0, Math.PI * 2); d.fill();
        // Crisp white outer border + player color core
        d.fillStyle = '#ffffff';
        d.beginPath(); d.arc(ox, oy, 8.5, 0, Math.PI * 2); d.fill();
        d.fillStyle = op.color;
        d.beginPath(); d.arc(ox, oy, 6.2, 0, Math.PI * 2); d.fill();
        // Callsign pill right above marker
        const label = op.inVehicle ? `${op.name} 🚗` : op.name;
        d.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const tw = d.measureText(label).width + 12;
        d.fillStyle = 'rgba(9, 13, 22, 0.9)';
        d.strokeStyle = op.color;
        d.lineWidth = 1.6;
        d.beginPath(); d.roundRect(ox - tw / 2, oy - 28, tw, 18, 6); d.fill(); d.stroke();
        d.fillStyle = '#ffffff';
        d.textAlign = 'center';
        d.textBaseline = 'middle';
        d.fillText(label, ox, oy - 19);
      }
      d.restore();
    }

    // Active Police Helicopters, Live Departing Flights & Police Investigation LKP Search Ring
    if (g.policeInvHud && g.policeInvHud.phase !== 'clear') {
      const [lx, ly] = worldToScreen(vp, W, H, g.policeInvHud.lkpX, g.policeInvHud.lkpZ);
      const radPx = Math.max(16, g.policeInvHud.searchRadius * ppm);
      d.save();
      d.fillStyle = g.policeInvHud.phase === 'witness_reporting' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(239, 68, 68, 0.16)';
      d.strokeStyle = g.policeInvHud.phase === 'witness_reporting' ? '#f59e0b' : '#2563eb';
      d.lineWidth = 2.4;
      d.setLineDash([6, 4]);
      d.beginPath();
      d.arc(lx, ly, radPx, 0, Math.PI * 2);
      d.fill();
      d.stroke();
      d.setLineDash([]);
      d.restore();
    }

    if (g.city.flights.length > 0) {
      d.save();
      for (const fl of g.city.flights) {
        const [fx, fy] = worldToScreen(vp, W, H, fl.state.x, fl.state.z);
        if (fx < -24 || fx > W + 24 || fy < -24 || fy > H + 24) continue;
        d.save();
        d.translate(fx, fy);
        d.rotate(Math.PI - fl.state.yaw);
        d.fillStyle = fl.state.military ? '#b91c1c' : '#0284c7';
        d.strokeStyle = '#ffffff';
        d.lineWidth = 1.6;
        d.beginPath();
        d.moveTo(0, -8);
        d.lineTo(7, 4);
        d.lineTo(0, 1.5);
        d.lineTo(-7, 4);
        d.closePath();
        d.fill();
        d.stroke();
        d.restore();
      }
      d.restore();
    }

    if (g.policeHelis.length > 0) {
      const t = performance.now() / 1000;
      d.save();
      for (const h of g.policeHelis) {
        if (h.state.phase === 'crashed') continue;
        const [hx, hy] = worldToScreen(vp, W, H, h.state.x, h.state.z);
        if (hx < -30 || hx > W + 30 || hy < -30 || hy > H + 30) continue;
        d.save();
        d.translate(hx, hy);
        this.icon(d, 'heli', undefined, 1.35, t);
        d.restore();
      }
      d.restore();
    }

    // Live Google Maps Blue Player Location Dot (#1a73e8) + Heading Cone
    {
      const [px, py] = worldToScreen(vp, W, H, g.playerX, g.playerZ);
      const yaw = g.playerVehicle ? g.playerVehicle.yaw : g.player.yaw;
      d.save();
      d.translate(px, py);
      // Soft accuracy halo
      d.fillStyle = 'rgba(26, 115, 232, 0.18)';
      d.beginPath(); d.arc(0, 0, 18, 0, Math.PI * 2); d.fill();
      // Directional view cone
      d.save();
      d.rotate(Math.PI - yaw);
      const coneGrad = d.createRadialGradient(0, 0, 4, 0, -24, 24);
      coneGrad.addColorStop(0, 'rgba(26, 115, 232, 0.55)');
      coneGrad.addColorStop(1, 'rgba(26, 115, 232, 0.0)');
      d.fillStyle = coneGrad;
      d.beginPath();
      d.moveTo(0, 0);
      d.arc(0, 0, 26, -Math.PI * 0.72, -Math.PI * 0.28);
      d.closePath();
      d.fill();
      d.restore();
      // Crisp white ring + Google blue dot
      d.fillStyle = '#ffffff';
      d.beginPath(); d.arc(0, 0, 8.5, 0, Math.PI * 2); d.fill();
      d.fillStyle = '#1a73e8';
      d.beginPath(); d.arc(0, 0, 6, 0, Math.PI * 2); d.fill();
      d.restore();
    }
  }

  private fit(canvas: HTMLCanvasElement) {
    const s = Math.min(canvas.width / TEX, canvas.height / TEX);
    return { s, ox: (canvas.width - TEX * s) / 2, oy: (canvas.height - TEX * s) / 2 };
  }

  drawFull(canvas: HTMLCanvasElement, g: Game) {
    this.drawGoogleMap(
      canvas,
      g,
      { centerX: 0, centerZ: 0, zoom: 1.0 },
      'default',
      this.getMapPois(g),
      null,
      'all',
    );
  }

  toWorld(canvas: HTMLCanvasElement, px: number, py: number): [number, number] {
    const { s, ox, oy } = this.fit(canvas);
    return [(px - ox) / (s * SCALE) + MIN_X, (py - oy) / (s * SCALE) + MIN_Z];
  }
}

export function buildRoute(fromX: number, fromZ: number, toX: number, toZ: number): [number, number][] {
  const inCore = (x: number, z: number) => Math.abs(x) <= HALF + 40 && Math.abs(z) <= HALF + 40;
  if (!inCore(fromX, fromZ) || !inCore(toX, toZ)) {
    const midX = Math.abs(toX - fromX) > Math.abs(toZ - fromZ) ? toX : fromX;
    const midZ = Math.abs(toX - fromX) > Math.abs(toZ - fromZ) ? fromZ : toZ;
    return [[fromX, fromZ], [midX, midZ], [toX, toZ]];
  }
  const k0 = Math.max(0, Math.min(NB, Math.round(fromX / P + NB / 2))), l0 = Math.max(0, Math.min(NB, Math.round(fromZ / P + NB / 2)));
  const k1 = Math.max(0, Math.min(NB, Math.round(toX / P + NB / 2))), l1 = Math.max(0, Math.min(NB, Math.round(toZ / P + NB / 2)));
  const pts: [number, number][] = [[fromX, fromZ]];
  const n0: [number, number] = [roadLine(k0), roadLine(l0)];
  const n1: [number, number] = [roadLine(k1), roadLine(l1)];
  pts.push(n0);
  let [k, l] = [k0, l0];
  const alongX = Math.abs(k1 - k0) >= Math.abs(l1 - l0);
  const stepX = () => { while (k !== k1) { k += Math.sign(k1 - k); pts.push([roadLine(k), roadLine(l)]); } };
  const stepZ = () => { while (l !== l1) { l += Math.sign(l1 - l); pts.push([roadLine(k), roadLine(l)]); } };
  if (alongX) { stepX(); stepZ(); } else { stepZ(); stepX(); }
  pts.push(n1);
  pts.push([toX, toZ]);
  return pts;
}
