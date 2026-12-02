// High-fidelity instanced multi-species 3D crest & forest ecosystems.
// Builds 5 distinct sculpted multi-part composite tree species with furrowed bark & organic needle/leaf textures
// (Giant Coast Redwood, Tall Douglas Fir, Alpine Crest Spruce, Broadleaf Coastal Oak, Silver Birch / Golden Maple)
// PLUS instanced woodland floor understory (lush fern clumps, mossy granite boulders, fallen mossy logs & wild shrubs).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from './world';
import { makeForestBark, makeForestFoliage } from './textures';
import {
  type CrestTreePlacement,
  type CrestTreeSpecies,
  type ForestUnderstoryKind,
  type ForestUnderstoryPlacement,
  generateCrestTreePlacements,
  generateForestUnderstoryPlacements,
} from './crestForestMath';

interface SpeciesGeoPair {
  trunk: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
}

function normGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  const count = out.getAttribute('position').count;
  if (!out.getAttribute('uv')) {
    const pos = out.getAttribute('position');
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = (pos.getX(i) + pos.getZ(i)) * 0.28;
      uvs[i * 2 + 1] = pos.getY(i) * 0.28;
    }
    out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') out.deleteAttribute(key);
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
  // Tile UVs proportional to circumference and height so bark fissures read crisp
  const uv = g.getAttribute('uv');
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 2.0, uv.getY(i) * Math.max(1, h * 0.25));
    }
  }
  g.translate(0, h * 0.5, 0);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, yBot, z);
  return g;
}

/** Organic wrinkled/displaced foliage bough cluster (breaks smooth geometric sphere/cone silhouettes!). */
function organicCluster(
  r: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 0.72,
  sz = 1,
  seed = 1,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const n = 1.0 + 0.17 * Math.sin(px * 2.3 + seed * 1.7) * Math.cos(pz * 2.1 - seed) + 0.10 * Math.sin(py * 3.1 + seed);
    pos.setXYZ(i, px * sx * n, py * sy * n, pz * sz * n);
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  return g;
}

/** Sculpted irregular conifer bough whorl: 4–5 drooping layered bough pads radiating organically around the trunk! */
function boughWhorl(
  radius: number,
  y: number,
  thick: number,
  count: number,
  yawOff: number,
  seed: number,
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  // Central crown core tying the boughs together
  const core = new THREE.CylinderGeometry(radius * 0.24, radius * 0.68, thick * 1.35, 7, 1);
  const cpos = core.getAttribute('position');
  for (let i = 0; i < cpos.count; i++) {
    const vx = cpos.getX(i), vy = cpos.getY(i), vz = cpos.getZ(i);
    const w = 1.0 + 0.14 * Math.sin(Math.atan2(vz, vx) * 3 + seed);
    cpos.setXYZ(i, vx * w, vy, vz * w);
  }
  core.computeVertexNormals();
  core.translate(0, y + thick * 0.45, 0);
  out.push(core);

  // Asymmetric radiating drooping conifer bough pads
  for (let i = 0; i < count; i++) {
    const a = yawOff + (i / count) * Math.PI * 2 + Math.sin(seed + i * 2.1) * 0.22;
    const reach = radius * (0.54 + 0.18 * Math.sin(seed * 1.3 + i * 1.9));
    const bx = Math.cos(a) * reach;
    const bz = Math.sin(a) * reach;
    const by = y + (i % 2 === 0 ? 0.08 : -0.14) * thick;
    const pad = organicCluster(radius * 0.44, bx, by, bz, 1.15, 0.44, 0.96, seed + i * 3.1);
    out.push(pad);
  }
  return out;
}

function buildSpeciesGeometries(): Record<CrestTreeSpecies, SpeciesGeoPair> {
  // 1. GIANT COAST REDWOOD (baseHeightM = 44m; scales 30–62m)
  // Deeply fluted root-buttressed cathedral trunk + rugged upper limbs + irregular layered bough tiers
  const redwoodTrunk = mergeParts([
    cylPart(1.42, 2.55, 5.8, 0, -1.5, 0, 9),
    cylPart(1.15, 1.50, 17.5, 0, 3.8, 0, 9),
    cylPart(0.32, 1.16, 21.0, 0, 21.0, 0, 8),
    // Grounded buttress flutes hugging the lower trunk and flaring smoothly down into the soil
    cylPart(0.42, 1.05, 4.4, 1.48, -1.8, 0.35, 6, -0.06, 0.34),
    cylPart(0.40, 1.00, 4.2, -1.42, -1.8, -0.45, 6, 0.08, -0.34),
    cylPart(0.38, 0.96, 4.1, -0.25, -1.8, 1.46, 6, -0.34, -0.05),
    cylPart(0.38, 0.94, 4.0, 0.35, -1.8, -1.42, 6, 0.34, 0.06),
    // Heavy upper limbs extending into crown whorls
    cylPart(0.14, 0.36, 5.2, 0.3, 20.5, 0.1, 5, 0.25, -1.08),
    cylPart(0.14, 0.34, 4.9, -0.3, 24.2, -0.2, 5, -0.22, 1.04),
    cylPart(0.12, 0.30, 4.4, 0.1, 27.8, 0.3, 5, 1.02, 0.2),
    cylPart(0.12, 0.26, 4.0, -0.1, 31.2, -0.3, 5, -0.98, -0.18),
  ]);
  const redwoodFoliage = mergeParts([
    ...boughWhorl(5.8, 20.0, 3.8, 5, 0.2, 11),
    ...boughWhorl(5.3, 24.4, 3.6, 5, 0.85, 17),
    ...boughWhorl(4.7, 28.6, 3.4, 5, 1.5, 23),
    ...boughWhorl(4.0, 32.6, 3.2, 4, 2.15, 29),
    ...boughWhorl(3.1, 36.2, 2.9, 4, 2.8, 37),
    organicCluster(2.2, 0.1, 40.2, -0.1, 0.92, 1.55, 0.92, 41),
  ]);

  // 2. TALL DOUGLAS FIR (baseHeightM = 25m; scales 17–34m)
  const firTrunk = mergeParts([
    cylPart(0.54, 0.94, 4.0, 0, -1.2, 0, 7),
    cylPart(0.14, 0.56, 21.4, 0, 2.6, 0, 7),
    // Lower dead-branch stubs typical of real Pacific conifers
    cylPart(0.05, 0.12, 1.8, 0.1, 4.6, 0.1, 4, 0.25, -1.2),
    cylPart(0.05, 0.12, 1.6, -0.1, 6.2, -0.1, 4, -0.22, 1.15),
    cylPart(0.06, 0.15, 2.3, 0.1, 8.4, 0.1, 5, 0.2, -1.1),
  ]);
  const firFoliage = mergeParts([
    ...boughWhorl(4.4, 6.8, 3.0, 5, 0.1, 53),
    ...boughWhorl(3.9, 10.2, 2.8, 5, 0.75, 59),
    ...boughWhorl(3.3, 13.6, 2.7, 4, 1.45, 61),
    ...boughWhorl(2.6, 17.0, 2.5, 4, 2.1, 67),
    ...boughWhorl(1.8, 20.0, 2.2, 3, 2.7, 71),
    organicCluster(1.25, 0, 22.8, 0, 0.85, 1.65, 0.85, 73),
  ]);

  // 3. ALPINE CREST SPRUCE (baseHeightM = 18m; scales 12–24.5m)
  const spruceTrunk = mergeParts([
    cylPart(0.42, 0.74, 3.2, 0, -1.1, 0, 6),
    cylPart(0.10, 0.44, 15.2, 0, 1.9, 0, 6),
  ]);
  const spruceFoliage = mergeParts([
    ...boughWhorl(3.4, 3.2, 2.3, 4, 0.0, 79),
    ...boughWhorl(3.0, 5.9, 2.2, 4, 0.72, 83),
    ...boughWhorl(2.5, 8.6, 2.1, 4, 1.48, 89),
    ...boughWhorl(2.0, 11.2, 1.9, 3, 2.2, 97),
    ...boughWhorl(1.4, 13.6, 1.8, 3, 2.9, 101),
    organicCluster(0.95, 0, 16.0, 0, 0.78, 1.7, 0.78, 103),
  ]);

  // 4. BROADLEAF COASTAL LIVE OAK (baseHeightM = 15m; scales 10.5–21m)
  // Gnarled spreading limbs & asymmetrical airy cloud-like foliage clusters
  const oakTrunk = mergeParts([
    cylPart(0.60, 1.12, 4.6, 0, -1.1, 0, 7),
    cylPart(0.24, 0.48, 5.1, 0.2, 3.0, 0.1, 6, 0.26, -0.72),
    cylPart(0.22, 0.46, 4.8, -0.2, 3.2, -0.1, 6, -0.34, 0.66),
    cylPart(0.20, 0.42, 4.6, 0.1, 3.5, 0.2, 6, 0.68, 0.24),
    cylPart(0.20, 0.38, 4.4, -0.1, 3.4, -0.2, 6, -0.64, -0.28),
    cylPart(0.12, 0.24, 3.4, 2.2, 6.2, 0.9, 5, 0.2, -0.45),
    cylPart(0.12, 0.24, 3.2, -2.0, 6.4, -0.8, 5, -0.25, 0.42),
  ]);
  const oakFoliage = mergeParts([
    organicCluster(3.6, 0.2, 10.6, -0.1, 1.28, 0.76, 1.18, 107),
    organicCluster(3.1, 3.0, 8.9, 1.2, 1.16, 0.68, 1.05, 109),
    organicCluster(3.0, -2.9, 9.2, -1.0, 1.14, 0.72, 1.12, 113),
    organicCluster(2.8, 1.1, 9.5, 3.0, 1.08, 0.68, 1.15, 127),
    organicCluster(2.8, -1.2, 9.0, -2.9, 1.10, 0.70, 1.08, 131),
    organicCluster(2.5, 0.5, 12.6, -0.4, 1.12, 0.66, 1.05, 137),
    organicCluster(2.2, -1.8, 11.4, 1.7, 1.02, 0.68, 1.0, 139),
    organicCluster(2.0, 2.1, 10.8, -1.9, 0.98, 0.66, 0.96, 149),
  ]);

  // 5. SILVER BIRCH / GOLDEN AUTUMN MAPLE (baseHeightM = 13.5m; scales 9–18.5m)
  const birchTrunk = mergeParts([
    cylPart(0.28, 0.50, 3.4, 0, -0.95, 0, 6),
    cylPart(0.14, 0.26, 7.0, 0.20, 2.2, 0.08, 6, 0.06, -0.16),
    cylPart(0.12, 0.22, 6.4, -0.22, 2.4, -0.10, 6, -0.08, 0.18),
    cylPart(0.08, 0.16, 3.8, 0.48, 5.8, 0.32, 5, 0.36, -0.46),
    cylPart(0.08, 0.15, 3.6, -0.50, 6.0, -0.28, 5, -0.40, 0.44),
  ]);
  const birchFoliage = mergeParts([
    organicCluster(2.6, 0.7, 9.8, 0.3, 1.08, 0.82, 1.04, 151),
    organicCluster(2.5, -1.3, 8.9, -0.7, 1.06, 0.78, 1.0, 157),
    organicCluster(2.3, 1.7, 8.1, -0.9, 1.02, 0.76, 1.02, 163),
    organicCluster(2.2, -0.8, 8.5, 1.5, 0.98, 0.78, 1.0, 167),
    organicCluster(2.0, 0.1, 11.7, 0.1, 0.96, 0.80, 0.96, 173),
  ]);

  return {
    redwood: { trunk: redwoodTrunk, foliage: redwoodFoliage },
    douglas_fir: { trunk: firTrunk, foliage: firFoliage },
    alpine_spruce: { trunk: spruceTrunk, foliage: spruceFoliage },
    broadleaf_oak: { trunk: oakTrunk, foliage: oakFoliage },
    birch_maple: { trunk: birchTrunk, foliage: birchFoliage },
  };
}

/** Builds realistic woodland floor understory archetypes (ferns, mossy boulders, fallen logs, wild shrubs). */
function buildUnderstoryGeometries(): Record<ForestUnderstoryKind, THREE.BufferGeometry> {
  // 1. Lush Pacific sword-fern / bracken rosette (9 broad overarching fronds rooted cleanly into slopes)
  const fernParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.14;
    const isInner = i % 3 === 0;
    const blade = new THREE.ConeGeometry(isInner ? 0.36 : 0.48, isInner ? 1.85 : 2.35, 4, 1);
    blade.scale(1.0, 1.0, 0.22);
    blade.translate(0, isInner ? 0.85 : 1.05, 0);
    blade.rotateX(isInner ? 0.46 : 0.74 + (i % 2) * 0.12);
    blade.rotateY(a);
    blade.translate(Math.sin(a) * 0.18, -0.22, Math.cos(a) * 0.18);
    fernParts.push(blade);
  }
  const fernGeo = mergeParts(fernParts);

  // 2. Weathered angular mossy granite forest boulder (sunk deep into soil so zero floating on slopes!)
  const boulder = new THREE.IcosahedronGeometry(1.38, 1);
  const bp = boulder.getAttribute('position');
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const n = 0.82 + 0.28 * Math.sin(x * 2.6 + z * 2.1) * Math.cos(y * 2.3 - x);
    bp.setXYZ(i, x * 1.28 * n, Math.max(-0.75, y * 0.78 * n) + 0.32, z * 1.08 * n);
  }
  boulder.computeVertexNormals();
  const boulderGeo = normGeo(boulder);

  // 3. Fallen mossy decomposing nurse log resting across the woodland floor + broken branch stub
  const logMain = new THREE.CylinderGeometry(0.36, 0.50, 5.8, 7, 1);
  logMain.rotateZ(Math.PI / 2);
  logMain.translate(0, 0.28, 0);
  const logStub = new THREE.CylinderGeometry(0.09, 0.18, 1.35, 5, 1);
  logStub.rotateZ(-0.55);
  logStub.rotateY(0.4);
  logStub.translate(0.95, 0.62, 0.22);
  const logGeo = mergeParts([logMain, logStub]);

  // 4. Lush irregular woodland huckleberry / salal understory shrub
  const shrubGeo = mergeParts([
    organicCluster(1.18, 0, 0.82, 0, 1.26, 0.82, 1.18, 211),
    organicCluster(0.92, 0.84, 0.64, 0.46, 1.12, 0.76, 1.06, 223),
    organicCluster(0.86, -0.78, 0.66, -0.52, 1.08, 0.78, 1.08, 227),
  ]);

  return {
    fern_cluster: fernGeo,
    mossy_boulder: boulderGeo,
    fallen_log: logGeo,
    woodland_shrub: shrubGeo,
  };
}

export interface CrestForestBuildResult {
  group: THREE.Group;
  treeCount: number;
  understoryCount: number;
  speciesCounts: Record<CrestTreeSpecies, number>;
}

/**
 * Generates and mounts dense, to-scale multi-species crest forests + woodland floor understory
 * using textured furrowed bark & organic needle/leaf InstancedMeshes, and registers mature trunk colliders.
 */
export function buildCrestForests(
  world: World,
  isClearSpot?: (x: number, z: number) => boolean,
): CrestForestBuildResult {
  const placements = generateCrestTreePlacements(isClearSpot);
  const understoryPlacements = generateForestUnderstoryPlacements(placements);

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
  const understoryGeos = buildUnderstoryGeometries();
  const group = new THREE.Group();
  group.name = 'crest_forests';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Tactile procedural bark & foliage textures (zero flat smooth plastic trees!)
  const barkTex = makeForestBark(612);
  const folTex = makeForestFoliage(619);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkTex.map,
    bumpMap: barkTex.bump,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: folTex.map,
    bumpMap: folTex.bump,
    bumpScale: 0.12,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkTex.map,
    bumpMap: barkTex.bump,
    bumpScale: 0.16,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.14,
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

  // Mount instanced woodland understory (ferns, mossy boulders, fallen mossy logs & woodland shrubs)
  const byUnderstory: Record<ForestUnderstoryKind, ForestUnderstoryPlacement[]> = {
    fern_cluster: [],
    mossy_boulder: [],
    fallen_log: [],
    woodland_shrub: [],
  };
  for (const u of understoryPlacements) {
    byUnderstory[u.kind].push(u);
  }
  const uMatMap: Record<ForestUnderstoryKind, THREE.MeshStandardMaterial> = {
    fern_cluster: foliageMat,
    woodland_shrub: foliageMat,
    mossy_boulder: boulderMat,
    fallen_log: trunkMat,
  };
  for (const kind of ['fern_cluster', 'mossy_boulder', 'fallen_log', 'woodland_shrub'] as ForestUnderstoryKind[]) {
    const list = byUnderstory[kind];
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(understoryGeos[kind], uMatMap[kind], list.length);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      dummy.position.set(u.x, u.y, u.z);
      dummy.rotation.set(u.tiltX, u.yaw, u.tiltZ);
      dummy.scale.set(u.scaleXZ, u.scaleY, u.scaleXZ);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.setHex(u.colorHex);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  return {
    group,
    treeCount: placements.length,
    understoryCount: understoryPlacements.length,
    speciesCounts: {
      redwood: bySpecies.redwood.length,
      douglas_fir: bySpecies.douglas_fir.length,
      alpine_spruce: bySpecies.alpine_spruce.length,
      broadleaf_oak: bySpecies.broadleaf_oak.length,
      birch_maple: bySpecies.birch_maple.length,
    },
  };
}
