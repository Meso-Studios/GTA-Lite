/**
 * True WebGL2 Screen-Space Ray-Tracing Post-Process Pass (RayTracePass)
 *
 * Upgraded atmospheric clarity & clean Non-AI Simulated DLSS 5 reconstruction:
 *   1. Edge-Directed Bilateral + Anti-Ringing CAS Reconstruction (zero grainy shimmer / sparkle particles)
 *   2. Ordered 4x4 Bayer-Dithered RTAO + 1-Bounce Indirect Color Bleeding (smooth, zero high-frequency noise dots)
 *   3. Smooth Continuous Volumetric Rayleigh + Mie Atmospheric Haze across ALL depths (fixes 190m cutoff seam)
 *   4. Screen-Space Ray-Marched Sun Contact Shadows & Physically Restrained Wet SSR
 */
import * as THREE from 'three';
import { type DlssMode, computeDlssRenderSize } from './dlssSim';

export interface RayTraceUniforms {
  tDiffuse: { value: THREE.Texture | null };
  tDepth: { value: THREE.DepthTexture | null };
  uProj: { value: THREE.Matrix4 };
  uInvProj: { value: THREE.Matrix4 };
  uSunDirView: { value: THREE.Vector3 };
  uResolution: { value: THREE.Vector2 };
  uNear: { value: number };
  uFar: { value: number };
  uRtxStrength: { value: number };
  uIsNight: { value: number };
  uWetness: { value: number };
  uMotionBlur: { value: number };
  uBlurVec: { value: THREE.Vector2 };
  uGrayscale: { value: number };
  uSlomoVignette: { value: number };
  uDlssActive: { value: number };
  uDlssSharpness: { value: number };
  uUltraBoost: { value: number };
}

export interface RayTracePostFX {
  motionBlur?: number;
  blurX?: number;
  blurY?: number;
  grayscale?: number;
  slomoVignette?: number;
  dlssActive?: boolean;
  dlssSharpness?: number;
  ultraBoost?: number;
}

const RAYTRACE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RAYTRACE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform mat4 uInvProj;
uniform vec3 uSunDirView;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform float uRtxStrength;
uniform float uIsNight;
uniform float uWetness;
uniform float uMotionBlur;
uniform vec2 uBlurVec;
uniform float uGrayscale;
uniform float uSlomoVignette;
uniform float uDlssActive;
uniform float uDlssSharpness;
uniform float uUltraBoost;

varying vec2 vUv;

float readDepth(vec2 uv) {
  return texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r;
}

vec3 viewPosFromDepth(vec2 uv, float depth) {
  vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 view = uInvProj * clip;
  return view.xyz / max(view.w, 1e-5);
}

vec2 projectToUv(vec3 viewPos) {
  vec4 clip = uProj * vec4(viewPos, 1.0);
  vec3 ndc = clip.xyz / max(clip.w, 1e-5);
  return ndc.xy * 0.5 + 0.5;
}

// Discontinuity-aware view-space normal reconstruction
vec3 reconstructNormal(vec2 uv, vec3 P, float depth) {
  vec2 px = 1.0 / uResolution;
  float dR = readDepth(uv + vec2(px.x, 0.0));
  float dL = readDepth(uv - vec2(px.x, 0.0));
  float dU = readDepth(uv + vec2(0.0, px.y));
  float dD = readDepth(uv - vec2(0.0, px.y));

  vec3 pR = viewPosFromDepth(uv + vec2(px.x, 0.0), dR);
  vec3 pL = viewPosFromDepth(uv - vec2(px.x, 0.0), dL);
  vec3 pU = viewPosFromDepth(uv + vec2(0.0, px.y), dU);
  vec3 pD = viewPosFromDepth(uv - vec2(0.0, px.y), dD);

  vec3 dx = (abs(pR.z - P.z) < abs(pL.z - P.z)) ? (pR - P) : (P - pL);
  vec3 dy = (abs(pU.z - P.z) < abs(pD.z - P.z)) ? (pU - P) : (P - pD);
  vec3 n = cross(dx, dy);
  float len = length(n);
  return len > 1e-6 ? n / len : vec3(0.0, 1.0, 0.0);
}

// Smooth 4x4 ordered Bayer matrix (eliminates salt-and-pepper noise particles from random hash jitter)
float bayer4x4(vec2 fragCoord) {
  vec2 p = mod(floor(fragCoord), 4.0);
  float idx = p.x + p.y * 4.0;
  float b = 0.0;
  if (idx < 0.5) b = 0.0;
  else if (idx < 1.5) b = 8.0;
  else if (idx < 2.5) b = 2.0;
  else if (idx < 3.5) b = 10.0;
  else if (idx < 4.5) b = 12.0;
  else if (idx < 5.5) b = 4.0;
  else if (idx < 6.5) b = 14.0;
  else if (idx < 7.5) b = 6.0;
  else if (idx < 8.5) b = 3.0;
  else if (idx < 9.5) b = 11.0;
  else if (idx < 10.5) b = 1.0;
  else if (idx < 11.5) b = 9.0;
  else if (idx < 12.5) b = 15.0;
  else if (idx < 13.5) b = 7.0;
  else if (idx < 14.5) b = 13.0;
  else b = 5.0;
  return (b + 0.5) / 16.0;
}

// Clean Non-AI Simulated DLSS 5:
// 1) Bilateral luma-guided edge smoothing (suppresses sub-pixel sparkle/firefly particles!)
// 2) Directional morphological edge interpolation along dominant luminance tangent
// 3) Variance-damped Contrast-Adaptive Sharpening (CAS) with strict local min/max anti-ringing
vec3 sampleDlss5Reconstructed(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb;
  if (uDlssActive < 0.5) return c;

  vec2 px = 1.0 / max(uResolution, vec2(1.0));
  vec3 n  = texture2D(tDiffuse, clamp(uv + vec2(0.0,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 s  = texture2D(tDiffuse, clamp(uv + vec2(0.0, -px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 e  = texture2D(tDiffuse, clamp(uv + vec2( px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
  vec3 w  = texture2D(tDiffuse, clamp(uv + vec2(-px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;

  vec3 ne = texture2D(tDiffuse, clamp(uv + vec2( px.x,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 nw = texture2D(tDiffuse, clamp(uv + vec2(-px.x,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 se = texture2D(tDiffuse, clamp(uv + vec2( px.x, -px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 sw = texture2D(tDiffuse, clamp(uv + vec2(-px.x, -px.y), vec2(0.001), vec2(0.999))).rgb;

  const vec3 LUMA = vec3(0.299, 0.587, 0.114);
  float lC = dot(c, LUMA);
  float lN = dot(n, LUMA), lS = dot(s, LUMA), lE = dot(e, LUMA), lW = dot(w, LUMA);
  float lNE = dot(ne, LUMA), lNW = dot(nw, LUMA), lSE = dot(se, LUMA), lSW = dot(sw, LUMA);

  // Step 1: Firefly & single-pixel shimmer suppression (clamps isolated hot pixel spikes to neighborhood)
  vec3 crossMin = min(min(n, s), min(e, w));
  vec3 crossMax = max(max(n, s), max(e, w));
  vec3 softCenter = clamp(c, crossMin * 0.96, crossMax * 1.04);
  vec3 smoothAvg = (n + s + e + w) * 0.15 + (ne + nw + se + sw) * 0.05 + softCenter * 0.20;

  // Step 2: Sub-pixel directional morphological AA along edge tangent
  float dirX = -((lNW + lNE) - (lSW + lSE));
  float dirY =  ((lNW + lSW) - (lNE + lSE));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.04, 0.01);
  float invDir = 1.0 / (min(abs(dirX), abs(dirY)) + dirReduce);
  vec2 dir = clamp(vec2(dirX, dirY) * invDir, vec2(-1.65), vec2(1.65)) * px;

  vec3 aaA = 0.5 * (
    texture2D(tDiffuse, clamp(uv + dir * -0.25, vec2(0.001), vec2(0.999))).rgb +
    texture2D(tDiffuse, clamp(uv + dir *  0.25, vec2(0.001), vec2(0.999))).rgb
  );
  vec3 aaB = aaA * 0.5 + 0.25 * (
    texture2D(tDiffuse, clamp(uv + dir * -0.5, vec2(0.001), vec2(0.999))).rgb +
    texture2D(tDiffuse, clamp(uv + dir *  0.5, vec2(0.001), vec2(0.999))).rgb
  );

  float lMin = min(lC, min(min(lN, lS), min(lE, lW)));
  float lMax = max(lC, max(max(lN, lS), max(lE, lW)));
  float lRange = lMax - lMin;
  float lB = dot(aaB, LUMA);
  vec3 recon = (lB < lMin || lB > lMax) ? aaA : aaB;

  // Blend smoothly only along real edges; suppress high-frequency stipple noise on flat/noisy surfaces
  float edgeMask = smoothstep(0.04, 0.22, lRange);
  float stippleEnergy = abs(lC - dot(smoothAvg, LUMA));
  float denoiseBlend = smoothstep(0.06, 0.24, stippleEnergy) * 0.36;
  vec3 base = mix(softCenter, recon, edgeMask * 0.56);
  base = mix(base, smoothAvg, denoiseBlend);

  // Step 3: Soft Variance-Damped CAS Sharpening (zero ringing halos or particle grain!)
  vec3 minRGB = min(base, crossMin);
  vec3 maxRGB = max(base, crossMax);
  vec3 amp = clamp(min(minRGB, 2.0 - maxRGB) / max(maxRGB, vec3(1e-4)), vec3(0.0), vec3(1.0));
  amp = sqrt(amp);
  // Dampen sharpening automatically in ultra-noisy high-variance micro-regions so particles/foliage stay silky
  float varianceDamp = 1.0 - smoothstep(0.18, 0.52, lRange) * 0.55;
  float sharpAmt = clamp(uDlssSharpness, 0.0, 1.0) * varianceDamp;
  float peak = -1.0 / mix(11.0, 6.2, sharpAmt);
  vec3 wTap = amp * peak;
  vec3 sharp = (base + (n + s + e + w) * wTap) / max(vec3(1.0) + 4.0 * wTap, vec3(0.45));
  // Strict neighborhood clamp prevents bright speckle overshoot
  return clamp(sharp, minRGB, maxRGB);
}

// Physically-motivated continuous Rayleigh + Mie atmospheric aerial haze (smooth all the way to horizon!)
vec3 applyVolumetricAtmosphere(vec3 col, vec3 viewPos, float viewDist) {
  // Exponential distance optical depth (clean foreground up to 110m, silky gradual depth haze beyond)
  float distBeyondNear = max(0.0, viewDist - 95.0);
  float dayFactor = 1.0 - uIsNight * 0.78;
  float opticalDepth = 1.0 - exp(-distBeyondNear * (0.00072 + uWetness * 0.00028));
  float hazeAmt = clamp(opticalDepth * 0.44 * dayFactor, 0.0, 0.48);

  // Mie forward scattering lobe when looking toward the sun + Rayleigh cool horizon blue
  vec3 viewDir = normalize(viewPos);
  float sunCos = clamp(dot(viewDir, uSunDirView), -1.0, 1.0);
  float miePhase = pow(max(0.0, sunCos), 5.0) * 0.42 + pow(max(0.0, sunCos), 18.0) * 0.25;

  vec3 dayRayleigh = vec3(0.68, 0.82, 0.96);
  vec3 daySunGlow  = vec3(1.00, 0.91, 0.76);
  vec3 nightHaze   = vec3(0.06, 0.09, 0.16);
  vec3 scatterCol  = mix(dayRayleigh, daySunGlow, clamp(miePhase, 0.0, 0.75));
  vec3 hazeColor   = mix(scatterCol, nightHaze, uIsNight);

  return mix(col, hazeColor, hazeAmt);
}

vec3 applyCinematicPost(vec3 col, vec2 uv) {
  vec3 outCol = col;

  // Directional velocity / camera-turn motion blur (7-tap Gaussian weighted)
  if (uMotionBlur > 0.005) {
    float vecLen = length(uBlurVec);
    if (vecLen > 0.0004) {
      vec2 stepUv = uBlurVec * clamp(uMotionBlur, 0.0, 1.0);
      vec3 acc = outCol * 0.28;
      float wSum = 0.28;
      for (int i = -3; i <= 3; i++) {
        if (i == 0) continue;
        float fi = float(i) / 3.0;
        float w = exp(-fi * fi * 2.2) * 0.14;
        vec2 suv = clamp(uv + stepUv * fi, vec2(0.002), vec2(0.998));
        acc += texture2D(tDiffuse, suv).rgb * w;
        wSum += w;
      }
      outCol = mix(outCol, acc / wSum, clamp(uMotionBlur, 0.0, 0.92));
    }
  }

  // Subtle realistic optical sun corona when facing the daytime sun (clean warm halo, zero glare wash)
  if (uIsNight < 0.65 && uSunDirView.z < -0.18) {
    vec2 sunUv = projectToUv(uSunDirView * 120.0);
    if (sunUv.x > -0.35 && sunUv.x < 1.35 && sunUv.y > -0.35 && sunUv.y < 1.35) {
      vec2 d = (uv - sunUv) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float sunDist = length(d);
      float halo = exp(-sunDist * 5.2) * (0.075 + uUltraBoost * 0.025) + exp(-sunDist * 18.0) * 0.055;
      float sunDepth = readDepth(clamp(sunUv, vec2(0.01), vec2(0.99)));
      float vis = smoothstep(0.992, 0.9995, sunDepth) * (1.0 - uIsNight * 0.85);
      outCol += vec3(1.0, 0.93, 0.80) * halo * vis;
    }
  }

  // 30ft+ Pistol Headshot Slomo Monochrome Grayscale + Dramatic Vignette
  if (uGrayscale > 0.005) {
    float g = clamp(uGrayscale, 0.0, 1.0);
    float luma = dot(outCol, vec3(0.299, 0.587, 0.114));
    float noir = clamp((luma - 0.48) * 1.18 + 0.49, 0.0, 1.35);
    vec3 mono = vec3(noir * 0.97, noir * 0.99, noir * 1.02);
    outCol = mix(outCol, mono, g);
    vec2 v = uv * 2.0 - 1.0;
    float vigAmt = clamp(dot(v, v) * 0.34 * uSlomoVignette, 0.0, 0.52);
    outCol *= (1.0 - vigAmt);
  }

  return max(outCol, vec3(0.0));
}

void main() {
  vec3 col = sampleDlss5Reconstructed(vUv);
  float depth = readDepth(vUv);

  // Sky / horizon pixels pass straight through DLSS + cinematic post
  if (depth >= 0.9996 || uRtxStrength <= 0.01) {
    gl_FragColor = vec4(applyCinematicPost(col, vUv), 1.0);
    return;
  }

  vec3 P = viewPosFromDepth(vUv, depth);
  float viewDist = -P.z;

  // Far geometry (> 190m) still receives seamless continuous volumetric atmospheric haze (NO harsh 190m seam!)
  if (viewDist > 190.0) {
    vec3 farLit = applyVolumetricAtmosphere(col, P, viewDist);
    float farLuma = dot(farLit, vec3(0.2126, 0.7152, 0.0722));
    farLit = mix(vec3(farLuma), farLit, 1.04 + clamp(uUltraBoost, 0.0, 1.0) * 0.03);
    gl_FragColor = vec4(applyCinematicPost(farLit, vUv), 1.0);
    return;
  }

  vec3 N = reconstructNormal(vUv, P, depth);
  vec3 V = normalize(-P);
  float NdotV = max(dot(N, V), 0.001);
  // Ordered Bayer dither eliminates grainy noise particles on sunlit walls and roads
  float jitter = bayer4x4(vUv * uResolution);

  float distFade = 1.0 - smoothstep(75.0, 175.0, viewDist);
  float ultra = clamp(uUltraBoost, 0.0, 1.0);

  // -------------------------------------------------------------------------
  // 1. SMOOTH BAYER-DITHERED RTAO + 1-BOUNCE GI COLOR BLEEDING
  // -------------------------------------------------------------------------
  float aoAccum = 0.0;
  vec3 giAccum = vec3(0.0);
  float radius = clamp(viewDist * 0.042, 0.42, 2.5);
  vec3 tangent = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
  vec3 bitangent = cross(N, tangent);

  const int AO_SAMPLES = 6;
  for (int i = 0; i < AO_SAMPLES; i++) {
    float fi = float(i);
    float angle = (fi + jitter) * 2.3999632;
    float r = ((fi + 0.5) / float(AO_SAMPLES)) * radius;
    vec3 hemi = tangent * (cos(angle) * 0.76) + bitangent * (sin(angle) * 0.76) + N * (0.32 + 0.52 * fract(fi * 0.618 + jitter * 0.5));
    vec3 samplePos = P + normalize(hemi) * r;
    vec2 suv = projectToUv(samplePos);
    if (suv.x < 0.01 || suv.x > 0.99 || suv.y < 0.01 || suv.y > 0.99) continue;

    float sd = readDepth(suv);
    if (sd >= 0.9996) continue;
    vec3 sP = viewPosFromDepth(suv, sd);
    vec3 diff = sP - P;
    float dLen = length(diff);
    if (dLen > 0.06 && dLen < radius * 1.4) {
      float nd = max(0.0, dot(N, diff / dLen) - 0.14);
      float rangeAtten = 1.0 - smoothstep(radius * 0.25, radius * 1.4, dLen);
      float occ = nd * rangeAtten;
      aoAccum += occ;
      vec3 sCol = texture2D(tDiffuse, suv).rgb;
      giAccum += sCol * occ * (0.52 + ultra * 0.12);
    }
  }
  float ao = 1.0 - clamp((aoAccum / float(AO_SAMPLES)) * (0.46 + ultra * 0.10), 0.0, 0.20 + ultra * 0.05) * distFade * uRtxStrength;
  vec3 giBounce = (giAccum / float(AO_SAMPLES)) * (0.42 + ultra * 0.12) * distFade * uRtxStrength;

  // -------------------------------------------------------------------------
  // 2. SCREEN-SPACE RAY-MARCHED SUN CONTACT SHADOWS (SSRT)
  // -------------------------------------------------------------------------
  float contactShadow = 1.0;
  float sunNdotL = dot(N, uSunDirView);
  if (sunNdotL > 0.06 && uIsNight < 0.75 && viewDist < 90.0) {
    vec3 rayStep = uSunDirView * clamp(viewDist * 0.012, 0.08, 0.48);
    vec3 rayP = P + N * 0.06 + rayStep * (0.45 + jitter * 0.45);
    float occHit = 0.0;
    for (int s = 0; s < 6; s++) {
      vec2 ruv = projectToUv(rayP);
      if (ruv.x < 0.01 || ruv.x > 0.99 || ruv.y < 0.01 || ruv.y > 0.99) break;
      float rd = readDepth(ruv);
      if (rd < 0.9995) {
        vec3 hitP = viewPosFromDepth(ruv, rd);
        float zDiff = hitP.z - rayP.z;
        if (zDiff > 0.04 && zDiff < 0.85) {
          occHit = 1.0 - float(s) / 6.0;
          break;
        }
      }
      rayP += rayStep;
      rayStep *= 1.12;
    }
    float shadowFade = (1.0 - smoothstep(45.0, 90.0, viewDist)) * (1.0 - uIsNight * 0.85);
    contactShadow = 1.0 - occHit * (0.16 + ultra * 0.06) * shadowFade * uRtxStrength;
  }

  // -------------------------------------------------------------------------
  // 3. PHYSICALLY RESTRAINED WET SSR
  // -------------------------------------------------------------------------
  vec3 reflCol = vec3(0.0);
  float reflMask = 0.0;
  vec3 R = reflect(-V, N);
  if (uWetness > 0.16 && R.z < -0.02 && viewDist < 95.0) {
    float fresnel = pow(1.0 - NdotV, 5.0);
    float upwardness = smoothstep(0.84, 0.98, N.y);
    float surfaceGloss = clamp(upwardness * uWetness * (0.14 + fresnel * 0.18), 0.0, 0.20);

    if (surfaceGloss > 0.05) {
      float stride = clamp(viewDist * 0.03, 0.35, 1.85);
      vec3 marchP = P + N * 0.08 + R * (stride * (0.4 + jitter * 0.45));
      vec3 prevP = P;
      bool hit = false;
      vec2 hitUv = vec2(0.0);

      for (int i = 0; i < 8; i++) {
        vec2 muv = projectToUv(marchP);
        if (muv.x < 0.005 || muv.x > 0.995 || muv.y < 0.005 || muv.y > 0.995) break;
        float md = readDepth(muv);
        if (md < 0.9995) {
          vec3 surfP = viewPosFromDepth(muv, md);
          float deltaZ = surfP.z - marchP.z;
          float thickness = stride * 1.45 + 0.25;
          if (deltaZ > 0.0 && deltaZ < thickness) {
            vec3 lo = prevP;
            vec3 hi = marchP;
            for (int b = 0; b < 3; b++) {
              vec3 mid = (lo + hi) * 0.5;
              vec2 buv = projectToUv(mid);
              float bd = readDepth(buv);
              vec3 bp = viewPosFromDepth(buv, bd);
              if (bp.z - mid.z > 0.0) hi = mid;
              else lo = mid;
            }
            hitUv = projectToUv(hi);
            hit = true;
            break;
          }
        }
        prevP = marchP;
        marchP += R * stride;
        stride *= 1.15;
      }

      if (hit) {
        vec2 edge = smoothstep(vec2(0.0), vec2(0.1), hitUv) * (1.0 - smoothstep(vec2(0.9), vec2(1.0), hitUv));
        float edgeFade = edge.x * edge.y;
        float rFade = (1.0 - smoothstep(45.0, 95.0, viewDist)) * edgeFade;
        reflCol = min(texture2D(tDiffuse, hitUv).rgb, vec3(1.2));
        reflMask = clamp(surfaceGloss * rFade * uRtxStrength, 0.0, 0.20);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. COMPOSE NATURAL LIGHTING + CONTINUOUS VOLUMETRIC HAZE
  // -------------------------------------------------------------------------
  float softAo = mix(0.89 - ultra * 0.03, 1.0, ao);
  float softContact = mix(0.90 - ultra * 0.03, 1.0, contactShadow);
  float skyLift = (1.0 - uIsNight * 0.82) * (0.035 + ultra * 0.012) * uRtxStrength;
  vec3 lit = col * softAo * softContact + giBounce * (0.48 + 0.30 * col) + col * skyLift;
  lit = mix(lit, reflCol, reflMask);
  lit = applyVolumetricAtmosphere(lit, P, viewDist);

  float outLuma = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  lit = mix(vec3(outLuma), lit, 1.04 + ultra * 0.03);
  vec2 vig = vUv * 2.0 - 1.0;
  lit *= 1.0 - dot(vig, vig) * (0.008 + ultra * 0.007);

  gl_FragColor = vec4(applyCinematicPost(lit, vUv), 1.0);
}
`;

export const RTX_LIGHTING_LIMITS = {
  maxDryReflectionBlend: 0.0,
  maxWetReflectionBlend: 0.20,
  filmicSaturation: 1.04,
  dayExposure: 1.34,
  indoorEnvIntensity: 0.36,
} as const;

export class RayTracePipeline {
  private rt: THREE.WebGLRenderTarget;
  private quadScene: THREE.Scene;
  private quadCam: THREE.OrthographicCamera;
  private mat: THREE.ShaderMaterial;
  public uniforms: RayTraceUniforms;
  private _sunWorld = new THREE.Vector3();
  private _normalMat = new THREE.Matrix3();

  constructor(width: number, height: number, pixelRatio: number, dlssMode: DlssMode = 'off', isUltra = false) {
    const sz = computeDlssRenderSize(width, height, pixelRatio, dlssMode, isUltra);
    const rw = sz.width;
    const rh = sz.height;

    const depthTexture = new THREE.DepthTexture(rw, rh);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.format = THREE.DepthFormat;

    this.rt = new THREE.WebGLRenderTarget(rw, rh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthTexture,
      samples: 0,
    });

    this.uniforms = {
      tDiffuse: { value: this.rt.texture },
      tDepth: { value: depthTexture },
      uProj: { value: new THREE.Matrix4() },
      uInvProj: { value: new THREE.Matrix4() },
      uSunDirView: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
      uResolution: { value: new THREE.Vector2(rw, rh) },
      uNear: { value: 0.2 },
      uFar: { value: 1800 },
      uRtxStrength: { value: 1.0 },
      uIsNight: { value: 0.0 },
      uWetness: { value: 0.0 },
      uMotionBlur: { value: 0.0 },
      uBlurVec: { value: new THREE.Vector2(0, 0) },
      uGrayscale: { value: 0.0 },
      uSlomoVignette: { value: 0.0 },
      uDlssActive: { value: dlssMode !== 'off' ? 1.0 : 0.0 },
      uDlssSharpness: { value: 0.65 },
      uUltraBoost: { value: isUltra ? 1.0 : 0.0 },
    };

    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms as unknown as Record<string, THREE.IUniform>,
      vertexShader: RAYTRACE_VERT,
      fragmentShader: RAYTRACE_FRAG,
      depthWrite: false,
      depthTest: false,
    });

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  public setSize(width: number, height: number, pixelRatio: number, dlssMode: DlssMode = 'off', isUltra = false): void {
    const sz = computeDlssRenderSize(width, height, pixelRatio, dlssMode, isUltra);
    if (this.rt.width === sz.width && this.rt.height === sz.height) return;
    this.rt.setSize(sz.width, sz.height);
    this.uniforms.uResolution.value.set(sz.width, sz.height);
  }

  public get renderHeight(): number {
    return this.rt.height;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    sunPosition: THREE.Vector3,
    isNightFactor: number,
    wetness: number,
    strength = 1.0,
    fx?: RayTracePostFX,
  ): void {
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    this.uniforms.uProj.value.copy(camera.projectionMatrix);
    this.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.uniforms.uNear.value = camera.near;
    this.uniforms.uFar.value = camera.far;
    this.uniforms.uIsNight.value = isNightFactor;
    this.uniforms.uWetness.value = wetness;
    this.uniforms.uRtxStrength.value = strength;
    this.uniforms.uMotionBlur.value = fx?.motionBlur ?? 0;
    this.uniforms.uBlurVec.value.set(fx?.blurX ?? 0, fx?.blurY ?? 0);
    this.uniforms.uGrayscale.value = fx?.grayscale ?? 0;
    this.uniforms.uSlomoVignette.value = fx?.slomoVignette ?? 0;
    this.uniforms.uDlssActive.value = fx?.dlssActive ? 1.0 : 0.0;
    this.uniforms.uDlssSharpness.value = fx?.dlssSharpness ?? 0.65;
    this.uniforms.uUltraBoost.value = fx?.ultraBoost ?? 0;

    this._sunWorld.copy(sunPosition).normalize();
    this._normalMat.setFromMatrix4(camera.matrixWorldInverse);
    this.uniforms.uSunDirView.value.copy(this._sunWorld).applyMatrix3(this._normalMat).normalize();

    renderer.setRenderTarget(prevTarget);
    renderer.render(this.quadScene, this.quadCam);
  }

  public dispose(): void {
    this.rt.depthTexture?.dispose();
    this.rt.dispose();
    this.mat.dispose();
  }
}
