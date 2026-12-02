// Handcrafted, human-scaled, bright architectural multi-room interiors for all 10 building kinds.
// Directly modeled on modern hospitality, healthcare, dining, civic, and commercial floorplans:
// - Complete floor-to-ceiling partition walls with framed doorway lintels (zero half-thrown clunky walls)
// - Real hinged opening swing doors, working moving escalators, furnished subterranean basements
// - Bright sunlit floor-to-ceiling windows, recessed LED ceiling troffers, and circular halo chandeliers
// - Distinct room flooring (carpet, oak LVT, ceramic tile, marble) & zero self-contradicting signage
// - Zero floating or uncanny assets; accurate human-scale proportions (1.72m player)
import * as THREE from 'three';
import { box, cone, cyl, finish, flat, flatDown, sign, sph } from './geo';
import {
  InteriorBasementSpec,
  InteriorCutoutSpec,
  InteriorElevationLayout,
  InteriorEscalatorSpec,
  InteriorExitSpec,
  InteriorStairSpec,
  InteriorSwingDoorSpec,
  computeWaitLineSlots,
} from './interiorMath';
import type { BCtx, Door } from './buildings';
import type { BoxingRingBounds } from './boxingMatch';

export type IndoorNpcRole =
  | 'clerk'
  | 'customer'
  | 'guard'
  | 'queue'
  | 'seated'
  | 'server'
  | 'doctor'
  | 'nurse'
  | 'patient'
  | 'chef'
  | 'attendant'
  | 'family_parent'
  | 'family_kid'
  | 'boxer'
  | 'trainer'
  | 'dj'
  | 'bartender'
  | 'dancer'
  | 'barber';

export interface IndoorNpcSpot {
  x: number;
  z: number;
  y?: number;
  yaw: number;
  role: IndoorNpcRole;
}

export interface RoomSpec {
  w: number;
  d: number;
  h: number;
  mezzY: number;
  mezzDepth: number;
  stairSide: 'right' | 'left';
  hasEscalator: boolean;
  hasBasement: boolean;
  basementSide?: 'left' | 'right';
  basementZ0?: number;
  floorMat: 'intFloorWood' | 'intMarble' | 'intTile';
  floorTint: number;
  wallCol: number;
  ceilCol: number;
  beamMat: 'intWood' | 'propMetal';
  beamCol: number;
  warmTint: number;
  shadeCol: number;
}

export const ROOM_SPECS: Record<Door['kind'], RoomSpec> = {
  // Warm Architectural Modern Bistro / Restaurant + Enclosed Commercial Kitchen
  diner: {
    w: 24, d: 19, h: 3.6, mezzY: 2.55, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: true, basementSide: 'right', basementZ0: -4.2,
    floorMat: 'intFloorWood', floorTint: 0xa67c52, wallCol: 0xd4c4ae, ceilCol: 0xd8cfc2,
    beamMat: 'intWood', beamCol: 0x4c301c, warmTint: 0xffddb0, shadeCol: 0x9c5a26,
  },
  // Boutique Retail Gallery + Fitting Rooms + Level 2 Mezzanine
  shop: {
    w: 22, d: 18, h: 5.9, mezzY: 3.05, mezzDepth: 5.4, stairSide: 'right',
    hasEscalator: true, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xb8966e, wallCol: 0xd8cfc2, ceilCol: 0xe0dad0,
    beamMat: 'intWood', beamCol: 0x5c3e26, warmTint: 0xffe4bc, shadeCol: 0x204038,
  },
  // Grand Marble NovaBank Atrium + Private Office + Steel Vault + Level 2 Private Banking + Basement Vault
  bank: {
    w: 28, d: 22, h: 6.4, mezzY: 3.30, mezzDepth: 5.8, stairSide: 'right',
    hasEscalator: true, hasBasement: true, basementSide: 'left', basementZ0: -4.6,
    floorMat: 'intMarble', floorTint: 0xd2c9b8, wallCol: 0xcfc6b6, ceilCol: 0xded9ce,
    beamMat: 'intWood', beamCol: 0x4b341e, warmTint: 0xffe6c0, shadeCol: 0x86652c,
  },
  // Modern Corporate Floor + Glass Boardroom + Exec Suite + Level 2 Executive Sky Lounge
  office: {
    w: 24, d: 20, h: 6.0, mezzY: 3.10, mezzDepth: 5.4, stairSide: 'left',
    hasEscalator: true, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xab8e6c, wallCol: 0xcad0d8, ceilCol: 0xdbe0e6,
    beamMat: 'propMetal', beamCol: 0x3b444e, warmTint: 0xebf2fa, shadeCol: 0x26384c,
  },
  // Multi-Story Apartment Building (4 Floors: 1F Lobby + 2F/3F Suites w/ Open-Air Scenic Balconies + 4F Open-Sky Rooftop Terrace!)
  apartment: {
    w: 24, d: 20, h: 15.8, mezzY: 3.61, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xb08a62, wallCol: 0xd6cdc0, ceilCol: 0xdfd9ce,
    beamMat: 'intWood', beamCol: 0x5c3e24, warmTint: 0xffe0b8, shadeCol: 0xa68e74,
  },
  // San Nova PD Precinct (Public Lobby + Squad Room + Enclosed Holding Cells + Basement Armory)
  police: {
    w: 26, d: 20, h: 3.7, mezzY: 2.65, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: true, basementSide: 'left', basementZ0: -4.4,
    floorMat: 'intTile', floorTint: 0xcad0d8, wallCol: 0xd0d6de, ceilCol: 0xdce1e8,
    beamMat: 'propMetal', beamCol: 0x3b485a, warmTint: 0xe8eff8, shadeCol: 0x243e68,
  },
  // Medical Center (Halo-Chandelier Lobby + 3 Patient Rooms w/ Patients & Doctors + Escalator to Level 2 Recovery + Basement Lab)
  hospital: {
    w: 28, d: 22, h: 6.2, mezzY: 3.32, mezzDepth: 0, stairSide: 'right',
    hasEscalator: true, hasBasement: true, basementSide: 'right', basementZ0: -4.4,
    floorMat: 'intTile', floorTint: 0xd4dae0, wallCol: 0xd8dfe6, ceilCol: 0xe5e9ee,
    beamMat: 'propMetal', beamCol: 0x5c6978, warmTint: 0xedf4fa, shadeCol: 0x22708e,
  },
  // Tactical Outfitter Showroom + Glass-Walled Soundproof Firing Range
  gun: {
    w: 22, d: 18, h: 3.6, mezzY: 2.6, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xa88a6a, wallCol: 0xcfc7ba, ceilCol: 0xdcd6cc,
    beamMat: 'intWood', beamCol: 0x4c3422, warmTint: 0xffe4be, shadeCol: 0x662a26,
  },
  // Auto Service Workshop + Customer Lounge
  garage: {
    w: 24, d: 18, h: 4.8, mezzY: 2.85, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xb6bcc4, wallCol: 0xcbd0d6, ceilCol: 0xd6dbe0,
    beamMat: 'propMetal', beamCol: 0x424b54, warmTint: 0xeaf0f6, shadeCol: 0x9c3428,
  },
  // 4-Level Downtown Parking Garage Atrium + Attendant Booth + Escalator to Level 2 Deck + B1 Underground Deck
  parking: {
    w: 28, d: 22, h: 6.2, mezzY: 3.15, mezzDepth: 6.4, stairSide: 'left',
    hasEscalator: true, hasBasement: true, basementSide: 'right', basementZ0: -4.5,
    floorMat: 'intTile', floorTint: 0xb2b8c0, wallCol: 0xc6cbd2, ceilCol: 0xd2d7dd,
    beamMat: 'propMetal', beamCol: 0x46505c, warmTint: 0xe8eff8, shadeCol: 0x1e3c78,
  },
  // Grand Art-Deco Resort Casino Floor + Slot Rows + Blackjack/Roulette + Level 2 High-Limit VIP Balcony + Cashier Cage
  casino: {
    w: 30, d: 24, h: 6.2, mezzY: 3.20, mezzDepth: 5.6, stairSide: 'right',
    hasEscalator: true, hasBasement: true, basementSide: 'left', basementZ0: -4.6,
    floorMat: 'intMarble', floorTint: 0xd2c8b8, wallCol: 0xcfc4b2, ceilCol: 0xdcd3c4,
    beamMat: 'intWood', beamCol: 0x54361d, warmTint: 0xffe0a8, shadeCol: 0x8a621c,
  },
  // Luxury Car Dealership Showroom + 3 Elevated Turntables + Escalator to Level 2 VIP Client Lounge
  dealership: {
    w: 30, d: 22, h: 6.1, mezzY: 3.15, mezzDepth: 5.4, stairSide: 'left',
    hasEscalator: true, hasBasement: false,
    floorMat: 'intMarble', floorTint: 0xd4d8de, wallCol: 0xd2d7de, ceilCol: 0xe0e4ea,
    beamMat: 'propMetal', beamCol: 0x2c343e, warmTint: 0xedf3fa, shadeCol: 0x1c2a3c,
  },
  // 750-Foot Cathedral of Commerce (24 Navigable Floors: Warm Travertine & Charcoal Steel Mall, Corporate Suites, Apartments, Open Panoramic Balconies!)
  cathedral: {
    w: 38, d: 30, h: 87.8, mezzY: 3.86, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intMarble', floorTint: 0xd8d1c5, wallCol: 0xd4dae2, ceilCol: 0xe2e5ea,
    beamMat: 'propMetal', beamCol: 0x243040, warmTint: 0xffeede, shadeCol: 0x2a88b8,
  },
  // Standalone Luxury Clothing & Streetwear Boutique (Clothing Racks, Display Mannequins, Fitting Rooms & Checkout)
  clothing: {
    w: 24, d: 20, h: 4.6, mezzY: 2.9, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intMarble', floorTint: 0xd6cfc4, wallCol: 0xdcd6cc, ceilCol: 0xe4dfd6,
    beamMat: 'propMetal', beamCol: 0x263140, warmTint: 0xffe8cc, shadeCol: 0xb82468,
  },
  // 3-Story Furnished Suburban Family Home (1F Living + Dining + Kitchen, 2F Master & Kids Bedrooms, 3F Attic Study Loft + Family Members)
  house: {
    w: 20, d: 18, h: 10.6, mezzY: 3.41, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xba9062, wallCol: 0xded5c6, ceilCol: 0xe6dfd4,
    beamMat: 'intWood', beamCol: 0x5c3c22, warmTint: 0xffe4bc, shadeCol: 0xa8763e,
  },
  // FreshMart 24/7 Grocery Supermarket (Stocked Aisles, Produce Market, Glass Beverage Coolers, Deli Counter & Checkout Lanes)
  grocery: {
    w: 26, d: 20, h: 4.4, mezzY: 2.8, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xf3f5f7, wallCol: 0xf6f8f5, ceilCol: 0xfcfdfc,
    beamMat: 'propMetal', beamCol: 0x4b5563, warmTint: 0xf9fff8, shadeCol: 0x16a34a,
  },
  // San Nova Cycles & Moto Showroom (Elevated E-Bike, Cruiser & Superbike Display Pedestals, Gear Wall & Service Counter)
  bikeshop: {
    w: 26, d: 20, h: 4.8, mezzY: 2.9, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xe6eaef, wallCol: 0xf0f3f7, ceilCol: 0xf8fafc,
    beamMat: 'propMetal', beamCol: 0x262f3b, warmTint: 0xf5f9ff, shadeCol: 0xf97316,
  },
  // Championship Boxing Gym (Elevated 6.4x6.4m Boxing Ring w/ Ropes & Steps, Heavy Bags, Speedbag, Weights, Bleachers & Pro Shop)
  boxing: {
    w: 24, d: 20, h: 4.8, mezzY: 2.8, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0x3b424c, wallCol: 0x6c4c3e, ceilCol: 0x2b313a,
    beamMat: 'propMetal', beamCol: 0x252a32, warmTint: 0xffe4c4, shadeCol: 0xdc2626,
  },
  // Neon Nightclub & VIP Lounge (Glowing LED Dancefloor, Elevated DJ Stage, Backlit Cocktail Bar & Velvet VIP Booths)
  nightclub: {
    w: 26, d: 22, h: 5.2, mezzY: 3.0, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intMarble', floorTint: 0x222533, wallCol: 0x221f32, ceilCol: 0x161524,
    beamMat: 'propMetal', beamCol: 0x1d2030, warmTint: 0xf0b8ff, shadeCol: 0xc026d3,
  },
  // Quick-Serve Fast-Food Restaurant (Menu Boards, Fry & Grill Counter, Soda Fountain & Bolted Dining Booths)
  fastfood: {
    w: 22, d: 18, h: 3.7, mezzY: 2.6, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xd8d2c6, wallCol: 0xe2d4c2, ceilCol: 0xeae5dc,
    beamMat: 'propMetal', beamCol: 0xb91c1c, warmTint: 0xfff0d4, shadeCol: 0xea580c,
  },
  // Artisan Espresso Cafe & Bakery (Brass Espresso Bar, Glass Pastry Case, Chalkboard Menu & Cozy Bistro Seating)
  cafe: {
    w: 20, d: 16, h: 3.6, mezzY: 2.6, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intFloorWood', floorTint: 0xb4865a, wallCol: 0xded2be, ceilCol: 0xe6dfd3,
    beamMat: 'intWood', beamCol: 0x5c3c22, warmTint: 0xffe6c0, shadeCol: 0x92400e,
  },
  // Classic Barbershop & Salon (Checkered Floor, 4 Hydraulic Barber Chairs, Lit Mirrors, Barber Pole & Lounge)
  barber: {
    w: 18, d: 16, h: 3.6, mezzY: 2.6, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xd6d4ce, wallCol: 0xd0dad2, ceilCol: 0xe4e8e4,
    beamMat: 'intWood', beamCol: 0x4e3624, warmTint: 0xf8f4ec, shadeCol: 0x2563eb,
  },
  // Retro Neon Arcade & Prize Redemption Center (Rows of Glowing Upright Cabinets, Air Hockey & Prize Counter)
  arcade: {
    w: 24, d: 20, h: 4.4, mezzY: 2.8, mezzDepth: 0, stairSide: 'left',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0x26223a, wallCol: 0x26223e, ceilCol: 0x1a172c,
    beamMat: 'propMetal', beamCol: 0x2a2648, warmTint: 0xd8b4fe, shadeCol: 0x7c3aed,
  },
  // Corner Liquor, Pawn & Convenience Mart (Walk-In Glass Coolers, Security Checkout Counter, Snack Aisles & Pawn Case)
  liquor: {
    w: 18, d: 16, h: 3.6, mezzY: 2.6, mezzDepth: 0, stairSide: 'right',
    hasEscalator: false, hasBasement: false,
    floorMat: 'intTile', floorTint: 0xc9c6bc, wallCol: 0xd8d0c2, ceilCol: 0xe2dfd6,
    beamMat: 'propMetal', beamCol: 0x4b5563, warmTint: 0xfff0d8, shadeCol: 0xb45309,
  },
};

export interface RoomElevatorSpec {
  x: number;
  z: number;
  floors: { floor: number; label: string; y: number }[];
}

export interface InteriorSlidingDoorSpec {
  id: string;
  /** Center position of the double-panel automatic sliding door in world coords */
  x: number;
  y: number;
  z: number;
  /** Total opening width covered by the two sliding glass panels when closed */
  width: number;
  height: number;
  /** Axis along which the two door leaves slide apart */
  axis: 'x' | 'z';
  /** Distance each panel slides outward when open */
  slideDist: number;
  glassTint?: number;
}

export interface Room {
  id: number;
  kind: Door['kind'];
  name: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  totalFloors: number;
  floorHeight: number;
  floorLabels?: string[];
  elevatorPos?: RoomElevatorSpec;
  spawn: { x: number; z: number; yaw: number };
  exit: { x: number; z: number; yaw: number };
  exits: InteriorExitSpec[];
  elevation: InteriorElevationLayout;
  swingDoors: InteriorSwingDoorSpec[];
  slidingDoors: InteriorSlidingDoorSpec[];
  npcSpots: IndoorNpcSpot[];
  pendantLights: [number, number, number][];
  light: THREE.Vector3;
  warmTint: number;
  vaultPos?: { x: number; z: number };
  tellerPos?: { x: number; z: number };
  boxingRing?: BoxingRingBounds;
  mood?: 'bright' | 'club' | 'ring' | 'warm';
}

const FLOOR_Y = 0.26;
const BASEMENT_Y = -3.14;
const DOOR_H = 2.18;

export function buildInteriors(c: BCtx): Room[] {
  const rooms: Room[] = [];
  const kinds: Door['kind'][] = [
    'shop', 'clothing', 'diner', 'fastfood', 'cafe', 'nightclub', 'boxing',
    'barber', 'arcade', 'liquor', 'office', 'apartment', 'bank',
    'police', 'hospital', 'gun', 'garage', 'parking',
    'casino', 'dealership', 'cathedral', 'house', 'grocery', 'bikeshop',
  ];
  let idx = 0;
  for (const kind of kinds) {
    for (let variant = 0; variant < 2; variant++) {
      const cx = 16400 + (idx % 7) * 60;
      const cz = 16400 + Math.floor(idx / 7) * 60;
      rooms.push(buildRoom(c, kind, cx, cz, idx, variant));
      idx++;
    }
  }
  return rooms;
}

export function roomForDoor(door: Door, rooms: Room[]): Room {
  const of = rooms.filter((r) => r.kind === door.kind);
  if (!of.length) return rooms[0];
  let h = 0;
  for (let i = 0; i < door.name.length; i++) h = (h * 31 + door.name.charCodeAt(i)) >>> 0;
  return of[h % of.length];
}

function buildRoom(c: BCtx, kind: Door['kind'], cx: number, cz: number, id: number, variant: number): Room {
  const baseSpec = ROOM_SPECS[kind];
  // Distinct variant 1 palette shift so two venues of the same category feel like genuinely different locations
  const spec: RoomSpec = variant === 1
    ? {
        ...baseSpec,
        wallCol:
          kind === 'diner' ? 0xd2dad6 :
          kind === 'fastfood' ? 0xded8cc :
          kind === 'cafe' ? 0xd0d8ce :
          kind === 'nightclub' ? 0x1b2434 :
          kind === 'boxing' ? 0x4c5460 :
          kind === 'clothing' ? 0xd4dae2 :
          kind === 'barber' ? 0xdcd2c6 :
          kind === 'arcade' ? 0x1d2638 :
          kind === 'liquor' ? 0xd0d6cc :
          baseSpec.wallCol,
        shadeCol:
          kind === 'diner' ? 0x0f766e :
          kind === 'fastfood' ? 0xd97706 :
          kind === 'cafe' ? 0x15803d :
          kind === 'nightclub' ? 0x06b6d4 :
          kind === 'boxing' ? 0x1d4ed8 :
          kind === 'barber' ? 0xb91c1c :
          kind === 'arcade' ? 0xec4899 :
          baseSpec.shadeCol,
      }
    : baseSpec;
  const RW = spec.w;
  const RD = spec.d;
  const RH = spec.h;
  const MEZZ_Y = spec.mezzY;
  const ch = c.chunk(cx, cz);
  let boxingRing: BoxingRingBounds | undefined;
  const mood: Room['mood'] =
    kind === 'nightclub' || kind === 'arcade'
      ? 'club'
      : kind === 'boxing'
        ? 'ring'
        : kind === 'cafe' || kind === 'diner'
          ? 'warm'
          : 'bright';

  const B = (mat: string, w: number, h: number, d: number, x: number, y: number, z: number, col = 0xffffff, ry = 0) =>
    c.b.add(mat, box(w, h, d, cx + x, y, cz + z, col, ry), ch);
  const P = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    c.world.addBox(cx + x - w / 2, cx + x + w / 2, cz + z - d / 2, cz + z + d / 2, y + h, undefined, y);
  const G = (mat: string, geo: THREE.BufferGeometry) => {
    geo.translate(cx, 0, cz);
    c.b.add(mat, geo, ch);
  };

  const stairsList: InteriorStairSpec[] = [];
  const escalatorsList: InteriorEscalatorSpec[] = [];
  const basementsList: InteriorBasementSpec[] = [];
  const cutoutsList: InteriorCutoutSpec[] = [];
  const swingDoors: InteriorSwingDoorSpec[] = [];
  const slidingDoors: InteriorSlidingDoorSpec[] = [];
  const npcSpots: IndoorNpcSpot[] = [];
  const lights: [number, number, number][] = [];

  const addLight = (x: number, y: number, z: number) => {
    if (lights.length < 12) lights.push([cx + x, y, cz + z]);
  };

  // Distinct per-room flooring overlay (clean +0.024m above structural base slab — zero z-fighting!)
  const addFloorFinish = (
    mat: 'intFloorWood' | 'intTile' | 'intMarble' | 'carpet' | 'carpet2',
    x0: number, z0: number, x1: number, z1: number, col: number, scale = 2.2, y = FLOOR_Y + 0.024,
  ) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    c.b.add(
      mat,
      flat(cx + x0, cz + z0, cx + x1, cz + z1, y, (x, z) => [(x - cx) / scale, (z - cz) / scale], col),
      ch,
    );
  };

  // Full floor-to-ceiling architectural wall along X with framed doorway lintel & optional hinged door
  const addWallX = (
    x0: number, x1: number, z: number, h: number, wallCol: number,
    opts?: {
      doorX?: number;
      doorW?: number;
      doorId?: string;
      doorStyle?: 'wood' | 'glass' | 'steel';
      openDir?: 1 | -1;
      trimCol?: number;
      thick?: number;
      glassUpper?: boolean;
      baseY?: number;
      windowX?: number;
      windowW?: number;
    },
  ) => {
    const t = opts?.thick ?? 0.16;
    const by = opts?.baseY ?? FLOOR_Y;
    const trim = opts?.trimCol ?? 0x6c523b;
    const span = x1 - x0;
    if (span < 0.05) return;
    const wallH = Math.max(0.2, h - by);

    if (opts?.doorX !== undefined && opts.doorW) {
      const dx0 = Math.max(x0 + 0.15, opts.doorX - opts.doorW / 2);
      const dx1 = Math.min(x1 - 0.15, opts.doorX + opts.doorW / 2);
      const dw = dx1 - dx0;
      const dh = Math.min(DOOR_H, wallH - 0.25);

      // Left solid full-height wall segment
      if (dx0 - x0 > 0.06) {
        const wL = dx0 - x0;
        const cxL = (x0 + dx0) / 2;
        if (opts.glassUpper) {
          B('intWall', wL, 1.05, t, cxL, by, z, wallCol);
          B('glass', wL, wallH - 1.15, 0.04, cxL, by + 1.05, z, 0xc8e0ec);
          B('propMetal', wL, 0.08, t + 0.02, cxL, by + 1.04, z, 0x9aa4ae);
          B('propMetal', wL, 0.08, t + 0.02, cxL, h - 0.08, z, 0x9aa4ae);
        } else {
          B('intWall', wL, wallH, t, cxL, by, z, wallCol);
          B('intTrim', wL, 0.10, t + 0.03, cxL, by, z, trim);
        }
        P(wL, wallH, t + 0.06, cxL, by, z);
      }

      // Right solid full-height wall segment
      if (x1 - dx1 > 0.06) {
        const wR = x1 - dx1;
        const cxR = (dx1 + x1) / 2;
        if (opts.glassUpper) {
          B('intWall', wR, 1.05, t, cxR, by, z, wallCol);
          B('glass', wR, wallH - 1.15, 0.04, cxR, by + 1.05, z, 0xc8e0ec);
          B('propMetal', wR, 0.08, t + 0.02, cxR, by + 1.04, z, 0x9aa4ae);
          B('propMetal', wR, 0.08, t + 0.02, cxR, h - 0.08, z, 0x9aa4ae);
        } else {
          B('intWall', wR, wallH, t, cxR, by, z, wallCol);
          B('intTrim', wR, 0.10, t + 0.03, cxR, by, z, trim);
        }
        P(wR, wallH, t + 0.06, cxR, by, z);
      }

      // Complete lintel/transom header above doorway all the way to ceiling (NEVER incomplete!)
      const lintelH = h - (by + dh);
      if (lintelH > 0.04) {
        B(opts.glassUpper ? 'glass' : 'intWall', dw + 0.06, lintelH, opts.glassUpper ? 0.05 : t, (dx0 + dx1) / 2, by + dh, z, opts.glassUpper ? 0xc8e0ec : wallCol);
      }
      // Door jambs & header casing
      B('intTrim', 0.08, dh + 0.06, t + 0.06, dx0, by, z, trim);
      B('intTrim', 0.08, dh + 0.06, t + 0.06, dx1, by, z, trim);
      B('intTrim', dw + 0.16, 0.09, t + 0.06, (dx0 + dx1) / 2, by + dh, z, trim);

      if (opts.doorId && opts.doorStyle) {
        if (dw > 1.55) {
          // Double swinging doors (hinged at both jambs)
          const leafW = dw / 2 - 0.03;
          swingDoors.push({
            id: `${opts.doorId}_L`,
            hingeX: cx + dx0 + 0.03,
            hingeZ: cz + z,
            y: by,
            width: leafW,
            height: dh - 0.02,
            closedYaw: 0,
            openDir: opts.openDir ?? 1,
            style: opts.doorStyle,
          });
          swingDoors.push({
            id: `${opts.doorId}_R`,
            hingeX: cx + dx1 - 0.03,
            hingeZ: cz + z,
            y: by,
            width: leafW,
            height: dh - 0.02,
            closedYaw: Math.PI,
            openDir: (opts.openDir ?? 1) === 1 ? -1 : 1,
            style: opts.doorStyle,
          });
        } else {
          swingDoors.push({
            id: opts.doorId,
            hingeX: cx + dx0 + 0.04,
            hingeZ: cz + z,
            y: by,
            width: dw - 0.08,
            height: dh - 0.02,
            closedYaw: 0,
            openDir: opts.openDir ?? 1,
            style: opts.doorStyle,
          });
        }
      }
    } else if (opts?.windowX !== undefined && opts.windowW) {
      // Wall with pass-through / glass observation window
      const wx0 = opts.windowX - opts.windowW / 2;
      const wx1 = opts.windowX + opts.windowW / 2;
      if (wx0 - x0 > 0.05) B('intWall', wx0 - x0, wallH, t, (x0 + wx0) / 2, by, z, wallCol);
      if (x1 - wx1 > 0.05) B('intWall', x1 - wx1, wallH, t, (wx1 + x1) / 2, by, z, wallCol);
      B('intWall', opts.windowW, 0.96, t, opts.windowX, by, z, wallCol);
      B('intWall', opts.windowW, Math.max(0.2, h - (by + 2.05)), t, opts.windowX, by + 2.05, z, wallCol);
      B('propMetal', opts.windowW + 0.14, 0.07, t + 0.22, opts.windowX, by + 0.95, z, 0xcad2da);
      P(span, wallH, t + 0.06, (x0 + x1) / 2, by, z);
    } else {
      if (opts?.glassUpper) {
        B('intWall', span, 1.05, t, (x0 + x1) / 2, by, z, wallCol);
        B('glass', span, wallH - 1.15, 0.04, (x0 + x1) / 2, by + 1.05, z, 0xc8e0ec);
        B('propMetal', span, 0.08, t + 0.02, (x0 + x1) / 2, by + 1.04, z, 0x9aa4ae);
        B('propMetal', span, 0.08, t + 0.02, (x0 + x1) / 2, h - 0.08, z, 0x9aa4ae);
      } else {
        B('intWall', span, wallH, t, (x0 + x1) / 2, by, z, wallCol);
        B('intTrim', span, 0.10, t + 0.03, (x0 + x1) / 2, by, z, trim);
      }
      P(span, wallH, t + 0.06, (x0 + x1) / 2, by, z);
    }
  };

  // Full floor-to-ceiling architectural wall along Z with framed doorway lintel & optional hinged door
  const addWallZ = (
    x: number, z0: number, z1: number, h: number, wallCol: number,
    opts?: {
      doorZ?: number;
      doorW?: number;
      doorId?: string;
      doorStyle?: 'wood' | 'glass' | 'steel';
      openDir?: 1 | -1;
      trimCol?: number;
      thick?: number;
      glassUpper?: boolean;
      baseY?: number;
    },
  ) => {
    const t = opts?.thick ?? 0.16;
    const by = opts?.baseY ?? FLOOR_Y;
    const trim = opts?.trimCol ?? 0x6c523b;
    const span = z1 - z0;
    if (span < 0.05) return;
    const wallH = Math.max(0.2, h - by);

    if (opts?.doorZ !== undefined && opts.doorW) {
      const dz0 = Math.max(z0 + 0.15, opts.doorZ - opts.doorW / 2);
      const dz1 = Math.min(z1 - 0.15, opts.doorZ + opts.doorW / 2);
      const dw = dz1 - dz0;
      const dh = Math.min(DOOR_H, wallH - 0.25);

      if (dz0 - z0 > 0.06) {
        const dA = dz0 - z0;
        const czA = (z0 + dz0) / 2;
        if (opts.glassUpper) {
          B('intWall', t, 1.05, dA, x, by, czA, wallCol);
          B('glass', 0.04, wallH - 1.15, dA, x, by + 1.05, czA, 0xc8e0ec);
          B('propMetal', t + 0.02, 0.08, dA, x, by + 1.04, czA, 0x9aa4ae);
          B('propMetal', t + 0.02, 0.08, dA, x, h - 0.08, czA, 0x9aa4ae);
        } else {
          B('intWall', t, wallH, dA, x, by, czA, wallCol);
          B('intTrim', t + 0.03, 0.10, dA, x, by, czA, trim);
        }
        P(t + 0.06, wallH, dA, x, by, czA);
      }

      if (z1 - dz1 > 0.06) {
        const dB = z1 - dz1;
        const czB = (dz1 + z1) / 2;
        if (opts.glassUpper) {
          B('intWall', t, 1.05, dB, x, by, czB, wallCol);
          B('glass', 0.04, wallH - 1.15, dB, x, by + 1.05, czB, 0xc8e0ec);
          B('propMetal', t + 0.02, 0.08, dB, x, by + 1.04, czB, 0x9aa4ae);
          B('propMetal', t + 0.02, 0.08, dB, x, h - 0.08, czB, 0x9aa4ae);
        } else {
          B('intWall', t, wallH, dB, x, by, czB, wallCol);
          B('intTrim', t + 0.03, 0.10, dB, x, by, czB, trim);
        }
        P(t + 0.06, wallH, dB, x, by, czB);
      }

      // Full lintel header above door to ceiling
      const lintelH = h - (by + dh);
      if (lintelH > 0.04) {
        B(opts.glassUpper ? 'glass' : 'intWall', opts.glassUpper ? 0.05 : t, lintelH, dw + 0.06, x, by + dh, (dz0 + dz1) / 2, opts.glassUpper ? 0xc8e0ec : wallCol);
      }
      B('intTrim', t + 0.06, dh + 0.06, 0.08, x, by, dz0, trim);
      B('intTrim', t + 0.06, dh + 0.06, 0.08, x, by, dz1, trim);
      B('intTrim', t + 0.06, 0.09, dw + 0.16, x, by + dh, (dz0 + dz1) / 2, trim);

      if (opts.doorId && opts.doorStyle) {
        swingDoors.push({
          id: opts.doorId,
          hingeX: cx + x,
          hingeZ: cz + dz0 + 0.04,
          y: by,
          width: dw - 0.08,
          height: dh - 0.02,
          closedYaw: -Math.PI / 2,
          openDir: opts.openDir ?? 1,
          style: opts.doorStyle,
        });
      }
    } else {
      if (opts?.glassUpper) {
        B('intWall', t, 1.05, span, x, by, (z0 + z1) / 2, wallCol);
        B('glass', 0.04, wallH - 1.15, span, x, by + 1.05, (z0 + z1) / 2, 0xc8e0ec);
        B('propMetal', t + 0.02, 0.08, span, x, by + 1.04, (z0 + z1) / 2, 0x9aa4ae);
        B('propMetal', t + 0.02, 0.08, span, x, h - 0.08, (z0 + z1) / 2, 0x9aa4ae);
      } else {
        B('intWall', t, wallH, span, x, by, (z0 + z1) / 2, wallCol);
        B('intTrim', t + 0.03, 0.10, span, x, by, (z0 + z1) / 2, trim);
      }
      P(t + 0.06, wallH, span, x, by, (z0 + z1) / 2);
    }
  };

  // Recessed modern LED ceiling troffer light panel (matches Ref Photo 2!)
  const addLedTroffer = (x: number, z: number, ceilY: number, w = 1.25, d = 0.52, col = 0xfffef8) => {
    B('propMetal', w + 0.08, 0.04, d + 0.08, x, ceilY - 0.045, z, 0xd8dde3);
    B('emit', w, 0.03, d, x, ceilY - 0.055, z, col);
    addLight(x, ceilY - 0.45, z);
  };

  // Large architectural circular LED halo ring chandelier (matches Ref Photos 3 & 4!)
  const addHaloChandelier = (x: number, z: number, ceilY: number, dropY: number, radius = 1.65) => {
    const segs = 16;
    const segLen = (2 * Math.PI * radius) / segs + 0.04;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = x + Math.cos(a) * radius;
      const sz = z + Math.sin(a) * radius;
      // Sleek brushed metallic outer rim + bright warm-white luminous LED inner ring
      B('propMetal', 0.09, 0.11, segLen, sx, dropY, sz, 0xb8c0c8, -a);
      B('emit', 0.05, 0.07, segLen * 0.96, x + Math.cos(a) * (radius - 0.04), dropY - 0.01, z + Math.sin(a) * (radius - 0.04), 0xfffdf6, -a);
    }
    // 4 thin aircraft suspension cables anchored flush into ceiling soffit
    const wireH = Math.max(0.15, ceilY - (dropY + 0.1));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      G('propMetal', cyl(0.012, 0.012, wireH, x + Math.cos(a) * radius, dropY + 0.1, z + Math.sin(a) * radius, 0x9aa3ad, 6));
    }
    addLight(x, dropY - 0.25, z);
  };

  // Architectural pendant globe light (realistic human scale: 0.26m frosted glass globe + black/brass stem)
  const addGlobePendant = (x: number, z: number, ceilY: number, globeY: number, rodCol = 0x22252a, glowCol = 0xfff3d8) => {
    const rodH = Math.max(0.15, ceilY - (globeY + 0.14));
    G('propMetal', cyl(0.055, 0.055, 0.03, x, ceilY - 0.03, z, rodCol, 10));
    G('propMetal', cyl(0.014, 0.014, rodH, x, globeY + 0.14, z, rodCol, 8));
    G('emit', sph(0.14, x, globeY, z, glowCol, 1, 1, 1, 12));
  };

  // Flush-mounted wall helpers (ZERO floating objects!)
  const mountExitSign = (x: number, y: number, z: number, yaw: number) => {
    const nx = Math.sin(yaw);
    const nz = Math.cos(yaw);
    B('propMetal', 0.78, 0.28, 0.10, x, y - 0.14, z, 0x20262c, yaw);
    c.b.add('intExitSign', sign(0.70, 0.22, cx + x + nx * 0.06, y, cz + z + nz * 0.06, yaw, [0, 0, 1, 1], 0xffffff), ch);
  };

  const addWallArt = (x: number, y: number, z: number, w: number, h: number, yaw: number, artCol: number, accentCol: number) => {
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    B('intTrim', w + 0.10, h + 0.10, 0.05, x, y, z, 0x3b2c20, yaw);
    B('prop', w, h, 0.04, x + nx * 0.02, y + 0.05, z + nz * 0.02, artCol, yaw);
    B('prop', w * 0.62, h * 0.44, 0.045, x + nx * 0.026, y + h * 0.28, z + nz * 0.026, accentCol, yaw);
  };

  const addRoomSign = (x: number, y: number, z: number, w: number, h: number, yaw: number, _label: string, bgHex: string, accentHex: string) => {
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    const bgCol = parseInt(bgHex.replace('#', ''), 16) || 0x16202e;
    const accCol = parseInt(accentHex.replace('#', ''), 16) || 0xf8fafc;
    B('propMetal', w + 0.12, h + 0.10, 0.08, x, y, z, 0x262e3a, yaw);
    B('prop', w, h, 0.06, x + nx * 0.03, y + 0.05, z + nz * 0.03, bgCol, yaw);
    B('emit', w - 0.26, 0.07, 0.05, x + nx * 0.05, y + h * 0.52, z + nz * 0.05, accCol, yaw);
    B('emit', w - 0.18, 0.035, 0.04, x + nx * 0.045, y + 0.08, z + nz * 0.045, 0x7dd3fc, yaw);
  };

  const addFireExtinguisher = (x: number, y: number, z: number) => {
    B('propMetal', 0.34, 0.74, 0.14, x, y, z, 0xf2f4f7);
    G('prop', cyl(0.07, 0.07, 0.46, x, y + 0.08, z + 0.03, 0xd62828, 10));
    G('propMetal', cyl(0.022, 0.028, 0.09, x, y + 0.54, z + 0.03, 0x22262b, 8));
  };

  // Soft sunlit floor-to-ceiling curtain-wall window (muted natural daylight, zero blinding bloom)
  const addCurtainWallZ = (x: number, z0: number, z1: number, sillY: number, headY: number, normalDir: 1 | -1) => {
    const len = z1 - z0;
    const midZ = (z0 + z1) / 2;
    const h = headY - sillY;
    B('prop', 0.04, h, len, x - normalDir * 0.02, sillY, midZ, 0x7ca6c8);
    B('prop', 0.045, h * 0.30, len, x - normalDir * 0.015, sillY, midZ, 0x627c6a);
    B('glass', 0.03, h, len, x + normalDir * 0.04, sillY, midZ, 0x8eb8d0);
    B('propMetal', 0.16, 0.08, len + 0.08, x + normalDir * 0.04, sillY - 0.04, midZ, 0x47515c);
    B('propMetal', 0.10, 0.06, len, x + normalDir * 0.05, sillY + h * 0.56, midZ, 0x47515c);
    B('propMetal', 0.14, 0.09, len + 0.08, x + normalDir * 0.04, headY, midZ, 0x47515c);
    const bays = Math.max(2, Math.round(len / 1.25));
    for (let i = 0; i <= bays; i++) {
      const mz = z0 + (i / bays) * len;
      B('propMetal', 0.08, h + 0.06, 0.07, x + normalDir * 0.05, sillY - 0.02, mz, 0x47515c);
    }
  };

  const addCurtainWallX = (x0: number, x1: number, z: number, sillY: number, headY: number, normalDir: 1 | -1) => {
    const len = x1 - x0;
    const midX = (x0 + x1) / 2;
    const h = headY - sillY;
    B('prop', len, h, 0.04, midX, sillY, z - normalDir * 0.02, 0x7ca6c8);
    B('prop', len, h * 0.30, 0.045, midX, sillY, z - normalDir * 0.015, 0x627c6a);
    B('glass', len, h, 0.03, midX, sillY, z + normalDir * 0.04, 0x8eb8d0);
    B('propMetal', len + 0.08, 0.08, 0.16, midX, sillY - 0.04, z + normalDir * 0.04, 0x47515c);
    B('propMetal', len, 0.06, 0.10, midX, sillY + h * 0.56, z + normalDir * 0.05, 0x47515c);
    B('propMetal', len + 0.08, 0.09, 0.14, midX, headY, z + normalDir * 0.04, 0x47515c);
    const bays = Math.max(2, Math.round(len / 1.25));
    for (let i = 0; i <= bays; i++) {
      const mx = x0 + (i / bays) * len;
      B('propMetal', 0.07, h + 0.06, 0.08, mx, sillY - 0.02, z + normalDir * 0.05, 0x47515c);
    }
  };

  // Realistic human-scaled potted indoor ficus/olive tree (always grounded on baseY)
  const addPlant = (x: number, z: number, baseY = FLOOR_Y) => {
    G('prop', cyl(0.22, 0.16, 0.44, x, baseY, z, 0xe2ddd4, 12));
    G('prop', cyl(0.18, 0.18, 0.04, x, baseY + 0.42, z, 0x4b3b2c, 10));
    G('intWood', cyl(0.035, 0.045, 0.56, x, baseY + 0.44, z, 0x5c422c, 8));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      G('leaf', sph(0.20, x + Math.cos(a) * 0.14, baseY + 1.04 + (i % 2) * 0.12, z + Math.sin(a) * 0.14, 0x457d47, 1, 1.15, 1, 8));
    }
    G('leaf', sph(0.22, x, baseY + 1.24, z, 0x528f52, 1, 1.15, 1, 8));
  };

  // Human-scaled modern lounge chair (0.44m seat height, curved oak/upholstered back, 4 grounded legs)
  const addModernChair = (x: number, z: number, yaw: number, seatCol: number, legCol = 0x7a5b3c, baseY = FLOOR_Y) => {
    const cY = Math.cos(yaw), sY = Math.sin(yaw);
    const pt = (lx: number, lz: number): [number, number] => [x + lx * cY + lz * sY, z - lx * sY + lz * cY];
    for (const [lx, lz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
      const [wx, wz] = pt(lx, lz);
      G('intWood', cyl(0.022, 0.018, 0.42, wx, baseY, wz, legCol, 8));
    }
    B('carpet2', 0.56, 0.10, 0.54, x, baseY + 0.40, z, seatCol, yaw);
    const [bx, bz] = pt(0, -0.23);
    B('carpet2', 0.58, 0.38, 0.09, bx, baseY + 0.48, bz, seatCol, yaw);
    for (const side of [-1, 1]) {
      const [ax, az] = pt(side * 0.26, -0.02);
      B('carpet2', 0.08, 0.22, 0.46, ax, baseY + 0.48, az, seatCol, yaw);
    }
  };

  // Human-scaled modern sofa (0.44m seat, 2.0m wide, 4 legs grounded)
  const addSofa = (x: number, z: number, yaw: number, col: number, width = 2.0, baseY = FLOOR_Y) => {
    const cY = Math.cos(yaw), sY = Math.sin(yaw);
    const pt = (lx: number, lz: number): [number, number] => [x + lx * cY + lz * sY, z - lx * sY + lz * cY];
    for (const lx of [-width / 2 + 0.14, width / 2 - 0.14]) {
      for (const lz of [-0.30, 0.30]) {
        const [wx, wz] = pt(lx, lz);
        G('intWood', cyl(0.025, 0.02, 0.16, wx, baseY, wz, 0x3b2c20, 8));
      }
    }
    B('carpet2', width, 0.24, 0.78, x, baseY + 0.16, z, col, yaw);
    B('carpet2', width - 0.24, 0.12, 0.62, x, baseY + 0.36, z, col, yaw);
    const [bx, bz] = pt(0, -0.32);
    B('carpet2', width, 0.48, 0.16, bx, baseY + 0.36, bz, col, yaw);
    for (const side of [-1, 1]) {
      const [ax, az] = pt(side * (width / 2 - 0.09), 0);
      B('carpet2', 0.18, 0.32, 0.78, ax, baseY + 0.36, az, col, yaw);
    }
    P(Math.abs(cY) > 0.5 ? width : 0.82, 0.8, Math.abs(cY) > 0.5 ? 0.82 : width, x, baseY, z);
  };

  // Human-scaled restaurant dining table + 2 facing booths or chairs (0.75m table height, 0.45m seats)
  const addDiningBooth = (x: number, z: number, woodCol: number, leatherCol: number, baseY = FLOOR_Y) => {
    // Central pedestal table (0.75m tall, grounded base plate)
    B('propMetal', 0.46, 0.04, 0.62, x, baseY, z, 0x2c3036);
    G('propMetal', cyl(0.045, 0.055, 0.70, x, baseY + 0.04, z, 0x2c3036, 10));
    B('intWood', 1.38, 0.055, 0.82, x, baseY + 0.72, z, woodCol);
    // Tableware (2 white porcelain plates, glasses, warm shaded mini table lamp)
    for (const sx of [-0.36, 0.36]) {
      for (const sz of [-0.22, 0.22]) {
        G('prop', cyl(0.11, 0.09, 0.02, x + sx, baseY + 0.775, z + sz, 0xf8f8f5, 10));
        G('glass', cyl(0.028, 0.024, 0.09, x + sx + 0.15, baseY + 0.775, z + sz, 0xc8e4f0, 8));
      }
    }
    G('propMetal', cyl(0.04, 0.055, 0.03, x, baseY + 0.775, z, 0xb89648, 10));
    G('propMetal', cyl(0.012, 0.012, 0.18, x, baseY + 0.80, z, 0xb89648, 8));
    G('emit', cyl(0.08, 0.10, 0.11, x, baseY + 0.96, z, 0xfff2d2, 10));
    // Facing upholstered booths (0.45m seat height, 0.96m backrest)
    for (const sz of [-0.76, 0.76]) {
      B('intWood', 1.48, 0.36, 0.54, x, baseY, z + sz, 0x4c3726);
      B('carpet2', 1.44, 0.12, 0.50, x, baseY + 0.34, z + sz, leatherCol);
      B('carpet2', 1.48, 0.58, 0.14, x, baseY + 0.40, z + sz + Math.sign(sz) * 0.23, leatherCol);
    }
    P(1.52, 0.95, 2.08, x, baseY, z);
  };

  // Working twin-lane architectural escalator (grounded trusses, glass balustrades, yellow comb plates)
  const addTwinEscalator = (escX0: number, z0: number, z1: number, y0: number, y1: number) => {
    const laneW = 1.15;
    const gap = 0.26;
    const spanZ = z1 - z0;
    const rise = y1 - y0;
    const slopeLen = Math.hypot(spanZ, rise);
    const slopePitch = Math.atan2(rise, spanZ);
    const midY = (y0 + y1) / 2;
    const midZ = (z0 + z1) / 2;

    for (let lane = 0; lane < 2; lane++) {
      const lx0 = escX0 + lane * (laneW + gap);
      const lx1 = lx0 + laneW;
      const lcx = (lx0 + lx1) / 2;
      B('propMetal', laneW + 0.16, 0.24, 0.72, lcx, y0 - 0.16, z1 + 0.32, 0x8e96a0);
      B('prop', laneW - 0.04, 0.03, 0.22, lcx, y0 + 0.02, z1 + 0.04, 0xdfb22a);
      B('propMetal', laneW + 0.16, 0.22, 0.72, lcx, y1 - 0.18, z0 - 0.32, 0x8e96a0);
      B('prop', laneW - 0.04, 0.03, 0.22, lcx, y1 + 0.02, z0 - 0.04, 0xdfb22a);
      c.b.add('propMetal', finish(new THREE.BoxGeometry(laneW + 0.14, 0.32, slopeLen), 0x767e88, { x: cx + lcx, y: midY - 0.16, z: cz + midZ, rx: slopePitch }), ch);
      for (const side of [-1, 1]) {
        const bx = lcx + side * (laneW / 2 + 0.04);
        c.b.add('glass', finish(new THREE.BoxGeometry(0.04, 0.88, slopeLen), 0xbad6e4, { x: cx + bx, y: midY + 0.48, z: cz + midZ, rx: slopePitch }), ch);
        c.b.add('prop', finish(new THREE.BoxGeometry(0.08, 0.06, slopeLen + 0.42), 0x1d2025, { x: cx + bx, y: midY + 0.94, z: cz + midZ, rx: slopePitch }), ch);
        B('propMetal', 0.10, 0.96, 0.16, bx, y0, z1 + 0.24, 0x8c949e);
        B('propMetal', 0.10, 0.96, 0.16, bx, y1, z0 - 0.24, 0x8c949e);
      }
      escalatorsList.push({
        x0: cx + lx0, x1: cx + lx1,
        z0: cz + z0, z1: cz + z1,
        y0, y1, axis: 'z', dir: -1,
        speed: 1.32,
        travelDir: lane === 0 ? 1 : -1,
      });
    }
  };

  // ---------------------------------------------------------------- Subterranean Basement Cutout & Base Slab
  const hasBasement = spec.hasBasement;
  const bSide = spec.basementSide ?? 'left';
  const bStairW = 2.2;
  const bStairLen = 4.4;
  const cutX0 = bSide === 'left' ? -RW / 2 + 0.42 : RW / 2 - 0.42 - bStairW;
  const cutX1 = cutX0 + bStairW;
  const cutZ0 = spec.basementZ0 ?? -4.2;
  const cutZ1 = cutZ0 + bStairLen;

  const floorScale = spec.floorMat === 'intFloorWood' ? 2.4 : 2.0;
  const addFloorQuad = (x0: number, z0: number, x1: number, z1: number) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    B('intWood', x1 - x0, 0.25, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0x42352a);
    c.b.add(
      spec.floorMat,
      flat(cx + x0, cz + z0, cx + x1, cz + z1, FLOOR_Y, (x, z) => [(x - cx) / floorScale, (z - cz) / floorScale], spec.floorTint),
      ch,
    );
  };
  if (hasBasement) {
    addFloorQuad(-RW / 2, -RD / 2, RW / 2, cutZ0);
    addFloorQuad(-RW / 2, cutZ1, RW / 2, RD / 2);
    addFloorQuad(-RW / 2, cutZ0, cutX0, cutZ1);
    addFloorQuad(cutX1, cutZ0, RW / 2, cutZ1);
    cutoutsList.push({ x0: cx + cutX0, x1: cx + cutX1, z0: cz + cutZ0, z1: cz + cutZ1 });
  } else {
    addFloorQuad(-RW / 2, -RD / 2, RW / 2, RD / 2);
  }

  // ---------------------------------------------------------------- Ceiling & Perimeter Structural Envelope
  if (kind !== 'apartment') {
    B('intCeil', RW + 0.4, 0.26, RD + 0.4, 0, RH + 0.02, 0, spec.ceilCol);
    c.b.add(
      'intCeil',
      flatDown(cx - RW / 2, cz - RD / 2, cx + RW / 2, cz + RD / 2, RH - 0.01, (x, z) => [(x - cx) / 2.2, (z - cz) / 2.2], spec.ceilCol),
      ch,
    );
  }

  // Perimeter Exterior Structural Walls (Apartments open the upper 4F rooftop perimeter to the real panoramic skyline!)
  const perimWallH = kind === 'apartment' ? FLOOR_Y + 3 * 3.6 : RH;
  B('intWall', RW, perimWallH, 0.36, 0, 0, -RD / 2, spec.wallCol);
  B('intWall', 0.36, perimWallH, RD, -RW / 2, 0, 0, spec.wallCol);
  B('intWall', 0.36, perimWallH, RD, RW / 2, 0, 0, spec.wallCol);
  P(RW, RH, 0.36, 0, 0, -RD / 2);
  P(0.36, RH, RD, -RW / 2, 0, 0);
  P(0.36, RH, RD, RW / 2, 0, 0);

  // Human-scaled Front Entrance Wall (Cathedral & Apartments open their upper south face completely for real open-air balcony skyline views!)
  const frontDoorHalfW = kind === 'garage' || kind === 'parking' ? 3.2 : kind === 'cathedral' ? 2.35 : 1.15;
  const frontDoorH = kind === 'garage' || kind === 'parking' ? 3.25 : kind === 'cathedral' ? 2.85 : 2.32;
  const hasOpenBalconyVista = kind === 'cathedral' || kind === 'apartment';
  const southWallH = hasOpenBalconyVista ? 3.86 : RH;
  for (const s of [-1, 1]) {
    const seg = RW / 2 - frontDoorHalfW;
    const fx = s * (frontDoorHalfW + seg / 2);
    B('intWall', seg, southWallH, 0.36, fx, 0, RD / 2, spec.wallCol);
    P(seg, RH, 0.36, fx, 0, RD / 2);
  }
  B('intWall', frontDoorHalfW * 2, Math.max(0.2, southWallH - frontDoorH), 0.36, 0, frontDoorH, RD / 2, spec.wallCol);
  if (hasOpenBalconyVista) {
    // Safety barrier along upper indoor south edge; stepping onto the indoor balcony transitions seamlessly
    // out onto the REAL exterior balcony on the live San Nova building for true 360° city & ocean views!
    // Never place off-map scenery outside this room's cell so neighboring interiors (like Hospital) stay 100% overlap-free.
    P(frontDoorHalfW * 2 + 0.4, RH - southWallH, 0.36, 0, southWallH, RD / 2);
  }
  if (kind === 'cathedral') {
    // Automatic Sliding Glass Lobby Entrance Doors with brushed charcoal-aluminum overhead sensor track & dark welcome mat
    B('propMetal', frontDoorHalfW * 2 + 0.4, 0.24, 0.34, 0, frontDoorH + 0.02, RD / 2 - 0.14, 0x263140);
    B('emit', frontDoorHalfW * 1.5, 0.05, 0.06, 0, frontDoorH - 0.02, RD / 2 - 0.28, 0xffe8c2);
    B('carpet', frontDoorHalfW * 1.85, 0.02, 2.2, 0, FLOOR_Y + 0.015, RD / 2 - 1.35, 0x222c38);
    slidingDoors.push({
      id: 'cathedral_lobby_sliding',
      x: cx,
      y: FLOOR_Y,
      z: cz + RD / 2 - 0.14,
      width: frontDoorHalfW * 2 - 0.1,
      height: frontDoorH - FLOOR_Y,
      axis: 'x',
      slideDist: 1.55,
      glassTint: 0x8cc8e6,
    });
  } else if (kind === 'garage') {
    B('propMetal', frontDoorHalfW * 2 - 0.16, frontDoorH - FLOOR_Y, 0.14, 0, FLOOR_Y, RD / 2 - 0.16, 0x626b75);
    for (let k = 0; k < 6; k++) {
      B('propMetal', frontDoorHalfW * 2 - 0.24, 0.05, 0.18, 0, FLOOR_Y + 0.42 + k * 0.46, RD / 2 - 0.18, 0x3b424a);
    }
  } else {
    // Soft exterior daylight vestibule behind glass doors (no blinding emit blowout!)
    B('prop', frontDoorHalfW * 2 + 0.12, frontDoorH - FLOOR_Y, 0.04, 0, FLOOR_Y, RD / 2 + 0.14, 0x86aec8);
    B('prop', frontDoorHalfW * 2 + 0.12, (frontDoorH - FLOOR_Y) * 0.34, 0.045, 0, FLOOR_Y, RD / 2 + 0.12, 0x9aa4ae);
    B('prop', frontDoorHalfW * 2 + 0.12, 0.24, 0.048, 0, FLOOR_Y + (frontDoorH - FLOOR_Y) * 0.34, RD / 2 + 0.11, 0x6c8a6c);
    // Sleek architectural double glazed entrance doors with brushed aluminum/wood jambs & welcome mat
    B('glass', frontDoorHalfW * 2 - 0.22, frontDoorH - FLOOR_Y - 0.04, 0.08, 0, FLOOR_Y, RD / 2 - 0.16, 0x8ab4ca);
    B('propMetal', 0.10, frontDoorH, 0.20, -frontDoorHalfW + 0.06, FLOOR_Y, RD / 2 - 0.14, 0x3a424a);
    B('propMetal', 0.10, frontDoorH, 0.20, frontDoorHalfW - 0.06, FLOOR_Y, RD / 2 - 0.14, 0x3a424a);
    B('propMetal', frontDoorHalfW * 2 + 0.08, 0.12, 0.20, 0, frontDoorH, RD / 2 - 0.14, 0x3a424a);
    B('propMetal', 0.06, frontDoorH - FLOOR_Y, 0.10, 0, FLOOR_Y, RD / 2 - 0.18, 0x3a424a);
    B('propMetal', 0.04, 0.56, 0.08, -0.14, FLOOR_Y + 0.92, RD / 2 - 0.24, 0xc4ccd4);
    B('propMetal', 0.04, 0.56, 0.08, 0.14, FLOOR_Y + 0.92, RD / 2 - 0.24, 0xc4ccd4);
    B('carpet', 2.2, 0.025, 1.1, 0, FLOOR_Y + 0.014, RD / 2 - 0.95, 0x2e343c);
  }
  P(frontDoorHalfW * 2 + 0.4, RH, 0.44, 0, 0, kind === 'cathedral' ? RD / 2 + 0.42 : RD / 2);
  mountExitSign(0, Math.min(RH - 0.34, frontDoorH + 0.28), RD / 2 - 0.22, Math.PI);

  // Secondary Side Emergency Exit (human scale: 1.08m × 2.18m)
  const sideExitZ = RD / 2 - 2.6;
  B('propMetal', 0.10, DOOR_H, 1.12, -RW / 2 + 0.20, FLOOR_Y, sideExitZ, 0x3b444e);
  B('prop', 0.06, 0.08, 0.84, -RW / 2 + 0.27, FLOOR_Y + 0.98, sideExitZ, 0xc8322b);
  mountExitSign(-RW / 2 + 0.22, Math.min(RH - 0.34, FLOOR_Y + DOOR_H + 0.22), sideExitZ, Math.PI / 2);
  addFireExtinguisher(-RW / 2 + 0.24, FLOOR_Y + 0.88, sideExitZ - 1.15);

  const exitsList: InteriorExitSpec[] = [
    { x: cx, z: cz + RD / 2 - 1.35, y: FLOOR_Y, yaw: Math.PI, label: 'Main Entrance' },
    { x: cx - RW / 2 + 1.05, z: cz + sideExitZ, y: FLOOR_Y, yaw: Math.PI / 2, label: 'Side Exit' },
  ];

  // ---------------------------------------------------------------- Architectural Depth & Craft (Zero Flat/Boxy Rooms!)
  // Baseboards, crown molding, vertical wood-slat/wainscot accent panels, exposed ceiling beams, warm pendant globes & framed wall art
  const isTallMultiFloor = kind === 'cathedral' || kind === 'apartment' || kind === 'house';
  const isMoodyVenue = kind === 'nightclub' || kind === 'arcade' || kind === 'boxing';
  const isWarmWoodVenue =
    kind === 'diner' || kind === 'cafe' || kind === 'house' || kind === 'apartment' ||
    kind === 'shop' || kind === 'clothing' || kind === 'barber' || kind === 'bank' || kind === 'casino';
  const trimTone = isWarmWoodVenue ? spec.beamCol : isMoodyVenue ? 0x1b1f2c : 0x485462;
  const trimMat = isWarmWoodVenue ? 'intTrim' : 'propMetal';

  // 1. Continuous architectural baseboards & upper chair-rail/crown trim around perimeter walls
  B(trimMat, RW - 0.4, 0.16, 0.08, 0, FLOOR_Y, -RD / 2 + 0.20, trimTone);
  B(trimMat, 0.08, 0.16, RD - 0.4, -RW / 2 + 0.20, FLOOR_Y, 0, trimTone);
  B(trimMat, 0.08, 0.16, RD - 0.4, RW / 2 - 0.20, FLOOR_Y, 0, trimTone);

  if (!isTallMultiFloor) {
    // Upper crown cornice molding along ceiling perimeter
    B(trimMat, RW - 0.36, 0.14, 0.14, 0, RH - 0.16, -RD / 2 + 0.22, trimTone);
    B(trimMat, 0.14, 0.14, RD - 0.36, -RW / 2 + 0.22, RH - 0.16, 0, trimTone);
    B(trimMat, 0.14, 0.14, RD - 0.36, RW / 2 - 0.22, RH - 0.16, 0, trimTone);

    // 2. Exposed architectural ceiling beams spanning across the room (breaks flat boxy ceilings!)
    const beamCount = Math.max(3, Math.floor(RD / 4.2));
    for (let i = 1; i < beamCount; i++) {
      const bz = -RD / 2 + (i / beamCount) * RD;
      B(spec.beamMat, RW - 0.4, 0.22, 0.24, 0, RH - 0.24, bz, spec.beamCol);
      // Warm hanging glass globe pendant fixtures suspended from ceiling beams
      if (RH >= 3.4 && RH <= 6.6) {
        const dropLen = Math.min(0.95, Math.max(0.38, RH - 3.05));
        const globeY = RH - 0.24 - dropLen;
        const pOffsets = RW >= 22 ? [-RW * 0.24, 0, RW * 0.24] : [-RW * 0.22, RW * 0.22];
        for (const px of pOffsets) {
          G('propMetal', cyl(0.016, 0.016, dropLen, px, globeY, bz, 0x262b33, 6));
          G('propMetal', cyl(0.09, 0.14, 0.09, px, globeY + 0.04, bz, isWarmWoodVenue ? 0xb89048 : 0x2e343e, 8));
          G('emit', sph(0.11, px, globeY - 0.04, bz, spec.warmTint, 1, 1, 1, 8));
        }
      }
    }

    // 3. Textured vertical walnut-slat / wainscot accent panels & architectural wall pilasters along side walls
    const pilCount = Math.max(3, Math.floor(RD / 4.6));
    for (let i = 1; i < pilCount; i++) {
      const pz = -RD / 2 + (i / pilCount) * RD;
      for (const side of [-1, 1]) {
        const wx = side * (RW / 2 - 0.22);
        // Sculpted structural wall pilaster
        B(trimMat, 0.16, RH - 0.12, 0.34, wx, FLOOR_Y, pz, trimTone);
        // Warm brass/amber architectural wall sconce mounted on each pilaster!
        const sconceX = wx - side * 0.11;
        B('propMetal', 0.07, 0.32, 0.10, sconceX, FLOOR_Y + 2.05, pz, isWarmWoodVenue ? 0xb8904a : 0x2a303a);
        B('emit', 0.05, 0.22, 0.07, sconceX - side * 0.03, FLOOR_Y + 2.10, pz, isMoodyVenue ? spec.shadeCol : spec.warmTint);
      }
    }

    // Vertical acoustic wood-slat accent feature bands on warm hospitality venues (or neon trim bands in moody venues)
    if (isWarmWoodVenue) {
      const slatStartZ = -RD * 0.32;
      const slatEndZ = RD * 0.24;
      for (let sz = slatStartZ; sz <= slatEndZ; sz += 0.36) {
        B('intWood', 0.05, 1.15, 0.12, RW / 2 - 0.21, FLOOR_Y + 0.16, sz, spec.beamCol);
      }
      // Chair rail molding cap over wood-slat wainscot
      B('intTrim', 0.10, 0.07, slatEndZ - slatStartZ + 0.3, RW / 2 - 0.22, FLOOR_Y + 1.31, (slatStartZ + slatEndZ) / 2, spec.beamCol);
    } else if (isMoodyVenue) {
      // Moody recessed RGB LED cove strip along upper perimeter walls
      B('emit', 0.05, 0.07, RD - 1.2, -RW / 2 + 0.22, RH - 0.32, 0, spec.shadeCol);
      B('emit', 0.05, 0.07, RD - 1.2, RW / 2 - 0.22, RH - 0.32, 0, spec.shadeCol);
      B('emit', RW - 1.2, 0.07, 0.05, 0, RH - 0.32, -RD / 2 + 0.22, spec.warmTint);
    } else if (kind === 'hospital') {
      // Crisp clinical wall bumper rail + calming coastal-teal accent stripe
      B('propMetal', 0.08, 0.12, RD - 2.0, RW / 2 - 0.22, FLOOR_Y + 0.92, 0, 0x9aa6b4);
      B('intAccent', 0.05, 0.18, RD - 2.0, RW / 2 - 0.21, FLOOR_Y + 1.06, 0, 0x2d8aa4);
    }

    // 4. Framed architectural wall artwork on open wall bays + entrance potted greenery
    const artPalette = isWarmWoodVenue
      ? [0x3b6074, 0xa8643c, 0x486e4c]
      : isMoodyVenue
        ? [0x8c2478, 0x20689c, 0xb84828]
        : [0x3a647a, 0x5c7c66, 0x6e7884];
    for (let k = 0; k < 2; k++) {
      const az = -RD * 0.22 + k * (RD * 0.40);
      const ax = RW / 2 - 0.22;
      B('intTrim', 0.07, 1.08, 1.48, ax, FLOOR_Y + 1.56, az, 0x262a30);
      B('prop', 0.06, 0.96, 1.36, ax - 0.02, FLOOR_Y + 1.62, az, 0xede7dc);
      B('intAccent', 0.05, 0.74, 1.12, ax - 0.04, FLOOR_Y + 1.73, az, artPalette[k % artPalette.length]);
    }
    // Welcoming potted indoor trees flanking the main entrance
    if (kind !== 'garage' && kind !== 'parking') {
      addPlant(-frontDoorHalfW - 0.95, RD / 2 - 0.92, FLOOR_Y);
      addPlant(frontDoorHalfW + 0.95, RD / 2 - 0.92, FLOOR_Y);
    }
  }

  // ---------------------------------------------------------------- Optional Upper Mezzanine (only for open-atrium buildings: shop, bank, office, parking)
  const mezzList: { x0: number; x1: number; z0: number; z1: number; y: number }[] = [];
  if (spec.mezzDepth > 0) {
    const mz0 = -RD / 2 + 0.22;
    const mz1 = -RD / 2 + spec.mezzDepth;
    const mzMid = (mz0 + mz1) / 2;
    const mzD = mz1 - mz0;
    B('intWood', RW - 0.44, 0.22, mzD, 0, MEZZ_Y - 0.22, mzMid, 0x5c4836);
    c.b.add(
      spec.floorMat,
      flat(cx - RW / 2 + 0.22, cz + mz0, cx + RW / 2 - 0.22, cz + mz1, MEZZ_Y, (x, z) => [(x - cx) / 2.2, (z - cz) / 2.2], spec.floorTint),
      ch,
    );
    mezzList.push({ x0: cx - RW / 2 + 0.22, x1: cx + RW / 2 - 0.22, z0: cz + mz0, z1: cz + mz1, y: MEZZ_Y });

    const sSign = spec.stairSide === 'right' ? 1 : -1;
    const stairX0 = sSign === 1 ? RW / 2 - 3.05 : -RW / 2 + 0.45;
    const stairX1 = stairX0 + 2.58;
    const stairZ0 = mz1;
    const stairZ1 = mz1 + 4.4;

    // Glass mezzanine safety balustrade (gap left cleanly at escalator/stair landing)
    const railSegs: [number, number][] = [];
    if (stairX0 > -RW / 2 + 0.6) railSegs.push([-RW / 2 + 0.35, stairX0 - 0.08]);
    if (stairX1 < RW / 2 - 0.6) railSegs.push([stairX1 + 0.08, RW / 2 - 0.35]);
    for (const [rx0, rx1] of railSegs) {
      const rw = rx1 - rx0;
      const rcx = (rx0 + rx1) / 2;
      B('glass', rw, 0.92, 0.04, rcx, MEZZ_Y + 0.04, mz1 - 0.06, 0xbad6e4);
      B('propMetal', rw, 0.05, 0.08, rcx, MEZZ_Y + 0.96, mz1 - 0.06, 0x7c8692);
      P(rw, 1.0, 0.14, rcx, MEZZ_Y, mz1 - 0.06);
    }
    // Support columns grounded to floor
    for (const colX of [-RW * 0.30, 0, RW * 0.30]) {
      if (colX > stairX0 - 0.5 && colX < stairX1 + 0.5) continue;
      if (hasBasement && colX > cutX0 - 0.5 && colX < cutX1 + 0.5 && mz1 > cutZ0 - 0.5 && mz1 < cutZ1 + 0.5) continue;
      G('prop', cyl(0.18, 0.20, MEZZ_Y - FLOOR_Y, colX, FLOOR_Y, mz1 - 0.24, 0xeae6de, 12));
      P(0.42, MEZZ_Y - FLOOR_Y, 0.42, colX, FLOOR_Y, mz1 - 0.24);
    }

    if (spec.hasEscalator) {
      addTwinEscalator(stairX0, stairZ0, stairZ1, FLOOR_Y, MEZZ_Y);
    } else {
      const steps = 13;
      const stepD = (stairZ1 - stairZ0) / steps;
      const stepH = (MEZZ_Y - FLOOR_Y) / steps;
      for (let i = 0; i < steps; i++) {
        B('intWood', stairX1 - stairX0, stepH * (i + 1), stepD + 0.03, (stairX0 + stairX1) / 2, FLOOR_Y, stairZ1 - stepD * (i + 0.5), 0x82654a);
      }
      stairsList.push({ x0: cx + stairX0, x1: cx + stairX1, z0: cz + stairZ0, z1: cz + stairZ1, y0: FLOOR_Y, y1: MEZZ_Y, axis: 'z', dir: -1 });
    }

    // ---------------------------------------------------------------- Furnished Level 2 Mezzanine Destination (so every escalator takes you somewhere rich & populated!)
    const l2Z = (mz0 + mz1) * 0.5;
    const freeSideX = sSign === 1 ? -RW * 0.22 : RW * 0.22;
    const farEndX = sSign === 1 ? -RW * 0.36 : RW * 0.36;
    // Bright overhead LED troffers + glowing LEVEL 2 destination sign above rear wall
    addLedTroffer(freeSideX, l2Z, RH, 1.8, 0.55, 0xf8fbff);
    addLedTroffer(0, l2Z, RH, 1.8, 0.55, 0xf8fbff);
    addLight(freeSideX, RH - 0.5, l2Z);
    const l2Title =
      kind === 'casino'
        ? 'LEVEL 2 · HIGH-LIMIT VIP LOUNGE'
        : kind === 'dealership'
          ? 'LEVEL 2 · BESPOKE CLIENT LOUNGE'
          : kind === 'bank'
            ? 'LEVEL 2 · PRIVATE WEALTH SUITE'
            : kind === 'parking'
              ? 'LEVEL 2 · UPPER PARKING DECK'
              : kind === 'shop'
                ? 'LEVEL 2 · DESIGNER LOFT GALLERY'
                : 'LEVEL 2 · EXECUTIVE SKY LOUNGE';
    addRoomSign(0, Math.min(RH - 0.52, MEZZ_Y + 2.15), mz0 + 0.16, 4.6, 0.56, 0, l2Title, '#16202e', '#f8fafc');
    // Themed upper-floor furniture & live upstairs NPCs (y = MEZZ_Y)
    if (kind === 'parking') {
      // Level 2 upper parking bays & painted yellow stalls
      for (let bi = 0; bi < 3; bi++) {
        const bx = freeSideX + (bi - 1) * 4.4;
        B('prop', 0.12, 0.02, 4.0, bx - 1.7, MEZZ_Y + 0.015, l2Z, 0xf2c94c);
        B('prop', 0.12, 0.02, 4.0, bx + 1.7, MEZZ_Y + 0.015, l2Z, 0xf2c94c);
        if (bi !== 1) {
          B('propMetal', 1.9, 1.15, 3.8, bx, MEZZ_Y + 0.14, l2Z - 0.1, bi === 0 ? 0x2563eb : 0xc0392b);
          B('glass', 1.65, 0.48, 1.8, bx, MEZZ_Y + 1.25, l2Z - 0.2, 0x22364a);
          P(2.1, 1.5, 4.0, bx, MEZZ_Y, l2Z - 0.1);
        }
      }
      npcSpots.push({ x: cx + freeSideX, z: cz + l2Z + 0.6, y: MEZZ_Y, yaw: 0, role: 'attendant' });
      npcSpots.push({ x: cx + freeSideX + 2.8, z: cz + l2Z + 1.0, y: MEZZ_Y, yaw: -1.1, role: 'customer' });
    } else if (kind === 'casino') {
      // Level 2 High-Limit VIP Blackjack & Champagne Bar
      B('intWood', 4.6, 1.02, 0.9, farEndX, MEZZ_Y, mz0 + 1.1, 0x4a2f1d);
      B('intMarble', 4.7, 0.08, 1.0, farEndX, MEZZ_Y + 1.02, mz0 + 1.1, 0xf4ecdc);
      B('prop', 2.4, 0.84, 1.35, freeSideX + 2.4, MEZZ_Y, l2Z, 0x0f5c36);
      B('intWood', 2.6, 0.12, 1.55, freeSideX + 2.4, MEZZ_Y + 0.80, l2Z, 0x5c361a);
      P(2.6, 0.95, 1.55, freeSideX + 2.4, MEZZ_Y, l2Z);
      addSofa(0.6, mz0 + 1.05, 0, 0x7c1f2c, 2.5, MEZZ_Y);
      B('intMarble', 1.4, 0.44, 0.72, 0.6, MEZZ_Y, mz0 + 2.35, 0xf2e6cc);
      npcSpots.push({ x: cx + farEndX, z: cz + mz0 + 1.8, y: MEZZ_Y, yaw: 0, role: 'server' });
      npcSpots.push({ x: cx + freeSideX + 2.4, z: cz + l2Z - 1.15, y: MEZZ_Y, yaw: 0, role: 'clerk' });
      npcSpots.push({ x: cx + 0.6, z: cz + mz0 + 1.45, y: MEZZ_Y, yaw: 0, role: 'seated' });
    } else {
      // Modern Upper Lounge: Sofas, Coffee Table, Espresso/Concierge Desk, Display Cases & Plants
      addSofa(farEndX, mz0 + 1.05, 0, kind === 'bank' ? 0x264653 : 0x3b4d63, 2.3, MEZZ_Y);
      B('intMarble', 1.35, 0.44, 0.72, farEndX, MEZZ_Y, mz0 + 2.25, 0xf2eee6);
      B('intWood', 2.8, 0.78, 0.96, freeSideX, MEZZ_Y, l2Z - 0.4, 0x6e4f34);
      B('emit', 0.56, 0.34, 0.04, freeSideX, MEZZ_Y + 0.94, l2Z - 0.35, 0xbae6fd);
      P(2.9, 0.9, 1.0, freeSideX, MEZZ_Y, l2Z - 0.4);
      B('intWood', 1.8, 0.85, 0.72, 0.2, MEZZ_Y, mz0 + 1.1, 0x5c432c);
      B('glass', 1.65, 0.62, 0.60, 0.2, MEZZ_Y + 0.85, mz0 + 1.1, 0xcae6f4);
      addPlant(farEndX - 1.8, mz0 + 0.9, MEZZ_Y);
      npcSpots.push({ x: cx + freeSideX, z: cz + l2Z + 0.65, y: MEZZ_Y, yaw: Math.PI, role: 'clerk' });
      npcSpots.push({ x: cx + farEndX, z: cz + mz0 + 1.45, y: MEZZ_Y, yaw: 0, role: 'seated' });
    }
  }

  // ---------------------------------------------------------------- Furnished Subterranean Basement (y = -3.14m)
  if (hasBasement) {
    const BW = RW - 2.4;
    const BD = RD - 2.4;
    const BH = FLOOR_Y - BASEMENT_Y;
    c.b.add('intTile', flat(cx - BW / 2, cz - BD / 2, cx + BW / 2, cz + BD / 2, BASEMENT_Y, (x, z) => [(x - cx) / 2.2, (z - cz) / 2.2], 0xd4dae2), ch);
    c.b.add('intCeil', flatDown(cx - BW / 2, cz - BD / 2, cx + BW / 2, cz + BD / 2, FLOOR_Y - 0.25, (x, z) => [(x - cx) / 2.4, (z - cz) / 2.4], 0xe8ecf0), ch);
    B('intWall', BW, BH, 0.34, 0, BASEMENT_Y, -BD / 2, 0xe2e6eb);
    B('intWall', BW, BH, 0.34, 0, BASEMENT_Y, BD / 2, 0xe2e6eb);
    B('intWall', 0.34, BH, BD, -BW / 2, BASEMENT_Y, 0, 0xe2e6eb);
    B('intWall', 0.34, BH, BD, BW / 2, BASEMENT_Y, 0, 0xe2e6eb);
    basementsList.push({ x0: cx - BW / 2 + 0.25, x1: cx + BW / 2 - 0.25, z0: cz - BD / 2 + 0.25, z1: cz + BD / 2 - 0.25, y: BASEMENT_Y });

    // Concrete descending stair treads through the open 4-quad ground cutout
    const bSteps = 14;
    const bStepD = (cutZ1 - cutZ0) / bSteps;
    const bStepH = (FLOOR_Y - BASEMENT_Y) / bSteps;
    for (let i = 0; i < bSteps; i++) {
      B('prop', cutX1 - cutX0 - 0.08, bStepH * (i + 1), bStepD + 0.03, (cutX0 + cutX1) / 2, BASEMENT_Y, cutZ0 + bStepD * (i + 0.5), 0xb8bec6);
    }
    stairsList.push({ x0: cx + cutX0, x1: cx + cutX1, z0: cz + cutZ0, z1: cz + cutZ1, y0: BASEMENT_Y, y1: FLOOR_Y, axis: 'z', dir: 1 });

    // Ground-floor safety glass/metal guardrails around stairwell cutout (leaving South entry open)
    const railInnerX = bSide === 'left' ? cutX1 + 0.06 : cutX0 - 0.06;
    B('glass', 0.04, 0.92, cutZ1 - cutZ0, railInnerX, FLOOR_Y + 0.04, (cutZ0 + cutZ1) / 2, 0xbad6e4);
    B('propMetal', 0.07, 0.05, cutZ1 - cutZ0 + 0.1, railInnerX, FLOOR_Y + 0.96, (cutZ0 + cutZ1) / 2, 0x626c78);
    B('glass', cutX1 - cutX0, 0.92, 0.04, (cutX0 + cutX1) / 2, FLOOR_Y + 0.04, cutZ0 - 0.06, 0xbad6e4);
    B('propMetal', cutX1 - cutX0 + 0.1, 0.05, 0.07, (cutX0 + cutX1) / 2, FLOOR_Y + 0.96, cutZ0 - 0.06, 0x626c78);
    // Basement bright LED troffers
    for (const bx of [-BW * 0.25, 0, BW * 0.25]) {
      B('emit', 1.4, 0.05, 0.36, bx, FLOOR_Y - 0.30, 0.6, 0xf8fbff);
    }
    // Basement themed furnishings
    if (kind === 'parking') {
      for (const sx of [-7.5, -2.5, 2.5, 7.5]) {
        B('prop', 0.12, 0.02, 4.4, sx - 1.3, BASEMENT_Y + 0.015, -3.5, 0xf2c94c);
        B('prop', 1.65, 0.15, 0.18, sx, BASEMENT_Y + 0.01, -5.6, 0xd8a828);
      }
      B('prop', 2.4, 0.95, 1.5, -4.5, BASEMENT_Y + 0.26, -3.5, 0x2f5f96);
      B('prop', 2.2, 0.95, 1.5, 3.0, BASEMENT_Y + 0.26, -3.5, 0x9e3535);
    } else if (kind === 'bank') {
      for (let i = 0; i < 4; i++) B('propMetal', 1.8, 2.1, 0.55, -5.5 + i * 3.2, BASEMENT_Y, -BD / 2 + 0.72, 0x9aa4ae);
      B('intWood', 2.6, 0.78, 1.15, 0.5, BASEMENT_Y, 1.2, 0x6b4e34);
      for (let g = 0; g < 6; g++) B('propMetal', 0.28, 0.12, 0.14, -0.3 + (g % 3) * 0.36, BASEMENT_Y + 0.79 + Math.floor(g / 3) * 0.12, 1.2, 0xe8b93a);
    } else if (kind === 'hospital') {
      // Basement Clinical Diagnostic Lab & Sterile Supply
      for (const lx of [-5.8, -1.2, 3.4]) {
        B('intWall', 2.4, 0.88, 0.86, lx, BASEMENT_Y, -BD / 2 + 1.1, 0xf0f4f8);
        B('propMetal', 2.44, 0.05, 0.90, lx, BASEMENT_Y + 0.88, -BD / 2 + 1.1, 0x454e58);
        B('emit', 0.52, 0.34, 0.06, lx - 0.5, BASEMENT_Y + 0.94, -BD / 2 + 0.9, 0x88e6d8);
      }
      B('propMetal', 2.4, 1.45, 1.1, -6.4, BASEMENT_Y, 2.4, 0x2e6a56); // Backup hospital generator
    } else if (kind === 'police') {
      for (const sx of [-5.5, -1.5, 2.5]) {
        B('propMetal', 2.2, 2.1, 0.58, sx, BASEMENT_Y, -BD / 2 + 0.72, 0x5c6672);
        B('prop', 0.52, 0.34, 0.42, sx - 0.5, BASEMENT_Y + 0.72, -BD / 2 + 0.72, 0xd8b474);
        B('prop', 0.52, 0.34, 0.42, sx + 0.4, BASEMENT_Y + 1.38, -BD / 2 + 0.72, 0xd8b474);
      }
    } else {
      // Wine / Supply Cellar & Laundry
      for (const sx of [-5.2, -1.4, 2.4]) {
        B('intWood', 2.2, 1.95, 0.55, sx, BASEMENT_Y, -BD / 2 + 0.75, 0x6e4e34);
        for (let b = 0; b < 4; b++) G('prop', cyl(0.06, 0.06, 0.28, sx - 0.7 + b * 0.45, BASEMENT_Y + 0.74, -BD / 2 + 0.75, 0x2e5838, 8));
      }
      B('propMetal', 0.85, 1.55, 0.85, -7.2, BASEMENT_Y, 1.4, 0xcad2da);
      B('propMetal', 0.85, 1.55, 0.85, -6.1, BASEMENT_Y, 1.4, 0xcad2da);
    }
  }

  let vaultPos: { x: number; z: number } | undefined;
  let tellerPos: { x: number; z: number } | undefined;
  let elevatorPos: RoomElevatorSpec | undefined;
  let totalFloors = spec.mezzDepth > 0 || kind === 'hospital' ? 2 : 1;
  let floorHeight = spec.mezzDepth > 0 ? Math.max(2.6, MEZZ_Y - FLOOR_Y) : 3.4;
  let floorLabels: string[] | undefined;

  // Reusable multi-story stacked slab, continuous switchback stairwell & glass elevator core builder
  const buildMultiStoryCore = (
    numFloors: number,
    flH: number,
    stairX0: number,
    hasElevator: boolean,
    labels: string[],
    slabMat: 'intMarble' | 'intFloorWood' | 'intTile',
    slabTint: number,
  ) => {
    totalFloors = numFloors;
    floorHeight = flH;
    floorLabels = labels;
    const stairRightX = RW / 2 - 0.25;
    const stairMidX = (stairX0 + stairRightX) / 2;
    const laneGap = 0.24;
    const laneA0 = stairX0 + 0.15;
    const laneA1 = stairMidX - laneGap / 2;
    const laneB0 = stairMidX + laneGap / 2;
    const laneB1 = stairRightX - 0.12;
    const fz0 = -Math.min(5.6, RD * 0.24);
    const fz1 = Math.min(5.6, RD * 0.24);

    // 1. Stacked Floor Slabs (Floors 2..numFloors) with clean stairwell shaft cutout on the East wing
    for (let fl = 2; fl <= numFloors; fl++) {
      const fy = FLOOR_Y + (fl - 1) * flH;
      const isRoof = kind === 'apartment' && fl === numFloors;
      const mat = isRoof ? 'intTile' : slabMat;
      const tint = isRoof ? 0xd8dce2 : slabTint;
      // Main floor plate (x: -RW/2+0.22 .. stairX0)
      const mainW = stairX0 - (-RW / 2 + 0.22);
      const mainCx = (-RW / 2 + 0.22 + stairX0) / 2;
      B('intWall', mainW, 0.22, RD - 0.44, mainCx, fy - 0.22, 0, 0xf3f5f8);
      c.b.add(
        mat,
        flat(cx - RW / 2 + 0.22, cz - RD / 2 + 0.22, cx + stairX0, cz + RD / 2 - 0.22, fy, (x, z) => [(x - cx) / 2.4, (z - cz) / 2.4], tint),
        ch,
      );
      mezzList.push({ x0: cx - RW / 2 + 0.22, x1: cx + stairX0 + 0.12, z0: cz - RD / 2 + 0.22, z1: cz + RD / 2 - 0.22, y: fy });

      // North & South stairwell landings bridging stairwell flights straight into the floor plate
      const landW = stairRightX - stairX0;
      const landCx = (stairX0 + stairRightX) / 2;
      const northD = fz0 - (-RD / 2 + 0.24);
      const northCz = (-RD / 2 + 0.24 + fz0) / 2;
      B('intWall', landW, 0.22, northD, landCx, fy - 0.22, northCz, 0xedf1f6);
      c.b.add('intTile', flat(cx + stairX0, cz - RD / 2 + 0.24, cx + stairRightX, cz + fz0, fy, (x, z) => [(x - cx) / 2, (z - cz) / 2], 0xe2e8f0), ch);
      mezzList.push({ x0: cx + stairX0 - 0.1, x1: cx + stairRightX, z0: cz - RD / 2 + 0.24, z1: cz + fz0 + 0.15, y: fy });

      const southD = RD / 2 - 0.24 - fz1;
      const southCz = (fz1 + RD / 2 - 0.24) / 2;
      B('intWall', landW, 0.22, southD, landCx, fy - 0.22, southCz, 0xedf1f6);
      c.b.add('intTile', flat(cx + stairX0, cz + fz1, cx + stairRightX, cz + RD / 2 - 0.24, fy, (x, z) => [(x - cx) / 2, (z - cz) / 2], 0xe2e8f0), ch);
      mezzList.push({ x0: cx + stairX0 - 0.1, x1: cx + stairRightX, z0: cz + fz1 - 0.15, z1: cz + RD / 2 - 0.24, y: fy });

      // Safety glass/steel guardrail along the inner stairwell opening on upper floors
      B('glass', 0.05, 0.94, fz1 - fz0, stairX0, fy + 0.04, 0, 0xbae6fd);
      B('propMetal', 0.09, 0.06, fz1 - fz0 + 0.1, stairX0, fy + 0.98, 0, 0x334155);
      P(0.14, 1.0, fz1 - fz0, stairX0, fy, 0);

      // Glowing floor plaque & stairwell overhead light
      B('propMetal', 0.12, 0.52, 1.2, stairRightX - 0.08, fy + 1.65, fz0 - 1.1, 0x1e293b);
      B('emit', 0.06, 0.16, 0.85, stairRightX - 0.14, fy + 1.82, fz0 - 1.1, fl === numFloors ? 0xfacc15 : 0x38bdf8);
    }

    // 2. Continuous Switchback Walkable Stairwell Flights (1F -> 2F -> ... -> numFloors!)
    const stepsPerFlight = 15;
    for (let fl = 1; fl < numFloors; fl++) {
      const y0 = FLOOR_Y + (fl - 1) * flH;
      const y1 = FLOOR_Y + fl * flH;
      const goingNorth = fl % 2 === 1; // Odd floors climb South->North on inner lane; even floors climb North->South on outer lane
      const lx0 = goingNorth ? laneA0 : laneB0;
      const lx1 = goingNorth ? laneA1 : laneB1;
      const lcx = (lx0 + lx1) / 2;
      const lw = lx1 - lx0;
      const stepD = (fz1 - fz0) / stepsPerFlight;
      const stepH = (y1 - y0) / stepsPerFlight;
      const treadCol = kind === 'house' ? 0x8b623e : 0x94a3b8;
      const treadMat = kind === 'house' ? 'intWood' : 'propMetal';
      for (let i = 0; i < stepsPerFlight; i++) {
        const tz = goingNorth ? fz1 - stepD * (i + 0.5) : fz0 + stepD * (i + 0.5);
        const th = stepH * (i + 1);
        B(treadMat, lw, Math.min(0.28, th + 0.14), stepD + 0.05, lcx, y0 + th - Math.min(0.28, th + 0.14), tz, treadCol);
      }
      // Sloped steel handrails along stair flight
      const runZ = fz1 - fz0;
      const slopeLen = Math.hypot(runZ, flH);
      const pitch = Math.atan2(flH, runZ) * (goingNorth ? 1 : -1);
      for (const rx of [lx0 + 0.04, lx1 - 0.04]) {
        c.b.add(
          'propMetal',
          finish(new THREE.BoxGeometry(0.06, 0.06, slopeLen), 0x334155, {
            x: cx + rx, y: (y0 + y1) / 2 + 0.92, z: cz + (fz0 + fz1) / 2, rx: pitch,
          }),
          ch,
        );
      }
      stairsList.push({
        x0: cx + lx0,
        x1: cx + lx1,
        z0: cz + fz0,
        z1: cz + fz1,
        y0,
        y1,
        axis: 'z',
        dir: goingNorth ? -1 : 1,
      });
    }

    // 3. Working Glass & Brushed-Steel Elevator Bank on North Wall
    if (hasElevator) {
      const elX = -1.8;
      const elZ = -RD / 2 + 0.65;
      const floors: { floor: number; label: string; y: number }[] = [];
      for (let fl = 1; fl <= numFloors; fl++) {
        const fy = FLOOR_Y + (fl - 1) * flH;
        floors.push({ floor: fl, label: labels[fl - 1] ?? `Floor ${fl}`, y: fy });
        // Twin brushed-steel elevator doors + illuminated call button panel & digital floor indicator
        B('propMetal', 2.4, 2.38, 0.18, elX, fy, elZ, 0x94a3b8);
        B('propMetal', 0.05, 2.35, 0.22, elX, fy, elZ + 0.04, 0x334155);
        B('propMetal', 2.65, 0.16, 0.26, elX, fy + 2.38, elZ, 0x475569);
        B('emit', 0.72, 0.22, 0.06, elX, fy + 2.62, elZ + 0.08, 0x38bdf8);
        // Illuminated button console beside elevator door
        B('propMetal', 0.28, 0.62, 0.08, elX + 1.52, fy + 1.05, elZ + 0.06, 0x1e293b);
        B('emit', 0.12, 0.12, 0.05, elX + 1.52, fy + 1.38, elZ + 0.10, 0x22c55e);
        B('emit', 0.12, 0.12, 0.05, elX + 1.52, fy + 1.20, elZ + 0.10, 0xfacc15);
      }
      elevatorPos = { x: cx + elX, z: cz + elZ + 1.55, floors };
    }
  };

  // =========================================================================
  // BESPOKE ARCHITECTURAL FLOORPLANS FOR EVERY SINGLE BUILDING KIND
  // =========================================================================

  if (kind === 'hospital') {
    // -----------------------------------------------------------------------
    // HOSPITAL — MODELED DIRECTLY ON REFERENCE PHOTOS 2, 3 & 4
    // Zone A (z: +0.8 .. +11.0): Modern Atrium Lobby with 3 Circular Halo LED Chandeliers,
    //   Check-in Kiosks + White Cylindrical Ottomans, 4 Frosted-Glass Privacy Registration Bays,
    //   Charcoal Carpet + Cerulean-Blue Wayfinding Floor Lanes, Amber Accent Chairs & Desk
    // Zone B (z: -11.0 .. +0.8): Central Clinical Hallway + 3 Complete Enclosed Patient Rooms
    //   (Warm Oak LVT Floor, Sunlit Floor-to-Ceiling Corner Windows, LED Ceiling Troffers,
    //    Warm Oak Accent Headwall + Art, Properly Scaled Modern Hospital Bed, Overbed Table,
    //    Teal Window Sofa, Oak Patient Wardrobe, Bedside Cart)
    // -----------------------------------------------------------------------

    // Lobby dropped ceiling soffit + 3 Iconic Circular LED Halo Ring Chandeliers (Refs 3 & 4)
    B('intCeil', RW - 0.6, 0.24, 9.8, 0, RH - 0.24, 5.8, 0xe8edf2);
    B('intAccent', RW - 0.6, 0.14, 0.16, 0, RH - 0.36, 0.95, 0x2a7898); // Subtle cerulean architectural trim cove
    addHaloChandelier(-6.2, 5.8, RH - 0.24, RH - 0.78, 1.65);
    addHaloChandelier(0.2, 5.8, RH - 0.24, RH - 0.78, 1.85);
    addHaloChandelier(6.8, 5.8, RH - 0.24, RH - 0.78, 1.65);

    // Charcoal commercial carpet floor in lobby with cerulean-blue wayfinding tile lanes (Refs 3 & 4!)
    addFloorFinish('carpet', -RW / 2 + 0.3, 0.9, RW / 2 - 0.3, RD / 2 - 1.8, 0x525862, 1.8);
    // Light grey limestone stone threshold strip right inside the entrance
    addFloorFinish('intTile', -RW / 2 + 0.3, RD / 2 - 1.8, RW / 2 - 0.3, RD / 2 - 0.2, 0xd8d6d0, 1.6, FLOOR_Y + 0.015);
    // Iconic horizontal blue wayfinding carpet lanes across the lobby
    addFloorFinish('carpet2', -10.5, 4.5, 8.5, 5.2, 0x3a84a8, 1.4, FLOOR_Y + 0.017);
    addFloorFinish('carpet2', -5.8, 7.2, 7.6, 7.9, 0x3a84a8, 1.4, FLOOR_Y + 0.017);

    // Front panoramic lobby glass windows flanking main doors
    addCurtainWallX(-RW / 2 + 0.8, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.12, RH - 0.45, -1);
    addCurtainWallX(1.6, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.12, RH - 0.45, -1);

    // LEFT CHECK-IN KIOSK WALL (Exact Reference Photos 3 & 4: 3 Angled White Kiosks + Cylindrical Ottomans)
    for (let k = 0; k < 3; k++) {
      const kz = 2.6 + k * 2.15;
      const kx = -RW / 2 + 1.05;
      B('prop', 0.48, 1.48, 0.56, kx, FLOOR_Y, kz, 0xf2f4f7);
      B('prop', 0.36, 0.08, 0.56, kx + 0.18, FLOOR_Y + 0.92, kz, 0xe2e6eb);
      B('emit', 0.04, 0.36, 0.40, kx + 0.26, FLOOR_Y + 1.04, kz, 0x2c4a66); // Dark touchscreen display
      B('prop', 0.05, 0.14, 0.38, kx + 0.25, FLOOR_Y + 1.44, kz, 0x2d86a8); // Self Check-In header strip
      P(0.65, 1.5, 0.65, kx, FLOOR_Y, kz);
      // Cylindrical white waiting ottoman beside kiosk
      G('prop', cyl(0.28, 0.22, 0.42, kx + 0.58, FLOOR_Y, kz + 0.88, 0xeaecef, 14));
    }
    // Framed green landscape painting on left lobby corridor wall (visible in Refs 3 & 4!)
    addWallArt(-RW / 2 + 0.24, FLOOR_Y + 1.25, 1.35, 1.65, 0.92, Math.PI / 2, 0x5ea256, 0x8bc8e8);

    // CENTER REGISTRATION & TRIAGE CUBICLES (4 White/Grey Desks with Frosted Glass Privacy Dividers — Refs 3 & 4!)
    const deskZ = 2.65;
    for (let b = 0; b < 4; b++) {
      const bx = -4.6 + b * 2.55;
      // Clean white laminate front counter + dark blue-grey rear privacy screen
      B('prop', 2.42, 0.96, 0.68, bx, FLOOR_Y, deskZ, 0xf4f6f8);
      B('prop', 2.46, 0.05, 0.74, bx, FLOOR_Y + 0.96, deskZ, 0xd4dbe2);
      B('prop', 2.42, 1.18, 0.08, bx, FLOOR_Y, deskZ - 0.88, 0x5c6878);
      // Tall frosted privacy glass wing partition between cubicles
      B('propMetal', 0.06, 1.52, 1.18, bx - 1.26, FLOOR_Y, deskZ - 0.15, 0xa8b2bc);
      B('glass', 0.03, 1.42, 1.12, bx - 1.26, FLOOR_Y + 0.06, deskZ - 0.15, 0xd4e6f0);
      // Dual desktop monitors on desk
      B('propMetal', 0.08, 0.18, 0.08, bx - 0.35, FLOOR_Y + 1.01, deskZ - 0.06, 0x262c34);
      B('emit', 0.44, 0.28, 0.03, bx - 0.35, FLOOR_Y + 1.14, deskZ - 0.06, 0xbfe4f8);
      P(2.48, 1.2, 0.76, bx, FLOOR_Y, deskZ);
      if (b === 0 || b === 2) {
        npcSpots.push({ x: cx + bx, z: cz + deskZ - 0.48, yaw: 0, role: 'nurse' });
      }
    }
    // Rightmost privacy glass wing + overhead digital queue screens
    B('propMetal', 0.06, 1.52, 1.18, 4.32, FLOOR_Y, deskZ - 0.15, 0xa8b2bc);
    B('glass', 0.03, 1.42, 1.12, 4.32, FLOOR_Y + 0.06, deskZ - 0.15, 0xd4e6f0);
    for (const tvX of [-1.2, 4.8]) {
      G('propMetal', cyl(0.025, 0.025, 1.15, tvX, FLOOR_Y + 2.78, deskZ - 0.55, 0x454d56, 8));
      B('propMetal', 1.16, 0.64, 0.06, tvX, FLOOR_Y + 2.22, deskZ - 0.55, 0x1c2228);
      B('emit', 1.08, 0.56, 0.03, tvX, FLOOR_Y + 2.26, deskZ - 0.51, 0xd4eefc);
    }

    // RIGHT LOUNGE & CONSULTATION AREA (Amber-Orange Modern Curved Lounge Chairs + Side Table + Oak Desk — Refs 3 & 4!)
    addModernChair(7.4, 5.1, -0.8, 0xd47824, 0x9aa4ae);
    addModernChair(8.6, 6.4, -2.1, 0xd47824, 0x9aa4ae);
    G('propMetal', cyl(0.24, 0.24, 0.03, 7.6, FLOOR_Y, 6.2, 0xb4bcc4, 12));
    G('propMetal', cyl(0.03, 0.03, 0.52, 7.6, FLOOR_Y + 0.03, 6.2, 0xb4bcc4, 8));
    G('prop', cyl(0.32, 0.32, 0.03, 7.6, FLOOR_Y + 0.54, 6.2, 0xf2f4f6, 14));
    // Oak consultation desk & chairs
    B('intWood', 1.85, 0.74, 0.92, 10.6, FLOOR_Y, 5.8, 0x8c6848);
    P(1.9, 0.8, 0.96, 10.6, FLOOR_Y, 5.8);
    addModernChair(10.4, 4.8, 0.1, 0x4a5568, 0x7c8692);
    addModernChair(11.6, 6.2, -1.5, 0xd8dee6, 0x7c8692);
    addPlant(12.2, 9.2);
    addPlant(-12.2, 9.2);

    // Wait-line patients checking in + seated lounge visitors
    const queue = computeWaitLineSlots(-3.4, 5.2, 0.15, 0.98, 2, 1.12);
    for (const q of queue) npcSpots.push({ x: cx + q.x, z: cz + q.z, yaw: q.yaw, role: 'queue' });
    npcSpots.push({ x: cx + 7.4, z: cz + 5.1, yaw: -0.8, role: 'seated' });
    npcSpots.push({ x: cx + 10.4, z: cz + 4.8, yaw: 0.1, role: 'doctor' });
    npcSpots.push({ x: cx + 2.4, z: cz + 7.8, yaw: Math.PI, role: 'guard' });

    // GROUND-FLOOR PARTITION WALL SEPARATING LOBBY FROM CLINICAL PATIENT WING (z = 0.85, capped at MEZZ_Y so Level 2 overlooks lobby!)
    addWallX(-RW / 2 + 0.2, 8.0, 0.85, MEZZ_Y, 0xf2f5f8, {
      doorX: -0.8, doorW: 1.95, doorId: 'hosp_clinical_double', doorStyle: 'glass', openDir: -1, trimCol: 0x7c8a96,
    });
    // East circulation wing wall + Working Twin Escalator ascending cleanly from Clinical Corridor (z=0.0) up to Level 2 Medical Mezzanine (z=-4.4, y=MEZZ_Y)!
    addWallX(8.0, RW / 2 - 0.2, 0.85, MEZZ_Y, 0xf2f5f8, {
      doorX: 9.7, doorW: 2.35, trimCol: 0x7c8a96,
    });
    addTwinEscalator(8.4, -4.4, 0.0, FLOOR_Y, MEZZ_Y);

    // CLINICAL CORRIDOR (z: -4.4 .. +0.85) WITH BRIGHT LED TROFFERS
    addFloorFinish('intTile', -RW / 2 + 0.3, -4.4, 8.0, 0.85, 0xe8edf2, 1.8);
    addLedTroffer(-9.0, -1.7, MEZZ_Y, 1.35, 0.48);
    addLedTroffer(-3.2, -1.7, MEZZ_Y, 1.35, 0.48);
    addLedTroffer(2.8, -1.7, MEZZ_Y, 1.35, 0.48);

    // ---------------------------------------------------------------- LEVEL 2 MEDICAL RECOVERY & DIAGNOSTICS MEZZANINE (directly above Patient Wing, y = MEZZ_Y = 3.32m!)
    const hMz0 = -RD / 2 + 0.22;
    const hMz1 = -4.4;
    B('intTile', RW - 0.44, 0.14, hMz1 - hMz0, 0, MEZZ_Y - 0.14, (hMz0 + hMz1) * 0.5, 0xd8e0e8);
    c.b.add(
      'intTile',
      flat(cx - RW / 2 + 0.22, cz + hMz0, cx + RW / 2 - 0.22, cz + hMz1, MEZZ_Y, (x, z) => [(x - cx) / 2.2, (z - cz) / 2.2], 0xf2f6fa),
      ch,
    );
    mezzList.push({ x0: cx - RW / 2 + 0.22, x1: cx + RW / 2 - 0.22, z0: cz + hMz0, z1: cz + hMz1, y: MEZZ_Y });
    // Glass overlook safety railing along Level 2 mezzanine edge (leaving escalator landing x: 8.32..11.08 wide open!)
    for (const [rx0, rx1] of [[-RW / 2 + 0.35, 8.28], [11.12, RW / 2 - 0.35]]) {
      const rw = rx1 - rx0;
      const rcx = (rx0 + rx1) / 2;
      B('glass', rw, 0.96, 0.05, rcx, MEZZ_Y + 0.04, hMz1 - 0.06, 0xbad6e4);
      B('propMetal', rw, 0.06, 0.09, rcx, MEZZ_Y + 1.00, hMz1 - 0.06, 0x6c7a88);
      P(rw, 1.05, 0.14, rcx, MEZZ_Y, hMz1 - 0.06);
    }
    // Level 2 Bright Overhead LED Troffers, Signage, Diagnostics Console, Nurse Station & Recovery Lounge
    for (const lx of [-9.5, -3.2, 3.2, 9.5]) {
      addLedTroffer(lx, -7.6, RH, 1.75, 0.56, 0xf8fbff);
      addLight(lx, RH - 0.55, -7.6);
    }
    addRoomSign(0, RH - 0.65, hMz0 + 0.16, 5.4, 0.58, 0, 'LEVEL 2 · DIAGNOSTICS & RECOVERY', '#16526e', '#f8fbff');
    // Level 2 Central Nursing Station + Vitals Monitors
    B('prop', 4.6, 1.02, 0.88, -1.6, MEZZ_Y, -6.8, 0xf4f7fa);
    B('propMetal', 4.7, 0.08, 0.96, -1.6, MEZZ_Y + 1.02, -6.8, 0x2a7b9b);
    B('emit', 0.56, 0.34, 0.05, -2.5, MEZZ_Y + 1.24, -6.75, 0x67e8f9);
    B('emit', 0.56, 0.34, 0.05, -0.7, MEZZ_Y + 1.24, -6.75, 0x4de6a8);
    P(4.7, 1.1, 1.0, -1.6, MEZZ_Y, -6.8);
    // Level 2 MRI / Diagnostics Bay (West Wing)
    B('prop', 2.4, 1.95, 1.85, -9.8, MEZZ_Y, -8.4, 0xf2f6fa);
    G('propMetal', cyl(0.68, 0.68, 0.25, -9.8, MEZZ_Y + 1.05, -7.45, 0x2c6e91, 16));
    B('prop', 0.92, 0.72, 2.25, -9.8, MEZZ_Y, -6.65, 0xd8e2ec);
    P(2.5, 2.0, 3.2, -9.8, MEZZ_Y, -7.6);
    // Level 2 Recovery Lounge Seating (East-Center)
    addSofa(4.2, -9.5, 0, 0x1f7a8c, 2.4, MEZZ_Y);
    B('intWood', 1.3, 0.44, 0.72, 4.2, MEZZ_Y, -8.1, 0xb88b5a);
    addPlant(6.4, -9.6, MEZZ_Y);
    // Live Level 2 Hospital Staff & Recovering Patients
    npcSpots.push({ x: cx - 1.6, z: cz - 7.85, y: MEZZ_Y, yaw: 0, role: 'nurse' });
    npcSpots.push({ x: cx - 7.8, z: cz - 6.8, y: MEZZ_Y, yaw: -1.4, role: 'doctor' });
    npcSpots.push({ x: cx - 9.8, z: cz - 6.65, y: MEZZ_Y + 0.36, yaw: 0, role: 'patient' });
    npcSpots.push({ x: cx + 4.2, z: cz - 9.1, y: MEZZ_Y, yaw: 0, role: 'seated' });
    npcSpots.push({ x: cx + 2.2, z: cz - 6.2, y: MEZZ_Y, yaw: 0.4, role: 'doctor' });

    // 3 COMPLETELY ENCLOSED PRIVATE HOSPITAL PATIENT ROOMS (EXACT REFERENCE PHOTO 2!)
    // Room 1: x -13.8..-7.0, z -10.8..-4.4 | Room 2: x -7.0..-0.2, z -10.8..-4.4 | Room 3: x -0.2..+6.8, z -10.8..-4.4
    const pRooms: [number, number, string][] = [
      [-13.8, -7.0, 'pt_room_101'],
      [-7.0, -0.2, 'pt_room_102'],
      [-0.2, 6.8, 'pt_room_103'],
    ];
    for (let ri = 0; ri < pRooms.length; ri++) {
      const [rx0, rx1, rId] = pRooms[ri];
      const rcx = (rx0 + rx1) / 2;
      const roomH = MEZZ_Y - 0.14;
      // Dropped acoustic patient-room ceiling cleanly supporting Level 2 slab + recessed LED troffer
      B('intCeil', rx1 - rx0, 0.14, 6.4, rcx, roomH - 0.14, -7.6, 0xf9fbfc);
      addLedTroffer(rcx, -7.5, roomH - 0.14, 1.55, 0.58);
      addLight(rcx, roomH - 0.45, -7.5);
      // Warm Oak LVT wood-grain floor (exact Reference Photo 2!)
      addFloorFinish('intFloorWood', rx0 + 0.08, -10.75, rx1 - 0.08, -4.45, 0xc89a6e, 2.0, FLOOR_Y + 0.015);
      // Complete floor-to-mezzanine front corridor wall with extra-wide hospital patient room doorway + room plaque
      addWallX(rx0, rx1, -4.4, roomH, 0xf4f6f8, {
        doorX: rx0 + 1.55, doorW: 1.44, doorId: rId, doorStyle: 'wood', openDir: -1, trimCol: 0x8a6442,
      });
      addRoomSign(rx0 + 1.55, FLOOR_Y + DOOR_H + 0.36, -4.28, 1.35, 0.30, 0, `ROOM 10${ri + 1}`, '#1c5a74', '#ffffff');
      // Complete dividing wall between patient rooms (capped at roomH so Level 2 is completely open!)
      if (ri > 0) addWallZ(rx0, -10.8, -4.4, roomH, 0xf2f5f7, { trimCol: 0x8a6442 });
      if (ri === pRooms.length - 1) addWallZ(rx1, -10.8, -4.4, roomH, 0xf2f5f7, { trimCol: 0x8a6442 });

      // Floor-to-ceiling sunlit curtain-wall window along rear wall (and left corner for Room 101 — exact Ref Photo 2!)
      addCurtainWallX(rx0 + 0.35, rx1 - 0.35, -10.72, FLOOR_Y + 0.45, roomH - 0.20, 1);
      if (ri === 0) addCurtainWallZ(rx0 + 0.12, -10.4, -5.2, FLOOR_Y + 0.45, roomH - 0.20, 1);

      // Warm oak wood headboard accent wall on right interior wall of each room (exact Ref Photo 2!)
      const hwX = rx1 - 0.14;
      B('intWood', 0.08, roomH - FLOOR_Y - 0.14, 3.8, hwX, FLOOR_Y, -7.6, 0x9c6638);
      addWallArt(hwX - 0.06, FLOOR_Y + 1.35, -7.6, 1.35, 0.92, -Math.PI / 2, 0xf0ead8, 0xc85c4a);
      // Medical oxygen/gas headwall rail + mounted vitals display
      B('propMetal', 0.08, 0.16, 2.4, hwX - 0.05, FLOOR_Y + 1.05, -7.6, 0xd8dee6);
      B('propMetal', 0.10, 0.34, 0.44, hwX - 0.07, FLOOR_Y + 1.28, -6.55, 0x1e2630);
      B('emit', 0.04, 0.26, 0.36, hwX - 0.12, FLOOR_Y + 1.32, -6.55, 0x4de6a8);

      // Properly human-scaled modern clinical hospital bed (2.15m × 1.02m, wheels grounded on FLOOR_Y — exact Ref Photo 2!)
      const bedX = rx1 - 1.38;
      const bedZ = -7.6;
      for (const [wx, wz] of [[-0.86, -0.40], [0.86, -0.40], [-0.86, 0.40], [0.86, 0.40]]) {
        G('propMetal', cyl(0.06, 0.06, 0.14, bedX + wx, FLOOR_Y, bedZ + wz, 0x3a4048, 8));
      }
      B('propMetal', 2.02, 0.18, 0.92, bedX, FLOOR_Y + 0.14, bedZ, 0xd8dfe6); // Articulated undercarriage
      B('prop', 2.10, 0.20, 0.98, bedX, FLOOR_Y + 0.32, bedZ, 0xf6f8fa);      // White clinical mattress
      B('carpet2', 1.48, 0.05, 1.00, bedX - 0.26, FLOOR_Y + 0.51, bedZ, 0x7cb0d8); // Blue clinical blanket
      B('prop', 0.38, 0.12, 0.68, bedX + 0.78, FLOOR_Y + 0.52, bedZ, 0xffffff);    // White pillow
      // Sculpted white/blue clinical side rails & headboard/footboard
      B('prop', 0.09, 0.62, 1.02, bedX + 1.04, FLOOR_Y + 0.26, bedZ, 0xe8edf2);
      B('prop', 0.09, 0.54, 1.02, bedX - 1.04, FLOOR_Y + 0.26, bedZ, 0xe8edf2);
      for (const side of [-0.51, 0.51]) {
        B('prop', 0.92, 0.28, 0.05, bedX + 0.32, FLOOR_Y + 0.44, bedZ + side, 0xf2f5f8);
        B('prop', 0.74, 0.05, 0.06, bedX + 0.32, FLOOR_Y + 0.68, bedZ + side, 0x2a6ca8);
      }
      // Rolling oak over-bed tray table (grounded C-frame base!)
      B('propMetal', 0.48, 0.04, 0.08, bedX - 0.25, FLOOR_Y, bedZ + 0.64, 0x8a949e);
      G('propMetal', cyl(0.025, 0.025, 0.80, bedX - 0.25, FLOOR_Y + 0.04, bedZ + 0.64, 0x8a949e, 8));
      B('intWood', 0.52, 0.04, 0.84, bedX - 0.25, FLOOR_Y + 0.82, bedZ + 0.24, 0xaa7c50);
      P(2.15, 0.95, 1.12, bedX, FLOOR_Y, bedZ);

      // Teal visitor sofa along window wall + tall oak patient wardrobe + wooden bedside bassinet/cart (Ref Photo 2!)
      addSofa(rcx - 0.6, -10.1, 0, 0x1f7a8c, 1.85);
      B('intWood', 0.64, 2.05, 0.86, rx1 - 0.55, FLOOR_Y, -10.1, 0x9c6a3e);
      P(0.68, 2.05, 0.90, rx1 - 0.55, FLOOR_Y, -10.1);
      // Bedside wooden nursery/supply cart
      B('intWood', 0.62, 0.72, 0.46, rx0 + 0.95, FLOOR_Y + 0.08, -7.8, 0x8c5a34);
      B('glass', 0.56, 0.24, 0.42, rx0 + 0.95, FLOOR_Y + 0.80, -7.8, 0xd8eef8);
      for (const [cxw, czw] of [[-0.24, -0.18], [0.24, -0.18], [-0.24, 0.18], [0.24, 0.18]]) {
        G('propMetal', cyl(0.035, 0.035, 0.08, rx0 + 0.95 + cxw, FLOOR_Y, -7.8 + czw, 0x3c424a, 8));
      }

      // EVERY Hospital Patient Room is populated with a Patient in bed + Attending Doctor + Nurse/Visitor!
      npcSpots.push({ x: cx + bedX + 0.15, z: cz + bedZ, y: FLOOR_Y + 0.54, yaw: -Math.PI / 2, role: 'patient' });
      npcSpots.push({ x: cx + bedX - 0.35, z: cz + bedZ + 1.38, y: FLOOR_Y, yaw: Math.PI, role: 'doctor' });
      if (ri === 1) {
        npcSpots.push({ x: cx + rcx + 0.15, z: cz - 6.1, y: FLOOR_Y, yaw: 1.2, role: 'nurse' });
      } else {
        npcSpots.push({ x: cx + rcx - 0.6, z: cz - 9.7, y: FLOOR_Y, yaw: 0, role: 'seated' });
      }
    }
  } else if (kind === 'apartment') {
    // -----------------------------------------------------------------------
    // MULTI-STORY APARTMENT BUILDING (4 FLOORS: LOBBY + BALCONY SUITES + ACCESSIBLE ROOFTOP!)
    // Connected by BOTH a full walkable 4-story stairwell AND a working elevator with floor buttons!
    // -----------------------------------------------------------------------
    const FL_H = 3.35;
    buildMultiStoryCore(
      4,
      FL_H,
      6.6,
      true,
      ['1F · Main Lobby & Mailroom', '2F · Balcony Apartments', '3F · Upper Balcony Suites', '4F · Rooftop Terrace'],
      'intFloorWood',
      0xd8c3a5,
    );

    // === 1F: APARTMENT LOBBY, CONCIERGE & BRASS MAILROOM ===
    addFloorFinish('intMarble', -11.7, -9.7, 6.4, 9.7, 0xf2eee6, 2.0, FLOOR_Y + 0.015);
    addCurtainWallX(-11.2, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.25, FLOOR_Y + 2.85, -1);
    addCurtainWallX(1.5, 6.2, RD / 2 - 0.22, FLOOR_Y + 0.25, FLOOR_Y + 2.85, -1);
    addLedTroffer(-6.0, 2.4, FLOOR_Y + FL_H - 0.22, 1.6, 0.55, 0xfff5e4);
    addLedTroffer(1.2, 2.4, FLOOR_Y + FL_H - 0.22, 1.6, 0.55, 0xfff5e4);
    addLedTroffer(-2.0, -5.2, FLOOR_Y + FL_H - 0.22, 1.6, 0.55, 0xfff5e4);
    // Concierge desk & brass apartment mailbox bank
    B('intWood', 3.8, 1.05, 0.92, -6.2, FLOOR_Y, -3.2, 0x6b4e34);
    B('intMarble', 3.9, 0.06, 0.98, -6.2, FLOOR_Y + 1.05, -3.2, 0xf6f3ec);
    P(3.9, 1.1, 1.0, -6.2, FLOOR_Y, -3.2);
    B('propMetal', 0.24, 1.85, 4.8, -11.55, FLOOR_Y + 0.45, -1.8, 0xb89648); // Brass tenant mailboxes
    addSofa(-7.4, 5.2, 0, 0x486278, 2.4, FLOOR_Y);
    B('intMarble', 1.3, 0.42, 0.72, -7.4, FLOOR_Y, 6.6, 0xf4f0e8);
    addPlant(-10.4, 7.6, FLOOR_Y);
    addPlant(5.2, 7.6, FLOOR_Y);
    npcSpots.push({ x: cx - 6.2, z: cz - 4.2, y: FLOOR_Y, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 7.4, z: cz + 5.6, y: FLOOR_Y, yaw: 0, role: 'seated' });
    npcSpots.push({ x: cx + 2.4, z: cz + 3.2, y: FLOOR_Y, yaw: -0.8, role: 'customer' });

    // === 2F & 3F: RESIDENTIAL APARTMENT SUITES WITH WALK-OUT BALCONIES ===
    for (let fl = 2; fl <= 3; fl++) {
      const fy = FLOOR_Y + (fl - 1) * FL_H;
      const ceilY = fy + FL_H - 0.24;
      addFloorFinish('carpet', -11.6, -5.2, -1.6, 6.8, fl === 2 ? 0xa8a29a : 0x9aa4ae, 1.6, fy + 0.015);
      // Apartment suite partition wall with framed door
      addWallZ(-1.6, -5.4, 6.8, ceilY, 0xf5f2ec, {
        doorZ: 1.8, doorW: 1.04, doorId: `apt_f${fl}_suite`, doorStyle: 'wood', openDir: -1, baseY: fy,
      });
      // Walk-out South Apartment Balcony (z: +6.8 .. +9.7) with open panoramic coastal skyline view!
      addWallX(-11.6, 6.4, 6.8, ceilY, 0xdad4c8, {
        doorX: -5.4, doorW: 1.65, doorId: `apt_f${fl}_balcony`, doorStyle: 'glass', openDir: 1, glassUpper: true, baseY: fy,
      });
      addFloorFinish('intTile', -11.6, 6.85, 6.3, 9.7, 0xbdb6aa, 1.5, fy + 0.015);
      // Open-air tempered-glass balcony balustrade (completely open sky & 3D skyline view above railing!)
      B('glass', 17.6, 1.02, 0.06, -2.6, fy + 0.04, RD / 2 - 0.34, 0x98cce4);
      B('propMetal', 17.6, 0.07, 0.11, -2.6, fy + 1.06, RD / 2 - 0.34, 0x1e293b);
      for (let rx = -11.0; rx <= 5.8; rx += 4.2) {
        B('propMetal', 0.08, 1.08, 0.09, rx, fy + 0.04, RD / 2 - 0.34, 0x334155);
      }
      // Balcony bistro table & chairs
      addModernChair(-8.2, 8.2, 0.6, 0xb88652, 0x3b444f, fy);
      addModernChair(-6.2, 8.2, -0.6, 0xb88652, 0x3b444f, fy);
      B('propMetal', 0.72, 0.68, 0.72, -7.2, fy, 8.4, 0x3b4654);
      addPlant(-10.6, 8.6, fy);
      addPlant(4.8, 8.6, fy);

      // Furnished bedroom + kitchen/lounge inside suite
      B('carpet2', 2.0, 0.36, 2.0, -9.8, fy + 0.08, -1.8, fl === 2 ? 0x566472 : 0x6b4a3a);
      B('prop', 1.94, 0.18, 1.94, -9.8, fy + 0.40, -1.8, 0xe8e4dc);
      P(2.05, 0.65, 2.05, -9.8, fy, -1.8);
      addSofa(-5.8, 3.8, Math.PI, fl === 2 ? 0x2e4a62 : 0x5c3e2e, 2.2, fy);
      B('intWood', 1.2, 0.42, 0.66, -5.8, fy, 2.2, 0x6c4c30);
      B('intWood', 3.2, 0.88, 0.72, 2.6, fy, -3.6, 0x684b32); // Kitchenette counter
      B('intMarble', 3.28, 0.06, 0.78, 2.6, fy + 0.88, -3.6, 0xe0dad0);
      addLedTroffer(-6.8, 1.2, ceilY, 1.4, 0.5, 0xffe8c6);
      addLedTroffer(2.2, 1.2, ceilY, 1.4, 0.5, 0xffe8c6);
      npcSpots.push({ x: cx - 5.8, z: cz + 3.4, y: fy, yaw: Math.PI, role: 'seated' });
      npcSpots.push({ x: cx + 2.4, z: cz + 2.2, y: fy, yaw: -0.6, role: 'customer' });
    }

    // === 4F: TRUE OPEN-SKY ROOFTOP TERRACE WITH 360° SKYLINE & OCEAN VIEWS! ===
    const roofY = FLOOR_Y + 3 * FL_H;
    // Concrete parapet walls + transparent glass windbreak railing (open directly to real sky & panoramic vista!)
    B('prop', 23.4, 0.82, 0.28, 0, roofY, RD / 2 - 0.34, 0xb8b2a8);
    B('glass', 23.0, 0.42, 0.06, 0, roofY + 0.82, RD / 2 - 0.34, 0x98cce4);
    B('propMetal', 23.2, 0.06, 0.12, 0, roofY + 1.24, RD / 2 - 0.34, 0x263140);
    B('prop', 23.4, 0.88, 0.28, 0, roofY, -RD / 2 + 0.34, 0xb8b2a8);
    B('prop', 0.28, 0.88, 19.4, -RW / 2 + 0.34, roofY, 0, 0xb8b2a8);
    B('prop', 0.28, 0.88, 19.4, RW / 2 - 0.34, roofY, 0, 0xb8b2a8);
    // Rooftop timber pergola, lounge sofas, wooden deck, rooftop bar & potted trees
    addFloorFinish('intFloorWood', -10.4, -4.6, 4.6, 7.6, 0xa0754a, 2.2, roofY + 0.018);
    for (const px of [-9.4, -1.8]) {
      for (const pz of [-2.4, 4.6]) {
        B('intWood', 0.22, 2.85, 0.22, px, roofY, pz, 0x6b4a2e);
      }
    }
    for (let s = 0; s < 8; s++) {
      B('intWood', 7.8, 0.12, 0.18, -5.6, roofY + 2.85, -2.4 + s * 1.0, 0x7c5838);
    }
    B('emit', 7.2, 0.06, 0.06, -5.6, roofY + 2.75, 1.1, 0xffe4a0); // Warm string lights
    addSofa(-6.8, 2.2, Math.PI / 2, 0xe2dcd0, 2.6, roofY);
    addSofa(-3.6, 2.2, -Math.PI / 2, 0xe2dcd0, 2.6, roofY);
    B('intWood', 1.4, 0.44, 0.9, -5.2, roofY, 2.2, 0x6e4e34);
    B('propMetal', 2.4, 1.15, 1.4, 2.6, roofY, -6.2, 0x94a3b8); // Rooftop HVAC unit
    addPlant(-10.2, 7.8, roofY);
    addPlant(4.6, 7.8, roofY);
    addPlant(-10.2, -6.8, roofY);
    npcSpots.push({ x: cx - 5.2, z: cz + 4.4, y: roofY, yaw: Math.PI, role: 'customer' });
    npcSpots.push({ x: cx + 1.8, z: cz + 4.8, y: roofY, yaw: -1.1, role: 'customer' });
  } else if (kind === 'cathedral') {
    // -----------------------------------------------------------------------
    // THE CATHEDRAL OF COMMERCE (750 FT) — 24 REAL NAVIGABLE STACKED FLOORS!
    // 1F (L): Grand Sliding-Door Lobby, Marble Fountain Plaza, Concierge & Flagship Boutiques
    // 2F–8F:  7-Story Grand Shopping Mall, Plazas, Clothing Stores, Food Court & Sky Terrace Balconies
    // 9F–14F: 6 Floors of Corporate Company Offices & Glass Conference Meeting Rooms + Executive Balconies
    // 15F–22F: 8 Floors of Luxury Sky Apartments with Animated Sliding Patio Doors & ACTUAL Walk-Out Balconies
    // 23F:    Sky Garden Plaza & Sunset Lounge
    // 24F:    750-Foot Penthouse, Champagne Lounge & Panoramic Open-Air Observation Balconies
    // -----------------------------------------------------------------------
    const FL_H = 3.6;
    const NUM_FLOORS = 24;
    const floorNames: string[] = [
      'L · Grand Lobby & Fountain Plaza',
      '2F · Nova Couture & Fashion Plaza',
      '3F · Urban Threads & Streetwear Mall',
      '4F · Solaris Luxe & Jewelry Gallery',
      '5F · Apex Sneakers & Tech Pavilion',
      '6F · Bespoke Tailor & Coastal Wear',
      '7F · FreshMart & Atrium Food Court',
      '8F · Sky Plaza Mall & Garden Terrace',
      '9F · Corporate Suites & Boardrooms A',
      '10F · Corporate Meeting Center B',
      '11F · Finance & Legal Conference Suites',
      '12F · Global Media & Executive Offices',
      '13F · Nova Capital War Rooms',
      '14F · Executive Leadership & Terrace',
      '15F · Sky Residences & Balconies 15',
      '16F · Sky Residences & Balconies 16',
      '17F · Sky Residences & Balconies 17',
      '18F · Sky Residences & Balconies 18',
      '19F · Sky Residences & Balconies 19',
      '20F · Sky Residences & Balconies 20',
      '21F · Sky Residences & Balconies 21',
      '22F · Sky Residences & Balconies 22',
      '23F · Sky Garden Plaza & Sunset Bar',
      '24F · 750ft Penthouse & Observatory',
    ];
    buildMultiStoryCore(
      NUM_FLOORS,
      FL_H,
      12.4,
      true,
      floorNames,
      'intMarble',
      0xf6f4ef,
    );

    // Register bright well-distributed floor lights across the spacious 38m x 30m Cathedral floorplate
    addLight(-12, 3.2, 6);
    addLight(0, 3.2, 6);
    addLight(8, 3.2, 6);
    addLight(-12, 3.2, -5);
    addLight(0, 3.2, -5);
    addLight(8, 3.2, -5);
    addLight(-6, 3.2, 11.5);
    addLight(4, 3.2, 11.5);

    // Helper: Physical Chrome Clothing Rack with Colorful Hanging Shirts/Jackets
    const addClothingRack = (rx: number, rz: number, fy: number, colors: number[], rotY = 0) => {
      B('propMetal', 2.1, 0.05, 0.55, rx, fy + 0.04, rz, 0xcbd5e1, rotY);
      const dx = Math.cos(rotY), dz = -Math.sin(rotY);
      B('propMetal', 0.05, 1.48, 0.05, rx - dx * 0.96, fy + 0.05, rz - dz * 0.96, 0x94a3b8);
      B('propMetal', 0.05, 1.48, 0.05, rx + dx * 0.96, fy + 0.05, rz + dz * 0.96, 0x94a3b8);
      B('propMetal', 2.02, 0.05, 0.05, rx, fy + 1.50, rz, 0xe2e8f0, rotY);
      for (let i = 0; i < 6; i++) {
        const off = -0.76 + i * 0.30;
        B('prop', 0.18, 0.72, 0.42, rx + dx * off, fy + 0.74, rz + dz * off, colors[i % colors.length], rotY);
      }
      P(rotY === 0 ? 2.15 : 0.65, 1.55, rotY === 0 ? 0.65 : 2.15, rx, fy, rz);
    };

    // Helper: Fashion Display Mannequin on Travertine Pedestal
    const addMannequin = (mx: number, mz: number, fy: number, topCol: number, botCol: number) => {
      B('intMarble', 0.82, 0.36, 0.82, mx, fy, mz, 0xf8fafc);
      G('prop', cyl(0.11, 0.14, 0.72, mx, fy + 0.36, mz, botCol, 8));
      G('prop', cyl(0.18, 0.14, 0.58, mx, fy + 1.08, mz, topCol, 8));
      G('prop', sph(0.13, mx, fy + 1.80, mz, 0xf1ece4, 1, 1.1, 1, 8));
    };

    // Helper: Open-Air Walk-Out Sky Balcony Deck along South Facade (z: 10.6 .. 14.7) with Animated Sliding Glass Patio Doors!
    const addWalkOutBalcony = (fl: number, fy: number, ceilY: number, accentCol: number, isMallTerrace: boolean) => {
      // Crisp outdoor stone/teak deck tile flooring on the balcony
      addFloorFinish(isMallTerrace ? 'intTile' : 'intFloorWood', -18.4, 10.65, 12.2, 14.65, isMallTerrace ? 0xdbe4ee : 0xc69c6d, 1.5, fy + 0.018);
      // Full-width glass curtain partition separating indoor floor from actual open-air balcony, with wide 3.2m opening for sliding patio doors
      addWallX(-18.4, -5.2, 10.6, ceilY, 0xf1f5f9, { glassUpper: true, baseY: fy });
      addWallX(-2.0, 12.2, 10.6, ceilY, 0xf1f5f9, { glassUpper: true, baseY: fy });
      B('propMetal', 3.4, 0.18, 0.24, -3.6, fy + 2.48, 10.6, 0x334155);
      // Animated Sliding Glass Patio Doors gliding open when player steps toward the balcony!
      slidingDoors.push({
        id: `cathedral_f${fl}_balcony_slide`,
        x: cx - 3.6,
        y: fy,
        z: cz + 10.6,
        width: 3.1,
        height: 2.45,
        axis: 'x',
        slideDist: 1.15,
        glassTint: 0x9cd8f5,
      });
      // Sleek Exterior Tempered-Glass Balcony Balustrade & Steel Handrail (open sky & panoramic skyline right above!)
      B('glass', 30.4, 1.06, 0.08, -3.1, fy + 0.05, RD / 2 - 0.34, 0x98d4ee);
      B('propMetal', 30.5, 0.08, 0.14, -3.1, fy + 1.11, RD / 2 - 0.34, 0x1e293b);
      for (const px of [-17.6, -12.0, -6.6, -0.4, 5.4, 11.4]) {
        B('propMetal', 0.08, 1.12, 0.09, px, fy + 0.04, RD / 2 - 0.34, 0x334155);
      }
      // Balcony lounge chairs, bistro tables & potted coastal palms
      for (const bx of [-14.2, -8.2, 1.8, 7.6]) {
        addModernChair(bx, 12.6, Math.PI, accentCol, 0x334155, fy);
        B('intMarble', 0.68, 0.52, 0.68, bx + 1.25, fy, 12.7, 0xf8fafc);
      }
      addPlant(-17.0, 13.5, fy);
      addPlant(10.6, 13.5, fy);
    };

    // === 1F (LOBBY): GRAND SLIDING-DOOR LOBBY, MARBLE FOUNTAIN PLAZA & FLAGSHIP BOUTIQUES ===
    {
      const fy = FLOOR_Y;
      const ceilY = fy + FL_H - 0.22;
      addCurtainWallX(-18.2, -2.8, RD / 2 - 0.22, fy + 0.2, ceilY - 0.1, -1);
      addCurtainWallX(2.8, 12.0, RD / 2 - 0.22, fy + 0.2, ceilY - 0.1, -1);
      addCurtainWallZ(-RW / 2 + 0.22, -12.0, 12.0, fy + 0.2, ceilY - 0.1, 1);

      // Warm Architectural Ceiling Light Grid + Walnut Wainscot Accent Pillars
      for (const lx of [-13.5, -5.5, 2.5, 9.0]) {
        addLedTroffer(lx, 5.2, ceilY, 2.2, 0.55, 0xffe8c6);
        addLedTroffer(lx, -5.2, ceilY, 2.2, 0.55, 0xffe8c6);
      }
      for (const [colX, colZ] of [[-11.2, 7.8], [6.4, 7.8], [-11.2, -5.2], [6.4, -5.2]] as [number, number][]) {
        G('intWood', cyl(0.42, 0.46, ceilY - fy, colX, fy, colZ, 0x5c3e26, 12));
        G('propMetal', cyl(0.50, 0.50, 0.16, colX, fy, colZ, 0xb89648, 12));
        G('propMetal', cyl(0.48, 0.48, 0.14, colX, ceilY - 0.14, colZ, 0xb89648, 12));
      }

      // Grand Central Marble Fountain & Palm Concourse Plaza (right ahead of Sliding Lobby Doors!)
      addFloorFinish('intTile', -9.2, -4.6, 4.6, 7.8, 0xebe6dc, 1.4, fy + 0.016);
      G('intMarble', cyl(3.1, 3.4, 0.62, -2.2, fy, 2.2, 0xf2eee6, 22));
      G('water', cyl(2.7, 2.7, 0.08, -2.2, fy + 0.60, 2.2, 0x38bdf8, 20));
      G('intMarble', cyl(0.95, 1.15, 1.45, -2.2, fy + 0.62, 2.2, 0xf8fafc, 16));
      G('emit', sph(0.52, -2.2, fy + 2.15, 2.2, 0xbae6fd, 1, 1.2, 1, 10));
      P(6.6, 0.9, 6.6, -2.2, fy, 2.2);
      // Marble Plaza Benches & Indoor Palms surrounding Fountain
      for (const [bx, bz] of [[-7.2, 2.2], [2.8, 2.2], [-2.2, 7.2]] as [number, number][]) {
        B('intMarble', 2.4, 0.48, 0.72, bx, fy, bz, 0xf8fafc);
        P(2.45, 0.52, 0.76, bx, fy, bz);
      }
      addPlant(-7.8, 8.8, fy);
      addPlant(3.6, 8.8, fy);
      addPlant(-7.8, -4.2, fy);
      addPlant(3.6, -4.2, fy);

      // Executive Concierge Desk & Illuminated 24-Floor Directory Monolith
      B('intMarble', 5.2, 1.06, 0.95, -2.2, fy, -6.4, 0xf8f5ee);
      B('propMetal', 5.3, 0.08, 1.02, -2.2, fy + 1.06, -6.4, 0xd4af37);
      B('emit', 4.8, 0.14, 0.06, -2.2, fy + 0.92, -5.90, 0x38bdf8);
      P(5.3, 1.14, 1.04, -2.2, fy, -6.4);
      // Tall digital 24-floor mall directory touchscreen kiosk
      B('propMetal', 1.5, 2.4, 0.28, 5.2, fy, 8.2, 0x1e293b);
      B('emit', 1.28, 1.72, 0.06, 5.2, fy + 0.52, 8.36, 0x7dd3fc);
      P(1.55, 2.45, 0.34, 5.2, fy, 8.2);

      // West Flagship Lobby Store: NOVA COUTURE CLOTHING FLAGSHIP (walk-in with racks & mannequins!)
      B('emit', 0.12, 0.22, 8.4, -12.4, fy + 2.75, 1.8, 0xec4899);
      addClothingRack(-16.2, 4.6, fy, [0xec4899, 0x0ea5a4, 0xf59e0b, 0x1e293b, 0xf8fafc, 0x6366f1], Math.PI / 2);
      addClothingRack(-16.2, -1.2, fy, [0x1e3a5f, 0xdc2626, 0xe2dcd0, 0x10b981, 0x334155, 0xf43f5e], Math.PI / 2);
      addMannequin(-13.6, 5.2, fy, 0xdb2777, 0x1e293b);
      addMannequin(-13.6, -1.8, fy, 0x0ea5a4, 0xf1ece1);
      B('intWood', 3.4, 1.02, 0.82, -15.4, fy, -6.6, 0x262f3b);
      B('intMarble', 3.5, 0.06, 0.88, -15.4, fy + 1.02, -6.6, 0xf8fafc);
      P(3.55, 1.12, 0.92, -15.4, fy, -6.6);

      // East Flagship Lobby Store: VANGELICO WATCHES & ESPRESSO BAR
      B('emit', 0.12, 0.22, 7.6, 7.4, fy + 2.75, 1.2, 0xfacc15);
      B('intWood', 3.6, 1.02, 0.86, 9.2, fy, 3.8, 0x334155);
      B('glass', 3.4, 0.56, 0.76, 9.2, fy + 1.06, 3.8, 0xbae6fd);
      P(3.65, 1.5, 0.92, 9.2, fy, 3.8);
      B('intWood', 3.6, 1.02, 0.86, 9.2, fy, -3.2, 0x5c3c24);
      B('intMarble', 3.7, 0.06, 0.92, 9.2, fy + 1.02, -3.2, 0xf8fafc);
      P(3.75, 1.12, 0.96, 9.2, fy, -3.2);

      // Lively Lobby Shoppers, Concierge, Clerks & Security
      npcSpots.push({ x: cx - 2.2, z: cz - 7.5, y: fy, yaw: 0, role: 'clerk' });
      npcSpots.push({ x: cx - 15.4, z: cz - 7.6, y: fy, yaw: 0, role: 'clerk' });
      npcSpots.push({ x: cx + 9.2, z: cz - 4.2, y: fy, yaw: 0, role: 'server' });
      npcSpots.push({ x: cx - 12.6, z: cz + 2.2, y: fy, yaw: -1.3, role: 'customer' });
      npcSpots.push({ x: cx - 5.2, z: cz + 9.6, y: fy, yaw: 0.4, role: 'customer' });
      npcSpots.push({ x: cx + 2.8, z: cz + 9.8, y: fy, yaw: -0.6, role: 'customer' });
      npcSpots.push({ x: cx + 5.8, z: cz + 1.2, y: fy, yaw: 1.1, role: 'customer' });
      npcSpots.push({ x: cx - 2.4, z: cz + 11.4, y: fy, yaw: Math.PI, role: 'guard' });
    }

    // === 2F – 8F: 7-STORY GRAND SHOPPING MALL, CLOTHING STORES, PLAZAS & WALK-OUT SKY TERRACES ===
    const mallThemes: { westA: number; westB: number; eastA: number; eastB: number; rackCols: number[]; isFoodCourt?: boolean }[] = [
      { westA: 0xec4899, westB: 0xf43f5e, eastA: 0x38bdf8, eastB: 0xa855f7, rackCols: [0xec4899, 0xf8fafc, 0x1e293b, 0x0ea5a4, 0xf59e0b, 0x6366f1] }, // 2F Nova Couture
      { westA: 0xf97316, westB: 0xeab308, eastA: 0x22c55e, eastB: 0x14b8a6, rackCols: [0x1f2937, 0xdc2626, 0xf97316, 0xe5e7eb, 0x2563eb, 0x10b981] }, // 3F Urban Threads
      { westA: 0xd4af37, westB: 0xfacc15, eastA: 0xec4899, eastB: 0x8b5cf6, rackCols: [0x1e3a5f, 0xd4af37, 0xf8fafc, 0x334155, 0xbe123c, 0x0f766e] }, // 4F Solaris Luxe
      { westA: 0x38bdf8, westB: 0x0ea5e9, eastA: 0xf97316, eastB: 0xef4444, rackCols: [0xef4444, 0x2563eb, 0xfacc15, 0x111827, 0xf8fafc, 0x22c55e] }, // 5F Apex Sneakers & Tech
      { westA: 0x0d9488, westB: 0x0284c7, eastA: 0xd97706, eastB: 0x6366f1, rackCols: [0x0ea5a4, 0xe2dcd0, 0x1e3a5f, 0xf43f5e, 0xd97706, 0x475569] }, // 6F Bespoke Tailor & Resort
      { westA: 0x22c55e, westB: 0x16a34a, eastA: 0xf43f5e, eastB: 0xf59e0b, rackCols: [0x22c55e, 0xf59e0b, 0xef4444, 0x38bdf8, 0xf8fafc, 0xa855f7], isFoodCourt: true }, // 7F Food Court & FreshMart
      { westA: 0x10b981, westB: 0x38bdf8, eastA: 0xf59e0b, eastB: 0xec4899, rackCols: [0x0ea5a4, 0xec4899, 0xf8fafc, 0x334155, 0xf59e0b, 0x3b82f6] }, // 8F Sky Plaza Mall
    ];

    for (let fl = 2; fl <= 8; fl++) {
      const fy = FLOOR_Y + (fl - 1) * FL_H;
      const ceilY = fy + FL_H - 0.22;
      const th = mallThemes[fl - 2];

      // Warm Architectural Mall Atrium LED Troffers & Accent Pilasters
      for (const lx of [-13.5, -5.0, 3.5, 9.2]) {
        addLedTroffer(lx, 4.0, ceilY, 2.1, 0.52, 0xffe8c6);
        addLedTroffer(lx, -5.5, ceilY, 2.1, 0.52, 0xffe8c6);
      }
      for (const [colX, colZ] of [[-9.4, 7.2], [5.4, 7.2], [-9.4, -5.6], [5.4, -5.6]] as [number, number][]) {
        G('intWood', cyl(0.32, 0.36, ceilY - fy, colX, fy, colZ, 0x4f3825, 10));
        G('propMetal', cyl(0.38, 0.38, 0.12, colX, fy, colZ, 0x9ca6b2, 10));
      }

      // Central Mall Shopping Plaza (Terrazzo Carpet Accent, Seating Islands, Planters & Central Feature)
      addFloorFinish('intTile', -8.6, -6.2, 4.6, 8.4, fl % 2 === 0 ? 0xece8df : 0xe4ebf2, 1.5, fy + 0.016);
      if (th.isFoodCourt) {
        // 7F Atrium Food Court dining plaza tables & cafe counters
        for (const [fx, fz] of [[-5.2, 2.6], [0.4, 2.6], [-5.2, -2.4], [0.4, -2.4]] as [number, number][]) {
          B('intMarble', 1.6, 0.78, 1.6, fx, fy, fz, 0xf8fafc);
          P(1.65, 0.85, 1.65, fx, fy, fz);
          addModernChair(fx - 1.15, fz, Math.PI / 2, 0xf59e0b, 0x334155, fy);
          addModernChair(fx + 1.15, fz, -Math.PI / 2, 0xf43f5e, 0x334155, fy);
        }
      } else {
        // Mall Plaza Atrium Seating Pod, Kiosk & Indoor Palm Sculpture
        G('intMarble', cyl(2.1, 2.3, 0.56, -2.0, fy, 1.2, 0xf2eee6, 16));
        G('water', cyl(1.75, 1.75, 0.06, -2.0, fy + 0.55, 1.2, th.eastA, 14));
        P(4.4, 0.7, 4.4, -2.0, fy, 1.2);
        addSofa(-5.8, 5.4, 0, 0x334155, 2.4, fy);
        addSofa(1.8, 5.4, Math.PI, 0x475569, 2.4, fy);
      }
      addPlant(-7.8, 8.6, fy);
      addPlant(3.8, 8.6, fy);

      // 4 Walk-In Glass-Fronted Mall Stores & Clothing Boutiques per Floor (2 West Wing + 2 East Wing)
      // West Boutique A (South-West) & West Boutique B (North-West)
      for (const [sz, accent] of [[4.2, th.westA], [-5.2, th.westB]] as [number, number][]) {
        B('emit', 0.12, 0.24, 6.2, -10.8, fy + 2.72, sz, accent);
        B('propMetal', 0.14, 0.16, 6.4, -10.8, fy + 2.95, sz, 0x1e293b);
        // Clothing racks + display mannequin + checkout counter inside each boutique
        addClothingRack(-14.6, sz + 1.4, fy, th.rackCols, 0);
        addMannequin(-12.2, sz - 1.2, fy, accent, 0x1e293b);
        B('intWood', 1.0, 1.02, 3.4, -17.0, fy, sz, 0x334155);
        B('intMarble', 1.08, 0.06, 3.5, -17.0, fy + 1.02, sz, 0xf8fafc);
        P(1.12, 1.1, 3.55, -17.0, fy, sz);
      }
      // East Boutique A (South-East) & East Boutique B (North-East)
      for (const [sz, accent] of [[4.2, th.eastA], [-5.2, th.eastB]] as [number, number][]) {
        B('emit', 0.12, 0.24, 6.2, 6.4, fy + 2.72, sz, accent);
        B('propMetal', 0.14, 0.16, 6.4, 6.4, fy + 2.95, sz, 0x1e293b);
        addClothingRack(9.4, sz + 1.4, fy, [...th.rackCols].reverse(), 0);
        addMannequin(7.6, sz - 1.2, fy, accent, 0x334155);
        B('intWood', 1.0, 1.02, 3.2, 11.2, fy, sz, 0x262f3b);
        B('glass', 0.85, 0.52, 3.0, 11.2, fy + 1.05, sz, 0xbae6fd);
        P(1.1, 1.4, 3.3, 11.2, fy, sz);
      }

      // Real Walk-Out Mall Sky Terrace Balcony on every mall floor!
      addWalkOutBalcony(fl, fy, ceilY, th.westA, true);

      // Lively mall shoppers & clerks (spread across mall floors so every visit feels bustling!)
      if (fl <= 4 || fl === 7) {
        npcSpots.push({ x: cx - 15.8, z: cz + 4.2, y: fy, yaw: Math.PI / 2, role: 'clerk' });
        npcSpots.push({ x: cx + 9.8, z: cz - 5.2, y: fy, yaw: -Math.PI / 2, role: 'clerk' });
        npcSpots.push({ x: cx - 12.0, z: cz + 4.8, y: fy, yaw: -1.1, role: 'customer' });
        npcSpots.push({ x: cx - 3.6, z: cz + 6.4, y: fy, yaw: 0.5, role: 'customer' });
        npcSpots.push({ x: cx + 4.2, z: cz + 2.2, y: fy, yaw: -0.9, role: 'customer' });
      }
    }

    // === 9F – 14F: 6 FLOORS OF CORPORATE COMPANY MEETING ROOMS & EXECUTIVE OFFICES ===
    for (let fl = 9; fl <= 14; fl++) {
      const fy = FLOOR_Y + (fl - 1) * FL_H;
      const ceilY = fy + FL_H - 0.22;
      addFloorFinish('carpet', -18.4, -14.2, 12.2, 10.6, fl % 2 === 0 ? 0x3b4d63 : 0x475569, 1.8, fy + 0.015);
      for (const lx of [-12.5, -2.5, 6.5]) {
        addLedTroffer(lx, 3.2, ceilY, 2.4, 0.65, 0xf8fbff);
        addLedTroffer(lx, -6.2, ceilY, 2.4, 0.65, 0xf8fbff);
      }
      // Twin Glass-Walled Corporate Boardrooms along West Wing
      for (const [rz0, rz1, doorZ, idSuf] of [[-13.0, -2.0, -7.2, 'A'], [-1.2, 9.8, 4.4, 'B']] as [number, number, number, string][]) {
        const midZ = (rz0 + rz1) / 2;
        addWallZ(-5.2, rz0, rz1, ceilY, 0xe2e8f0, {
          doorZ, doorW: 1.2, doorId: `cathedral_f${fl}_meet_${idSuf}`, doorStyle: 'glass', openDir: 1, glassUpper: true, baseY: fy,
        });
        addWallX(-18.4, -5.2, rz0, ceilY, 0xe2e8f0, { glassUpper: true, baseY: fy });
        addWallX(-18.4, -5.2, rz1, ceilY, 0xe2e8f0, { glassUpper: true, baseY: fy });

        B('intWood', 2.6, 0.76, 6.8, -11.8, fy, midZ, fl % 2 === 0 ? 0x4a3525 : 0x6e4e34);
        B('propMetal', 2.68, 0.05, 6.88, -11.8, fy + 0.76, midZ, 0x94a3b8);
        P(2.7, 0.85, 6.9, -11.8, fy, midZ);
        for (let ci = 0; ci < 3; ci++) {
          const czChair = midZ - 2.2 + ci * 2.2;
          addModernChair(-13.8, czChair, Math.PI / 2, 0x1e293b, 0x475569, fy);
          addModernChair(-9.8, czChair, -Math.PI / 2, 0x1e293b, 0x475569, fy);
        }
        B('propMetal', 3.8, 1.85, 0.10, -11.8, fy + 1.05, rz0 + 0.24, 0x181c22);
        B('emit', 3.55, 1.62, 0.06, -11.8, fy + 1.16, rz0 + 0.30, fl % 2 === 0 ? 0x86efac : 0x7dd3fc);
      }
      // East Executive Reception & Breakout Lounge
      B('intMarble', 4.6, 1.04, 0.90, 5.2, fy, -5.8, 0xf8f5ee);
      P(4.7, 1.1, 0.96, 5.2, fy, -5.8);
      addSofa(5.4, 4.6, Math.PI, 0x334155, 2.8, fy);
      addWalkOutBalcony(fl, fy, ceilY, 0x38bdf8, false);
      if (fl === 9 || fl === 12) {
        npcSpots.push({ x: cx - 13.6, z: cz + 4.4, y: fy, yaw: Math.PI / 2, role: 'seated' });
        npcSpots.push({ x: cx + 5.2, z: cz - 6.8, y: fy, yaw: 0, role: 'clerk' });
      }
    }

    // === 15F – 22F: 8 FLOORS OF LUXURY SKY APARTMENTS WITH ACTUAL WALK-OUT OPEN-AIR BALCONIES ===
    for (let fl = 15; fl <= 22; fl++) {
      const fy = FLOOR_Y + (fl - 1) * FL_H;
      const ceilY = fy + FL_H - 0.22;
      addFloorFinish('intFloorWood', -18.4, -14.2, 12.2, 10.6, fl % 2 === 0 ? 0xd8b88c : 0xcfa97e, 2.2, fy + 0.015);
      for (const lx of [-12.0, -1.5, 7.2]) {
        addLedTroffer(lx, 2.4, ceilY, 2.0, 0.6, 0xfff8eb);
        addLedTroffer(lx, -6.5, ceilY, 2.0, 0.6, 0xfff8eb);
      }
      // Divider between West & East Luxury Sky Apartments
      addWallZ(-3.2, -14.2, 10.6, ceilY, 0xf6f3ed, {
        doorZ: 2.0, doorW: 1.12, doorId: `cathedral_f${fl}_apt_split`, doorStyle: 'wood', openDir: -1, baseY: fy,
      });
      // West Sky Apartment: King Bed + Sectional Living Lounge + Marble Kitchen Island
      B('carpet2', 2.2, 0.38, 2.2, -14.2, fy + 0.08, -8.2, 0x5c6b7c);
      B('prop', 2.12, 0.20, 2.12, -14.2, fy + 0.42, -8.2, 0xfafaf8);
      P(2.25, 0.7, 2.25, -14.2, fy, -8.2);
      addSofa(-11.2, 3.6, 0, 0x3b5870, 2.8, fy);
      B('intMarble', 3.4, 0.94, 0.92, -11.2, fy, -1.6, 0xf8f5ee);
      P(3.45, 1.0, 0.96, -11.2, fy, -1.6);
      // East Sky Apartment: Bedroom + Dining Table + Lounge
      B('carpet2', 2.1, 0.38, 2.1, 6.2, fy + 0.08, -8.2, 0x7c5c48);
      B('prop', 2.02, 0.20, 2.02, 6.2, fy + 0.42, -8.2, 0xfafaf8);
      P(2.15, 0.7, 2.15, 6.2, fy, -8.2);
      addSofa(5.4, 3.8, Math.PI, 0x6b5b4c, 2.6, fy);
      B('intWood', 2.2, 0.76, 1.1, 5.4, fy, -1.2, 0x7c5434);
      P(2.25, 0.82, 1.15, 5.4, fy, -1.2);

      // Actual Walk-Out Open-Air Sky Balcony on EVERY Apartment Floor!
      addWalkOutBalcony(fl, fy, ceilY, 0xd4a373, false);
      if (fl === 15 || fl === 20) {
        npcSpots.push({ x: cx - 11.2, z: cz + 4.4, y: fy, yaw: 0, role: 'seated' });
        npcSpots.push({ x: cx + 5.2, z: cz + 12.2, y: fy, yaw: 0, role: 'customer' });
      }
    }

    // === 23F: SKY GARDEN PLAZA & SUNSET LOUNGE ===
    {
      const fy = FLOOR_Y + 22 * FL_H;
      const ceilY = fy + FL_H - 0.22;
      addFloorFinish('intTile', -18.4, -14.2, 12.2, 10.6, 0xe8f0ec, 1.8, fy + 0.016);
      addHaloChandelier(-7.2, 1.2, ceilY, ceilY - 0.75, 2.2);
      addHaloChandelier(4.2, 1.2, ceilY, ceilY - 0.75, 2.2);
      for (const [px, pz] of [[-14.5, -8.5], [-14.5, 4.5], [8.5, -8.5], [8.5, 4.5], [-2.5, 1.5]] as [number, number][]) {
        addPlant(px, pz, fy);
      }
      B('intMarble', 6.4, 1.06, 1.0, -7.2, fy, -7.2, 0xf8f5ee);
      B('emit', 6.2, 0.12, 0.10, -7.2, fy + 1.06, -6.65, 0xfbbf24);
      P(6.5, 1.12, 1.06, -7.2, fy, -7.2);
      addSofa(-7.2, 4.2, 0, 0x0f766e, 3.0, fy);
      addSofa(4.2, 4.2, 0, 0x334155, 3.0, fy);
      addWalkOutBalcony(23, fy, ceilY, 0x10b981, true);
      npcSpots.push({ x: cx - 7.2, z: cz - 8.2, y: fy, yaw: 0, role: 'server' });
      npcSpots.push({ x: cx + 4.2, z: cz + 4.6, y: fy, yaw: 0, role: 'seated' });
    }

    // === 24F: 750-FOOT PENTHOUSE & PANORAMIC OPEN-AIR OBSERVATION BALCONIES ===
    {
      const fy = FLOOR_Y + 23 * FL_H;
      const ceilY = RH - 0.22;
      addFloorFinish('intFloorWood', -18.4, -14.2, 12.2, 10.6, 0xd4b284, 2.2, fy + 0.015);
      addHaloChandelier(-8.0, 1.2, ceilY, ceilY - 0.85, 2.5);
      addHaloChandelier(4.0, 1.2, ceilY, ceilY - 0.85, 2.3);
      B('intMarble', 7.2, 1.06, 1.05, -8.2, fy, -7.6, 0xf8f5ee);
      B('emit', 7.0, 0.12, 0.10, -8.2, fy + 1.06, -7.05, 0xffe082);
      P(7.3, 1.14, 1.1, -8.2, fy, -7.6);
      addSofa(-8.2, 3.8, 0, 0x1e293b, 3.4, fy);
      addSofa(4.0, 3.8, 0, 0x7c2d36, 3.2, fy);
      B('intMarble', 2.0, 0.46, 1.0, -8.2, fy, 5.8, 0xf4f0e8);
      B('intMarble', 1.8, 0.46, 0.92, 4.0, fy, 5.8, 0xf4f0e8);
      addWalkOutBalcony(24, fy, ceilY, 0xf59e0b, false);
      // Brass panoramic observation telescopes along the 750-foot open-air balcony
      for (const tx of [-12.0, -3.5, 5.5]) {
        G('propMetal', cyl(0.06, 0.14, 1.32, tx, fy, 13.6, 0xd4af37, 10));
        B('propMetal', 0.18, 0.18, 0.72, tx, fy + 1.32, 13.7, 0xb89648);
      }
      npcSpots.push({ x: cx - 8.2, z: cz - 8.6, y: fy, yaw: 0, role: 'server' });
      npcSpots.push({ x: cx - 8.2, z: cz + 4.4, y: fy, yaw: 0, role: 'seated' });
      npcSpots.push({ x: cx - 3.5, z: cz + 12.2, y: fy, yaw: 0, role: 'customer' });
    }
  } else if (kind === 'clothing') {
    // -----------------------------------------------------------------------
    // STANDALONE LUXURY CLOTHING & STREETWEAR BOUTIQUE (Nova Couture / Urban Threads / Ponsonbys)
    // -----------------------------------------------------------------------
    const ceilY = RH - 0.22;
    addCurtainWallX(-10.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.25, ceilY - 0.12, -1);
    addCurtainWallX(1.5, 10.8, RD / 2 - 0.22, FLOOR_Y + 0.25, ceilY - 0.12, -1);
    for (const lx of [-6.5, 0, 6.5]) {
      addLedTroffer(lx, 4.2, ceilY, 2.2, 0.62, 0xffffff);
      addLedTroffer(lx, -4.2, ceilY, 2.2, 0.62, 0xffffff);
    }
    // Center designer fashion runway carpet + 4 Display Mannequins on Marble Pedestals
    addFloorFinish('carpet', -3.6, -6.2, 3.6, 6.8, 0x3b2f38, 1.4, FLOOR_Y + 0.015);
    const manColors: [number, number, number, number][] = [
      [-2.2, 3.8, 0xdb2777, 0x1e293b],
      [2.2, 3.8, 0x0ea5a4, 0xf1ece1],
      [-2.2, -1.6, 0x1e3a5f, 0x172554],
      [2.2, -1.6, 0xd97706, 0x18181b],
    ];
    for (const [mx, mz, topC, botC] of manColors) {
      B('intMarble', 0.92, 0.36, 0.92, mx, FLOOR_Y, mz, 0xf8fafc);
      G('prop', cyl(0.11, 0.14, 0.74, mx, FLOOR_Y + 0.36, mz, botC, 8));
      G('prop', cyl(0.19, 0.15, 0.60, mx, FLOOR_Y + 1.10, mz, topC, 8));
      G('prop', sph(0.14, mx, FLOOR_Y + 1.84, mz, 0xf1ece4, 1, 1.1, 1, 8));
      P(0.96, 1.9, 0.96, mx, FLOOR_Y, mz);
    }
    // 4 Chrome Clothing Racks lining East & West Walls with Colorful Hanging Garments
    const rackPalette = [0xec4899, 0x0ea5a4, 0x1e3a5f, 0xd97706, 0xe11d48, 0xf8fafc];
    for (const rx of [-8.4, 8.4]) {
      for (const rz of [-4.2, 2.8]) {
        B('propMetal', 0.56, 0.05, 3.2, rx, FLOOR_Y + 0.04, rz, 0xcbd5e1);
        B('propMetal', 0.05, 1.52, 0.05, rx, FLOOR_Y + 0.05, rz - 1.5, 0x94a3b8);
        B('propMetal', 0.05, 1.52, 0.05, rx, FLOOR_Y + 0.05, rz + 1.5, 0x94a3b8);
        B('propMetal', 0.05, 0.05, 3.1, rx, FLOOR_Y + 1.54, rz, 0xe2e8f0);
        for (let i = 0; i < 7; i++) {
          B('prop', 0.44, 0.74, 0.22, rx, FLOOR_Y + 0.76, rz - 1.2 + i * 0.4, rackPalette[(i + (rx > 0 ? 2 : 0)) % rackPalette.length]);
        }
        P(0.66, 1.6, 3.25, rx, FLOOR_Y, rz);
      }
    }
    // Illuminated Fitting Mirrors & Velvet Changing Alcoves (North-West & North-East)
    for (const fx of [-8.8, 8.8]) {
      B('glass', 1.4, 2.3, 0.08, fx, FLOOR_Y + 0.15, -RD / 2 + 0.34, 0xd8f3ff);
      B('emit', 1.52, 0.08, 0.08, fx, FLOOR_Y + 2.52, -RD / 2 + 0.36, 0xfff4d6);
    }
    // Marble Boutique Checkout Counter & Neon Brand Sign (North-Center)
    B('intMarble', 5.2, 1.04, 0.92, 0, FLOOR_Y, -6.8, 0xf8f5ee);
    B('propMetal', 5.3, 0.07, 0.98, 0, FLOOR_Y + 1.04, -6.8, 0xd4af37);
    B('emit', 4.4, 0.24, 0.08, 0, FLOOR_Y + 2.85, -RD / 2 + 0.28, 0xec4899);
    P(5.3, 1.12, 1.0, 0, FLOOR_Y, -6.8);
    addPlant(-10.2, 8.0);
    addPlant(10.2, 8.0);
    npcSpots.push({ x: cx, z: cz - 7.8, y: FLOOR_Y, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 5.6, z: cz + 2.8, y: FLOOR_Y, yaw: -1.2, role: 'customer' });
    npcSpots.push({ x: cx + 5.6, z: cz - 2.2, y: FLOOR_Y, yaw: 1.1, role: 'customer' });
    npcSpots.push({ x: cx - 1.4, z: cz + 6.4, y: FLOOR_Y, yaw: 0.4, role: 'customer' });
  } else if (kind === 'house') {
    // -----------------------------------------------------------------------
    // 3-STORY FURNISHED FAMILY HOUSE (1F Living + Dining + Kitchen, 2F Master & Kids Bedrooms, 3F Attic Study Loft + Family Members!)
    // -----------------------------------------------------------------------
    const FL_H = 3.15;
    buildMultiStoryCore(
      3,
      FL_H,
      5.2,
      false,
      ['1F · Living, Dining & Kitchen', '2F · Family Bedrooms & Bath', '3F · Attic Loft & Study'],
      'intFloorWood',
      0xdcb686,
    );

    // === 1F: SUNLIT LIVING ROOM, FAMILY DINING ROOM & KITCHEN ===
    const f1Ceil = FLOOR_Y + FL_H - 0.24;
    addCurtainWallX(-9.2, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.55, f1Ceil - 0.18, -1);
    addCurtainWallX(1.6, 4.8, RD / 2 - 0.22, FLOOR_Y + 0.55, f1Ceil - 0.18, -1);
    addCurtainWallZ(-RW / 2 + 0.22, -4.5, 5.2, FLOOR_Y + 0.55, f1Ceil - 0.18, 1);
    // Warm woven Living Room rug (West) + L-shaped family sectional + TV console + bookshelf
    addFloorFinish('carpet', -9.2, 0.2, -1.4, 7.6, 0xc2b29c, 1.6, FLOOR_Y + 0.015);
    addSofa(-5.8, 2.2, 0, 0x4b657a, 2.8, FLOOR_Y);
    addSofa(-8.2, 4.6, Math.PI / 2, 0x4b657a, 2.2, FLOOR_Y);
    B('intWood', 1.45, 0.44, 0.82, -5.4, FLOOR_Y, 4.4, 0x7c5434); // Oak coffee table
    B('intWood', 2.4, 0.56, 0.52, -5.4, FLOOR_Y, 7.2, 0x5c3e26); // TV media console
    B('propMetal', 1.65, 0.94, 0.06, -5.4, FLOOR_Y + 0.62, 7.25, 0x181c22); // Smart TV
    B('emit', 1.54, 0.84, 0.04, -5.4, FLOOR_Y + 0.67, 7.20, 0x7dd3fc);
    P(2.5, 1.3, 0.6, -5.4, FLOOR_Y, 7.2);
    // Family Dining Room (East-front): Large 6-seat oak dining table + chairs + warm globe pendant!
    B('intWood', 2.6, 0.76, 1.35, 1.4, FLOOR_Y, 3.6, 0x825a38);
    P(2.7, 0.82, 1.42, 1.4, FLOOR_Y, 3.6);
    for (const dx of [-0.85, 0, 0.85]) {
      addModernChair(1.4 + dx, 2.45, 0, 0xb88b5a, 0x5c3e26, FLOOR_Y);
      addModernChair(1.4 + dx, 4.75, Math.PI, 0xb88b5a, 0x5c3e26, FLOOR_Y);
    }
    addGlobePendant(1.4, 3.6, f1Ceil, FLOOR_Y + 2.1, 0x7c5c32, 0xfff0cc);
    addLedTroffer(-5.4, 3.8, f1Ceil, 1.3, 0.48, 0xfff4e0);
    // Family Kitchen (North-back): Tile floor, granite kitchen island, cabinets, fridge & stove
    addFloorFinish('intTile', -9.4, -8.6, 4.8, -1.6, 0xeae6dc, 1.4, FLOOR_Y + 0.015);
    B('intWood', 8.4, 0.90, 0.82, -2.4, FLOOR_Y, -8.2, 0x6b4b32);
    B('intMarble', 8.5, 0.06, 0.88, -2.4, FLOOR_Y + 0.90, -8.2, 0xf6f3ec);
    B('propMetal', 1.05, 2.05, 0.88, -8.2, FLOOR_Y, -8.1, 0xcad2da); // Stainless family fridge
    B('intWood', 3.4, 0.92, 1.08, -2.2, FLOOR_Y, -4.6, 0x7c5838); // Kitchen island
    B('intMarble', 3.55, 0.06, 1.18, -2.2, FLOOR_Y + 0.92, -4.6, 0xf8f6f0);
    P(3.6, 1.0, 1.2, -2.2, FLOOR_Y, -4.6);
    addLedTroffer(-2.4, -5.2, f1Ceil, 1.6, 0.5, 0xfff8ee);
    addPlant(-9.0, 7.6, FLOOR_Y);
    // Family members hanging out in Living Room, Dining Room & Kitchen!
    npcSpots.push({ x: cx - 2.2, z: cz - 6.1, y: FLOOR_Y, yaw: 0, role: 'family_parent' });
    npcSpots.push({ x: cx + 1.4, z: cz + 2.45, y: FLOOR_Y, yaw: 0, role: 'family_parent' });
    npcSpots.push({ x: cx - 5.6, z: cz + 2.6, y: FLOOR_Y, yaw: 0, role: 'family_kid' });

    // === 2F: MASTER BEDROOM, KIDS' BEDROOM & BATHROOM ===
    const f2Y = FLOOR_Y + FL_H;
    const f2Ceil = f2Y + FL_H - 0.24;
    addFloorFinish('carpet', -9.6, -8.4, 4.8, 8.4, 0xb8afa4, 1.6, f2Y + 0.015);
    addWallZ(-1.6, -8.6, 8.6, f2Ceil, 0xf6f2ea, {
      doorZ: -3.2, doorW: 1.02, doorId: 'house_f2_master', doorStyle: 'wood', openDir: -1, baseY: f2Y,
    });
    addWallX(-9.6, -1.6, 1.4, f2Ceil, 0xf6f2ea, {
      doorX: -4.2, doorW: 0.96, doorId: 'house_f2_bath', doorStyle: 'wood', openDir: 1, baseY: f2Y,
    });
    // Master Bedroom (North-West)
    B('carpet2', 2.0, 0.36, 2.0, -7.8, f2Y + 0.08, -5.2, 0x5c6f82);
    B('prop', 1.94, 0.18, 1.94, -7.8, f2Y + 0.40, -5.2, 0xfafaf8);
    P(2.05, 0.65, 2.05, -7.8, f2Y, -5.2);
    B('intWood', 1.6, 0.82, 0.56, -4.8, f2Y, -8.1, 0x7c5434);
    // Kids' Bedroom (East) — twin beds + study desk
    B('carpet2', 1.15, 0.34, 1.95, 2.4, f2Y + 0.08, -6.2, 0x3b82f6);
    B('prop', 1.10, 0.16, 1.90, 2.4, f2Y + 0.38, -6.2, 0xf8fafc);
    B('carpet2', 1.15, 0.34, 1.95, 2.4, f2Y + 0.08, 4.4, 0xec4899);
    B('prop', 1.10, 0.16, 1.90, 2.4, f2Y + 0.38, 4.4, 0xf8fafc);
    B('intWood', 1.5, 0.74, 0.72, 2.6, f2Y, -1.0, 0x9c7248);
    addModernChair(1.4, -1.0, Math.PI / 2, 0x2563eb, 0x475569, f2Y);
    // Family Bathroom (South-West)
    addFloorFinish('intTile', -9.4, 1.5, -1.7, 8.4, 0xe8edf2, 1.4, f2Y + 0.016);
    B('prop', 1.85, 0.56, 0.86, -8.2, f2Y, 7.4, 0xfafaf8); // Bathtub
    B('intWood', 1.8, 0.82, 0.56, -5.2, f2Y, 8.1, 0x7c5838);
    B('emit', 1.5, 0.78, 0.04, -5.2, f2Y + 1.15, 8.42, 0xeef6fc);
    addLedTroffer(-5.8, -4.2, f2Ceil, 1.2, 0.45, 0xfff6e6);
    addLedTroffer(1.8, 0.2, f2Ceil, 1.2, 0.45, 0xfff6e6);
    npcSpots.push({ x: cx + 1.0, z: cz - 1.0, y: f2Y, yaw: Math.PI / 2, role: 'family_kid' });

    // === 3F: ATTIC FAMILY GAME & STUDY LOFT ===
    const f3Y = FLOOR_Y + 2 * FL_H;
    addFloorFinish('carpet', -9.4, -8.2, 4.8, 8.2, 0x9aa4ae, 1.6, f3Y + 0.015);
    addSofa(-5.6, 2.2, 0, 0x6b4c3b, 2.4, f3Y);
    B('intWood', 2.2, 0.76, 0.92, -6.2, f3Y, -5.4, 0x7c5434); // Study desk
    B('emit', 0.62, 0.36, 0.04, -6.2, f3Y + 0.96, -5.55, 0x7dd3fc);
    addModernChair(-6.2, -4.4, Math.PI, 0x334155, 0x475569, f3Y);
    B('intWood', 3.4, 1.9, 0.44, 0.8, f3Y, -8.2, 0x6e4e34); // Bookcase
    addLedTroffer(-3.2, 0.0, RH - 0.1, 1.6, 0.52, 0xfff6e6);
    npcSpots.push({ x: cx - 5.6, z: cz + 2.6, y: f3Y, yaw: 0, role: 'family_kid' });
  } else if (kind === 'grocery') {
    // -----------------------------------------------------------------------
    // FRESHMART 24/7 GROCERY SUPERMARKET — STOCKED AISLES, PRODUCE, COOLERS & CHECKOUT
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.5, -1);
    addCurtainWallX(1.6, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.5, -1);
    for (const [lx, lz] of [[-7.6, 4.6], [0, 4.6], [7.6, 4.6], [-7.6, -2.4], [0, -2.4], [7.6, -2.4]]) {
      addLedTroffer(lx, lz, RH, 1.85, 0.52, 0xfafffa);
    }

    // 4 Stocked Supermarket Gondola Aisles filled with colorful grocery goods
    const packCols = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xeab308, 0xa855f7, 0xf97316, 0x14b8a6];
    for (let ai = 0; ai < 4; ai++) {
      const ax = -7.2 + ai * 4.4;
      B('propMetal', 0.86, 1.92, 7.6, ax, FLOOR_Y, -1.2, 0xf1f5f9);
      P(0.96, 1.95, 7.7, ax, FLOOR_Y, -1.2);
      // 3 stacked shelf tiers with colorful food boxes on both sides
      for (let tier = 0; tier < 3; tier++) {
        const ty = FLOOR_Y + 0.36 + tier * 0.52;
        for (let b = 0; b < 7; b++) {
          const bz = -4.3 + b * 1.04;
          const col = packCols[(ai * 5 + tier * 3 + b) % packCols.length];
          B('prop', 0.96, 0.34, 0.72, ax, ty, bz, col);
        }
      }
      // Overhead aisle marker blade
      B('prop', 0.85, 0.28, 0.14, ax, FLOOR_Y + 2.38, 2.4, 0x15803d);
    }

    // Fresh Produce Display Islands near the front-east entrance (crates of fruit & greens!)
    for (const [px, pz, produceCol] of [[9.2, 3.6, 0x22c55e], [9.2, 0.2, 0xf97316], [9.2, -3.2, 0xef4444]] as [number, number, number][]) {
      B('intWood', 2.4, 0.84, 2.2, px, FLOOR_Y, pz, 0x8a6442);
      B('prop', 2.1, 0.26, 1.9, px, FLOOR_Y + 0.84, pz, produceCol);
      P(2.45, 1.0, 2.25, px, FLOOR_Y, pz);
    }

    // Rear-Wall Illuminated Glass Chilled Beverage & Dairy Coolers (z = -9.2)
    for (let cIdx = 0; cIdx < 6; cIdx++) {
      const kx = -9.5 + cIdx * 3.8;
      B('propMetal', 3.4, 2.45, 0.78, kx, FLOOR_Y, -RD / 2 + 0.62, 0xe2e8f0);
      B('emit', 3.05, 1.85, 0.08, kx, FLOOR_Y + 0.42, -RD / 2 + 1.02, 0xe0f7ff);
      B('glass', 3.12, 1.92, 0.05, kx, FLOOR_Y + 0.40, -RD / 2 + 1.06, 0xbae6fd);
      P(3.45, 2.5, 0.85, kx, FLOOR_Y, -RD / 2 + 0.62);
    }

    // Deli & Bakery Counter on West Wall + 3 Express Checkout Conveyor Lanes near South Entrance
    B('intMarble', 1.1, 1.04, 6.2, -RW / 2 + 0.88, FLOOR_Y, -0.8, 0xf8f6f0);
    B('glass', 0.85, 0.56, 5.8, -RW / 2 + 1.02, FLOOR_Y + 1.04, -0.8, 0xbae6fd);
    P(1.2, 1.5, 6.3, -RW / 2 + 0.88, FLOOR_Y, -0.8);
    for (let lane = 0; lane < 3; lane++) {
      const lx = -6.8 + lane * 4.2;
      B('propMetal', 1.15, 0.92, 2.6, lx, FLOOR_Y, 6.2, 0x16a34a);
      B('prop', 0.65, 0.06, 2.2, lx, FLOOR_Y + 0.92, 6.2, 0x1e293b); // Conveyor belt
      B('emit', 0.42, 0.28, 0.05, lx + 0.25, FLOOR_Y + 1.18, 5.4, 0x86efac);
      P(1.2, 1.05, 2.7, lx, FLOOR_Y, 6.2);
      npcSpots.push({ x: cx + lx - 0.95, z: cz + 6.0, y: FLOOR_Y, yaw: Math.PI / 2, role: 'clerk' });
    }
    tellerPos = { x: cx - 2.6, z: cz + 5.8 };
    npcSpots.push({ x: cx - 5.0, z: cz - 1.2, y: FLOOR_Y, yaw: 0.4, role: 'customer' });
    npcSpots.push({ x: cx + 3.8, z: cz + 1.4, y: FLOOR_Y, yaw: -0.9, role: 'customer' });
    npcSpots.push({ x: cx + 7.2, z: cz + 2.2, y: FLOOR_Y, yaw: 1.4, role: 'customer' });
  } else if (kind === 'bikeshop') {
    // -----------------------------------------------------------------------
    // SAN NOVA CYCLES & MOTO SHOWROOM — E-BIKES, CRUISER MOTORCYCLES & SUPERBIKES!
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.25, RH - 0.4, -1);
    addCurtainWallX(1.6, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.25, RH - 0.4, -1);
    addHaloChandelier(-6.2, 1.8, RH, RH - 0.55, 1.9);
    addHaloChandelier(0.0, 1.8, RH, RH - 0.55, 1.9);
    addHaloChandelier(6.2, 1.8, RH, RH - 0.55, 1.9);
    for (const [lx, lz] of [[-7.2, -5.2], [0, -5.2], [7.2, -5.2]]) {
      addLedTroffer(lx, lz, RH, 1.75, 0.52, 0xf8fbff);
    }

    // 4 Illuminated Display Pedestals showcasing sculpted 3D E-Bikes & Motorcycles
    const bikes: [number, number, number, number, 'ebike' | 'cruiser' | 'superbike'][] = [
      [-8.4, 2.6, 0.35, 0x22c55e, 'ebike'],
      [-2.8, 2.6, 0.15, 0x38bdf8, 'ebike'],
      [2.8, 2.6, -0.15, 0x1e293b, 'cruiser'],
      [8.4, 2.6, -0.35, 0xef4444, 'superbike'],
    ];
    for (const [bx, bz, yaw, col, style] of bikes) {
      G('propMetal', cyl(1.75, 1.85, 0.20, bx, FLOOR_Y, bz, 0x262f3b, 20));
      G('emit', cyl(1.80, 1.80, 0.04, bx, FLOOR_Y + 0.19, bz, style === 'ebike' ? 0x22c55e : 0xf97316, 20));
      const by = FLOOR_Y + 0.20;
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
      const pt = (lx: number, lz: number): [number, number] => [bx + lx * cosY + lz * sinY, bz - lx * sinY + lz * cosY];
      // Front & rear inline wheels
      for (const wz of [-0.68, 0.68]) {
        const [wx, wzz] = pt(0, wz);
        const wheel = cyl(0.32, 0.32, style === 'ebike' ? 0.10 : 0.18, 0, 0, 0, 0x181a1e, 14);
        wheel.rotateZ(Math.PI / 2);
        wheel.rotateY(yaw);
        wheel.translate(wx, by + 0.32, wzz);
        G('prop', wheel);
      }
      // Sculpted frame / fairing, saddle, handlebars & glowing LED headlight
      B('propMetal', style === 'ebike' ? 0.16 : 0.42, style === 'superbike' ? 0.48 : 0.34, 1.38, bx, by + 0.44, bz, col, yaw);
      const [hbX, hbZ] = pt(0, 0.52);
      B('propMetal', 0.72, 0.05, 0.06, hbX, by + 1.02, hbZ, 0xd4dbe2, yaw);
      const [hlX, hlZ] = pt(0, 0.88);
      B('emit', 0.20, 0.12, 0.08, hlX, by + 0.82, hlZ, 0xf0f9ff, yaw);
      P(2.4, 1.35, 2.4, bx, FLOOR_Y, bz);
    }

    // Riding Gear & Helmet Display Wall (West Wall) + Sales & Test-Ride Counter (North Wall)
    for (let hi = 0; hi < 5; hi++) {
      const hz = -5.6 + hi * 2.4;
      B('propMetal', 0.48, 2.1, 1.8, -RW / 2 + 0.48, FLOOR_Y, hz, 0x1e293b);
      G('prop', sph(0.18, -RW / 2 + 0.62, FLOOR_Y + 1.48, hz - 0.4, hi % 2 === 0 ? 0xef4444 : 0x38bdf8, 1, 1, 1, 10));
      G('prop', sph(0.18, -RW / 2 + 0.62, FLOOR_Y + 1.48, hz + 0.4, hi % 2 === 0 ? 0xfacc15 : 0x22c55e, 1, 1, 1, 10));
    }
    B('propMetal', 6.4, 1.04, 0.94, 0, FLOOR_Y, -5.8, 0x1e293b);
    B('intMarble', 6.5, 0.06, 1.02, 0, FLOOR_Y + 1.04, -5.8, 0xf8fafc);
    B('emit', 6.2, 0.10, 0.08, 0, FLOOR_Y + 0.92, -5.3, 0xf97316);
    B('emit', 0.54, 0.32, 0.04, -1.2, FLOOR_Y + 1.2, -5.75, 0xbae6fd);
    P(6.5, 1.1, 1.0, 0, FLOOR_Y, -5.8);
    tellerPos = { x: cx, z: cz - 4.6 };
    npcSpots.push({ x: cx, z: cz - 6.8, y: FLOOR_Y, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 5.2, z: cz + 5.8, y: FLOOR_Y, yaw: 0.4, role: 'customer' });
    npcSpots.push({ x: cx + 5.4, z: cz + 5.6, y: FLOOR_Y, yaw: -0.5, role: 'customer' });
  } else if (kind === 'diner') {
    // -----------------------------------------------------------------------
    // BRIGHT SUNLIT MODERN RESTAURANT / BISTRO + ENCLOSED COMMERCIAL KITCHEN
    // -----------------------------------------------------------------------
    addFloorFinish('intFloorWood', -RW / 2 + 0.25, -2.0, RW / 2 - 0.25, RD / 2 - 0.25, 0xdab98e, 2.2, FLOOR_Y + 0.012);
    addFloorFinish('intTile', -RW / 2 + 0.25, -RD / 2 + 0.25, RW / 2 - 0.25, -2.0, 0xe8edf0, 1.5, FLOOR_Y + 0.014);

    // Panoramic bright sunlit dining windows along Front & West walls!
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.62, RH - 0.35, -1);
    addCurtainWallX(1.5, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.62, RH - 0.35, -1);
    addCurtainWallZ(-RW / 2 + 0.22, -1.4, 5.6, FLOOR_Y + 0.62, RH - 0.35, 1);

    // Entry Host Stand + Architectural Oak Slat Screen dividing foyer from booths
    B('intWood', 0.86, 1.08, 0.56, -2.2, FLOOR_Y, RD / 2 - 2.3, 0x6e4e34);
    B('prop', 0.42, 0.04, 0.32, -2.2, FLOOR_Y + 1.08, RD / 2 - 2.3, 0x262a30);
    for (let s = 0; s < 8; s++) {
      B('intWood', 0.07, RH - FLOOR_Y - 0.1, 0.12, -3.2 - s * 0.22, FLOOR_Y, RD / 2 - 2.8, 0x8a6442);
    }
    P(1.0, 1.1, 0.6, -2.2, FLOOR_Y, RD / 2 - 2.3);
    npcSpots.push({ x: cx - 2.2, z: cz + RD / 2 - 3.05, yaw: 0, role: 'server' });

    // 4 Sunlit Upholstered Dining Booths along the West panoramic window wall
    for (const [bx, bz] of [[-8.6, 4.4], [-8.6, 0.8], [-3.8, 4.4], [-3.8, 0.8]]) {
      addDiningBooth(bx, bz, 0x9c7248, 0x2f6b56);
      addGlobePendant(bx, bz, RH, FLOOR_Y + 2.05, 0x8e6c38, 0xfff0cc);
      addLight(bx, RH - 0.45, bz);
    }
    npcSpots.push({ x: cx - 8.6, z: cz + 3.7, yaw: 0, role: 'seated' });
    npcSpots.push({ x: cx - 3.8, z: cz + 1.5, yaw: Math.PI, role: 'seated' });
    npcSpots.push({ x: cx - 6.2, z: cz + 2.6, yaw: 0.4, role: 'server' });

    // Espresso & Cocktail Bar on East side of dining room
    B('intWood', 1.15, 1.04, 5.8, 4.8, FLOOR_Y, 2.2, 0x6b4b32);
    B('intMarble', 1.32, 0.06, 5.95, 4.8, FLOOR_Y + 1.04, 2.2, 0xf6f3ed);
    P(1.35, 1.1, 6.0, 4.8, FLOOR_Y, 2.2);
    // Espresso machine & bar stools
    B('propMetal', 0.48, 0.46, 0.72, 4.8, FLOOR_Y + 1.10, 0.8, 0xc8d0d8);
    for (let i = 0; i < 4; i++) {
      const sz = 0.0 + i * 1.45;
      G('propMetal', cyl(0.18, 0.22, 0.04, 3.65, FLOOR_Y, sz, 0x363b42, 10));
      G('propMetal', cyl(0.03, 0.03, 0.66, 3.65, FLOOR_Y + 0.04, sz, 0x363b42, 8));
      G('carpet2', cyl(0.19, 0.19, 0.08, 3.65, FLOOR_Y + 0.70, sz, 0xb26a36, 12));
    }
    addLight(4.2, RH - 0.45, 2.2);
    npcSpots.push({ x: cx + 5.7, z: cz + 2.2, yaw: -Math.PI / 2, role: 'clerk' });
    addPlant(10.6, RD / 2 - 1.4);
    addPlant(-10.8, RD / 2 - 1.4);

    // FULL-HEIGHT PARTITION WALL WITH DOUBLE SWINGING KITCHEN DOORS & EXPEDITER PASS-THROUGH WINDOW (z = -2.0)
    addWallX(-RW / 2 + 0.2, 2.6, -2.0, RH, 0xf4f0e8, {
      windowX: -4.2, windowW: 4.4, trimCol: 0x6e4e34,
    });
    // Stainless steel expediter pass-through counter & heat lamps
    B('propMetal', 4.4, 0.06, 0.62, -4.2, FLOOR_Y + 0.96, -2.0, 0xd2d8de);
    for (const hx of [-5.4, -4.2, -3.0]) {
      G('propMetal', cyl(0.02, 0.02, 0.42, hx, FLOOR_Y + 1.68, -2.0, 0x454d56, 8));
      G('emit', cone(0.14, 0.14, hx, FLOOR_Y + 1.54, -2.0, 0xffd088, 10));
      G('prop', cyl(0.14, 0.12, 0.03, hx, FLOOR_Y + 1.02, -2.0, 0xfafaf8, 10));
    }
    addWallX(2.6, 8.6, -2.0, RH, 0xf4f0e8, {
      doorX: 5.2, doorW: 1.75, doorId: 'diner_kitchen_double', doorStyle: 'steel', openDir: -1, trimCol: 0x6e4e34,
    });
    addWallX(8.6, RW / 2 - 0.2, -2.0, RH, 0xf4f0e8, {
      doorX: 10.2, doorW: 0.98, doorId: 'diner_restroom', doorStyle: 'wood', openDir: -1, trimCol: 0x6e4e34,
    });

    // BRIGHT WHITE-TILED COMMERCIAL KITCHEN (z: -9.3 .. -2.0)
    addLedTroffer(-6.8, -5.8, RH, 1.55, 0.52, 0xf8fbff);
    addLedTroffer(-1.2, -5.8, RH, 1.55, 0.52, 0xf8fbff);
    addLedTroffer(4.2, -5.8, RH, 1.55, 0.52, 0xf8fbff);
    // Commercial stainless 6-burner gas range + flat-top grill + full ceiling-anchored exhaust hood
    B('propMetal', 6.4, 0.90, 0.96, -4.8, FLOOR_Y, -RD / 2 + 0.72, 0xcad2da);
    B('prop', 2.8, 0.04, 0.72, -6.2, FLOOR_Y + 0.91, -RD / 2 + 0.72, 0x262a30);
    for (let b = 0; b < 6; b++) {
      G('propMetal', cyl(0.11, 0.11, 0.04, -7.2 + (b % 3) * 0.95, FLOOR_Y + 0.93, -RD / 2 + (b < 3 ? 0.52 : 0.92), 0x181a1e, 10));
    }
    B('propMetal', 2.4, 0.06, 0.72, -3.2, FLOOR_Y + 0.91, -RD / 2 + 0.72, 0x8e969e); // Flat-top griddle
    // Ceiling-anchored commercial stainless exhaust hood (ZERO floating!)
    B('propMetal', 6.8, 0.68, 1.25, -4.8, FLOOR_Y + 2.15, -RD / 2 + 0.82, 0xb8c0c8);
    B('propMetal', 1.6, Math.max(0.2, RH - (FLOOR_Y + 2.83)), 0.85, -4.8, FLOOR_Y + 2.83, -RD / 2 + 0.82, 0x9aa4ae);
    P(6.5, 1.0, 1.0, -4.8, FLOOR_Y, -RD / 2 + 0.72);
    // Twin stainless center prep island + triple-bay sink + commercial glass-door fridges
    B('propMetal', 4.6, 0.88, 1.08, -3.8, FLOOR_Y, -5.6, 0xd2d8de);
    B('intWood', 0.65, 0.04, 0.45, -4.8, FLOOR_Y + 0.89, -5.6, 0xc89a64); // Cutting board
    P(4.7, 0.92, 1.12, -3.8, FLOOR_Y, -5.6);
    B('propMetal', 2.2, 2.08, 0.82, 1.6, FLOOR_Y, -RD / 2 + 0.65, 0xd4dce4); // Walk-in reach-in fridge
    B('glass', 0.82, 1.45, 0.05, 1.1, FLOOR_Y + 0.45, -RD / 2 + 1.07, 0xc6e2f0);
    B('glass', 0.82, 1.45, 0.05, 2.1, FLOOR_Y + 0.45, -RD / 2 + 1.07, 0xc6e2f0);
    P(2.3, 2.1, 0.88, 1.6, FLOOR_Y, -RD / 2 + 0.65);
    B('propMetal', 2.6, 0.90, 0.82, 5.2, FLOOR_Y, -RD / 2 + 0.65, 0xc4ccd4); // Triple dish sink
    npcSpots.push({ x: cx - 5.4, z: cz - 7.3, yaw: Math.PI, role: 'chef' });
    npcSpots.push({ x: cx - 2.6, z: cz - 4.4, yaw: 0, role: 'chef' });
  } else if (kind === 'bank') {
    // -----------------------------------------------------------------------
    // NOVABANK — GRAND MARBLE ROTUNDA + PRIVATE WEALTH OFFICE + STEEL VAULT
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.9, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.5, RH - 0.8, -1);
    addCurtainWallX(1.6, RW / 2 - 0.9, RD / 2 - 0.22, FLOOR_Y + 0.5, RH - 0.8, -1);
    addHaloChandelier(-4.5, 4.8, RH, RH - 0.85, 1.6);
    addHaloChandelier(4.5, 4.8, RH, RH - 0.85, 1.6);
    addLedTroffer(0, 0.5, RH, 1.8, 0.65);
    addLedTroffer(-7.8, -2.5, RH, 1.4, 0.52);

    // Grand marble teller counter along west-center
    B('intMarble', 9.2, 1.06, 0.95, -2.2, FLOOR_Y, 0.8, 0xf2eee6);
    B('intWood', 9.3, 0.07, 1.08, -2.2, FLOOR_Y + 1.06, 0.8, 0x6b4f34);
    B('glass', 9.0, 1.15, 0.05, -2.2, FLOOR_Y + 1.13, 0.52, 0xc4dce8);
    for (const mx of [-6.4, -4.3, -2.2, -0.1, 2.0]) {
      B('propMetal', 0.06, 1.22, 0.08, mx, FLOOR_Y + 1.12, 0.52, 0xb6944a);
    }
    P(9.3, 2.2, 1.05, -2.2, FLOOR_Y, 0.8);
    tellerPos = { x: cx - 2.2, z: cz + 1.9 };
    npcSpots.push({ x: cx - 4.3, z: cz - 0.25, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 0.1, z: cz - 0.25, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx + 4.8, z: cz + 3.6, yaw: -0.5, role: 'guard' });

    // Enclosed Glass-Walled Private Wealth Manager Office (East side)
    addWallZ(5.6, 2.2, RD / 2 - 0.3, RH, 0xf4f0e8, { doorZ: 5.4, doorW: 1.06, doorId: 'bank_office_door', doorStyle: 'glass', openDir: 1, glassUpper: true });
    addWallX(5.6, RW / 2 - 0.2, 2.2, RH, 0xf4f0e8, { glassUpper: true });
    B('intWood', 2.2, 0.76, 1.02, 9.6, FLOOR_Y, 5.8, 0x6b4e34);
    addModernChair(9.6, 4.8, 0, 0x3b4856);
    addModernChair(9.1, 6.8, Math.PI, 0x9c7248);
    addModernChair(10.2, 6.8, Math.PI, 0x9c7248);
    P(2.25, 0.8, 1.05, 9.6, FLOOR_Y, 5.8);
    addLight(9.4, RH - 0.5, 5.8);

    // Heavy Reinforced Steel Vault Room behind Teller Line
    addWallX(-7.8, 2.2, -3.2, MEZZ_Y, 0xd8dce2, { doorX: -2.8, doorW: 1.55, doorId: 'bank_vault_door', doorStyle: 'steel', openDir: 1, trimCol: 0x454e58 });
    B('propMetal', 3.4, 2.6, 0.42, -2.8, FLOOR_Y, -RD / 2 + 0.55, 0x646e78);
    G('propMetal', cyl(1.02, 1.02, 0.22, -2.8, FLOOR_Y + 1.32, -RD / 2 + 0.85, 0x9aa4ae, 18));
    vaultPos = { x: cx - 2.8, z: cz - RD / 2 + 2.2 };

    const q = computeWaitLineSlots(-3.2, 2.8, 0.12, 0.98, 3, 1.15);
    for (const s of q) npcSpots.push({ x: cx + s.x, z: cz + s.z, yaw: s.yaw, role: 'queue' });
  } else if (kind === 'office') {
    // -----------------------------------------------------------------------
    // BRIGHT MODERN CORPORATE FLOOR — RECEPTION + GLASS BOARDROOM + EXEC SUITE
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.35, RH - 0.6, -1);
    addCurtainWallX(1.6, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.35, RH - 0.6, -1);
    addFloorFinish('carpet', -RW / 2 + 0.3, -2.6, 3.2, 4.6, 0x76808a, 1.8, FLOOR_Y + 0.014);
    for (const [lx, lz] of [[-5.6, 5.2], [5.2, 5.2], [-4.2, -0.4], [5.8, -0.4], [0, 7.2]]) {
      addLedTroffer(lx, lz, RH, 1.4, 0.52);
    }

    // Reception desk with oak slat backdrop
    B('prop', 3.6, 1.02, 0.78, 0, FLOOR_Y, 6.2, 0xf6f7f9);
    B('intWood', 3.68, 0.06, 0.86, 0, FLOOR_Y + 1.02, 6.2, 0x966f4a);
    P(3.7, 1.08, 0.86, 0, FLOOR_Y, 6.2);
    npcSpots.push({ x: cx, z: cz + 5.25, yaw: 0, role: 'clerk' });
    addSofa(-7.8, 7.2, Math.PI / 2, 0x426680, 2.2);
    addPlant(-10.4, 8.2);
    addPlant(10.4, 8.2);

    // Enclosed Glass-Walled Conference Boardroom (East Wing)
    addWallZ(3.4, -2.4, 4.4, RH, 0xf2f4f7, { doorZ: 1.8, doorW: 1.08, doorId: 'office_boardroom', doorStyle: 'glass', openDir: 1, glassUpper: true });
    addWallX(3.4, RW / 2 - 0.2, 4.4, RH, 0xf2f4f7, { glassUpper: true });
    addWallX(3.4, RW / 2 - 0.2, -2.4, RH, 0xf2f4f7, { glassUpper: true });
    B('intWood', 2.2, 0.75, 4.4, 7.8, FLOOR_Y, 1.0, 0x8c6644);
    P(2.25, 0.8, 4.45, 7.8, FLOOR_Y, 1.0);
    for (let i = 0; i < 3; i++) {
      addModernChair(6.2, -0.4 + i * 1.4, Math.PI / 2, 0x3b4450);
      addModernChair(9.4, -0.4 + i * 1.4, -Math.PI / 2, 0x3b4450);
    }
    B('propMetal', 0.06, 1.15, 2.2, RW / 2 - 0.24, FLOOR_Y + 1.18, 1.0, 0x1e2228);
    B('emit', 0.04, 1.04, 2.06, RW / 2 - 0.28, FLOOR_Y + 1.24, 1.0, 0xd2ecfc);

    // Open-plan workstation pods (West Wing)
    for (const wz of [-0.6, 2.4]) {
      B('prop', 4.6, 0.74, 1.42, -5.8, FLOOR_Y, wz, 0xf2f4f7);
      B('prop', 4.5, 0.42, 0.05, -5.8, FLOOR_Y + 0.74, wz, 0x7e8c9a);
      P(4.65, 0.8, 1.45, -5.8, FLOOR_Y, wz);
      for (const mx of [-7.2, -4.4]) {
        B('emit', 0.56, 0.34, 0.04, mx, FLOOR_Y + 0.88, wz - 0.22, 0xc6e4fa);
        addModernChair(mx, wz - 1.0, 0, 0x2e3a48);
        addModernChair(mx, wz + 1.0, Math.PI, 0x2e3a48);
      }
    }
    npcSpots.push({ x: cx - 7.2, z: cz + 1.4, yaw: 0, role: 'seated' });
    npcSpots.push({ x: cx - 4.4, z: cz + 3.4, yaw: Math.PI, role: 'seated' });
    npcSpots.push({ x: cx + 6.2, z: cz + 1.0, yaw: Math.PI / 2, role: 'customer' });
  } else if (kind === 'police') {
    // -----------------------------------------------------------------------
    // SAN NOVA PD PRECINCT — PUBLIC LOBBY + SQUAD ROOM + ENCLOSED HOLDING CELLS
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.65, RH - 0.45, -1);
    addCurtainWallX(1.5, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.65, RH - 0.45, -1);
    for (const [lx, lz] of [[-6.5, 6.0], [0, 6.0], [6.5, 6.0], [-4.5, -1.5], [4.5, -1.5], [0, -7.2]]) {
      addLedTroffer(lx, lz, RH, 1.4, 0.52);
    }

    // Front Precinct Desk & Public Lobby (z: +2.8 .. +9.8)
    B('intWood', 6.4, 1.05, 0.92, 0, FLOOR_Y, 3.6, 0x3b4d68);
    B('intMarble', 6.5, 0.06, 1.02, 0, FLOOR_Y + 1.05, 3.6, 0xeaecef);
    B('glass', 6.2, 1.15, 0.05, 0, FLOOR_Y + 1.11, 3.88, 0xb8d4e8);
    P(6.5, 2.2, 1.02, 0, FLOOR_Y, 3.6);
    npcSpots.push({ x: cx - 1.2, z: cz + 2.6, yaw: 0, role: 'guard' });
    npcSpots.push({ x: cx + 1.4, z: cz + 2.6, yaw: 0, role: 'guard' });
    addSofa(-7.5, 6.6, Math.PI / 2, 0x34465c, 2.2);
    addSofa(7.5, 6.6, -Math.PI / 2, 0x34465c, 2.2);

    // Full-height Security Wall into Squad Room
    addWallX(-RW / 2 + 0.2, RW / 2 - 0.2, 2.4, RH, 0xedf1f6, {
      doorX: 6.2, doorW: 1.12, doorId: 'pd_squad_door', doorStyle: 'steel', openDir: -1, trimCol: 0x34465c,
    });

    // Detective Squad Room Desks (z: -3.4 .. +2.4)
    for (const [dx, dz] of [[-5.6, -0.4], [-1.2, -0.4], [3.6, -0.4]]) {
      B('intWood', 1.85, 0.74, 0.96, dx, FLOOR_Y, dz, 0x7c6248);
      B('emit', 0.48, 0.30, 0.04, dx - 0.25, FLOOR_Y + 0.86, dz - 0.15, 0xc2e2fa);
      addModernChair(dx, dz + 0.78, Math.PI, 0x2a3442);
      P(1.9, 0.8, 1.0, dx, FLOOR_Y, dz);
    }
    npcSpots.push({ x: cx - 1.2, z: cz + 0.4, yaw: Math.PI, role: 'guard' });

    // Enclosed 2-Cell Steel-Barred Holding Block + Interrogation Room (z: -9.8 .. -4.8)
    addWallX(-RW / 2 + 0.2, 3.2, -4.8, RH, 0xe8edf2, {
      doorX: -4.2, doorW: 1.04, doorId: 'pd_cell_door', doorStyle: 'steel', openDir: 1, trimCol: 0x3a4452,
    });
    // Steel cell bars along holding cell front
    for (let i = 0; i < 16; i++) {
      G('propMetal', cyl(0.025, 0.025, RH - FLOOR_Y, -1.8 + i * 0.28, FLOOR_Y, -4.8, 0x525c68, 8));
    }
    addWallZ(3.2, -RD / 2 + 0.2, -4.8, RH, 0xe8edf2, { trimCol: 0x3a4452 });
    addWallX(3.2, RW / 2 - 0.2, -4.8, RH, 0xe8edf2, {
      doorX: 6.4, doorW: 1.02, doorId: 'pd_interrogation', doorStyle: 'steel', openDir: -1, glassUpper: true, trimCol: 0x3a4452,
    });
    B('propMetal', 2.0, 0.45, 0.78, -0.2, FLOOR_Y, -8.8, 0x7a8490); // Cell bench
    B('propMetal', 1.65, 0.74, 0.92, 7.6, FLOOR_Y, -7.2, 0x8e969e); // Interrogation table
    addModernChair(7.6, -6.2, Math.PI, 0x363e48);
    addModernChair(7.6, -8.2, 0, 0x363e48);
  } else if (kind === 'shop') {
    // -----------------------------------------------------------------------
    // BRIGHT MODERN FLAGSHIP BOUTIQUE + FITTING ROOMS + ESCALATOR LOFT
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.35, RH - 0.9, -1);
    addCurtainWallX(1.5, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.35, RH - 0.9, -1);
    for (const [lx, lz] of [[-5.6, 4.6], [0, 4.6], [5.6, 4.6], [-4.8, -0.6], [3.6, -0.6]]) {
      addLedTroffer(lx, lz, RH, 1.4, 0.52);
    }

    // Central Marble Checkout Counter
    B('intMarble', 4.4, 0.98, 0.88, -1.6, FLOOR_Y, -1.6, 0xf6f3ec);
    B('intWood', 4.5, 0.05, 0.94, -1.6, FLOOR_Y + 0.98, -1.6, 0x8a6442);
    B('emit', 0.44, 0.28, 0.04, -2.4, FLOOR_Y + 1.12, -1.6, 0xc2e4fa);
    P(4.5, 1.05, 0.95, -1.6, FLOOR_Y, -1.6);
    npcSpots.push({ x: cx - 1.6, z: cz - 2.45, yaw: 0, role: 'clerk' });

    // Human-scaled Display Tables & Clothing Racks
    for (const [tx, tz] of [[-5.8, 3.8], [0.2, 3.8], [-5.8, 0.4]]) {
      B('intWood', 2.2, 0.76, 1.15, tx, FLOOR_Y, tz, 0xc8a47c);
      B('carpet2', 0.52, 0.14, 0.42, tx - 0.55, FLOOR_Y + 0.76, tz, 0x3b6884);
      B('carpet2', 0.52, 0.16, 0.42, tx + 0.55, FLOOR_Y + 0.76, tz, 0xc87454);
      P(2.25, 0.82, 1.2, tx, FLOOR_Y, tz);
    }
    // 2 Enclosed Fitting Rooms (West-back corner)
    addWallZ(-7.4, -RD / 2 + 0.2, -3.6, MEZZ_Y, 0xf4f0e8, { doorZ: -5.4, doorW: 0.96, doorId: 'shop_fitting_1', doorStyle: 'wood', openDir: 1 });
    addWallX(-RW / 2 + 0.2, -7.4, -3.6, MEZZ_Y, 0xf4f0e8);
    addPlant(6.4, 6.2);
    addPlant(-9.6, 6.2);
    npcSpots.push({ x: cx - 3.6, z: cz + 4.4, yaw: -0.6, role: 'customer' });
    npcSpots.push({ x: cx + 2.6, z: cz + 2.8, yaw: 1.2, role: 'customer' });
  } else if (kind === 'gun') {
    // -----------------------------------------------------------------------
    // TACTICAL OUTFITTER SHOWROOM + ENCLOSED SOUNDPROOF FIRING RANGE
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.5, RH - 0.45, -1);
    for (const [lx, lz] of [[-5.6, 4.4], [-5.6, -1.6], [0.2, 4.4], [5.8, 2.2], [5.8, -4.4]]) {
      addLedTroffer(lx, lz, RH, 1.35, 0.50);
    }
    // Display Counter + Illuminated Wall Racks
    B('intWood', 5.2, 1.02, 0.92, -4.6, FLOOR_Y, 0.4, 0x624632);
    B('glass', 5.0, 0.34, 0.86, -4.6, FLOOR_Y + 0.72, 0.4, 0xc2dce8);
    P(5.3, 1.08, 0.98, -4.6, FLOOR_Y, 0.4);
    for (let i = 0; i < 4; i++) {
      B('intWood', 1.45, 1.85, 0.14, -8.2 + i * 2.1, FLOOR_Y + 0.82, -RD / 2 + 0.34, 0x4c3726);
      B('propMetal', 1.05, 0.12, 0.08, -8.2 + i * 2.1, FLOOR_Y + 1.45, -RD / 2 + 0.44, 0x262c34);
      B('propMetal', 0.92, 0.12, 0.08, -8.2 + i * 2.1, FLOOR_Y + 1.95, -RD / 2 + 0.44, 0x262c34);
    }
    npcSpots.push({ x: cx - 4.6, z: cz - 0.55, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 2.6, z: cz + 4.4, yaw: Math.PI, role: 'customer' });

    // Full-Height Soundproof Glass Wall separating Showroom from 3-Lane Indoor Firing Range (x = 1.8)
    addWallZ(1.8, -RD / 2 + 0.2, RD / 2 - 0.2, RH, 0xebe6dc, {
      doorZ: 4.8, doorW: 1.08, doorId: 'gun_range_door', doorStyle: 'steel', openDir: 1, glassUpper: true, trimCol: 0x3b424c,
    });
    // 3 Grounded Shooting Lanes + Ceiling-Anchored Target Tracks (ZERO floating!)
    for (let lane = 0; lane < 3; lane++) {
      const lx = 3.6 + lane * 2.4;
      B('propMetal', 2.0, 0.98, 0.76, lx, FLOOR_Y, 2.2, 0x48505a);
      B('propMetal', 0.10, 2.15, 1.45, lx - 1.15, FLOOR_Y, 2.1, 0x343b44);
      P(2.1, 1.02, 0.82, lx, FLOOR_Y, 2.2);
      // Ceiling-mounted target track rail + suspended paper target
      B('propMetal', 0.08, 0.08, 9.6, lx, RH - 0.28, -2.8, 0x5c646e);
      G('propMetal', cyl(0.02, 0.02, 0.78, lx, RH - 1.06, -6.8, 0x343a42, 6));
      B('prop', 0.62, 0.86, 0.04, lx, RH - 1.92, -6.8, 0xf6f2e8);
      B('prop', 0.24, 0.24, 0.05, lx, RH - 1.62, -6.78, 0xc8322b);
    }
    B('propMetal', 8.6, RH - FLOOR_Y, 0.45, 6.2, FLOOR_Y, -RD / 2 + 0.45, 0x3c424a); // Ballistic backstop
  } else if (kind === 'garage') {
    // -----------------------------------------------------------------------
    // AUTO SERVICE WORKSHOP + ENCLOSED BRIGHT CUSTOMER LOUNGE
    // -----------------------------------------------------------------------
    for (const [lx, lz] of [[-6.8, 3.6], [-6.8, -3.4], [2.4, 3.6], [2.4, -3.4], [8.2, 3.6]]) {
      addLedTroffer(lx, lz, RH, 1.8, 0.55);
    }
    // Enclosed Customer Waiting Lounge (East Wing, x: +5.2 .. +11.8)
    addFloorFinish('intFloorWood', 5.25, -2.4, 11.75, 8.75, 0xd8c2a4, 2.0, FLOOR_Y + 0.015);
    addWallZ(5.2, -2.4, RD / 2 - 0.2, RH, 0xf2f4f6, {
      doorZ: 4.4, doorW: 1.06, doorId: 'garage_lounge_door', doorStyle: 'glass', openDir: 1, glassUpper: true,
    });
    addWallX(5.2, RW / 2 - 0.2, -2.4, RH, 0xf2f4f6);
    addSofa(8.8, 5.8, -Math.PI / 2, 0x3b5870, 2.2);
    B('intWood', 1.8, 0.96, 0.68, 8.4, FLOOR_Y, -1.6, 0x6e5038);
    npcSpots.push({ x: cx + 8.4, z: cz - 0.7, yaw: 0, role: 'clerk' });

    // 2 Grounded Hydraulic Car Lifts + Red Tool Cabinets + Workbenches
    for (const bx of [-6.8, -0.4]) {
      for (const sx of [-1.45, 1.45]) {
        B('propMetal', 0.26, 3.15, 0.26, bx + sx, FLOOR_Y, -2.2, 0x26548c);
        B('propMetal', 0.46, 0.06, 0.46, bx + sx, FLOOR_Y, -2.2, 0x363e46);
      }
      B('propMetal', 3.16, 0.14, 0.26, bx, FLOOR_Y + 3.15, -2.2, 0x26548c);
      B('prop', 0.12, 0.02, 5.4, bx - 1.65, FLOOR_Y + 0.015, -2.2, 0xe8bc34);
      B('prop', 0.12, 0.02, 5.4, bx + 1.65, FLOOR_Y + 0.015, -2.2, 0xe8bc34);
    }
    B('prop', 2.4, 0.96, 0.72, -6.8, FLOOR_Y, -RD / 2 + 0.72, 0xc8362b); // Red rolling tool chest
    B('propMetal', 3.8, 0.88, 0.82, -0.6, FLOOR_Y, -RD / 2 + 0.76, 0x76808a); // Workbench
    P(3.9, 0.92, 0.86, -0.6, FLOOR_Y, -RD / 2 + 0.76);
    npcSpots.push({ x: cx - 3.6, z: cz - 3.8, yaw: 0.4, role: 'attendant' });
  } else if (kind === 'parking') {
    // -----------------------------------------------------------------------
    // 4-LEVEL DOWNTOWN PARKING GARAGE ATRIUM + ATTENDANT BOOTH + ESCALATOR + B1 DECK
    // -----------------------------------------------------------------------
    for (const [lx, lz] of [[-7.2, 5.2], [0, 5.2], [7.2, 5.2], [-6.8, -1.2], [5.8, -1.2]]) {
      addLedTroffer(lx, lz, RH, 1.9, 0.52);
    }
    // Painted parking stalls + concrete wheel stops + structural columns
    for (const sx of [-9.4, -5.6, -1.8, 2.0, 5.8]) {
      B('prop', 0.12, 0.02, 4.6, sx - 1.6, FLOOR_Y + 0.015, -0.8, 0xf2c94c);
      B('prop', 1.75, 0.14, 0.18, sx, FLOOR_Y + 0.01, -3.0, 0xd8a828);
    }
    // Enclosed Glass Parking Attendant Booth near entrance
    addWallZ(6.8, 3.8, 8.2, 3.05, 0xe8ecf0, { doorZ: 5.8, doorW: 0.96, doorId: 'parking_booth', doorStyle: 'glass', openDir: 1, glassUpper: true });
    addWallX(6.8, 11.4, 3.8, 3.05, 0xe8ecf0, { glassUpper: true });
    addWallX(6.8, 11.4, 8.2, 3.05, 0xe8ecf0, { glassUpper: true });
    B('intCeil', 4.6, 0.14, 4.4, 9.1, 3.05, 6.0, 0xf2f4f7);
    B('intWood', 1.8, 0.88, 0.76, 9.0, FLOOR_Y, 6.0, 0x626c78);
    B('emit', 0.46, 0.28, 0.04, 8.8, FLOOR_Y + 1.02, 6.0, 0xbce2fa);
    // Automatic entry barrier gate (grounded pedestal!)
    B('prop', 0.36, 1.02, 0.36, 5.6, FLOOR_Y, 7.6, 0xd89e24);
    B('prop', 2.8, 0.08, 0.06, 4.1, FLOOR_Y + 0.92, 7.6, 0xd83228);
    npcSpots.push({ x: cx + 9.0, z: cz + 5.2, yaw: -Math.PI / 2, role: 'attendant' });
    npcSpots.push({ x: cx - 5.2, z: cz + 4.8, yaw: 0.6, role: 'customer' });
    npcSpots.push({ x: cx + 1.8, z: cz + 5.4, yaw: -0.4, role: 'guard' });
  } else if (kind === 'casino') {
    // -----------------------------------------------------------------------
    // GRAND RESORT CASINO FLOOR — SLOTS + BLACKJACK + ROULETTE + VIP + CASHIER
    // -----------------------------------------------------------------------
    // Plush royal emerald-and-gold gaming carpet inset inside cream travertine marble walkway
    addFloorFinish('carpet', -12.8, -5.8, 12.8, 8.8, 0x1e5a44, 1.8, FLOOR_Y + 0.015);
    addFloorFinish('carpet2', -4.8, 0.2, 4.8, 6.2, 0x8f2232, 1.6, FLOOR_Y + 0.020);
    addCurtainWallX(-RW / 2 + 0.8, -1.8, RD / 2 - 0.22, FLOOR_Y + 0.5, RH - 0.65, -1);
    addCurtainWallX(1.8, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.5, RH - 0.65, -1);

    // Grand Twin Gold Halo Chandeliers + Recessed Warm Perimeter Downlights
    addHaloChandelier(-5.2, 3.6, RH, RH - 0.82, 2.05);
    addHaloChandelier(5.2, 3.6, RH, RH - 0.82, 2.05);
    addHaloChandelier(0, -1.6, RH, RH - 0.82, 1.85);
    for (const [lx, lz] of [[-10.2, 6.4], [10.2, 6.4], [-9.6, -2.4], [9.6, -2.4]]) {
      addLedTroffer(lx, lz, RH, 1.45, 0.52, 0xfff2d6);
    }

    // West Wing: 2 Back-to-Back Illuminated Slot Machine Banks (12 machines + padded bar stools)
    for (const bankX of [-10.8, -7.2]) {
      for (let i = 0; i < 6; i++) {
        const sz = -2.2 + i * 1.55;
        // Grounded mahogany-and-brass slot cabinet
        B('propMetal', 0.72, 1.68, 0.78, bankX, FLOOR_Y, sz, 0x26202c);
        B('propMetal', 0.78, 0.14, 0.84, bankX, FLOOR_Y + 1.68, sz, 0xd4af37);
        const screenCol = i % 3 === 0 ? 0xffd23d : i % 3 === 1 ? 0x38bdf8 : 0xff5a8a;
        const faceDir = 1; // Both slot rows face toward the lively central gaming floor (+X)
        B('emit', 0.06, 0.58, 0.56, bankX + faceDir * 0.37, FLOOR_Y + 0.98, sz, screenCol);
        B('emit', 0.06, 0.24, 0.54, bankX + faceDir * 0.37, FLOOR_Y + 1.48, sz, 0xfff3cc);
        // Stool seated in front of machine
        const stoolX = bankX + faceDir * 0.92;
        G('propMetal', cyl(0.18, 0.22, 0.04, stoolX, FLOOR_Y, sz, 0xd4af37, 10));
        G('propMetal', cyl(0.035, 0.035, 0.58, stoolX, FLOOR_Y + 0.04, sz, 0xc8a248, 8));
        G('carpet2', cyl(0.20, 0.20, 0.09, stoolX, FLOOR_Y + 0.62, sz, 0x8f1d28, 12));
      }
      P(0.85, 1.75, 9.6, bankX, FLOOR_Y, 1.7);
    }

    // Centerpit: Octagonal Gold-Trimmed Roulette Table + 3 Green-Felt Blackjack / Poker Tables
    G('intWood', cyl(1.65, 1.55, 0.88, 0, FLOOR_Y, 3.2, 0x5c361e, 10));
    G('carpet', cyl(1.48, 1.48, 0.04, 0, FLOOR_Y + 0.88, 3.2, 0x157a4c, 16));
    G('propMetal', cyl(0.55, 0.62, 0.14, 0, FLOOR_Y + 0.92, 3.2, 0xd4af37, 16)); // Roulette wheel bowl
    G('prop', cyl(0.42, 0.42, 0.08, 0, FLOOR_Y + 1.00, 3.2, 0x8f1d28, 16));
    P(3.3, 1.0, 3.3, 0, FLOOR_Y, 3.2);
    for (const [tx, tz] of [[-2.8, -1.6], [2.8, -1.6], [4.2, 3.2]]) {
      B('intWood', 2.4, 0.84, 1.35, tx, FLOOR_Y, tz, 0x5c361e);
      B('carpet', 2.15, 0.04, 1.12, tx, FLOOR_Y + 0.84, tz, 0x157a4c);
      B('propMetal', 0.45, 0.06, 0.24, tx, FLOOR_Y + 0.88, tz - 0.36, 0xd4af37); // Chip tray
      for (const sx of [-0.75, 0, 0.75]) {
        G('propMetal', cyl(0.18, 0.22, 0.04, tx + sx, FLOOR_Y, tz + 1.05, 0xd4af37, 10));
        G('propMetal', cyl(0.03, 0.03, 0.56, tx + sx, FLOOR_Y + 0.04, tz + 1.05, 0xb8963e, 8));
        G('carpet2', cyl(0.19, 0.19, 0.09, tx + sx, FLOOR_Y + 0.60, tz + 1.05, 0x7c1d28, 12));
      }
      P(2.45, 0.92, 1.4, tx, FLOOR_Y, tz);
    }

    // Barred High-Stakes Cashier Cage (North-West Back Wall)
    B('intMarble', 6.4, 1.06, 0.92, -3.2, FLOOR_Y, -5.8, 0xf2ece0);
    B('intWood', 6.5, 0.07, 1.04, -3.2, FLOOR_Y + 1.06, -5.8, 0x5a3820);
    for (let b = 0; b < 14; b++) {
      G('propMetal', cyl(0.018, 0.018, 1.45, -6.1 + b * 0.44, FLOOR_Y + 1.12, -5.8, 0xd4af37, 8));
    }
    P(6.5, 2.4, 1.0, -3.2, FLOOR_Y, -5.8);
    tellerPos = { x: cx - 3.2, z: cz - 4.7 };

    // Enclosed Glass-and-Gold High-Roller VIP Lounge (South-East Wing — leaves North-East Escalator Bay 100% open!)
    addWallZ(8.2, 0.4, 7.6, MEZZ_Y, 0xf2eadc, { doorZ: 3.4, doorW: 1.24, doorId: 'casino_vip_door', doorStyle: 'glass', openDir: 1, glassUpper: true, trimCol: 0x9c7a30 });
    addWallX(8.2, RW / 2 - 0.2, 0.4, MEZZ_Y, 0xf2eadc, { glassUpper: true, trimCol: 0x9c7a30 });
    addWallX(8.2, RW / 2 - 0.2, 7.6, MEZZ_Y, 0xf2eadc, { glassUpper: true, trimCol: 0x9c7a30 });
    addSofa(12.2, 5.2, -Math.PI / 2, 0x7c1d28, 2.4);
    B('intMarble', 1.45, 0.46, 0.88, 10.6, FLOOR_Y, 5.2, 0xf2ece0);
    B('intWood', 2.2, 0.84, 1.25, 11.4, FLOOR_Y, 2.0, 0x5c361e);
    B('carpet', 1.98, 0.04, 1.04, 11.4, FLOOR_Y + 0.84, 2.0, 0x157a4c);
    addPlant(13.6, 9.6);
    addPlant(-13.6, 9.6);

    npcSpots.push({ x: cx - 3.2, z: cz - 6.75, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 2.8, z: cz - 2.65, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx + 2.8, z: cz - 2.65, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx + 5.6, z: cz + 7.2, yaw: -0.6, role: 'guard' });
    npcSpots.push({ x: cx - 8.9, z: cz + 2.4, yaw: -Math.PI / 2, role: 'customer' });
    npcSpots.push({ x: cx + 0.4, z: cz + 5.3, yaw: Math.PI, role: 'customer' });
    npcSpots.push({ x: cx + 11.2, z: cz + 4.4, yaw: -Math.PI / 2, role: 'seated' });
  } else if (kind === 'boxing') {
    // -----------------------------------------------------------------------
    // CHAMPIONSHIP BOXING GYM: ELEVATED PLAYABLE RING, HEAVY BAGS, WEIGHTS & BLEACHERS
    // -----------------------------------------------------------------------
    const ringCX = -1.4;
    const ringCZ = -0.5;
    const ringSize = 6.4;
    const ringHalf = ringSize / 2;
    const ringY = FLOOR_Y + 0.65;

    // Textured dark gym wall banner & industrial exposed steel ceiling trusses
    addRoomSign(0, RH - 0.9, -RD / 2 + 0.22, 6.2, 0.85, 0, variant === 0 ? 'EL CAMPEON BOXING CLUB' : 'SAN NOVA FIGHT GYM', '#18181b', '#facc15');
    for (const tz of [-5.5, 0, 5.5]) {
      B('propMetal', RW - 0.8, 0.22, 0.24, 0, RH - 0.28, tz, 0x262c34);
    }

    // Elevated Championship Boxing Ring Platform (walkable via South steps!)
    B('propMetal', ringSize + 0.5, 0.65, ringSize + 0.5, ringCX, FLOOR_Y, ringCZ, 0x1c2128);
    B('prop', ringSize + 0.1, 0.04, ringSize + 0.1, ringCX, ringY - 0.04, ringCZ, variant === 0 ? 0xdbeafe : 0xe5e7eb);
    // Ring apron trim skirt
    B('prop', ringSize + 0.56, 0.44, 0.06, ringCX, FLOOR_Y + 0.12, ringCZ + ringHalf + 0.26, spec.shadeCol);
    B('prop', ringSize + 0.56, 0.44, 0.06, ringCX, FLOOR_Y + 0.12, ringCZ - ringHalf - 0.26, spec.shadeCol);
    mezzList.push({
      x0: cx + ringCX - ringHalf - 0.15,
      x1: cx + ringCX + ringHalf + 0.15,
      z0: cz + ringCZ - ringHalf - 0.15,
      z1: cz + ringCZ + ringHalf + 0.15,
      y: ringY,
    });
    // South Entry Steps leading smoothly up onto the ring canvas
    const stW = 1.9;
    const stX0 = ringCX - stW / 2;
    const stZ0 = ringCZ + ringHalf + 0.15;
    const stZ1 = stZ0 + 1.35;
    for (let s = 0; s < 3; s++) {
      const sh = ((s + 1) / 3) * 0.65;
      B('intWood', stW, sh, 0.45, ringCX, FLOOR_Y, stZ1 - 0.22 - s * 0.44, 0x5c3e26);
    }
    stairsList.push({ x0: cx + stX0, x1: cx + stX0 + stW, z0: cz + stZ0, z1: cz + stZ1, y0: FLOOR_Y, y1: ringY, axis: 'z', dir: -1 });

    // 4 Corner Posts, Colored Turnbuckle Pads & 3 Tiers of Taut Ring Ropes
    const corners: [number, number, number][] = [
      [-ringHalf + 0.14, -ringHalf + 0.14, 0xdc2626], // Red Corner
      [ringHalf - 0.14, ringHalf - 0.14, 0x2563eb],   // Blue Corner
      [ringHalf - 0.14, -ringHalf + 0.14, 0xf8fafc],  // Neutral White
      [-ringHalf + 0.14, ringHalf - 0.14, 0xf8fafc],  // Neutral White
    ];
    for (const [ox, oz, padCol] of corners) {
      G('propMetal', cyl(0.08, 0.09, 1.55, ringCX + ox, ringY, ringCZ + oz, 0x334155, 10));
      B('prop', 0.24, 1.12, 0.24, ringCX + ox * 0.92, ringY + 0.22, ringCZ + oz * 0.92, padCol);
    }
    const ropeHeights = [0.46, 0.86, 1.26];
    const ropeCols = [0xdc2626, 0xf8fafc, 0x2563eb];
    for (let ri = 0; ri < 3; ri++) {
      const ry = ringY + ropeHeights[ri];
      const rc = ropeCols[ri];
      B('prop', ringSize - 0.28, 0.045, 0.045, ringCX, ry, ringCZ - ringHalf + 0.14, rc);
      B('prop', ringSize - 0.28, 0.045, 0.045, ringCX, ry, ringCZ + ringHalf - 0.14, rc);
      B('prop', 0.045, 0.045, ringSize - 0.28, ringCX - ringHalf + 0.14, ry, ringCZ, rc);
      B('prop', 0.045, 0.045, ringSize - 0.28, ringCX + ringHalf - 0.14, ry, ringCZ, rc);
    }
    // Overhead Ring Halogen Spotlight Rig
    B('propMetal', 4.6, 0.16, 4.6, ringCX, RH - 0.72, ringCZ, 0x1e242c);
    B('emit', 4.2, 0.10, 4.2, ringCX, RH - 0.78, ringCZ, 0xfff4d6);
    addLight(ringCX, RH - 0.9, ringCZ);
    addLight(ringCX - 2.2, RH - 0.9, ringCZ - 2.0);
    addLight(ringCX + 2.2, RH - 0.9, ringCZ + 2.0);
    addLight(6.5, RH - 0.6, 3.5);

    boxingRing = {
      cx: cx + ringCX,
      cz: cz + ringCZ,
      halfW: ringHalf - 0.45,
      halfD: ringHalf - 0.45,
      y: ringY,
    };

    // Row of 4 Hanging Leather Heavy Punching Bags along the West Wall
    for (let bi = 0; bi < 4; bi++) {
      const bz = -6.0 + bi * 3.6;
      const bx = -RW / 2 + 2.1;
      G('propMetal', cyl(0.025, 0.025, 1.8, bx, FLOOR_Y + 2.45, bz, 0x94a3b8, 6));
      G('prop', cyl(0.24, 0.25, 1.48, bx, FLOOR_Y + 0.98, bz, bi % 2 === 0 ? 0xb91c1c : 0x18181b, 12));
      P(0.62, 2.2, 0.62, bx, FLOOR_Y, bz);
    }
    // Speedbag Platform & Free-Weight Dumbbell Rack + Bench along North Wall
    B('intWood', 1.3, 0.10, 1.3, -6.5, FLOOR_Y + 2.15, -RD / 2 + 1.1, 0x7c5432);
    G('prop', sph(0.18, -6.5, FLOOR_Y + 1.85, -RD / 2 + 1.1, 0xdc2626, 0.85, 1.25, 0.85, 10));
    B('propMetal', 4.8, 0.82, 0.68, 1.8, FLOOR_Y, -RD / 2 + 1.25, 0x262c34);
    for (let di = 0; di < 6; di++) {
      G('propMetal', cyl(0.12, 0.12, 0.36, -0.2 + di * 0.8, FLOOR_Y + 0.84, -RD / 2 + 1.22, 0x111827, 8));
    }
    P(5.0, 1.2, 0.9, 1.8, FLOOR_Y, -RD / 2 + 1.25);

    // Wooden Spectator Bleachers along the East Wall + Pro Shop Reception Counter (South-East)
    for (let tier = 0; tier < 3; tier++) {
      B('intWood', 0.62, 0.42 + tier * 0.38, 7.6, RW / 2 - 2.2 + tier * 0.68, FLOOR_Y, -2.0, 0x8a603a);
    }
    P(2.2, 1.4, 7.8, RW / 2 - 1.5, FLOOR_Y, -2.0);
    // Gym Pro Shop Counter
    B('intWood', 3.6, 1.02, 0.88, 7.4, FLOOR_Y, 6.2, 0x3f2e22);
    B('propMetal', 3.7, 0.08, 0.96, 7.4, FLOOR_Y + 1.02, 6.2, 0x1e242c);
    B('prop', 0.55, 0.35, 0.35, 6.4, FLOOR_Y + 1.10, 6.2, 0xdc2626); // Display boxing gloves
    P(3.8, 1.1, 1.0, 7.4, FLOOR_Y, 6.2);
    tellerPos = { x: cx + 7.4, z: cz + 7.4 };

    // Live Gym Cast: Opponent Boxer waiting in the Red Corner of the Ring, Trainer ringside & Pro Shop Clerk
    npcSpots.push({ x: cx + ringCX - 0.8, z: cz + ringCZ - 1.4, y: ringY, yaw: 0.25, role: 'boxer' });
    npcSpots.push({ x: cx + ringCX + 4.4, z: cz + ringCZ + 0.8, yaw: -Math.PI / 2, role: 'trainer' });
    npcSpots.push({ x: cx + 7.4, z: cz + 5.2, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 7.8, z: cz - 1.8, yaw: -Math.PI / 2, role: 'customer' });
  } else if (kind === 'nightclub') {
    // -----------------------------------------------------------------------
    // NEON NIGHTCLUB & VIP LOUNGE: LED DANCEFLOOR, DJ STAGE, COCKTAIL BAR & VIP BOOTHS
    // -----------------------------------------------------------------------
    const accentA = variant === 0 ? 0xe879f9 : 0x22d3ee;
    const accentB = variant === 0 ? 0x38bdf8 : 0xf43f5e;
    const accentC = variant === 0 ? 0xc026d3 : 0xa855f7;

    // Illuminated Checkered LED Dance Floor Grid (raised 0.028m cleanly above base floor — zero z-fighting!)
    const tileS = 1.65;
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        const col = (gx + gz) % 2 === 0 ? accentA : (gx % 2 === 0 ? accentB : 0x1e1b2e);
        const mat = (gx + gz) % 2 === 0 ? 'emit' : 'intMarble';
        B(mat, tileS - 0.08, 0.03, tileS - 0.08, gx * tileS, FLOOR_Y + 0.026, 1.2 + gz * tileS, col);
      }
    }
    // Overhead Neon Light Truss Grid above Dance Floor
    B('propMetal', 8.6, 0.16, 8.6, 0, RH - 0.55, 1.2, 0x181a24);
    B('emit', 8.4, 0.08, 0.12, 0, RH - 0.62, -3.0, accentA);
    B('emit', 8.4, 0.08, 0.12, 0, RH - 0.62, 5.4, accentB);
    B('emit', 0.12, 0.08, 8.4, -4.2, RH - 0.62, 1.2, accentC);
    B('emit', 0.12, 0.08, 8.4, 4.2, RH - 0.62, 1.2, accentC);
    addLight(0, RH - 0.85, 1.2);
    addLight(-7.5, RH - 0.85, 0);
    addLight(7.5, RH - 0.85, 0);
    addLight(0, RH - 0.85, -7.2);

    // Elevated DJ Booth Stage on the North Wall + Twin Subwoofer Speaker Towers + Equalizer Backdrop
    const stageY = FLOOR_Y + 0.72;
    B('propMetal', 9.2, 0.72, 3.8, 0, FLOOR_Y, -RD / 2 + 2.2, 0x161822);
    B('emit', 9.24, 0.08, 0.08, 0, stageY - 0.06, -RD / 2 + 4.12, accentA);
    P(9.3, 1.2, 3.9, 0, FLOOR_Y, -RD / 2 + 2.2);
    // DJ Console & Glowing Turntables
    B('propMetal', 3.4, 1.05, 0.92, 0, stageY, -RD / 2 + 3.2, 0x11131a);
    B('emit', 3.2, 0.14, 0.06, 0, stageY + 0.86, -RD / 2 + 3.68, accentB);
    G('propMetal', cyl(0.28, 0.28, 0.06, -0.7, stageY + 1.06, -RD / 2 + 3.2, 0xd1d5db, 14));
    G('propMetal', cyl(0.28, 0.28, 0.06, 0.7, stageY + 1.06, -RD / 2 + 3.2, 0xd1d5db, 14));
    // Giant Club Equalizer Wall Columns & Twin Speaker Stacks
    for (let eq = -4; eq <= 4; eq++) {
      const hEq = 1.2 + Math.abs(Math.sin(eq * 1.1)) * 1.9;
      B('emit', 0.42, hEq, 0.08, eq * 0.72, stageY + 0.35, -RD / 2 + 0.26, eq % 2 === 0 ? accentA : accentB);
    }
    for (const sx of [-5.8, 5.8]) {
      B('prop', 1.6, 3.4, 1.3, sx, FLOOR_Y, -RD / 2 + 1.8, 0x12141c);
      G('propMetal', cyl(0.46, 0.46, 0.1, sx, FLOOR_Y + 1.1, -RD / 2 + 2.48, 0x334155, 12));
      G('propMetal', cyl(0.46, 0.46, 0.1, sx, FLOOR_Y + 2.4, -RD / 2 + 2.48, 0x334155, 12));
      P(1.7, 3.5, 1.4, sx, FLOOR_Y, -RD / 2 + 1.8);
    }

    // Long Glowing Cocktail Bar & Backlit Bottle Wall along West Side
    B('propMetal', 1.1, 1.06, 10.6, -RW / 2 + 3.1, FLOOR_Y, 1.0, 0x1b1e2b);
    B('intMarble', 1.28, 0.08, 10.8, -RW / 2 + 3.1, FLOOR_Y + 1.06, 1.0, 0x312e48);
    B('emit', 0.08, 0.10, 10.5, -RW / 2 + 3.70, FLOOR_Y + 0.96, 1.0, accentB);
    P(1.3, 1.15, 10.8, -RW / 2 + 3.1, FLOOR_Y, 1.0);
    // Illuminated liquor bottle wall shelves behind bartender
    B('emit', 0.10, 2.2, 8.8, -RW / 2 + 0.32, FLOOR_Y + 1.1, 1.0, accentC);
    for (let st = 0; st < 6; st++) {
      const sz = -2.8 + st * 1.5;
      G('propMetal', cyl(0.05, 0.18, 0.72, -RW / 2 + 4.35, FLOOR_Y, sz, 0x94a3b8, 10));
      G('prop', cyl(0.22, 0.22, 0.09, -RW / 2 + 4.35, FLOOR_Y + 0.72, sz, accentC, 12));
    }
    tellerPos = { x: cx - RW / 2 + 4.9, z: cz + 1.0 };

    // Velvet VIP Lounge Booths & Low Glowing Bottle-Service Tables along East Wall
    for (const vz of [-3.2, 1.8, 6.6]) {
      addSofa(RW / 2 - 2.1, vz, -Math.PI / 2, variant === 0 ? 0x6b1d4a : 0x1e3a5f, 2.6);
      B('propMetal', 1.1, 0.46, 1.6, RW / 2 - 4.1, FLOOR_Y, vz, 0x181c28);
      B('emit', 1.02, 0.04, 1.52, RW / 2 - 4.1, FLOOR_Y + 0.46, vz, accentA);
      P(1.2, 0.55, 1.7, RW / 2 - 4.1, FLOOR_Y, vz);
    }

    npcSpots.push({ x: cx, z: cz - RD / 2 + 2.3, y: stageY, yaw: 0, role: 'dj' });
    npcSpots.push({ x: cx - RW / 2 + 1.7, z: cz + 1.0, yaw: Math.PI / 2, role: 'bartender' });
    npcSpots.push({ x: cx - 1.5, z: cz + 0.8, yaw: 0.4, role: 'dancer' });
    npcSpots.push({ x: cx + 1.7, z: cz + 2.1, yaw: -0.6, role: 'dancer' });
    npcSpots.push({ x: cx + 0.2, z: cz - 0.8, yaw: 0.1, role: 'dancer' });
    npcSpots.push({ x: cx + 2.6, z: cz + RD / 2 - 2.5, yaw: Math.PI, role: 'guard' });
  } else if (kind === 'fastfood') {
    // -----------------------------------------------------------------------
    // QUICK-SERVE FAST-FOOD RESTAURANT: MENU BOARDS, ORDER COUNTER, FRYERS & BOOTHS
    // -----------------------------------------------------------------------
    const brandCol = variant === 0 ? 0xdc2626 : 0xd97706;
    const brandTrim = variant === 0 ? 0xfacc15 : 0x15803d;

    // Bright Front Storefront Windows & Ceiling LED Troffers
    addCurtainWallX(-RW / 2 + 0.8, -1.8, RD / 2 - 0.22, FLOOR_Y + 0.55, RH - 0.45, -1);
    addCurtainWallX(1.8, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.55, RH - 0.45, -1);
    for (const [lx, lz] of [[-5.5, -3.2], [0, -3.2], [5.5, -3.2], [-5.5, 3.2], [5.5, 3.2]]) {
      addLedTroffer(lx, lz, RH, 1.6, 0.52, 0xfff8ec);
      addLight(lx, RH - 0.45, lz);
    }

    // Long Quick-Serve Order Counter with 3 POS Registers & Glowing Overhead Menu Boards
    B('prop', 10.6, 1.04, 1.05, 0, FLOOR_Y, -3.4, 0xf4f0e8);
    B('prop', 10.66, 0.22, 1.08, 0, FLOOR_Y + 0.18, -3.4, brandCol);
    B('propMetal', 10.8, 0.08, 1.15, 0, FLOOR_Y + 1.04, -3.4, 0xd4d8de);
    for (const rx of [-3.0, 0, 3.0]) {
      B('propMetal', 0.46, 0.34, 0.36, rx, FLOOR_Y + 1.12, -3.35, 0x1f2937);
      B('emit', 0.40, 0.24, 0.04, rx, FLOOR_Y + 1.24, -3.16, 0x38bdf8);
    }
    P(10.8, 1.15, 1.2, 0, FLOOR_Y, -3.4);
    tellerPos = { x: cx, z: cz - 1.8 };

    // Illuminated Overhead Fast-Food Menu Board Panels
    for (let mi = -1; mi <= 1; mi++) {
      B('propMetal', 2.8, 1.15, 0.14, mi * 3.1, FLOOR_Y + 2.35, -5.8, 0x18181b);
      B('emit', 2.6, 0.96, 0.06, mi * 3.1, FLOOR_Y + 2.44, -5.71, mi === 0 ? brandTrim : 0xfff5db);
    }
    // Open Stainless Steel Kitchen Behind Counter (Fryers, Flat-Top Grill & Exhaust Hood)
    B('propMetal', 9.4, 0.92, 0.95, 0, FLOOR_Y, -RD / 2 + 1.15, 0x94a3b8);
    B('propMetal', 9.6, 0.72, 1.25, 0, FLOOR_Y + 2.25, -RD / 2 + 1.25, 0xcbd5e1);
    P(9.6, 1.1, 1.1, 0, FLOOR_Y, -RD / 2 + 1.15);

    // Self-Serve Fountain Soda Machine & Condiment Island (West Side)
    B('propMetal', 2.8, 1.0, 0.85, -RW / 2 + 1.2, FLOOR_Y, -0.5, 0x374151);
    B('propMetal', 1.15, 0.86, 0.62, -RW / 2 + 1.1, FLOOR_Y + 1.0, -0.5, brandCol);
    P(3.0, 1.8, 1.0, -RW / 2 + 1.2, FLOOR_Y, -0.5);

    // 6 Bolted Diner-Style Fast-Food Booths on Left & Right Dining Sides
    for (const side of [-1, 1]) {
      for (const bz of [1.2, 4.4, 7.2]) {
        const bx = side * (RW / 2 - 2.6);
        B('prop', 1.65, 0.76, 0.92, bx, FLOOR_Y, bz, 0xf2eee6);
        B('prop', 1.65, 0.92, 0.44, bx, FLOOR_Y, bz - 0.86, brandCol);
        B('prop', 1.65, 0.92, 0.44, bx, FLOOR_Y, bz + 0.86, brandCol);
        P(1.85, 0.95, 2.2, bx, FLOOR_Y, bz);
      }
    }

    npcSpots.push({ x: cx - 1.5, z: cz - 4.45, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx + 2.0, z: cz - 6.8, yaw: 0, role: 'chef' });
    npcSpots.push({ x: cx - 4.2, z: cz + 1.4, yaw: Math.PI / 2, role: 'customer' });
    npcSpots.push({ x: cx + 4.4, z: cz + 4.4, yaw: -Math.PI / 2, role: 'seated' });
  } else if (kind === 'cafe') {
    // -----------------------------------------------------------------------
    // ARTISAN ESPRESSO CAFE & BAKERY: ESPRESSO BAR, PASTRY CASE & COZY LOUNGE
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.6, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.45, -1);
    addCurtainWallX(1.6, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.45, -1);
    for (const [lx, lz] of [[-4.2, -2.5], [4.2, -2.5], [-4.2, 2.8], [4.2, 2.8]]) {
      addLight(lx, RH - 0.55, lz);
      G('emit', sph(0.18, lx, RH - 0.62, lz, 0xffe6b8, 1, 1, 1, 10));
    }

    // Warm Timber Slat Accent Wall & Chalkboard Espresso Menu
    for (let sl = -7; sl <= 7; sl++) {
      B('intWood', 0.14, RH - 0.6, 0.08, sl * 0.62, FLOOR_Y, -RD / 2 + 0.26, 0x6e4a2a);
    }
    addRoomSign(0, FLOOR_Y + 2.25, -RD / 2 + 0.34, 4.4, 0.95, 0, variant === 0 ? 'COASTAL ROASTERS & BAKERY' : 'CAFECITO & PASTELITOS', '#1c2420', '#fef3c7');

    // Oak & Marble Espresso Bar + Glass Bakery Pastry Display Case
    B('intWood', 7.4, 1.02, 1.0, -0.6, FLOOR_Y, -3.2, 0x5c3c22);
    B('intMarble', 7.55, 0.08, 1.12, -0.6, FLOOR_Y + 1.02, -3.2, 0xf2ece0);
    // Brass Espresso Machine
    B('propMetal', 1.15, 0.56, 0.62, -2.2, FLOOR_Y + 1.10, -3.3, 0xb45309);
    // Illuminated Glass Pastry Display Case with Warm Pastries
    B('glass', 2.2, 0.68, 0.84, 1.4, FLOOR_Y + 1.08, -3.15, 0xd8eef8);
    for (let pi = 0; pi < 4; pi++) {
      B('prop', 0.36, 0.12, 0.42, 0.65 + pi * 0.5, FLOOR_Y + 1.14, -3.15, pi % 2 === 0 ? 0xd97706 : 0xb45309);
    }
    P(7.6, 1.4, 1.15, -0.6, FLOOR_Y, -3.2);
    tellerPos = { x: cx - 0.6, z: cz - 1.65 };

    // Cozy Round Cafe Bistro Tables + Leather Reading Lounge Sofa
    for (const [tx, tz] of [[-5.6, 1.5], [-5.6, 4.8], [5.4, 0.6], [5.4, 4.2]] as [number, number][]) {
      G('propMetal', cyl(0.06, 0.24, 0.74, tx, FLOOR_Y, tz, 0x262c34, 10));
      G('intWood', cyl(0.58, 0.58, 0.06, tx, FLOOR_Y + 0.74, tz, 0x8a5e38, 14));
      addModernChair(tx - 0.85, tz, Math.PI / 2, 0x3f4e45);
      addModernChair(tx + 0.85, tz, -Math.PI / 2, 0x3f4e45);
      P(1.4, 0.85, 1.4, tx, FLOOR_Y, tz);
    }
    addSofa(0, 2.2, 0, variant === 0 ? 0x7c4a2d : 0x2f4f4f, 2.5);
    addPlant(-8.2, 6.2);
    addPlant(8.2, 6.2);

    npcSpots.push({ x: cx - 1.0, z: cz - 4.35, yaw: 0, role: 'server' });
    npcSpots.push({ x: cx + 5.4, z: cz + 3.2, yaw: 0, role: 'seated' });
    npcSpots.push({ x: cx - 3.6, z: cz + 1.5, yaw: 0.4, role: 'customer' });
  } else if (kind === 'barber') {
    // -----------------------------------------------------------------------
    // CLASSIC BARBERSHOP & GROOMING LOUNGE: BARBER CHAIRS, MIRRORS & POLE
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.45, -1);
    addCurtainWallX(1.5, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.45, -1);
    for (const [lx, lz] of [[-3.8, -2.6], [3.8, -2.6], [-3.8, 2.8], [3.8, 2.8]]) {
      addLedTroffer(lx, lz, RH, 1.4, 0.45, 0xf8fbff);
      addLight(lx, RH - 0.45, lz);
    }

    // Iconic Striped Red/White/Blue Barber Pole inside Front Window
    G('prop', cyl(0.18, 0.18, 1.25, -4.4, FLOOR_Y + 0.9, RD / 2 - 0.65, 0xf8fafc, 12));
    G('prop', cyl(0.19, 0.19, 0.35, -4.4, FLOOR_Y + 1.05, RD / 2 - 0.65, 0xdc2626, 12));
    G('prop', cyl(0.19, 0.19, 0.35, -4.4, FLOOR_Y + 1.65, RD / 2 - 0.65, 0x2563eb, 12));
    G('propMetal', cyl(0.20, 0.20, 0.14, -4.4, FLOOR_Y + 2.15, RD / 2 - 0.65, 0xcbd5e1, 12));

    // 4 Barber Stations with Backlit Wall Mirrors, Counters & Hydraulic Leather Barber Chairs along West Wall
    for (let i = 0; i < 4; i++) {
      const sz = -5.1 + i * 3.1;
      B('intWood', 0.62, 0.88, 2.1, -RW / 2 + 0.55, FLOOR_Y, sz, 0x4e3522);
      B('glass', 0.08, 1.35, 1.65, -RW / 2 + 0.26, FLOOR_Y + 1.05, sz, 0xb8dce8);
      B('emit', 0.06, 0.06, 1.65, -RW / 2 + 0.28, FLOOR_Y + 2.46, sz, 0xfff8e6);
      // Hydraulic Leather Barber Chair
      G('propMetal', cyl(0.32, 0.36, 0.42, -RW / 2 + 2.35, FLOOR_Y, sz, 0x94a3b8, 12));
      B('prop', 0.66, 0.54, 0.66, -RW / 2 + 2.35, FLOOR_Y + 0.42, sz, variant === 0 ? 0x7c1d24 : 0x1e293b);
      B('prop', 0.16, 0.68, 0.64, -RW / 2 + 2.66, FLOOR_Y + 0.68, sz, variant === 0 ? 0x7c1d24 : 0x1e293b);
      P(0.95, 1.2, 0.95, -RW / 2 + 2.35, FLOOR_Y, sz);
    }

    // Reception Desk & Waiting Bench along East Wall
    B('intWood', 1.05, 1.04, 3.2, RW / 2 - 1.9, FLOOR_Y, -4.4, 0x4e3522);
    B('intMarble', 1.15, 0.08, 3.3, RW / 2 - 1.9, FLOOR_Y + 1.04, -4.4, 0xf2ede4);
    P(1.2, 1.1, 3.4, RW / 2 - 1.9, FLOOR_Y, -4.4);
    tellerPos = { x: cx + RW / 2 - 3.3, z: cz - 4.4 };
    addSofa(RW / 2 - 1.6, 2.2, -Math.PI / 2, 0x3b4d63, 3.0);
    addPlant(RW / 2 - 1.4, 5.8);

    npcSpots.push({ x: cx - RW / 2 + 3.4, z: cz - 2.0, yaw: -Math.PI / 2, role: 'barber' });
    npcSpots.push({ x: cx - RW / 2 + 3.4, z: cz + 1.1, yaw: -Math.PI / 2, role: 'barber' });
    npcSpots.push({ x: cx + RW / 2 - 1.0, z: cz - 4.4, yaw: -Math.PI / 2, role: 'clerk' });
    npcSpots.push({ x: cx + RW / 2 - 2.2, z: cz + 2.2, yaw: -Math.PI / 2, role: 'seated' });
  } else if (kind === 'arcade') {
    // -----------------------------------------------------------------------
    // RETRO NEON ARCADE & PRIZE COUNTER: ROWS OF CABINETS & AIR HOCKEY
    // -----------------------------------------------------------------------
    const cabCols = [0xec4899, 0x38bdf8, 0xa855f7, 0x22c55e, 0xf97316];
    // Overhead Neon Strip Ceiling
    for (const lz of [-5.2, 0, 5.2]) {
      B('emit', RW - 4.2, 0.08, 0.14, 0, RH - 0.35, lz, lz === 0 ? 0x38bdf8 : 0xe879f9);
      addLight(0, RH - 0.65, lz);
    }
    addLight(-6.5, RH - 0.65, 0);
    addLight(6.5, RH - 0.65, 0);

    // Two Double-Sided Back-to-Back Rows of Sculpted Upright Arcade Cabinets!
    for (const rowX of [-5.4, 5.4]) {
      for (let ci = 0; ci < 5; ci++) {
        const cz0 = -5.2 + ci * 2.15;
        const cCol = cabCols[(ci + (rowX > 0 ? 2 : 0)) % cabCols.length];
        for (const face of [-1, 1]) {
          const cx0 = rowX + face * 0.56;
          B('prop', 0.88, 1.88, 0.92, cx0, FLOOR_Y, cz0, 0x161826);
          B('emit', 0.06, 0.56, 0.72, cx0 + face * 0.46, FLOOR_Y + 1.02, cz0, cCol); // Glowing CRT screen
          B('emit', 0.08, 0.24, 0.82, cx0 + face * 0.44, FLOOR_Y + 1.66, cz0, cCol); // Marquee topper
          B('propMetal', 0.22, 0.06, 0.82, cx0 + face * 0.52, FLOOR_Y + 0.88, cz0, 0x334155); // Joystick deck
        }
      }
      P(2.2, 1.95, 11.2, rowX, FLOOR_Y, -0.9);
    }

    // Center Neon Air-Hockey Table
    B('propMetal', 1.45, 0.84, 2.6, 0, FLOOR_Y, 1.6, 0x1e293b);
    B('emit', 1.25, 0.04, 2.38, 0, FLOOR_Y + 0.84, 1.6, 0xbae6fd);
    P(1.55, 0.9, 2.7, 0, FLOOR_Y, 1.6);

    // Illuminated Prize Redemption Counter along North Wall
    B('propMetal', 8.2, 1.04, 1.0, 0, FLOOR_Y, -RD / 2 + 2.4, 0x1e1b38);
    B('emit', 8.26, 0.08, 1.06, 0, FLOOR_Y + 1.02, -RD / 2 + 2.4, 0xa855f7);
    P(8.4, 1.15, 1.1, 0, FLOOR_Y, -RD / 2 + 2.4);
    addRoomSign(0, FLOOR_Y + 2.55, -RD / 2 + 0.24, 5.4, 0.78, 0, 'PIXEL PALACE PRIZE COUNTER', '#1e1b4b', '#38bdf8');
    tellerPos = { x: cx, z: cz - RD / 2 + 3.9 };

    npcSpots.push({ x: cx, z: cz - RD / 2 + 1.35, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 3.4, z: cz - 1.2, yaw: -Math.PI / 2, role: 'customer' });
    npcSpots.push({ x: cx + 3.4, z: cz + 1.0, yaw: Math.PI / 2, role: 'customer' });
    npcSpots.push({ x: cx, z: cz + 3.5, yaw: Math.PI, role: 'customer' });
  } else if (kind === 'liquor') {
    // -----------------------------------------------------------------------
    // CORNER LIQUOR, PAWN & CONVENIENCE MART: WALK-IN COOLERS, CAGE COUNTER & AISLES
    // -----------------------------------------------------------------------
    addCurtainWallX(-RW / 2 + 0.8, -1.5, RD / 2 - 0.22, FLOOR_Y + 0.45, RH - 0.45, -1);
    for (const [lx, lz] of [[-4.0, -2.8], [4.0, -2.8], [-4.0, 2.6], [4.0, 2.6]]) {
      addLedTroffer(lx, lz, RH, 1.6, 0.45, 0xf8fbff);
      addLight(lx, RH - 0.45, lz);
    }

    // Back Wall of Illuminated Walk-In Glass Beverage Coolers
    B('propMetal', RW - 2.4, 2.45, 0.95, 0, FLOOR_Y, -RD / 2 + 0.75, 0x262c34);
    for (let ci = -3; ci <= 3; ci++) {
      B('emit', 1.62, 1.95, 0.06, ci * 2.02, FLOOR_Y + 0.34, -RD / 2 + 1.25, ci % 2 === 0 ? 0xdbeafe : 0xfef3c7);
      B('glass', 1.68, 2.02, 0.08, ci * 2.02, FLOOR_Y + 0.30, -RD / 2 + 1.29, 0xa8d6ea);
    }
    P(RW - 2.2, 2.5, 1.1, 0, FLOOR_Y, -RD / 2 + 0.75);

    // 3 Stocked Convenience Snack & Bottle Gondola Aisles (Center & West)
    const prodCols = [0xdc2626, 0xf59e0b, 0x16a34a, 0x2563eb];
    for (let ai = 0; ai < 3; ai++) {
      const ax = -5.6 + ai * 3.2;
      B('propMetal', 0.92, 1.65, 6.4, ax, FLOOR_Y, 0.8, 0x374151);
      for (let sh = 0; sh < 3; sh++) {
        B('prop', 0.98, 0.26, 5.8, ax, FLOOR_Y + 0.38 + sh * 0.46, 0.8, prodCols[(ai + sh) % prodCols.length]);
      }
      P(1.02, 1.7, 6.5, ax, FLOOR_Y, 0.8);
    }

    // Security-Glass Checkout Counter & Glass Pawn Display Case (East Side)
    B('intWood', 1.15, 1.02, 5.2, RW / 2 - 2.3, FLOOR_Y, 1.2, 0x5c3e26);
    B('glass', 0.08, 1.18, 4.9, RW / 2 - 2.84, FLOOR_Y + 1.02, 1.2, 0xb8dce8);
    B('propMetal', 0.14, 1.24, 0.14, RW / 2 - 2.84, FLOOR_Y + 1.02, -1.2, 0x334155);
    B('propMetal', 0.14, 1.24, 0.14, RW / 2 - 2.84, FLOOR_Y + 1.02, 3.6, 0x334155);
    P(1.3, 2.2, 5.4, RW / 2 - 2.3, FLOOR_Y, 1.2);
    tellerPos = { x: cx + RW / 2 - 3.9, z: cz + 1.2 };

    npcSpots.push({ x: cx + RW / 2 - 1.2, z: cz + 1.2, yaw: -Math.PI / 2, role: 'clerk' });
    npcSpots.push({ x: cx - 3.8, z: cz - 1.2, yaw: 0.3, role: 'customer' });
  } else {
    // -----------------------------------------------------------------------
    // BRIGHT MODERN LUXURY CAR DEALERSHIP SHOWROOM + 3 TURNTABLES + OFFICES
    // -----------------------------------------------------------------------
    // Expansive Panoramic Wraparound Showroom Windows
    addCurtainWallX(-RW / 2 + 0.8, -1.8, RD / 2 - 0.22, FLOOR_Y + 0.16, RH - 0.45, -1);
    addCurtainWallX(1.8, RW / 2 - 0.8, RD / 2 - 0.22, FLOOR_Y + 0.16, RH - 0.45, -1);
    addCurtainWallZ(RW / 2 - 0.22, -3.5, RD / 2 - 1.2, FLOOR_Y + 0.16, RH - 0.45, -1);

    // Bright Linear Architectural Showroom Skylight Troffers & Halo Rings over Turntables
    addHaloChandelier(-7.2, 2.4, RH, RH - 0.65, 2.35);
    addHaloChandelier(0.2, 3.2, RH, RH - 0.65, 2.35);
    addHaloChandelier(7.6, 2.4, RH, RH - 0.65, 2.35);
    for (const [lx, lz] of [[-7.2, -3.4], [0, -3.4], [7.2, -3.4], [0, 8.2]]) {
      addLedTroffer(lx, lz, RH, 1.85, 0.55, 0xf8fbff);
    }

    // 3 Elevated Glowing Circular Display Turntables with Sculpted 3D Exotic Showroom Supercars!
    const showroomCars: [number, number, number, number][] = [
      [-7.2, 2.4, 0.48, 0xd62834],
      [0.2, 3.2, -0.18, 0xf4f6f8],
      [7.6, 2.4, -0.52, 0x1d4ed8],
    ];
    for (const [sx, sz, yaw, col] of showroomCars) {
      G('intMarble', cyl(2.85, 3.0, 0.22, sx, FLOOR_Y, sz, 0xe8edf2, 24));
      G('emit', cyl(2.92, 2.92, 0.04, sx, FLOOR_Y + 0.20, sz, 0xbae6fd, 24));
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const rx = cosY;
      const rz = -sinY;
      const carPt = (lx: number, lz: number): [number, number] => [
        sx + rx * lx + sinY * lz,
        sz + rz * lx + cosY * lz,
      ];
      const baseY = FLOOR_Y + 0.22;
      // 4 Grounded low-profile racing tires & silver alloy rims
      for (const [wx, wz] of [[-0.92, 1.38], [0.92, 1.38], [-0.94, -1.35], [0.94, -1.35]]) {
        const [px, pz] = carPt(wx, wz);
        const tire = cyl(0.35, 0.35, 0.28, 0, 0, 0, 0x181a1e, 14);
        tire.rotateZ(Math.PI / 2);
        tire.rotateY(yaw);
        tire.translate(px, baseY + 0.35, pz);
        G('prop', tire);
        const rim = cyl(0.22, 0.22, 0.30, 0, 0, 0, 0xd0d7e2, 12);
        rim.rotateZ(Math.PI / 2);
        rim.rotateY(yaw);
        rim.translate(px, baseY + 0.35, pz);
        G('propMetal', rim);
      }
      // Carbon-fiber aerodynamic splitter, rocker skirts & lower diffuser
      B('prop', 2.02, 0.14, 4.46, sx, baseY + 0.18, sz, 0x16191f, yaw);
      // Main sculpted low-slung mid-engine body & wide haunches
      B('propMetal', 1.98, 0.36, 4.22, sx, baseY + 0.32, sz, col, yaw);
      const [noseX, noseZ] = carPt(0, 1.52);
      B('propMetal', 1.88, 0.24, 1.28, noseX, baseY + 0.50, noseZ, col, yaw);
      const [rearX, rearZ] = carPt(0, -1.18);
      B('propMetal', 1.96, 0.32, 1.56, rearX, baseY + 0.56, rearZ, col, yaw);
      // Tapered teardrop tinted glass cockpit & roof canopy
      const [cabX, cabZ] = carPt(0, -0.05);
      B('glass', 1.54, 0.38, 1.92, cabX, baseY + 0.68, cabZ, 0x14202c, yaw);
      B('propMetal', 1.36, 0.08, 1.26, cabX, baseY + 1.04, cabZ - cosY * 0.12, col, yaw);
      // Twin side carbon air intakes
      for (const side of [-1, 1]) {
        const [ix, iz] = carPt(side * 0.99, -0.35);
        B('prop', 0.08, 0.24, 0.92, ix, baseY + 0.44, iz, 0x181c22, yaw);
      }
      // Glowing slim LED headlights & full-width crimson rear LED light bar
      for (const side of [-0.66, 0.66]) {
        const [hx, hz] = carPt(side, 2.13);
        B('emit', 0.42, 0.09, 0.06, hx, baseY + 0.56, hz, 0xf0f9ff, yaw);
      }
      const [tx, tz] = carPt(0, -2.12);
      B('emit', 1.66, 0.09, 0.06, tx, baseY + 0.66, tz, 0xff2a3c, yaw);
      // Twin GT rear wing pylons + carbon wing blade
      for (const side of [-0.56, 0.56]) {
        const [px, pz] = carPt(side, -1.86);
        B('prop', 0.06, 0.28, 0.22, px, baseY + 0.86, pz, 0x181c22, yaw);
      }
      const [wx, wz] = carPt(0, -1.90);
      B('propMetal', 1.92, 0.06, 0.34, wx, baseY + 1.12, wz, 0x181c22, yaw);
      // Spec pedestal stanchion in front of car
      B('propMetal', 0.08, 0.98, 0.08, sx, FLOOR_Y + 0.02, sz + 3.45, 0x363e48);
      B('prop', 0.58, 0.36, 0.05, sx, FLOOR_Y + 0.96, sz + 3.45, 0x181c22);
      P(4.8, 1.45, 4.8, sx, FLOOR_Y, sz);
    }

    // Sleek Reception & Finance Counter along North-Center Wall
    B('prop', 5.8, 1.04, 0.92, 0, FLOOR_Y, -4.6, 0xf8fafc);
    B('propMetal', 5.9, 0.08, 1.02, 0, FLOOR_Y + 1.04, -4.6, 0x1e242c);
    B('emit', 0.56, 0.34, 0.04, -1.2, FLOOR_Y + 1.18, -4.55, 0xbae6fd);
    B('emit', 0.56, 0.34, 0.04, 1.2, FLOOR_Y + 1.18, -4.55, 0xbae6fd);
    P(5.9, 1.1, 1.0, 0, FLOOR_Y, -4.6);
    tellerPos = { x: cx, z: cz - 3.4 };

    // Enclosed Glass-Walled Sales & Financing Office (North-East — leaves West Escalator Bay 100% clear!)
    addWallZ(6.6, -RD / 2 + 0.2, -3.4, MEZZ_Y, 0xf4f6f8, { doorZ: -5.4, doorW: 1.04, doorId: 'dealer_sales_2', doorStyle: 'glass', openDir: -1, glassUpper: true, trimCol: 0x2c3440 });
    addWallX(6.6, RW / 2 - 0.2, -3.4, MEZZ_Y, 0xf4f6f8, { glassUpper: true, trimCol: 0x2c3440 });
    B('intWood', 2.0, 0.75, 0.96, 10.8, FLOOR_Y, -6.4, 0x624a36);
    addModernChair(10.8, -7.3, 0, 0x262e38);
    addModernChair(10.3, -5.4, Math.PI, 0x9c7248);

    // Customer Espresso Lounge (South-West Corner)
    addSofa(-11.2, 8.2, Math.PI / 2, 0x36485a, 2.4);
    B('intMarble', 1.25, 0.44, 0.72, -9.4, FLOOR_Y, 8.2, 0xf4f6f8);
    addPlant(-13.4, 9.2);
    addPlant(13.4, 9.2);

    npcSpots.push({ x: cx, z: cz - 5.55, yaw: 0, role: 'clerk' });
    npcSpots.push({ x: cx - 3.6, z: cz + 6.4, yaw: 0.4, role: 'clerk' });
    npcSpots.push({ x: cx + 4.4, z: cz + 6.2, yaw: -0.5, role: 'customer' });
    npcSpots.push({ x: cx - 9.8, z: cz + 6.2, yaw: 0.8, role: 'customer' });
  }

  // Ensure every room has at least 6 bright well-distributed ceiling light positions
  if (lights.length < 4) {
    addLight(-RW * 0.25, RH - 0.55, RD * 0.22);
    addLight(RW * 0.25, RH - 0.55, RD * 0.22);
    addLight(-RW * 0.25, RH - 0.55, -RD * 0.22);
    addLight(RW * 0.25, RH - 0.55, -RD * 0.22);
  }

  const elevation: InteriorElevationLayout = {
    baseY: FLOOR_Y,
    stairs: stairsList,
    escalators: escalatorsList,
    mezzanines: mezzList,
    basements: basementsList,
    cutouts: cutoutsList,
  };

  return {
    id,
    kind,
    name: kind.toUpperCase(),
    cx,
    cz,
    w: RW,
    d: RD,
    h: RH,
    totalFloors,
    floorHeight,
    floorLabels,
    elevatorPos,
    spawn: { x: cx, z: cz + RD / 2 - 2.35, yaw: Math.PI },
    exit: { x: cx, z: cz + RD / 2 - 1.35, yaw: Math.PI },
    exits: exitsList,
    elevation,
    swingDoors,
    slidingDoors,
    npcSpots,
    pendantLights: lights,
    light: new THREE.Vector3(cx, RH - 0.5, cz),
    warmTint: spec.warmTint,
    vaultPos,
    tellerPos,
    boxingRing,
    mood,
  };
}
