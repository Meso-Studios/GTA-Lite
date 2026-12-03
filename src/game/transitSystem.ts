// Pure public transportation, ticketing, train lines, commercial flights & coastal tour boat engine for GTA STIX.
// Zero Three.js or DOM dependencies so every route, fare, schedule, and water/land check is unit-testable in Node.
import { BUS_HQ_POS, COASTAL_ISLETS, DECK, EXTRA_CITIES, VILLAGE_ZONES, coastlineZAt } from './terrain';

export type TransitMode = 'bus' | 'train' | 'flight' | 'boat';

export interface RoutePoint {
  x: number;
  z: number;
  stopId?: string;
}

export interface BusStopDef {
  id: string;
  name: string;
  district: string;
  x: number;
  z: number;
  yaw: number;
  routes: string[];
  isHQ?: boolean;
}

export interface BusRouteDef {
  id: string;
  code: string;
  name: string;
  color: string;
  hexColor: number;
  fare: number;
  speed: number; // m/s
  busCount: number;
  waypoints: readonly RoutePoint[];
}

export interface TrainStationDef {
  id: string;
  name: string;
  city: string;
  x: number;
  z: number;
  yaw: number;
  lineId: string;
  platformSide: 1 | -1;
}

export interface TrainLineDef {
  id: string;
  code: string;
  name: string;
  color: string;
  hexColor: number;
  baseFare: number;
  regionalFare: number;
  speed: number; // m/s
  trainCount: number;
  trackClearanceY: number;
  waypoints: readonly RoutePoint[];
}

export interface CommercialFlightDef {
  id: string;
  flightNo: string;
  airline: string;
  destination: string;
  subtitle: string;
  gate: string;
  aircraft: string;
  durationLabel: string;
  price: number;
  destX: number;
  destZ: number;
  destYaw: number;
}

export interface TourBoatPierDef {
  id: string;
  name: string;
  district: string;
  x: number;
  z: number;
  dockX: number;
  dockZ: number;
  yaw: number;
  routeId: string;
}

export interface TourBoatRouteDef {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  hexColor: number;
  price: number;
  durationLabel: string;
  speed: number; // m/s
  boatCount: number;
  pierId: string;
  waypoints: readonly RoutePoint[];
}

export interface TransitHubMatch {
  mode: TransitMode;
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  dist: number;
}

export interface TicketPurchaseResult {
  ok: boolean;
  cash: number;
  card: number;
  paidWith: 'cash' | 'card' | null;
  error?: string;
}

// ------------------------------------------------------------------ 1. BUS STOPS & ROUTES
export const BUS_STOPS: readonly BusStopDef[] = [
  {
    id: 'bus_hq',
    name: 'GTA STIX BUS HQ · GREEN DOME',
    district: 'Downtown Transit Plaza',
    x: BUS_HQ_POS.x,
    z: BUS_HQ_POS.z - 50,
    yaw: Math.PI,
    routes: ['101', '202', '303'],
    isHQ: true,
  },
  {
    id: 'bus_downtown',
    name: 'CATHEDRAL & CENTRAL BANK',
    district: 'Downtown Financial Core',
    x: -46,
    z: -57,
    yaw: Math.PI / 2,
    routes: ['101'],
  },
  {
    id: 'bus_little_havana',
    name: 'CALLE STIX · FRESHMART',
    district: 'Little Havana',
    x: -183,
    z: 46,
    yaw: Math.PI,
    routes: ['101', '303'],
  },
  {
    id: 'bus_ocean_beach',
    name: 'OCEAN BEACH BOARDWALK',
    district: 'Ocean Beach Art Deco',
    x: -140,
    z: 500,
    yaw: 0,
    routes: ['101'],
  },
  {
    id: 'bus_marina',
    name: 'VICE MARINA & PORT',
    district: 'Deepwater Marina',
    x: 297,
    z: 388,
    yaw: -Math.PI / 2,
    routes: ['101'],
  },
  {
    id: 'bus_airport',
    name: 'GTA STIX INTL AIRPORT',
    district: 'Airport Arrivals Curb',
    x: 1520,
    z: -102,
    yaw: 0,
    routes: ['202'],
  },
  {
    id: 'bus_port_stix',
    name: 'PORT STIX HARBOR SQUARE',
    district: 'Port Stix City',
    x: EXTRA_CITIES[0].cx,
    z: EXTRA_CITIES[0].cz + 168,
    yaw: 0,
    routes: ['202'],
  },
  {
    id: 'bus_solara',
    name: 'SOLARA SUNBELT PLAZA',
    district: 'Solara City',
    x: EXTRA_CITIES[1].cx,
    z: EXTRA_CITIES[1].cz - 168,
    yaw: Math.PI,
    routes: ['303'],
  },
  {
    id: 'bus_harbor_cove',
    name: 'HARBOR COVE LIGHTHOUSE',
    district: 'Harbor Cove Village',
    x: VILLAGE_ZONES[0].cx + 22,
    z: VILLAGE_ZONES[0].cz - 18,
    yaw: Math.PI,
    routes: ['303'],
  },
  {
    id: 'bus_pinecrest',
    name: 'PINECREST TIMBER SQUARE',
    district: 'Pinecrest Village',
    x: VILLAGE_ZONES[1].cx + 22,
    z: VILLAGE_ZONES[1].cz + 18,
    yaw: 0,
    routes: ['303'],
  },
  {
    id: 'bus_willowbrook',
    name: 'WILLOWBROOK MARKET GREEN',
    district: 'Willowbrook Village',
    x: VILLAGE_ZONES[2].cx - 22,
    z: VILLAGE_ZONES[2].cz + 18,
    yaw: 0,
    routes: ['202'],
  },
  {
    id: 'bus_mesa_springs',
    name: 'MESA SPRINGS ADOBE PLAZA',
    district: 'Mesa Springs Village',
    x: VILLAGE_ZONES[3].cx + 22,
    z: VILLAGE_ZONES[3].cz + 18,
    yaw: 0,
    routes: ['303'],
  },
];

// Route 101 runs directly on exact Downtown street centerlines (roadLine(k) = ±57, ±171, ±285, ±399, +513)
export const BUS_ROUTES: readonly BusRouteDef[] = [
  {
    id: 'route_101',
    code: '101',
    name: 'METRO CORE & OCEAN BEACH LOOP',
    color: '#10b981',
    hexColor: 0x10b981,
    fare: 4,
    speed: 14.5,
    busCount: 4,
    waypoints: [
      { x: 114, z: 57, stopId: 'bus_hq' },
      { x: 57, z: 57 },
      { x: 57, z: -57 },
      { x: -57, z: -57, stopId: 'bus_downtown' },
      { x: -171, z: -57 },
      { x: -171, z: 57, stopId: 'bus_little_havana' },
      { x: -171, z: 513, stopId: 'bus_ocean_beach' },
      { x: 285, z: 513 },
      { x: 285, z: 399, stopId: 'bus_marina' },
      { x: 285, z: 57 },
    ],
  },
  {
    id: 'route_202',
    code: '202',
    name: 'AIRPORT & PORT STIX EXPRESS',
    color: '#0ea5e9',
    hexColor: 0x0ea5e9,
    fare: 7,
    speed: 24.0,
    busCount: 3,
    waypoints: [
      { x: 513, z: 57 },
      { x: 680, z: 6 },
      { x: 1520, z: 6, stopId: 'bus_airport' },
      { x: 4380, z: 6 },
      { x: 4380, z: -312, stopId: 'bus_port_stix' },
      { x: 4380, z: -6 },
      { x: 1520, z: -6 },
      { x: 680, z: -6 },
      { x: 513, z: -57 },
      { x: 171, z: -57 },
      { x: 171, z: 57, stopId: 'bus_hq' },
    ],
  },
  {
    id: 'route_303',
    code: '303',
    name: 'SOLARA CITY & HARBOR COVE REGIONAL',
    color: '#f59e0b',
    hexColor: 0xf59e0b,
    fare: 8,
    speed: 25.0,
    busCount: 3,
    waypoints: [
      { x: -513, z: 57 },
      { x: -690, z: 560 },
      { x: -3600, z: 560 },
      { x: -3600, z: 1212, stopId: 'bus_solara' },
      { x: -3600, z: 2200 },
      { x: -3800, z: 2200 },
      { x: -3800, z: 2820, stopId: 'bus_harbor_cove' },
      { x: -3800, z: 2190 },
      { x: -3588, z: 2190 },
      { x: -3588, z: 550 },
      { x: -690, z: 550 },
      { x: -513, z: 399 },
    ],
  },
];

// ------------------------------------------------------------------ 2. TRAIN STATIONS & FLAT REGIONAL RAIL LINES
export const TRAIN_STATIONS: readonly TrainStationDef[] = [
  {
    id: 'rail_central',
    name: 'GTA STIX CENTRAL STATION',
    city: 'GTA STIX Metro',
    x: 565,
    z: -228,
    yaw: 0,
    lineId: 'coastal_express',
    platformSide: -1,
  },
  {
    id: 'rail_airport',
    name: 'AIRPORT RAIL TERMINAL',
    city: 'GTA STIX Intl Airport',
    x: 1520,
    z: -120,
    yaw: Math.PI / 2,
    lineId: 'coastal_express',
    platformSide: 1,
  },
  {
    id: 'rail_port_stix',
    name: 'PORT STIX HARBOR STATION',
    city: 'Port Stix',
    x: EXTRA_CITIES[0].cx,
    z: EXTRA_CITIES[0].cz - 340,
    yaw: Math.PI / 2,
    lineId: 'coastal_express',
    platformSide: 1,
  },
  {
    id: 'rail_willowbrook',
    name: 'WILLOWBROOK VALLEY DEPOT',
    city: 'Willowbrook Village',
    x: VILLAGE_ZONES[2].cx,
    z: VILLAGE_ZONES[2].cz + 265,
    yaw: 0,
    lineId: 'coastal_express',
    platformSide: -1,
  },
  {
    id: 'rail_solara',
    name: 'SOLARA GRAND RAIL TERMINAL',
    city: 'Solara City',
    x: EXTRA_CITIES[1].cx,
    z: EXTRA_CITIES[1].cz - 345,
    yaw: Math.PI / 2,
    lineId: 'highland_line',
    platformSide: -1,
  },
  {
    id: 'rail_pinecrest',
    name: 'PINECREST ALPINE STATION',
    city: 'Pinecrest Village',
    x: VILLAGE_ZONES[1].cx + 305,
    z: VILLAGE_ZONES[1].cz,
    yaw: 0,
    lineId: 'highland_line',
    platformSide: 1,
  },
];

export const TRAIN_LINES: readonly TrainLineDef[] = [
  {
    id: 'coastal_express',
    code: 'LINE A',
    name: 'STIX COASTAL EXPRESS RAIL',
    color: '#0284c7',
    hexColor: 0x0284c7,
    baseFare: 14,
    regionalFare: 22,
    speed: 44,
    trainCount: 2,
    trackClearanceY: 0.26,
    waypoints: [
      { x: 565, z: -228, stopId: 'rail_central' },
      { x: 1120, z: -120 },
      { x: 1520, z: -120, stopId: 'rail_airport' },
      { x: 3420, z: -120 },
      { x: 4380, z: -820, stopId: 'rail_port_stix' },
      { x: 4600, z: -2600 },
      { x: 4600, z: -3935, stopId: 'rail_willowbrook' },
      { x: 2800, z: -3800 },
      { x: 1150, z: -2600 },
      { x: 565, z: -1200 },
    ],
  },
  {
    id: 'highland_line',
    code: 'LINE B',
    name: 'SOLARA & ALPINE HIGHLAND RAIL',
    color: '#d97706',
    hexColor: 0xd97706,
    baseFare: 16,
    regionalFare: 26,
    speed: 46,
    trainCount: 2,
    trackClearanceY: 0.26,
    waypoints: [
      { x: -565, z: -228 },
      { x: -1580, z: 360 },
      { x: -3600, z: 1035, stopId: 'rail_solara' },
      { x: -4295, z: 220 },
      { x: -4295, z: -2200 },
      { x: -4295, z: -4400, stopId: 'rail_pinecrest' },
      { x: -2650, z: -4200 },
      { x: -1180, z: -2600 },
      { x: -565, z: -1200 },
    ],
  },
];

// ------------------------------------------------------------------ 3. AIRPORT COMMERCIAL FLIGHTS & TICKET PRICES
export const AIRPORT_TICKET_DESK = {
  id: 'airport_terminal_desk',
  name: 'GTA STIX INTL AIRPORT · DEPARTURES',
  x: 1545,
  z: -162,
} as const;

export const AIRPORT_FLIGHTS: readonly CommercialFlightDef[] = [
  {
    id: 'fl_port_stix',
    flightNo: 'SX-104',
    airline: 'Stix Air Regional',
    destination: 'PORT STIX',
    subtitle: 'Eastern Brick-Harbor City · Coastal Hop',
    gate: 'A1',
    aircraft: 'Embraer E195',
    durationLabel: '18m flight',
    price: 95,
    destX: EXTRA_CITIES[0].cx,
    destZ: EXTRA_CITIES[0].cz + 220,
    destYaw: Math.PI,
  },
  {
    id: 'fl_solara',
    flightNo: 'SX-208',
    airline: 'Stix Air Express',
    destination: 'SOLARA CITY',
    subtitle: 'Western Sunbelt Metropolis · Direct',
    gate: 'A3',
    aircraft: 'Boeing 737-900',
    durationLabel: '22m flight',
    price: 115,
    destX: EXTRA_CITIES[1].cx,
    destZ: EXTRA_CITIES[1].cz - 220,
    destYaw: 0,
  },
  {
    id: 'fl_nova_keys',
    flightNo: 'SX-315',
    airline: 'Nova Keys Seaplane',
    destination: 'NOVA KEYS RESORT ISLAND',
    subtitle: 'Tropical Island Lagoon Charter',
    gate: 'B1',
    aircraft: 'DHC-6 Twin Otter',
    durationLabel: '15m flight',
    price: 135,
    destX: DECK.ISLAND.cx,
    destZ: DECK.ISLAND.cz - 240,
    destYaw: 0,
  },
  {
    id: 'fl_harbor_cove',
    flightNo: 'SX-422',
    airline: 'Pacific Coast Commuter',
    destination: 'HARBOR COVE VILLAGE',
    subtitle: 'Lighthouse & Fishing Pier Shuttle',
    gate: 'B2',
    aircraft: 'Cessna Caravan',
    durationLabel: '25m flight',
    price: 125,
    destX: VILLAGE_ZONES[0].cx,
    destZ: VILLAGE_ZONES[0].cz - 50,
    destYaw: 0,
  },
  {
    id: 'fl_pinecrest',
    flightNo: 'SX-510',
    airline: 'Alpine Wing Charter',
    destination: 'PINECREST VILLAGE',
    subtitle: 'Northern Timber Lodge Air Taxi',
    gate: 'B4',
    aircraft: 'Pilatus PC-12',
    durationLabel: '30m flight',
    price: 165,
    destX: VILLAGE_ZONES[1].cx,
    destZ: VILLAGE_ZONES[1].cz + 50,
    destYaw: Math.PI,
  },
  {
    id: 'fl_mount_nova',
    flightNo: 'SX-609',
    airline: 'Summit Sightseeing Air',
    destination: 'MOUNT NOVA OVERLOOK',
    subtitle: 'Snow-Capped Alpine Peak Scenic Flight',
    gate: 'C1',
    aircraft: 'Airbus H145 Heli-Jet',
    durationLabel: '35m scenic',
    price: 215,
    destX: 340,
    destZ: -7892,
    destYaw: Math.PI,
  },
];

// ------------------------------------------------------------------ 4. COASTAL TOUR BOATS & PIERS
export const TOUR_BOAT_PIERS: readonly TourBoatPierDef[] = [
  {
    id: 'pier_ocean_beach',
    name: 'OCEAN BEACH TOUR BOAT PIER',
    district: 'Ocean Beach Boardwalk',
    x: -150,
    z: 696,
    dockX: -150,
    dockZ: 726,
    yaw: 0,
    routeId: 'bay_grand_tour',
  },
  {
    id: 'pier_port_stix',
    name: 'PORT STIX MARINA TOUR DOCK',
    district: 'Port Stix Waterfront',
    x: 3740,
    z: 740,
    dockX: 3740,
    dockZ: 820,
    yaw: 0,
    routeId: 'emerald_coast_tour',
  },
  {
    id: 'pier_harbor_cove',
    name: 'HARBOR COVE LIGHTHOUSE PIER',
    district: 'Harbor Cove Village',
    x: -3788,
    z: 3080,
    dockX: -3788,
    dockZ: 3820,
    yaw: 0,
    routeId: 'bay_grand_tour',
  },
];

// Every single waypoint below is verified strictly in deep open ocean (well south of coastlineZAt(x) and outside islands/islets!)
export const TOUR_BOAT_ROUTES: readonly TourBoatRouteDef[] = [
  {
    id: 'bay_grand_tour',
    name: 'GTA STIX BAY & NOVA KEYS CRUISE',
    subtitle: 'Skyline, Pelican Key & Nova Keys Island Loop',
    color: '#06b6d4',
    hexColor: 0x06b6d4,
    price: 35,
    durationLabel: '25m cruise',
    speed: 11.5,
    boatCount: 2,
    pierId: 'pier_ocean_beach',
    waypoints: [
      { x: -150, z: 760 },
      { x: -150, z: 1120 },
      { x: 560, z: 1320 },
      { x: 1460, z: 1620 },
      { x: 1520, z: 2560 },
      { x: 960, z: 3180 },
      { x: 160, z: 3220 },
      { x: -820, z: 2740 },
      { x: -860, z: 1580 },
      { x: -460, z: 980 },
    ],
  },
  {
    id: 'emerald_coast_tour',
    name: 'PORT STIX & BEACON ATOLL VOYAGE',
    subtitle: 'Emerald Cove, Beacon Atoll & Harbor Skyline',
    color: '#0d9488',
    hexColor: 0x0d9488,
    price: 45,
    durationLabel: '30m cruise',
    speed: 12.0,
    boatCount: 2,
    pierId: 'pier_port_stix',
    waypoints: [
      { x: 3740, z: 1160 },
      { x: 3280, z: 1680 },
      { x: 2320, z: 2120 },
      { x: 2240, z: 3180 },
      { x: 3420, z: 3320 },
      { x: 4420, z: 2640 },
      { x: 4320, z: 1620 },
    ],
  },
];

// ------------------------------------------------------------------ PURE MATH & TICKETING HELPERS

/** Total perimeter length of a closed polyline loop in meters. */
export function polylineLoopLength(pts: readonly RoutePoint[]): number {
  if (pts.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export interface LoopPose {
  x: number;
  z: number;
  yaw: number;
  segmentIndex: number;
  nearStopId?: string;
}

/** Samples position & smooth heading yaw along a closed polyline loop at distance `distMeters`. */
export function samplePolylineLoop(pts: readonly RoutePoint[], distMeters: number): LoopPose {
  if (pts.length === 0) return { x: 0, z: 0, yaw: 0, segmentIndex: 0 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, yaw: 0, segmentIndex: 0, nearStopId: pts[0].stopId };
  const total = polylineLoopLength(pts);
  if (total <= 0.001) return { x: pts[0].x, z: pts[0].z, yaw: 0, segmentIndex: 0 };
  let d = ((distMeters % total) + total) % total;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (d <= segLen || i === pts.length - 1) {
      const t = segLen > 0.001 ? Math.min(1, Math.max(0, d / segLen)) : 0;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const nearStopId = t < 0.08 && a.stopId ? a.stopId : t > 0.92 && b.stopId ? b.stopId : undefined;
      return { x, z, yaw, segmentIndex: i, nearStopId };
    }
    d -= segLen;
  }
  return { x: pts[0].x, z: pts[0].z, yaw: 0, segmentIndex: 0 };
}

/** Deducts a transit ticket price from cash or bank debit card (with optional auto-fallback). */
export function purchaseTransitTicket(
  cash: number,
  card: number,
  price: number,
  method: 'cash' | 'card' | 'auto' = 'auto',
): TicketPurchaseResult {
  const cost = Math.max(0, Math.round(price));
  if (method === 'cash') {
    if (cash >= cost) return { ok: true, cash: cash - cost, card, paidWith: 'cash' };
    return { ok: false, cash, card, paidWith: null, error: `Need $${cost} cash (you have $${cash}).` };
  }
  if (method === 'card') {
    if (card >= cost) return { ok: true, cash, card: card - cost, paidWith: 'card' };
    return { ok: false, cash, card, paidWith: null, error: `Need $${cost} on debit card (balance $${card}).` };
  }
  // Auto: prefer cash first, then debit card
  if (cash >= cost) return { ok: true, cash: cash - cost, card, paidWith: 'cash' };
  if (card >= cost) return { ok: true, cash, card: card - cost, paidWith: 'card' };
  return { ok: false, cash, card, paidWith: null, error: `Insufficient funds for $${cost} ticket.` };
}

/** Returns the closest interactive transit hub (Bus HQ, Bus Stop, Train Station, Airport Terminal, or Tour Boat Pier). */
export function nearestTransitHub(x: number, z: number, maxDist = 26): TransitHubMatch | null {
  let best: TransitHubMatch | null = null;
  const check = (mode: TransitMode, id: string, name: string, subtitle: string, hx: number, hz: number, radius: number) => {
    const dist = Math.hypot(x - hx, z - hz);
    if (dist <= Math.min(maxDist, radius) && (!best || dist < best.dist)) {
      best = { mode, id, name, subtitle, x: hx, z: hz, dist };
    }
  };
  for (const s of BUS_STOPS) {
    check('bus', s.id, s.name, s.isHQ ? 'Green-Dome Metro Bus HQ · Buy Tickets' : `Bus Routes ${s.routes.join(', ')} · $4–$8`, s.x, s.z, s.isHQ ? 34 : 18);
  }
  for (const st of TRAIN_STATIONS) {
    check('train', st.id, st.name, `${st.city} · SkyTrain Tickets $14–$26`, st.x, st.z, 26);
  }
  check('flight', AIRPORT_TICKET_DESK.id, AIRPORT_TICKET_DESK.name, 'Book Commercial Flights · $95–$215', AIRPORT_TICKET_DESK.x, AIRPORT_TICKET_DESK.z, 34);
  for (const p of TOUR_BOAT_PIERS) {
    check('boat', p.id, p.name, `${p.district} · Coastal Tour Boats $35–$45`, p.x, p.z, 26);
  }
  return best;
}

/** Utility check used in tests to confirm every tour boat waypoint lies in open ocean clear of land & islets. */
export function isSafeTourBoatPoint(x: number, z: number): boolean {
  if (z <= coastlineZAt(x) + 40) return false;
  if (Math.hypot(x - DECK.ISLAND.cx, z - DECK.ISLAND.cz) < DECK.ISLAND.r + 65) return false;
  for (const it of COASTAL_ISLETS) {
    if (Math.hypot(x - it.cx, z - it.cz) < it.r + 60) return false;
  }
  return true;
}
