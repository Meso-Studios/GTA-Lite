// Zero-lag instanced 3D cruising-altitude cloud deck (225m–475m) spanning the 15-mile × 15-mile sky.
// Uses soft Fresnel-feathered multi-lobe billowing cumulus shader geometry (only 2 InstancedMesh draw calls)
// so clouds look soft, sunlit, and volumetric from both ground level and high-altitude flight.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CRUISING_CLOUD_ALTITUDE,
  type CloudPuffPlacement,
  generateCruisingCloudPuffs,
} from './intercityMath';

export interface CruisingCloudsHandle {
  group: THREE.Group;
  puffCount: number;
  setQualityRatio(ratio: number): void;
  setLighting(sunCol: THREE.Color, skyHor: THREE.Color, night: number): void;
  update(dt: number, camX: number, camZ: number): void;
  dispose(): void;
}

/** Builds a soft 5-lobe billowing cumulus puff (plump cloud turret + flanking shoulders) with smooth normals. */
function makeCloudPuffGeo(): THREE.BufferGeometry {
  const lobes: [number, number, number, number, number, number][] = [
    [0.0, 0.18, 0.0, 0.66, 0.62, 0.62],
    [0.44, -0.02, 0.14, 0.50, 0.44, 0.48],
    [-0.44, 0.02, -0.10, 0.52, 0.46, 0.48],
    [0.10, 0.00, 0.42, 0.46, 0.42, 0.46],
    [-0.12, 0.06, -0.40, 0.48, 0.44, 0.46],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (const [ox, oy, oz, sx, sy, sz] of lobes) {
    const raw = new THREE.SphereGeometry(1, 10, 8);
    const g = raw.index ? raw.toNonIndexed() : raw;
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const flatBase = vy < 0 ? 0.72 : 1.0;
      pos.setXYZ(i, vx * sx + ox, vy * sy * flatBase + oy, vz * sz + oz);
    }
    g.computeVertexNormals();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    parts.push(g);
  }
  return mergeGeometries(parts, false)!;
}

/** Creates a custom soft-edged sunlit volumetric cloud ShaderMaterial with instanced color & aerial perspective fade. */
function makeCloudMaterial(isBase: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTopColor: { value: new THREE.Color(isBase ? 0xe5eef7 : 0xffffff) },
      uBotColor: { value: new THREE.Color(isBase ? 0xaec2d8 : 0xd0dfee) },
      uFogColor: { value: new THREE.Color(0xbcd8ee) },
      uOpacity: { value: isBase ? 0.52 : 0.76 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vLocalY;
      varying float vDist;
      varying vec3 vInstCol;
      void main() {
        vLocalY = clamp(position.y * 0.85 + 0.5, 0.0, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vInstCol = instanceColor;
        #else
          vInstCol = vec3(1.0);
        #endif
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        mat3 instMat3 = mat3(instanceMatrix);
        vNormalW = normalize(mat3(modelMatrix) * instMat3 * normal);
        vec3 toCam = cameraPosition - worldPos.xyz;
        vDist = length(toCam);
        vViewDir = normalize(toCam);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uBotColor;
      uniform vec3 uFogColor;
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vLocalY;
      varying float vDist;
      varying vec3 vInstCol;
      void main() {
        // Soft vertical & sun-hemisphere cloud shading (powdery bright top, cool atmospheric base)
        float hemi = clamp(vNormalW.y * 0.42 + 0.55, 0.0, 1.0);
        float shadeMix = clamp(mix(vLocalY, hemi, 0.55), 0.0, 1.0);
        vec3 col = mix(uBotColor, uTopColor, shadeMix) * vInstCol;

        // Soft Fresnel rim feathering eliminates hard polygonal edges so puffs blend like real vapor
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float edgeSoft = smoothstep(0.06, 0.68, ndv);

        // Smooth atmospheric distance fade into horizon sky
        float distFade = 1.0 - smoothstep(4200.0, 9800.0, vDist);
        float fogAmt = smoothstep(1400.0, 8200.0, vDist) * 0.58;
        col = mix(col, uFogColor, fogAmt);

        float alpha = uOpacity * edgeSoft * distFade;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function buildCruisingClouds(): CruisingCloudsHandle {
  const group = new THREE.Group();
  group.name = 'cruising_clouds';

  const allPuffs = generateCruisingCloudPuffs(210);
  const brightPuffs: CloudPuffPlacement[] = [];
  const basePuffs: CloudPuffPlacement[] = [];
  for (const p of allPuffs) {
    if (p.layer === 'underbelly') basePuffs.push(p);
    else brightPuffs.push(p);
  }

  const puffGeo = makeCloudPuffGeo();
  const brightMat = makeCloudMaterial(false);
  const baseMat = makeCloudMaterial(true);

  const brightMesh = new THREE.InstancedMesh(puffGeo, brightMat, Math.max(1, brightPuffs.length));
  const baseMesh = new THREE.InstancedMesh(puffGeo, baseMat, Math.max(1, basePuffs.length));
  brightMesh.castShadow = false;
  brightMesh.receiveShadow = false;
  brightMesh.frustumCulled = false;
  brightMesh.renderOrder = 2;
  baseMesh.castShadow = false;
  baseMesh.receiveShadow = false;
  baseMesh.frustumCulled = false;
  baseMesh.renderOrder = 1;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const fillMatrices = (
    mesh: THREE.InstancedMesh,
    list: CloudPuffPlacement[],
    driftX: number,
    driftZ: number,
    activeCount: number,
    initColors: boolean,
  ) => {
    const wrap = CRUISING_CLOUD_ALTITUDE.wrapHalf;
    const span = wrap * 2;
    const n = Math.min(list.length, activeCount);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      let wx = p.x + driftX;
      let wz = p.z + driftZ;
      if (wx > wrap) wx -= span;
      else if (wx < -wrap) wx += span;
      if (wz > wrap) wz -= span;
      else if (wz < -wrap) wz += span;
      dummy.position.set(wx, p.y, wz);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (initColors) {
        const s = p.shade;
        col.setRGB(s, s, Math.min(1.04, s * 1.01));
        mesh.setColorAt(i, col);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (initColors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  let brightMax = brightPuffs.length;
  let baseMax = basePuffs.length;
  fillMatrices(brightMesh, brightPuffs, 0, 0, brightMax, true);
  fillMatrices(baseMesh, basePuffs, 0, 0, baseMax, true);

  group.add(baseMesh, brightMesh);

  let driftX = 0;
  let driftZ = 0;
  let updateAcc = 0;
  const _dayTop = new THREE.Color(0xffffff);
  const _dayBot = new THREE.Color(0xcbdced);
  const _dayBaseTop = new THREE.Color(0xe4edf7);
  const _dayBaseBot = new THREE.Color(0xa6bdd5);
  const _nightTop = new THREE.Color(0x283a59);
  const _nightBot = new THREE.Color(0x162238);
  const _tmpCol = new THREE.Color();

  return {
    group,
    puffCount: allPuffs.length,
    setQualityRatio(ratio: number) {
      const r = Math.max(0.25, Math.min(1, ratio));
      brightMax = Math.max(20, Math.round(brightPuffs.length * r));
      baseMax = Math.max(10, Math.round(basePuffs.length * r));
      brightMesh.count = brightMax;
      baseMesh.count = baseMax;
    },
    setLighting(sunCol: THREE.Color, skyHor: THREE.Color, night: number) {
      _tmpCol.copy(_dayTop).lerp(sunCol, 0.22 * (1 - night));
      brightMat.uniforms.uTopColor.value.copy(_tmpCol).lerp(_nightTop, night * 0.85);
      brightMat.uniforms.uBotColor.value.copy(_dayBot).lerp(skyHor, 0.34).lerp(_nightBot, night * 0.88);
      brightMat.uniforms.uFogColor.value.copy(skyHor);

      baseMat.uniforms.uTopColor.value.copy(_dayBaseTop).lerp(skyHor, 0.28).lerp(_nightTop, night * 0.86);
      baseMat.uniforms.uBotColor.value.copy(_dayBaseBot).lerp(skyHor, 0.36).lerp(_nightBot, night * 0.90);
      baseMat.uniforms.uFogColor.value.copy(skyHor);
    },
    update(dt: number, _camX: number, _camZ: number) {
      driftX = (driftX + dt * 6.5) % (CRUISING_CLOUD_ALTITUDE.wrapHalf * 2);
      driftZ = (driftZ + dt * 2.4) % (CRUISING_CLOUD_ALTITUDE.wrapHalf * 2);
      updateAcc += dt;
      if (updateAcc < 0.16) return;
      updateAcc = 0;
      fillMatrices(brightMesh, brightPuffs, driftX, driftZ, brightMax, false);
      fillMatrices(baseMesh, basePuffs, driftX, driftZ, baseMax, false);
    },
    dispose() {
      puffGeo.dispose();
      brightMat.dispose();
      baseMat.dispose();
    },
  };
}
