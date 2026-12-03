// Elevated ring highway, 15-mile cross-map expressway & beltway network, exits, billboards, cable-stayed ocean causeway, and heavy infrastructure.
import * as THREE from 'three';
import { DECK, HIGHWAY_EXITS, OUTER_HIGHWAYS, terrainHeightAt } from './config';
import { box, cyl, finish, flat, sign } from './geo';
import type { BCtx } from './buildings';

const H = DECK.H;
const W = DECK.HALF_W * 2;
const CONC = 0x9a9d9f, DARK = 0x767a80, STEEL = 0xa8adb3, YEL = 0xe8ba22;

function beamGeo(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 7);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  g.applyMatrix4(m);
  g.translate(a.x, a.y, a.z);
  return finish(g, color);
}

/** Overhead green interstate highway gantry sign spanning across a highway. */
function gantrySign(c: BCtx, axis: 'x' | 'z', x: number, y: number, z: number, spanW: number, panelIdx: number) {
  const ch = c.chunk(x, z);
  const h = 8.4;
  for (const s of [-1, 1]) {
    const px = axis === 'x' ? x : x + s * (spanW / 2 + 1.2);
    const pz = axis === 'x' ? z + s * (spanW / 2 + 1.2) : z;
    c.b.add('propMetal', cyl(0.32, 0.4, h, px, y, pz, STEEL, 8), ch);
    c.world.addCircle(px, pz, 0.45, y + h, 'gantry', y);
  }
  if (axis === 'x') {
    c.b.add('propMetal', box(0.42, 0.65, spanW + 2.8, x, y + h - 0.5, z, STEEL), ch);
    c.b.add('propMetal', box(0.28, 0.28, spanW + 2.6, x, y + h - 1.5, z, STEEL), ch);
  } else {
    c.b.add('propMetal', box(spanW + 2.8, 0.65, 0.42, x, y + h - 0.5, z, STEEL), ch);
    c.b.add('propMetal', box(spanW + 2.6, 0.28, 0.28, x, y + h - 1.5, z, STEEL), ch);
  }
  const u = (panelIdx % 2) * 0.5, v = panelIdx < 2 ? 0.5 : 0;
  const uv: [number, number, number, number] = [u, v, 0.5, 0.5];
  if (axis === 'x') {
    c.b.add('hwSign', sign(12, 3.2, x - 0.28, y + h - 1.1, z, -Math.PI / 2, uv), ch);
    c.b.add('hwSign', sign(12, 3.2, x + 0.28, y + h - 1.1, z, Math.PI / 2, uv), ch);
  } else {
    c.b.add('hwSign', sign(12, 3.2, x, y + h - 1.1, z + 0.28, 0, uv), ch);
    c.b.add('hwSign', sign(12, 3.2, x, y + h - 1.1, z - 0.28, Math.PI, uv), ch);
  }
}

/** straight elevated deck along one axis at fixed height, with barriers and pillar supports */
function straight(c: BCtx, axis: 'x' | 'z', fixed: number, a0: number, a1: number, skip: [number, number][], bridge = false) {
  const ch = c.chunk(axis === 'x' ? (a0 + a1) / 2 : fixed, axis === 'x' ? fixed : (a0 + a1) / 2);
  const len = a1 - a0, mid = (a0 + a1) / 2;
  const yDeck = H + 0.02;
  const deckGeo = new THREE.BoxGeometry(axis === 'x' ? len : W, 0.9, axis === 'x' ? W : len);
  deckGeo.translate(axis === 'x' ? mid : fixed, H - 0.53, axis === 'x' ? fixed : mid);
  c.b.add('prop', finish(deckGeo, CONC), ch);
  if (axis === 'x') c.b.add('road', flat(a0, fixed - W / 2, a1, fixed + W / 2, yDeck, (px, pz) => [(pz - fixed + W / 2) / W, px / 12]), ch);
  else c.b.add('road', flat(fixed - W / 2, a0, fixed + W / 2, a1, yDeck, (px, pz) => [(px - fixed + W / 2) / W, pz / 12]), ch);
  // lane paint (cleanly lifted above deck surface)
  const paint = (off: number, color: number) => {
    if (axis === 'x') c.b.add('prop', box(len, 0.025, 0.22, mid, yDeck + 0.03, fixed + off, color), ch);
    else c.b.add('prop', box(0.22, 0.025, len, fixed + off, yDeck + 0.03, mid, color), ch);
  };
  paint(0, YEL); paint(-0.5, YEL); paint(-6, 0xdedede); paint(6, 0xdedede);
  // barriers + guardrails with openings for ramps/interchanges/bridge
  const segs: [number, number][] = [];
  const sortedSkip = [...skip].sort((a, b) => a[0] - b[0]);
  let cur = a0;
  for (const [s0, s1] of sortedSkip) { if (s0 > cur) segs.push([cur, s0]); cur = Math.max(cur, s1); }
  if (cur < a1) segs.push([cur, a1]);
  for (const [s0, s1] of segs) {
    const sl = s1 - s0, sm = (s0 + s1) / 2;
    for (const side of [-1, 1]) {
      const off = side * (W / 2 - 0.35);
      if (axis === 'x') {
        c.b.add('prop', box(sl, 1.15, 0.45, sm, H, fixed + off, CONC), ch);
        c.b.add('propMetal', box(sl, 0.12, 0.16, sm, H + 1.15, fixed + off, STEEL), ch);
        c.b.add('propMetal', box(sl, 0.06, 0.12, sm, H + 0.62, fixed + off, STEEL), ch);
        c.world.addBox(s0, s1, fixed + off - 0.65, fixed + off + 0.65, H + 1.6, 'guardrail', H - 0.6);
      } else {
        c.b.add('prop', box(0.45, 1.15, sl, fixed + off, H, sm, CONC), ch);
        c.b.add('propMetal', box(0.16, 0.12, sl, fixed + off, H + 1.15, sm, STEEL), ch);
        c.b.add('propMetal', box(0.12, 0.06, sl, fixed + off, H + 0.62, sm, STEEL), ch);
        c.world.addBox(fixed + off - 0.65, fixed + off + 0.65, s0, s1, H + 1.6, 'guardrail', H - 0.6);
      }
    }
  }
  // supports + highway lamps
  const step = bridge ? 48 : 30;
  const n = Math.floor(len / step);
  for (let i = 0; i <= n; i++) {
    const at = a0 + (i / Math.max(1, n)) * len;
    if (segSkip(at, skip)) continue;
    const px = axis === 'x' ? at : fixed, pz = axis === 'x' ? fixed : at;
    if (!bridge) {
      for (const side of [-1, 1]) {
        const ox = axis === 'x' ? 0 : side * (W / 2 - 1.6), oz = axis === 'x' ? side * (W / 2 - 1.6) : 0;
        c.b.add('prop', cyl(1.05, 1.35, H - 0.9, px + ox, 0, pz + oz, DARK, 10), ch);
        c.b.add('prop', box(1.6, 0.7, 1.6, px + ox, H - 1.2, pz + oz, CONC), ch);
        c.world.addCircle(px + ox, pz + oz, 1.3, H, 'pillar');
      }
    }
    if (i % 2 === 0) {
      const side = i % 4 === 0 ? 1 : -1;
      const lx = axis === 'x' ? at : fixed + side * (W / 2 - 0.5);
      const lz = axis === 'x' ? fixed + side * (W / 2 - 0.5) : at;
      c.b.add('propMetal', cyl(0.11, 0.16, 9, lx, H, lz, STEEL, 8), ch);
      const dx = axis === 'x' ? 0 : -side, dz = axis === 'x' ? -side : 0;
      c.b.add('propMetal', box(axis === 'x' ? 2.6 : 0.14, 0.14, axis === 'x' ? 0.14 : 2.6, lx + dx * 1.3, H + 8.9, lz + dz * 1.3, STEEL), ch);
      c.b.add('prop', box(0.7, 0.2, 0.9, lx + dx * 2.5, H + 8.7, lz + dz * 2.5, 0xfff0c0), ch);
      c.b.add('emit', box(0.6, 0.06, 0.75, lx + dx * 2.5, H + 8.6, lz + dz * 2.5, 0xffffff), ch);
      c.lampBulbs.push({ x: lx + dx * 2.5, y: H + 8.5, z: lz + dz * 2.5 });
    }
  }
  c.mapRects.push({ x0: axis === 'x' ? a0 : fixed - W / 2, z0: axis === 'x' ? fixed - W / 2 : a0, x1: axis === 'x' ? a1 : fixed + W / 2, z1: axis === 'x' ? fixed + W / 2 : a1, c: '#5a616d' });
}
function segSkip(at: number, skip: [number, number][]) { return skip.some(([a, b]) => at > a - 2 && at < b + 2); }

function ramp(c: BCtx, axis: 'x' | 'z', fixed: number, lo: number, hi: number, openTop = false, hLo = 0, hHi = H) {
  const run = Math.abs(hi - lo), dH = hHi - hLo;
  const theta = Math.atan2(dH, run);
  const L = Math.hypot(dH, run);
  const mid = (lo + hi) / 2;
  const midY = (hLo + hHi) / 2;
  const g = new THREE.BoxGeometry(axis === 'x' ? L : W, 0.9, axis === 'x' ? W : L);
  const dir = Math.sign(hi - lo);
  if (axis === 'x') g.rotateZ(dir * theta); else g.rotateX(-dir * theta);
  g.translate(axis === 'x' ? mid : fixed, midY - 0.42, axis === 'x' ? fixed : mid);
  c.b.add('prop', finish(g, 0x3b3e44), c.chunk(axis === 'x' ? mid : fixed, axis === 'x' ? fixed : mid));
  // barriers along ramp sides
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5, t1 = (i + 1) / 5;
    const a0 = lo + (hi - lo) * t0, a1 = lo + (hi - lo) * t1;
    const y0 = hLo + dH * t0, y1 = hLo + dH * t1;
    const am = (a0 + a1) / 2, hm = (y0 + y1) / 2, Ls = Math.hypot(a1 - a0, y1 - y0);
    for (const side of [-1, 1]) {
      const bg = new THREE.BoxGeometry(axis === 'x' ? Ls : 0.4, 1.05, axis === 'x' ? 0.4 : Ls);
      if (axis === 'x') bg.rotateZ(dir * theta); else bg.rotateX(-dir * theta);
      bg.translate(axis === 'x' ? am : fixed + side * (W / 2 - 0.3), hm + 0.5, axis === 'x' ? fixed + side * (W / 2 - 0.3) : am);
      c.b.add('prop', finish(bg, CONC), c.chunk(axis === 'x' ? am : fixed, axis === 'x' ? fixed : am));
    }
  }
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    const a = lo + (hi - lo) * t, h = hLo + dH * t;
    const px = axis === 'x' ? a : fixed, pz = axis === 'x' ? fixed : a;
    if (h > 1.6) {
      c.b.add('prop', cyl(0.75, 0.95, h, px + (axis === 'x' ? 0 : 7), 0, pz + (axis === 'x' ? 7 : 0), DARK, 8), c.chunk(px, pz));
      c.b.add('prop', cyl(0.75, 0.95, h, px - (axis === 'x' ? 0 : 7), 0, pz - (axis === 'x' ? 7 : 0), DARK, 8), c.chunk(px, pz));
    }
  }
  c.mapRects.push({ x0: axis === 'x' ? Math.min(lo, hi) : fixed - W / 2, z0: axis === 'x' ? fixed - W / 2 : Math.min(lo, hi), x1: axis === 'x' ? Math.max(lo, hi) : fixed + W / 2, z1: axis === 'x' ? fixed + W / 2 : Math.max(lo, hi), c: '#6e7582' });
  void openTop;
}

/** Long cable-stayed Ocean Causeway Bridge leading south across the bay to Nova Keys Resort Island. */
function bridge(c: BCtx) {
  const { x: x0, z0, z1 } = DECK.BRIDGE;
  const flatEnd = z1 - 150;
  straight(c, 'z', x0, z0, flatEnd, [], true);
  // Smooth descent ramp onto Nova Keys Island
  ramp(c, 'z', x0, z1, flatEnd, true, 1.8, H);
  // Three signature cable-stayed pylons spanning the bay
  for (const tz of [820, 1220, 1620]) {
    const ch = c.chunk(x0, tz);
    for (const side of [-1, 1]) {
      const px = x0 + side * (W / 2 + 1.5);
      c.b.add('prop', box(2.8, 42, 2.8, px, -2, tz, 0xe4e8ec), ch);
      c.b.add('prop', box(3.6, 1.4, 3.6, px, 39.5, tz, 0xc8cdd1), ch);
      c.b.add('red', cyl(0.45, 0.45, 1.4, px, 41, tz, 0xff3030, 8), ch);
      c.world.addBox(px - 1.4, px + 1.4, tz - 1.4, tz + 1.4, 42);
    }
    c.b.add('prop', box(W + 6, 2.0, 2.6, x0, 32, tz, 0xe4e8ec), ch);
    c.b.add('prop', box(W + 5, 1.4, 2.0, x0, 20, tz, 0xd8dde2), ch);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const dz = 10 + i * 11;
        for (const dir of [-1, 1]) {
          const bz = tz + dir * dz;
          if (bz < z0 + 6 || bz > flatEnd - 6) continue;
          const a = new THREE.Vector3(x0 + side * (W / 2 + 1.2), 33 - i * 0.9, tz);
          const b = new THREE.Vector3(x0 + side * (W / 2 - 0.6), H + 0.4, bz);
          c.b.add('propMetal', beamGeo(a, b, 0.16, 0xd6dade), ch);
        }
      }
    }
  }
  // Support piers in the ocean
  for (let z = z0 + 60; z < flatEnd; z += 90) {
    const ch = c.chunk(x0, z);
    c.b.add('prop', box(W - 2, H + 2, 2.8, x0, -2, z, DARK), ch);
  }
  gantrySign(c, 'z', x0, H, z0 + 40, W, 2);
}

/** Splits [a0, a1] into non-overlapping sub-intervals outside sorted [cut0, cut1] gaps. */
function subtractSpans(a0: number, a1: number, gaps: [number, number][]): [number, number][] {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cur = a0;
  for (const [g0, g1] of sorted) {
    if (g1 <= cur || g0 >= a1) continue;
    if (g0 > cur + 1) out.push([cur, Math.min(g0, a1)]);
    cur = Math.max(cur, g1);
  }
  if (cur < a1 - 1) out.push([cur, a1]);
  return out;
}

/** Builds the 15-mile outer expressway & beltway highway network with clean non-overlapping intersections and exit openings. */
function buildOuterHighways(c: BCtx) {
  // Collect all perpendicular highway crossings so asphalt strips, medians, and guardrails never overlap awkwardly
  const crossings: { x: number; z: number; halfWx: number; halfWz: number }[] = [];
  const seenCross = new Set<string>();
  for (const hx of OUTER_HIGHWAYS) {
    if (hx.axis !== 'x') continue;
    for (const hz of OUTER_HIGHWAYS) {
      if (hz.axis !== 'z') continue;
      if (hz.fixed >= hx.a0 - 20 && hz.fixed <= hx.a1 + 20 && hx.fixed >= hz.a0 - 20 && hx.fixed <= hz.a1 + 20) {
        const key = `${Math.round(hz.fixed)}|${Math.round(hx.fixed)}`;
        if (!seenCross.has(key)) {
          seenCross.add(key);
          crossings.push({ x: hz.fixed, z: hx.fixed, halfWx: hz.halfW, halfWz: hx.halfW });
        }
      }
    }
  }

  for (const hw of OUTER_HIGHWAYS) {
    const hwW = hw.halfW * 2;
    // Build road-level cutout gaps for perpendicular highway junctions
    const crossGaps: [number, number][] = [];
    for (const cr of crossings) {
      const pos = hw.axis === 'x' ? cr.x : cr.z;
      const otherPos = hw.axis === 'x' ? cr.z : cr.x;
      if (Math.abs(otherPos - hw.fixed) > 28) continue;
      const pad = (hw.axis === 'x' ? cr.halfWx : cr.halfWz) + 2;
      if (pos + pad >= hw.a0 && pos - pad <= hw.a1) {
        crossGaps.push([pos - pad, pos + pad]);
      }
    }
    // Build side-guardrail cutout gaps for exit off-ramp spurs so barriers never slice across exits
    const sideExitGapsPos: [number, number][] = [];
    const sideExitGapsNeg: [number, number][] = [];
    for (const ex of HIGHWAY_EXITS) {
      if (ex.axis !== hw.axis) continue;
      const onRoad = hw.axis === 'x' ? Math.abs(ex.z - hw.fixed) < 28 : Math.abs(ex.x - hw.fixed) < 28;
      if (!onRoad) continue;
      const pos = hw.axis === 'x' ? ex.x : ex.z;
      if (ex.rampDir > 0) sideExitGapsPos.push([pos - 22, pos + 22]);
      else sideExitGapsNeg.push([pos - 22, pos + 22]);
    }

    // Sub-spans of clean highway asphalt (stopping cleanly at every perpendicular intersection apron!)
    const roadSpans = subtractSpans(hw.a0, hw.a1, crossGaps);
    const segLen = 420;
    for (const [sp0, sp1] of roadSpans) {
      const total = sp1 - sp0;
      const count = Math.max(1, Math.ceil(total / segLen));
      for (let i = 0; i < count; i++) {
        const s0 = sp0 + (i / count) * total;
        const s1 = sp0 + ((i + 1) / count) * total;
        const sm = (s0 + s1) / 2;
        const sl = s1 - s0;
        const mx = hw.axis === 'x' ? sm : hw.fixed;
        const mz = hw.axis === 'x' ? hw.fixed : sm;
        const ch = c.chunk(mx, mz);
        const y = Math.max(0.18, terrainHeightAt(mx, mz) + 0.22);

        if (hw.axis === 'x') {
          c.b.add('road', flat(s0, hw.fixed - hw.halfW, s1, hw.fixed + hw.halfW, y, (px, pz) => [(pz - hw.fixed + hw.halfW) / hwW, px / 14]), ch);
          c.b.add('prop', box(sl, 0.55, 0.42, sm, y - 0.05, hw.fixed, 0xb5b9be), ch);
        } else {
          c.b.add('road', flat(hw.fixed - hw.halfW, s0, hw.fixed + hw.halfW, s1, y, (px, pz) => [(px - hw.fixed + hw.halfW) / hwW, pz / 14]), ch);
          c.b.add('prop', box(0.42, 0.55, sl, hw.fixed, y - 0.05, sm, 0xb5b9be), ch);
        }

        // Side guardrails only outside exit openings
        for (const side of [-1, 1] as const) {
          const exitGaps = side > 0 ? sideExitGapsPos : sideExitGapsNeg;
          const railSpans = subtractSpans(s0, s1, exitGaps);
          for (const [r0, r1] of railSpans) {
            const rm = (r0 + r1) / 2, rl = r1 - r0;
            if (hw.axis === 'x') {
              const bz = hw.fixed + side * (hw.halfW + 0.4);
              c.b.add('prop', box(rl, 0.85, 0.55, rm, y - 0.15, bz, 0xa8adb2), ch);
              c.b.add('propMetal', box(rl, 0.14, 0.12, rm, y + 0.52, bz, STEEL), ch);
            } else {
              const bx = hw.fixed + side * (hw.halfW + 0.4);
              c.b.add('prop', box(0.55, 0.85, rl, bx, y - 0.15, rm, 0xa8adb2), ch);
              c.b.add('propMetal', box(0.12, 0.14, rl, bx, y + 0.52, rm, STEEL), ch);
            }
          }
        }

        // Highway light poles spaced cleanly along the corridor
        if (i % 2 === 0 && sl > 90) {
          const lx = hw.axis === 'x' ? sm : hw.fixed;
          const lz = hw.axis === 'x' ? hw.fixed : sm;
          c.b.add('propMetal', cyl(0.12, 0.18, 10.5, lx, y, lz, STEEL, 6), ch);
          if (hw.axis === 'x') {
            c.b.add('propMetal', box(0.16, 0.16, 6.2, lx, y + 10.3, lz, STEEL), ch);
            c.b.add('emit', box(0.6, 0.1, 0.9, lx, y + 10.1, lz - 2.9, 0xffe8b0), ch);
            c.b.add('emit', box(0.6, 0.1, 0.9, lx, y + 10.1, lz + 2.9, 0xffe8b0), ch);
          } else {
            c.b.add('propMetal', box(6.2, 0.16, 0.16, lx, y + 10.3, lz, STEEL), ch);
            c.b.add('emit', box(0.9, 0.1, 0.6, lx - 2.9, y + 10.1, lz, 0xffe8b0), ch);
            c.b.add('emit', box(0.9, 0.1, 0.6, lx + 2.9, y + 10.1, lz, 0xffe8b0), ch);
          }
        }
      }
    }
    c.mapRects.push({
      x0: hw.axis === 'x' ? hw.a0 : hw.fixed - hw.halfW,
      z0: hw.axis === 'x' ? hw.fixed - hw.halfW : hw.a0,
      x1: hw.axis === 'x' ? hw.a1 : hw.fixed + hw.halfW,
      z1: hw.axis === 'x' ? hw.fixed + hw.halfW : hw.a1,
      c: '#6e798c',
    });
  }

  // Lay crisp single-layer intersection aprons at every highway-to-highway crossing (zero overlapping stripes!)
  for (const cr of crossings) {
    const ch = c.chunk(cr.x, cr.z);
    const y = Math.max(0.20, terrainHeightAt(cr.x, cr.z) + 0.24);
    const pw = cr.halfWx + 2.0;
    const pd = cr.halfWz + 2.0;
    c.b.add('inter', flat(cr.x - pw, cr.z - pd, cr.x + pw, cr.z + pd, y, (px, pz) => [(px - (cr.x - pw)) / (pw * 2), (pz - (cr.z - pd)) / (pd * 2)]), ch);
  }

  buildHighwayExits(c);
  buildHighwayBillboards(c);
}

/** Builds all 13 numbered Interstate Highway Exits matching real wooded US interstate gores (green EXIT + yellow OLD EXIT twin-post sign, yellow 9-dot diamond gore sign, white curbing & gore chevrons). */
function buildHighwayExits(c: BCtx) {
  for (let idx = 0; idx < HIGHWAY_EXITS.length; idx++) {
    const ex = HIGHWAY_EXITS[idx];
    const ch = c.chunk(ex.x, ex.z);
    const y = Math.max(0.18, terrainHeightAt(ex.x, ex.z) + 0.22);
    // Overhead green interstate exit gantry 42m ahead of the off-ramp spur
    const gx = ex.axis === 'x' ? ex.x - 42 : ex.x;
    const gz = ex.axis === 'z' ? ex.z + 42 : ex.z;
    gantrySign(c, ex.axis, gx, y, gz, 30, ex.panelIdx);

    // UV cell for green EXIT + yellow OLD EXIT sign (cycles across 127A / 104B / 218A)
    const signCell = idx % 3;
    const exitUv: [number, number, number, number] =
      signCell === 0 ? [0, 0.5, 0.5, 0.5] : signCell === 1 ? [0.5, 0.5, 0.5, 0.5] : [0, 0, 0.5, 0.5];
    const diamondUv: [number, number, number, number] = [0.5, 0, 0.5, 0.5];

    // Paved off-ramp apron branching smoothly off the expressway shoulder + realistic V-gore island
    if (ex.axis === 'x') {
      const zStart = ex.z + ex.rampDir * 15;
      const zEnd = ex.z + ex.rampDir * 78;
      const z0 = Math.min(zStart, zEnd), z1 = Math.max(zStart, zEnd);
      c.b.add('road', flat(ex.x - 14, z0, ex.x + 14, z1, y, (px, pz) => [(px - (ex.x - 14)) / 28, pz / 12]), ch);

      // Painted white gore nose & diagonal white chevron stripes on asphalt
      const noseX = ex.x - 15.5;
      const noseZ = ex.z + ex.rampDir * 15.6;
      c.b.add('prop', box(11.5, 0.03, 0.34, noseX + 1.5, y + 0.04, ex.z + ex.rampDir * 14.8, 0xf1f5f9), ch);
      for (let k = 0; k < 4; k++) {
        c.b.add('prop', box(3.8 - k * 0.55, 0.03, 0.28, noseX + k * 2.1, y + 0.04, noseZ + ex.rampDir * (1.2 + k * 2.2), 0xeef2f6, ex.rampDir * 0.55), ch);
      }

      // Grassy gore median island bordered with white concrete curbing
      const islX = ex.x - 20.5;
      const islZ = ex.z + ex.rampDir * 24.5;
      c.b.add('prop', box(11.6, 0.26, 15.0, islX, y - 0.06, islZ, 0xdfe3e8), ch);
      c.b.add('prop', box(10.8, 0.30, 14.2, islX, y - 0.02, islZ, 0x5c7c34), ch);

      // Twin galvanized steel posts + green EXIT 127A / yellow OLD EXIT 52A sign facing oncoming highway traffic
      const sx = islX + 0.5, sz = islZ;
      for (const po of [-1.05, 1.05]) {
        c.b.add('propMetal', cyl(0.11, 0.13, 3.6, sx, y + 0.05, sz + po, 0x7b8590, 6), ch);
      }
      c.b.add('exitSign', sign(3.6, 3.5, sx + 0.14, y + 4.5, sz, Math.PI / 2, exitUv), ch);
      c.b.add('exitSign', sign(3.6, 3.5, sx - 0.14, y + 4.5, sz, -Math.PI / 2, exitUv), ch);

      // Yellow 9-dot diamond gore marker sign on single post right at the V-tip (matching reference photo!)
      const dx = ex.x - 15.2, dz = ex.z + ex.rampDir * 17.8;
      c.b.add('propMetal', cyl(0.065, 0.08, 1.75, dx, y + 0.05, dz, 0x85909b, 6), ch);
      const dFront = sign(1.55, 1.55, 0, 0, 0, 0, diamondUv);
      dFront.rotateZ(Math.PI / 4);
      dFront.rotateY(Math.PI / 2);
      dFront.translate(dx + 0.09, y + 2.15, dz);
      c.b.add('exitSign', dFront, ch);
      const dBack = sign(1.55, 1.55, 0, 0, 0, 0, diamondUv);
      dBack.rotateZ(Math.PI / 4);
      dBack.rotateY(-Math.PI / 2);
      dBack.translate(dx - 0.09, y + 2.15, dz);
      c.b.add('exitSign', dBack, ch);

      c.mapRects.push({ x0: ex.x - 15, z0, x1: ex.x + 15, z1, c: '#7d889c' });
    } else {
      const xStart = ex.x + ex.rampDir * 15;
      const xEnd = ex.x + ex.rampDir * 78;
      const x0 = Math.min(xStart, xEnd), x1 = Math.max(xStart, xEnd);
      c.b.add('road', flat(x0, ex.z - 14, x1, ex.z + 14, y, (px, pz) => [(pz - (ex.z - 14)) / 28, px / 12]), ch);

      // Painted white gore nose & diagonal white chevron stripes
      const noseX = ex.x + ex.rampDir * 15.6;
      const noseZ = ex.z + 15.5;
      c.b.add('prop', box(0.34, 0.03, 11.5, ex.x + ex.rampDir * 14.8, y + 0.04, noseZ - 1.5, 0xf1f5f9), ch);
      for (let k = 0; k < 4; k++) {
        c.b.add('prop', box(0.28, 0.03, 3.8 - k * 0.55, noseX + ex.rampDir * (1.2 + k * 2.2), y + 0.04, noseZ - k * 2.1, 0xeef2f6, ex.rampDir * 0.55), ch);
      }

      // Grassy gore median island with white curbing
      const islX = ex.x + ex.rampDir * 24.5;
      const islZ = ex.z + 20.5;
      c.b.add('prop', box(15.0, 0.26, 11.6, islX, y - 0.06, islZ, 0xdfe3e8), ch);
      c.b.add('prop', box(14.2, 0.30, 10.8, islX, y - 0.02, islZ, 0x5c7c34), ch);

      // Twin posts + green EXIT / yellow OLD EXIT sign facing oncoming highway traffic
      const sx = islX, sz = islZ - 0.5;
      for (const po of [-1.05, 1.05]) {
        c.b.add('propMetal', cyl(0.11, 0.13, 3.6, sx + po, y + 0.05, sz, 0x7b8590, 6), ch);
      }
      c.b.add('exitSign', sign(3.6, 3.5, sx, y + 4.5, sz + 0.14, 0, exitUv), ch);
      c.b.add('exitSign', sign(3.6, 3.5, sx, y + 4.5, sz - 0.14, Math.PI, exitUv), ch);

      // Yellow 9-dot diamond gore marker sign right at the V-tip
      const dx = ex.x + ex.rampDir * 17.8, dz = ex.z + 15.2;
      c.b.add('propMetal', cyl(0.065, 0.08, 1.75, dx, y + 0.05, dz, 0x85909b, 6), ch);
      const dFront = sign(1.55, 1.55, 0, 0, 0, 0, diamondUv);
      dFront.rotateZ(Math.PI / 4);
      dFront.translate(dx, y + 2.15, dz + 0.09);
      c.b.add('exitSign', dFront, ch);
      const dBack = sign(1.55, 1.55, 0, 0, 0, 0, diamondUv);
      dBack.rotateZ(Math.PI / 4);
      dBack.rotateY(Math.PI);
      dBack.translate(dx, y + 2.15, dz - 0.09);
      c.b.add('exitSign', dBack, ch);

      c.mapRects.push({ x0, z0: ex.z - 15, x1, z1: ex.z + 15, c: '#7d889c' });
    }
  }
}

/** Builds grounded steel double-sided roadside Highway Billboards along all expressways and ring approaches. */
function buildHighwayBillboards(c: BCtx) {
  const spots: [number, number, number, number][] = [
    // Inner Ring & Airport Corridor (I-95 East)
    [980, -34, 0, 0], [1820, 34, Math.PI, 1], [3480, -34, 0, 2], [4520, 34, Math.PI, 3],
    [5720, -34, 0, 4], [7480, 34, Math.PI, 5], [9100, -34, 0, 1],
    // West Coastal Freeway (I-95 West)
    [-980, -34, 0, 2], [-1850, 34, Math.PI, 3], [-3200, -34, 0, 4], [-4400, 34, Math.PI, 5],
    [-6200, -34, 0, 0], [-8600, 34, Math.PI, 2],
    // Alpine North Freeway (I-105 North)
    [34, -1080, -Math.PI / 2, 1], [-34, -2200, Math.PI / 2, 4], [34, -3950, -Math.PI / 2, 0],
    [-34, -6100, Math.PI / 2, 3], [34, -7150, -Math.PI / 2, 5],
    // Northern & Side I-405 Beltway
    [-1600, -5236, 0, 2], [1850, -5164, Math.PI, 0], [-3600, -5236, 0, 5], [3600, -5164, Math.PI, 1],
    [-5236, -2400, Math.PI / 2, 3], [5236, -2200, -Math.PI / 2, 4],
    // National Parks Scenic Hwy 18 & Pacific Coast Route 1
    [-3400, -7834, 0, 1], [3400, -7834, 0, 2], [-2200, 2234, Math.PI, 4], [-5400, 2166, 0, 0],
    // Near Core Downtown Ring Approaches
    [-560, -674, 0, 3], [480, -674, 0, 5], [-674, 240, Math.PI / 2, 1], [674, -220, -Math.PI / 2, 2],
  ];

  for (const [bx, bz, yaw, adIdx] of spots) {
    const ch = c.chunk(bx, bz);
    const gy = Math.max(0.02, terrainHeightAt(bx, bz));
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const tx = (lx: number, lz: number) => bx + lx * cosY - lz * sinY;
    const tz = (lx: number, lz: number) => bz + lx * sinY + lz * cosY;

    // Grounded concrete footing + twin steel support columns
    c.b.add('prop', box(9.2, 1.4, 2.2, bx, gy - 0.85, bz, 0x888d94, yaw), ch);
    for (const sx of [-3.6, 3.6]) {
      c.b.add('propMetal', cyl(0.38, 0.46, 13.5, tx(sx, 0), gy - 0.2, tz(sx, 0), 0x4b535c, 8), ch);
    }
    // Steel frame housing + catwalk + floodlight bar
    c.b.add('propMetal', box(15.6, 5.8, 0.85, bx, gy + 11.4, bz, 0x262c34, yaw), ch);
    c.b.add('propMetal', box(15.8, 0.16, 1.9, bx, gy + 11.15, bz, 0x5c646e, yaw), ch);
    for (const lx of [-5.2, 0, 5.2]) {
      c.b.add('emit', box(0.85, 0.18, 0.25, tx(lx, 1.05), gy + 17.35, tz(lx, 1.05), 0xfff0c8, yaw), ch);
      c.b.add('emit', box(0.85, 0.18, 0.25, tx(lx, -1.05), gy + 17.35, tz(lx, -1.05), 0xfff0c8, yaw), ch);
    }
    // Double-sided billboard artwork from ad atlas
    const col = adIdx % 3;
    const row = Math.floor(adIdx / 3) % 2;
    const uv: [number, number, number, number] = [col / 3, row / 2, 1 / 3, 0.5];
    c.b.add('ad', sign(14.8, 5.1, tx(0, 0.48), gy + 14.3, tz(0, 0.48), yaw, uv), ch);
    c.b.add('ad', sign(14.8, 5.1, tx(0, -0.48), gy + 14.3, tz(0, -0.48), yaw + Math.PI, uv), ch);
    c.world.addBox(bx - 4.4, bx + 4.4, bz - 1.4, bz + 1.4, gy + 17.5);
  }
}

/** decorative heavy infrastructure inside / around the city */
function extras(c: BCtx) {
  // monorail viaduct along the eastern edge
  const zs = -520, ze = 520, mx = 470;
  for (let z = zs; z <= ze; z += 30) {
    const ch = c.chunk(mx, z);
    c.b.add('prop', box(2.4, 9, 2.4, mx, 0, z, 0xa8adb2), ch);
    c.b.add('prop', box(4.6, 0.8, 3, mx, 9, z, 0x8f959b), ch);
    c.world.addBox(mx - 1.2, mx + 1.2, z - 1.2, z + 1.2, 9);
  }
  c.b.add('prop', box(7, 1.0, ze - zs, mx, 9.8, 0, 0xb9bec3), c.chunk(mx, 0));
  c.b.add('propMetal', box(0.3, 0.4, ze - zs, mx - 2.8, 11.1, 0, 0x8a9096), c.chunk(mx, 0));
  c.b.add('propMetal', box(0.3, 0.4, ze - zs, mx + 2.8, 11.1, 0, 0x8a9096), c.chunk(mx, 0));
  c.mapRects.push({ x0: mx - 4, z0: zs, x1: mx + 4, z1: ze, c: '#767b82' });
  // monorail train
  for (let i = 0; i < 4; i++) {
    const z = -220 + i * 17;
    const ch = c.chunk(mx, z);
    c.b.add('propMetal', box(5.6, 3.2, 15, mx, 11.1, z, 0xe4e8ec), ch);
    c.b.add('glass', box(5.7, 1.1, 12.6, mx, 12.4, z, 0x1d2f3c), ch);
    c.b.add('emit', box(5.8, 0.26, 12.4, mx, 13.1, z, 0x8fd8ff), ch);
    c.b.add('prop', box(5.4, 0.4, 14.6, mx, 10.9, z, 0x3f5c74), ch);
  }
  // radio tower on the industrial block
  const rx = 288, rz = -342;
  for (let i = 0; i < 12; i++) {
    const y = i * 7.6, w = 7 - i * 0.45;
    c.b.add('propMetal', box(w, 7.6, w * 0.3, rx, y, rz, 0xc0c5c9), c.chunk(rx, rz));
    c.b.add('propMetal', box(w * 0.3, 7.6, w, rx, y, rz, 0xc0c5c9), c.chunk(rx, rz));
    if (i % 2) c.b.add('propMetal', box(w + 1.8, 0.24, 0.24, rx, y + 5, rz, 0xb0b5b9), c.chunk(rx, rz));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    c.b.add('red', cyl(1.8, 1.8, 2, rx, 22 + i * 15, rz, 0xffffff, 12), c.chunk(rx, rz));
    c.b.add('red', cyl(0.5, 0.5, 3.4, rx + Math.cos(a) * 3, 50, rz + Math.sin(a) * 3, 0xff2a2a, 8), c.chunk(rx, rz));
  }
  c.b.add('red', cyl(0.6, 0.9, 12, rx, 91, rz, 0xff3030, 8), c.chunk(rx, rz));
  c.world.addCircle(rx, rz, 4, 8, 'tower');
  // water tower
  const wx = 216, wz = 288;
  for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) c.b.add('propMetal', box(0.6, 15, 0.6, wx + ox, 0, wz + oz, 0x9aa0a5), c.chunk(wx, wz));
  c.b.add('propMetal', cyl(6, 6, 8, wx, 14, wz, 0xb7bdc2, 16), c.chunk(wx, wz));
  c.b.add('propMetal', cyl(6.2, 6.2, 0.4, wx, 22, wz, 0x8f959a, 16), c.chunk(wx, wz));
  c.b.add('prop', cone2(6.3, 3, wx, 22.4, wz, 0x8f959a), c.chunk(wx, wz));
  c.mapRects.push({ x0: wx - 7, z0: wz - 7, x1: wx + 7, z1: wz + 7, c: '#9aa0a5' });
  // pedestrian skybridges over downtown streets (anchored to ground with piers at y = -0.3)
  for (const [x, z] of [[-171, -57], [171, 57]]) {
    const ch = c.chunk(x, z);
    c.b.add('glass', box(24, 3.2, 3.4, x, 6.2, z, 0x24404f), ch);
    c.b.add('prop', box(24, 0.5, 4.2, x, 5.9, z, 0xb5babf), ch);
    c.b.add('prop', box(24, 0.4, 4.2, x, 9.2, z, 0xb5babf), ch);
    c.b.add('emit', box(22, 0.12, 0.3, x, 8.1, z + 1.6, 0x9fd8f0), ch);
    c.b.add('emit', box(22, 0.12, 0.3, x, 8.1, z - 1.6, 0x9fd8f0), ch);
    for (const ox of [-10, 10]) {
      c.b.add('prop', box(1.5, 6.4, 1.5, x + ox, -0.3, z, 0x9a9fa4), ch);
      c.world.addBox(x + ox - 0.75, x + ox + 0.75, z - 0.75, z + 0.75, 6);
    }
    c.mapRects.push({ x0: x - 12, z0: z - 2, x1: x + 12, z1: z + 2, c: '#8fa5b0' });
  }

  // ── 1. MIAMI METROMOVER ELEVATED TRANSIT STATIONS (grounded glass-and-concrete platforms) ──
  for (const sz of [-240, 0, 240]) {
    const ch = c.chunk(mx, sz);
    // Boarding deck + mezzanine concourse
    c.b.add('prop', box(12.4, 0.85, 32, mx, 9.8, sz, 0xd4d9df), ch);
    c.b.add('propMetal', box(12.8, 0.35, 32.4, mx, 10.65, sz, 0x3b4856), ch);
    // Glass safety platform screens & curved architectural steel roof ribs
    for (const s of [-1, 1]) {
      c.b.add('glass', box(0.25, 2.6, 30, mx + s * 5.8, 10.9, sz, 0x26485c), ch);
      c.b.add('propMetal', box(0.38, 0.32, 31.6, mx + s * 5.9, 13.6, sz, 0x4b5a69), ch);
      c.b.add('emit', box(0.22, 0.24, 28, mx + s * 6.05, 13.9, sz, 0x38bdf8), ch);
    }
    // Canopy roof & ribs
    c.b.add('propMetal', box(13.6, 0.45, 33, mx, 14.3, sz, 0xcbd2da), ch);
    for (let rib = -14; rib <= 14; rib += 7) {
      c.b.add('propMetal', box(13.2, 0.55, 0.42, mx, 13.85, sz + rib, 0x62707e), ch);
      for (const s of [-1, 1]) {
        c.b.add('propMetal', box(0.34, 3.6, 0.34, mx + s * 5.8, 10.6, sz + rib, 0x566472), ch);
      }
    }
    // Grounded glass elevator & stair core anchored below grade (y = -0.35 .. 10.2)
    const ex = mx - 6.8;
    c.b.add('prop', box(4.6, 10.55, 7.2, ex, -0.35, sz, 0x9ca4ad), ch);
    c.b.add('glass', box(4.8, 8.4, 5.2, ex, 1.1, sz, 0x24465a), ch);
    c.b.add('emit', box(4.9, 0.38, 4.6, ex, 9.7, sz, 0x7dd3fc), ch);
    c.world.addBox(ex - 2.3, ex + 2.3, sz - 3.6, sz + 3.6, 10.2);
    c.mapRects.push({ x0: mx - 9.5, z0: sz - 16, x1: mx + 6.8, z1: sz + 16, c: '#3b82f6' });
  }

  // ── 2. NYC / CHICAGO RIVETED STEEL THROUGH-TRUSS ARCH BRIDGES (gateway landmarks) ──
  const buildSteelTrussBridge = (axis: 'x' | 'z', cx: number, cz: number, span: number, width: number) => {
    const ch = c.chunk(cx, cz);
    const baseY = Math.max(0.05, terrainHeightAt(cx, cz));
    const deckH = baseY + 0.25;
    const halfS = span / 2;
    const halfW = width / 2;
    const trussCol = 0x5a6874;
    const rivetCol = 0x3f4a54;
    const segs = 8;
    const segL = span / segs;

    // Grounded stone & concrete end abutments extending below terrain
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) {
        const ax = axis === 'z' ? cx + side * (halfW + 1.2) : cx + end * halfS;
        const az = axis === 'z' ? cz + end * halfS : cz + side * (halfW + 1.2);
        c.b.add('prop', box(3.2, 5.4, 3.2, ax, baseY - 1.2, az, 0x8b8f94), ch);
        c.world.addBox(ax - 1.6, ax + 1.6, az - 1.6, az + 1.6, baseY + 4.2);
      }
    }

    // Steel parabolic arch ribs, vertical hangers & overhead portal bracing
    for (const side of [-1, 1]) {
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const u0 = -halfS + t0 * span;
        const u1 = -halfS + t1 * span;
        const h0 = 3.2 + Math.sin(t0 * Math.PI) * 11.5;
        const h1 = 3.2 + Math.sin(t1 * Math.PI) * 11.5;
        const p0 = axis === 'z'
          ? new THREE.Vector3(cx + side * (halfW + 0.9), deckH + h0, cz + u0)
          : new THREE.Vector3(cx + u0, deckH + h0, cz + side * (halfW + 0.9));
        const p1 = axis === 'z'
          ? new THREE.Vector3(cx + side * (halfW + 0.9), deckH + h1, cz + u1)
          : new THREE.Vector3(cx + u1, deckH + h1, cz + side * (halfW + 0.9));
        c.b.add('propMetal', beamGeo(p0, p1, 0.42, trussCol), ch);
        // Vertical post + diagonal web strut
        const b0 = axis === 'z'
          ? new THREE.Vector3(cx + side * (halfW + 0.9), deckH, cz + u0)
          : new THREE.Vector3(cx + u0, deckH, cz + side * (halfW + 0.9));
        const b1 = axis === 'z'
          ? new THREE.Vector3(cx + side * (halfW + 0.9), deckH, cz + u1)
          : new THREE.Vector3(cx + u1, deckH, cz + side * (halfW + 0.9));
        if (i > 0) c.b.add('propMetal', beamGeo(b0, p0, 0.24, rivetCol), ch);
        c.b.add('propMetal', beamGeo(i % 2 === 0 ? b0 : p0, i % 2 === 0 ? p1 : b1, 0.18, trussCol), ch);
      }
      // Lower chord girder resting flush on abutments
      if (axis === 'z') {
        c.b.add('propMetal', box(0.95, 1.1, span + 2, cx + side * (halfW + 0.9), deckH, cz, rivetCol), ch);
      } else {
        c.b.add('propMetal', box(span + 2, 1.1, 0.95, cx, deckH, cz + side * (halfW + 0.9), rivetCol), ch);
      }
    }
    // Overhead lateral cross-bracing between left & right arches
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const u = -halfS + t * span;
      const archY = deckH + 3.2 + Math.sin(t * Math.PI) * 11.5;
      if (archY > deckH + 7.2) {
        const a = axis === 'z'
          ? new THREE.Vector3(cx - (halfW + 0.9), archY, cz + u)
          : new THREE.Vector3(cx + u, archY, cz - (halfW + 0.9));
        const b = axis === 'z'
          ? new THREE.Vector3(cx + (halfW + 0.9), archY, cz + u)
          : new THREE.Vector3(cx + u, archY, cz + (halfW + 0.9));
        c.b.add('propMetal', beamGeo(a, b, 0.24, rivetCol), ch);
        if (i === Math.floor(segs / 2)) {
          c.b.add('emit', box(axis === 'z' ? 4.2 : 0.4, 0.35, axis === 'z' ? 0.4 : 4.2, cx, archY - 0.5, cz, 0xffd166), ch);
        }
      }
    }
    void segL;
  };
  buildSteelTrussBridge('z', 0, -860, 56, 26);
  buildSteelTrussBridge('x', -860, 0, 56, 26);

  // ── 3. TOKYO / LONDON GLASS BRT TRANSIT SHELTERS & METRO ENTRANCE KIOSKS ──
  const transitStops: [number, number, number][] = [
    [-108, -14, 0], [108, 14, Math.PI], [-14, 126, Math.PI / 2],
    [224, -14, 0], [-224, 14, Math.PI], [108, -228, Math.PI / 2],
  ];
  for (const [bx, bz, yaw] of transitStops) {
    const ch = c.chunk(bx, bz);
    const gy = Math.max(0, terrainHeightAt(bx, bz));
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const tx = (lx: number, lz: number) => bx + lx * cosY - lz * sinY;
    const tz = (lx: number, lz: number) => bz + lx * sinY + lz * cosY;
    // Grounded concrete pad extending below grade (y = gy - 0.2 .. gy + 0.14)
    c.b.add('prop', box(5.8, 0.34, 2.3, bx, gy - 0.2, bz, 0xbec4cb, yaw), ch);
    // Steel roof columns & cantilevered glass canopy
    for (const sx of [-2.4, 0, 2.4]) {
      c.b.add('propMetal', box(0.14, 2.85, 0.14, tx(sx, -0.78), gy + 0.08, tz(sx, -0.78), 0x262d36, yaw), ch);
    }
    c.b.add('propMetal', box(5.6, 0.14, 2.1, tx(0, 0.04), gy + 2.88, tz(0, 0.04), 0x2b3440, yaw), ch);
    c.b.add('glass', box(5.0, 2.5, 0.08, tx(0, -0.78), gy + 0.24, tz(0, -0.78), 0x35586b, yaw), ch);
    // Backlit city route map display + bench
    c.b.add('propMetal', box(1.2, 2.35, 0.24, tx(2.3, -0.15), gy + 0.14, tz(2.3, -0.15), 0x1e252e, yaw), ch);
    c.b.add('emit', box(0.95, 1.65, 0.27, tx(2.3, -0.15), gy + 0.56, tz(2.3, -0.15), 0xbae6fd, yaw), ch);
    c.b.add('prop', box(2.6, 0.1, 0.48, tx(-0.6, -0.36), gy + 0.54, tz(-0.6, -0.36), 0x7c5838, yaw), ch);
    c.b.add('propMetal', box(0.1, 0.44, 0.4, tx(-1.6, -0.36), gy + 0.12, tz(-1.6, -0.36), 0x262d36, yaw), ch);
    c.b.add('propMetal', box(0.1, 0.44, 0.4, tx(0.4, -0.36), gy + 0.12, tz(0.4, -0.36), 0x262d36, yaw), ch);
  }

  // ── 4. PORT CONTAINER GANTRY CRANES, ELECTRICAL SUBSTATION & TOWER CRANE (Industrial District) ──
  // Two iconic ship-to-shore maritime gantry cranes along the eastern port basin
  for (const gz of [-340, -255]) {
    const gx = 378;
    const ch = c.chunk(gx, gz);
    const craneCol = 0xd94832;
    const railCol = 0x3c434c;
    // Grounded concrete rail footings
    for (const dx of [-6.5, 6.5]) {
      c.b.add('prop', box(1.8, 0.8, 18, gx + dx, -0.35, gz, 0x8d939a), ch);
      for (const dz of [-6, 6]) {
        c.b.add('propMetal', box(1.3, 28, 1.3, gx + dx, 0.2, gz + dz, craneCol), ch);
        c.world.addBox(gx + dx - 0.8, gx + dx + 0.8, gz + dz - 0.8, gz + dz + 0.8, 28);
      }
      // Cross-bracing portal beam
      c.b.add('propMetal', beamGeo(new THREE.Vector3(gx + dx, 14, gz - 6), new THREE.Vector3(gx + dx, 27, gz + 6), 0.32, craneCol), ch);
      c.b.add('propMetal', beamGeo(new THREE.Vector3(gx + dx, 27, gz - 6), new THREE.Vector3(gx + dx, 14, gz + 6), 0.32, craneCol), ch);
    }
    // Horizontal gantry bridge & cantilevered boom extending over docks
    c.b.add('propMetal', box(38, 1.8, 3.2, gx + 4, 27.6, gz, craneCol), ch);
    c.b.add('propMetal', box(15, 2.2, 14, gx, 27.2, gz, craneCol), ch);
    // Top A-frame apex & stay cables
    c.b.add('propMetal', beamGeo(new THREE.Vector3(gx - 6.5, 28.4, gz), new THREE.Vector3(gx, 40, gz), 0.42, craneCol), ch);
    c.b.add('propMetal', beamGeo(new THREE.Vector3(gx + 6.5, 28.4, gz), new THREE.Vector3(gx, 40, gz), 0.42, craneCol), ch);
    c.b.add('propMetal', beamGeo(new THREE.Vector3(gx, 40, gz), new THREE.Vector3(gx + 22, 29, gz), 0.16, railCol), ch);
    c.b.add('propMetal', beamGeo(new THREE.Vector3(gx, 40, gz), new THREE.Vector3(gx - 14, 29, gz), 0.16, railCol), ch);
    // Operator cab + aviation warning beacon
    c.b.add('glass', box(3.4, 2.4, 2.8, gx + 10, 24.8, gz, 0x1d3544), ch);
    c.b.add('red', cyl(0.32, 0.32, 0.9, gx, 40.2, gz, 0xff2a2a, 8), ch);
    c.mapRects.push({ x0: gx - 10, z0: gz - 8, x1: gx + 14, z1: gz + 8, c: '#c84b31' });
  }

  // High-voltage urban electrical substation (industrial yard)
  const sx = 312, sz = -268;
  const subCh = c.chunk(sx, sz);
  c.b.add('prop', box(22, 0.65, 18, sx, -0.3, sz, 0x7c828a), subCh); // gravel & concrete pad grounded below y=0
  for (let i = -1; i <= 1; i++) {
    const tx = sx + i * 6.2;
    c.b.add('propMetal', box(3.4, 3.6, 2.8, tx, 0.3, sz - 3.2, 0x5c6670), subCh); // transformer tank
    c.b.add('propMetal', cyl(0.24, 0.34, 2.4, tx - 0.8, 3.8, sz - 3.2, 0x9aa4ae, 8), subCh); // ceramic insulator
    c.b.add('propMetal', cyl(0.24, 0.34, 2.4, tx + 0.8, 3.8, sz - 3.2, 0x9aa4ae, 8), subCh);
    c.b.add('propMetal', box(0.35, 8.2, 0.35, tx, 0.25, sz + 4.4, 0x8e98a2), subCh); // busbar pylon
  }
  c.b.add('propMetal', box(15, 0.32, 0.32, sx, 8.2, sz + 4.4, 0x8e98a2), subCh);
  c.world.addBox(sx - 11, sx + 11, sz - 9, sz + 9, 4.5);
  c.mapRects.push({ x0: sx - 11, z0: sz - 9, x1: sx + 11, z1: sz + 9, c: '#64748b' });

  // Downtown skyline construction tower crane (grounded concrete ballast base)
  const tcx = 148, tcz = -148;
  const tcCh = c.chunk(tcx, tcz);
  c.b.add('prop', box(6.2, 1.4, 6.2, tcx, -0.4, tcz, 0x91979e), tcCh);
  c.b.add('propMetal', box(2.4, 52, 2.4, tcx, 0.8, tcz, 0xe8a81a), tcCh);
  c.b.add('glass', box(3.2, 2.6, 3.0, tcx + 1.4, 51, tcz, 0x1e3545), tcCh);
  c.b.add('propMetal', box(44, 1.6, 1.8, tcx + 10, 53.5, tcz, 0xe8a81a), tcCh); // horizontal jib
  c.b.add('prop', box(5.5, 2.4, 2.8, tcx - 11, 52.8, tcz, 0x7d838b), tcCh); // concrete counterweight
  c.b.add('propMetal', beamGeo(new THREE.Vector3(tcx, 54.5, tcz), new THREE.Vector3(tcx, 62, tcz), 0.45, 0xe8a81a), tcCh);
  c.b.add('propMetal', beamGeo(new THREE.Vector3(tcx, 62, tcz), new THREE.Vector3(tcx + 28, 54.5, tcz), 0.14, 0x3b424c), tcCh);
  c.b.add('propMetal', beamGeo(new THREE.Vector3(tcx, 62, tcz), new THREE.Vector3(tcx - 11, 54.5, tcz), 0.14, 0x3b424c), tcCh);
  c.b.add('red', cyl(0.3, 0.3, 0.9, tcx, 62.2, tcz, 0xff2a2a, 8), tcCh);
  c.world.addBox(tcx - 3.1, tcx + 3.1, tcz - 3.1, tcz + 3.1, 54);
}
function cone2(r: number, h: number, x: number, y: number, z: number, color: number) {
  const g = new THREE.ConeGeometry(r, h, 16);
  g.translate(0, h / 2, 0);
  return finish(g, color, { x, y, z });
}

export function buildInfrastructure(c: BCtx) {
  const R = DECK.RING;
  const nR = DECK.RAMP_N, eR = DECK.RAMP_E, wR = DECK.RAMP_W, sR = DECK.RAMP_S;
  // Inner elevated ring highway with clean corner cutouts (zero corner overlap!) + ramp & outer interchange openings
  const hwR = W / 2;
  straight(c, 'x', R.n, R.w + hwR, R.e - hwR, [
    [nR.x - hwR, nR.x + hwR],
    [-hwR, hwR], // North I-105 outer interchange ramp opening
  ]);
  straight(c, 'x', R.s, R.w + hwR, R.e - hwR, [
    [sR.x - hwR, sR.x + hwR],
    [DECK.BRIDGE.x - hwR, DECK.BRIDGE.x + hwR],
  ]);
  straight(c, 'z', R.w, R.n + hwR, R.s - hwR, [
    [wR.z - hwR, wR.z + hwR],
    [-hwR, hwR], // West I-95 outer interchange ramp opening
  ]);
  straight(c, 'z', R.e, R.n + hwR, R.s - hwR, [
    [eR.z - hwR, eR.z + hwR],
    [-hwR, hwR], // East I-95 outer interchange ramp opening
  ]);
  // Crisp single-layer elevated corner junction slabs at all 4 ring corners (zero overlapping asphalt or guardrails!)
  for (const [cx, cz] of [[R.w, R.n], [R.e, R.n], [R.w, R.s], [R.e, R.s]] as [number, number][]) {
    const cCh = c.chunk(cx, cz);
    c.b.add('prop', box(W, 0.9, W, cx, H - 0.98, cz, CONC), cCh);
    c.b.add('inter', flat(cx - hwR, cz - hwR, cx + hwR, cz + hwR, H + 0.025, (px, pz) => [(px - (cx - hwR)) / W, (pz - (cz - hwR)) / W]), cCh);
  }

  // 4 smooth city access ramps onto the inner elevated ring
  ramp(c, 'z', nR.x, nR.z1, nR.z0);
  ramp(c, 'x', eR.z, eR.x0, eR.x1);
  ramp(c, 'x', wR.z, wR.x1, wR.x0);
  ramp(c, 'z', sR.x, sR.z0, sR.z1);

  // 3 smooth outer interchange descent ramps connecting the inner ring cleanly to the 15-mile cross-map expressways
  ramp(c, 'z', 0, -790, -652, true, 0.14, H);
  ramp(c, 'x', 0, -790, -652, true, 0.14, H);
  ramp(c, 'x', 0, 790, 652, true, 0.14, H);

  // Gantries on the inner ring
  gantrySign(c, 'x', -240, H, R.n, W, 3);
  gantrySign(c, 'z', R.w, H, -180, W, 1);

  bridge(c);
  buildOuterHighways(c);
  extras(c);
}
