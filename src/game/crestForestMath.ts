// Pure deterministic crest & forest tree distribution engine (zero Three.js dependencies).
// Packs all mountain ridges, hill crests, redwood groves, and woodland zones with dense,
// true-to-scale multi-species trees and natural height/lean/foliage-color variations.

import {
  FOREST_ZONES,
  HILL_ZONES,
  MOUNT_NOVA,
  NATIONAL_PARKS,
  isOceanAt,
  isOnOuterHighway,
  terrainHeightAt,
} from './terrain';

export type CrestTreeSpecies =
  | 'redwood'
  | 'douglas_fir'
  | 'alpine_spruce'
  | 'broadleaf_oak'
  | 'birch_maple';

export interface SpeciesScaleRange {
  /** Base height of the unit-scale 3D tree archetype in meters. */
  baseHeightM: number;
  /** Minimum mature tree height in meters (true-to-scale). */
  minHeightM: number;
  /** Maximum mature tree height in meters (true-to-scale). */
  maxHeightM: number;
  /** Base trunk collision radius at unit scale (meters). */
  baseTrunkRadiusM: number;
}

export const SPECIES_SCALE_RANGES: Record<CrestTreeSpecies, SpeciesScaleRange> = {
  redwood: { baseHeightM: 44.0, minHeightM: 30.0, maxHeightM: 62.0, baseTrunkRadiusM: 1.55 },
  douglas_fir: { baseHeightM: 25.0, minHeightM: 17.0, maxHeightM: 34.0, baseTrunkRadiusM: 0.72 },
  alpine_spruce: { baseHeightM: 18.0, minHeightM: 12.0, maxHeightM: 24.5, baseTrunkRadiusM: 0.56 },
  broadleaf_oak: { baseHeightM: 15.0, minHeightM: 10.5, maxHeightM: 21.0, baseTrunkRadiusM: 0.68 },
  birch_maple: { baseHeightM: 13.5, minHeightM: 9.0, maxHeightM: 18.5, baseTrunkRadiusM: 0.42 },
};

export interface CrestTreePlacement {
  x: number;
  y: number;
  z: number;
  species: CrestTreeSpecies;
  /** Real-world height in meters. */
  heightM: number;
  /** Uniform-ish Y scale relative to species baseHeightM. */
  scaleY: number;
  /** Slight horizontal crown/trunk width variation relative to scaleY. */
  scaleXZ: number;
  /** Y-axis rotation in radians. */
  yaw: number;
  /** Organic wind-sculpted trunk lean X/Z in radians. */
  leanX: number;
  leanZ: number;
  /** Foliage tint RGB hex (varied across deep emerald, pine, blue-spruce, olive, and golden autumn accents). */
  foliageHex: number;
  /** Bark tint RGB hex. */
  barkHex: number;
  /** True for understory saplings filling lower forest canopy. */
  understory: boolean;
  /** Trunk collision radius in meters (0 for thin saplings). */
  trunkRadiusM: number;
  /** Zone tag for testing/diagnostics. */
  zoneId: string;
}

export type ForestUnderstoryKind =
  | 'fern_cluster'
  | 'mossy_boulder'
  | 'fallen_log'
  | 'woodland_shrub';

export interface ForestUnderstoryPlacement {
  x: number;
  y: number;
  z: number;
  kind: ForestUnderstoryKind;
  scaleXZ: number;
  scaleY: number;
  yaw: number;
  tiltX: number;
  tiltZ: number;
  colorHex: number;
}

// Deterministic fast PRNG (Mulberry32) so tree layouts are 100% reproducible
function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FOLIAGE_PALETTES: Record<CrestTreeSpecies, readonly number[]> = {
  redwood: [0x264b2a, 0x2d5930, 0x214426, 0x346335, 0x2a522e, 0x3b6a38],
  douglas_fir: [0x254d2c, 0x2d5c33, 0x1f4328, 0x346738, 0x2a5634, 0x3c6d3e],
  alpine_spruce: [0x224838, 0x2a5743, 0x1e4033, 0x32634c, 0x285242, 0x3b6e55],
  broadleaf_oak: [0x3d6e35, 0x4b7d3b, 0x34612f, 0x58863d, 0x477336, 0x6c883c],
  birch_maple: [0x58893b, 0x739c3e, 0xb88c2c, 0xc8742a, 0x9ca436, 0x4c7c38],
};

const BARK_PALETTES: Record<CrestTreeSpecies, readonly number[]> = {
  redwood: [0x6e3a28, 0x7a422c, 0x623222, 0x824830],
  douglas_fir: [0x523b2c, 0x5e4432, 0x483326, 0x664b38],
  alpine_spruce: [0x4c3c32, 0x58463a, 0x42342c],
  broadleaf_oak: [0x5c4a3a, 0x685442, 0x504032],
  birch_maple: [0xc8c2b8, 0xb8b0a4, 0xd4cec4, 0x7a624a],
};

interface CrestClusterSpec {
  id: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  count: number;
  /** Higher exponent (> 1) pulls trees tighter onto the crest crown for dense ridge silhouettes. */
  crestFocus: number;
  minY: number;
  maxY: number;
  weights: Partial<Record<CrestTreeSpecies, number>>;
  understoryRatio: number;
}

function pickSpecies(
  weights: Partial<Record<CrestTreeSpecies, number>>,
  u: number,
): CrestTreeSpecies {
  const entries = Object.entries(weights) as [CrestTreeSpecies, number][];
  let total = 0;
  for (const [, w] of entries) total += w;
  let acc = 0;
  const target = u * total;
  for (const [sp, w] of entries) {
    acc += w;
    if (target <= acc) return sp;
  }
  return entries[0][0];
}

/**
 * Generates ~5,600 densely packed, to-scale trees crowning all ridges, hill crests,
 * Redwood Crest National Park, Mount Nova timberline, and woodland zones.
 */
export function generateCrestTreePlacements(
  isClearSpot?: (x: number, z: number) => boolean,
): CrestTreePlacement[] {
  const rng = createPrng(904721);
  const out: CrestTreePlacement[] = [];

  const clearCheck = (x: number, z: number): boolean => {
    if (isOceanAt(x, z)) return false;
    if (isOnOuterHighway(x, z, 30)) return false;
    if (isClearSpot && !isClearSpot(x, z)) return false;
    return true;
  };

  const clusters: CrestClusterSpec[] = [];

  // 1. REDWOOD CREST NATIONAL PARK — Iconic dense cathedral groves of 100–200ft Giant Redwoods & Douglas Firs!
  const redwoodNp = NATIONAL_PARKS.find((p) => p.id === 'redwood_np');
  if (redwoodNp) {
    // Tight core ancient grove surrounding Redwood Crest ridges & visitor trailhead (10–16m spacing!)
    clusters.push({
      id: 'redwood_cathedral_core',
      cx: redwoodNp.cx,
      cz: redwoodNp.cz,
      rx: 460,
      rz: 400,
      count: 680,
      crestFocus: 1.45,
      minY: 1.5,
      maxY: 165,
      weights: { redwood: 0.54, douglas_fir: 0.28, alpine_spruce: 0.08, broadleaf_oak: 0.06, birch_maple: 0.04 },
      understoryRatio: 0.24,
    });
    // Dense secondary grove right around Redwood Crest Visitor Center overlook trail
    clusters.push({
      id: 'redwood_visitor_crest',
      cx: redwoodNp.visitorX + 180,
      cz: redwoodNp.visitorZ - 140,
      rx: 380,
      rz: 340,
      count: 420,
      crestFocus: 1.35,
      minY: 1.5,
      maxY: 165,
      weights: { redwood: 0.56, douglas_fir: 0.26, broadleaf_oak: 0.1, birch_maple: 0.08 },
      understoryRatio: 0.22,
    });
  }

  // 2. ALL HILL_ZONES CRESTS — densely crown every single ridge & hilltop (up to 185m, never cut off at 54m!)
  for (const hz of HILL_ZONES) {
    const isArid = hz.id === 'redrock_mesas';
    const isCoastal = hz.id === 'east_bluffs' || hz.id === 'coral_overlook';
    const isWestRange = hz.id === 'west_foothills';

    // Tight high-density crest cap right along the hilltop/ridge crown!
    clusters.push({
      id: `crest_cap_${hz.id}`,
      cx: hz.cx,
      cz: hz.cz,
      rx: hz.rx * 0.46,
      rz: hz.rz * 0.46,
      count: isWestRange ? 640 : isArid ? 260 : isCoastal ? 420 : 480,
      crestFocus: 1.55,
      minY: 3.0,
      maxY: 185,
      weights: isWestRange
        ? { redwood: 0.24, douglas_fir: 0.36, alpine_spruce: 0.22, broadleaf_oak: 0.1, birch_maple: 0.08 }
        : isArid
          ? { alpine_spruce: 0.42, broadleaf_oak: 0.34, douglas_fir: 0.16, birch_maple: 0.08 }
          : isCoastal
            ? { broadleaf_oak: 0.38, douglas_fir: 0.32, birch_maple: 0.2, alpine_spruce: 0.1 }
            : { douglas_fir: 0.38, alpine_spruce: 0.32, broadleaf_oak: 0.18, birch_maple: 0.12 },
      understoryRatio: 0.24,
    });

    // Broad forested slopes flanking the crest
    clusters.push({
      id: `crest_flank_${hz.id}`,
      cx: hz.cx,
      cz: hz.cz,
      rx: hz.rx * 0.92,
      rz: hz.rz * 0.92,
      count: isWestRange ? 460 : isArid ? 180 : 300,
      crestFocus: 0.95,
      minY: 1.5,
      maxY: 185,
      weights: isWestRange
        ? { douglas_fir: 0.4, redwood: 0.18, alpine_spruce: 0.18, broadleaf_oak: 0.14, birch_maple: 0.1 }
        : isCoastal
          ? { broadleaf_oak: 0.42, douglas_fir: 0.28, birch_maple: 0.22, alpine_spruce: 0.08 }
          : { douglas_fir: 0.36, alpine_spruce: 0.28, broadleaf_oak: 0.22, birch_maple: 0.14 },
      understoryRatio: 0.22,
    });
  }

  // 3. MOUNT NOVA ALPINE TIMBERLINE & CREST RIDGES (dense conifers wrapping the mountain up to 185m snowline!)
  clusters.push({
    id: 'mount_nova_timberline_ring',
    cx: MOUNT_NOVA.cx,
    cz: MOUNT_NOVA.cz,
    rx: MOUNT_NOVA.rx * 0.85,
    rz: MOUNT_NOVA.rz * 0.85,
    count: 720,
    crestFocus: 1.1,
    minY: 12.0,
    maxY: 186.0,
    weights: { alpine_spruce: 0.48, douglas_fir: 0.34, redwood: 0.06, birch_maple: 0.08, broadleaf_oak: 0.04 },
    understoryRatio: 0.2,
  });
  clusters.push({
    id: 'mount_nova_overlook_crest',
    cx: MOUNT_NOVA.overlookX - 180,
    cz: MOUNT_NOVA.overlookZ + 120,
    rx: 420,
    rz: 360,
    count: 380,
    crestFocus: 1.35,
    minY: 8.0,
    maxY: 184.0,
    weights: { alpine_spruce: 0.44, douglas_fir: 0.36, birch_maple: 0.12, broadleaf_oak: 0.08 },
    understoryRatio: 0.22,
  });

  // 4. ALL FOREST_ZONES — high-density multi-species woodland stands (especially Whispering Pines, Redwood Ridge & Pinecrest!)
  for (const fz of FOREST_ZONES) {
    if (fz.biome === 'palm') continue; // Palm hammock handled by coastal palm scatter
    const isRedwood = fz.biome === 'redwood';
    const isOak = fz.biome === 'oak';
    clusters.push({
      id: `forest_core_${fz.id}`,
      cx: fz.cx,
      cz: fz.cz,
      rx: fz.rx * 0.52,
      rz: fz.rz * 0.52,
      count: isRedwood ? 520 : Math.round(360 * fz.density),
      crestFocus: 1.35,
      minY: 1.0,
      maxY: 185,
      weights: isRedwood
        ? { redwood: 0.48, douglas_fir: 0.32, alpine_spruce: 0.08, broadleaf_oak: 0.07, birch_maple: 0.05 }
        : isOak
          ? { broadleaf_oak: 0.44, birch_maple: 0.26, douglas_fir: 0.2, alpine_spruce: 0.1 }
          : { douglas_fir: 0.42, alpine_spruce: 0.28, broadleaf_oak: 0.16, birch_maple: 0.1, redwood: 0.04 },
      understoryRatio: 0.25,
    });
  }

  // 5. NORTH RIDGE OBSERVATORY CREST (0, -3400) — dense scenic ridge overlooking downtown San Nova!
  clusters.push({
    id: 'observatory_ridge_crest',
    cx: 0,
    cz: -3400,
    rx: 560,
    rz: 420,
    count: 340,
    crestFocus: 1.3,
    minY: 2.0,
    maxY: 165,
    weights: { douglas_fir: 0.38, redwood: 0.16, broadleaf_oak: 0.26, birch_maple: 0.12, alpine_spruce: 0.08 },
    understoryRatio: 0.24,
  });

  // Spatial cell hash to prevent overlapping trunks (minimum ~6.5m clearance for mature trees)
  const cellMap = new Map<string, [number, number][]>();
  const CELL_SIZE = 10;
  const canPlaceWithoutOverlap = (x: number, z: number, minDist: number): boolean => {
    const gx = Math.floor(x / CELL_SIZE);
    const gz = Math.floor(z / CELL_SIZE);
    const minD2 = minDist * minDist;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = cellMap.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const ex = list[i][0] - x;
          const ez = list[i][1] - z;
          if (ex * ex + ez * ez < minD2) return false;
        }
      }
    }
    return true;
  };
  const registerPoint = (x: number, z: number) => {
    const key = `${Math.floor(x / CELL_SIZE)},${Math.floor(z / CELL_SIZE)}`;
    let list = cellMap.get(key);
    if (!list) {
      list = [];
      cellMap.set(key, list);
    }
    list.push([x, z]);
  };

  for (const cl of clusters) {
    let placed = 0;
    const maxAttempts = Math.ceil(cl.count * 2.4);
    for (let attempt = 0; attempt < maxAttempts && placed < cl.count; attempt++) {
      const ang = rng() * Math.PI * 2;
      const rawR = Math.pow(rng(), cl.crestFocus);
      // Organic lobing so forest edges follow natural contours instead of geometric ellipses
      const lobe = 0.86 + 0.22 * Math.sin(ang * 3 + cl.cx * 0.001) + 0.12 * Math.cos(ang * 5 - cl.cz * 0.001);
      const r = Math.min(1.02, rawR * lobe);
      const x = cl.cx + Math.cos(ang) * cl.rx * r;
      const z = cl.cz + Math.sin(ang) * cl.rz * r;

      if (!clearCheck(x, z)) continue;
      const gy = terrainHeightAt(x, z);
      if (gy < cl.minY || gy > cl.maxY) continue;

      // Natural woodland clumping & sunlit glade clearings (real forests form organic groves & dappled openings!)
      const gladeWave =
        Math.sin(x * 0.017 + z * 0.013) * Math.cos(x * 0.011 - z * 0.019) +
        0.45 * Math.sin(x * 0.039 - z * 0.031);
      if (gladeWave < -0.78 && rng() < 0.72) continue;

      const understory = rng() < cl.understoryRatio;
      const minSpacing = understory ? 3.8 : gladeWave > 0.35 ? 6.2 : 7.6;
      if (!canPlaceWithoutOverlap(x, z, minSpacing)) continue;

      // Altitude adaptation: above 130m favor hardy alpine spruce & fir over broadleaves
      let species = pickSpecies(cl.weights, rng());
      if (gy > 132 && (species === 'broadleaf_oak' || species === 'birch_maple')) {
        species = rng() < 0.65 ? 'alpine_spruce' : 'douglas_fir';
      }

      const spec = SPECIES_SCALE_RANGES[species];
      // Slight treeline tapering near 165–186m on Mount Nova for realistic alpine ecology
      const treelineTap = gy > 150 ? Math.max(0.58, 1 - (gy - 150) / 85) : 1.0;
      const matureHeight = (spec.minHeightM + rng() * (spec.maxHeightM - spec.minHeightM)) * treelineTap;
      const heightM = understory ? matureHeight * (0.36 + rng() * 0.28) : matureHeight;
      const scaleY = heightM / spec.baseHeightM;
      const scaleXZ = scaleY * (0.84 + rng() * 0.34);

      const fPal = FOLIAGE_PALETTES[species];
      const bPal = BARK_PALETTES[species];
      const foliageHex = fPal[Math.floor(rng() * fPal.length)];
      const barkHex = bPal[Math.floor(rng() * bPal.length)];

      // Slight organic windward lean on exposed high crests
      const leanAmp = gy > 55 ? 0.065 : 0.038;
      const leanX = (rng() - 0.5) * 2 * leanAmp;
      const leanZ = (rng() - 0.5) * 2 * leanAmp;

      const trunkRadiusM = understory ? 0 : Math.max(0.32, spec.baseTrunkRadiusM * scaleXZ * 0.85);

      registerPoint(x, z);
      out.push({
        x,
        y: gy,
        z,
        species,
        heightM: Math.round(heightM * 10) / 10,
        scaleY,
        scaleXZ,
        yaw: rng() * Math.PI * 2,
        leanX,
        leanZ,
        foliageHex,
        barkHex,
        understory,
        trunkRadiusM,
        zoneId: cl.id,
      });
      placed++;
    }
  }

  return out;
}

const UNDERSTORY_COLORS: Record<ForestUnderstoryKind, readonly number[]> = {
  fern_cluster: [0x3d6d2b, 0x4b7d33, 0x325e25, 0x588a38, 0x3f702d],
  mossy_boulder: [0x676d64, 0x5a6358, 0x737770, 0x515b4f, 0x6c6e66],
  fallen_log: [0x594230, 0x4f3b2b, 0x624934, 0x4d4330],
  woodland_shrub: [0x2e5826, 0x3b692d, 0x487633, 0x355f2c, 0x567732],
};

/**
 * Generates ~2,600+ realistic forest floor understory props (lush fern clumps, mossy granite boulders,
 * fallen decomposing timber logs & woodland shrubs) anchored organically around mature canopy trees.
 */
export function generateForestUnderstoryPlacements(
  trees: readonly CrestTreePlacement[],
): ForestUnderstoryPlacement[] {
  const rng = createPrng(318947);
  const out: ForestUnderstoryPlacement[] = [];

  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (t.understory) continue;
    // Roughly 78% of mature canopy trees host nearby woodland floor ferns/shrubs/boulders/logs
    if (rng() > 0.78) continue;

    const countHere = t.species === 'redwood' ? (rng() < 0.65 ? 3 : 2) : (rng() < 0.42 ? 2 : 1);
    for (let k = 0; k < countHere; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = t.trunkRadiusM + 1.6 + rng() * 6.4;
      const ux = t.x + Math.cos(ang) * dist;
      const uz = t.z + Math.sin(ang) * dist;
      if (isOceanAt(ux, uz) || isOnOuterHighway(ux, uz, 26)) continue;
      const uy = terrainHeightAt(ux, uz);
      if (uy < 0.8) continue;

      const uRoll = rng();
      const kind: ForestUnderstoryKind =
        uRoll < 0.44
          ? 'fern_cluster'
          : uRoll < 0.72
            ? 'woodland_shrub'
            : uRoll < 0.88
              ? 'mossy_boulder'
              : 'fallen_log';

      const pal = UNDERSTORY_COLORS[kind];
      const colorHex = pal[Math.floor(rng() * pal.length)];
      const scaleXZ =
        kind === 'fallen_log'
          ? 0.85 + rng() * 0.95
          : kind === 'mossy_boulder'
            ? 0.65 + rng() * 1.15
            : 0.72 + rng() * 0.78;
      const scaleY =
        kind === 'fallen_log'
          ? 0.78 + rng() * 0.45
          : kind === 'mossy_boulder'
            ? 0.58 + rng() * 0.72
            : 0.75 + rng() * 0.65;

      out.push({
        x: ux,
        y: uy,
        z: uz,
        kind,
        scaleXZ,
        scaleY,
        yaw: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.16,
        tiltZ: (rng() - 0.5) * 0.16,
        colorHex,
      });
    }
  }

  return out;
}

