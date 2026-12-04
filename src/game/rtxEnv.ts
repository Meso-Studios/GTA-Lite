// Procedural HDR PMREM Reflection Environments for Simulated RTX (Day, Golden Sunset, Night Skyline).
// Zero external HDR files — delivers realistic Rayleigh sky gradients, crisp solar corona specular lobes,
// coastal bay bounce, and warm/cool architectural facade highlights on cars, glass, ocean & wet roads.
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

  // Smooth Rayleigh-inspired 3-band reflection dome (zenith, mid-sky scatter, warm coastal horizon, grounded asphalt/ocean base)
  const domeGeo = new THREE.SphereGeometry(40, 28, 18);
  const pos = domeGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);

  const zenith = new THREE.Color(
    phase === 'day' ? 0x10408e : phase === 'sunset' ? 0x1b1d52 : phase === 'night' ? 0x050a1a : 0x38669e,
  );
  const midSky = new THREE.Color(
    phase === 'day' ? 0x4e8fd4 : phase === 'sunset' ? 0x844b74 : phase === 'night' ? 0x0c1733 : 0x6ea0cc,
  );
  const horizon = new THREE.Color(
    phase === 'day' ? 0xd6eaf8 : phase === 'sunset' ? 0xff9850 : phase === 'night' ? 0x19284d : 0xb2d2ea,
  );
  const ground = new THREE.Color(
    phase === 'day' ? 0x353b42 : phase === 'sunset' ? 0x2c2128 : phase === 'night' ? 0x0a101c : 0x3f4750,
  );
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 40;
    if (y >= 0) {
      if (y < 0.28) {
        const t = Math.pow(y / 0.28, 0.72);
        c.copy(horizon).lerp(midSky, t);
      } else {
        const t = Math.pow((y - 0.28) / 0.72, 0.65);
        c.copy(midSky).lerp(zenith, t);
      }
    } else {
      const t = Math.min(1, Math.pow(-y, 0.42));
      c.copy(horizon).multiplyScalar(0.66).lerp(ground, t);
    }
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false });
  sc.add(new THREE.Mesh(domeGeo, domeMat));

  if (phase === 'flat') return sc;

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
    // Crisp high-dynamic-range solar core + soft atmospheric corona + sunlit cloud decks + coastal bay bounce
    addPanel(0xfff7e2, 6.4, 24, 15.5, 14, 4.6, 4.6); // sharp sun core specular highlight on car clearcoat & glass
    addPanel(0xffe9be, 2.5, 24, 15.5, 14, 13.5, 11.0); // warm atmospheric solar corona
    addPanel(0xe8f5ff, 2.1, -18, 17, -14, 24, 9.0); // cool opposite sky cloud bank
    addPanel(0xfff2da, 1.55, 16, 6.5, 22, 19, 5.5); // sunlit cumulus horizon band
    addPanel(0x2da8cc, 1.35, 0, -4.2, 24, 40, 6.5); // coastal bay water reflection bounce
    addPanel(0xe4c79f, 1.15, -24, 2.8, 8, 17, 4.8); // warm limestone/sandstone downtown bounce
    addPanel(0x4c6b8c, 0.78, 24, 1.4, -12, 22, 4.5); // cool shadowed skyline curtain-wall band
    addPanel(0x6c90b0, 0.82, -16, 2.2, 20, 18, 4.0);
  } else if (phase === 'sunset') {
    // Rich golden-hour low sun core + glowing apricot/rose cloud deck + deep cobalt dusk counter-sky
    addPanel(0xffb454, 6.6, 26, 7.2, 12, 5.2, 4.6);
    addPanel(0xff8442, 2.8, 26, 7.5, 12, 16.0, 9.5);
    addPanel(0xf07280, 1.9, 18, 4.5, -18, 24, 5.5);
    addPanel(0xffaa62, 1.75, -22, 6.5, 12, 22, 5.5);
    addPanel(0x3a428e, 1.25, -10, 19, -16, 24, 9.0);
    addPanel(0x2ba4c8, 1.25, -18, 1.4, -18, 15, 2.8);
    addPanel(0xd8588c, 1.25, 16, 1.4, 20, 15, 2.8);
    addPanel(0xd48e58, 0.95, 0, -4.5, 22, 34, 5.0); // warm golden bay reflection
  } else {
    // Authentic night coastal metropolis reflections: sodium streetlamps, cool moonlight, crisp architectural glazing
    addPanel(0x7ca4e6, 1.6, -16, 22, 8, 10, 7); // cool moonlight zenith lobe
    addPanel(0xf4b260, 2.5, 14, 3.2, -20, 14, 3.2); // warm sodium avenue glow
    addPanel(0xffe0ac, 2.1, 0, 11, 24, 7, 2.6); // downtown tower crown lights
    addPanel(0xffe0ac, 1.9, 24, 9.5, -8, 6, 2.6);
    addPanel(0x34c2e0, 2.3, -22, 4.0, -10, 14, 3.2); // emerald/cyan transit & coastal pier accent
    addPanel(0xdc4c8c, 2.2, 22, 4.0, 10, 13, 3.2); // restrained nightlife district accent
    addPanel(0x5246b8, 1.4, -12, 5.5, 22, 14, 3.2);
  }

  return sc;
}

/** Bakes 4 lightweight procedural PMREM reflection cubemaps (Day, Golden Sunset, Night, Flat non-RTX) once at startup. */
export function buildRtxEnvironments(renderer: THREE.WebGLRenderer): RtxEnvPack {
  const pm = new THREE.PMREMGenerator(renderer);
  pm.compileEquirectangularShader();

  const bake = (phase: RtxEnvPhase | 'flat') => {
    const sc = buildSkyReflectionScene(phase);
    const rt = pm.fromScene(sc, 0.032);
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
