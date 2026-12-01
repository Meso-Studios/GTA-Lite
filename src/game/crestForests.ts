// High-fidelity instanced multi-species 3D crest & forest trees.
// Builds 5 distinct sculpted multi-part composite species (Giant Coast Redwood,
// Tall Douglas Fir, Alpine Crest Spruce, Broadleaf Coastal Oak, Silver Birch / Golden Maple)
// rendered in 10 InstancedMeshes (~5,500+ dense to-scale trees with per-tree color, lean & scale).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from './world';
import {
  type CrestTreePlacement,
  type CrestTreeSpecies,
  generateCrestTreePlacements,
} from './crestForestMath';

interface SpeciesGeoPair {
  trunk: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
}

function normGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  // Ensure uniform attribute set (position + normal only; per-instance tint comes from setColorAt)
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal') out.deleteAttribute(key);
  }
  return out;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normed = parts.map(normGeo);
  const merged = mergeGeometries(normed, false);
  for (const p of normed) p.dispose();
  if (!merged) throw new Error('Failed to merge crest tree geometry');
  return merged;
}

function cylPart(
  rTop: number,
  rBot: number,
  h: number,
  x: number,
  yBot: number,
  z: number,
  segs = 7,
  rx = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1);
  g.translate(0, h * 0.5, 0);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, yBot, z);
  return g;
}

function conePart(
  rBot: number,
  h: number,
  x: number,
  yBot: number,
  z: number,
  segs = 7,
  ry = 0,
  rTop = 0.06,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1);
  g.translate(0, h * 0.5, 0);
  if (ry) g.rotateY(ry);
  g.translate(x, yBot, z);
  return g;
}

function lobePart(
  r: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 0.85,
  sz = 1,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

function buildSpeciesGeometries(): Record<CrestTreeSpecies, SpeciesGeoPair> {
  // 1. GIANT COAST REDWOOD (baseHeightM = 44m; scales 30–62m!)
  // Thick fluted root-flared cinnamon trunk rising tall & clear so players can walk beneath and look straight UP!
  const redwoodTrunk = mergeParts([
    cylPart(1.45, 2.35, 5.4, 0, -1.5, 0, 9), // Flared root buttress sunk -1.5m into slope
    cylPart(0.95, 1.48, 18.0, 0, 3.6, 0, 9), // Towering clear cathedral shaft
    cylPart(0.32, 0.96, 20.5, 0, 21.4, 0, 8), // Upper tapered crown shaft
    // Heavy upper boughs radiating into canopy tiers
    cylPart(0.14, 0.34, 4.8, 0.3, 21.0, 0.1, 5, 0.25, -1.05),
    cylPart(0.14, 0.32, 4.6, -0.3, 24.5, -0.2, 5, -0.22, 1.02),
    cylPart(0.12, 0.28, 4.2, 0.1, 28.0, 0.3, 5, 1.0, 0.2),
    cylPart(0.12, 0.26, 4.0, -0.1, 31.2, -0.3, 5, -0.98, -0.18),
  ]);
  const redwoodFoliage = mergeParts([
    conePart(5.6, 7.2, 0.45, 19.5, -0.25, 9, 0.2, 1.7),
    lobePart(2.8, 2.8, 22.0, 1.2, 1.25, 0.55, 1.05),
    lobePart(2.6, -2.6, 23.5, -1.3, 1.18, 0.55, 1.1),
    conePart(5.1, 7.0, -0.35, 24.4, 0.35, 9, 0.9, 1.45),
    lobePart(2.4, -2.2, 27.2, 1.8, 1.15, 0.52, 1.05),
    conePart(4.5, 6.8, 0.28, 28.8, 0.22, 9, 1.6, 1.2),
    conePart(3.8, 6.4, -0.22, 32.8, -0.22, 8, 2.3, 0.85),
    conePart(2.9, 5.8, 0.14, 36.4, 0.12, 8, 3.0, 0.48),
    conePart(1.9, 4.8, 0, 39.6, 0, 7, 0.5, 0.08),
  ]);

  // 2. TALL DOUGLAS FIR (baseHeightM = 25m; scales 17–34m)
  const firTrunk = mergeParts([
    cylPart(0.56, 0.88, 3.8, 0, -1.2, 0, 7),
    cylPart(0.14, 0.58, 21.4, 0, 2.5, 0, 7),
    cylPart(0.06, 0.14, 2.2, 0.1, 6.2, 0, 5, 0.2, -1.1),
    cylPart(0.06, 0.14, 2.0, -0.1, 8.8, 0.1, 5, -0.15, 1.05),
  ]);
  const firFoliage = mergeParts([
    conePart(4.3, 5.8, 0.18, 5.8, -0.14, 8, 0.1, 1.25),
    lobePart(1.8, 2.1, 7.8, 0.9, 1.15, 0.55, 1.0),
    conePart(3.8, 5.5, -0.18, 9.8, 0.16, 8, 0.85, 1.05),
    lobePart(1.6, -1.8, 11.6, -1.0, 1.1, 0.55, 1.0),
    conePart(3.2, 5.2, 0.14, 13.5, 0.1, 7, 1.6, 0.82),
    conePart(2.5, 4.9, -0.1, 17.0, -0.1, 7, 2.35, 0.5),
    conePart(1.6, 4.6, 0, 20.4, 0, 7, 0.4, 0.06),
  ]);

  // 3. ALPINE CREST SPRUCE (baseHeightM = 18m; scales 12–24.5m)
  const spruceTrunk = mergeParts([
    cylPart(0.45, 0.72, 3.0, 0, -1.1, 0, 6),
    cylPart(0.10, 0.46, 15.2, 0, 1.8, 0, 6),
  ]);
  const spruceFoliage = mergeParts([
    conePart(3.3, 4.2, 0.08, 2.6, 0.05, 7, 0.0, 1.0),
    conePart(2.9, 4.0, -0.08, 5.4, -0.06, 7, 0.75, 0.85),
    conePart(2.4, 3.8, 0.06, 8.1, 0.08, 7, 1.5, 0.68),
    conePart(1.9, 3.6, -0.06, 10.7, -0.05, 6, 2.2, 0.48),
    conePart(1.35, 3.3, 0.04, 13.0, 0.03, 6, 2.9, 0.26),
    conePart(0.85, 2.8, 0, 15.2, 0, 6, 0.35, 0.05),
  ]);

  // 4. BROADLEAF COASTAL LIVE OAK (baseHeightM = 15m; scales 10.5–21m)
  const oakTrunk = mergeParts([
    cylPart(0.62, 1.05, 4.6, 0, -1.1, 0, 7),
    // Spreading gnarled primary limbs
    cylPart(0.24, 0.46, 4.8, 0.2, 3.2, 0.1, 6, 0.25, -0.68),
    cylPart(0.22, 0.44, 4.5, -0.2, 3.4, -0.1, 6, -0.32, 0.62),
    cylPart(0.20, 0.40, 4.4, 0.1, 3.6, 0.2, 6, 0.65, 0.24),
    cylPart(0.20, 0.38, 4.2, -0.1, 3.5, -0.2, 6, -0.62, -0.28),
  ]);
  const oakFoliage = mergeParts([
    lobePart(3.8, 0, 10.6, 0, 1.25, 0.88, 1.2),
    lobePart(3.3, 2.8, 9.2, 1.1, 1.15, 0.82, 1.05),
    lobePart(3.2, -2.7, 9.4, -0.9, 1.12, 0.85, 1.1),
    lobePart(3.0, 0.9, 9.6, 2.8, 1.05, 0.8, 1.15),
    lobePart(2.9, -1.1, 9.2, -2.7, 1.08, 0.84, 1.08),
    lobePart(2.7, 0.4, 12.6, -0.3, 1.1, 0.82, 1.05),
    lobePart(2.3, -1.6, 11.6, 1.5, 1.0, 0.78, 1.0),
  ]);

  // 5. SILVER BIRCH / GOLDEN AUTUMN MAPLE (baseHeightM = 13.5m; scales 9–18.5m)
  const birchTrunk = mergeParts([
    cylPart(0.28, 0.48, 3.4, 0, -0.95, 0, 6),
    cylPart(0.14, 0.26, 6.8, 0.18, 2.2, 0.08, 6, 0.06, -0.14),
    cylPart(0.12, 0.22, 6.2, -0.20, 2.4, -0.10, 6, -0.08, 0.16),
    cylPart(0.08, 0.16, 3.6, 0.45, 5.8, 0.3, 5, 0.35, -0.45),
    cylPart(0.08, 0.15, 3.4, -0.48, 6.0, -0.25, 5, -0.38, 0.42),
  ]);
  const birchFoliage = mergeParts([
    lobePart(2.8, 0.6, 9.8, 0.3, 1.08, 0.96, 1.05),
    lobePart(2.6, -1.2, 9.0, -0.7, 1.05, 0.92, 1.0),
    lobePart(2.4, 1.6, 8.2, -0.9, 1.0, 0.88, 1.02),
    lobePart(2.3, -0.8, 8.6, 1.4, 0.98, 0.9, 1.0),
    lobePart(2.1, 0.1, 11.7, 0.1, 0.95, 0.92, 0.95),
  ]);

  return {
    redwood: { trunk: redwoodTrunk, foliage: redwoodFoliage },
    douglas_fir: { trunk: firTrunk, foliage: firFoliage },
    alpine_spruce: { trunk: spruceTrunk, foliage: spruceFoliage },
    broadleaf_oak: { trunk: oakTrunk, foliage: oakFoliage },
    birch_maple: { trunk: birchTrunk, foliage: birchFoliage },
  };
}

export interface CrestForestBuildResult {
  group: THREE.Group;
  treeCount: number;
  speciesCounts: Record<CrestTreeSpecies, number>;
}

/**
 * Generates and mounts dense, to-scale multi-species crest forests into a THREE.Group
 * using 10 InstancedMeshes (5 species × trunk + foliage) and registers mature trunk colliders.
 */
export function buildCrestForests(
  world: World,
  isClearSpot?: (x: number, z: number) => boolean,
): CrestForestBuildResult {
  const placements = generateCrestTreePlacements(isClearSpot);
  const bySpecies: Record<CrestTreeSpecies, CrestTreePlacement[]> = {
    redwood: [],
    douglas_fir: [],
    alpine_spruce: [],
    broadleaf_oak: [],
    birch_maple: [],
  };
  for (const p of placements) {
    bySpecies[p.species].push(p);
  }

  const geos = buildSpeciesGeometries();
  const group = new THREE.Group();
  group.name = 'crest_forests';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.0,
  });

  const speciesList: CrestTreeSpecies[] = [
    'redwood',
    'douglas_fir',
    'alpine_spruce',
    'broadleaf_oak',
    'birch_maple',
  ];

  for (const sp of speciesList) {
    const list = bySpecies[sp];
    if (list.length === 0) continue;

    const trunkMesh = new THREE.InstancedMesh(geos[sp].trunk, trunkMat, list.length);
    const foliageMesh = new THREE.InstancedMesh(geos[sp].foliage, foliageMat, list.length);
    trunkMesh.frustumCulled = false;
    foliageMesh.frustumCulled = false;
    trunkMesh.receiveShadow = true;
    foliageMesh.receiveShadow = true;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.leanX, t.yaw, t.leanZ);
      dummy.scale.set(t.scaleXZ, t.scaleY, t.scaleXZ);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(i, dummy.matrix);
      foliageMesh.setMatrixAt(i, dummy.matrix);

      color.setHex(t.barkHex);
      trunkMesh.setColorAt(i, color);
      color.setHex(t.foliageHex);
      foliageMesh.setColorAt(i, color);

      if (t.trunkRadiusM > 0) {
        world.addCircle(t.x, t.z, t.trunkRadiusM, t.y + t.heightM, 'tree');
      }
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
    if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    foliageMesh.computeBoundingSphere();

    group.add(trunkMesh, foliageMesh);
  }

  return {
    group,
    treeCount: placements.length,
    speciesCounts: {
      redwood: bySpecies.redwood.length,
      douglas_fir: bySpecies.douglas_fir.length,
      alpine_spruce: bySpecies.alpine_spruce.length,
      broadleaf_oak: bySpecies.broadleaf_oak.length,
      birch_maple: bySpecies.birch_maple.length,
    },
  };
}
