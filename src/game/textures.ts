// Procedural PBR canvas textures with paired bump/roughness maps (100% runtime, zero external assets).
import * as THREE from 'three';
import { Rng } from './config';
import { STORES, getStoreIndexByName } from './stores';

type Ctx = CanvasRenderingContext2D;

function mk(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}
let defaultTextureAnisotropy = 16;
export function setDefaultTextureAnisotropy(n: number) {
  defaultTextureAnisotropy = Math.max(1, Math.min(16, Math.round(n || 1)));
}

function toTex(c: HTMLCanvasElement, opts: { srgb?: boolean; repeat?: boolean; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(opts.aniso ?? 16, defaultTextureAnisotropy);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}
function addNoise(ctx: Ctx, w: number, h: number, amt: number, rng: Rng) {
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng.next() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(id, 0, 0);
}
function hsl(h: number, s: number, l: number) {
  return `hsl(${h},${s}%,${l}%)`;
}

/** Derives a linear grayscale bump map from an albedo canvas for crisp tactile PBR relief. */
export function bumpFromCanvas(src: HTMLCanvasElement, contrast = 1.4, aniso = 16): THREE.CanvasTexture {
  const w = Math.min(512, src.width), h = Math.min(512, src.height);
  const [c, ctx] = mk(w, h);
  ctx.drawImage(src, 0, 0, w, h);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.max(0, Math.min(255, 128 + (lum - 128) * contrast));
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return toTex(c, { srgb: false, aniso });
}

// ---------------------------------------------------------------- facades
export type FacadeStyle = 'brick' | 'office' | 'glass' | 'stone' | 'apartment' | 'industrial';
export const BAY = 3.5;
export const FLOOR_H = 3.6;
export const TILE_N = 8;
export const TILE_W = BAY * TILE_N;
export const TILE_H = FLOOR_H * TILE_N;

const WIN: Record<FacadeStyle, (j: number) => number[] | null> = {
  brick: () => [24, 20, 80, 86],
  office: () => [0, 28, 128, 68],
  glass: () => [4, 4, 120, 120],
  stone: () => [36, 12, 56, 96],
  apartment: () => [28, 22, 72, 74],
  industrial: (j) => (j % 4 === 2 ? [8, 42, 112, 28] : null),
};

function glassPane(ctx: Ctx, x: number, y: number, w: number, h: number, rng: Rng, style: FacadeStyle) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.25, y + h);
  const tint = rng.range(-10, 10);
  if (style === 'glass') {
    g.addColorStop(0, hsl(197 + tint, 56, 70));
    g.addColorStop(0.36, hsl(204 + tint, 58, 44));
    g.addColorStop(0.72, hsl(212 + tint, 54, 24));
    g.addColorStop(1, hsl(218 + tint, 52, 14));
  } else {
    g.addColorStop(0, hsl(202 + tint, 38, 52));
    g.addColorStop(0.48, hsl(212 + tint, 40, 24));
    g.addColorStop(1, hsl(220 + tint, 44, 10));
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // Subtle parallax room ceiling + recessed interior silhouette
  ctx.fillStyle = 'rgba(10, 16, 26, 0.36)';
  ctx.fillRect(x, y, w, h * 0.24);
  if (rng.chance(0.55)) {
    ctx.fillStyle = 'rgba(255, 224, 175, 0.14)';
    ctx.fillRect(x + w * 0.14, y + h * 0.16, w * 0.72, Math.max(2, h * 0.08));
  }
  // Crisp diagonal sky reflection streaks
  ctx.fillStyle = style === 'glass' ? 'rgba(225,245,255,0.24)' : 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.06, y + h);
  ctx.lineTo(x + w * 0.42, y);
  ctx.lineTo(x + w * 0.62, y);
  ctx.lineTo(x + w * 0.26, y + h);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.44, y + h);
  ctx.lineTo(x + w * 0.78, y);
  ctx.lineTo(x + w * 0.86, y);
  ctx.lineTo(x + w * 0.52, y + h);
  ctx.fill();
}

export function makeFacade(style: FacadeStyle, seed: number) {
  const rng = new Rng(seed);
  const N = TILE_N, S = 1024, C = S / N;
  const [cd, d] = mk(S, S);
  const [ce, e] = mk(S / 2, S / 2);
  e.fillStyle = '#000';
  e.fillRect(0, 0, S / 2, S / 2);
  e.scale(0.5, 0.5);

  // base wall material with rich kiln-fired masonry & architectural mortar craft
  if (style === 'brick') {
    // Warm sandy lime mortar bed
    d.fillStyle = '#bfb4a2';
    d.fillRect(0, 0, S, S);
    const bh = 8;
    const bw = 24;
    for (let y = 0; y < S; y += bh) {
      const row = Math.floor(y / bh);
      const off = row % 2 ? bw * 0.5 : 0;
      // Subtle horizontal mortar shadow lip
      d.fillStyle = 'rgba(42,34,26,0.28)';
      d.fillRect(0, y, S, 1.5);
      for (let x = -bw; x < S + bw; x += bw) {
        const bx = x + off;
        // Authentic kiln-fired clay palette: russet terracotta, burnt sienna, warm ochre & occasional dark clinker brick
        const clinker = rng.chance(0.09);
        const hue = clinker ? rng.range(10, 18) : rng.range(7, 22);
        const sat = clinker ? rng.range(18, 28) : rng.range(34, 54);
        const lit = clinker ? rng.range(22, 30) : rng.range(32, 49);
        d.fillStyle = hsl(hue, sat, lit);
        d.fillRect(bx + 1.2, y + 1.2, bw - 2.4, bh - 2.0);
        // Inner brick face tonal gradient & kiln scorch variation
        const fg = d.createLinearGradient(bx + 1, y + 1, bx + 1, y + bh - 1);
        fg.addColorStop(0, 'rgba(255,240,220,0.16)');
        fg.addColorStop(0.5, 'rgba(255,255,255,0)');
        fg.addColorStop(1, 'rgba(28,14,8,0.28)');
        d.fillStyle = fg;
        d.fillRect(bx + 1.2, y + 1.2, bw - 2.4, bh - 2.0);
        // Subtle weathered white lime efflorescence on scattered bricks
        if (rng.chance(0.06)) {
          d.fillStyle = 'rgba(232,226,214,0.14)';
          d.fillRect(bx + 3, y + 2, rng.range(5, 13), 2.5);
        }
      }
    }
    // Limestone belt-course headers between floors
    for (let j = 0; j < N; j++) {
      d.fillStyle = '#c9bfae';
      d.fillRect(0, j * C, S, 7);
      d.fillStyle = 'rgba(32,26,20,0.34)';
      d.fillRect(0, j * C + 7, S, 3);
    }
  } else if (style === 'office') {
    d.fillStyle = '#cfd3d6';
    d.fillRect(0, 0, S, S);
    // architectural precast panel seams
    d.strokeStyle = 'rgba(55,60,68,0.22)';
    d.lineWidth = 2;
    for (let y = 0; y < S; y += C) {
      d.beginPath(); d.moveTo(0, y); d.lineTo(S, y); d.stroke();
    }
    for (let x = 0; x < S; x += C / 2) {
      d.beginPath(); d.moveTo(x, 0); d.lineTo(x, S); d.stroke();
    }
  } else if (style === 'glass') {
    d.fillStyle = '#203244';
    d.fillRect(0, 0, S, S);
  } else if (style === 'stone') {
    d.fillStyle = '#e2dac8';
    d.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) {
      for (let x = ((y / 32) % 2) * 32 - 32; x < S; x += 64) {
        d.fillStyle = hsl(38, rng.range(16, 24), rng.range(76, 86));
        d.fillRect(x + 1, y + 1, 62, 30);
      }
    }
    d.strokeStyle = 'rgba(95,85,68,0.34)';
    d.lineWidth = 1.6;
    for (let y = 0; y < S; y += 32) {
      d.beginPath(); d.moveTo(0, y); d.lineTo(S, y); d.stroke();
      for (let x = ((y / 32) % 2) * 32; x < S; x += 64) {
        d.beginPath(); d.moveTo(x, y); d.lineTo(x, y + 32); d.stroke();
      }
    }
  } else if (style === 'apartment') {
    d.fillStyle = '#ece3d2';
    d.fillRect(0, 0, S, S);
    // horizontal stucco stringcourses
    for (let j = 0; j < N; j++) {
      d.fillStyle = 'rgba(130,118,98,0.16)';
      d.fillRect(0, j * C, S, 4);
      d.fillStyle = 'rgba(255,255,255,0.22)';
      d.fillRect(0, j * C + 4, S, 2);
    }
  } else {
    // corrugated weathered industrial metal
    for (let x = 0; x < S; x += 8) {
      d.fillStyle = (x / 8) % 2 ? '#a6b0b5' : '#859096';
      d.fillRect(x, 0, 8, S);
      d.fillStyle = 'rgba(0,0,0,0.12)';
      d.fillRect(x + 6, 0, 2, S);
    }
    for (let y = 0; y < S; y += 128) {
      d.fillStyle = 'rgba(30,36,42,0.25)';
      d.fillRect(0, y, S, 3);
    }
  }
  addNoise(d, S, S, style === 'glass' ? 10 : 24, rng);

  // subtle vertical rainwater weathering streaks near floor ledges
  for (let k = 0; k < 28; k++) {
    const sx = rng.range(0, S), sy = rng.range(0, S);
    const g = d.createLinearGradient(sx, sy, sx, sy + rng.range(30, 110));
    g.addColorStop(0, 'rgba(30,28,24,0.12)');
    g.addColorStop(1, 'rgba(30,28,24,0)');
    d.fillStyle = g;
    d.fillRect(sx, sy, rng.range(4, 14), 110);
  }

  const lit: boolean[][] = [];
  const curtain: number[][] = [];
  for (let j = 0; j < N; j++) {
    lit[j] = [];
    curtain[j] = [];
    for (let i = 0; i < N; i++) {
      lit[j][i] = rng.chance(0.42);
      curtain[j][i] = rng.chance(0.45) ? rng.range(0.22, 0.95) : 0;
      const cx = i * C, cy = j * C;
      const w = WIN[style](j);
      // floor slab shadow / spandrel
      if (style === 'office') {
        d.fillStyle = '#9aa1a8';
        d.fillRect(cx, cy + 96, C, 32);
        d.fillStyle = 'rgba(0,0,0,0.28)';
        d.fillRect(cx, cy + 96, C, 3);
        d.fillStyle = 'rgba(255,255,255,0.2)';
        d.fillRect(cx, cy + 125, C, 2);
      }
      if (style === 'stone') {
        d.fillStyle = 'rgba(255,255,255,0.34)';
        d.fillRect(cx + 4, cy, 14, C);
        d.fillRect(cx + C - 18, cy, 14, C);
        if (j % 4 === 3) {
          d.fillStyle = '#c8bc9f';
          d.fillRect(cx, cy + C - 13, C, 13);
          d.fillStyle = 'rgba(0,0,0,0.3)';
          d.fillRect(cx, cy + C - 3, C, 3);
        }
      }
      if (!w) continue;
      const [wx, wy, ww, wh] = [cx + w[0], cy + w[1], w[2], w[3]];
      if (style === 'brick' || style === 'apartment' || style === 'stone') {
        // recessed lintel + frame + sill
        d.fillStyle = 'rgba(0,0,0,0.28)';
        d.fillRect(wx - 6, wy - 8, ww + 12, 4);
        d.fillStyle = style === 'brick' ? '#f0ebe2' : style === 'stone' ? '#bdb299' : '#f5f2e9';
        d.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        d.fillStyle = '#b4aea0';
        d.fillRect(wx - 10, wy + wh + 3, ww + 20, 7);
        d.fillStyle = 'rgba(0,0,0,0.34)';
        d.fillRect(wx - 10, wy + wh + 10, ww + 20, 4);
      }
      if (style === 'glass') {
        glassPane(d, wx, wy, ww, wh, rng, style);
        // spandrel floor band
        d.fillStyle = 'rgba(12, 22, 34, 0.55)';
        d.fillRect(wx, wy + wh - 20, ww, 20);
        if (rng.chance(0.18)) { d.fillStyle = 'rgba(255,255,255,0.14)'; d.fillRect(wx, wy, ww, wh); }
        d.fillStyle = '#121a22';
        d.fillRect(cx, cy, C, 4);
        d.fillRect(cx, cy, 4, C);
        d.fillRect(cx + C / 2 - 1, cy, 2, C);
      } else {
        glassPane(d, wx, wy, ww, wh, rng, style);
        // recessed shadow inside window top
        d.fillStyle = 'rgba(0,0,0,0.32)';
        d.fillRect(wx, wy, ww, 6);
        d.fillStyle = style === 'industrial' ? '#566' : '#f2efe8';
        if (style === 'office') {
          d.fillStyle = '#434a52';
          d.fillRect(cx + C - 2, wy, 3, wh);
          d.fillRect(cx + C / 2 - 1, wy, 2, wh);
          d.fillRect(cx, wy - 2, C, 3);
          d.fillRect(cx, wy + wh - 1, C, 3);
        } else if (style !== 'industrial') {
          d.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
          d.fillRect(wx, wy + wh * 0.42, ww, 3);
        }
      }
      if (curtain[j][i] > 0 && style !== 'glass') {
        // Venetian blinds or drapes
        const bh = wh * curtain[j][i] * 0.78;
        d.fillStyle = hsl(rng.range(24, 48), rng.range(18, 42), rng.range(64, 86));
        d.globalAlpha = 0.85;
        d.fillRect(wx, wy, ww, bh);
        d.globalAlpha = 1;
        d.fillStyle = 'rgba(0,0,0,0.12)';
        for (let by = wy + 4; by < wy + bh; by += 5) d.fillRect(wx, by, ww, 1);
      }
      if (style === 'apartment') {
        if ((i + j) % 2 === 0) {
          d.fillStyle = '#292e33';
          d.fillRect(wx - 12, wy + wh - 18, ww + 24, 3);
          for (let k = 0; k <= 8; k++) d.fillRect(wx - 12 + k * ((ww + 22) / 8), wy + wh - 18, 2, 24);
          d.fillStyle = 'rgba(55,55,55,0.58)';
          d.fillRect(wx - 12, wy + wh + 6, ww + 24, 4);
        } else {
          d.fillStyle = hsl(rng.pick([152, 204, 12, 32]), 36, 38);
          d.fillRect(wx - 20, wy - 2, 14, wh + 4);
          d.fillRect(wx + ww + 6, wy - 2, 14, wh + 4);
        }
      }
      if (style === 'brick' && rng.chance(0.14)) {
        d.fillStyle = '#d8d8d3';
        d.fillRect(wx + 10, wy + wh - 22, 40, 22);
        d.fillStyle = '#666';
        d.fillRect(wx + 14, wy + wh - 18, 32, 3);
        d.fillRect(wx + 14, wy + wh - 12, 32, 3);
      }
      // night emissive glow
      if (lit[j][i]) {
        const g = e.createLinearGradient(wx, wy, wx, wy + wh);
        const warm = rng.chance(0.72);
        const k = rng.range(0.55, 1);
        if (warm) {
          g.addColorStop(0, `rgb(${255 * k},${204 * k},${134 * k})`);
          g.addColorStop(1, `rgb(${255 * k},${168 * k},${88 * k})`);
        } else {
          g.addColorStop(0, `rgb(${195 * k},${225 * k},${255 * k})`);
          g.addColorStop(1, `rgb(${145 * k},${185 * k},${255 * k})`);
        }
        e.fillStyle = g;
        e.fillRect(wx, wy, ww, wh);
        if (curtain[j][i] > 0) {
          e.fillStyle = 'rgba(0,0,0,0.48)';
          e.fillRect(wx, wy, ww, wh * curtain[j][i] * 0.78);
        }
      }
    }
  }
  if (style === 'industrial') {
    d.fillStyle = 'rgba(118,62,28,0.28)';
    for (let k = 0; k < 48; k++) d.fillRect(rng.range(0, S), rng.range(0, S), rng.range(2, 7), rng.range(40, 220));
  }
  return {
    map: toTex(cd),
    emissive: toTex(ce),
    bump: bumpFromCanvas(cd, style === 'glass' ? 0.6 : 1.5, 4),
  };
}

// ---------------------------------------------------------------- storefront (7m x 4.4m)
export function makeStorefront(seed: number) {
  const rng = new Rng(seed);
  const W = 512, H = 320;
  const [c, d] = mk(W, H);
  const [ce, e] = mk(W, H);
  d.fillStyle = '#d6d1c8';
  d.fillRect(0, 0, W, H);
  addNoise(d, W, H, 18, rng);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  const sx = W / 7, sy = H / 4.4;
  // stone plinth
  d.fillStyle = '#44464a';
  d.fillRect(0, H - 0.52 * sy, W, 0.52 * sy);
  // sign band with cornice shadow
  d.fillStyle = '#22242a';
  d.fillRect(0, 0, W, 1.05 * sy);
  d.fillStyle = 'rgba(255,255,255,0.18)';
  d.fillRect(0, 1.05 * sy - 3, W, 3);
  d.fillStyle = 'rgba(0,0,0,0.35)';
  d.fillRect(0, 1.05 * sy, W, 5);
  // display window
  const wx = 0.35 * sx, wy = 1.2 * sy, ww = 4.4 * sx, wh = 2.6 * sy;
  d.fillStyle = '#16181c';
  d.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
  const g = d.createLinearGradient(wx, wy, wx + ww * 0.5, wy + wh);
  g.addColorStop(0, '#82a2b8'); g.addColorStop(0.48, '#334859'); g.addColorStop(1, '#141d26');
  d.fillStyle = g;
  d.fillRect(wx, wy, ww, wh);
  d.fillStyle = 'rgba(255,255,255,0.14)';
  d.beginPath(); d.moveTo(wx + ww * 0.16, wy + wh); d.lineTo(wx + ww * 0.44, wy); d.lineTo(wx + ww * 0.62, wy); d.lineTo(wx + ww * 0.34, wy + wh); d.fill();
  d.fillStyle = '#17181c';
  d.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  // interior glow + shelves
  const ge = e.createLinearGradient(wx, wy, wx, wy + wh);
  ge.addColorStop(0, 'rgb(255,218,155)'); ge.addColorStop(1, 'rgb(195,125,65)');
  e.fillStyle = ge;
  e.fillRect(wx, wy, ww, wh);
  e.fillStyle = 'rgba(0,0,0,0.48)';
  for (let k = 0; k < 4; k++) {
    e.fillRect(wx + 10 + rng.range(0, ww - 60), wy + wh * 0.35 + (k % 2) * wh * 0.3, rng.range(30, 70), 8);
  }
  // door
  const dx = 5.0 * sx, dy = 1.0 * sy, dw = 1.5 * sx, dh = 2.9 * sy;
  d.fillStyle = '#111215';
  d.fillRect(dx - 5, dy - 5, dw + 10, dh + 10);
  const g2 = d.createLinearGradient(dx, dy, dx + dw, dy + dh);
  g2.addColorStop(0, '#7290a3'); g2.addColorStop(1, '#1a2531');
  d.fillStyle = g2;
  d.fillRect(dx, dy, dw, dh);
  d.fillStyle = '#d4d4d4';
  d.fillRect(dx + dw - 14, dy + dh * 0.45, 4, 42);
  e.fillStyle = 'rgb(255,205,135)';
  e.fillRect(dx, dy, dw, dh);
  return { map: toTex(c), emissive: toTex(ce), bump: bumpFromCanvas(c, 1.1, 4) };
}

// ---------------------------------------------------------------- roads
export const ROAD_TILE_LEN = 12.5;
export function makeRoad(seed = 5) {
  const rng = new Rng(seed);
  const W = 1024, H = 640; // 20m wide x 12.5m long -> 51.2 px/m crisp high-res asphalt
  const [c, d] = mk(W, H);
  d.fillStyle = '#33363c';
  d.fillRect(0, 0, W, H);
  // Broad subtle sun-bleached crown vs cooler outer shoulders
  const crown = d.createLinearGradient(0, 0, W, 0);
  crown.addColorStop(0, '#2a2d33');
  crown.addColorStop(0.18, '#363a41');
  crown.addColorStop(0.5, '#3b3f46');
  crown.addColorStop(0.82, '#363a41');
  crown.addColorStop(1, '#2a2d33');
  d.fillStyle = crown;
  d.fillRect(0, 0, W, H);

  // Subtle asphalt patching & resurfacing tone variation
  for (let k = 0; k < 10; k++) {
    const px = rng.range(40, W - 150), py = rng.range(0, H - 100);
    const pw = rng.range(60, 175), ph = rng.range(42, 130);
    d.fillStyle = k % 2 === 0 ? 'rgba(26,28,33,0.34)' : 'rgba(66,70,77,0.22)';
    d.fillRect(px, py, pw, ph);
    d.strokeStyle = 'rgba(14,15,18,0.52)';
    d.lineWidth = 2;
    d.strokeRect(px, py, pw, ph);
  }

  // Multi-scale mineral aggregate (light quartz pebbles + dark basalt flecks)
  addNoise(d, W, H, 38, rng);
  for (let k = 0; k < 4200; k++) {
    const gx = rng.range(0, W), gy = rng.range(0, H);
    const r = rng.range(0.8, 2.2);
    d.fillStyle = rng.chance(0.52) ? 'rgba(148,154,164,0.16)' : 'rgba(14,16,20,0.24)';
    d.fillRect(gx, gy, r, r);
  }

  const ppm = 51.2;
  // Curbside gutter drainage darkening + subtle debris grit
  const gl = d.createLinearGradient(0, 0, 72, 0);
  gl.addColorStop(0, 'rgba(8,10,12,0.58)');
  gl.addColorStop(0.45, 'rgba(20,22,25,0.22)');
  gl.addColorStop(1, 'rgba(0,0,0,0)');
  d.fillStyle = gl; d.fillRect(0, 0, 72, H);
  const gr = d.createLinearGradient(W - 72, 0, W, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(0.55, 'rgba(20,22,25,0.22)');
  gr.addColorStop(1, 'rgba(8,10,12,0.58)');
  d.fillStyle = gr; d.fillRect(W - 72, 0, 72, H);

  // Subtle curbside storm-drain grate + concrete gutter apron seams
  for (const gx of [12, W - 36]) {
    d.fillStyle = '#24272d';
    d.fillRect(gx, H * 0.42, 24, 54);
    d.fillStyle = '#0c0e11';
    for (let bar = 0; bar < 7; bar++) d.fillRect(gx + 3, H * 0.42 + 4 + bar * 7, 18, 3.5);
  }

  // Realistic dual rubber tire tracks in each traffic lane + faint center oil drip streak
  for (const off of [-5.9, -2.4, 2.4, 5.9]) {
    const cxLane = W / 2 + off * ppm;
    // faint center engine-oil darkening
    const oil = d.createLinearGradient(cxLane - 26, 0, cxLane + 26, 0);
    oil.addColorStop(0, 'rgba(10,11,14,0)');
    oil.addColorStop(0.5, 'rgba(10,11,14,0.14)');
    oil.addColorStop(1, 'rgba(10,11,14,0)');
    d.fillStyle = oil;
    d.fillRect(cxLane - 26, 0, 52, H);
    for (const o of [-0.76, 0.76]) {
      const tx = W / 2 + (off + o) * ppm;
      const tg = d.createLinearGradient(tx - 34, 0, tx + 34, 0);
      tg.addColorStop(0, 'rgba(12,13,16,0)');
      tg.addColorStop(0.35, 'rgba(12,13,16,0.24)');
      tg.addColorStop(0.5, 'rgba(10,11,14,0.34)');
      tg.addColorStop(0.65, 'rgba(12,13,16,0.24)');
      tg.addColorStop(1, 'rgba(12,13,16,0)');
      d.fillStyle = tg;
      d.fillRect(tx - 34, 0, 68, H);
    }
  }

  // Branching tar-sealed thermal asphalt cracks
  d.strokeStyle = 'rgba(10,11,14,0.72)';
  d.lineWidth = 2.1;
  for (let k = 0; k < 16; k++) {
    d.beginPath();
    let x = rng.range(30, W - 30), y = rng.range(0, H);
    d.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += rng.range(-36, 36);
      y += rng.range(-34, 34);
      d.lineTo(x, y);
    }
    d.stroke();
  }

  // Thermoplastic double yellow centerlines with subtle shoulder bead
  d.fillStyle = '#ebb826';
  d.fillRect(W / 2 - 0.35 * ppm - 5, 0, 10, H);
  d.fillRect(W / 2 + 0.35 * ppm - 5, 0, 10, H);
  // Crisp dashed lane dividers & solid edge lines
  d.fillStyle = '#e7ebf0';
  for (const s of [-1, 1]) {
    const x = W / 2 + s * 4.15 * ppm;
    d.fillRect(x - 4, 0, 8, H * 0.45);
    d.fillRect(W / 2 + s * 7.85 * ppm - 5, 0, 10, H);
  }
  // Subtle stone-chip paint abrasion over road markings
  for (let k = 0; k < 320; k++) {
    d.fillStyle = 'rgba(42,45,51,0.42)';
    d.fillRect(rng.range(0, W), rng.range(0, H), rng.range(2, 9), rng.range(2, 11));
  }
  return toTex(c, { aniso: 16 });
}

export function makeRoadBump(seed = 55) {
  const rng = new Rng(seed);
  const S = 512;
  const [c, d] = mk(S, S);
  d.fillStyle = '#808080';
  d.fillRect(0, 0, S, S);
  // Multi-scale crushed aggregate grit (medium pebbles + fine sand grain)
  for (let k = 0; k < 4800; k++) {
    const v = rng.chance(0.5) ? Math.floor(rng.range(155, 220)) : Math.floor(rng.range(45, 105));
    d.fillStyle = `rgb(${v},${v},${v})`;
    d.fillRect(rng.range(0, S), rng.range(0, S), rng.range(1, 2.8), rng.range(1, 2.8));
  }
  addNoise(d, S, S, 76, rng);
  // Deep recessed tar crack grooves
  d.strokeStyle = '#202020';
  d.lineWidth = 2.2;
  for (let k = 0; k < 14; k++) {
    d.beginPath();
    let x = rng.range(0, S), y = rng.range(0, S);
    d.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += rng.range(-38, 38); y += rng.range(-38, 38); d.lineTo(x, y); }
    d.stroke();
  }
  return toTex(c, { srgb: false, aniso: 16 });
}

/** Procedural weathered asphalt micro-roughness map (natural matte aggregate + subtle tire-polished tracks, zero glassy puddles). */
export function makeRoadRoughness(seed = 58) {
  const rng = new Rng(seed);
  const S = 512;
  const [c, d] = mk(S, S);
  // Matte sun-baked asphalt base (~0.90 -> #e6e6e6)
  d.fillStyle = '#e6e6e6';
  d.fillRect(0, 0, S, S);
  addNoise(d, S, S, 26, rng);

  // Subtle tire-polished wheel tracks along traffic lanes (satin-matte ~0.76–0.86, never mirror glossy)
  for (const x of [76, 178, 334, 436]) {
    const w = rng.range(42, 68);
    const g = d.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(205,205,205,0)');
    g.addColorStop(0.35, 'rgba(194,194,194,0.38)');
    g.addColorStop(0.5, 'rgba(180,180,180,0.52)');
    g.addColorStop(0.65, 'rgba(194,194,194,0.38)');
    g.addColorStop(1, 'rgba(205,205,205,0)');
    d.fillStyle = g;
    d.fillRect(x - w, 0, w * 2, S);
  }

  // Subtle weathered asphalt patch variation
  for (let k = 0; k < 12; k++) {
    const cx = rng.range(48, S - 48);
    const cy = rng.range(48, S - 48);
    const rx = rng.range(24, 58);
    const ry = rng.range(32, 74);
    d.save();
    d.translate(cx, cy);
    d.scale(1, ry / rx);
    const g = d.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    g.addColorStop(0, 'rgba(192,192,192,0.36)');
    g.addColorStop(0.6, 'rgba(210,210,210,0.18)');
    g.addColorStop(1, 'rgba(230,230,230,0)');
    d.fillStyle = g;
    d.beginPath();
    d.arc(0, 0, rx, 0, Math.PI * 2);
    d.fill();
    d.restore();
  }
  addNoise(d, S, S, 18, rng);
  return toTex(c, { srgb: false, aniso: 16 });
}

/** Crisp airport asphalt runway texture with painted edge lines and centerline dashes. */
export function makeRunwayTexture(seed = 88) {
  const rng = new Rng(seed);
  const W = 512, H = 512;
  const [c, d] = mk(W, H);
  d.fillStyle = '#2d3036';
  d.fillRect(0, 0, W, H);
  addNoise(d, W, H, 28, rng);
  for (let k = 0; k < 24; k++) {
    d.fillStyle = 'rgba(14,15,18,0.26)';
    const x = W / 2 + rng.range(-70, 70);
    d.fillRect(x, 0, rng.range(4, 14), H);
  }
  d.fillStyle = '#eef2f6';
  d.fillRect(22, 0, 10, H);
  d.fillRect(W - 32, 0, 10, H);
  d.fillRect(W / 2 - 6, 40, 12, 220);
  d.fillRect(W / 2 - 6, 320, 12, 160);
  d.fillStyle = 'rgba(240,244,248,0.78)';
  for (const s of [-1, 1]) {
    d.fillRect(W / 2 + s * 115 - 12, 80, 24, 140);
  }
  return toTex(c, { aniso: 16 });
}

export function makeIntersection(seed = 6) {
  const rng = new Rng(seed);
  const S = 1024;
  const [c, d] = mk(S, S);
  d.fillStyle = '#363940';
  d.fillRect(0, 0, S, S);
  addNoise(d, S, S, 36, rng);
  for (let k = 0; k < 4600; k++) {
    d.fillStyle = rng.chance(0.5) ? 'rgba(146,152,162,0.15)' : 'rgba(14,16,20,0.22)';
    d.fillRect(rng.range(0, S), rng.range(0, S), rng.range(1, 2.5), rng.range(1, 2.5));
  }
  // Crossing dual tire wear bands
  for (const off of [-5.9, -2.4, 2.4, 5.9]) {
    for (const o of [-0.72, 0.72]) {
      const p = S / 2 + (off + o) * 51.2;
      d.fillStyle = 'rgba(12,13,16,0.16)';
      d.fillRect(p - 22, 0, 44, S);
      d.fillRect(0, p - 22, S, 44);
    }
  }
  // Subtle curved turning skid arcs + tar cracks
  d.strokeStyle = 'rgba(10,11,14,0.58)';
  d.lineWidth = 2;
  for (let k = 0; k < 12; k++) {
    d.beginPath();
    let x = rng.range(60, S - 60), y = rng.range(60, S - 60);
    d.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += rng.range(-42, 42); y += rng.range(-42, 42); d.lineTo(x, y); }
    d.stroke();
  }
  // Cast-iron utility manhole cover with bolted rim & crosshatch
  const mx = S * 0.56, my = S * 0.44;
  d.fillStyle = '#25282e';
  d.beginPath(); d.arc(mx, my, 24, 0, Math.PI * 2); d.fill();
  d.fillStyle = '#4a4e56';
  d.strokeStyle = '#181a1f';
  d.lineWidth = 3;
  d.beginPath(); d.arc(mx, my, 19, 0, Math.PI * 2); d.fill(); d.stroke();
  d.strokeStyle = 'rgba(20,22,26,0.55)';
  d.lineWidth = 1.5;
  d.beginPath(); d.arc(mx, my, 11, 0, Math.PI * 2); d.stroke();
  return toTex(c, { aniso: 16 });
}
export function makeCrosswalk() {
  const W = 128, H = 512;
  const [c, d] = mk(W, H);
  const rng = new Rng(9);
  d.fillStyle = 'rgba(240,240,238,0.94)';
  for (let y = 12; y < H - 12; y += 36) d.fillRect(8, y, W - 16, 18);
  d.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 150; k++) {
    d.fillStyle = `rgba(0,0,0,${rng.range(0.08, 0.45)})`;
    d.fillRect(rng.range(0, W), rng.range(0, H), rng.range(2, 11), rng.range(2, 9));
  }
  return toTex(c, { repeat: false, aniso: 16 });
}
export function makeStopLine() {
  const [c, d] = mk(32, 256);
  d.fillStyle = 'rgba(235,235,235,0.9)';
  d.fillRect(0, 0, 32, 256);
  return toTex(c, { repeat: false, aniso: 16 });
}

// ---------------------------------------------------------------- ground & interior surfaces
function surfaceCanvas(base: string, noiseAmt: number, seed: number, size = 512, extra?: (d: Ctx, rng: Rng, s: number) => void) {
  const rng = new Rng(seed);
  const [c, d] = mk(size, size);
  d.fillStyle = base;
  d.fillRect(0, 0, size, size);
  extra?.(d, rng, size);
  addNoise(d, size, size, noiseAmt, rng);
  return c;
}
function surface(base: string, noiseAmt: number, seed: number, size = 512, extra?: (d: Ctx, rng: Rng, s: number) => void) {
  return toTex(surfaceCanvas(base, noiseAmt, seed, size, extra), { aniso: 16 });
}

export const makeSidewalk = () =>
  surface('#4e4d48', 24, 11, 1024, (d, rng, s) => {
    const cell = s / 4; // 4x4 realistic poured-concrete flagstone slabs per tile
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x0 = i * cell + 5, y0 = j * cell + 5, w = cell - 10, h = cell - 10;
      const warmShift = rng.range(-4, 5);
      const lit = rng.range(48, 56);
      d.fillStyle = hsl(34 + warmShift, rng.range(6, 11), lit);
      d.fillRect(x0, y0, w, h);

      // Soft organic troweled concrete mottling patches
      for (let m = 0; m < 5; m++) {
        const mx = x0 + rng.range(16, w - 16);
        const my = y0 + rng.range(16, h - 16);
        const mr = rng.range(24, 72);
        const mg = d.createRadialGradient(mx, my, 4, mx, my, mr);
        mg.addColorStop(0, m % 2 === 0 ? 'rgba(30,28,24,0.11)' : 'rgba(248,244,234,0.08)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        d.fillStyle = mg;
        d.fillRect(x0, y0, w, h);
      }

      // Fine directional broom-brushed concrete grooves
      for (let line = 0; line < 26; line++) {
        d.fillStyle = line % 2 === 0 ? 'rgba(255,252,244,0.04)' : 'rgba(22,20,18,0.055)';
        d.fillRect(x0, y0 + rng.range(0, h - 2), w, rng.range(1, 2.2));
      }

      // Exposed sand/quartz micro-aggregate speckles
      for (let p = 0; p < 220; p++) {
        d.fillStyle = p % 3 === 0 ? 'rgba(248,244,232,0.16)' : 'rgba(36,34,30,0.18)';
        d.fillRect(x0 + rng.range(2, w - 4), y0 + rng.range(2, h - 4), rng.range(1, 2.4), rng.range(1, 2.4));
      }

      // Occasional subtle hairline concrete crack
      if (rng.chance(0.32)) {
        d.strokeStyle = 'rgba(24,22,20,0.42)';
        d.lineWidth = 1.25;
        d.beginPath();
        let cx = x0 + rng.range(18, w - 18), cy = y0 + rng.range(18, h - 18);
        d.moveTo(cx, cy);
        for (let k = 0; k < 5; k++) { cx += rng.range(-22, 22); cy += rng.range(-22, 22); d.lineTo(Math.max(x0 + 4, Math.min(x0 + w - 4, cx)), Math.max(y0 + 4, Math.min(y0 + h - 4, cy))); }
        d.stroke();
      }

      // Crisp chamfered slab edge sunlight catch & deep expansion-joint groove shadow
      d.fillStyle = 'rgba(255,250,240,0.18)';
      d.fillRect(x0, y0, w, 3);
      d.fillRect(x0, y0, 2.5, h);
      d.fillStyle = 'rgba(16,15,13,0.34)';
      d.fillRect(x0, y0 + h - 3, w, 3);
      d.fillRect(x0 + w - 2.5, y0, 2.5, h);
    }
    // Subtle grit & occasional olive moss flecks inside expansion joints
    for (let k = 0; k < 90; k++) {
      const horiz = rng.chance(0.5);
      const seam = Math.floor(rng.range(0, 4)) * cell;
      d.fillStyle = rng.chance(0.35) ? 'rgba(54,72,38,0.34)' : 'rgba(28,25,22,0.36)';
      if (horiz) d.fillRect(rng.range(0, s), seam - 2, rng.range(4, 18), 4);
      else d.fillRect(seam - 2, rng.range(0, s), 4, rng.range(4, 18));
    }
  });

export const makeSidewalkBump = () =>
  bumpFromCanvas(
    surfaceCanvas('#949494', 36, 111, 512, (d, rng, s) => {
      const cell = s / 4;
      d.strokeStyle = '#181818';
      d.lineWidth = 4;
      for (let i = 0; i <= 4; i++) {
        const p = i * cell;
        d.beginPath(); d.moveTo(p, 0); d.lineTo(p, s); d.moveTo(0, p); d.lineTo(s, p); d.stroke();
      }
      // Subtle aggregate pitting & micro-cracks
      for (let k = 0; k < 1600; k++) {
        const v = rng.chance(0.5) ? 185 : 88;
        d.fillStyle = `rgb(${v},${v},${v})`;
        d.fillRect(rng.range(0, s), rng.range(0, s), 1.8, 1.8);
      }
    }),
    1.65,
    16,
  );

export const makeConcrete = () =>
  surface('#8e8e88', 22, 12, 512, (d, rng, s) => {
    const cell = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x0 = i * cell + 3, y0 = j * cell + 3, w = cell - 6, h = cell - 6;
      d.fillStyle = hsl(36, rng.range(5, 9), rng.range(53, 59));
      d.fillRect(x0, y0, w, h);
    }
    // Weathered mineral blotches & formwork tie-holes
    for (let k = 0; k < 32; k++) {
      const mx = rng.range(0, s), my = rng.range(0, s), mr = rng.range(14, 48);
      const mg = d.createRadialGradient(mx, my, 2, mx, my, mr);
      mg.addColorStop(0, k % 2 === 0 ? 'rgba(26,26,28,0.12)' : 'rgba(246,244,238,0.09)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = mg;
      d.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    for (let k = 0; k < 1800; k++) {
      d.fillStyle = k % 2 === 0 ? 'rgba(245,244,238,0.14)' : 'rgba(32,32,34,0.16)';
      d.fillRect(rng.range(0, s), rng.range(0, s), 1.6, 1.6);
    }
    d.strokeStyle = 'rgba(32,32,34,0.48)';
    d.lineWidth = 3;
    d.strokeRect(0, 0, s, s);
    d.beginPath(); d.moveTo(s / 2, 0); d.lineTo(s / 2, s); d.moveTo(0, s / 2); d.lineTo(s, s / 2); d.stroke();
  });

export const makeConcreteBump = () =>
  bumpFromCanvas(
    surfaceCanvas('#8a8a8a', 34, 121, 512, (d, rng, s) => {
      d.strokeStyle = '#222222';
      d.lineWidth = 3;
      d.strokeRect(0, 0, s, s);
      d.beginPath(); d.moveTo(s / 2, 0); d.lineTo(s / 2, s); d.moveTo(0, s / 2); d.lineTo(s, s / 2); d.stroke();
      for (let k = 0; k < 1400; k++) {
        const v = rng.chance(0.5) ? 178 : 96;
        d.fillStyle = `rgb(${v},${v},${v})`;
        d.fillRect(rng.range(0, s), rng.range(0, s), 1.8, 1.8);
      }
    }),
    1.55,
    16,
  );

export const makeAsphaltLot = () =>
  surface('#3e4147', 30, 13, 512, (d, rng, s) => {
    for (let k = 0; k < 16; k++) {
      const mx = rng.range(0, s), my = rng.range(0, s), mr = rng.range(24, 72);
      const mg = d.createRadialGradient(mx, my, 4, mx, my, mr);
      mg.addColorStop(0, k % 3 === 0 ? 'rgba(12,13,16,0.28)' : 'rgba(72,76,84,0.16)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = mg;
      d.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    for (let k = 0; k < 2600; k++) {
      d.fillStyle = k % 2 === 0 ? 'rgba(150,156,166,0.15)' : 'rgba(16,18,22,0.22)';
      d.fillRect(rng.range(0, s), rng.range(0, s), 1.8, 1.8);
    }
    d.strokeStyle = 'rgba(10,11,14,0.58)';
    d.lineWidth = 1.8;
    for (let k = 0; k < 14; k++) {
      d.beginPath(); let x = rng.range(0, s), y = rng.range(0, s); d.moveTo(x, y);
      for (let q = 0; q < 6; q++) { x += rng.range(-38, 38); y += rng.range(-38, 38); d.lineTo(x, y); }
      d.stroke();
    }
  });

export const makeGrass = () =>
  surface('#487430', 22, 14, 512, (d, rng, s) => {
    // Rich organic soil & lush/sunlit turf mottling under blades
    for (let k = 0; k < 26; k++) {
      const mx = rng.range(0, s), my = rng.range(0, s), mr = rng.range(26, 84);
      const mg = d.createRadialGradient(mx, my, 4, mx, my, mr);
      mg.addColorStop(0, k % 3 === 0 ? 'rgba(62,54,32,0.22)' : k % 2 === 0 ? 'rgba(116,154,58,0.22)' : 'rgba(34,68,24,0.26)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = mg;
      d.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    // Layered dense grass blades with warm sunlit tips & shadowed roots
    d.lineWidth = 1.25;
    for (let k = 0; k < 6200; k++) {
      d.strokeStyle = hsl(rng.range(72, 110), rng.range(32, 56), rng.range(18, 46));
      const x = rng.range(0, s), y = rng.range(0, s);
      d.beginPath(); d.moveTo(x, y); d.lineTo(x + rng.range(-3.2, 3.2), y - rng.range(3, 10)); d.stroke();
    }
    // Occasional tiny wildflower/clover specks
    for (let k = 0; k < 95; k++) {
      d.fillStyle = k % 4 === 0 ? 'rgba(232,222,164,0.42)' : 'rgba(128,168,74,0.38)';
      d.fillRect(rng.range(0, s), rng.range(0, s), 2, 2);
    }
  });

export const makeGrassBump = () =>
  bumpFromCanvas(
    surfaceCanvas('#787878', 42, 141, 512, (d, rng, s) => {
      d.lineWidth = 1.4;
      for (let k = 0; k < 4200; k++) {
        const v = rng.chance(0.55) ? Math.floor(rng.range(160, 232)) : Math.floor(rng.range(32, 92));
        d.strokeStyle = `rgb(${v},${v},${v})`;
        const x = rng.range(0, s), y = rng.range(0, s);
        d.beginPath(); d.moveTo(x, y); d.lineTo(x + rng.range(-2.6, 2.6), y - rng.range(3, 9)); d.stroke();
      }
    }),
    1.5,
    16,
  );

/** Tactile wind-rippled golden sand albedo + matching bump map. */
export const makeSand = () =>
  surface('#dec992', 22, 15, 512, (d, rng, s) => {
    for (let y = 0; y < s; y += 22) {
      const g = d.createLinearGradient(0, y, 0, y + 22);
      g.addColorStop(0, 'rgba(255,244,210,0.20)');
      g.addColorStop(0.5, 'rgba(170,136,78,0.20)');
      g.addColorStop(1, 'rgba(255,244,210,0.16)');
      d.fillStyle = g;
      d.beginPath();
      d.moveTo(0, y);
      for (let x = 0; x <= s; x += 24) {
        d.lineTo(x, y + Math.sin((x / s) * Math.PI * 2 + y * 0.06) * 5.2);
      }
      d.lineTo(s, y + 22);
      d.lineTo(0, y + 22);
      d.closePath();
      d.fill();
    }
    for (let k = 0; k < 2400; k++) {
      d.fillStyle = rng.chance(0.5) ? 'rgba(255,250,232,0.36)' : 'rgba(126,98,58,0.28)';
      d.fillRect(rng.range(0, s), rng.range(0, s), 1.8, 1.8);
    }
  });

export const makeSandBump = () => {
  const c = surfaceCanvas('#808080', 44, 151, 512, (d, _rng, s) => {
    for (let y = 0; y < s; y += 22) {
      const g = d.createLinearGradient(0, y, 0, y + 22);
      g.addColorStop(0, '#cecece');
      g.addColorStop(0.5, '#404040');
      g.addColorStop(1, '#cecece');
      d.fillStyle = g;
      d.fillRect(0, y, s, 22);
    }
  });
  return toTex(c, { srgb: false, aniso: 16 });
};

export const makeGravel = () => surface('#565659', 48, 16, 256);
export const makeDirt = () => surface('#6a5642', 36, 17, 512);

export const makeWood = () =>
  surface('#8b6240', 14, 18, 512, (d, rng, s) => {
    const rows = 8;
    const rh = s / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      const jointX = ((row * 179 + 64) % (s - 96)) + 48;
      const segs: [number, number][] = [[0, jointX], [jointX, s]];
      for (const [x0, x1] of segs) {
        const w = x1 - x0;
        const hue = 25 + rng.range(-4, 4);
        const sat = rng.range(34, 48);
        const tone = rng.range(30, 44);
        d.fillStyle = hsl(hue, sat, tone);
        d.fillRect(x0, y, w, rh - 1.5);
        // Subtle heartwood / sapwood longitudinal gradient across each board
        const bg = d.createLinearGradient(x0, y, x0, y + rh);
        bg.addColorStop(0, 'rgba(255,236,204,0.11)');
        bg.addColorStop(0.55, 'rgba(0,0,0,0)');
        bg.addColorStop(1, 'rgba(34,18,6,0.18)');
        d.fillStyle = bg;
        d.fillRect(x0, y, w, rh - 1.5);
        // Rich cathedral wood-grain curves + fine longitudinal wood fiber pores
        for (let g = 0; g < 18; g++) {
          d.strokeStyle = g % 4 === 0 ? 'rgba(255,228,188,0.11)' : 'rgba(36,18,6,0.24)';
          d.lineWidth = g % 5 === 0 ? 1.8 : 0.85;
          d.beginPath();
          const yy = y + rng.range(3, rh - 4);
          const arch = rng.range(-5.5, 5.5);
          d.moveTo(x0, yy);
          d.bezierCurveTo(x0 + w * 0.3, yy + arch, x0 + w * 0.7, yy - arch * 0.7, x1, yy);
          d.stroke();
        }
        // Organic wood knot with concentric dark halo
        if (rng.chance(0.38) && w > 80) {
          const kx = rng.range(x0 + 24, x1 - 24);
          const ky = y + rng.range(12, rh - 12);
          d.fillStyle = 'rgba(28,14,5,0.48)';
          d.beginPath();
          d.ellipse(kx, ky, rng.range(7, 13), rng.range(3.2, 5.8), 0, 0, Math.PI * 2);
          d.fill();
          d.strokeStyle = 'rgba(48,26,10,0.34)';
          d.lineWidth = 1.2;
          d.beginPath();
          d.ellipse(kx, ky, rng.range(12, 19), rng.range(5.5, 8.5), 0, 0, Math.PI * 2);
          d.stroke();
        }
        // Subtle bevel highlight
        d.fillStyle = 'rgba(255,238,210,0.14)';
        d.fillRect(x0 + 1, y + 1, w - 2, 1.5);
      }
      // Deep shadow plank seam + vertical butt joint
      d.fillStyle = 'rgba(20,10,3,0.62)';
      d.fillRect(0, y + rh - 2.2, s, 2.2);
      d.fillRect(jointX - 1, y, 2, rh);
    }
  });

/** High-detail 512x512 seamless kiln-fired running-bond brick wall albedo + recessed mortar bump map. */
export const makeBrickWall = (seed = 186) =>
  surface('#a5523b', 16, seed, 512, (d, rng, s) => {
    // Recessed warm sandy lime mortar base
    d.fillStyle = '#c4b9a6';
    d.fillRect(0, 0, s, s);
    addNoise(d, s, s, 22, rng);
    const rows = 24;
    const cols = 10;
    const bh = s / rows;
    const bw = s / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * bh;
      const off = r % 2 ? bw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + off;
        const clinker = rng.chance(0.10);
        const warmOchre = rng.chance(0.14);
        const hue = clinker ? rng.range(10, 16) : warmOchre ? rng.range(18, 28) : rng.range(6, 17);
        const sat = clinker ? rng.range(16, 28) : rng.range(36, 56);
        const lit = clinker ? rng.range(20, 28) : warmOchre ? rng.range(42, 52) : rng.range(30, 46);
        d.fillStyle = hsl(hue, sat, lit);
        d.fillRect(x + 2, y + 2, bw - 4, bh - 3.6);
        // Subtle clay surface mottling & kiln bevel
        const grad = d.createLinearGradient(x + 2, y + 2, x + 2, y + bh - 2);
        grad.addColorStop(0, 'rgba(255,238,214,0.18)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(28,12,6,0.34)');
        d.fillStyle = grad;
        d.fillRect(x + 2, y + 2, bw - 4, bh - 3.6);
        // Micro-pitted clay grain speckles
        for (let p = 0; p < 5; p++) {
          d.fillStyle = p % 2 === 0 ? 'rgba(30,14,8,0.22)' : 'rgba(240,218,195,0.14)';
          d.fillRect(x + 3 + rng.range(0, bw - 8), y + 3 + rng.range(0, bh - 7), rng.range(2, 6), rng.range(1, 2.5));
        }
      }
    }
    // Subtle weathering rain streaks
    for (let k = 0; k < 18; k++) {
      const sx = rng.range(0, s), sy = rng.range(0, s);
      const wg = d.createLinearGradient(sx, sy, sx, sy + 72);
      wg.addColorStop(0, 'rgba(26,18,14,0.16)');
      wg.addColorStop(1, 'rgba(26,18,14,0)');
      d.fillStyle = wg;
      d.fillRect(sx, sy, rng.range(6, 18), 72);
    }
  });

export const makeBrickBump = (seed = 187) => {
  const c = surfaceCanvas('#2a2a2a', 18, seed, 512, (d, rng, s) => {
    const rows = 24;
    const cols = 10;
    const bh = s / rows;
    const bw = s / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * bh;
      const off = r % 2 ? bw * 0.5 : 0;
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + off;
        const elev = Math.floor(rng.range(195, 240));
        d.fillStyle = `rgb(${elev},${elev},${elev})`;
        d.fillRect(x + 2.2, y + 2.2, bw - 4.4, bh - 4.0);
        // Slight recessed clay pits
        for (let p = 0; p < 4; p++) {
          d.fillStyle = 'rgba(110,110,110,0.45)';
          d.fillRect(x + 4 + rng.range(0, bw - 10), y + 3 + rng.range(0, bh - 7), rng.range(2, 6), 2);
        }
      }
    }
  });
  return toTex(c, { srgb: false, aniso: 8 });
};

/** Weathered exterior cedar clapboard & timber plank siding albedo + crisp overlapping bevel bump map. */
export const makeTimberSiding = (seed = 188) =>
  surface('#9a734c', 14, seed, 512, (d, rng, s) => {
    const boards = 12;
    const bh = s / boards;
    for (let r = 0; r < boards; r++) {
      const y = r * bh;
      const jointX = ((r * 193 + 82) % (s - 96)) + 48;
      const segs: [number, number][] = [[0, jointX], [jointX, s]];
      for (const [x0, x1] of segs) {
        const w = x1 - x0;
        const hue = 27 + rng.range(-5, 5);
        const sat = rng.range(24, 42);
        const lit = rng.range(36, 52);
        d.fillStyle = hsl(hue, sat, lit);
        d.fillRect(x0, y, w, bh);
        // Clapboard shadow gradient (bright top edge, darker lower lap)
        const lg = d.createLinearGradient(x0, y, x0, y + bh);
        lg.addColorStop(0, 'rgba(255,244,224,0.16)');
        lg.addColorStop(0.75, 'rgba(0,0,0,0)');
        lg.addColorStop(1, 'rgba(22,12,4,0.34)');
        d.fillStyle = lg;
        d.fillRect(x0, y, w, bh);
        // Wood grain & fine weathering lines
        for (let g = 0; g < 12; g++) {
          d.strokeStyle = g % 3 === 0 ? 'rgba(255,238,210,0.12)' : 'rgba(38,22,10,0.22)';
          d.lineWidth = rng.range(0.7, 1.5);
          const gy = y + rng.range(3, bh - 5);
          d.beginPath();
          d.moveTo(x0, gy);
          d.bezierCurveTo(x0 + w * 0.35, gy + rng.range(-2.5, 2.5), x0 + w * 0.65, gy + rng.range(-2.5, 2.5), x1, gy);
          d.stroke();
        }
        // Subtle nail heads near board butt joints
        d.fillStyle = 'rgba(28,22,18,0.45)';
        d.fillRect(x0 + 5, y + bh * 0.32, 2.2, 2.2);
        d.fillRect(x0 + 5, y + bh * 0.68, 2.2, 2.2);
      }
      // Deep horizontal lap shadow line
      d.fillStyle = 'rgba(18,10,4,0.72)';
      d.fillRect(0, y + bh - 2.5, s, 2.5);
      d.fillRect(jointX - 1, y, 2, bh);
    }
  });

export const makeTimberBump = (seed = 189) => {
  const c = surfaceCanvas('#888888', 16, seed, 512, (d, rng, s) => {
    const boards = 12;
    const bh = s / boards;
    for (let r = 0; r < boards; r++) {
      const y = r * bh;
      const jointX = ((r * 193 + 82) % (s - 96)) + 48;
      // Clapboard sloped profile
      const lg = d.createLinearGradient(0, y, 0, y + bh);
      lg.addColorStop(0, '#c8c8c8');
      lg.addColorStop(0.85, '#969696');
      lg.addColorStop(1, '#1c1c1c');
      d.fillStyle = lg;
      d.fillRect(0, y, s, bh);
      for (let g = 0; g < 8; g++) {
        d.strokeStyle = g % 2 === 0 ? 'rgba(235,235,235,0.22)' : 'rgba(55,55,55,0.25)';
        d.lineWidth = 1;
        const gy = y + rng.range(3, bh - 4);
        d.beginPath(); d.moveTo(0, gy); d.lineTo(s, gy); d.stroke();
      }
      d.fillStyle = '#141414';
      d.fillRect(0, y + bh - 3, s, 3);
      d.fillRect(jointX - 1.5, y, 3, bh);
    }
  });
  return toTex(c, { srgb: false, aniso: 8 });
};

/** Seamless 512x512 oak/walnut hardwood floorboards with staggered butt joints, plank bevels & knots. */
export const makeFloorboards = () =>
  surface('#916843', 14, 182, 512, (d, rng, s) => {
    const planks = 8;
    const ph = s / planks;
    for (let row = 0; row < planks; row++) {
      const y = row * ph;
      const jointX = ((row * 167 + 90) % (s - 80)) + 40;
      const segs: [number, number][] = [[0, jointX], [jointX, s]];
      for (const [x0, x1] of segs) {
        const hue = 25 + rng.range(-4, 4);
        const sat = rng.range(34, 48);
        const lit = rng.range(32, 46);
        d.fillStyle = hsl(hue, sat, lit);
        d.fillRect(x0, y, x1 - x0, ph);
        // Longitudinal wood grain streaks & subtle sheen variation
        for (let g = 0; g < 18; g++) {
          d.strokeStyle = g % 4 === 0 ? 'rgba(255,236,205,0.11)' : 'rgba(38,20,8,0.23)';
          d.lineWidth = rng.range(0.7, 1.9);
          d.beginPath();
          const gy = y + rng.range(3, ph - 4);
          d.moveTo(x0, gy);
          d.bezierCurveTo(x0 + (x1 - x0) * 0.33, gy + rng.range(-4, 4), x0 + (x1 - x0) * 0.66, gy + rng.range(-4, 4), x1, gy);
          d.stroke();
        }
        // Occasional wood knot with outer grain ring
        if (rng.chance(0.36) && x1 - x0 > 90) {
          const kx = rng.range(x0 + 26, x1 - 26);
          const ky = y + rng.range(12, ph - 12);
          d.fillStyle = 'rgba(36,18,8,0.48)';
          d.beginPath();
          d.ellipse(kx, ky, rng.range(6, 12), rng.range(3, 5.5), 0, 0, Math.PI * 2);
          d.fill();
          d.strokeStyle = 'rgba(54,28,12,0.34)';
          d.lineWidth = 1.2;
          d.beginPath();
          d.ellipse(kx, ky, rng.range(11, 18), rng.range(5, 8), 0, 0, Math.PI * 2);
          d.stroke();
        }
        // Subtle light bevel on top edge of plank
        d.fillStyle = 'rgba(255,240,214,0.14)';
        d.fillRect(x0 + 1, y + 1, x1 - x0 - 2, 1.5);
      }
      // Crisp dark plank groove seams (horizontal + staggered vertical butt joint)
      d.fillStyle = 'rgba(22,12,5,0.72)';
      d.fillRect(0, y, s, 2.2);
      d.fillRect(jointX - 1, y, 2.2, ph);
    }
  });

export const makeFloorboardsBump = () => {
  const c = surfaceCanvas('#8a8a8a', 18, 183, 512, (d, rng, s) => {
    const planks = 8;
    const ph = s / planks;
    for (let row = 0; row < planks; row++) {
      const y = row * ph;
      const jointX = ((row * 167 + 90) % (s - 80)) + 40;
      for (let g = 0; g < 14; g++) {
        d.strokeStyle = g % 2 === 0 ? 'rgba(225,225,225,0.20)' : 'rgba(52,52,52,0.26)';
        d.lineWidth = 1.1;
        const gy = y + rng.range(3, ph - 3);
        d.beginPath(); d.moveTo(0, gy); d.lineTo(s, gy); d.stroke();
      }
      d.fillStyle = '#141414';
      d.fillRect(0, y, s, 3);
      d.fillRect(jointX - 1.5, y, 3, ph);
    }
  });
  return toTex(c, { srgb: false, aniso: 8 });
};

/** Woven upholstery & leatherette furniture texture + matching tactile bump map. */
export const makeUpholstery = () =>
  surface('#d8d2c8', 12, 191, 256, (d, rng, s) => {
    // Cross-hatched woven textile fibers
    for (let y = 0; y < s; y += 4) {
      d.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
      d.fillRect(0, y, s, 2);
    }
    for (let x = 0; x < s; x += 4) {
      d.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
      d.fillRect(x, 0, 2, s);
    }
    // Subtle tufted seam lines
    d.strokeStyle = 'rgba(0,0,0,0.16)';
    d.lineWidth = 1.5;
    for (let k = 64; k < s; k += 64) {
      d.beginPath(); d.moveTo(0, k); d.lineTo(s, k); d.stroke();
      d.beginPath(); d.moveTo(k, 0); d.lineTo(k, s); d.stroke();
    }
    for (let i = 0; i < 40; i++) {
      d.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      d.fillRect(rng.range(0, s), rng.range(0, s), rng.range(8, 22), 2);
    }
  });

export const makeUpholsteryBump = () => {
  const c = surfaceCanvas('#848484', 24, 192, 256, (d, _rng, s) => {
    for (let y = 0; y < s; y += 4) {
      d.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#646464';
      d.fillRect(0, y, s, 2);
    }
    for (let x = 0; x < s; x += 4) {
      d.fillStyle = 'rgba(180,180,180,0.35)';
      d.fillRect(x, 0, 2, s);
    }
    d.strokeStyle = '#303030';
    d.lineWidth = 2;
    for (let k = 64; k < s; k += 64) {
      d.beginPath(); d.moveTo(0, k); d.lineTo(s, k); d.stroke();
    }
  });
  return toTex(c, { srgb: false, aniso: 4 });
};

/** Subtle warm architectural wall plaster & painted paneling texture. */
export const makeWallPlaster = () =>
  surface('#ece8df', 12, 196, 256, (d, rng, s) => {
    for (let k = 0; k < 28; k++) {
      const rx = rng.range(0, s), ry = rng.range(0, s), rad = rng.range(16, 48);
      const g = d.createRadialGradient(rx, ry, 2, rx, ry, rad);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(255,255,255,0.08)' : 'rgba(120,110,95,0.07)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
    }
    // Fine vertical wallpaper/panel seams
    d.strokeStyle = 'rgba(110,104,94,0.14)';
    d.lineWidth = 1;
    for (let x = 0; x < s; x += 64) {
      d.beginPath(); d.moveTo(x, 0); d.lineTo(x, s); d.stroke();
    }
  });

/** Coffered architectural ceiling tile grid texture + bump map. */
export const makeCeilingTile = () =>
  surface('#f1eee6', 10, 199, 256, (d, rng, s) => {
    const step = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * step, y = j * step;
      d.fillStyle = '#f3f0e8';
      d.fillRect(x + 4, y + 4, step - 8, step - 8);
      d.strokeStyle = 'rgba(120,115,105,0.34)';
      d.lineWidth = 3;
      d.strokeRect(x + 2, y + 2, step - 4, step - 4);
      d.strokeStyle = 'rgba(255,255,255,0.45)';
      d.lineWidth = 1.5;
      d.strokeRect(x + 6, y + 6, step - 12, step - 12);
      // Subtle acoustic micro-stipple
      for (let p = 0; p < 55; p++) {
        d.fillStyle = 'rgba(105,100,90,0.12)';
        d.fillRect(x + rng.range(10, step - 10), y + rng.range(10, step - 10), 2, 2);
      }
    }
  });

/** Crisp backlit illuminated architectural EXIT sign texture. */
export function makeExitSign() {
  const [c, d] = mk(256, 96);
  d.fillStyle = '#0e1714';
  d.fillRect(0, 0, 256, 96);
  d.strokeStyle = '#36f59a';
  d.lineWidth = 6;
  d.strokeRect(6, 6, 244, 84);
  d.fillStyle = '#143326';
  d.fillRect(12, 12, 232, 72);
  d.fillStyle = '#52ffb0';
  d.font = 'bold 52px Impact, "Arial Black", sans-serif';
  d.textAlign = 'center';
  d.textBaseline = 'middle';
  d.fillText('EXIT', 112, 50);
  // Running-man / directional arrow glyph
  d.beginPath();
  d.moveTo(188, 32);
  d.lineTo(222, 48);
  d.lineTo(188, 64);
  d.closePath();
  d.fill();
  return toTex(c, { repeat: false, aniso: 4 });
}

export const makeInteriorTile = () =>
  surface('#d8d4ca', 12, 31, 256, (d, rng, s) => {
    const step = s / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const alt = (i + j) % 2 === 0;
      d.fillStyle = alt ? hsl(40, 12, rng.range(80, 85)) : hsl(38, 10, rng.range(72, 77));
      d.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
    }
    d.strokeStyle = 'rgba(60,55,48,0.45)';
    d.lineWidth = 2;
    for (let k = 0; k <= 4; k++) {
      d.beginPath(); d.moveTo(k * step, 0); d.lineTo(k * step, s); d.stroke();
      d.beginPath(); d.moveTo(0, k * step); d.lineTo(s, k * step); d.stroke();
    }
  });

export const makeInteriorMarble = () =>
  surface('#ebe5d8', 10, 32, 256, (d, rng, s) => {
    // natural marble veining
    for (let k = 0; k < 14; k++) {
      d.strokeStyle = `rgba(130,120,104,${rng.range(0.08, 0.24)})`;
      d.lineWidth = rng.range(0.8, 2.5);
      d.beginPath();
      let x = rng.range(0, s), y = rng.range(0, s);
      d.moveTo(x, y);
      for (let q = 0; q < 6; q++) { x += rng.range(-40, 50); y += rng.range(-30, 40); d.lineTo(x, y); }
      d.stroke();
    }
    d.strokeStyle = 'rgba(110,100,85,0.28)';
    d.lineWidth = 1.5;
    d.strokeRect(0, 0, s, s);
    d.beginPath(); d.moveTo(s / 2, 0); d.lineTo(s / 2, s); d.moveTo(0, s / 2); d.lineTo(s, s / 2); d.stroke();
  });

export function makeWaterNormal(size = 256) {
  const h = new Float32Array(size * size);
  const rng = new Rng(77);
  const waves: number[][] = [];
  for (let k = 0; k < 9; k++) waves.push([rng.int(1, 6), rng.int(1, 6), rng.range(0, 6.28), rng.range(0.4, 1) / (k + 1)]);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const [fx, fy, ph, a] of waves) v += Math.sin(((x * fx + y * fy) / size) * Math.PI * 2 + ph) * a;
      h[y * size + x] = v;
    }
  const [c, d] = mk(size, size);
  const id = d.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x], dn = h[((y + 1) % size) * size + x];
      let nx = (l - r) * 1.5, ny = (u - dn) * 1.5, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      id.data[i] = (nx * 0.5 + 0.5) * 255;
      id.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      id.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      id.data[i + 3] = 255;
    }
  d.putImageData(id, 0, 0);
  return toTex(c, { srgb: false });
}

export function makeGlow() {
  const [c, d] = mk(128, 128);
  const g = d.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  d.fillStyle = g;
  d.fillRect(0, 0, 128, 128);
  return toTex(c, { repeat: false, aniso: 1 });
}

/** Soft radial contact shadow decal texture for pedestrians. */
export function makeContactShadow() {
  const [c, d] = mk(128, 128);
  const g = d.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.56)');
  g.addColorStop(0.52, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  d.fillStyle = g;
  d.fillRect(0, 0, 128, 128);
  return toTex(c, { repeat: false, aniso: 1 });
}

/** Soft rounded-rectangle underbody AO contact shadow for cars & aircraft. */
export function makeVehicleShadow() {
  const W = 128, H = 256;
  const [c, d] = mk(W, H);
  d.clearRect(0, 0, W, H);
  // Outer soft ambient penumbra
  const g1 = d.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, W * 0.56);
  g1.addColorStop(0, 'rgba(0,0,0,0.52)');
  g1.addColorStop(0.7, 'rgba(0,0,0,0.24)');
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  d.save();
  d.translate(W / 2, H / 2);
  d.scale(1, 1.85);
  d.fillStyle = g1;
  d.beginPath();
  d.arc(0, 0, W * 0.52, 0, Math.PI * 2);
  d.fill();
  d.restore();
  // Dense chassis core AO directly under frame
  d.save();
  d.filter = 'blur(8px)';
  d.fillStyle = 'rgba(0,0,0,0.68)';
  d.beginPath();
  d.roundRect(22, 24, W - 44, H - 48, 22);
  d.fill();
  d.restore();
  return toTex(c, { repeat: false, aniso: 4 });
}

// ---------------------------------------------------------------- 320+ GTA-6 Store Sign Atlas (8 cols x 42 rows, 2048x2048)
const SIGN_COLS = 8;
const SIGN_ROWS = 42;
export const SIGN_NAMES: string[] = STORES.map((s) => s.name);

export function makeSignAtlas() {
  const W = 2048, H = 2048;
  const cellW = W / SIGN_COLS; // 256
  const cellH = H / SIGN_ROWS; // ~48.76
  const [c, d] = mk(W, H);
  d.fillStyle = '#07070b';
  d.fillRect(0, 0, W, H);
  STORES.forEach((store, idx) => {
    const col = idx % SIGN_COLS;
    const row = Math.floor(idx / SIGN_COLS);
    const x = col * cellW;
    const y = row * cellH;
    // Rich style-specific sign backing & framing
    d.fillStyle = store.bg;
    d.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
    if (store.style === 'deco') {
      // Art Deco pastel horizontal trim stripes
      d.fillStyle = store.accent;
      d.fillRect(x + 6, y + 5, cellW - 12, 3);
      d.fillRect(x + 6, y + cellH - 8, cellW - 12, 3);
      d.strokeStyle = store.fg;
      d.lineWidth = 2;
      d.strokeRect(x + 4, y + 4, cellW - 8, cellH - 8);
    } else if (store.style === 'luxury') {
      // Gold hairline double border
      d.strokeStyle = store.accent;
      d.lineWidth = 2;
      d.strokeRect(x + 5, y + 5, cellW - 10, cellH - 10);
      d.strokeStyle = 'rgba(255,235,165,0.45)';
      d.lineWidth = 1;
      d.strokeRect(x + 9, y + 8, cellW - 18, cellH - 16);
    } else if (store.style === 'bodega') {
      // Warm storefront banner top bar + bold frame
      d.fillStyle = store.accent;
      d.fillRect(x + 3, y + 3, cellW - 6, 6);
      d.strokeStyle = store.fg;
      d.lineWidth = 2;
      d.strokeRect(x + 4, y + 4, cellW - 8, cellH - 8);
    } else if (store.style === 'diner') {
      // Retro chrome checkerboard corners + neon outline
      d.strokeStyle = store.accent;
      d.lineWidth = 2.5;
      d.strokeRect(x + 5, y + 5, cellW - 10, cellH - 10);
      d.fillStyle = store.fg;
      d.fillRect(x + 8, y + cellH / 2 - 3, 6, 6);
      d.fillRect(x + cellW - 14, y + cellH / 2 - 3, 6, 6);
    } else {
      // Neon / retail glowing border
      d.strokeStyle = store.fg;
      d.lineWidth = 2.5;
      d.strokeRect(x + 5, y + 5, cellW - 10, cellH - 10);
    }
    // Crisp auto-fitted store typography
    d.fillStyle = store.fg;
    const fontFamily = store.style === 'luxury'
      ? 'Georgia, "Times New Roman", serif'
      : store.style === 'deco'
        ? '"Trebuchet MS", Arial, sans-serif'
        : 'Impact, "Arial Black", sans-serif';
    let size = store.style === 'luxury' ? 23 : 27;
    d.font = `bold ${size}px ${fontFamily}`;
    while (d.measureText(store.name).width > cellW - 26 && size > 11) {
      size -= 1;
      d.font = `bold ${size}px ${fontFamily}`;
    }
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    d.fillText(store.name, x + cellW * 0.5, y + cellH * 0.53);
  });
  return toTex(c, { repeat: false, aniso: 8 });
}

export function signUV(nameOrIdx: string | number): [number, number, number, number] {
  const idx = typeof nameOrIdx === 'number'
    ? ((nameOrIdx % STORES.length) + STORES.length) % STORES.length
    : getStoreIndexByName(nameOrIdx);
  const col = idx % SIGN_COLS;
  const row = Math.floor(idx / SIGN_COLS);
  return [col / SIGN_COLS, 1 - (row + 1) / SIGN_ROWS, 1 / SIGN_COLS, 1 / SIGN_ROWS];
}

// highway interstate gantry signs (2x2 atlas)
export function makeHighwaySignAtlas() {
  const [c, d] = mk(1024, 512);
  const entries = [
    { top: 'I-95 NORTH · BELTWAY', sub: 'NORTH HILLS  ▲  3.0 KM' },
    { top: 'ROUTE 66 WEST · DUNES', sub: 'GOLDEN DUNES  ◀  2.5 KM' },
    { top: 'OCEAN CAUSEWAY SOUTH', sub: 'NOVA KEYS ISLAND  ▼  1.8 KM' },
    { top: 'GTA STIX DOWNTOWN', sub: 'METRO CORE · BUS HQ · BEACH  ▶' },
  ];
  entries.forEach((en, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
    d.fillStyle = '#0e5b34';
    d.fillRect(x, y, 512, 256);
    d.strokeStyle = '#f2f6f2';
    d.lineWidth = 10;
    d.strokeRect(x + 14, y + 14, 484, 228);
    d.fillStyle = '#ffffff';
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    d.font = 'bold 36px Arial, sans-serif';
    d.fillText(en.top, x + 256, y + 96);
    d.fillStyle = '#ffd659';
    d.font = 'bold 28px Arial, sans-serif';
    d.fillText(en.sub, x + 256, y + 166);
  });
  return toTex(c, { repeat: false });
}

/**
 * 2x2 Interstate Exit Gore & Diamond Hazard Sign Atlas (matching reference wooded interstate photo):
 *  - Cell (0,0): Green "EXIT 127A ↗" + yellow "OLD EXIT 52A" plate
 *  - Cell (1,0): Green "EXIT 104B ↗" + yellow "OLD EXIT 18B" plate
 *  - Cell (0,1): Green "EXIT 218A ↗" + yellow "OLD EXIT 42A" plate
 *  - Cell (1,1): Yellow 9-dot diamond gore object marker sign
 */
export function makeExitGoreSignAtlas() {
  const [c, d] = mk(1024, 1024);
  d.clearRect(0, 0, 1024, 1024);
  const drawExitCell = (ox: number, oy: number, exitCode: string, oldCode: string) => {
    // Upper green rounded highway exit shield
    d.fillStyle = '#0c6238';
    d.fillRect(ox + 16, oy + 16, 480, 344);
    d.strokeStyle = '#edf4ef';
    d.lineWidth = 14;
    d.strokeRect(ox + 30, oy + 30, 452, 316);
    d.fillStyle = '#f8faf8';
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    d.font = 'bold 84px Arial, sans-serif';
    d.fillText('EXIT', ox + 216, oy + 118);
    d.font = 'bold 118px Arial, sans-serif';
    d.fillText(exitCode, ox + 196, oy + 244);
    // Bold diagonal up-right exit arrow (↗)
    d.save();
    d.translate(ox + 392, oy + 244);
    d.rotate(-Math.PI / 4);
    d.fillStyle = '#f8faf8';
    d.fillRect(-52, -16, 68, 32);
    d.beginPath();
    d.moveTo(12, -46);
    d.lineTo(68, 0);
    d.lineTo(12, 46);
    d.closePath();
    d.fill();
    d.restore();

    // Lower bright amber-yellow "OLD EXIT ..." supplemental plate
    d.fillStyle = '#d4aa1e';
    d.fillRect(ox + 42, oy + 374, 428, 118);
    d.strokeStyle = '#181814';
    d.lineWidth = 8;
    d.strokeRect(ox + 50, oy + 382, 412, 102);
    d.fillStyle = '#151512';
    d.font = 'bold 54px Arial, sans-serif';
    d.fillText(oldCode, ox + 256, oy + 434);
  };

  drawExitCell(0, 0, '127A', 'OLD EXIT 52A');
  drawExitCell(512, 0, '104B', 'OLD EXIT 18B');
  drawExitCell(0, 512, '218A', 'OLD EXIT 42A');

  // Cell (1,1): Yellow 9-dot diamond gore marker sign (drawn square here, rotated 45 deg in 3D!)
  const gx = 512, gy = 512;
  d.fillStyle = '#d8b024';
  d.fillRect(gx + 24, gy + 24, 464, 464);
  d.strokeStyle = '#201c12';
  d.lineWidth = 10;
  d.strokeRect(gx + 34, gy + 34, 444, 444);
  // 3x3 reflective amber button dots
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = gx + 132 + col * 124;
      const cy = gy + 132 + row * 124;
      d.fillStyle = '#b48a10';
      d.beginPath();
      d.arc(cx, cy, 38, 0, Math.PI * 2);
      d.fill();
      d.fillStyle = '#f2ce3e';
      d.beginPath();
      d.arc(cx - 5, cy - 5, 26, 0, Math.PI * 2);
      d.fill();
    }
  }
  return toTex(c, { repeat: false, aniso: 8 });
}

// billboards / ads atlas (2x2, 512x256 each)
export function makeAdAtlas() {
  const [c, d] = mk(1024, 512);
  const ads = [
    { t: 'NOVA COLA', s: 'ICE COLD. EVERY TIME.', a: '#d11a2a', b: '#ff7b54' },
    { t: 'SKYLINE AIR', s: 'FLY ABOVE IT ALL', a: '#0f5fbf', b: '#45d1ff' },
    { t: 'BURGER BARON', s: 'FIT FOR A KING', a: '#e8a200', b: '#ffdd55' },
    { t: 'VICE MOTORS', s: 'DRIVE THE NIGHT', a: '#4b1fa8', b: '#ff4fd8' },
  ];
  ads.forEach((ad, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
    const g = d.createLinearGradient(x, y, x + 512, y + 256);
    g.addColorStop(0, ad.a); g.addColorStop(1, ad.b);
    d.fillStyle = g;
    d.fillRect(x, y, 512, 256);
    d.fillStyle = 'rgba(255,255,255,0.12)';
    d.beginPath(); d.arc(x + 420, y + 60, 120, 0, 7); d.fill();
    d.fillStyle = '#fff';
    d.textAlign = 'center';
    d.font = 'bold 64px Impact, "Arial Black", sans-serif';
    d.fillText(ad.t, x + 256, y + 120);
    d.font = 'bold 26px Arial, sans-serif';
    d.fillText(ad.s, x + 256, y + 170);
  });
  return toTex(c, { repeat: false });
}

// ---------------------------------------------------------------- foliage atlas (2x2, transparent)
export function makeLeafAtlas() {
  const S = 512;
  const [c, d] = mk(S, S);
  d.clearRect(0, 0, S, S);
  const rng = new Rng(451);
  d.translate(S / 2, S / 2);
  const leaf = (x: number, y: number, len: number, wid: number, a: number, col: string) => {
    d.save();
    d.translate(x, y);
    d.rotate(a);
    const g = d.createLinearGradient(0, -len / 2, 0, len / 2);
    g.addColorStop(0, col);
    g.addColorStop(0.55, shadeH(col, 0.82));
    g.addColorStop(1, shadeH(col, 0.6));
    d.fillStyle = g;
    d.beginPath();
    d.moveTo(0, -len / 2);
    d.bezierCurveTo(wid, -len / 4, wid * 0.9, len / 3.4, 0, len / 2);
    d.bezierCurveTo(-wid * 0.9, len / 3.4, -wid, -len / 4, 0, -len / 2);
    d.fill();
    d.strokeStyle = 'rgba(0,0,0,0.22)';
    d.lineWidth = 1.4;
    d.beginPath(); d.moveTo(0, -len / 2); d.lineTo(0, len / 2); d.stroke();
    for (let i = 1; i < 4; i++) {
      d.beginPath(); d.moveTo(0, -len / 2 + i * len / 5);
      d.lineTo(wid * 0.55, -len / 2 + i * len / 5 + 4);
      d.moveTo(0, -len / 2 + i * len / 5);
      d.lineTo(-wid * 0.55, -len / 2 + i * len / 5 + 4);
      d.stroke();
    }
    d.restore();
  };
  function shadeH(hslStr: string, k: number) {
    const m = hslStr.match(/hsl\((\d+),(\d+)%,(\d+)%\)/);
    if (!m) return hslStr;
    return `hsl(${m[1]},${m[2]}%,${Math.max(4, +m[3] * k)}%)`;
  }
  d.save(); d.translate(-128, -128);
  for (let i = 0; i < 46; i++) {
    const a = rng.next() * Math.PI * 2, r = Math.pow(rng.next(), 0.6) * 120;
    leaf(Math.cos(a) * r, Math.sin(a) * r, 62 + rng.range(-14, 22), 17 + rng.next() * 10, a + Math.PI / 2 + rng.range(-0.5, 0.5), `hsl(${rng.range(88, 125)},${rng.range(38, 58)}%,${rng.range(20, 38)}%)`);
  }
  d.restore();
  d.save(); d.translate(128, -128);
  for (let i = 0; i < 26; i++) {
    const y = -120 + i * 9;
    const w = 1 - i / 32;
    leaf((i % 2 ? 1 : -1) * 22 * w, y, 54 + rng.next() * 18, 6, Math.PI / 2 + (i % 2 ? 1 : -1) * 1.1, `hsl(${rng.range(120, 152)},${rng.range(30, 48)}%,${rng.range(14, 26)}%)`);
  }
  d.restore();
  d.save(); d.translate(-128, 128);
  d.strokeStyle = '#4a6b2a'; d.lineWidth = 5;
  d.beginPath(); d.moveTo(-110, 40); d.quadraticCurveTo(0, -70, 118, 20); d.stroke();
  for (let i = 0; i < 30; i++) {
    const t = i / 29;
    const x = -110 + t * 228, y = 40 - Math.sin(t * Math.PI) * 74;
    leaf(x, y, 58 - t * 22, 7, (i % 2 ? 1 : -1) * 0.9 + Math.PI / 2, `hsl(${rng.range(96, 128)},${rng.range(40, 58)}%,${rng.range(22, 40)}%)`);
  }
  d.restore();
  d.save(); d.translate(128, 128);
  for (let i = 0; i < 60; i++) {
    const a = rng.next() * Math.PI * 2, r = Math.pow(rng.next(), 0.5) * 118;
    leaf(Math.cos(a) * r, Math.sin(a) * r * 0.9, 30 + rng.next() * 26, 10 + rng.next() * 7, a + Math.PI / 2, `hsl(${rng.range(70, 110)},${rng.range(30, 55)}%,${rng.range(18, 34)}%)`);
  }
  d.restore();
  return toTex(c, { repeat: false, aniso: 4 });
}
export const LEAF_CELLS: [number, number, number, number][] = [
  [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5],
];

/** Subtle tactile plaster/stucco/stone grain bump map so untextured architectural trim & props never look flat plastic. */
export const makePropMicroBump = () => {
  const c = surfaceCanvas('#828282', 30, 517, 256, (d, rng, s) => {
    for (let k = 0; k < 55; k++) {
      const x = rng.range(0, s), y = rng.range(0, s), r = rng.range(6, 26);
      const g = d.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(225,225,225,0.22)' : 'rgba(42,42,42,0.22)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      d.fillStyle = g;
      d.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let k = 0; k < 220; k++) {
      d.fillStyle = rng.chance(0.5) ? 'rgba(210,210,210,0.18)' : 'rgba(55,55,55,0.18)';
      d.fillRect(rng.range(0, s), rng.range(0, s), rng.range(2, 9), rng.range(1, 4));
    }
  });
  return toTex(c, { srgb: false, aniso: 4 });
};

/** Architectural stucco/plaster subtle albedo + bump pair for realistic walls and exterior trims. */
export const makeWallPlasterBump = () => {
  const c = surfaceCanvas('#848484', 24, 521, 256, (d, rng, s) => {
    for (let k = 0; k < 42; k++) {
      const x = rng.range(0, s), y = rng.range(0, s), r = rng.range(10, 34);
      const g = d.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(215,215,215,0.20)' : 'rgba(56,56,56,0.20)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      d.fillStyle = g;
      d.fillRect(x - r, y - r, r * 2, r * 2);
    }
    d.strokeStyle = 'rgba(48,48,48,0.26)';
    d.lineWidth = 1.2;
    for (let x = 0; x < s; x += 64) {
      d.beginPath(); d.moveTo(x, 0); d.lineTo(x, s); d.stroke();
    }
  });
  return toTex(c, { srgb: false, aniso: 4 });
};

/** Procedural deeply furrowed natural tree bark albedo + bump pair (for realistic redwoods, firs, oaks & birches). */
export function makeForestBark(seed = 612) {
  const rng = new Rng(seed);
  const S = 256;
  const [c, d] = mk(S, S);
  d.fillStyle = '#c2bbb2';
  d.fillRect(0, 0, S, S);
  // Deep vertical bark fissures and organic overlapping ridges
  for (let x = 0; x < S; x += 6) {
    const shade = rng.range(58, 86);
    d.fillStyle = hsl(28 + rng.range(-5, 5), rng.range(8, 18), shade);
    d.fillRect(x, 0, rng.range(3, 7), S);
  }
  for (let k = 0; k < 64; k++) {
    d.strokeStyle = rng.chance(0.65) ? 'rgba(24,18,12,0.52)' : 'rgba(235,226,214,0.26)';
    d.lineWidth = rng.range(1.2, 3.4);
    d.beginPath();
    let x = rng.range(0, S);
    d.moveTo(x, 0);
    for (let y = 0; y <= S; y += 32) {
      x += rng.range(-5, 5);
      d.lineTo(x, y);
    }
    d.stroke();
  }
  // Lichen / moss speckles on shaded crevices
  for (let k = 0; k < 48; k++) {
    d.fillStyle = rng.chance(0.5) ? 'rgba(84,108,68,0.22)' : 'rgba(40,32,24,0.25)';
    d.beginPath();
    d.ellipse(rng.range(0, S), rng.range(0, S), rng.range(2, 8), rng.range(4, 14), 0, 0, Math.PI * 2);
    d.fill();
  }
  addNoise(d, S, S, 24, rng);
  return {
    map: toTex(c, { aniso: 4 }),
    bump: bumpFromCanvas(c, 1.85, 4),
  };
}

/** Procedural mottled layered pine-needle & leaf-canopy texture + bump map so forest crowns look organic, not smooth plastic. */
export function makeForestFoliage(seed = 619) {
  const rng = new Rng(seed);
  const S = 256;
  const [c, d] = mk(S, S);
  d.fillStyle = '#adb8a6';
  d.fillRect(0, 0, S, S);
  // Deep shaded canopy interior pockets + sunlit leaf/needle tufts
  for (let k = 0; k < 420; k++) {
    const x = rng.range(0, S);
    const y = rng.range(0, S);
    const rad = rng.range(3, 13);
    const bright = rng.chance(0.54);
    d.fillStyle = bright
      ? `rgba(${rng.int(196, 242)},${rng.int(214, 248)},${rng.int(186, 224)},0.48)`
      : `rgba(${rng.int(54, 92)},${rng.int(72, 108)},${rng.int(52, 86)},0.56)`;
    d.beginPath();
    d.ellipse(x, y, rad, rad * rng.range(0.45, 1.15), rng.range(0, Math.PI), 0, Math.PI * 2);
    d.fill();
  }
  // Fine pine needle / leaf vein micro-strokes
  for (let k = 0; k < 560; k++) {
    const x = rng.range(0, S);
    const y = rng.range(0, S);
    const a = rng.range(0, Math.PI * 2);
    const len = rng.range(4, 11);
    d.strokeStyle = rng.chance(0.5) ? 'rgba(232,245,218,0.34)' : 'rgba(28,44,24,0.42)';
    d.lineWidth = rng.range(0.8, 1.8);
    d.beginPath();
    d.moveTo(x, y);
    d.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    d.stroke();
  }
  addNoise(d, S, S, 20, rng);
  return {
    map: toTex(c, { aniso: 4 }),
    bump: bumpFromCanvas(c, 1.7, 4),
  };
}

