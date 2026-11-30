// Generates handcrafted glTF 2.0 binary (.glb) 3D models into public/models/ for SAN NOVA.
// Models match the San Nova / Leonida aesthetic with sculpted high-detail geometry & PBR materials.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';

interface PrimitiveData {
  geo: THREE.BufferGeometry;
  materialIndex: number;
}

interface NodeDef {
  name: string;
  primitives: PrimitiveData[];
  translation?: [number, number, number];
}

interface MatSpec {
  name: string;
  baseColorFactor: [number, number, number, number];
  metallicFactor: number;
  roughnessFactor: number;
  emissiveFactor?: [number, number, number];
  alphaMode?: 'OPAQUE' | 'BLEND';
  doubleSided?: boolean;
}

/** Converts a BufferGeometry to non-indexed Float32 POSITION + NORMAL + optional UV buffers. */
function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/** Merges multiple geometries with POSITION + NORMAL + TEXCOORD_0 into one BufferGeometry. */
function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map(normalizeGeo);
  let totalVerts = 0;
  for (const g of norm) totalVerts += g.attributes.position.count;
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let off = 0;
  let uvOff = 0;
  for (const g of norm) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      pos[off] = px;
      pos[off + 1] = py;
      pos[off + 2] = pz;
      nrm[off] = nx;
      nrm[off + 1] = ny;
      nrm[off + 2] = nz;
      if (u) {
        uv[uvOff] = u.getX(i);
        uv[uvOff + 1] = u.getY(i);
      } else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        if (ay >= ax && ay >= az) {
          uv[uvOff] = px * 0.5 + 0.5;
          uv[uvOff + 1] = pz * 0.5 + 0.5;
        } else if (ax >= az) {
          uv[uvOff] = pz * 0.5 + 0.5;
          uv[uvOff + 1] = py * 0.5 + 0.5;
        } else {
          uv[uvOff] = px * 0.5 + 0.5;
          uv[uvOff + 1] = py * 0.5 + 0.5;
        }
      }
      off += 3;
      uvOff += 2;
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

function tx(
  geo: THREE.BufferGeometry,
  x = 0, y = 0, z = 0,
  rx = 0, ry = 0, rz = 0,
  sx = 1, sy = 1, sz = 1,
): THREE.BufferGeometry {
  const g = normalizeGeo(geo);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  g.applyMatrix4(m);
  return g;
}

function extrudeProfile(
  pts: [number, number][],
  depth: number,
  bevelSize = 0.04,
  bevelThickness = 0.04,
  bevelSegments = 2,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return normalizeGeo(g);
}

function latheProfile(pts: [number, number][], segs = 16): THREE.BufferGeometry {
  const v = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
  const g = new THREE.LatheGeometry(v, segs);
  g.computeVertexNormals();
  return normalizeGeo(g);
}

/** Writes a spec-compliant glTF 2.0 binary (.glb) buffer from NodeDefs and MatSpecs. */
function encodeGLB(nodes: NodeDef[], materials: MatSpec[]): Buffer {
  const chunks: Buffer[] = [];
  const bufferViews: any[] = [];
  const accessors: any[] = [];
  const meshes: any[] = [];
  const gltfNodes: any[] = [];
  let byteOffset = 0;

  const pushTypedArray = (arr: Float32Array, target: number) => {
    const raw = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (raw.length % 4)) % 4;
    const buf = pad > 0 ? Buffer.concat([raw, Buffer.alloc(pad)]) : raw;
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
      target,
    });
    chunks.push(buf);
    byteOffset += buf.length;
    return viewIndex;
  };

  for (const node of nodes) {
    const meshPrimitives: any[] = [];
    for (const prim of node.primitives) {
      const g = normalizeGeo(prim.geo);
      const posAttr = g.attributes.position as THREE.BufferAttribute;
      const nrmAttr = g.attributes.normal as THREE.BufferAttribute;
      const posArr = new Float32Array(posAttr.array);
      const nrmArr = new Float32Array(nrmAttr.array);

      const minP = [Infinity, Infinity, Infinity];
      const maxP = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < posArr.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v = posArr[i + k];
          if (v < minP[k]) minP[k] = v;
          if (v > maxP[k]) maxP[k] = v;
        }
      }

      const posView = pushTypedArray(posArr, 34962);
      const posAcc = accessors.length;
      accessors.push({
        bufferView: posView,
        componentType: 5126,
        count: posAttr.count,
        type: 'VEC3',
        min: minP,
        max: maxP,
      });

      const nrmView = pushTypedArray(nrmArr, 34962);
      const nrmAcc = accessors.length;
      accessors.push({
        bufferView: nrmView,
        componentType: 5126,
        count: nrmAttr.count,
        type: 'VEC3',
      });

      const attributes: Record<string, number> = {
        POSITION: posAcc,
        NORMAL: nrmAcc,
      };
      const uvAttr = g.attributes.uv as THREE.BufferAttribute | undefined;
      if (uvAttr) {
        const uvArr = new Float32Array(uvAttr.array);
        const uvView = pushTypedArray(uvArr, 34962);
        const uvAcc = accessors.length;
        accessors.push({
          bufferView: uvView,
          componentType: 5126,
          count: uvAttr.count,
          type: 'VEC2',
        });
        attributes.TEXCOORD_0 = uvAcc;
      }

      meshPrimitives.push({
        attributes,
        material: prim.materialIndex,
        mode: 4,
      });
      g.dispose();
    }

    const meshIndex = meshes.length;
    meshes.push({ name: `${node.name}_mesh`, primitives: meshPrimitives });
    const gNode: any = { name: node.name, mesh: meshIndex };
    if (node.translation) gNode.translation = node.translation;
    gltfNodes.push(gNode);
  }

  const binBuffer = Buffer.concat(chunks);
  const gltfMats = materials.map((m) => {
    const out: any = {
      name: m.name,
      pbrMetallicRoughness: {
        baseColorFactor: m.baseColorFactor,
        metallicFactor: m.metallicFactor,
        roughnessFactor: m.roughnessFactor,
      },
    };
    if (m.emissiveFactor) out.emissiveFactor = m.emissiveFactor;
    if (m.alphaMode && m.alphaMode !== 'OPAQUE') out.alphaMode = m.alphaMode;
    if (m.doubleSided) out.doubleSided = true;
    return out;
  });

  const jsonObj = {
    asset: { version: '2.0', generator: 'SanNova-GLB-Handcrafted-v2' },
    scene: 0,
    scenes: [{ nodes: gltfNodes.map((_, i) => i) }],
    nodes: gltfNodes,
    meshes,
    materials: gltfMats,
    bufferViews,
    accessors,
    buffers: [{ byteLength: binBuffer.length }],
  };

  let jsonStr = JSON.stringify(jsonObj);
  while (Buffer.byteLength(jsonStr, 'utf8') % 4 !== 0) jsonStr += ' ';
  const jsonBuf = Buffer.from(jsonStr, 'utf8');

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuffer]);
}

function hexToRgba(hex: number, a = 1): [number, number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b, a];
}

// ========================================================================= HANDCRAFTED CAR MODELS
const CAR_MATS: MatSpec[] = [
  { name: 'paint', baseColorFactor: hexToRgba(0xd92638), metallicFactor: 0.48, roughnessFactor: 0.14 },
  { name: 'paint_secondary', baseColorFactor: hexToRgba(0x161920), metallicFactor: 0.35, roughnessFactor: 0.24 },
  { name: 'glass', baseColorFactor: hexToRgba(0x0f1a24, 0.72), metallicFactor: 0.18, roughnessFactor: 0.05, alphaMode: 'BLEND' },
  { name: 'chrome', baseColorFactor: hexToRgba(0xebf0f6), metallicFactor: 0.94, roughnessFactor: 0.12 },
  { name: 'trim', baseColorFactor: hexToRgba(0x16191e), metallicFactor: 0.18, roughnessFactor: 0.68 },
  { name: 'interior', baseColorFactor: hexToRgba(0x282321), metallicFactor: 0.06, roughnessFactor: 0.84 },
  { name: 'headlight', baseColorFactor: hexToRgba(0xfff9ea), metallicFactor: 0.1, roughnessFactor: 0.08, emissiveFactor: [0.9, 0.86, 0.76] },
  { name: 'taillight', baseColorFactor: hexToRgba(0xe21818), metallicFactor: 0.12, roughnessFactor: 0.1, emissiveFactor: [0.9, 0.07, 0.06] },
  { name: 'siren_red', baseColorFactor: hexToRgba(0xff1e24), metallicFactor: 0.1, roughnessFactor: 0.1, emissiveFactor: [0.96, 0.08, 0.08] },
  { name: 'siren_blue', baseColorFactor: hexToRgba(0x1e6cff), metallicFactor: 0.1, roughnessFactor: 0.1, emissiveFactor: [0.08, 0.36, 0.98] },
  { name: 'carbon', baseColorFactor: hexToRgba(0x1b1f26), metallicFactor: 0.28, roughnessFactor: 0.32 },
  { name: 'caliper_red', baseColorFactor: hexToRgba(0xd62424), metallicFactor: 0.32, roughnessFactor: 0.28 },
];

function buildCarGlb(kind: 'sports' | 'hyper' | 'sedan' | 'suv' | 'police' | 'van'): Buffer {
  const paintGeos: THREE.BufferGeometry[] = [];
  const secGeos: THREE.BufferGeometry[] = [];
  const glassGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const trimGeos: THREE.BufferGeometry[] = [];
  const intGeos: THREE.BufferGeometry[] = [];
  const headGeos: THREE.BufferGeometry[] = [];
  const tailGeos: THREE.BufferGeometry[] = [];
  const sirenR: THREE.BufferGeometry[] = [];
  const sirenB: THREE.BufferGeometry[] = [];
  const carbonGeos: THREE.BufferGeometry[] = [];

  const isHyper = kind === 'hyper';
  const isSports = kind === 'sports' || isHyper;
  const isSuv = kind === 'suv';
  const isVan = kind === 'van';
  const isPolice = kind === 'police';
  const W = isHyper ? 2.12 : isSports ? 2.04 : isVan ? 2.14 : isSuv ? 2.12 : 1.96;
  const L = isHyper ? 4.56 : isSports ? 4.46 : isVan ? 5.05 : isSuv ? 4.8 : isPolice ? 4.74 : 4.58;
  const halfL = L / 2;
  const halfW = W / 2;

  const sillY = isSuv || isVan ? 0.42 : isHyper ? 0.21 : isSports ? 0.24 : 0.32;
  const beltY = isVan ? 1.18 : isSuv ? 1.06 : isHyper ? 0.80 : isSports ? 0.84 : 0.92;
  const roofY = isVan ? 2.04 : isSuv ? 1.76 : isHyper ? 1.18 : isSports ? 1.24 : 1.44;
  const hoodY = isVan ? 1.12 : isSuv ? 1.04 : isHyper ? 0.66 : isSports ? 0.72 : 0.86;
  const noseY = isVan ? 0.78 : isSuv ? 0.72 : isHyper ? 0.38 : isSports ? 0.42 : 0.56;

  // 1. Sculpted multi-point lower body silhouette with high-smoothness bevel (+X in 2D shape maps to +Z front)
  const bodyPts: [number, number][] = isSports
    ? [
        [-halfL + 0.06, sillY + 0.07],
        [-halfL + 0.01, beltY + 0.04],
        [-halfL + 0.44, beltY + 0.07],
        [halfL - 1.34, beltY + 0.01],
        [halfL - 0.56, hoodY + 0.045],
        [halfL - 0.05, noseY + 0.04],
        [halfL, sillY + 0.045],
        [halfL - 0.14, sillY],
        [-halfL + 0.14, sillY],
      ]
    : isVan
    ? [
        [-halfL + 0.03, sillY + 0.05],
        [-halfL + 0.01, beltY + 0.04],
        [halfL - 0.90, beltY + 0.045],
        [halfL - 0.14, hoodY - 0.035],
        [halfL, noseY + 0.06],
        [halfL - 0.02, sillY + 0.05],
        [halfL - 0.12, sillY],
        [-halfL + 0.12, sillY],
      ]
    : isSuv
    ? [
        [-halfL + 0.04, sillY + 0.06],
        [-halfL + 0.01, beltY + 0.06],
        [halfL - 1.36, beltY + 0.04],
        [halfL - 0.12, hoodY],
        [halfL, noseY + 0.08],
        [halfL - 0.02, sillY + 0.06],
        [halfL - 0.12, sillY],
        [-halfL + 0.12, sillY],
      ]
    : [
        [-halfL + 0.05, sillY + 0.06],
        [-halfL + 0.01, beltY + 0.04],
        [-halfL + 0.62, beltY + 0.055],
        [halfL - 1.36, beltY + 0.015],
        [halfL - 0.16, hoodY - 0.02],
        [halfL, noseY + 0.045],
        [halfL - 0.04, sillY + 0.04],
        [halfL - 0.12, sillY],
        [-halfL + 0.12, sillY],
      ];
  paintGeos.push(extrudeProfile(bodyPts, W - 0.18, 0.06, 0.06, 4));

  // 2. Sculpted upper fenders, flush wheel-arch trim aligned to exact vehicles.ts wheelbases, chrome beltline & recessed door seams
  const frontWheelZ = isSports ? 1.45 : isVan ? 2.08 : isSuv ? 1.55 : isPolice ? 1.52 : 1.50;
  const rearWheelZ = isSports ? -1.25 : isVan ? -1.04 : isSuv ? -1.35 : isPolice ? -1.32 : -1.30;
  for (const s of [-1, 1]) {
    // Upper shoulder character crease + lower rocker contour firmly embedded into flanks
    paintGeos.push(tx(new THREE.BoxGeometry(0.11, 0.15, L * 0.78), s * (halfW - 0.08), beltY - 0.09, 0, 0, 0, s * -0.11));
    paintGeos.push(tx(new THREE.BoxGeometry(0.08, 0.11, L * 0.56), s * (halfW - 0.06), sillY + 0.15, 0.06, 0, 0, s * 0.08));
    // Chrome window beltline moulding flush along sill of glasshouse
    chromeGeos.push(tx(new THREE.BoxGeometry(0.024, 0.024, L * 0.46), s * (halfW - 0.075), beltY + 0.005, -0.18));
    // Flush sculpted wheel-arch fender flares aligned precisely over real rotating wheels
    for (const wz of [frontWheelZ, rearWheelZ]) {
      const archR = isSuv || isVan ? 0.43 : 0.37;
      const archY = isSuv || isVan ? 0.41 : 0.35;
      const archGeo = new THREE.TorusGeometry(archR, 0.032, 10, 20, Math.PI);
      archGeo.rotateY(Math.PI / 2);
      paintGeos.push(tx(archGeo, s * (halfW - 0.052), archY, wz));
      // Deep inner matte fender liner recessed well behind the real tire (never pokes out as a second wheel)
      trimGeos.push(tx(new THREE.CylinderGeometry(archR - 0.07, archR - 0.07, 0.08, 14), s * (halfW - 0.34), archY, wz, 0, 0, Math.PI / 2));
    }
    // Carbon/trim side skirts cleanly spanning between front and rear wheel arches
    const skirtMidZ = (frontWheelZ + rearWheelZ) * 0.5;
    const skirtLen = Math.max(1.2, (frontWheelZ - rearWheelZ) - (isSuv || isVan ? 0.98 : 0.86));
    carbonGeos.push(tx(new THREE.BoxGeometry(0.15, 0.09, skirtLen), s * (halfW - 0.055), sillY + 0.03, skirtMidZ));
    if (isSports) {
      carbonGeos.push(tx(new THREE.BoxGeometry(0.06, 0.1, 0.28), s * (halfW - 0.03), sillY + 0.06, rearWheelZ + 0.54));
    }
    // Sculpted side mirror firmly anchored via stalk into A-pillar base + reflective mirror glass
    const mirY = beltY + 0.11;
    const mirZ = isSports ? 0.48 : 0.56;
    trimGeos.push(tx(new THREE.BoxGeometry(0.14, 0.042, 0.062), s * (halfW - 0.045), mirY - 0.025, mirZ, 0, 0, s * 0.24));
    paintGeos.push(tx(new THREE.SphereGeometry(0.082, 12, 10), s * (halfW + 0.055), mirY + 0.015, mirZ - 0.01, 0, 0, 0, 1.12, 0.7, 1.32));
    glassGeos.push(tx(new THREE.BoxGeometry(0.11, 0.072, 0.016), s * (halfW + 0.055), mirY + 0.012, mirZ - 0.095));
    // Flush recessed chrome door handles + subtle vertical door panel seam lines
    chromeGeos.push(tx(new THREE.BoxGeometry(0.036, 0.034, 0.165), s * (halfW - 0.005), beltY - 0.1, 0.04));
    trimGeos.push(tx(new THREE.BoxGeometry(0.014, beltY - sillY - 0.08, 0.012), s * (halfW - 0.02), (beltY + sillY) * 0.5, 0.58));
    trimGeos.push(tx(new THREE.BoxGeometry(0.014, beltY - sillY - 0.08, 0.012), s * (halfW - 0.02), (beltY + sillY) * 0.5, -0.32));
    if (!isSports) {
      chromeGeos.push(tx(new THREE.BoxGeometry(0.036, 0.034, 0.165), s * (halfW - 0.005), beltY - 0.1, -0.78));
      trimGeos.push(tx(new THREE.BoxGeometry(0.014, beltY - sillY - 0.08, 0.012), s * (halfW - 0.02), (beltY + sillY) * 0.5, -1.08));
    }
    // Amber/clear front fender side indicator marker
    headGeos.push(tx(new THREE.BoxGeometry(0.02, 0.03, 0.09), s * (halfW - 0.02), noseY + 0.1, halfL - 0.72));
  }

  // 3. Hood power dome, dual heat-extractor vents, wipers, sharkfin antenna & hypercar mid-engine louvers
  if (isHyper) {
    carbonGeos.push(tx(new THREE.BoxGeometry(W * 0.44, 0.045, 0.58), 0, hoodY + 0.025, halfL - 0.84, 0.14, 0, 0));
    for (const s of [-1, 1]) {
      // Sculpted carbon front hood aero strakes + deep side intakes
      carbonGeos.push(tx(new THREE.BoxGeometry(0.04, 0.05, 0.54), s * 0.24, hoodY + 0.04, halfL - 0.84, 0.14, 0, 0));
      carbonGeos.push(tx(new THREE.BoxGeometry(0.18, 0.34, 0.72), s * (halfW - 0.06), beltY - 0.16, -0.58));
      paintGeos.push(tx(new THREE.BoxGeometry(0.09, 0.42, 0.82), s * (halfW - 0.01), beltY - 0.14, -0.62, 0, 0, s * -0.16));
    }
    // Exposed twin-turbo V10 engine block + red valve covers under louvered rear glass deck
    chromeGeos.push(tx(new THREE.BoxGeometry(0.56, 0.18, 0.86), 0, beltY - 0.05, -1.32));
    sirenR.push(tx(new THREE.BoxGeometry(0.14, 0.06, 0.74), -0.22, beltY + 0.03, -1.32));
    sirenR.push(tx(new THREE.BoxGeometry(0.14, 0.06, 0.74), 0.22, beltY + 0.03, -1.32));
    for (let i = 0; i < 5; i++) {
      carbonGeos.push(tx(new THREE.BoxGeometry(0.7, 0.022, 0.075), 0, beltY + 0.075, -0.98 - i * 0.18, -0.22, 0, 0));
    }
  } else if (isSports) {
    paintGeos.push(tx(new THREE.BoxGeometry(W * 0.48, 0.072, 1.08), 0, hoodY + 0.042, halfL - 0.92, 0.1, 0, 0));
    for (const s of [-1, 1]) {
      carbonGeos.push(tx(new THREE.BoxGeometry(0.22, 0.032, 0.32), s * 0.32, hoodY + 0.068, halfL - 0.92, 0.1, 0, 0));
    }
  } else {
    paintGeos.push(tx(new THREE.BoxGeometry(W * 0.56, 0.048, 1.12), 0, hoodY + 0.025, halfL - 0.95, 0.05, 0, 0));
  }

  // Windshield wiper cowl + twin wiper arms + roof sharkfin antenna
  trimGeos.push(tx(new THREE.BoxGeometry(W * 0.78, 0.04, 0.14), 0, beltY + 0.005, isVan ? 1.24 : 0.73));
  trimGeos.push(tx(new THREE.BoxGeometry(0.58, 0.02, 0.026), -0.22, beltY + 0.025, isVan ? 1.25 : 0.74, 0, 0.12, 0));
  trimGeos.push(tx(new THREE.BoxGeometry(0.56, 0.02, 0.026), 0.34, beltY + 0.025, isVan ? 1.22 : 0.72, 0, 0.14, 0));
  if (!isVan && !isPolice) {
    carbonGeos.push(tx(new THREE.BoxGeometry(0.036, 0.072, 0.17), 0, roofY + 0.042, isSports ? -0.78 : -0.82, -0.25, 0, 0));
  }

  // 4. Pinched-in Greenhouse / Cabin + Glass + Pillars + Panoramic Sunroof
  const cabFront = isVan ? 1.28 : isHyper ? 0.78 : isSports ? 0.68 : isSuv ? 0.72 : 0.74;
  const cabRear = isVan ? -halfL + 0.12 : isHyper ? -1.18 : isSports ? -1.35 : isSuv ? -halfL + 0.2 : -1.45;
  const cabTopFront = isVan ? 0.82 : isHyper ? 0.08 : isSports ? 0.02 : isSuv ? 0.2 : 0.14;
  const cabTopRear = isVan ? -halfL + 0.18 : isHyper ? -0.86 : isSports ? -0.95 : isSuv ? -halfL + 0.34 : -0.96;
  const cabW = W * (isVan ? 0.92 : isSuv ? 0.86 : isHyper ? 0.78 : isSports ? 0.8 : 0.82);

  // Dark cabin core glass shell
  const glassPts: [number, number][] = [
    [cabRear, beltY - 0.02],
    [cabTopRear, roofY - 0.04],
    [cabTopFront, roofY - 0.04],
    [cabFront, beltY - 0.02],
  ];
  glassGeos.push(extrudeProfile(glassPts, cabW - 0.12, 0.038, 0.038, 3));

  // Roof cap (painted or black/white police roof) + tinted panoramic glass panel on sedans/SUVs
  const roofTarget = isPolice ? secGeos : paintGeos;
  const roofPts: [number, number][] = [
    [cabTopRear - 0.04, roofY - 0.06],
    [cabTopRear + 0.06, roofY + 0.02],
    [cabTopFront - 0.06, roofY + 0.02],
    [cabTopFront + 0.04, roofY - 0.06],
  ];
  roofTarget.push(extrudeProfile(roofPts, cabW - 0.14, 0.032, 0.032, 3));
  if (!isVan && !isPolice) {
    glassGeos.push(tx(new THREE.BoxGeometry(cabW * 0.64, 0.025, Math.abs(cabTopFront - cabTopRear) * 0.58), 0, roofY + 0.025, (cabTopFront + cabTopRear) * 0.5));
  }

  // A, B, C structural roof pillars (exact Three.js right-handed X-pitch: negative rx leans top toward -Z, positive rx leans top toward +Z)
  const pilTarget = isPolice ? secGeos : paintGeos;
  for (const s of [-1, 1]) {
    const px = s * (cabW / 2 - 0.055);
    const aLen = Math.hypot(cabFront - cabTopFront, roofY - beltY) + 0.02;
    const aAng = -Math.atan2(cabFront - cabTopFront, roofY - beltY);
    pilTarget.push(tx(new THREE.BoxGeometry(0.078, aLen, 0.088), px, (beltY + roofY) * 0.5, (cabFront + cabTopFront) * 0.5, aAng, 0, s * 0.1));
    trimGeos.push(tx(new THREE.BoxGeometry(0.06, roofY - beltY + 0.02, 0.115), px - s * 0.01, (beltY + roofY) * 0.5, -0.22, 0, 0, s * 0.08));
    const cLen = Math.hypot(cabTopRear - cabRear, roofY - beltY) + 0.02;
    const cAng = Math.atan2(cabTopRear - cabRear, roofY - beltY);
    pilTarget.push(tx(new THREE.BoxGeometry(0.088, cLen, 0.17), px, (beltY + roofY) * 0.5, (cabRear + cabTopRear) * 0.5, cAng, 0, s * 0.1));
  }

  // 5. Detailed Cabin Interior: Dashboard, Center Console, Infotainment Screen, Steering Wheel, Rearview Mirror & Bucket Seats
  intGeos.push(tx(new THREE.BoxGeometry(cabW * 0.84, 0.25, 0.46), 0, beltY - 0.06, cabFront - 0.34));
  intGeos.push(tx(new THREE.BoxGeometry(0.24, 0.22, 1.15), 0, beltY - 0.16, -0.18));
  trimGeos.push(tx(new THREE.BoxGeometry(0.24, 0.13, 0.03), 0, beltY + 0.08, cabFront - 0.44, -0.15, 0, 0));
  trimGeos.push(tx(new THREE.TorusGeometry(0.165, 0.024, 8, 18), -cabW * 0.22, beltY + 0.04, cabFront - 0.56, 0.42, 0, 0));
  trimGeos.push(tx(new THREE.CylinderGeometry(0.032, 0.038, 0.26, 8), -cabW * 0.22, beltY + 0.01, cabFront - 0.45, Math.PI / 2 - 0.35, 0, 0));
  // Interior rearview mirror suspended from upper windshield header
  trimGeos.push(tx(new THREE.BoxGeometry(0.18, 0.05, 0.03), 0, roofY - 0.12, cabTopFront + 0.08));
  for (const s of [-1, 1]) {
    intGeos.push(tx(new THREE.BoxGeometry(0.44, 0.56, 0.15), s * cabW * 0.22, beltY + 0.05, -0.22, -0.2, 0, 0));
    intGeos.push(tx(new THREE.BoxGeometry(0.23, 0.17, 0.11), s * cabW * 0.22, beltY + 0.38, -0.28, -0.1, 0, 0));
    if (!isSports) {
      // Rear passenger bench backrests
      intGeos.push(tx(new THREE.BoxGeometry(0.46, 0.52, 0.15), s * cabW * 0.22, beltY + 0.05, -0.96, -0.16, 0, 0));
    }
  }

  // 6. Front Fascia: Chin Splitter, Multi-Bar Honeycomb Grille, Dual Projector Headlights + LED DRL Eyebrows + Lower Fog Lamps
  carbonGeos.push(tx(new THREE.BoxGeometry(W * 0.94, 0.072, 0.28), 0, sillY + 0.02, halfL - 0.05));
  trimGeos.push(tx(new THREE.BoxGeometry(W * 0.56, 0.25, 0.12), 0, noseY - 0.02, halfL - 0.01));
  for (let i = -2; i <= 2; i++) {
    chromeGeos.push(tx(new THREE.BoxGeometry(W * 0.53, 0.018, 0.045), 0, noseY - 0.02 + i * 0.046, halfL + 0.042));
  }
  // Chrome grille surround frame + center crest emblem
  chromeGeos.push(tx(new THREE.BoxGeometry(W * 0.58, 0.026, 0.05), 0, noseY + 0.105, halfL + 0.04));
  chromeGeos.push(tx(new THREE.BoxGeometry(W * 0.58, 0.026, 0.05), 0, noseY - 0.145, halfL + 0.04));
  chromeGeos.push(tx(new THREE.CylinderGeometry(0.058, 0.058, 0.032, 14), 0, noseY + 0.04, halfL + 0.052, Math.PI / 2, 0, 0));
  // Front license plate recess
  trimGeos.push(tx(new THREE.BoxGeometry(0.36, 0.14, 0.03), 0, sillY + 0.12, halfL + 0.035));
  chromeGeos.push(tx(new THREE.BoxGeometry(0.32, 0.11, 0.015), 0, sillY + 0.12, halfL + 0.05));
  // Lower brake ducts + dual projector headlights + LED DRLs + fog lamps
  for (const s of [-1, 1]) {
    trimGeos.push(tx(new THREE.BoxGeometry(0.4, 0.17, 0.1), s * (halfW - 0.33), sillY + 0.15, halfL - 0.02));
    // Lower fog light lens
    headGeos.push(tx(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12), s * (halfW - 0.28), sillY + 0.15, halfL + 0.03, Math.PI / 2, 0, 0));
    // Sculpted dark headlamp housing + dual inner projector bulbs + crisp DRL eyebrow
    trimGeos.push(tx(new THREE.BoxGeometry(0.44, 0.155, 0.16), s * (halfW - 0.32), noseY + 0.11, halfL - 0.06, 0, s * -0.14, 0));
    headGeos.push(tx(new THREE.CylinderGeometry(0.044, 0.044, 0.05, 12), s * (halfW - 0.24), noseY + 0.11, halfL + 0.01, Math.PI / 2, 0, 0));
    headGeos.push(tx(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 12), s * (halfW - 0.38), noseY + 0.11, halfL + 0.025, Math.PI / 2, 0, 0));
    headGeos.push(tx(new THREE.BoxGeometry(0.4, 0.024, 0.05), s * (halfW - 0.32), noseY + 0.168, halfL + 0.01, 0, s * -0.14, 0));
    glassGeos.push(tx(new THREE.BoxGeometry(0.44, 0.15, 0.025), s * (halfW - 0.32), noseY + 0.115, halfL + 0.032, 0, s * -0.14, 0));
  }

  // 7. Rear Fascia: Diffuser Strakes, Quad/Twin Exhausts with dark inner bores, 3D LED Taillights, Reverse Lamps, License Plate
  carbonGeos.push(tx(new THREE.BoxGeometry(W * 0.9, 0.19, 0.18), 0, sillY + 0.09, -halfL));
  for (let i = -2; i <= 2; i++) {
    carbonGeos.push(tx(new THREE.BoxGeometry(0.034, 0.16, 0.14), i * 0.22, sillY + 0.08, -halfL - 0.065));
  }
  const exOffsets = isSports ? [-0.62, -0.46, 0.46, 0.62] : [-0.58, 0.58];
  for (const ex of exOffsets) {
    chromeGeos.push(tx(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 14), ex, sillY + 0.07, -halfL - 0.05, Math.PI / 2, 0, 0));
    trimGeos.push(tx(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10), ex, sillY + 0.07, -halfL - 0.12, Math.PI / 2, 0, 0));
  }
  // Rear license plate + trunk chrome bar
  trimGeos.push(tx(new THREE.BoxGeometry(0.42, 0.17, 0.04), 0, beltY - 0.28, -halfL - 0.01));
  chromeGeos.push(tx(new THREE.BoxGeometry(0.36, 0.12, 0.02), 0, beltY - 0.28, -halfL - 0.03));
  chromeGeos.push(tx(new THREE.BoxGeometry(W * 0.48, 0.022, 0.03), 0, beltY - 0.18, -halfL - 0.02));
  // Rear 3D LED taillights + clear reverse lenses + high-mount 3rd brake light
  for (const s of [-1, 1]) {
    trimGeos.push(tx(new THREE.BoxGeometry(0.5, 0.155, 0.1), s * (halfW - 0.34), beltY - 0.1, -halfL));
    tailGeos.push(tx(new THREE.BoxGeometry(0.46, 0.12, 0.07), s * (halfW - 0.34), beltY - 0.1, -halfL - 0.025));
    headGeos.push(tx(new THREE.BoxGeometry(0.14, 0.036, 0.06), s * (halfW - 0.44), beltY - 0.135, -halfL - 0.03));
  }
  tailGeos.push(tx(new THREE.BoxGeometry(0.42, 0.026, 0.04), 0, roofY - 0.06, cabTopRear - 0.06));
  if (isSports) {
    tailGeos.push(tx(new THREE.BoxGeometry(W * 0.74, 0.04, 0.06), 0, beltY - 0.1, -halfL - 0.028));
    // GT Carbon Rear Wing Spoiler with swan-neck pylons solidly anchored to rear deck
    carbonGeos.push(tx(new THREE.BoxGeometry(W * 0.92, 0.046, 0.28), 0, beltY + 0.28, -halfL + 0.16, 0.12, 0, 0));
    for (const s of [-1, 1]) {
      carbonGeos.push(tx(new THREE.BoxGeometry(0.052, 0.32, 0.16), s * 0.46, beltY + 0.12, -halfL + 0.2));
      carbonGeos.push(tx(new THREE.BoxGeometry(0.034, 0.15, 0.32), s * (W * 0.46), beltY + 0.27, -halfL + 0.16));
    }
  } else if (isVan) {
    for (const s of [-1, 1]) {
      paintGeos.push(tx(new THREE.BoxGeometry(0.12, roofY - beltY + 0.06, 2.85), s * (cabW * 0.48), (beltY + roofY) * 0.5, -0.95));
      trimGeos.push(tx(new THREE.BoxGeometry(0.035, 0.04, 1.45), s * (halfW - 0.005), beltY - 0.12, -0.65));
      chromeGeos.push(tx(new THREE.BoxGeometry(0.05, 0.06, 3.1), s * (cabW * 0.42), roofY + 0.065, -0.65));
      trimGeos.push(tx(new THREE.BoxGeometry(0.07, 0.09, 0.14), s * (cabW * 0.42), roofY + 0.02, 0.55));
      trimGeos.push(tx(new THREE.BoxGeometry(0.07, 0.09, 0.14), s * (cabW * 0.42), roofY + 0.02, -1.45));
    }
    for (const rz of [0.55, -0.45, -1.45]) {
      trimGeos.push(tx(new THREE.BoxGeometry(cabW * 0.86, 0.045, 0.06), 0, roofY + 0.075, rz));
    }
    paintGeos.push(tx(new THREE.BoxGeometry(cabW * 0.92, roofY - beltY, 0.1), 0, (beltY + roofY) * 0.5, -halfL + 0.16));
    trimGeos.push(tx(new THREE.BoxGeometry(0.03, roofY - sillY - 0.12, 0.06), 0, (sillY + roofY) * 0.5, -halfL + 0.06));
    trimGeos.push(tx(new THREE.BoxGeometry(W * 0.92, 0.1, 0.22), 0, sillY + 0.05, -halfL - 0.05));
  } else if (isSuv) {
    for (const s of [-1, 1]) {
      chromeGeos.push(tx(new THREE.BoxGeometry(0.055, 0.06, 2.2), s * (cabW * 0.42), roofY + 0.055, -0.58));
      trimGeos.push(tx(new THREE.BoxGeometry(0.07, 0.09, 0.16), s * (cabW * 0.42), roofY + 0.015, 0.22));
      trimGeos.push(tx(new THREE.BoxGeometry(0.07, 0.09, 0.16), s * (cabW * 0.42), roofY + 0.015, -1.42));
    }
    trimGeos.push(tx(new THREE.BoxGeometry(W * 0.88, 0.08, 0.22), 0, sillY + 0.04, -halfL - 0.06));
  } else if (isPolice) {
    secGeos.push(tx(new THREE.BoxGeometry(W + 0.01, 0.52, 1.56), 0, (sillY + beltY) * 0.5 + 0.02, -0.08));
    trimGeos.push(tx(new THREE.BoxGeometry(0.92, 0.08, 0.1), 0, noseY + 0.08, halfL + 0.14));
    trimGeos.push(tx(new THREE.BoxGeometry(0.92, 0.08, 0.1), 0, sillY + 0.14, halfL + 0.14));
    for (const s of [-1, 1]) {
      trimGeos.push(tx(new THREE.BoxGeometry(0.08, 0.48, 0.16), s * 0.38, noseY - 0.04, halfL + 0.1));
      trimGeos.push(tx(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 10), s * (halfW - 0.05), beltY + 0.16, 0.66, Math.PI / 2, 0, 0));
    }
    trimGeos.push(tx(new THREE.BoxGeometry(1.24, 0.07, 0.24), 0, roofY + 0.035, -0.18));
    sirenR.push(tx(new THREE.BoxGeometry(0.5, 0.09, 0.22), -0.32, roofY + 0.09, -0.18));
    sirenB.push(tx(new THREE.BoxGeometry(0.5, 0.09, 0.22), 0.32, roofY + 0.09, -0.18));
    chromeGeos.push(tx(new THREE.BoxGeometry(0.16, 0.09, 0.22), 0, roofY + 0.09, -0.18));
    trimGeos.push(tx(new THREE.CylinderGeometry(0.008, 0.012, 0.85, 6), 0.48, beltY + 0.4, -halfL + 0.35));
  }

  // Solid underbody chassis floor pan + front/rear suspension subframes so car never looks hollow or floating
  trimGeos.push(tx(new THREE.BoxGeometry(W * 0.88, 0.1, L * 0.92), 0, sillY + 0.02, 0));

  const primitives: PrimitiveData[] = [
    { geo: mergeSimple(paintGeos), materialIndex: 0 },
    { geo: mergeSimple(glassGeos), materialIndex: 2 },
    { geo: mergeSimple(chromeGeos), materialIndex: 3 },
    { geo: mergeSimple(trimGeos), materialIndex: 4 },
    { geo: mergeSimple(intGeos), materialIndex: 5 },
    { geo: mergeSimple(headGeos), materialIndex: 6 },
    { geo: mergeSimple(tailGeos), materialIndex: 7 },
    { geo: mergeSimple(carbonGeos), materialIndex: 10 },
  ];
  if (secGeos.length) primitives.push({ geo: mergeSimple(secGeos), materialIndex: 1 });
  if (sirenR.length) primitives.push({ geo: mergeSimple(sirenR), materialIndex: 8 });
  if (sirenB.length) primitives.push({ geo: mergeSimple(sirenB), materialIndex: 9 });

  return encodeGLB([{ name: `car_${kind}`, primitives }], CAR_MATS);
}

// ========================================================================= HANDCRAFTED CAR WHEEL (Tire + Y-Spoke Alloy + Drilled Brake Rotor + Multi-Piston Caliper)
function buildCarWheelGlb(): Buffer {
  const tireGeos: THREE.BufferGeometry[] = [];
  const alloyGeos: THREE.BufferGeometry[] = [];
  const rotorGeos: THREE.BufferGeometry[] = [];
  const caliperGeos: THREE.BufferGeometry[] = [];

  // Smooth 32-segment lathe-sculpted performance tire with sidewall rim-guard bead
  const tireLathe = latheProfile([
    [0.235, -0.132], [0.265, -0.138], [0.325, -0.136], [0.356, -0.114], [0.366, -0.068],
    [0.366, 0.068], [0.356, 0.114], [0.325, 0.136], [0.265, 0.138], [0.235, 0.132], [0.225, 0.095], [0.225, -0.095],
  ], 32);
  tireGeos.push(tx(tireLathe, 0, 0, 0, 0, 0, Math.PI / 2));

  // 24 staggered shoulder tread blocks flush with circumference
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    tireGeos.push(tx(new THREE.BoxGeometry(0.245, 0.018, 0.042), 0, Math.sin(a) * 0.361, Math.cos(a) * 0.361, a, 0, 0));
  }

  // Deep-dish forged alloy barrel, outer stepped lip & inner flange
  const rimRing = new THREE.TorusGeometry(0.242, 0.02, 12, 28);
  rimRing.rotateY(Math.PI / 2);
  alloyGeos.push(tx(rimRing, 0.115, 0, 0));
  alloyGeos.push(tx(rimRing, -0.115, 0, 0));
  alloyGeos.push(tx(new THREE.CylinderGeometry(0.236, 0.236, 0.225, 28, 1, true), 0, 0, 0, 0, 0, Math.PI / 2));

  // Center hub + center cap + 5 lug nuts + 5 sculpted concave split Y-spokes
  alloyGeos.push(tx(new THREE.CylinderGeometry(0.068, 0.076, 0.145, 16), 0.04, 0, 0, 0, 0, Math.PI / 2));
  caliperGeos.push(tx(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12), 0.112, 0, 0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    // Inner Y stem + split outer V arms seamlessly reaching rim barrel
    const stemR = 0.095;
    alloyGeos.push(tx(new THREE.BoxGeometry(0.032, 0.07, 0.03), 0.088, Math.sin(a) * stemR, Math.cos(a) * stemR, -a + Math.PI / 2, 0, 0));
    for (const spread of [-0.15, 0.15]) {
      const sa = a + spread;
      const midR = 0.168;
      alloyGeos.push(
        tx(
          new THREE.BoxGeometry(0.026, 0.145, 0.024),
          0.094,
          Math.sin(sa) * midR,
          Math.cos(sa) * midR,
          -sa + Math.PI / 2,
          0,
          0,
        ),
      );
    }
    // Lug nut
    alloyGeos.push(tx(new THREE.CylinderGeometry(0.011, 0.011, 0.042, 6), 0.106, Math.sin(a) * 0.044, Math.cos(a) * 0.044, 0, 0, Math.PI / 2));
  }

  // Ventilated brake rotor disc + center hat + multi-piston performance red caliper seated firmly inside barrel
  rotorGeos.push(tx(new THREE.CylinderGeometry(0.188, 0.188, 0.024, 24), -0.018, 0, 0, 0, 0, Math.PI / 2));
  rotorGeos.push(tx(new THREE.CylinderGeometry(0.092, 0.098, 0.052, 16), 0.005, 0, 0, 0, 0, Math.PI / 2));
  caliperGeos.push(tx(new THREE.BoxGeometry(0.072, 0.135, 0.076), -0.012, 0.11, 0.125, -0.65, 0, 0));

  const wheelMats: MatSpec[] = [
    { name: 'tire', baseColorFactor: hexToRgba(0x14161a), metallicFactor: 0.04, roughnessFactor: 0.86 },
    { name: 'alloy', baseColorFactor: hexToRgba(0xdbe2ea), metallicFactor: 0.92, roughnessFactor: 0.16 },
    { name: 'rotor', baseColorFactor: hexToRgba(0x88929e), metallicFactor: 0.88, roughnessFactor: 0.34 },
    { name: 'caliper', baseColorFactor: hexToRgba(0xd91f26), metallicFactor: 0.36, roughnessFactor: 0.24 },
  ];

  return encodeGLB([{
    name: 'car_wheel',
    primitives: [
      { geo: mergeSimple(tireGeos), materialIndex: 0 },
      { geo: mergeSimple(alloyGeos), materialIndex: 1 },
      { geo: mergeSimple(rotorGeos), materialIndex: 2 },
      { geo: mergeSimple(caliperGeos), materialIndex: 3 },
    ],
  }], wheelMats);
}

// ========================================================================= HANDCRAFTED BUILDINGS (With Grounding Plinths)
const BLDG_MATS: MatSpec[] = [
  { name: 'facade', baseColorFactor: hexToRgba(0xf4ebe1), metallicFactor: 0.06, roughnessFactor: 0.72 },
  { name: 'trim', baseColorFactor: hexToRgba(0xd8cfc4), metallicFactor: 0.12, roughnessFactor: 0.56 },
  { name: 'glass', baseColorFactor: hexToRgba(0x2a4f6e, 0.92), metallicFactor: 0.65, roughnessFactor: 0.08 },
  { name: 'accent', baseColorFactor: hexToRgba(0x2ec4b6), metallicFactor: 0.22, roughnessFactor: 0.36 },
  { name: 'neon', baseColorFactor: hexToRgba(0xff4d94), metallicFactor: 0.1, roughnessFactor: 0.2, emissiveFactor: [0.92, 0.24, 0.52] },
  { name: 'dark_metal', baseColorFactor: hexToRgba(0x22262e), metallicFactor: 0.78, roughnessFactor: 0.34 },
];

function buildArtDecoGlb(): Buffer {
  const facade: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];

  // Deep grounding stone plinth extending -0.08 below grade so building NEVER floats on slopes
  trim.push(tx(new THREE.BoxGeometry(1.06, 0.22, 1.06), 0, 0.03, 0));
  // Main stepped Art Deco shell (normalized 1x1x1 box scaled by building W, H, D)
  facade.push(tx(new THREE.BoxGeometry(0.96, 0.86, 0.96), 0, 0.45, 0));
  // Stepped ziggurat crown, rooftop HVAC penthouse & vertical corner fins
  facade.push(tx(new THREE.BoxGeometry(0.76, 0.12, 0.76), 0, 0.92, 0));
  trim.push(tx(new THREE.BoxGeometry(0.48, 0.08, 0.48), 0, 0.985, 0));
  metal.push(tx(new THREE.BoxGeometry(0.18, 0.045, 0.14), 0.22, 0.99, -0.2));
  // Horizontal Art Deco eyebrow sunshades & recessed mullioned glazing on every floor
  for (let i = 1; i <= 4; i++) {
    const y = 0.16 + i * 0.165;
    trim.push(tx(new THREE.BoxGeometry(1.02, 0.024, 1.02), 0, y, 0));
    glass.push(tx(new THREE.BoxGeometry(0.975, 0.074, 0.84), 0, y - 0.05, 0));
    glass.push(tx(new THREE.BoxGeometry(0.84, 0.074, 0.975), 0, y - 0.05, 0));
  }
  // Vertical central ribbed pilasters & corner fluted fins on all 4 facades
  for (const s of [-1, 1]) {
    trim.push(tx(new THREE.BoxGeometry(0.12, 0.9, 0.065), 0, 0.47, s * 0.485));
    trim.push(tx(new THREE.BoxGeometry(0.065, 0.9, 0.12), s * 0.485, 0.47, 0));
    accent.push(tx(new THREE.BoxGeometry(0.042, 0.78, 0.078), 0, 0.49, s * 0.495));
    for (const c of [-1, 1]) {
      trim.push(tx(new THREE.BoxGeometry(0.07, 0.92, 0.07), s * 0.465, 0.46, c * 0.465));
    }
  }
  // Ground-floor pastel storefront canopy, recessed dark glass entry & neon crown strip
  accent.push(tx(new THREE.BoxGeometry(1.04, 0.036, 1.04), 0, 0.16, 0));
  neon.push(tx(new THREE.BoxGeometry(0.78, 0.022, 0.78), 0, 0.9, 0));
  metal.push(tx(new THREE.BoxGeometry(0.28, 0.14, 0.05), 0, 0.07, 0.485));
  glass.push(tx(new THREE.BoxGeometry(0.22, 0.12, 0.055), 0, 0.07, 0.488));

  return encodeGLB([{
    name: 'building_artdeco',
    primitives: [
      { geo: mergeSimple(facade), materialIndex: 0 },
      { geo: mergeSimple(trim), materialIndex: 1 },
      { geo: mergeSimple(glass), materialIndex: 2 },
      { geo: mergeSimple(accent), materialIndex: 3 },
      { geo: mergeSimple(neon), materialIndex: 4 },
      { geo: mergeSimple(metal), materialIndex: 5 },
    ],
  }], BLDG_MATS);
}

function buildTowerGlb(): Buffer {
  const facade: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];

  // Deep granite podium base extending below grade so skyscraper never floats
  trim.push(tx(new THREE.BoxGeometry(1.05, 0.22, 1.05), 0, 0.03, 0));
  // Glass curtain-wall shaft with mid-tower setback terrace
  glass.push(tx(new THREE.BoxGeometry(0.94, 0.84, 0.94), 0, 0.51, 0));
  // Architectural exoskeleton corner columns + recessed spandrel floor slabs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      facade.push(tx(new THREE.BoxGeometry(0.115, 0.92, 0.115), sx * 0.455, 0.47, sz * 0.455));
    }
  }
  for (let i = 0; i < 7; i++) {
    const y = 0.15 + i * 0.122;
    metal.push(tx(new THREE.BoxGeometry(0.97, 0.024, 0.97), 0, y, 0));
  }
  for (const x of [-0.26, -0.09, 0.09, 0.26]) {
    metal.push(tx(new THREE.BoxGeometry(0.018, 0.84, 0.962), x, 0.51, 0));
    metal.push(tx(new THREE.BoxGeometry(0.962, 0.84, 0.018), 0, 0.51, x));
  }
  // Mechanical crown, rooftop helipad ring & tapered telecommunications spire
  facade.push(tx(new THREE.BoxGeometry(0.68, 0.095, 0.68), 0, 0.96, 0));
  metal.push(tx(new THREE.CylinderGeometry(0.24, 0.24, 0.016, 16), 0, 1.01, 0));
  neon.push(tx(new THREE.BoxGeometry(0.965, 0.018, 0.965), 0, 0.925, 0));
  accent.push(tx(new THREE.CylinderGeometry(0.01, 0.028, 0.18, 10), 0, 1.09, 0));

  return encodeGLB([{
    name: 'building_tower',
    primitives: [
      { geo: mergeSimple(facade), materialIndex: 0 },
      { geo: mergeSimple(trim), materialIndex: 1 },
      { geo: mergeSimple(glass), materialIndex: 2 },
      { geo: mergeSimple(accent), materialIndex: 3 },
      { geo: mergeSimple(neon), materialIndex: 4 },
      { geo: mergeSimple(metal), materialIndex: 5 },
    ],
  }], BLDG_MATS);
}

function buildHavanaGlb(): Buffer {
  const facade: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];

  // Deep stucco grounding plinth extending below grade & main colonial block
  trim.push(tx(new THREE.BoxGeometry(1.04, 0.2, 1.04), 0, 0.02, 0));
  facade.push(tx(new THREE.BoxGeometry(0.96, 0.85, 0.96), 0, 0.455, 0));
  // Layered terracotta-tile cornice roof & parapet overhang
  accent.push(tx(new THREE.BoxGeometry(1.05, 0.075, 1.05), 0, 0.91, 0));
  accent.push(tx(new THREE.BoxGeometry(0.86, 0.072, 0.86), 0, 0.97, 0));
  // Wrought-iron Juliette balconies + arched shuttered windows
  for (let f = 0; f < 3; f++) {
    const y = 0.25 + f * 0.22;
    for (const bx of [-0.26, 0, 0.26]) {
      glass.push(tx(new THREE.BoxGeometry(0.14, 0.145, 0.975), bx, y + 0.03, 0));
      glass.push(tx(new THREE.BoxGeometry(0.975, 0.145, 0.14), 0, y + 0.03, bx));
      trim.push(tx(new THREE.BoxGeometry(0.19, 0.026, 1.03), bx, y - 0.045, 0));
      metal.push(tx(new THREE.BoxGeometry(0.19, 0.056, 0.024), bx, y - 0.01, 0.515));
      metal.push(tx(new THREE.BoxGeometry(0.19, 0.056, 0.024), bx, y - 0.01, -0.515));
    }
  }

  return encodeGLB([{
    name: 'building_havana',
    primitives: [
      { geo: mergeSimple(facade), materialIndex: 0 },
      { geo: mergeSimple(trim), materialIndex: 1 },
      { geo: mergeSimple(glass), materialIndex: 2 },
      { geo: mergeSimple(accent), materialIndex: 3 },
      { geo: mergeSimple(metal), materialIndex: 5 },
    ],
  }], BLDG_MATS);
}

function buildWynwoodGlb(): Buffer {
  const facade: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];

  // Deep concrete warehouse plinth extending below grade + brick/stucco loft body
  trim.push(tx(new THREE.BoxGeometry(1.05, 0.2, 1.05), 0, 0.02, 0));
  facade.push(tx(new THREE.BoxGeometry(0.96, 0.8, 0.96), 0, 0.43, 0));
  // Industrial sawtooth skylight roof bays
  for (const sx of [-0.28, 0.06, 0.36]) {
    trim.push(tx(new THREE.BoxGeometry(0.24, 0.11, 0.92), sx, 0.87, 0, 0, 0, -0.32));
    glass.push(tx(new THREE.BoxGeometry(0.06, 0.1, 0.88), sx - 0.11, 0.87, 0));
  }
  // Steel structural pilasters & industrial mullioned loft windows
  for (const x of [-0.46, -0.15, 0.15, 0.46]) {
    metal.push(tx(new THREE.BoxGeometry(0.045, 0.84, 0.99), x, 0.44, 0));
  }
  glass.push(tx(new THREE.BoxGeometry(0.84, 0.18, 0.975), 0, 0.62, 0));
  glass.push(tx(new THREE.BoxGeometry(0.975, 0.18, 0.84), 0, 0.62, 0));
  // Gallery mural accent band + loading bay canopy + rooftop neon art sign
  accent.push(tx(new THREE.BoxGeometry(0.985, 0.18, 0.985), 0, 0.32, 0));
  metal.push(tx(new THREE.BoxGeometry(0.55, 0.032, 0.18), 0, 0.19, 0.52));
  neon.push(tx(new THREE.BoxGeometry(0.52, 0.035, 0.04), 0, 0.84, 0.485));

  return encodeGLB([{
    name: 'building_wynwood',
    primitives: [
      { geo: mergeSimple(facade), materialIndex: 0 },
      { geo: mergeSimple(trim), materialIndex: 1 },
      { geo: mergeSimple(glass), materialIndex: 2 },
      { geo: mergeSimple(accent), materialIndex: 3 },
      { geo: mergeSimple(neon), materialIndex: 4 },
      { geo: mergeSimple(metal), materialIndex: 5 },
    ],
  }], BLDG_MATS);
}

function buildBankGlb(): Buffer {
  const bankMats: MatSpec[] = [
    { name: 'marble', baseColorFactor: hexToRgba(0xf0ece2), metallicFactor: 0.06, roughnessFactor: 0.44 },
    { name: 'limestone', baseColorFactor: hexToRgba(0xd9d2c5), metallicFactor: 0.05, roughnessFactor: 0.62 },
    { name: 'glass', baseColorFactor: hexToRgba(0x16384d, 0.92), metallicFactor: 0.72, roughnessFactor: 0.08 },
    { name: 'gold_bronze', baseColorFactor: hexToRgba(0xd6a648), metallicFactor: 0.88, roughnessFactor: 0.22 },
    { name: 'emerald_neon', baseColorFactor: hexToRgba(0x10b981), metallicFactor: 0.12, roughnessFactor: 0.2, emissiveFactor: [0.08, 0.85, 0.52] },
    { name: 'dark_steel', baseColorFactor: hexToRgba(0x1d232b), metallicFactor: 0.8, roughnessFactor: 0.32 },
  ];
  const marble: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const bronze: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];

  // Monumental 3-tier marble plinth extending below grade & front grand steps
  stone.push(tx(new THREE.BoxGeometry(1.08, 0.2, 1.08), 0, 0.02, 0));
  stone.push(tx(new THREE.BoxGeometry(0.98, 0.065, 1.12), 0, 0.07, 0.04));
  // Main classical bank vault hall
  marble.push(tx(new THREE.BoxGeometry(0.92, 0.68, 0.82), 0, 0.45, -0.05));
  // 6 fluted classical front portico columns with plinth & capital
  for (let i = 0; i < 6; i++) {
    const cx = -0.38 + (i / 5) * 0.76;
    marble.push(tx(new THREE.CylinderGeometry(0.032, 0.038, 0.64, 14), cx, 0.42, 0.44));
    stone.push(tx(new THREE.BoxGeometry(0.09, 0.055, 0.09), cx, 0.12, 0.44));
    bronze.push(tx(new THREE.BoxGeometry(0.095, 0.048, 0.095), cx, 0.74, 0.44));
  }
  // Entablature cornice + triangular classical pediment roof
  stone.push(tx(new THREE.BoxGeometry(1.02, 0.08, 1.02), 0, 0.81, 0.02));
  const pedPts: [number, number][] = [[-0.5, 0], [0.5, 0], [0, 0.17]];
  const ped = extrudeProfile(pedPts, 0.96, 0.015, 0.015, 1);
  ped.rotateY(-Math.PI / 2);
  marble.push(tx(ped, 0, 0.85, 0.02));
  // Bronze dome cupola + illuminated emerald NovaBank fascia strip
  bronze.push(tx(new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.92, -0.06));
  neon.push(tx(new THREE.BoxGeometry(0.76, 0.03, 0.04), 0, 0.81, 0.53));
  // Grand bronze arched entrance + tall security glass bays
  bronze.push(tx(new THREE.BoxGeometry(0.26, 0.36, 0.08), 0, 0.28, 0.37));
  steel.push(tx(new THREE.BoxGeometry(0.2, 0.32, 0.09), 0, 0.27, 0.375));
  for (const sx of [-0.3, 0.3]) {
    glass.push(tx(new THREE.BoxGeometry(0.16, 0.42, 0.04), sx, 0.44, 0.37));
  }
  for (const sz of [-0.24, 0.02, 0.22]) {
    glass.push(tx(new THREE.BoxGeometry(0.94, 0.38, 0.14), 0, 0.45, sz));
  }

  return encodeGLB([{
    name: 'building_bank',
    primitives: [
      { geo: mergeSimple(marble), materialIndex: 0 },
      { geo: mergeSimple(stone), materialIndex: 1 },
      { geo: mergeSimple(glass), materialIndex: 2 },
      { geo: mergeSimple(bronze), materialIndex: 3 },
      { geo: mergeSimple(neon), materialIndex: 4 },
      { geo: mergeSimple(steel), materialIndex: 5 },
    ],
  }], bankMats);
}

// ========================================================================= HANDCRAFTED ANATOMICAL 7.5-HEAD HUMAN PARTS (Seamless Joints!)
function buildHumanBaseGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'primary', baseColorFactor: hexToRgba(0xd8d8d8), metallicFactor: 0.04, roughnessFactor: 0.72 },
    { name: 'secondary', baseColorFactor: hexToRgba(0x262930), metallicFactor: 0.25, roughnessFactor: 0.45 },
  ];

  // 1. TorsoMesh: refined 7.5-head anatomical torso with realistic pectoral/ribcage taper, waist drape & trapezius slope
  const torsoMain = latheProfile([
    [0.01, -0.092], [0.136, -0.082], [0.142, 0.005], [0.134, 0.12],
    [0.144, 0.22], [0.162, 0.32], [0.172, 0.398], [0.156, 0.458],
    [0.116, 0.492], [0.074, 0.514], [0.052, 0.528], [0.01, 0.532],
  ], 24);
  const torsoScaled = tx(torsoMain, 0, 0, 0, 0, 0, 0, 1.03, 1.0, 0.72);
  const chestDetail = [
    torsoScaled,
    // Subtle collar rim & pectoral contour
    tx(new THREE.TorusGeometry(0.060, 0.011, 10, 18), 0, 0.502, 0.004, Math.PI / 2, 0, 0),
    tx(new THREE.SphereGeometry(0.052, 12, 10), 0.052, 0.365, 0.068, 0, 0, 0, 1.1, 0.9, 0.48),
    tx(new THREE.SphereGeometry(0.052, 12, 10), -0.052, 0.365, 0.068, 0, 0, 0, 1.1, 0.9, 0.48),
  ];
  const torsoBelt = [
    tx(new THREE.CylinderGeometry(0.134, 0.138, 0.034, 22), 0, -0.042, 0, 0, 0, 0, 1.02, 1.0, 0.73),
    tx(new THREE.BoxGeometry(0.044, 0.028, 0.018), 0, -0.042, 0.104),
  ];

  // 2. PelvisMesh: sculpted hip basin extending seamlessly into torso & thigh roots
  const pelvis = tx(
    latheProfile([
      [0.01, -0.125], [0.112, -0.11], [0.140, -0.04], [0.140, 0.03], [0.128, 0.078], [0.01, 0.084],
    ], 20),
    0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.74,
  );

  // 3. UpperArmMesh: smooth tailored sleeve/deltoid -> bicep/tricep -> seamless elbow (pivot at shoulder y=0, goes to -0.31)
  const upperArm = latheProfile([
    [0.01, 0.052], [0.049, 0.036], [0.052, -0.018], [0.048, -0.095],
    [0.047, -0.17], [0.043, -0.25], [0.040, -0.298], [0.035, -0.322], [0.01, -0.330],
  ], 16);

  // 4. ForeArmMesh: seamless elbow overlap -> forearm taper -> slender wrist (pivot at elbow y=0, goes to -0.265)
  const foreArm = latheProfile([
    [0.01, 0.038], [0.039, 0.022], [0.042, -0.045], [0.038, -0.12],
    [0.032, -0.195], [0.028, -0.255], [0.024, -0.272], [0.01, -0.278],
  ], 16);

  // 5. HandMesh: anatomical palm + metacarpal ridge + articulated 5-finger silhouette
  const handGeos = [
    tx(new THREE.SphereGeometry(0.034, 12, 10), 0, -0.018, 0.006, 0, 0, 0, 0.9, 1.24, 0.66),
    tx(new THREE.CapsuleGeometry(0.010, 0.038, 5, 8), -0.019, -0.064, 0.014, 0.22, 0, 0),
    tx(new THREE.CapsuleGeometry(0.010, 0.042, 5, 8), -0.006, -0.068, 0.015, 0.24, 0, 0),
    tx(new THREE.CapsuleGeometry(0.010, 0.040, 5, 8), 0.007, -0.066, 0.014, 0.22, 0, 0),
    tx(new THREE.CapsuleGeometry(0.009, 0.032, 5, 8), 0.020, -0.058, 0.012, 0.2, 0, 0),
    tx(new THREE.CapsuleGeometry(0.011, 0.030, 5, 8), -0.028, -0.034, 0.022, 0.35, 0, 0.45),
  ];

  // 6. ThighMesh: natural trouser/quadriceps drape tapering cleanly into knee (zero bulb protrusion)
  const thigh = tx(
    latheProfile([
      [0.01, 0.075], [0.084, 0.035], [0.088, -0.06], [0.083, -0.16],
      [0.074, -0.28], [0.065, -0.39], [0.060, -0.452], [0.054, -0.474], [0.01, -0.482],
    ], 18),
    0, 0, 0, 0, 0, 0, 0.95, 1.0, 1.03,
  );

  // 7. ShinMesh: smooth trouser/calf taper overlapping inside lower thigh (zero protruding kneecap ball)
  const shin = tx(
    latheProfile([
      [0.01, 0.046], [0.056, 0.022], [0.061, -0.065], [0.063, -0.145],
      [0.053, -0.245], [0.043, -0.34], [0.039, -0.405], [0.034, -0.422], [0.01, -0.428],
    ], 18),
    0, 0, 0, 0, 0, 0, 0.95, 1.0, 1.03,
  );

  // 8. ShoeMesh: detailed anatomical low-top sneaker with heel counter, tongue & sculpted midsole
  const shoeUpper = [
    tx(new THREE.SphereGeometry(0.050, 14, 10), 0, 0.026, 0.018, 0, 0, 0, 0.94, 0.72, 1.88),
    tx(new THREE.SphereGeometry(0.042, 12, 10), 0, 0.022, 0.090, 0, 0, 0, 0.96, 0.62, 1.08),
    tx(new THREE.CylinderGeometry(0.044, 0.046, 0.048, 14), 0, 0.052, -0.018),
  ];
  const shoeSole = [
    tx(new THREE.CapsuleGeometry(0.045, 0.135, 6, 12), 0, 0.005, 0.036, Math.PI / 2, 0, 0, 1.04, 1.0, 0.36),
  ];

  // 9. HeadMesh: anatomical cranium, jawline, neck column, nose bridge & ears
  const headGeos = [
    tx(
      latheProfile([
        [0.01, -0.055], [0.055, -0.045], [0.053, 0.02], [0.072, 0.06],
        [0.091, 0.11], [0.100, 0.17], [0.096, 0.23], [0.074, 0.275], [0.01, 0.29],
      ], 18),
      0, -0.03, 0, 0, 0, 0, 0.94, 1.0, 1.04,
    ),
    tx(new THREE.BoxGeometry(0.024, 0.044, 0.032), 0, 0.125, 0.105, -0.18, 0, 0),
    tx(new THREE.SphereGeometry(0.022, 10, 8), 0.095, 0.135, -0.005, 0, 0, 0, 0.55, 1.25, 0.8),
    tx(new THREE.SphereGeometry(0.022, 10, 8), -0.095, 0.135, -0.005, 0, 0, 0, 0.55, 1.25, 0.8),
  ];

  return encodeGLB([
    { name: 'head', primitives: [{ geo: mergeSimple(headGeos), materialIndex: 0 }] },
    { name: 'torso', primitives: [{ geo: mergeSimple(chestDetail), materialIndex: 0 }, { geo: mergeSimple(torsoBelt), materialIndex: 1 }] },
    { name: 'pelvis', primitives: [{ geo: pelvis, materialIndex: 0 }] },
    { name: 'arm_u', primitives: [{ geo: upperArm, materialIndex: 0 }] },
    { name: 'arm_l', primitives: [{ geo: foreArm, materialIndex: 0 }] },
    { name: 'hand', primitives: [{ geo: mergeSimple(handGeos), materialIndex: 0 }] },
    { name: 'leg_u', primitives: [{ geo: thigh, materialIndex: 0 }] },
    { name: 'leg_l', primitives: [{ geo: shin, materialIndex: 0 }] },
    { name: 'shoe', primitives: [{ geo: mergeSimple(shoeUpper), materialIndex: 0 }, { geo: mergeSimple(shoeSole), materialIndex: 1 }] },
  ], mats);
}

// ========================================================================= HANDCRAFTED PROPS (All Firmly Grounded to y <= 0)
function buildCrateGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'wood', baseColorFactor: hexToRgba(0x9a6d3f), metallicFactor: 0.04, roughnessFactor: 0.82 },
    { name: 'iron', baseColorFactor: hexToRgba(0x2b2f36), metallicFactor: 0.78, roughnessFactor: 0.38 },
  ];
  const wood: THREE.BufferGeometry[] = [tx(new THREE.BoxGeometry(0.86, 0.88, 0.86), 0, 0.43, 0)];
  const iron: THREE.BufferGeometry[] = [];
  for (const s of [-0.43, 0.43]) {
    wood.push(tx(new THREE.BoxGeometry(0.92, 0.12, 0.06), 0, 0.06, s));
    wood.push(tx(new THREE.BoxGeometry(0.92, 0.12, 0.06), 0, 0.82, s));
    wood.push(tx(new THREE.BoxGeometry(0.06, 0.12, 0.92), s, 0.06, 0));
    wood.push(tx(new THREE.BoxGeometry(0.06, 0.12, 0.92), s, 0.82, 0));
    wood.push(tx(new THREE.BoxGeometry(0.09, 0.88, 0.05), 0, 0.44, s * 1.02, 0, 0, 0.78));
    wood.push(tx(new THREE.BoxGeometry(0.05, 0.88, 0.09), s * 1.02, 0.44, 0, 0.78, 0, 0));
  }
  for (const sx of [-0.44, 0.44]) {
    for (const sz of [-0.44, 0.44]) {
      iron.push(tx(new THREE.BoxGeometry(0.08, 0.92, 0.08), sx, 0.44, sz));
    }
  }
  return encodeGLB([{ name: 'prop_crate', primitives: [{ geo: mergeSimple(wood), materialIndex: 0 }, { geo: mergeSimple(iron), materialIndex: 1 }] }], mats);
}

function buildBarrelGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'steel', baseColorFactor: hexToRgba(0xc43628), metallicFactor: 0.56, roughnessFactor: 0.34 },
    { name: 'band', baseColorFactor: hexToRgba(0xe6ecf2), metallicFactor: 0.75, roughnessFactor: 0.28 },
  ];
  const body = latheProfile([
    [0.01, -0.02], [0.33, -0.02], [0.34, 0.04], [0.33, 0.08], [0.33, 0.31],
    [0.352, 0.34], [0.33, 0.37], [0.33, 0.65], [0.352, 0.68], [0.33, 0.71],
    [0.33, 0.94], [0.345, 0.98], [0.31, 0.99], [0.31, 0.96], [0.01, 0.96],
  ], 24);
  const band = [
    tx(new THREE.CylinderGeometry(0.338, 0.338, 0.22, 24, 1, true), 0, 0.51, 0),
    tx(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10), 0.14, 0.97, 0.04),
    tx(new THREE.CylinderGeometry(0.024, 0.024, 0.035, 10), -0.14, 0.97, -0.04),
  ];
  return encodeGLB([{ name: 'prop_barrel', primitives: [{ geo: body, materialIndex: 0 }, { geo: mergeSimple(band), materialIndex: 1 }] }], mats);
}

function buildBinGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'bin_body', baseColorFactor: hexToRgba(0x284e42), metallicFactor: 0.45, roughnessFactor: 0.42 },
    { name: 'bin_trim', baseColorFactor: hexToRgba(0x1b1e22), metallicFactor: 0.68, roughnessFactor: 0.36 },
  ];
  const body: THREE.BufferGeometry[] = [
    tx(new THREE.CylinderGeometry(0.32, 0.26, 0.9, 18), 0, 0.43, 0),
    tx(new THREE.SphereGeometry(0.32, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 0.88, 0),
  ];
  const trim: THREE.BufferGeometry[] = [
    tx(new THREE.TorusGeometry(0.322, 0.024, 8, 20), 0, 0.88, 0, Math.PI / 2, 0, 0),
    tx(new THREE.CylinderGeometry(0.29, 0.32, 0.09, 18), 0, 0.025, 0),
    tx(new THREE.BoxGeometry(0.28, 0.14, 0.08), 0, 0.97, 0.26),
  ];
  return encodeGLB([{ name: 'prop_bin', primitives: [{ geo: mergeSimple(body), materialIndex: 0 }, { geo: mergeSimple(trim), materialIndex: 1 }] }], mats);
}

function buildConeGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'cone_orange', baseColorFactor: hexToRgba(0xf95716), metallicFactor: 0.04, roughnessFactor: 0.42 },
    { name: 'cone_stripe', baseColorFactor: hexToRgba(0xf4f7fa), metallicFactor: 0.15, roughnessFactor: 0.22, emissiveFactor: [0.12, 0.12, 0.12] },
    { name: 'cone_base', baseColorFactor: hexToRgba(0x1b1e24), metallicFactor: 0.08, roughnessFactor: 0.88 },
  ];
  const orange = [
    tx(new THREE.CylinderGeometry(0.048, 0.19, 0.72, 18), 0, 0.40, 0),
    tx(new THREE.TorusGeometry(0.048, 0.014, 8, 16), 0, 0.76, 0, Math.PI / 2, 0, 0),
  ];
  const stripes = [
    tx(new THREE.CylinderGeometry(0.086, 0.106, 0.11, 18, 1, true), 0, 0.56, 0),
    tx(new THREE.CylinderGeometry(0.126, 0.144, 0.09, 18, 1, true), 0, 0.36, 0),
  ];
  const base = [
    tx(new THREE.BoxGeometry(0.42, 0.07, 0.42), 0, 0.02, 0),
    tx(new THREE.CylinderGeometry(0.21, 0.22, 0.045, 8), 0, 0.05, 0),
  ];
  return encodeGLB([{
    name: 'prop_cone',
    primitives: [
      { geo: mergeSimple(orange), materialIndex: 0 },
      { geo: mergeSimple(stripes), materialIndex: 1 },
      { geo: mergeSimple(base), materialIndex: 2 },
    ],
  }], mats);
}

function buildPalmGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'bark', baseColorFactor: hexToRgba(0x7c6148), metallicFactor: 0.02, roughnessFactor: 0.9 },
    { name: 'frond', baseColorFactor: hexToRgba(0x2f7d3a), metallicFactor: 0.04, roughnessFactor: 0.64, doubleSided: true },
    { name: 'coconut', baseColorFactor: hexToRgba(0x52371e), metallicFactor: 0.05, roughnessFactor: 0.78 },
  ];
  const bark: THREE.BufferGeometry[] = [];
  const fronds: THREE.BufferGeometry[] = [];
  const nuts: THREE.BufferGeometry[] = [];

  // Gently curving segmented trunk with ringed bark ridges & flared root base extending -0.35m below ground
  let cx = 0, cz = 0;
  const segs = 10;
  const totalH = 9.2;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const y0 = -0.35 + t0 * (totalH + 0.35);
    const y1 = -0.35 + t1 * (totalH + 0.35);
    const h = y1 - y0;
    const bendX = Math.sin(t1 * 1.4) * 0.45;
    const bendZ = Math.cos(t1 * 0.9) * 0.18 - 0.18;
    const rBot = i === 0 ? 0.38 : 0.25 - t0 * 0.1;
    const rTop = 0.24 - t1 * 0.1;
    bark.push(tx(new THREE.CylinderGeometry(rTop, rBot, h + 0.1, 12), (cx + bendX) * 0.5, (y0 + y1) * 0.5, (cz + bendZ) * 0.5, (bendZ - cz) * 0.25, 0, -(bendX - cx) * 0.25));
    cx = bendX;
    cz = bendZ;
  }
  // Coconuts tucked tightly beneath crownshaft
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    nuts.push(tx(new THREE.SphereGeometry(0.14, 10, 8), cx + Math.cos(a) * 0.21, totalH - 0.2, cz + Math.sin(a) * 0.21));
  }
  // 14 lush arched palm fronds with V-folded leaflet wings & central midrib
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.14;
    const elev = i % 2 === 0 ? 0.44 : 0.18;
    const dirX = Math.cos(a), dirZ = Math.sin(a);
    let px = cx, py = totalH, pz = cz;
    for (let s = 0; s < 4; s++) {
      const segLen = 1.02 - s * 0.08;
      const pitch = elev - s * 0.36;
      const nx = px + dirX * Math.cos(pitch) * segLen;
      const ny = py + Math.sin(pitch) * segLen;
      const nz = pz + dirZ * Math.cos(pitch) * segLen;
      const w = 0.68 - s * 0.12;
      fronds.push(tx(new THREE.BoxGeometry(segLen, 0.045, w), (px + nx) * 0.5, (py + ny) * 0.5, (pz + nz) * 0.5, 0, -a, pitch));
      px = nx; py = ny; pz = nz;
    }
  }
  return encodeGLB([{
    name: 'prop_palm',
    primitives: [
      { geo: mergeSimple(bark), materialIndex: 0 },
      { geo: mergeSimple(fronds), materialIndex: 1 },
      { geo: mergeSimple(nuts), materialIndex: 2 },
    ],
  }], mats);
}

function buildLampGlb(): Buffer {
  const mats: MatSpec[] = [
    { name: 'iron', baseColorFactor: hexToRgba(0x222830), metallicFactor: 0.78, roughnessFactor: 0.34 },
    { name: 'bulb', baseColorFactor: hexToRgba(0xfff4d4), metallicFactor: 0.05, roughnessFactor: 0.15, emissiveFactor: [1.0, 0.9, 0.65] },
  ];
  const iron: THREE.BufferGeometry[] = [
    tx(latheProfile([[0.01, -0.35], [0.26, -0.35], [0.25, 0.18], [0.18, 0.45], [0.14, 0.9], [0.09, 1.05], [0.065, 6.2], [0.01, 6.26]], 14), 0, 0, 0),
    tx(new THREE.CylinderGeometry(0.045, 0.055, 1.38, 10), 0, 6.32, 0.62, 1.35, 0, 0),
    tx(new THREE.BoxGeometry(0.05, 0.38, 0.58), 0, 6.1, 0.32, 0.55, 0, 0),
    tx(new THREE.SphereGeometry(0.24, 14, 10), 0, 6.46, 1.32, 0, 0, 0, 0.82, 0.38, 1.65),
  ];
  const bulb: THREE.BufferGeometry[] = [
    tx(new THREE.BoxGeometry(0.26, 0.04, 0.5), 0, 6.36, 1.34),
  ];
  return encodeGLB([{ name: 'prop_lamp', primitives: [{ geo: mergeSimple(iron), materialIndex: 0 }, { geo: mergeSimple(bulb), materialIndex: 1 }] }], mats);
}

// ========================================================================= HANDCRAFTED AIRCRAFT
function buildAircraftGlb(isJet: boolean): Buffer {
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];

  if (isJet) {
    const fy = 1.65;
    const fuse = latheProfile([
      [0.01, 5.4], [0.32, 4.8], [0.74, 3.6], [0.92, 1.8],
      [0.92, -2.6], [0.68, -4.4], [0.26, -5.6], [0.01, -5.9],
    ], 22);
    body.push(tx(fuse, 0, fy, 0, Math.PI / 2, 0, 0));
    glass.push(tx(new THREE.SphereGeometry(0.78, 16, 10), 0, fy + 0.34, 3.45, 0, 0, 0, 0.88, 0.62, 1.45));
    for (const s of [-1, 1]) {
      body.push(tx(new THREE.BoxGeometry(6.4, 0.16, 2.2), s * 3.4, fy - 0.14, -0.35, 0, s * -0.38, s * 0.04));
      body.push(tx(new THREE.BoxGeometry(0.14, 0.92, 0.78), s * 6.45, fy + 0.38, -1.55, 0.25, 0, s * -0.22));
      trim.push(tx(new THREE.CylinderGeometry(0.42, 0.36, 1.85, 18), s * 2.3, fy - 0.62, 0.15, Math.PI / 2, 0, 0));
      body.push(tx(new THREE.TorusGeometry(0.42, 0.055, 10, 18), s * 2.3, fy - 0.62, 1.06));
      trim.push(tx(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 8), s * 1.4, 0.92, -0.4));
      trim.push(tx(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 16), s * 1.4, 0.32, -0.4, 0, 0, Math.PI / 2));
    }
    trim.push(tx(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8), 0, 0.88, 3.4));
    trim.push(tx(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 14), 0, 0.24, 3.4, 0, 0, Math.PI / 2));
    body.push(tx(new THREE.BoxGeometry(0.18, 2.45, 1.65), 0, fy + 1.42, -4.45, -0.34, 0, 0));
    body.push(tx(new THREE.BoxGeometry(4.6, 0.12, 1.1), 0, fy + 2.48, -4.95));
  } else {
    const fy = 1.18;
    const fuse = latheProfile([
      [0.01, 3.55], [0.42, 3.25], [0.64, 2.2], [0.66, 0.4],
      [0.52, -1.6], [0.24, -3.7], [0.01, -4.05],
    ], 18);
    body.push(tx(fuse, 0, fy, 0, Math.PI / 2, 0, 0));
    glass.push(tx(new THREE.BoxGeometry(1.12, 0.56, 1.45), 0, fy + 0.42, 1.35, -0.22, 0, 0));
    body.push(tx(new THREE.BoxGeometry(11.4, 0.16, 1.68), 0, fy + 0.72, 0.85));
    body.push(tx(new THREE.BoxGeometry(3.7, 0.1, 0.9), 0, fy + 0.18, -3.55));
    body.push(tx(new THREE.BoxGeometry(0.12, 1.38, 1.12), 0, fy + 0.78, -3.45, -0.22, 0, 0));
    trim.push(tx(new THREE.ConeGeometry(0.18, 0.36, 14), 0, fy, 3.68, Math.PI / 2, 0, 0));
    trim.push(tx(new THREE.BoxGeometry(0.14, 1.95, 0.04), 0, fy, 3.56));
    for (const s of [-1, 1]) {
      trim.push(tx(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 8), s * 1.1, 0.65, 1.3, 0, 0, s * 0.25));
      trim.push(tx(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), s * 1.25, 0.32, 1.3, 0, 0, Math.PI / 2));
      trim.push(tx(new THREE.CylinderGeometry(0.032, 0.032, 2.1, 6), s * 1.65, fy + 0.15, 0.85, 0, 0, s * -0.92));
    }
  }
  return encodeGLB([{
    name: isJet ? 'plane_jet' : 'plane_prop',
    primitives: [
      { geo: mergeSimple(body), materialIndex: 0 },
      { geo: mergeSimple(trim), materialIndex: 4 },
      { geo: mergeSimple(glass), materialIndex: 2 },
    ],
  }], CAR_MATS);
}

// ========================================================================= HANDCRAFTED TACTICAL WEAPONS
function buildWeaponPackGlb(): Buffer {
  const gunMats: MatSpec[] = [
    { name: 'gunmetal', baseColorFactor: hexToRgba(0x282d35), metallicFactor: 0.88, roughnessFactor: 0.26 },
    { name: 'grip_wood', baseColorFactor: hexToRgba(0x613c22), metallicFactor: 0.06, roughnessFactor: 0.7 },
    { name: 'polymer', baseColorFactor: hexToRgba(0x16181d), metallicFactor: 0.22, roughnessFactor: 0.52 },
    { name: 'brass', baseColorFactor: hexToRgba(0xd4a842), metallicFactor: 0.9, roughnessFactor: 0.22 },
  ];
  const pistolMetal = [
    tx(new THREE.BoxGeometry(0.046, 0.054, 0.24), 0, 0.044, 0.035),
    tx(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 12), 0, 0.048, 0.175, Math.PI / 2, 0, 0),
    tx(new THREE.BoxGeometry(0.014, 0.014, 0.022), 0, 0.075, 0.135),
    tx(new THREE.BoxGeometry(0.022, 0.012, 0.016), 0, 0.075, -0.06),
  ];
  const pistolGrip = [
    tx(new THREE.BoxGeometry(0.040, 0.125, 0.060), 0, -0.042, -0.058, -0.24, 0, 0),
    tx(new THREE.BoxGeometry(0.032, 0.024, 0.14), 0, 0.012, 0.07),
    tx(new THREE.BoxGeometry(0.016, 0.034, 0.068), 0, -0.008, 0.012),
  ];

  const smgMetal = [
    tx(new THREE.BoxGeometry(0.062, 0.086, 0.38), 0, 0.032, 0.02),
    tx(new THREE.CylinderGeometry(0.020, 0.020, 0.26, 14), 0, 0.042, 0.29, Math.PI / 2, 0, 0),
    tx(new THREE.BoxGeometry(0.034, 0.020, 0.24), 0, 0.084, 0.02),
    tx(new THREE.BoxGeometry(0.038, 0.038, 0.065), 0, 0.108, 0.01),
  ];
  const smgPoly = [
    tx(new THREE.BoxGeometry(0.040, 0.185, 0.048), 0, -0.095, 0.085, 0.14, 0, 0),
    tx(new THREE.BoxGeometry(0.042, 0.125, 0.056), 0, -0.048, -0.1, -0.22, 0, 0),
    tx(new THREE.BoxGeometry(0.030, 0.065, 0.16), 0, 0.02, -0.23),
  ];

  const rifleMetal = [
    tx(new THREE.BoxGeometry(0.064, 0.090, 0.56), 0, 0.04, 0.05),
    tx(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 14), 0, 0.052, 0.51, Math.PI / 2, 0, 0),
    tx(new THREE.CylinderGeometry(0.022, 0.018, 0.07, 12), 0, 0.052, 0.76, Math.PI / 2, 0, 0),
    tx(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 14), 0, 0.128, 0.02, Math.PI / 2, 0, 0),
    tx(new THREE.BoxGeometry(0.040, 0.032, 0.085), 0, 0.098, 0.02),
  ];
  const rifleWood = [
    tx(new THREE.BoxGeometry(0.054, 0.105, 0.30), 0, 0.008, -0.34),
    tx(new THREE.BoxGeometry(0.046, 0.19, 0.062), 0, -0.085, 0.12, 0.2, 0, 0),
    tx(new THREE.BoxGeometry(0.054, 0.068, 0.26), 0, 0.038, 0.32),
  ];

  const rpgMetal = [
    tx(new THREE.CylinderGeometry(0.056, 0.056, 1.08, 18), 0, 0.04, 0, Math.PI / 2, 0, 0),
    tx(new THREE.CylinderGeometry(0.072, 0.054, 0.16, 16), 0, 0.04, -0.58, Math.PI / 2, 0, 0),
    tx(new THREE.ConeGeometry(0.092, 0.26, 16), 0, 0.04, 0.62, Math.PI / 2, 0, 0),
  ];
  const rpgWood = [
    tx(new THREE.CylinderGeometry(0.066, 0.066, 0.34, 16), 0, 0.04, 0.14, Math.PI / 2, 0, 0),
    tx(new THREE.BoxGeometry(0.046, 0.135, 0.056), 0, -0.058, 0.12, -0.18, 0, 0),
  ];

  return encodeGLB([
    { name: 'weapon_pistol', primitives: [{ geo: mergeSimple(pistolMetal), materialIndex: 0 }, { geo: mergeSimple(pistolGrip), materialIndex: 2 }] },
    { name: 'weapon_smg', primitives: [{ geo: mergeSimple(smgMetal), materialIndex: 0 }, { geo: mergeSimple(smgPoly), materialIndex: 2 }] },
    { name: 'weapon_rifle', primitives: [{ geo: mergeSimple(rifleMetal), materialIndex: 0 }, { geo: mergeSimple(rifleWood), materialIndex: 1 }] },
    { name: 'weapon_rpg', primitives: [{ geo: mergeSimple(rpgMetal), materialIndex: 0 }, { geo: mergeSimple(rpgWood), materialIndex: 1 }] },
  ], gunMats);
}

// ========================================================================= WRITE ALL .GLB FILES
const outDir = path.resolve(process.cwd(), 'public/models');
fs.mkdirSync(outDir, { recursive: true });

const files: [string, Buffer][] = [
  ['car_sports.glb', buildCarGlb('sports')],
  ['car_hyper.glb', buildCarGlb('hyper')],
  ['car_sedan.glb', buildCarGlb('sedan')],
  ['car_suv.glb', buildCarGlb('suv')],
  ['car_police.glb', buildCarGlb('police')],
  ['car_van.glb', buildCarGlb('van')],
  ['car_wheel.glb', buildCarWheelGlb()],
  ['building_artdeco.glb', buildArtDecoGlb()],
  ['building_tower.glb', buildTowerGlb()],
  ['building_havana.glb', buildHavanaGlb()],
  ['building_wynwood.glb', buildWynwoodGlb()],
  ['building_bank.glb', buildBankGlb()],
  ['human_base.glb', buildHumanBaseGlb()],
  ['prop_crate.glb', buildCrateGlb()],
  ['prop_barrel.glb', buildBarrelGlb()],
  ['prop_bin.glb', buildBinGlb()],
  ['prop_cone.glb', buildConeGlb()],
  ['prop_palm.glb', buildPalmGlb()],
  ['prop_lamp.glb', buildLampGlb()],
  ['plane_jet.glb', buildAircraftGlb(true)],
  ['plane_prop.glb', buildAircraftGlb(false)],
  ['weapon_pack.glb', buildWeaponPackGlb()],
];

for (const [name, buf] of files) {
  const full = path.join(outDir, name);
  fs.writeFileSync(full, buf);
  const magic = buf.subarray(0, 4).toString('ascii');
  const version = buf.readUInt32LE(4);
  console.log(`Generated ${name} (${(buf.length / 1024).toFixed(1)} KB, magic=${magic}, v${version})`);
}
