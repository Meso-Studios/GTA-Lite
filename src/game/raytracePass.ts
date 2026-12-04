/**
 * High-Fidelity WebGL2 Screen-Space Ray-Tracing & Reconstruction Pass (RayTracePass)
 *
 * Upgraded realism & frame-rate architecture:
 *   1. Fast 1-tap passthrough when DLSS & RTX are disabled, 5-tap CAS on native, 9-tap directional DLSS 5 Sim
 *   2. 2-op Interleaved Gradient Noise (IGN) replacing 16-branch Bayer dithering (higher FPS + cleaner gradients)
 *   3. Horizon-Weighted Micro-GTAO + 1-Bounce GI Color Bleeding (grounded curbs, tires, architectural recesses)
 *   4. 5-Step Exponential Sun Contact Shadows (SSRT) up to 84m with adaptive uRayQuality tier scaling
 *   5. Physically Restrained Schlick-Fresnel SSR on wet streets & glazed grazing surfaces + seamless Rayleigh/Mie haze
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
  uRayQuality: { value: number };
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
  rayQuality?: number;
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
uniform float uRayQuality;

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

// Discontinuity-aware view-space normal reconstruction (preserves razor-sharp building & curb edges)
vec3 reconstructNormal(vec2 uv, vec3 P) {
  vec2 px = 1.0 / max(uResolution, vec2(1.0));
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

// 2-op Interleaved Gradient Noise (Jimenez / COD:AW) — zero branches, zero clumping, much faster than 4x4 Bayer!
float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

// Clean Non-AI Simulated DLSS 5 Reconstruction + Fast Native CAS / 1-Tap Passthrough
vec3 sampleReconstructed(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb;

  // Fast 1-tap passthrough when neither DLSS nor RTX is active (maximal FPS for post-FX only frames)
  if (uDlssActive < 0.5 && uRtxStrength <= 0.01) {
    return c;
  }

  vec2 px = 1.0 / max(uResolution, vec2(1.0));
  vec3 n  = texture2D(tDiffuse, clamp(uv + vec2(0.0,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 s  = texture2D(tDiffuse, clamp(uv + vec2(0.0, -px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 e  = texture2D(tDiffuse, clamp(uv + vec2( px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;
  vec3 w  = texture2D(tDiffuse, clamp(uv + vec2(-px.x, 0.0), vec2(0.001), vec2(0.999))).rgb;

  // Fast 5-tap Contrast-Adaptive Sharpening on native res (saves 8 texture fetches per pixel!)
  if (uDlssActive < 0.5) {
    vec3 crossMin = min(min(n, s), min(e, w));
    vec3 crossMax = max(max(n, s), max(e, w));
    vec3 minRGB = min(c, crossMin);
    vec3 maxRGB = max(c, crossMax);
    vec3 amp = sqrt(clamp(min(minRGB, 2.0 - maxRGB) / max(maxRGB, vec3(1e-4)), vec3(0.0), vec3(1.0)));
    vec3 wTap = amp * (-1.0 / 8.0);
    vec3 sharp = (c + (n + s + e + w) * wTap) / max(vec3(1.0) + 4.0 * wTap, vec3(0.42));
    return clamp(sharp, minRGB, maxRGB);
  }

  vec3 ne = texture2D(tDiffuse, clamp(uv + vec2( px.x,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 nw = texture2D(tDiffuse, clamp(uv + vec2(-px.x,  px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 se = texture2D(tDiffuse, clamp(uv + vec2( px.x, -px.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 sw = texture2D(tDiffuse, clamp(uv + vec2(-px.x, -px.y), vec2(0.001), vec2(0.999))).rgb;

  const vec3 LUMA = vec3(0.299, 0.587, 0.114);
  float lC = dot(c, LUMA);
  float lN = dot(n, LUMA), lS = dot(s, LUMA), lE = dot(e, LUMA), lW = dot(w, LUMA);
  float lNE = dot(ne, LUMA), lNW = dot(nw, LUMA), lSE = dot(se, LUMA), lSW = dot(sw, LUMA);

  vec3 crossMin = min(min(n, s), min(e, w));
  vec3 crossMax = max(max(n, s), max(e, w));

  float dirX = -((lNW + lNE) - (lSW + lSE));
  float dirY =  ((lNW + lSW) - (lNE + lSE));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.04, 0.01);
  float invDir = 1.0 / (min(abs(dirX), abs(dirY)) + dirReduce);
  vec2 dir = clamp(vec2(dirX, dirY) * invDir, vec2(-1.5), vec2(1.5)) * px;

  vec3 aaA = 0.5 * (
    texture2D(tDiffuse, clamp(uv + dir * -0.25, vec2(0.001), vec2(0.999))).rgb +
    texture2D(tDiffuse, clamp(uv + dir *  0.25, vec2(0.001), vec2(0.999))).rgb
  );

  float lMin = min(lC, min(min(lN, lS), min(lE, lW)));
  float lMax = max(lC, max(max(lN, lS), max(lE, lW)));
  float edgeMask = smoothstep(0.06, 0.24, lMax - lMin);
  vec3 base = mix(c, aaA, edgeMask * 0.48);

  vec3 minRGB = min(base, crossMin);
  vec3 maxRGB = max(base, crossMax);
  vec3 amp = sqrt(clamp(min(minRGB, 2.0 - maxRGB) / max(maxRGB, vec3(1e-4)), vec3(0.0), vec3(1.0)));
  float sharpAmt = clamp(uDlssSharpness, 0.25, 1.0);
  float peak = -1.0 / mix(10.0, 5.4, sharpAmt);
  vec3 wTap = amp * peak;
  vec3 sharp = (base + (n + s + e + w) * wTap) / max(vec3(1.0) + 4.0 * wTap, vec3(0.42));
  return clamp(sharp, minRGB, maxRGB);
}

// Continuous Rayleigh + Mie atmospheric aerial perspective (starts smoothly beyond 230m so foreground & mid-city stay crisp)
vec3 applyVolumetricAtmosphere(vec3 col, vec3 viewPos, float viewDist) {
  float distBeyondNear = max(0.0, viewDist - 230.0);
  float dayFactor = 1.0 - uIsNight * 0.78;
  float opticalDepth = 1.0 - exp(-distBeyondNear * (0.00036 + uWetness * 0.00018));
  float hazeAmt = clamp(opticalDepth * 0.27 * dayFactor, 0.0, 0.34);

  vec3 viewDir = normalize(viewPos);
  float sunCos = clamp(dot(viewDir, uSunDirView), -1.0, 1.0);
  float miePhase = pow(max(0.0, sunCos), 5.0) * 0.44 + pow(max(0.0, sunCos), 20.0) * 0.28;

  vec3 dayRayleigh = vec3(0.64, 0.80, 0.96);
  vec3 daySunGlow  = vec3(1.00, 0.89, 0.72);
  vec3 nightHaze   = vec3(0.05, 0.08, 0.15);
  vec3 scatterCol  = mix(dayRayleigh, daySunGlow, clamp(miePhase, 0.0, 0.78));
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

  // Subtle physically-inspired optical sun corona when facing the daytime sun
  if (uIsNight < 0.68 && uSunDirView.z < -0.16) {
    vec2 sunUv = projectToUv(uSunDirView * 120.0);
    if (sunUv.x > -0.35 && sunUv.x < 1.35 && sunUv.y > -0.35 && sunUv.y < 1.35) {
      vec2 d = (uv - sunUv) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float sunDist = length(d);
      float halo = exp(-sunDist * 4.8) * (0.082 + uUltraBoost * 0.028) + exp(-sunDist * 19.0) * 0.062;
      float sunDepth = readDepth(clamp(sunUv, vec2(0.01), vec2(0.99)));
      float vis = smoothstep(0.992, 0.9995, sunDepth) * (1.0 - uIsNight * 0.85);
      outCol += vec3(1.0, 0.91, 0.76) * halo * vis;
    }
  }

  // Headshot Slomo Monochrome Noir + Vignette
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
  vec3 col = sampleReconstructed(vUv);
  float depth = readDepth(vUv);

  // Sky / horizon pixels or RTX off bypass expensive screen-space raytracing completely
  if (depth >= 0.9996 || uRtxStrength <= 0.01) {
    gl_FragColor = vec4(applyCinematicPost(col, vUv), 1.0);
    return;
  }

  vec3 P = viewPosFromDepth(vUv, depth);
  float viewDist = -P.z;

  // Far geometry (> 195m) receives continuous volumetric aerial haze without ray-marching cost
  if (viewDist > 195.0) {
    vec3 farLit = applyVolumetricAtmosphere(col, P, viewDist);
    float farLuma = dot(farLit, vec3(0.2126, 0.7152, 0.0722));
    farLit = mix(vec3(farLuma), farLit, 1.04 + clamp(uUltraBoost, 0.0, 1.0) * 0.03);
    gl_FragColor = vec4(applyCinematicPost(farLit, vUv), 1.0);
    return;
  }

  vec3 N = reconstructNormal(vUv, P);
  vec3 V = normalize(-P);
  float NdotV = max(dot(N, V), 0.001);
  float jitter = ign(vUv * uResolution);

  float qScale = clamp(uRayQuality, 0.5, 1.0);
  float ultra = clamp(uUltraBoost, 0.0, 1.0);
  float distFade = 1.0 - smoothstep(82.0 * qScale, 185.0 * qScale, viewDist);

  // -------------------------------------------------------------------------
  // 1. HORIZON-WEIGHTED MICRO-GTAO + 1-BOUNCE GI COLOR BLEEDING
  // -------------------------------------------------------------------------
  float aoAccum = 0.0;
  vec3 giAccum = vec3(0.0);
  float radius = clamp(viewDist * 0.044, 0.40, 2.75);
  vec3 tangent = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
  vec3 bitangent = cross(N, tangent);

  const int AO_SAMPLES = 4;
  for (int i = 0; i < AO_SAMPLES; i++) {
    float fi = float(i);
    float angle = (fi + jitter) * 2.3999632; // Golden-angle spiral for uniform hemisphere coverage
    float fracR = (fi + 0.35 + jitter * 0.35) / float(AO_SAMPLES);
    float r = fracR * fracR * radius + 0.14;
    vec3 hemi = tangent * (cos(angle) * 0.78) + bitangent * (sin(angle) * 0.78) + N * (0.28 + 0.56 * fract(fi * 0.618 + jitter * 0.5));
    vec3 samplePos = P + normalize(hemi) * r;
    vec2 suv = projectToUv(samplePos);
    if (suv.x < 0.01 || suv.x > 0.99 || suv.y < 0.01 || suv.y > 0.99) continue;

    float sd = readDepth(suv);
    if (sd >= 0.9996) continue;
    vec3 sP = viewPosFromDepth(suv, sd);
    vec3 diff = sP - P;
    float dLen = length(diff);
    if (dLen > 0.05 && dLen < radius * 1.45) {
      // Horizon elevation cosine weighting grounds building corners, tires & curbs naturally
      float cosElev = max(0.0, dot(N, diff / dLen) - 0.11);
      float rangeAtten = 1.0 - smoothstep(radius * 0.18, radius * 1.45, dLen);
      float occ = cosElev * cosElev * rangeAtten;
      aoAccum += occ;
      vec3 sCol = texture2D(tDiffuse, suv).rgb;
      giAccum += sCol * occ * (0.58 + ultra * 0.14);
    }
  }
  float aoStrength = (0.56 + ultra * 0.12) * distFade * uRtxStrength;
  float ao = 1.0 - clamp((aoAccum / float(AO_SAMPLES)) * aoStrength, 0.0, 0.28 + ultra * 0.06);
  vec3 giBounce = (giAccum / float(AO_SAMPLES)) * (0.46 + ultra * 0.14) * distFade * uRtxStrength;

  // -------------------------------------------------------------------------
  // 2. 5-STEP EXPONENTIAL SUN CONTACT SHADOWS (SSRT) UP TO 84m
  // -------------------------------------------------------------------------
  float contactShadow = 1.0;
  float sunNdotL = dot(N, uSunDirView);
  float maxShadowDist = 84.0 * qScale;
  if (sunNdotL > 0.04 && uIsNight < 0.75 && viewDist < maxShadowDist) {
    float baseStep = clamp(viewDist * 0.0125, 0.075, 0.44);
    vec3 rayStep = uSunDirView * baseStep;
    vec3 rayP = P + N * (0.045 + viewDist * 0.0006) + rayStep * (0.35 + jitter * 0.55);
    float occHit = 0.0;
    for (int s = 0; s < 5; s++) {
      vec2 ruv = projectToUv(rayP);
      if (ruv.x < 0.01 || ruv.x > 0.99 || ruv.y < 0.01 || ruv.y > 0.99) break;
      float rd = readDepth(ruv);
      if (rd < 0.9995) {
        vec3 hitP = viewPosFromDepth(ruv, rd);
        float zDiff = hitP.z - rayP.z;
        float thickness = 0.42 + float(s) * 0.14 + viewDist * 0.005;
        if (zDiff > 0.032 && zDiff < thickness) {
          occHit = 1.0 - float(s) * 0.18;
          break;
        }
      }
      rayP += rayStep;
      rayStep *= 1.28;
    }
    float shadowFade = (1.0 - smoothstep(maxShadowDist * 0.62, maxShadowDist, viewDist)) * (1.0 - uIsNight * 0.85);
    contactShadow = 1.0 - occHit * (0.42 + ultra * 0.10) * shadowFade * uRtxStrength;
  }

  // -------------------------------------------------------------------------
  // 3. PHYSICALLY RESTRAINED SCHLICK-FRESNEL SSR (WET STREETS & GLAZED GRAZING)
  // -------------------------------------------------------------------------
  vec3 reflCol = vec3(0.0);
  float reflMask = 0.0;
  vec3 R = reflect(-V, N);
  float maxSsrDist = 104.0 * qScale;
  if (uWetness > 0.14 && R.z < -0.02 && viewDist < maxSsrDist) {
    float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 5.0);
    float upwardness = smoothstep(0.82, 0.97, N.y);
    float surfaceGloss = clamp(upwardness * uWetness * (0.14 + fresnel * 0.22), 0.0, 0.20);

    if (surfaceGloss > 0.045) {
      float stride = clamp(viewDist * 0.028, 0.32, 1.75);
      vec3 marchP = P + N * 0.07 + R * (stride * (0.35 + jitter * 0.50));
      vec3 prevP = P;
      bool hit = false;
      vec2 hitUv = vec2(0.0);

      for (int i = 0; i < 6; i++) {
        vec2 muv = projectToUv(marchP);
        if (muv.x < 0.005 || muv.x > 0.995 || muv.y < 0.005 || muv.y > 0.995) break;
        float md = readDepth(muv);
        if (md < 0.9995) {
          vec3 surfP = viewPosFromDepth(muv, md);
          float deltaZ = surfP.z - marchP.z;
          float thickness = stride * 1.45 + 0.24;
          if (deltaZ > 0.0 && deltaZ < thickness) {
            vec3 lo = prevP;
            vec3 hi = marchP;
            for (int b = 0; b < 2; b++) {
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
        stride *= 1.24;
      }

      if (hit) {
        vec2 edge = smoothstep(vec2(0.0), vec2(0.1), hitUv) * (1.0 - smoothstep(vec2(0.9), vec2(1.0), hitUv));
        float edgeFade = edge.x * edge.y;
        float rFade = (1.0 - smoothstep(maxSsrDist * 0.5, maxSsrDist, viewDist)) * edgeFade;
        reflCol = min(texture2D(tDiffuse, hitUv).rgb, vec3(1.25));
        reflMask = clamp(surfaceGloss * rFade * uRtxStrength, 0.0, 0.20);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. COMPOSE REALISTIC LIGHT TRANSPORT + VOLUMETRIC HAZE + FILMIC GRADE
  // -------------------------------------------------------------------------
  float softAo = mix(0.76 - ultra * 0.05, 1.0, ao);
  float softContact = mix(0.68 - ultra * 0.05, 1.0, contactShadow);
  // Subtle cool sky fill in occluded shadows prevents crushed black while preserving rich directional shadow contrast
  vec3 shadowSkyTint = mix(vec3(0.92, 0.96, 1.04), vec3(1.0), softAo * softContact);
  float skyLift = (1.0 - uIsNight * 0.84) * (0.020 + ultra * 0.008) * uRtxStrength;
  vec3 lit = col * softAo * softContact * shadowSkyTint + giBounce * (0.46 + 0.26 * col) + col * skyLift;
  lit = mix(lit, reflCol, reflMask);
  lit = applyVolumetricAtmosphere(lit, P, viewDist);

  float outLuma = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  lit = mix(vec3(outLuma), lit, 1.04 + ultra * 0.03);
  vec2 vig = vUv * 2.0 - 1.0;
  lit *= 1.0 - dot(vig, vig) * (0.010 + ultra * 0.008);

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
      uRayQuality: { value: isUltra ? 1.0 : 0.85 },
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
    this.uniforms.uRayQuality.value = fx?.rayQuality ?? 0.85;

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
