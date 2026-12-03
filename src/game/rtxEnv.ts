// Procedural HDR PMREM Reflection Environments for Simulated RTX (Day, Golden Sunset, Vice Neon Night).
// Zero external HDR files — dynamically reflects tropical sky, sun disk, city skyline & neon accents onto cars, glass, ocean & wet streets.
import * as THREE from 'three';

export type RtxEnvPhase = 'day' | 'sunset' | 'night';

export interface RtxEnvPack {
  day: THREE.Texture;
  sunset: THREE.Texture;
  night: THREE.Texture;
  flat: THREE.Texture;
  dispose: () => void;
}

function buildSkyReflectionScene(phase: RtxEnvPhase | 'flat'): THREE.Scene {
  const sc = new THREE.Scene();

  // Gradient reflection dome
  const domeGeo = new THREE.SphereGeometry(40, 24, 16);
  const pos = domeGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);

  const zenith = new THREE.Color(
    phase === 'day' ? 0x164a9e : phase === 'sunset' ? 0x241c5c : phase === 'night' ? 0x060c20 : 0x3b6ca8,
  );
  const horizon = new THREE.Color(
    phase === 'day' ? 0xcde6f8 : phase === 'sunset' ? 0xff924a : phase === 'night' ? 0x18264c : 0xa6cce8,
  );
  const ground = new THREE.Color(
    phase === 'day' ? 0x383d42 : phase === 'sunset' ? 0x34242c : phase === 'night' ? 0x0c1220 : 0x424a52,
  );
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40;
    if (y >= 0) {
      const t = Math.pow(y, 0.52);
      c.copy(horizon).lerp(zenith, t);
    } else {
      const t = Math.min(1, Math.pow(-y, 0.44));
      c.copy(horizon).multiplyScalar(0.72).lerp(ground, t);
    }
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false });
  sc.add(new THREE.Mesh(domeGeo, domeMat));

  if (phase === 'flat') return sc;

  // High-intensity HDR specular light panels & sun disk for razor-sharp car clearcoat, dome & glass reflections
  const addPanel = (color: number, intensity: number, x: number, y: number, z: number, sx: number, sy: number) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), mat);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };

  if (phase === 'day') {
    // Crisp sunlit afternoon coastal sky, bright solar specular disk, warm facade bounce & turquoise bay gleam
    addPanel(0xfff4d6, 4.6, 24, 15, 14, 8.5, 8.5);
    addPanel(0xe6f4ff, 2.0, -18, 17, -14, 22, 8.5);
    addPanel(0xfff0d4, 1.5, 16, 6, 22, 18, 5.5);
    addPanel(0x3cb4d4, 1.25, 0, -4.5, 24, 38, 6.0);
    addPanel(0xebd4b2, 1.1, -24, 3.0, 8, 16, 4.5);
    addPanel(0x526e8a, 0.72, 24, 1.5, -12, 22, 4.5);
    addPanel(0x6c90b0, 0.78, -16, 2.2, 20, 18, 4.0);
  } else if (phase === 'sunset') {
    // Rich golden-hour sun disk + magenta/apricot clouds + cool dusk zenith contrast
    addPanel(0xffa042, 4.8, 26, 7.5, 12, 10.5, 7.5);
    addPanel(0xf07082, 1.8, 18, 4.5, -18, 24, 5.5);
    addPanel(0xffaa62, 1.65, -22, 6.5, 12, 22, 5.5);
    addPanel(0x4a4696, 1.15, -10, 19, -16, 22, 8.5);
    addPanel(0x32b2d0, 1.25, -18, 1.5, -18, 14, 2.6);
    addPanel(0xd45294, 1.25, 16, 1.5, 20, 14, 2.6);
  } else {
    // Balanced night city sky with restrained neon & warm sodium skyscraper highlights
    addPanel(0xe04894, 2.6, 22, 4, 10, 14, 3.4);
    addPanel(0x2ec4e0, 2.5, -22, 4, -10, 14, 3.4);
    addPanel(0xe89c46, 2.0, 10, 3, -22, 12, 2.8);
    addPanel(0x664ec8, 1.55, -12, 5, 22, 14, 3.4);
    addPanel(0xffe0ac, 1.85, 0, 12, 24, 6, 2.4);
    addPanel(0xffe0ac, 1.7, 24, 10, -8, 5, 2.4);
    addPanel(0x6b94d8, 1.25, -16, 22, 8, 9, 6);
  }

  return sc;
}

/** Bakes 4 lightweight procedural PMREM reflection cubemaps (Day, Golden Sunset, Vice Neon Night, Flat non-RTX) once at startup. */
export function buildRtxEnvironments(renderer: THREE.WebGLRenderer): RtxEnvPack {
  const pm = new THREE.PMREMGenerator(renderer);
  pm.compileEquirectangularShader();

  const bake = (phase: RtxEnvPhase | 'flat') => {
    const sc = buildSkyReflectionScene(phase);
    const rt = pm.fromScene(sc, 0.035);
    sc.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
        else mat?.dispose();
      }
    });
    return rt;
  };

  const dayRt = bake('day');
  const sunsetRt = bake('sunset');
  const nightRt = bake('night');
  const flatRt = bake('flat');
  pm.dispose();

  return {
    day: dayRt.texture,
    sunset: sunsetRt.texture,
    night: nightRt.texture,
    flat: flatRt.texture,
    dispose() {
      dayRt.dispose();
      sunsetRt.dispose();
      nightRt.dispose();
      flatRt.dispose();
    },
  };
}
