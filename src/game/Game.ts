// Main game engine: renderer, loop, player, world simulation, HUD data.
import * as THREE from 'three';
import { RayTracePipeline, type RayTracePostFX } from './raytracePass';
import { buildRtxEnvironments, RtxEnvPack } from './rtxEnv';
import { setDefaultTextureAnisotropy } from './textures';
import {
  type AimTargetCandidate,
  type RecoilState,
  type SlomoKillcamState,
  computeAimAssist,
  createRecoilState,
  createSlomoKillcamState,
  stepRecoilRecovery,
  stepSlomoKillcam,
  triggerPistolHeadshotSlomo,
} from './aimAssist';
import {
  SIDE_QUESTS,
  type SideQuestDef,
  type SideQuestHudSummary,
  SideQuestManager,
} from './sideQuests';
import {
  BOUNDS, DECK, HALF, MILITARY_BASE, MOUNT_NOVA, MovementState, NB, Rng, WEAPONS, WEAPON_ORDER, WEAPON_SHOP_ORDER, WeaponId,
  applySandFootPhysics, blockCenter, clamp, createMovementState, dampAngle, districtNameAt, groundHeight,
  isInMilitaryBase, isMeleeWeapon, lerp, nearestNode, sandFactorAt, smooth, stepMovementState, surfaceAt,
} from './config';
import { buildCity, CityData } from './city';
import { InteriorSlidingDoorSpec, Room, roomForDoor } from './interiors';
import { InteriorEscalatorSpec, InteriorSwingDoorSpec, interiorFloorHeight, sampleEscalatorConveyance } from './interiorMath';
import {
  InteriorPersistenceStore,
  SavedIndoorImpact,
  SavedIndoorPed,
  makeBuildingKey,
} from './interiorPersistence';
import type { Door } from './buildings';
import { Vehicle } from './vehicle';
import { Ped, PedKind } from './ped';
import { Prop, Pickup, PickKind, Grenade, Rocket } from './props';
import { FX } from './fx';
import { GameAudio } from './audio';
import { World, PushOut } from './world';
import {
  PLAYER_LOOK, TARGET_LOOK, GunKind, animateHuman, applyOutfitToHuman, attendantLook, bankTellerLook, baristaLook, chefLook,
  civilianLook, createHuman, doctorLook, gangLook, guardLook, HumanRig, nurseLook, patientLook, serverLook, setWeapon,
  touristLook, upgradeHumanToGlb,
} from './humans';
import { DEFAULT_GLB_BUDGET, runBudgetedBatch } from './glbBudget';
import { VehicleType, beamMaterial, headMat, tailDim, sirenRed, sirenBlue, paintMat, setVehicleRtx, upgradeVehicleToGlb, repaintVehicleGlb } from './vehicles';
import { castRay, explode as doExplode, npcShoot as doNpcShoot, playerFire, playerMelee } from './combat';
import {
  PoliceHelicopter,
  createPoliceHeliState,
  damagePoliceHeli,
  policeHeliTargetCount,
  stepPoliceHeliAI,
} from './policeHelicopter';
import {
  type PoliceBreachState,
  type PoliceBreachStepResult,
  createPoliceBreachState,
  resetPoliceBreach,
} from './policeBreach';
import {
  type PoliceInvestigationState,
  type PoliceStepResult,
  createPoliceInvestigationState,
  isWithinPoliceVisionCone,
  registerCrimeIncident,
  resetPoliceInvestigation,
  stepPoliceInvestigation,
} from './policeInvestigation';
import {
  type ServiceShopKind,
  getServiceCatalog,
  getServiceCatalogForVenue,
  processServicePayment,
} from './serviceCatalog';
import {
  type SkydiveState,
  createSkydiveState,
  equipParachuteFromCloset,
  stepSkydiving,
} from './skydiving';
import {
  type BoxingMatchState,
  type BoxingTierId,
  clampInsideRing,
  createBoxingMatch,
  registerPlayerPunchOnBoxer,
  stepBoxingMatch,
} from './boxingMatch';
import { MapRenderer, buildRoute } from './minimap';
import {
  SpawnOpts, deployCops as doDeploy, removeVehicle, spawnVehicle as doSpawnVehicle,
  streamCrowds, streamMilitarySoldiers, streamParked, streamPeds, updatePolice, spawnFreeCitySpawnPlaza,
} from './spawn';
import { MISSIONS, MissionDef } from './missions';
import { Look } from './humans';
import { Collider } from './world';
import { AmbientCandidate, AmbientDialogueController, AmbientSubtitle } from './ambientDialogue';
import { GLB_CITY_LANDMARKS, cloneBuildingGlb, cloneLandmarkPropGlb, getGlbStatus, isGlbWorldMode, onGlbAssetReady, preloadGlbAssets, setGlbRtx, setGlbWorldMode } from './glbAssets';
import { type BareHandMove, type ViolenceWeaponKind, triggerActionSubAnim } from './subAnimations';
import {
  type CameraSettings,
  type DlssMode,
  type QualityTier,
  DEFAULT_CAMERA_SETTINGS,
  DLSS_PRESETS,
  clampCamPitch,
  clampCameraSettings,
  clampDlssSharpness,
  computeVerticalLookParams,
  cycleCameraViewMode,
  cycleShoulderSide,
} from './dlssSim';
import type { LiveNpcInitPayload, LiveWorldInitPayload } from './liveVoiceChat';
import { NpcVoiceEngine, VoiceKind } from './npcVoices';
import { ANIMATION_COUNT } from './animations';
import { TrafficManager, getDistrictTrafficMultiplier } from './trafficManager';
import { FREE_CITY_LABELS } from './freeCityNpc';
import { microtextures } from './microtextures';
import {
  type NpcLifeWorld,
  createNpcLifeWorld,
  evaluateWitnessReasoning,
  registerCitizen,
  stepNpcLifeWorld,
  triggerUnrelatedLifeSituation,
  tryCreateSharedPlan,
  unregisterCitizen,
} from './npcLifeSim';
import {
  BANK_BRANCHES,
  type BankHeistState,
  type BankingState,
  createBankingState,
  depositCash,
  findNearestBankOrAtm,
  startBankRobbery,
  stepBankHeist,
  withdrawCash,
} from './bankingSystem';
import {
  RANDOM_EVENTS,
  type RandomEventManager,
  createRandomEventManager,
  resolveActiveRandomEvent,
  spawnRandomEventNear,
} from './randomEvents';
import {
  GeminiNpcDirector,
  type GeminiNpcCandidate,
  type GeminiTalkMessage,
  type GeminiTalkResult,
  type GeminiWorldContext,
} from './geminiNpc';
import {
  type PhoneAppId,
  type PhoneState,
  type SnapNovaPost,
  createPhoneState,
  endPhoneCall,
  publishSnapNovaPost,
  sendSmsMessage,
  startPhoneCall,
  togglePostLike,
} from './phoneSystem';
import { OnlineClient } from './onlineClient';
import { OnlineWorldSync } from './onlineSync';
import {
  MAX_PLAYERS_PER_ROOM,
  ONLINE_EMOTES,
  PLAYER_COLORS,
  sanitizePlayerName,
  type OnlineChatMessage,
  type OnlineEmoteId,
  type OnlineHudSnapshot,
  type OnlineKillEntry,
  type OnlinePlayerState,
} from './onlineProtocol';
import {
  AIRPORT_FLIGHTS,
  BUS_ROUTES,
  BUS_STOPS,
  TOUR_BOAT_PIERS,
  TOUR_BOAT_ROUTES,
  TRAIN_LINES,
  TRAIN_STATIONS,
  type TransitMode,
  nearestTransitHub,
  purchaseTransitTicket,
} from './transitSystem';
import type { ActiveTransitRide } from './transit3d';
import { QUALITY_PERF_BUDGETS, findNearestHospital } from './intercityMath';

export interface Quality { traffic: number; parked: number; peds: number; shadows: boolean; bloom: boolean; pr: number; msaa: number; shadowSize: number }
const dprNow = () => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
export const QUALITY: Record<QualityTier, Quality> = {
  low: {
    traffic: QUALITY_PERF_BUDGETS.low.traffic,
    parked: QUALITY_PERF_BUDGETS.low.parked,
    peds: QUALITY_PERF_BUDGETS.low.peds,
    shadows: false,
    bloom: false,
    pr: Math.min(dprNow(), QUALITY_PERF_BUDGETS.low.dprCap),
    msaa: QUALITY_PERF_BUDGETS.low.msaa,
    shadowSize: 1024,
  },
  medium: {
    traffic: QUALITY_PERF_BUDGETS.medium.traffic,
    parked: QUALITY_PERF_BUDGETS.medium.parked,
    peds: QUALITY_PERF_BUDGETS.medium.peds,
    shadows: true,
    bloom: false,
    pr: Math.min(dprNow(), QUALITY_PERF_BUDGETS.medium.dprCap),
    msaa: QUALITY_PERF_BUDGETS.medium.msaa,
    shadowSize: QUALITY_PERF_BUDGETS.medium.shadowSize,
  },
  high: {
    traffic: QUALITY_PERF_BUDGETS.high.traffic,
    parked: QUALITY_PERF_BUDGETS.high.parked,
    peds: QUALITY_PERF_BUDGETS.high.peds,
    shadows: true,
    bloom: true,
    pr: Math.min(dprNow(), QUALITY_PERF_BUDGETS.high.dprCap),
    msaa: QUALITY_PERF_BUDGETS.high.msaa,
    shadowSize: QUALITY_PERF_BUDGETS.high.shadowSize,
  },
  ultra: {
    traffic: QUALITY_PERF_BUDGETS.ultra.traffic,
    parked: QUALITY_PERF_BUDGETS.ultra.parked,
    peds: QUALITY_PERF_BUDGETS.ultra.peds,
    shadows: true,
    bloom: true,
    pr: Math.min(dprNow(), QUALITY_PERF_BUDGETS.ultra.dprCap),
    msaa: QUALITY_PERF_BUDGETS.ultra.msaa,
    shadowSize: QUALITY_PERF_BUDGETS.ultra.shadowSize,
  },
};

export interface Goal { x: number; z: number; kind: 'goal' | 'enemy' | 'vehicle' | 'item'; r: number; label?: string; beam?: boolean }
export interface HudState {
  hp: number; armor: number; stamina: number; money: number; wanted: number; searching: boolean;
  weapon: string; weaponIdx: number; weaponCount: number; ammo: number | null; time: string;
  mission: { title: string; objective: string; timer: number | null; timerLabel: string; progress: number | null } | null;
  subtitle: { who: string; text: string } | null;
  ambientSubtitle: { who: string; text: string; kind: string } | null;
  prompt: string | null;
  speed: number | null; vehicleName: string | null; vehicleHp: number | null; radio: string | null;
  packages: [number, number];
  finder: { on: boolean; dist: number; angle: number } | null;
  aiming: boolean; crosshair: boolean; hurt: number; fps: number; mapOpen: boolean; paused: boolean; locked: boolean; scope: boolean; scopeZoom: number; scopeRangeM: number | null; scopeBreath: number; scopeHoldingBreath: boolean; allies: number; recruitable: number; grenades: number; indoor: string | null;
  nextMission: string | null;
  crouching: boolean; sliding: boolean; district: string; surface: string; sandGrip: boolean; coords: [number, number];
  aircraft: { altitude: number; airspeed: number; throttle: number; stalling: boolean; onGround: boolean } | null;
  mobileMode: boolean;
  rtxEnabled: boolean;
  goreEnabled: boolean;
  voicesEnabled: boolean;
  hdGlbMode: boolean;
  microtexturesEnabled: boolean;
  experimentalBodyLogic: boolean;
  trafficSummary: string;
  freeCityCount: number;
  speakingVoice: string | null;
  animCount: number;
  playerAnim: string;
  glbLoaded: number;
  glbTotal: number;
  glbFailed: number;
  storeCount: number;
  bankBalance: number;
  bankOpen: boolean;
  bankModalInfo: { kind: 'bank' | 'atm'; id: string; name: string } | null;
  heist: BankHeistState;
  phoneOpen: boolean;
  phoneUnread: number;
  activeEvent: { title: string; headline: string; dialogue: string; dist: number; rewardCash: number; category: string } | null;
  randomEventsTotal: number;
  randomEventsDone: number;
  activePlansCount: number;
  completedMissions: string[];
  geminiNpcsEnabled: boolean;
  geminiNpcError: string | null;
  nearbyGeminiNpc: { id: number; name: string; role: string; dist: number; mood: string } | null;
  geminiTalk: {
    pedId: number;
    name: string;
    role: string;
    occupation: string;
    mood: string;
    thought: string;
    history: GeminiTalkMessage[];
  } | null;
  carSensitivity: number;
  motionBlurEnabled: boolean;
  motionBlurIntensity: number;
  microFidelity: number;
  microResolution: number;
  aimLock: {
    locked: boolean;
    headLocked: boolean;
    hitmarkerT: number;
    hitmarkerHead: boolean;
    spreadPx: number;
  };
  slomo: {
    active: boolean;
    grayscale: number;
    distFeet: number;
    label: string;
    timeScale: number;
  };
  sideQuests: SideQuestHudSummary;
  online: OnlineHudSnapshot;
  kills: number;
  policeBreach: PoliceBreachStepResult['hudBanner'];
  policeInvestigation: PoliceStepResult['hudStatus'];
  serviceShop: { kind: ServiceShopKind; name: string } | null;
  elevatorOpen: boolean;
  indoorFloor: {
    current: number;
    total: number;
    label: string;
    floors: { floor: number; label: string; y: number }[];
    hasRealBalcony?: boolean;
  } | null;
  qualityName: QualityTier;
  dlssMode: DlssMode;
  dlssSharpness: number;
  dlssScale: number;
  cameraSettings: CameraSettings;
  skydive: {
    hasParachute: boolean;
    phase: SkydiveState['phase'];
    altitudeFt: number;
    speedMph: number;
  };
  boxingModalOpen: boolean;
  boxingHud: {
    active: boolean;
    tierName: string;
    opponentName: string;
    purse: number;
    round: number;
    maxRounds: number;
    roundTimer: number;
    playerHp: number;
    opponentHp: number;
    opponentMaxHp: number;
    playerHits: number;
    callout: string;
    finished: boolean;
    winner: 'player' | 'opponent' | 'draw' | null;
  } | null;
  transitModal: { mode: TransitMode; hubName: string; hubId: string } | null;
  activeTransitRide: { kind: 'bus' | 'train' | 'boat'; label: string } | null;
  nearbyTransitHub: { mode: TransitMode; name: string; subtitle: string } | null;
}
export interface GameEvents {
  onHud(h: HudState): void;
  onToast(text: string, kind?: 'info' | 'cash' | 'warn' | 'good'): void;
  onBanner(kind: 'wasted' | 'passed' | 'failed' | null, title?: string, sub?: string): void;
  onLock(locked: boolean): void;
}

const _po: PushOut = { x: 0, z: 0, nx: 0, nz: 0, hit: false, depth: 0 };
const SKY_VS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const SKY_FS = `
varying vec3 vDir; uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; uniform float time;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(vec3(i,0.)),hash(vec3(i+vec2(1,0),0.)),f.x), mix(hash(vec3(i+vec2(0,1),0.)),hash(vec3(i+vec2(1,1),0.)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 rot = mat2(0.8,-0.6,0.6,0.8); for(int i=0;i<5;i++){ v+=a*noise(p); p=rot*p*2.04; a*=.5;} return v; }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0., 1.);
  // Rayleigh coastal atmosphere gradient with warm horizon band
  vec3 col = mix(hor, top, pow(h, 0.48));
  float horBand = exp(-abs(d.y) * 9.5);
  col += mix(vec3(0.06, 0.14, 0.22), vec3(0.18, 0.10, 0.04), clamp(1.0 - sunDir.y * 2.4, 0.0, 1.0)) * horBand * (1.0 - night * 0.82);
  if (d.y < 0.) col = mix(hor * 0.96, mix(top, hor, 0.42) * 0.72, clamp(-d.y * 2.2, 0., 1.));

  // Mie solar aureole, corona & crisp sun disc
  float sd = max(dot(d, sunDir), 0.);
  col += sunCol * (pow(sd, 3.0) * 0.22 + pow(sd, 24.0) * 0.42 + pow(sd, 480.0) * 6.5);

  // Twinkling night starfield + moon disc & halo
  float sh = hash(floor(d * 280.));
  float twinkle = 0.65 + 0.35 * sin(time * 2.2 + sh * 62.8);
  col += vec3(0.88, 0.93, 1.0) * step(0.9974, sh) * night * smoothstep(0.04, 0.38, d.y) * twinkle;
  float md = max(dot(d, -sunDir), 0.);
  col += vec3(0.76, 0.86, 1.0) * (pow(md, 40.0) * 0.14 + pow(md, 1400.0) * 3.4) * night;

  // Volumetric-lit multi-layer tropical cumulus clouds with sunlit silver-gold rims & shaded undersides
  if (d.y > 0.012) {
    vec2 uv = d.xz / (d.y + 0.16) * 1.05 + vec2(time * 0.0055, time * 0.0022);
    float base = fbm(uv * 1.45);
    float detail = fbm(uv * 3.4 + vec2(3.1, -1.7));
    float density = smoothstep(0.46, 0.84, base * 0.78 + detail * 0.28);
    // Directional self-shadowing sample toward sun
    vec2 sunOff = normalize(sunDir.xz + vec2(0.0001)) * 0.14;
    float litSample = fbm((uv + sunOff) * 1.45);
    float lightAmt = clamp((base - litSample) * 3.2 + 0.58, 0.15, 1.0);
    vec3 cloudShadow = mix(hor * 0.72 + vec3(0.05, 0.08, 0.14), vec3(0.06, 0.09, 0.18), night);
    vec3 cloudBright = mix(vec3(1.0, 0.99, 0.97), sunCol * 1.15 + vec3(0.18), 0.38) * (1.0 - night * 0.86);
    // Silver lining near sun
    float silver = pow(sd, 6.0) * (1.0 - density * 0.5) * (1.0 - night);
    vec3 cc = mix(cloudShadow, cloudBright, lightAmt) + sunCol * silver * 0.55;
    float fade = smoothstep(0.012, 0.20, d.y) * (1.0 - smoothstep(0.86, 1.0, d.y) * 0.25);
    col = mix(col, cc, density * 0.84 * fade);
  }
  gl_FragColor = vec4(col, 1.);
}`;
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f6fc4) }, hor: { value: new THREE.Color(0x9cc3e6) }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: new THREE.Color(1, 0.9, 0.7) }, night: { value: 0 }, time: { value: 0 },
    },
    vertexShader: SKY_VS, fragmentShader: SKY_FS,
  });
}

export class Game {
  // ------------------------------------------------------------- three
  renderer: THREE.WebGLRenderer;
  isSoftwareGl = false;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  rayTrace: RayTracePipeline | null = null;
  sun: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  neonLight: THREE.PointLight;
  neonLight2: THREE.PointLight;
  rtxEnvs: RtxEnvPack;
  private rtxShadowTight = true;
  hemi: THREE.HemisphereLight;
  sky: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  spots: THREE.SpotLight[] = [];
  frustum = new THREE.Frustum();
  projM = new THREE.Matrix4();
  container: HTMLElement;
  quality: Quality;
  qualityName: QualityTier = 'high';
  dlssMode: DlssMode = 'off';
  dlssSharpness = 0.65;
  cameraSettings: CameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
  private rollCooldownT = 0;
  private rollInvulnT = 0;
  private doorAnimCooldownT = 0;
  mobileMode = false;
  rtxEnabled = true;
  goreEnabled = true;
  voicesEnabled = true;
  hdGlbMode = isGlbWorldMode();
  microtexturesEnabled = true;
  microFidelity = 1.0;
  carSensitivity = 1.0;
  motionBlurEnabled = false;
  motionBlurIntensity = 0.55;
  recoilState: RecoilState = createRecoilState();
  slomoKillcam: SlomoKillcamState = createSlomoKillcamState();
  sideQuests = new SideQuestManager();
  aimLock = { locked: false, headLocked: false, hitmarkerT: 0, hitmarkerHead: false, spreadPx: 8 };
  private prevCamYaw = 0;
  private prevCamPitch = 0;
  private blurVecX = 0;
  private blurVecY = 0;
  experimentalBodyLogic = false;
  geminiNpcsEnabled = false;
  geminiDirector = new GeminiNpcDirector();
  geminiTalkPedId: number | null = null;
  trafficManager = new TrafficManager();
  voices = new NpcVoiceEngine();
  npcLife: NpcLifeWorld = createNpcLifeWorld();
  banking: BankingState = createBankingState(2500);
  bankOpen = false;
  bankModalInfo: { kind: 'bank' | 'atm'; id: string; name: string } | null = null;
  transitModal: { mode: TransitMode; hubName: string; hubId: string } | null = null;
  activeTransitRide: ActiveTransitRide | null = null;
  serviceShop: { kind: ServiceShopKind; name: string } | null = null;
  skydive: SkydiveState = createSkydiveState();
  private parachuteGroup: THREE.Group | null = null;
  boxingMatch: BoxingMatchState | null = null;
  boxingModalOpen = false;
  private boxingOpponentPed: Ped | null = null;
  private _frustumSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  private _shadowFrame = 0;
  private _lastShadowX = -99999;
  private _lastShadowZ = -99999;
  private _wasIndoorVis = false;
  policeInv: PoliceInvestigationState = createPoliceInvestigationState();
  policeInvHud: PoliceStepResult['hudStatus'] = null;
  private speedBoostT = 0;
  private milWarningCd = 0;
  randomEvents: RandomEventManager = createRandomEventManager();
  phone: PhoneState = createPhoneState();
  // ── SAN NOVA ONLINE Multiplayer State ──
  onlineClient!: OnlineClient;
  onlineSync!: OnlineWorldSync;
  onlinePlayers: OnlinePlayerState[] = [];
  onlineChat: OnlineChatMessage[] = [];
  // ── LSPD Air Support (Police Helicopters) ──
  policeHelis: PoliceHelicopter[] = [];
  private policeHeliNextId = 1;
  private policeHeliRespawnT = 0;
  onlineKillFeed: OnlineKillEntry[] = [];
  onlineStatusText = 'Offline (Solo)';
  onlineError: string | null = null;
  onlineIsPrivate = false;
  onlinePvpEnabled = true;
  onlinePassive = false;
  onlinePingMs = 0;
  onlineSelfName = `Driver${Math.floor(100 + Math.random() * 899)}`;
  onlineSelfColor: string = PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  onlineLobbyOpen = false;
  onlineChatOpen = false;
  onlineUnreadChat = 0;
  private onlineKillSeq = 0;
  private npcLifePlanT = 2.5;
  private npcPosMap = new Map<number, { x: number; z: number }>();
  private meleeTokenOwner = 0;
  private meleeTokenTimer = 0;
  private eventMarker: THREE.Group | null = null;
  private _sunPosTmp = new THREE.Vector3();
  private _sunDirTmp = new THREE.Vector3();
  private _negSunDirTmp = new THREE.Vector3();
  private _colTop = new THREE.Color();
  private _colHor = new THREE.Color();
  private _colSun = new THREE.Color();
  private _colTmpA = new THREE.Color();
  private _colTmpB = new THREE.Color();
  private _colTmpC = new THREE.Color();
  private _postFx: RayTracePostFX = {};
  private glbUnsub: (() => void) | null = null;
  private glbLandmarksPlaced = new Set<string>();
  private glbLandmarkGroup = new THREE.Group();
  private glbPropsPlaced = new Set<string>();
  private glbPropCluster = new THREE.Group();
  private staticDirty = true;
  private lastSpokenAmbientKey = '';
  private storyVoiceSeq = 1;
  recoilT = 0;
  prevPlayerYaw = Math.PI / 2;
  touch = {
    moveX: 0, moveY: 0, lookDx: 0, lookDy: 0,
    sprint: false, fire: false, aim: false, crouch: false,
    handbrake: false, gas: 0, brake: 0, pitch: 0, throttle: 0, horn: false,
  };
  // ------------------------------------------------------------- world
  city: CityData;
  world: World;
  vehicles: Vehicle[] = [];
  peds: Ped[] = [];
  props: Prop[] = [];
  pickups: Pickup[] = [];
  fx: FX;
  audio = new GameAudio();
  mapR: MapRenderer;
  ev: GameEvents;
  time = 0;
  dt = 0.016;
  hour = 15.6;
  timeScale = 1;
  dayLength = 30; // real seconds per in-game hour
  night = 0;
  private glbSyncPending = false;
  private glbLastMode: boolean | null = null;
  private glbSyncedPeds = new WeakSet<HumanRig>();
  private glbSyncedProps = new WeakSet<Prop>();
  private glbSyncedPickups = new WeakSet<Pickup>();
  private glbStepTick = 0;
  // ------------------------------------------------------------- player
  player = {
    x: -297.5, y: 0.16, z: 30, yaw: Math.PI / 2, vx: 0, vz: 0, vy: 0, onGround: true, hp: 100, armor: 0, money: 500,
    weapon: 'pistol' as WeaponId,
    ammo: {
      fists: 0, bat: 0, katana: 0, pistol: 120, silenced: 80, revolver: 36, smg: 180,
      shotgun: 24, autoshotgun: 0, rifle: 120, carbine: 0, lmg: 0, sniper: 16, rpg: 3, grenade: 4,
    } as Record<WeaponId, number>,
    owned: new Set<WeaponId>(['fists', 'bat', 'katana', 'pistol', 'silenced', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'rpg', 'grenade']),
    rig: null as unknown as HumanRig, vehicle: null as Vehicle | null,
    alive: true, fireT: 0, punchT: 0, punchDur: 0.36, punchMove: 'jab_left' as BareHandMove, comboIdx: 0, comboResetT: 0, guardT: 0, jumpT: 0, hurtT: 0,
    move: createMovementState(0.16) as MovementState,
    stepT: 0,
    sandPuffT: 0,
    eyeH: 1.55,
  };
  wanted = 0;
  playerKills = 0;
  policeBreach: PoliceBreachState = createPoliceBreachState();
  policeBreachHud: PoliceBreachStepResult['hudBanner'] = null;
  lastSeen = 0;
  playerFiring = false;
  firingT = 0;
  playerK = 4; playerL = 4;
  playerSpeed = 0;
  // ------------------------------------------------------------- camera
  camYaw = Math.PI / 2;
  camPitch = 0.28;
  camDir = new THREE.Vector3(0, 0, 1);
  camX = 0; camZ = 0;
  camDist = 4.6;
  shakeAmt = 0;
  lastMouse = 0;
  // ------------------------------------------------------------- input
  input = { keys: new Set<string>(), pressed: new Set<string>(), fire: false, aim: false, mx: 0, my: 0, dx: 0, dy: 0, locked: false };
  // ------------------------------------------------------------- state
  state: 'playing' | 'paused' | 'dead' = 'playing';
  deadT = 0;
  mapOpen = false;
  running = false;
  raf = 0;
  last = 0;
  hudT = 0;
  mapT = 0;
  fpsAcc = 0; fpsN = 0; fps = 60;
  minimap: HTMLCanvasElement | null = null;
  fullmap: HTMLCanvasElement | null = null;
  prompt: string | null = null;
  // missions / goals
  goals: Goal[] = [];
  waypoint: { x: number; z: number } | null = null;
  route: [number, number][] | null = null;
  routeT = 0;
  missionIdx = 0;
  completedMissions = new Set<string>();
  mission: { def: MissionDef; s: any } | null = null;
  objective = '';
  timer: { t: number | null; label: string } = { t: null, label: '' };
  progress: number | null = null;
  subQ: { who: string; text: string; dur: number; after?: () => void }[] = [];
  sub: { who: string; text: string; t: number } | null = null;
  ambientDialogue = new AmbientDialogueController();
  ambientSub: AmbientSubtitle | null = null;
  private ambientCandidates: AmbientCandidate[] = [];
  markers: THREE.Group[] = [];
  packagesFound = 0;
  packagesTotal = 0;
  finderOn = false;
  finderT = 0;
  radioStation = 0;
  radioBeforeExit = 0;
  hornT = 0;
  pickupsCount = 0;
  debris: Prop[] = [];

  constructor(container: HTMLElement, quality: string, ev: GameEvents) {
    this.container = container;
    this.ev = ev;
    const qKey: QualityTier = (quality === 'low' || quality === 'medium' || quality === 'high' || quality === 'ultra') ? quality : 'high';
    this.qualityName = qKey;
    this.quality = QUALITY[qKey];
    const Q = this.quality;
    const w = container.clientWidth || window.innerWidth, h = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    const stdRen = String(gl.getParameter(gl.RENDERER) ?? '');
    this.isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(`${renName} ${stdRen}`);

    const shadowsOn = !this.isSoftwareGl && Q.shadows;
    const pr = this.isSoftwareGl ? 1 : Q.pr;

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.10;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(this.cameraSettings.fov, w / h, 0.75, 9600);
    this.scene.add(this.camera);
    this.initParachuteMesh();

    // True WebGL2 Screen-Space Ray-Tracing + Simulated DLSS 5 Reconstruction post-process pass
    if (!this.isSoftwareGl) {
      this.rayTrace = new RayTracePipeline(w, h, pr, this.dlssMode, this.qualityName === 'ultra');
    }

    // Cinematic warm/cool outdoor PBR 4-light rig with crisp key-to-fill shadow contrast
    this.hemi = new THREE.HemisphereLight(0x88c2f4, 0x4b3f32, 0.74);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 3.35);
    this.sun.castShadow = shadowsOn;
    const effShadowSize = this.isSoftwareGl ? 1024 : Q.shadowSize;
    this.sun.shadow.mapSize.set(effShadowSize, effShadowSize);
    const sc = this.sun.shadow.camera;
    sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58; sc.near = 28; sc.far = 420;
    this.sun.shadow.bias = -0.00012;
    this.sun.shadow.normalBias = 0.015;
    this.sun.shadow.radius = 1.75;
    this.scene.add(this.sun, this.sun.target);
    this.bounceLight = new THREE.DirectionalLight(0x74b0ea, 0.36);
    this.scene.add(this.bounceLight, this.bounceLight.target);
    this.rimLight = new THREE.DirectionalLight(0xffebd2, 0.38);
    this.scene.add(this.rimLight, this.rimLight.target);
    this.neonLight = new THREE.PointLight(0xff4da2, 0, 74, 1.35);
    this.neonLight2 = new THREE.PointLight(0x28d8f8, 0, 74, 1.35);
    this.scene.add(this.neonLight, this.neonLight2);
    this.scene.add(this.indoorDynamicGroup, this.indoorDecalsGroup);
    for (let i = 0; i < 2; i++) {
      const s = new THREE.SpotLight(0xfff0cf, 0, 75, 0.5, 0.6, 1.4);
      this.scene.add(s, s.target);
      this.spots.push(s);
    }

    // sky + dynamic Day/Sunset/Night/Flat HDR PMREM environments (active on all devices!)
    this.skyMat = skyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10800, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(0xbcd8ee, 180, 4200);
    this.rtxEnvs = buildRtxEnvironments(this.renderer);
    this.scene.environment = this.rtxEnvs.day;

    // Begin preloading real binary .glb models for cars, hero buildings, player & NPCs
    preloadGlbAssets();

    // world (full 16x anisotropic filtering on hardware GPUs, 1x on software WebGL to prevent CPU rasterizer stalls)
    setDefaultTextureAnisotropy(this.isSoftwareGl ? 1 : Math.min(16, this.renderer.capabilities.getMaxAnisotropy()));
    this.city = buildCity();
    this.city.setQualityTier(this.qualityName);
    this.world = this.city.world;
    this.rooms = this.city.rooms ?? [];
    this.scene.add(this.city.group);
    this.scene.add(this.glbLandmarkGroup);
    this.scene.add(this.glbPropCluster);
    this.fx = new FX(this.scene);
    this.mapR = new MapRenderer(this.city);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('[SanNova] WebGL context lost — pausing heavy GLB upgrades');
    });
    this.glbUnsub = onGlbAssetReady(() => this.syncGlbAssets());
    for (let i = 0; i < 12; i++) {
      const l = new THREE.PointLight(0xfff4e4, 0, 22, 1.65);
      this.scene.add(l);
      this.intLights.push(l);
    }
    this.spawnAllies();
    this.spawnHighwayCars();
    this.spawnAircraft();
    // markers
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 70, 20, 1, true).translate(0, 35, 0), new THREE.MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }));
      g.add(beam, ring, disc);
      g.visible = false;
      this.scene.add(g);
      this.markers.push(g);
    }
    // Pulsing gold beacon for active Random World Events
    {
      const eg = new THREE.Group();
      const eBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.75, 42, 16, 1, true).translate(0, 21, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
      );
      const eRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.45, 36).rotateX(-Math.PI / 2).translate(0, 0.28, 0),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
      );
      eg.add(eBeam, eRing);
      eg.visible = false;
      this.scene.add(eg);
      this.eventMarker = eg;
    }
    // player
    this.player.rig = createHuman(PLAYER_LOOK);
    this.player.rig.kindHint = 'player';
    this.scene.add(this.player.rig.root);
    setWeapon(this.player.rig, 'pistol');
    // props
    for (const p of this.city.props) {
      const pr = new Prop(p.kind, p.x, p.z);
      const dCam = Math.hypot(pr.x - this.player.x, pr.z - this.player.z);
      pr.mesh.visible = dCam < (this.isSoftwareGl ? 62 : 125);
      this.props.push(pr);
      this.scene.add(pr.mesh);
    }
    this.setupPickups();
    this.setupInput();
    this.applyTime(0);
    this.updateCamera(0.016, true);
    // Hero spawn showcase cars, two-wheelers & Free City plaza NPCs
    this.spawnVehicle('sports', -276.2, 34, 0, { mode: 'parked', paint: 0xd92626, tag: 'spawn-ferrari' });
    this.spawnVehicle('van', -276.2, 22, 0, { mode: 'parked', paint: 0xf2f4f8, tag: 'spawn-milktruck' });
    this.spawnVehicle('ebike', -284.2, 34, 0, { mode: 'parked', paint: 0x0ea5a4, tag: 'spawn-ebike' });
    this.spawnVehicle('motorcycle', -284.2, 28, 0, { mode: 'parked', paint: 0xdc2626, tag: 'spawn-moto' });
    const bikePlace = this.city.places.bikeshop;
    if (bikePlace) {
      this.spawnVehicle('ebike', bikePlace.x - 4, bikePlace.z + 5.2, Math.PI / 2, { mode: 'parked', paint: 0x0ea5a4, tag: 'bikeshop-ebike', allowHeroSite: true });
      this.spawnVehicle('cruiser_moto', bikePlace.x, bikePlace.z + 5.2, Math.PI / 2, { mode: 'parked', paint: 0x1e293b, tag: 'bikeshop-cruiser', allowHeroSite: true });
      this.spawnVehicle('motorcycle', bikePlace.x + 4, bikePlace.z + 5.2, Math.PI / 2, { mode: 'parked', paint: 0xdc2626, tag: 'bikeshop-superbike', allowHeroSite: true });
    }
    spawnFreeCitySpawnPlaza(this);
    // initial population (time-of-day dynamic traffic, parked, peds, tourist crowds)
    for (let i = 0; i < 60; i++) {
      this.trafficManager.update(this, 1, 1.15);
      streamParked(this, 1);
      streamPeds(this, 1);
      streamCrowds(this, 1);
    }
    this.sayLater('Sal', 'Welcome to GTA STIX. Explore Downtown, Port Stix, Solara City, the Green-Dome Bus HQ, SkyTrain lines, and Tour Boats.', 7, 2);
    this.audio.setStation(0);
    this.initOnlineMultiplayer();
    window.addEventListener('resize', this.onResize);
  }

  private initOnlineMultiplayer() {
    try {
      const savedName = window.localStorage.getItem('sannova_online_name');
      const savedColor = window.localStorage.getItem('sannova_online_color');
      if (savedName) this.onlineSelfName = sanitizePlayerName(savedName, this.onlineSelfName);
      if (savedColor && /^#[0-9a-fA-F]{6}$/.test(savedColor)) this.onlineSelfColor = savedColor;
    } catch {
      // Ignore storage access errors
    }

    this.onlineSync = new OnlineWorldSync(this.scene);
    this.onlineClient = new OnlineClient({
      onStatusChange: (st) => {
        this.onlineStatusText = st.statusText;
        this.onlineError = st.error;
        if (!st.connected && !st.connecting) {
          this.onlinePlayers = [];
          this.onlineSync.clear();
          this.onlinePingMs = 0;
        }
        this.emitHud(true);
      },
      onWelcome: (data) => {
        this.onlineIsPrivate = data.isPrivate;
        this.onlinePvpEnabled = data.pvpEnabled;
        this.onlinePlayers = data.players;
        this.onlineChat = data.chat;
        this.onlineUnreadChat = 0;
        this.hour = data.worldHour;
        this.onlineSync.syncPlayers(data.players, data.selfId);
        this.ev.onToast(`Connected to GTA STIX Online (${data.roomCode})`, 'good');
        this.pushOnlineState(true);
        this.emitHud(true);
      },
      onWorldTick: (data) => {
        this.onlinePlayers = data.players;
        // Gently align world sky clock with shared session clock
        const diff = data.worldHour - this.hour;
        if (Math.abs(diff) > 0.05 && Math.abs(diff) < 12) {
          this.hour = (this.hour + diff * 0.2 + 24) % 24;
        }
        this.onlineSync.syncPlayers(data.players, this.onlineClient.selfId);
      },
      onPlayerJoin: (player) => {
        if (!this.onlinePlayers.some((q) => q.id === player.id)) {
          this.onlinePlayers = [...this.onlinePlayers, player];
        }
        this.onlineSync.syncPlayers(this.onlinePlayers, this.onlineClient.selfId);
        this.ev.onToast(`${player.name} joined ${this.onlineClient.roomCode ?? 'session'}`, 'info');
        this.emitHud(true);
      },
      onPlayerLeave: (id, name) => {
        this.onlinePlayers = this.onlinePlayers.filter((q) => q.id !== id);
        this.onlineSync.removePlayer(id);
        this.ev.onToast(`${name} left the session`, 'info');
        this.emitHud(true);
      },
      onChat: (msg) => {
        this.onlineChat = [...this.onlineChat.slice(-39), msg];
        if (!this.onlineChatOpen && !msg.system && msg.senderId !== this.onlineClient.selfId) {
          this.onlineUnreadChat += 1;
        }
        this.emitHud(true);
      },
      onShoot: (ev) => {
        this.onlineSync.triggerShootRecoil(ev.shooterId);
        this.fx.tracer(ev.ox, ev.oy, ev.oz, ev.tx, ev.ty, ev.tz);
        this.fx.muzzle(ev.ox, ev.oy, ev.oz);
        const dist = Math.hypot(ev.ox - this.player.x, ev.oz - this.player.z);
        if (dist < 110) {
          const vol = Math.max(0.12, 1 - dist / 110);
          this.audio.shot(ev.weapon as WeaponId, vol, 0);
        }
      },
      onDamaged: (ev) => {
        if (ev.targetId === this.onlineClient.selfId) {
          if (this.player.alive && !this.onlinePassive) {
            this.hurtPlayer(ev.damage, ev.attackerName);
            this.ev.onToast(`Hit by ${ev.attackerName} (-${ev.damage} HP)`, 'warn');
          }
        } else {
          this.onlineSync.triggerFlinch(ev.targetId);
        }
      },
      onKilled: (ev) => {
        const entry: OnlineKillEntry = {
          id: `k_${Date.now()}_${++this.onlineKillSeq}`,
          killerName: ev.attackerName,
          victimName: ev.victimName,
          weapon: ev.weapon,
          headshot: ev.headshot,
          at: Date.now(),
        };
        this.onlineKillFeed = [...this.onlineKillFeed.slice(-5), entry];
        if (ev.attackerName === this.onlineSelfName && ev.victimId !== this.onlineClient.selfId) {
          this.playerKills++;
        }
        if (ev.victimId === this.onlineClient.selfId && this.player.alive) {
          this.killPlayer();
        }
        this.emitHud(true);
      },
      onEmote: (ev) => {
        this.onlineSync.triggerEmote(ev.playerId, ev.text);
        if (ev.playerId !== this.onlineClient.selfId) {
          this.ev.onToast(`${ev.playerName}: ${ev.text}`, 'info');
        }
      },
      onPong: (pingMs) => {
        this.onlinePingMs = pingMs;
      },
    });
  }

  joinOnline(opts: { name: string; color: string; roomCode?: string; mode: 'public' | 'private'; passive: boolean }) {
    const cleanName = sanitizePlayerName(opts.name, this.onlineSelfName);
    this.onlineSelfName = cleanName;
    this.onlineSelfColor = opts.color;
    this.onlinePassive = opts.passive;
    this.onlineError = null;
    try {
      window.localStorage.setItem('sannova_online_name', cleanName);
      window.localStorage.setItem('sannova_online_color', opts.color);
    } catch {
      // Ignore storage access errors
    }
    this.onlineClient.connect({
      name: cleanName,
      color: opts.color,
      roomCode: opts.roomCode,
      mode: opts.mode,
      passive: opts.passive,
      pvpEnabled: true,
    });
    this.emitHud(true);
  }

  leaveOnline() {
    this.onlineClient.disconnect(true);
    this.onlinePlayers = [];
    this.onlineChat = [];
    this.onlineKillFeed = [];
    this.onlineUnreadChat = 0;
    this.onlineChatOpen = false;
    this.onlineSync.clear();
    this.ev.onToast('Returned to Solo Mode', 'info');
    this.emitHud(true);
  }

  sendOnlineChat(text: string) {
    this.onlineClient.sendChat(text);
  }

  sendOnlineEmote(emoteId: OnlineEmoteId) {
    this.onlineClient.sendEmote(emoteId);
    const label = ONLINE_EMOTES[emoteId];
    if (label) this.ev.onToast(`You: ${label}`, 'info');
  }

  setOnlinePassive(passive: boolean) {
    this.onlinePassive = passive;
    this.onlineClient.sendPassive(passive);
    this.ev.onToast(passive ? 'Passive Mode ON — Protected from PvP' : 'Passive Mode OFF — PvP Active', 'info');
    this.emitHud(true);
  }

  setOnlineLobbyOpen(open: boolean) {
    this.onlineLobbyOpen = open;
    if (open) {
      this.onlineChatOpen = false;
      this.phone.open = false;
      this.bankOpen = false;
      this.mapOpen = false;
      if (this.state === 'paused') this.state = 'playing';
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }

  setOnlineChatOpen(open: boolean) {
    if (open && !this.onlineClient.connected) {
      this.setOnlineLobbyOpen(true);
      return;
    }
    this.onlineChatOpen = open;
    if (open) {
      this.onlineUnreadChat = 0;
      this.onlineLobbyOpen = false;
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }

  routeToOnlinePlayer(playerId: string) {
    const target = this.onlinePlayers.find((q) => q.id === playerId);
    if (!target) return;
    this.setWaypointWorld(target.x, target.z, target.name);
  }

  teleportToOnlinePlayer(playerId: string) {
    const target = this.onlinePlayers.find((q) => q.id === playerId);
    if (!target) return;
    if (target.interiorKind) {
      this.ev.onToast(`${target.name} is inside ${target.interiorName ?? 'a building'} — GPS routed to area`, 'info');
      this.setWaypointWorld(target.x, target.z, target.name);
      return;
    }
    if (this.interior) this.exitInterior();
    if (this.player.vehicle) {
      this.exitVehicle();
    }
    const tx = target.x + 2.8;
    const tz = target.z + 2.8;
    this.player.x = tx;
    this.player.z = tz;
    this.player.y = groundHeight(tx, tz) + 0.16;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.rig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.pushOnlineState(true);
    this.ev.onToast(`Met up with ${target.name}`, 'good');
    this.emitHud(true);
  }

  broadcastOnlineShot(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, weapon: string) {
    if (!this.onlineClient.connected) return;
    this.onlineClient.sendShoot(weapon, ox, oy, oz, tx, ty, tz);
  }

  hitOnlinePlayerAtRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    dmg: number,
    weapon: string,
  ): boolean {
    if (!this.onlineClient.connected || this.onlinePassive) return false;
    const hit = this.onlineSync.raycastPlayers(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      maxDist,
      this.interior ? this.interior.room.kind : null,
    );
    if (!hit) return false;
    this.fx.spark(hit.hitPoint.x, hit.hitPoint.y, hit.hitPoint.z, -dx, 0.35, -dz);
    this.aimLock.hitmarkerT = 0.24;
    this.aimLock.hitmarkerHead = hit.headshot;
    this.onlineClient.sendHit(hit.playerId, dmg, weapon, hit.headshot);
    return true;
  }

  private pushOnlineState(force = false) {
    if (!this.onlineClient.connected) return;
    const p = this.player;
    const pv = p.vehicle;
    this.onlineClient.sendState(
      {
        x: pv ? pv.x : p.x,
        y: pv ? pv.y : p.y,
        z: pv ? pv.z : p.z,
        yaw: p.yaw,
        vx: pv ? pv.vx : p.vx,
        vz: pv ? pv.vz : p.vz,
        wanted: this.wanted,
        weapon: p.weapon,
        inVehicle: Boolean(pv),
        vehicleType: pv ? pv.type : 'sedan',
        vehiclePaint: pv ? pv.model.paint : 0xdc2626,
        vehicleYaw: pv ? pv.yaw : p.yaw,
        vehicleSpeed: pv ? pv.fwd : 0,
        interiorKind: this.interior ? this.interior.room.kind : null,
        interiorName: this.interior ? this.interior.name : null,
        district: this.interior ? this.interior.name.toUpperCase() : districtNameAt(p.x, p.z, p.y),
        crouching: p.move.crouching,
        aiming: !pv && (this.input.aim || this.touch.aim || this.scope),
        dead: !p.alive,
      },
      force,
    );
  }

  // =============================================================== setup helpers
  setupPickups() {
    const add = (k: PickKind, x: number, z: number, v = 0, w = '') => {
      const p = new Pickup(k, x, z, v, w);
      p.group.position.set(x, groundHeight(x, z) + 0.95, z);
      this.scene.add(p.group);
      this.pickups.push(p);
      return p;
    };
    const pl = this.city.places;
    if (pl.hospital) { add('health', pl.hospital.x - 3, pl.hospital.z, 50); add('health', pl.hospital.x + 3, pl.hospital.z, 50); add('armor', pl.hospital.x, pl.hospital.z + 2.2, 50); }
    if (pl.police) { add('armor', pl.police.x - 6, pl.police.z, 50); add('weapon', pl.police.x + 6, pl.police.z, 120, 'carbine'); }
    add('weapon', -228, -255, 120, 'smg');
    add('weapon', 395, 287, 24, 'sniper');
    add('weapon', 0, -168, 6, 'grenade');
    add('weapon', -160, 238, 0, 'katana');
    add('weapon', 342, -300, 32, 'autoshotgun');
    add('weapon', 456, 120, 120, 'rifle');
    add('weapon', -276.2, 16.2, 36, 'revolver');
    add('weapon', -145, 560, 200, 'lmg');
    add('weapon', 300, 2380, 5, 'rpg');
    add('weapon', -2180, 1210, 48, 'autoshotgun');
    add('health', -297, 55, 40);
    add('armor', 114, 56, 50);
    add('health', 228, 180, 50);
    add('weapon', -120, 215, 120, 'smg');
    add('weapon', 0, 395, 24, 'shotgun');
    // hidden packages
    const r = new Rng(4242);
    const spots: { x: number; z: number }[] = [...this.city.collect];
    while (spots.length < 24) {
      const bi = r.int(0, NB - 1), bj = r.int(0, NB - 2);
      const bx = blockCenter(bi), bz = blockCenter(bj);
      const side = r.int(0, 3);
      const t = r.range(-36, 36);
      const x = side === 0 ? bx + t : side === 1 ? bx + 44.5 : side === 2 ? bx + t : bx - 44.5;
      const z = side === 0 ? bz - 44.5 : side === 1 ? bz + t : side === 2 ? bz + 44.5 : bz + t;
      spots.push({ x, z });
    }
    spots.slice(0, 24).forEach((s) => add('package', s.x, s.z, 250));
    this.packagesTotal = 24;
  }

  setupInput() {
    const k = this.input;
    const el = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onCtx);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);
    el.addEventListener('click', this.onCanvasClick);
    void k;
  }
  onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.code === 'Escape') {
        if (this.geminiTalkPedId !== null) this.closeGeminiTalk();
        if (this.phone.open) this.togglePhone(false);
        if (this.bankOpen) this.closeBankModal();
        if (this.transitModal) this.closeTransitModal();
        if (this.serviceShop) this.closeServiceShop();
        if (this.elevatorOpen) this.closeElevatorPanel();
        if (this.onlineChatOpen) this.setOnlineChatOpen(false);
        if (this.onlineLobbyOpen) this.setOnlineLobbyOpen(false);
      }
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Tab' && this.state === 'playing' && !this.mapOpen && !this.serviceShop && !this.transitModal && !this.elevatorOpen && !this.onlineLobbyOpen && !this.onlineChatOpen) {
      if (this.geminiTalkPedId !== null) this.closeGeminiTalk();
      this.togglePhone();
      return;
    }
    if (e.code === 'KeyO' && this.state === 'playing' && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.elevatorOpen && this.geminiTalkPedId === null && !this.onlineChatOpen) {
      this.setOnlineLobbyOpen(!this.onlineLobbyOpen);
      return;
    }
    if (e.code === 'KeyT' && this.state === 'playing' && this.onlineClient.connected && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.elevatorOpen && this.geminiTalkPedId === null && !this.onlineLobbyOpen && !this.mapOpen) {
      e.preventDefault();
      this.setOnlineChatOpen(!this.onlineChatOpen);
      return;
    }
    // Dedicated Elevator Panel keybind (Y at all times) and Floor Step ([ / ]) when inside a multi-floor building
    if (this.state === 'playing' && this.interior?.room.elevatorPos && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.onlineLobbyOpen && !this.onlineChatOpen && !this.mapOpen) {
      if (e.code === 'KeyY') {
        if (this.elevatorOpen) this.closeElevatorPanel();
        else this.openElevatorPanel();
        return;
      }
      if (e.code === 'BracketRight' || e.code === 'BracketLeft') {
        const rm = this.interior.room;
        const curFl = Math.max(1, Math.min(rm.totalFloors, Math.round((this.player.y - rm.elevation.baseY) / Math.max(1, rm.floorHeight)) + 1));
        const nextFl = e.code === 'BracketRight' ? Math.min(rm.totalFloors, curFl + 1) : Math.max(1, curFl - 1);
        if (nextFl !== curFl) this.useIndoorElevator(nextFl);
        return;
      }
    }
    this.input.keys.add(e.code);
    this.input.pressed.add(e.code);
    if (this.state === 'playing' && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.elevatorOpen && this.geminiTalkPedId === null && !this.onlineLobbyOpen && !this.onlineChatOpen && !this.mapOpen) {
      if (e.code === 'KeyB') {
        this.cycleCameraShoulder();
        return;
      }
      if (e.code === 'KeyN') {
        this.cycleCameraView();
        return;
      }
      if ((e.code === 'KeyX' || e.code === 'AltLeft') && !this.player.vehicle && !this.activeTransitRide && this.player.alive) {
        this.performCombatRoll();
        return;
      }
    }
    if (e.code === 'KeyM' && this.state === 'playing' && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.boxingModalOpen && !this.elevatorOpen && this.geminiTalkPedId === null && !this.onlineLobbyOpen && !this.onlineChatOpen) { this.setMapOpen(!this.mapOpen); return; }
    if (e.code === 'Escape' && this.onlineChatOpen) { this.setOnlineChatOpen(false); return; }
    if (e.code === 'Escape' && this.onlineLobbyOpen) { this.setOnlineLobbyOpen(false); return; }
    if (e.code === 'Escape' && this.geminiTalkPedId !== null) { this.closeGeminiTalk(); return; }
    if (e.code === 'Escape' && this.phone.open) { this.togglePhone(false); return; }
    if (e.code === 'Escape' && this.bankOpen) { this.closeBankModal(); return; }
    if (e.code === 'Escape' && this.transitModal) { this.closeTransitModal(); return; }
    if (e.code === 'Escape' && this.serviceShop) { this.closeServiceShop(); return; }
    if (e.code === 'Escape' && this.boxingModalOpen) { this.closeBoxingModal(); return; }
    if (e.code === 'Escape' && this.isBoxingMatchActive()) { this.stopBoxingMatch('Stepped out of the boxing ring.'); return; }
    if (e.code === 'Escape' && this.elevatorOpen) { this.closeElevatorPanel(); return; }
    if (e.code === 'Escape' && this.mapOpen) { this.setMapOpen(false); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
  };
  onKeyUp = (e: KeyboardEvent) => { this.input.keys.delete(e.code); };
  onMouseMove = (e: MouseEvent) => {
    this.input.mx = e.clientX; this.input.my = e.clientY;
    if (this.input.locked) { this.input.dx += e.movementX; this.input.dy += e.movementY; }
  };
  onMouseDown = (e: MouseEvent) => {
    if (this.state !== 'playing' || this.phone.open || this.bankOpen || this.transitModal || this.serviceShop || this.boxingModalOpen || this.elevatorOpen || this.geminiTalkPedId !== null || this.onlineLobbyOpen || this.onlineChatOpen) return;
    if (e.button === 0) this.input.fire = true;
    if (e.button === 2) this.input.aim = true;
  };
  onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.input.fire = false;
    if (e.button === 2) this.input.aim = false;
  };
  onWheel = (e: WheelEvent) => {
    if (this.state !== 'playing' || this.player.vehicle || this.phone.open || this.bankOpen || this.transitModal || this.serviceShop || this.boxingModalOpen || this.elevatorOpen || this.geminiTalkPedId !== null || this.onlineLobbyOpen || this.onlineChatOpen) return;
    if (this.scope) {
      this.scopeZoom = e.deltaY < 0 ? 8 : 4;
      this.audio.beep(this.scopeZoom === 8 ? 1020 : 760, 0.05);
      return;
    }
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };
  onCtx = (e: Event) => e.preventDefault();
  onLockChange = () => {
    const wasLocked = this.input.locked;
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.input.locked = locked;
    this.ev.onLock(locked);
    if (wasLocked && !locked && this.state === 'playing' && this.running && !this.mapOpen && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.boxingModalOpen && !this.elevatorOpen && this.geminiTalkPedId === null && !this.onlineLobbyOpen && !this.onlineChatOpen) this.setPaused(true);
  };
  onLockError = () => { this.lockFailed = true; };
  onCanvasClick = () => {
    this.audio.init();
    if (this.mobileMode || this.phone.open || this.bankOpen || this.transitModal || this.serviceShop || this.boxingModalOpen || this.elevatorOpen || this.geminiTalkPedId !== null || this.onlineLobbyOpen || this.onlineChatOpen) return;
    if (this.state === 'playing' && !this.input.locked) this.requestLock();
  };
  onResize = () => {
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    const pr = this.isSoftwareGl ? 1 : this.quality.pr;
    this.renderer.setSize(w, h);
    this.rayTrace?.setSize(w, h, pr, this.dlssMode, this.qualityName === 'ultra');
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.staticDirty = true;
  };
  requestLock() {
    if (this.mobileMode) return;
    try {
      const p = (this.renderer.domElement as any).requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
  }

  setMobileMode(enabled: boolean) {
    this.mobileMode = enabled;
    if (enabled && document.pointerLockElement) document.exitPointerLock();
    this.touch.moveX = 0; this.touch.moveY = 0;
    this.touch.fire = false; this.touch.aim = false;
    this.touch.gas = 0; this.touch.brake = 0; this.touch.pitch = 0; this.touch.throttle = 0;
    this.emitHud(true);
  }
  setRtxEnabled(enabled: boolean) {
    this.rtxEnabled = enabled;
    this.city.setRtx(enabled);
    setVehicleRtx(enabled);
    setGlbRtx(enabled);
    this.applyTime(0);
    this.staticDirty = true;
    this.emitHud(true);
  }
  setGoreEnabled(enabled: boolean) {
    this.goreEnabled = enabled;
    this.fx.setGoreEnabled(enabled);
    this.emitHud(true);
  }
  setVoicesEnabled(enabled: boolean) {
    this.voicesEnabled = enabled;
    this.voices.setEnabled(enabled);
    this.emitHud(true);
  }
  setVoiceVolume(vol01: number) {
    this.voices.setMasterVolume(vol01);
  }
  setHdGlbMode(enabled: boolean) {
    this.hdGlbMode = enabled;
    setGlbWorldMode(enabled);
    this.syncGlbAssets();
    this.staticDirty = true;
    this.emitHud(true);
  }
  setMicrotexturesEnabled(enabled: boolean) {
    this.microtexturesEnabled = enabled;
    this.city.setMicrotextures(enabled);
    microtextures.setEnabled(enabled);
    this.staticDirty = true;
    this.emitHud(true);
  }
  setMicroFidelity(fidelity: number) {
    this.microFidelity = clamp(fidelity, 0.25, 2.0);
    microtextures.setFidelity(this.microFidelity);
    this.staticDirty = true;
    this.emitHud(true);
  }
  setCarSensitivity(sensitivity: number) {
    this.carSensitivity = clamp(sensitivity, 0.25, 2.0);
    this.emitHud(true);
  }
  setMotionBlurEnabled(enabled: boolean) {
    this.motionBlurEnabled = enabled;
    this.staticDirty = true;
    this.emitHud(true);
  }
  setMotionBlurIntensity(intensity: number) {
    this.motionBlurIntensity = clamp(intensity, 0.0, 1.0);
    this.staticDirty = true;
    this.emitHud(true);
  }
  setQuality(q: QualityTier) {
    this.qualityName = q;
    this.quality = QUALITY[q] ?? QUALITY.high;
    const budget = QUALITY_PERF_BUDGETS[q] ?? QUALITY_PERF_BUDGETS.high;
    this.city?.setQualityTier(q);
    const shadowsOn = this.quality.shadows;
    const pr = this.isSoftwareGl ? 1 : this.quality.pr;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sun.castShadow = shadowsOn;
    const effShadowSize = this.isSoftwareGl ? 1024 : this.quality.shadowSize;
    if (this.sun.shadow.mapSize.x !== effShadowSize) {
      this.sun.shadow.mapSize.set(effShadowSize, effShadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = q === 'ultra' ? 2.0 : q === 'high' ? 1.65 : 1.3;
    // Scale RTX default cleanly on low/medium to eliminate GPU frame-rate stalls
    if (q === 'low') {
      this.rtxEnabled = false;
      this.city?.setRtx(false);
    } else if (q === 'medium' && !budget.rtxEnabledByDefault) {
      this.rtxEnabled = false;
      this.city?.setRtx(false);
    }
    this._shadowFrame = 0;
    this.renderer.shadowMap.needsUpdate = true;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.rayTrace?.setSize(w, h, pr, this.dlssMode, q === 'ultra');
    if (q === 'ultra') {
      this.microFidelity = Math.max(this.microFidelity, 1.4);
      microtextures.setFidelity(this.microFidelity);
    }
    this.staticDirty = true;
    this.ev.onToast(`Graphics Quality: ${q.toUpperCase()}`, 'info');
    this.emitHud(true);
  }
  setDlssMode(mode: DlssMode) {
    this.dlssMode = mode;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = this.isSoftwareGl ? 1 : this.quality.pr;
    this.rayTrace?.setSize(w, h, pr, this.dlssMode, this.qualityName === 'ultra');
    this.staticDirty = true;
    this.ev.onToast(`Simulated DLSS 5: ${DLSS_PRESETS[mode].label}`, 'info');
    this.emitHud(true);
  }
  setDlssSharpness(sharpness: number) {
    this.dlssSharpness = clampDlssSharpness(sharpness);
    this.staticDirty = true;
    this.emitHud(true);
  }
  setCameraSettings(partial: Partial<CameraSettings>) {
    this.cameraSettings = clampCameraSettings({ ...this.cameraSettings, ...partial });
    this.staticDirty = true;
    this.emitHud(true);
  }
  cycleCameraView() {
    const next = cycleCameraViewMode(this.cameraSettings.viewMode);
    this.cameraSettings = { ...this.cameraSettings, viewMode: next };
    const label = next === 'hood_first_person' ? 'First-Person / Hood' : next === 'close_cinematic' ? 'Close Cinematic' : 'Third-Person';
    this.ev.onToast(`Camera View: ${label}`, 'info');
    this.emitHud(true);
  }
  cycleCameraShoulder() {
    const next = cycleShoulderSide(this.cameraSettings.shoulderSide);
    this.cameraSettings = { ...this.cameraSettings, shoulderSide: next };
    const label = next === 1 ? 'Right Shoulder' : next === -1 ? 'Left Shoulder' : 'Centered';
    this.ev.onToast(`Camera Shoulder: ${label}`, 'info');
    this.emitHud(true);
  }
  performCombatRoll() {
    const p = this.player;
    if (!p.alive || p.vehicle || !p.onGround || this.rollCooldownT > 0 || p.move.stamina < 16) return;
    p.move.stamina = Math.max(0, p.move.stamina - 16);
    this.rollCooldownT = 0.85;
    this.rollInvulnT = 0.38;
    const k = this.input.keys;
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const rx = -fz, rz = fx;
    const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    let dx = fx * fwd + rx * strafe;
    let dz = fz * fwd + rz * strafe;
    const dl = Math.hypot(dx, dz);
    if (dl > 0.05) { dx /= dl; dz /= dl; } else { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }
    p.move.vx = dx * 8.4;
    p.move.vz = dz * 8.4;
    p.vx = p.move.vx;
    p.vz = p.move.vz;
    p.yaw = Math.atan2(dx, dz);
    triggerActionSubAnim(p.rig.motionState, 'combat_roll', strafe < 0 ? -1 : 1, 1.0);
    this.audio.slide();
  }
  onPlayerHitFeedback(head: boolean) {
    this.aimLock.hitmarkerT = head ? 0.34 : 0.22;
    this.aimLock.hitmarkerHead = head;
    this.audio.beep(head ? 1180 : 680, head ? 0.07 : 0.045);
  }
  triggerPistolHeadshotSlomo(distMeters: number) {
    triggerPistolHeadshotSlomo(this.slomoKillcam, distMeters);
    this.audio.beep(98, 0.42);
    this.ev.onToast(`${this.slomoKillcam.label}!`, 'good');
    this.handleSideQuestStep(this.sideQuests.onPistolLongshotHeadshot());
    this.staticDirty = true;
    this.emitHud(true);
  }
  onPlayerKilledPed(x: number, z: number) {
    this.handleSideQuestStep(this.sideQuests.onEnemyEliminated(x, z));
  }
  private handleSideQuestStep(res: { completed?: SideQuestDef; progressChanged?: boolean }) {
    if (res.completed) {
      this.player.money += res.completed.reward;
      this.audio.missionPass();
      this.ev.onToast(`SIDE QUEST COMPLETE: ${res.completed.title} (+$${res.completed.reward.toLocaleString()})`, 'good');
      this.waypoint = null;
      this.emitHud(true);
    } else if (res.progressChanged) {
      const act = this.sideQuests.getSnapshot().active;
      if (act) this.ev.onToast(`${act.title}: ${act.progress}/${act.requiredCount}`, 'info');
      this.emitHud(true);
    }
  }
  acceptSideQuest(id: string) {
    const def = this.sideQuests.accept(id);
    if (!def) return;
    this.waypoint = { x: def.targetX, z: def.targetZ };
    if (def.spawnEnemies && def.spawnEnemies > 0) {
      const rng = new Rng(def.id.length * 913 + Math.round(def.targetX));
      for (let i = 0; i < def.spawnEnemies; i++) {
        const ang = (i / def.spawnEnemies) * Math.PI * 2;
        const ex = def.targetX + Math.cos(ang) * (5 + i * 2.2);
        const ez = def.targetZ + Math.sin(ang) * (5 + i * 2.2);
        const ped = new Ped('gang', gangLook(rng, 0x991b1b));
        ped.hostile = true;
        ped.aggro = true;
        ped.arm(i % 2 === 0 ? 'pistol' : 'smg');
        ped.place(ex, ez);
        upgradeHumanToGlb(ped.rig);
        this.addPed(ped);
      }
    }
    if (def.spawnVehicle) {
      doSpawnVehicle(this, def.spawnVehicle, def.targetX + 5.5, def.targetZ + 4, 0, {
        mode: 'idle',
        paint: 0xe11d48,
        mission: true,
      });
    }
    this.audio.beep(640, 0.08);
    this.ev.onToast(`Side Quest Started: ${def.title} — ${def.objectiveText}`, 'good');
    this.emitHud(true);
  }
  cancelSideQuest() {
    this.sideQuests.cancel();
    this.waypoint = null;
    this.ev.onToast('Active side quest cancelled', 'info');
    this.emitHud(true);
  }
  setExperimentalBodyLogic(enabled: boolean) {
    this.experimentalBodyLogic = enabled;
    for (const p of this.peds) p.experimentalBodyLogic = enabled;
    this.staticDirty = true;
    this.ev.onToast(
      enabled
        ? 'BETA Body-Logic Kinematics ON — NPCs moving purely via IK & physics!'
        : 'Standard NPC animations restored',
      'info',
    );
    this.emitHud(true);
  }
  setGeminiNpcsEnabled(enabled: boolean) {
    this.geminiNpcsEnabled = enabled;
    this.geminiDirector.setEnabled(enabled);
    if (!enabled) {
      this.geminiTalkPedId = null;
      for (const p of this.peds) p.geminiDecision = null;
    }
    this.ev.onToast(
      enabled
        ? 'Gemini AI NPCs ON — NPCs think, react & converse live with Gemini (Press V near any NPC to talk)'
        : 'Gemini AI NPCs OFF — local algorithmic NPCs active',
      enabled ? 'good' : 'info',
    );
    this.emitHud(true);
  }
  private buildGeminiCandidate(ped: Ped): GeminiNpcCandidate {
    const lp = ped.lifeProfile;
    const name = lp?.fullName ?? (ped.freeCity ? FREE_CITY_LABELS[ped.freeCity.archetype] : `${ped.kind.toUpperCase()} #${ped.id}`);
    const occupation = lp?.occupation ?? (ped.indoorRole ? ped.indoorRole : ped.kind);
    const personality = lp
      ? `${lp.traits.join(', ')} (lives in ${lp.homeDistrict})`
      : ped.kind === 'swat'
        ? 'heavily armed SWAT tactical operator'
        : ped.kind === 'cop'
          ? 'by-the-book patrol officer'
          : ped.kind === 'gang'
            ? 'tough streetwise hustler'
            : 'streetwise San Nova local';
    const existing = this.geminiDirector.getDecision(ped.id);
    return {
      id: ped.id,
      name,
      role: ped.kind,
      occupation,
      personality,
      mood: existing?.mood ?? 'chill',
      x: ped.x,
      z: ped.z,
      dist: Math.hypot(ped.x - this.player.x, ped.z - this.player.z),
      indoor: ped.indoor,
      hostile: ped.hostile,
      lastUpdatedAt: existing?.updatedAt ?? 0,
      lastLine: existing?.speech ?? ped.freeCityLastHint ?? undefined,
    };
  }
  private buildGeminiWorldContext(): GeminiWorldContext {
    const p = this.player;
    const pv = p.vehicle;
    const armed = !isMeleeWeapon(p.weapon) && (p.ammo[p.weapon] ?? 0) > 0;
    return {
      district: this.interior ? this.interior.name.toUpperCase() : districtNameAt(p.x, p.z, p.y),
      timeStr: this.clockString,
      isNight: this.night > 0.45,
      wanted: this.wanted,
      playerArmed: armed,
      playerWeapon: WEAPONS[p.weapon].name,
      playerInVehicle: Boolean(pv),
      playerVehicleName: pv ? pv.spec.name : '',
      playerSpeedKmh: pv ? Math.round(Math.abs(pv.fwd) * 3.6) : 0,
      playerFiring: this.playerFiring,
      playerFighting: p.punchT > 0,
      recentEvent: this.randomEvents.active ? this.randomEvents.active.def.title : undefined,
    };
  }
  private findNearestGeminiNpc(maxDist = 8.5): Ped | null {
    const p = this.player;
    let best: Ped | null = null;
    let bd = maxDist;
    for (const ped of this.peds) {
      if (ped.dead) continue;
      const d = Math.hypot(ped.x - p.x, ped.z - p.z);
      if (d < bd) {
        bd = d;
        best = ped;
      }
    }
    return best;
  }
  openGeminiTalk(pedId?: number) {
    if (!this.geminiNpcsEnabled) return;
    const target = pedId !== undefined
      ? this.peds.find((q) => q.id === pedId && !q.dead) ?? null
      : this.findNearestGeminiNpc(8.5);
    if (!target) {
      this.ev.onToast('Walk closer to an NPC to talk with Gemini AI', 'info');
      return;
    }
    this.geminiTalkPedId = target.id;
    this.phone.open = false;
    this.bankOpen = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud(true);
  }
  closeGeminiTalk() {
    if (this.geminiTalkPedId === null) return;
    this.geminiTalkPedId = null;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  geminiLiveVoiceActive = false;
  setGeminiLiveVoiceActive(active: boolean) {
    this.geminiLiveVoiceActive = active;
    if (active) {
      try {
        this.voices.stop();
      } catch {
        // Isolate voice engine
      }
    }
  }
  getGeminiLiveInit(pedId: number): { npc: LiveNpcInitPayload; world: LiveWorldInitPayload } | null {
    const ped = this.peds.find((q) => q.id === pedId && !q.dead);
    if (!ped) return null;
    const cand = this.buildGeminiCandidate(ped);
    const world = this.buildGeminiWorldContext();
    return {
      npc: {
        id: cand.id,
        name: cand.name,
        role: cand.role,
        occupation: cand.occupation,
        personality: cand.personality,
        mood: cand.mood,
        dist: cand.dist,
        indoor: cand.indoor,
        hostile: cand.hostile,
        gender: ped.id % 2 === 0 ? 'f' : 'm',
      },
      world,
    };
  }
  markGeminiNpcSpeaking(pedId: number, speaking: boolean) {
    const ped = this.peds.find((q) => q.id === pedId && !q.dead);
    if (!ped) return;
    ped.speakingT = speaking ? 4.0 : 0.25;
  }
  recordGeminiLiveTurn(pedId: number, from: 'player' | 'npc', text: string) {
    this.geminiDirector.recordLiveTranscript(pedId, from, text, this.time);
    const ped = this.peds.find((q) => q.id === pedId && !q.dead);
    if (ped && from === 'npc') {
      ped.freeCityLastHint = text;
      ped.speakingT = Math.max(2.2, text.length * 0.05);
    }
    this.emitHud(true);
  }
  applyGeminiLiveReaction(pedId: number, reaction: { intent: string; mood: string; thought: string }) {
    const decision = this.geminiDirector.applyLiveReaction(pedId, reaction.intent, reaction.mood, reaction.thought, this.time);
    const ped = this.peds.find((q) => q.id === pedId && !q.dead);
    if (ped) {
      ped.geminiDecision = decision;
      if (decision.intent === 'flee') {
        ped.flee(this, this.player.x, this.player.z, 9);
      } else if (decision.intent === 'confront' && !ped.mission) {
        ped.canFightBack = true;
        ped.state = 'brawl';
        ped.brawlT = 14;
      } else if (decision.intent === 'wave') {
        ped.handsUp = Math.max(ped.handsUp, 1.4);
      }
    }
    this.emitHud(true);
  }
  async sendGeminiNpcMessage(pedId: number, text: string): Promise<GeminiTalkResult> {
    const ped = this.peds.find((q) => q.id === pedId && !q.dead);
    if (!ped) return { ok: false, error: 'That citizen walked away.' };
    const cand = this.buildGeminiCandidate(ped);
    const world = this.buildGeminiWorldContext();
    const res = await this.geminiDirector.talkToNpc(cand, world, text, this.time);
    if (res.ok) {
      ped.geminiDecision = this.geminiDirector.getDecision(ped.id);
      if (res.reply) {
        ped.freeCityLastHint = res.reply;
        ped.speakingT = Math.max(2.6, res.reply.length * 0.055);
        if (this.voicesEnabled && !this.geminiLiveVoiceActive) {
          try {
            this.voices.speak(ped.id, ped.kind as VoiceKind, res.reply, Math.max(1.5, cand.dist), true, Boolean(this.interior));
          } catch {
            // Isolate voice engine
          }
        }
      }
      if (res.intent === 'flee') {
        ped.flee(this, this.player.x, this.player.z, 9);
      } else if (res.intent === 'confront' && !ped.mission) {
        ped.canFightBack = true;
        ped.state = 'brawl';
        ped.brawlT = 14;
      }
      if (res.tipCash && res.tipCash > 0) {
        this.player.money += res.tipCash;
        this.audio.cash();
        this.ev.onToast(`${cand.name} handed you $${res.tipCash}!`, 'cash');
      }
    } else if (res.error) {
      this.ev.onToast(res.error, 'warn');
    }
    this.emitHud(true);
    return res;
  }

  // =============================================================== GTA 5 Smartphone API
  togglePhone(forceOpen?: boolean) {
    const next = forceOpen !== undefined ? forceOpen : !this.phone.open;
    if (next === this.phone.open) return;
    this.phone.open = next;
    if (next) {
      this.bankOpen = false;
      this.input.fire = false;
      this.input.aim = false;
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.state === 'playing' && !this.mobileMode && !this.mapOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  setPhoneApp(app: PhoneAppId) {
    this.phone.activeApp = app;
    if (app === 'messages') {
      this.phone.unreadByContact[this.phone.selectedContactId] = 0;
    }
    this.emitHud(true);
  }
  selectPhoneContact(contactId: string) {
    this.phone.selectedContactId = contactId;
    this.phone.unreadByContact[contactId] = 0;
    this.emitHud(true);
  }
  sendPhoneSms(contactId: string, text: string) {
    if (!text.trim()) return;
    sendSmsMessage(this.phone, contactId, text, this.clockString);
    this.audio.beep(680, 0.05);
    this.emitHud(true);
  }
  callPhoneContact(contactId: string) {
    const call = startPhoneCall(this.phone, contactId);
    if (!call) return;
    this.audio.beep(520, 0.09);
    if (!call.actionDispatched) {
      call.actionDispatched = true;
      const p = this.player;
      switch (call.action) {
        case 'mechanic_deliver_car': {
          if (this.interior) {
            this.ev.onToast('Step outside to receive your delivered supercar!', 'warn');
          } else {
            const ang = p.yaw;
            const sx = p.x + Math.sin(ang) * 9.5;
            const sz = p.z + Math.cos(ang) * 9.5;
            const v = this.spawnVehicle('sports', sx, sz, ang + Math.PI * 0.5, { mode: 'idle', paint: 0xdc2626, tag: 'mechanic-drop' });
            v.y = groundHeight(sx, sz);
            this.ev.onToast('Tito Customs delivered a tuned Supercar right ahead!', 'good');
          }
          break;
        }
        case 'fixer_clear_wanted': {
          if (this.wanted === 0) {
            this.ev.onToast('Vesper: You have zero heat right now — save your cash.', 'info');
          } else if (p.money >= 350) {
            p.money -= 350;
            this.wanted = 0;
            this.searching = false;
            this.audio.cash();
            this.ev.onToast('Vesper wiped police dispatch (-$350). Wanted level cleared!', 'good');
          } else if (this.banking.bankBalance >= 350) {
            withdrawCash(this.banking, p.money, 350, this.clockString);
            this.wanted = 0;
            this.searching = false;
            this.audio.cash();
            this.ev.onToast('Vesper wired $350 from NovaBank. Wanted level cleared!', 'good');
          } else {
            this.ev.onToast('Vesper needs $350 to clear your wanted level.', 'warn');
          }
          break;
        }
        case 'dispatch_911': {
          if (!this.interior) {
            const sx = p.x + Math.sin(p.yaw + 0.8) * 18;
            const sz = p.z + Math.cos(p.yaw + 0.8) * 18;
            const v = this.spawnVehicle('police', sx, sz, p.yaw, { mode: 'idle', driver: 'cop', tag: '911-unit' });
            v.siren = true;
            this.ev.onToast('911 Dispatch: Patrol cruiser & EMS arriving nearby!', 'info');
          }
          break;
        }
        case 'crew_backup': {
          if (!this.interior && this.allies.filter((a) => a.recruited && !a.dead).length < 3) {
            const rng = new Rng((Date.now() & 0xffffff) + 91);
            const a = new Ped('ally', gangLook(rng, 0xec4899));
            a.hp = a.maxHp = 140;
            a.mission = true;
            a.recruited = true;
            a.formation = this.allies.filter((q) => q.recruited).length;
            a.place(p.x + 2.4, p.z + 2.4);
            a.y = groundHeight(a.x, a.z);
            a.arm('carbine');
            this.addPed(a);
            this.allies.push(a);
            this.ev.onToast('Maya Vega arrived to back up your crew!', 'good');
          } else {
            this.ev.onToast('Maya: Your crew is already rolling deep!', 'info');
          }
          break;
        }
        case 'friend_hangout': {
          if (!this.interior) {
            const ev = spawnRandomEventNear(this.randomEvents, p.x, p.z, this.hour);
            this.ev.onToast(`Marco tipped you off: ${ev.def.title} nearby!`, 'info');
          }
          break;
        }
      }
    }
    this.emitHud(true);
  }
  hangUpPhone() {
    endPhoneCall(this.phone);
    this.audio.beep(320, 0.06);
    this.emitHud(true);
  }
  captureCanvasPhoto(): string | null {
    try {
      // Force an immediate fresh frame so preserveDrawingBuffer=false never yields a blank black snapshot
      this.render();
      return this.renderer.domElement.toDataURL('image/jpeg', 0.82);
    } catch {
      return null;
    }
  }
  postSnapNovaPhoto(caption: string, filter: SnapNovaPost['filter'], imageDataUrl: string | null) {
    const loc = this.interior ? this.interior.name.toUpperCase() : districtNameAt(this.player.x, this.player.z, this.player.y);
    publishSnapNovaPost(this.phone, {
      caption,
      location: loc,
      filter,
      imageDataUrl,
      timeStr: this.clockString,
    });
    this.audio.pickup();
    this.ev.onToast('Posted live to SnapNova!', 'good');
    this.emitHud(true);
  }
  likeSnapNovaPost(postId: number) {
    togglePostLike(this.phone, postId);
    this.emitHud(true);
  }

  // =============================================================== Banking & Heist API
  openBankModal(kind: 'bank' | 'atm', id: string, name: string) {
    this.bankOpen = true;
    this.bankModalInfo = { kind, id, name };
    this.phone.open = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud(true);
  }
  closeBankModal() {
    if (!this.bankOpen) return;
    this.bankOpen = false;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.serviceShop && !this.transitModal) {
      this.requestLock();
    }
    this.emitHud(true);
  }

  // =============================================================== GTA STIX Public Transit, Flights, Trains & Tour Boats API
  openTransitModal(mode: TransitMode = 'bus', hubName = 'GTA STIX Transit & Ticket Terminal', hubId = 'bus_hq') {
    this.transitModal = { mode, hubName, hubId };
    this.phone.open = false;
    this.bankOpen = false;
    this.serviceShop = null;
    this.elevatorOpen = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.beep(660, 0.06);
    this.emitHud(true);
  }
  closeTransitModal() {
    if (!this.transitModal) return;
    this.transitModal = null;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen && !this.serviceShop) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  purchaseAndUseBus(routeId: string, destStopId: string, rideLive: boolean, payMethod: 'cash' | 'card' | 'auto' = 'auto'): { ok: boolean; message: string } {
    const route = BUS_ROUTES.find((r) => r.id === routeId) ?? BUS_ROUTES[0];
    const stop = BUS_STOPS.find((s) => s.id === destStopId) ?? BUS_STOPS[0];
    const pay = purchaseTransitTicket(this.player.money, this.banking.bankBalance, route.fare, payMethod);
    if (!pay.ok) {
      this.audio.beep(210, 0.1);
      return { ok: false, message: pay.error ?? 'Insufficient funds for bus fare.' };
    }
    this.player.money = pay.cash;
    this.banking.bankBalance = pay.card;
    this.audio.cash();
    this.transitModal = null;
    if (this.interior) this.exitInterior();
    if (this.player.vehicle) this.exitVehicle();
    if (rideLive) {
      this.activeTransitRide = {
        kind: 'bus',
        routeId: route.id,
        unitIndex: 0,
        label: `BUS ${route.code} · ${route.name}`,
        exitX: stop.x,
        exitZ: stop.z + 3,
      };
      this.player.rig.root.visible = false;
      this.syncActiveTransitRide(true);
      const msg = `Boarded Bus ${route.code} (-$${route.fare} via ${pay.paidWith}). Press F anytime to disembark.`;
      this.ev.onToast(msg, 'good');
      this.emitHud(true);
      return { ok: true, message: msg };
    }
    this.activeTransitRide = null;
    this.player.rig.root.visible = true;
    this.teleport(stop.x, stop.z + 3, stop.yaw);
    const msg = `Arrived at ${stop.name} via Bus ${route.code} (-$${route.fare} via ${pay.paidWith}).`;
    this.ev.onToast(msg, 'good');
    this.emitHud(true);
    return { ok: true, message: msg };
  }
  purchaseAndUseTrain(lineId: string, destStationId: string, rideLive: boolean, payMethod: 'cash' | 'card' | 'auto' = 'auto'): { ok: boolean; message: string } {
    const line = TRAIN_LINES.find((l) => l.id === lineId) ?? TRAIN_LINES[0];
    const st = TRAIN_STATIONS.find((s) => s.id === destStationId) ?? TRAIN_STATIONS[0];
    const isRegional = !rideLive && st.id !== 'rail_central' && st.id !== 'rail_airport';
    const fare = isRegional ? line.regionalFare : line.baseFare;
    const pay = purchaseTransitTicket(this.player.money, this.banking.bankBalance, fare, payMethod);
    if (!pay.ok) {
      this.audio.beep(210, 0.1);
      return { ok: false, message: pay.error ?? 'Insufficient funds for train ticket.' };
    }
    this.player.money = pay.cash;
    this.banking.bankBalance = pay.card;
    this.audio.cash();
    this.transitModal = null;
    if (this.interior) this.exitInterior();
    if (this.player.vehicle) this.exitVehicle();
    if (rideLive) {
      this.activeTransitRide = {
        kind: 'train',
        routeId: line.id,
        unitIndex: 0,
        label: `${line.code} · ${line.name}`,
        exitX: st.x,
        exitZ: st.z + 12,
      };
      this.player.rig.root.visible = false;
      this.syncActiveTransitRide(true);
      const msg = `Boarded ${line.name} (-$${fare} via ${pay.paidWith}). Press F to disembark at station.`;
      this.ev.onToast(msg, 'good');
      this.emitHud(true);
      return { ok: true, message: msg };
    }
    this.activeTransitRide = null;
    this.player.rig.root.visible = true;
    this.teleport(st.x, st.z + 12, st.yaw);
    const msg = `SkyTrain arrived at ${st.name} (-$${fare} via ${pay.paidWith}).`;
    this.ev.onToast(msg, 'good');
    this.emitHud(true);
    return { ok: true, message: msg };
  }
  bookAirportFlight(flightId: string, payMethod: 'cash' | 'card' | 'auto' = 'auto'): { ok: boolean; message: string } {
    const fl = AIRPORT_FLIGHTS.find((f) => f.id === flightId);
    if (!fl) return { ok: false, message: 'Flight unavailable.' };
    const pay = purchaseTransitTicket(this.player.money, this.banking.bankBalance, fl.price, payMethod);
    if (!pay.ok) {
      this.audio.beep(210, 0.1);
      return { ok: false, message: pay.error ?? 'Insufficient funds for airfare.' };
    }
    this.player.money = pay.cash;
    this.banking.bankBalance = pay.card;
    this.audio.missionPass();
    this.transitModal = null;
    this.activeTransitRide = null;
    this.player.rig.root.visible = true;
    this.teleport(fl.destX, fl.destZ, fl.destYaw);
    const msg = `Landed at ${fl.destination} aboard ${fl.airline} ${fl.flightNo} (-$${fl.price} via ${pay.paidWith}).`;
    this.ev.onToast(msg, 'good');
    this.emitHud(true);
    return { ok: true, message: msg };
  }
  purchaseTourBoatTicket(routeId: string, rideLive: boolean, payMethod: 'cash' | 'card' | 'auto' = 'auto', pierId?: string): { ok: boolean; message: string } {
    const route = TOUR_BOAT_ROUTES.find((r) => r.id === routeId) ?? TOUR_BOAT_ROUTES[0];
    const pier = TOUR_BOAT_PIERS.find((p) => p.id === (pierId ?? route.pierId)) ?? TOUR_BOAT_PIERS[0];
    if (!rideLive) {
      this.transitModal = null;
      this.activeTransitRide = null;
      this.player.rig.root.visible = true;
      this.teleport(pier.x, pier.z - 6, pier.yaw);
      const msg = `Arrived at ${pier.name}. Press E to board a coastal tour boat!`;
      this.ev.onToast(msg, 'info');
      this.emitHud(true);
      return { ok: true, message: msg };
    }
    const pay = purchaseTransitTicket(this.player.money, this.banking.bankBalance, route.price, payMethod);
    if (!pay.ok) {
      this.audio.beep(210, 0.1);
      return { ok: false, message: pay.error ?? 'Insufficient funds for tour boat ticket.' };
    }
    this.player.money = pay.cash;
    this.banking.bankBalance = pay.card;
    this.audio.cash();
    this.transitModal = null;
    if (this.interior) this.exitInterior();
    if (this.player.vehicle) this.exitVehicle();
    this.activeTransitRide = {
      kind: 'boat',
      routeId: route.id,
      unitIndex: 0,
      label: route.name,
      exitX: pier.x,
      exitZ: pier.z - 6,
    };
    this.player.rig.root.visible = false;
    this.syncActiveTransitRide(true);
    const msg = `Cruising aboard ${route.name} (-$${route.price} via ${pay.paidWith}). Press F to return to pier.`;
    this.ev.onToast(msg, 'good');
    this.emitHud(true);
    return { ok: true, message: msg };
  }
  disembarkTransit() {
    if (!this.activeTransitRide) return;
    const ride = this.activeTransitRide;
    this.activeTransitRide = null;
    this.player.rig.root.visible = true;
    if (ride.kind === 'boat' || ride.kind === 'train') {
      this.teleport(ride.exitX, ride.exitZ, 0);
    } else {
      const gx = this.player.x + Math.cos(this.player.yaw) * 3.8;
      const gz = this.player.z - Math.sin(this.player.yaw) * 3.8;
      this.teleport(gx, gz, this.player.yaw);
    }
    this.audio.beep(520, 0.08);
    this.ev.onToast(`Disembarked from ${ride.label}.`, 'info');
    this.emitHud(true);
  }
  private syncActiveTransitRide(snapCam: boolean) {
    if (!this.activeTransitRide) return;
    const pose = this.city.transitFleet.getRidePose(this.activeTransitRide);
    if (!pose) return;
    const p = this.player;
    p.x = pose.x;
    p.y = pose.y;
    p.z = pose.z;
    p.yaw = pose.yaw;
    p.vx = 0; p.vy = 0; p.vz = 0;
    p.move.y = pose.y;
    p.rig.root.position.set(p.x, p.y, p.z);
    p.rig.root.rotation.y = p.yaw;
    p.rig.root.visible = this.activeTransitRide.kind === 'boat';
    if (snapCam) {
      this.camYaw = pose.yaw;
      this.camPitch = 0.24;
      this.updateCamera(0.016, true);
      this.city.update(0, this.time, this.camera.position.x, this.camera.position.z, this.camera.position.y, false, this.isSoftwareGl);
    }
  }

  // =============================================================== City Services, Groceries, Bike/Moto Showroom & Elevator API
  openServiceShop(kind: ServiceShopKind, name?: string) {
    const cat = getServiceCatalog(kind);
    if (!cat) return;
    this.serviceShop = { kind, name: name || cat.title };
    this.elevatorOpen = false;
    this.phone.open = false;
    this.bankOpen = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud(true);
  }
  closeServiceShop() {
    if (!this.serviceShop) return;
    this.serviceShop = null;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen && !this.elevatorOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  openElevatorPanel() {
    if (!this.interior?.room.elevatorPos) return;
    this.elevatorOpen = true;
    this.serviceShop = null;
    this.phone.open = false;
    this.bankOpen = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.beep(740, 0.06);
    this.emitHud(true);
  }
  closeElevatorPanel() {
    if (!this.elevatorOpen) return;
    this.elevatorOpen = false;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen && !this.serviceShop) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  buyServiceItem(itemId: string): { ok: boolean; message: string } {
    if (!this.serviceShop) return { ok: false, message: 'No active service counter.' };
    const catalog = getServiceCatalogForVenue(this.serviceShop.kind, this.serviceShop.name);
    const item = catalog?.items.find((it) => it.id === itemId);
    if (!catalog || !item) return { ok: false, message: 'Service item unavailable.' };

    const pay = processServicePayment(this.player.money, this.banking.bankBalance, item.price);
    if (!pay.ok) {
      this.audio.beep(210, 0.1);
      return { ok: false, message: pay.reason ?? 'Insufficient funds.' };
    }
    this.player.money = pay.newCash;
    this.banking.bankBalance = pay.newBank;

    const p = this.player;
    if (item.healAmt) p.hp = Math.min(100, p.hp + item.healAmt);
    if (item.armorAmt) p.armor = Math.min(100, Math.max(p.armor, p.armor + item.armorAmt));
    if (item.staminaAmt) p.move.stamina = Math.min(100, p.move.stamina + item.staminaAmt);
    if (item.speedBoostSec) this.speedBoostT = Math.max(this.speedBoostT, item.speedBoostSec);
    if (item.clearWantedStars && this.wanted > 0) {
      this.wanted = Math.max(0, this.wanted - item.clearWantedStars);
      if (this.wanted === 0) {
        resetPoliceInvestigation(this.policeInv);
        this.policeInvHud = null;
      }
    }

    let detail = `Purchased ${item.name} (-$${item.price.toLocaleString()})`;
    if (item.effect === 'full_restore') {
      p.hp = 100;
      p.move.stamina = 100;
    } else if (item.effect === 'rest_hotel') {
      p.hp = 100;
      p.move.stamina = 100;
      this.hour = (this.hour + 4) % 24;
      detail = `Rested in suite — Health/Stamina full & +4h elapsed (-$${item.price})`;
    } else if (item.effect === 'outfit_change' || item.effect === 'grooming') {
      if (item.outfitTopHex !== undefined || item.outfitBottomHex !== undefined) {
        applyOutfitToHuman(this.player.rig, item.outfitTopHex, item.outfitBottomHex);
      }
      this.policeInv.vehicleDisguised = true;
      detail = `${item.name} equipped — fresh outfit applied & street recognition cleared!`;
    } else if (item.effect === 'vehicle_repair' || item.effect === 'vehicle_repaint' || item.effect === 'vehicle_turbo' || item.effect === 'clear_apb') {
      const targetPos = this.interior ? this.interior.back : { x: p.x, z: p.z };
      let bestVeh: Vehicle | null = p.vehicle;
      let bd = 48;
      if (!bestVeh) {
        for (const v of this.vehicles) {
          if (v.mode === 'wreck' || v.spec.isAircraft) continue;
          const d = Math.hypot(v.x - targetPos.x, v.z - targetPos.z);
          if (d < bd) { bd = d; bestVeh = v; }
        }
      }
      if (bestVeh) {
        if (item.effect === 'vehicle_repair' || item.effect === 'vehicle_repaint' || item.effect === 'clear_apb') {
          bestVeh.hp = bestVeh.maxHp;
        }
        if (item.effect === 'vehicle_repaint' || item.effect === 'clear_apb') {
          const paints = [0xc0392b, 0x1d4ed8, 0x0f766e, 0xd97706, 0x18181b, 0xf8fafc];
          const col = paints[Math.floor(Math.random() * paints.length)];
          bestVeh.model.body.material = paintMat(col);
          repaintVehicleGlb(bestVeh.model, col);
          this.policeInv.vehicleDisguised = true;
        }
        if (item.effect === 'vehicle_turbo') {
          bestVeh.spec = { ...bestVeh.spec, maxSpeed: Math.round(bestVeh.spec.maxSpeed * 1.16), accel: Math.round(bestVeh.spec.accel * 1.15) };
        }
        detail = `${item.name} completed on your ${bestVeh.spec.name}!`;
      } else {
        detail = `${item.name} credited — drive closer to garage next time for bodywork.`;
      }
    } else if (item.effect === 'buy_vehicle' && item.vehicleType) {
      const drop = this.interior ? { ...this.interior.back } : { x: p.x, z: p.z, yaw: p.yaw };
      const fx = Math.sin(drop.yaw), fz = Math.cos(drop.yaw);
      const sx = drop.x + fx * 6.5, sz = drop.z + fz * 6.5;
      const veh = doSpawnVehicle(this, item.vehicleType, sx, sz, drop.yaw + Math.PI / 2, {
        mode: 'idle',
        paint: item.paintHex,
        allowHeroSite: true,
      });
      detail = `Delivered ${veh.spec.name} right outside the storefront!`;
    } else if (item.effect === 'buy_ammo') {
      for (const w of WEAPON_ORDER) if (!isMeleeWeapon(w)) p.ammo[w] = WEAPONS[w].ammo;
      p.owned.add('grenade');
      detail = 'All firearms & grenades restocked to full capacity!';
    } else if (item.effect === 'buy_weapon' && item.weaponKey) {
      const wk = item.weaponKey as WeaponId;
      if (WEAPONS[wk]) {
        p.owned.add(wk);
        if (!isMeleeWeapon(wk)) p.ammo[wk] = WEAPONS[wk].ammo;
        this.selectWeapon(wk);
        detail = `Equipped ${WEAPONS[wk].name} with full ammunition!`;
      }
    }

    this.audio.cash();
    this.ev.onToast(detail, 'good');
    this.emitHud(true);
    return { ok: true, message: detail };
  }

  useIndoorElevator(targetFloor: number) {
    if (!this.interior) return;
    const room = this.interior.room;
    const elev = room.elevatorPos;
    if (!elev || elev.floors.length === 0) return;
    const dest = elev.floors.find((f) => f.floor === targetFloor) ?? elev.floors[0];
    this.player.x = elev.x;
    this.player.z = elev.z + 2.2;
    this.player.y = dest.y;
    this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
    this.player.move.y = dest.y;
    this.player.move.vx = 0; this.player.move.vy = 0; this.player.move.vz = 0;
    this.syncIndoorLightsElevation();
    this.audio.beep(620 + Math.min(24, targetFloor) * 28, 0.09);
    this.ev.onToast(`Elevator arrived at ${dest.label}`, 'info');
    this.emitHud(true);
  }

  /**
   * Transitions the player directly from inside the Cathedral of Commerce or any Apartment/Building
   * onto its REAL outdoor rooftop in live San Nova so the player gets true 360-degree skyline & ocean views!
   */
  goToBuildingRooftop() {
    if (!this.interior) return;
    const door = this.interior.door;
    const kind = this.interior.room.kind;
    const name = this.interior.name;
    let roof = door?.rooftop ?? null;
    if (kind === 'cathedral' && !roof?.hasBrokenFence) {
      const catDoor = this.city.doors.find((d) => d.kind === 'cathedral' && d.rooftop?.hasBrokenFence)
        ?? this.city.doors.find((d) => d.kind === 'cathedral' && d.rooftop);
      roof = catDoor?.rooftop ?? roof;
    }
    if (!roof) {
      const b = this.interior.back;
      const found = this.world.findBuildingRoofAt(b.x - Math.sin(b.yaw) * 4, b.z - Math.cos(b.yaw) * 4);
      if (found) {
        roof = {
          cx: found.x,
          cz: found.z,
          y: found.h,
          x0: found.minX,
          x1: found.maxX,
          z0: found.minZ,
          z1: found.maxZ,
          doorX: found.x,
          doorZ: found.z,
          doorYaw: 0,
        };
      }
    }
    if (!roof) {
      this.ev.onToast('No rooftop access on this building', 'warn');
      return;
    }
    resetPoliceBreach(this.policeBreach);
    this.policeBreachHud = null;
    this.stopBoxingMatch();
    this.saveAndCleanupInterior();
    const spawnX = kind === 'cathedral' ? roof.cx : roof.doorX;
    const spawnZ = kind === 'cathedral' ? roof.cz + 3.0 : roof.doorZ + 1.2;
    this.player.x = spawnX;
    this.player.z = spawnZ;
    this.player.y = roof.y;
    this.player.move.y = roof.y;
    this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
    this.player.move.vx = 0; this.player.move.vy = 0; this.player.move.vz = 0;
    this.player.onGround = true;
    this.player.move.onGround = true;
    this.player.yaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.06;
    this.audio.door();
    this.ev.onToast(
      kind === 'cathedral'
        ? '750ft Cathedral Rooftop Skydeck — Check the utility closet for a Parachute & spot the Broken Fence!'
        : `${name} Real Rooftop Terrace — 360° San Nova View!`,
      'good',
    );
    this.emitHud(true);
  }

  /**
   * Transitions the player seamlessly from inside a Cathedral or Apartment upper floor out onto
   * the building's REAL projecting exterior balcony in live San Nova for genuine 3D skyline & street views!
   */
  goToBuildingBalcony(floorIdx?: number) {
    if (!this.interior) return;
    const room = this.interior.room;
    const kind = room.kind;
    const door = this.interior.door;
    let balconies = door?.rooftop?.balconies;
    if ((!balconies || balconies.length === 0) && kind === 'cathedral') {
      balconies = this.city.doors.find((d) => d.kind === 'cathedral' && d.rooftop?.balconies?.length)?.rooftop?.balconies;
    }
    if ((!balconies || balconies.length === 0) && kind === 'apartment') {
      balconies = this.city.doors.find((d) => d.kind === 'apartment' && d.rooftop?.balconies?.length)?.rooftop?.balconies;
    }
    if (!balconies || balconies.length === 0) {
      this.goToBuildingRooftop();
      return;
    }
    const curIdx = floorIdx ?? Math.max(0, Math.min(room.totalFloors - 1, Math.round((this.player.y - room.elevation.baseY) / Math.max(1, room.floorHeight))));
    let best = balconies[0];
    let bestDist = Math.abs(best.floorIndex - curIdx);
    for (const bal of balconies) {
      const dist = Math.abs(bal.floorIndex - curIdx);
      if (dist < bestDist) {
        best = bal;
        bestDist = dist;
      }
    }
    resetPoliceBreach(this.policeBreach);
    this.policeBreachHud = null;
    this.stopBoxingMatch();
    this.saveAndCleanupInterior();
    this.player.x = best.x;
    this.player.z = best.z;
    this.player.y = best.y;
    this.player.move.y = best.y;
    this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
    this.player.move.vx = 0; this.player.move.vy = 0; this.player.move.vz = 0;
    this.player.onGround = true;
    this.player.move.onGround = true;
    this.player.yaw = best.yaw;
    this.camYaw = best.yaw;
    this.camPitch = 0.08;
    this.audio.door();
    this.ev.onToast(`${best.floorLabel} — Real San Nova View! Press F at glass door to step back inside`, 'good');
    this.emitHud(true);
  }

  private initParachuteMesh() {
    const g = new THREE.Group();
    // 7-cell ram-air skydiving canopy arch (safety orange, cobalt & crisp white panels)
    const cols = [0x1d4ed8, 0xf97316, 0xf8fafc, 0xf97316, 0xf8fafc, 0xf97316, 0x1d4ed8];
    const cellGeo = new THREE.BoxGeometry(0.76, 0.24, 2.05);
    for (let i = 0; i < 7; i++) {
      const t = (i - 3) / 3;
      const mat = new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.55, metalness: 0.05 });
      const cell = new THREE.Mesh(cellGeo, mat);
      cell.position.set(t * 2.15, 3.65 - t * t * 0.42, -0.1);
      cell.rotation.z = -t * 0.36;
      g.add(cell);
    }
    // 4 taut suspension riser lines connecting canopy corners down to the player harness
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const riserGeo = new THREE.CylinderGeometry(0.014, 0.014, 2.45, 5);
    const offsets: [number, number, number, number][] = [
      [-1.15, -0.55, 0.36, 0.22],
      [1.15, -0.55, -0.36, 0.22],
      [-1.15, 0.42, 0.36, -0.18],
      [1.15, 0.42, -0.36, -0.18],
    ];
    for (const [ox, oz, rz, rx] of offsets) {
      const line = new THREE.Mesh(riserGeo, lineMat);
      line.position.set(ox, 2.38, oz);
      line.rotation.set(rx, 0, rz);
      g.add(line);
    }
    g.visible = false;
    this.scene.add(g);
    this.parachuteGroup = g;
  }

  private findNearestParachuteCloset(): { x: number; y: number; z: number } | null {
    if (this.interior || this.player.vehicle) return null;
    const p = this.player;
    const cat = this.city.places.parachuteCloset;
    if (cat && Math.hypot(p.x - cat.x, p.z - cat.z) < 4.5 && Math.abs(p.y - (cat.y ?? 228.8)) < 3.0) {
      return { x: cat.x, y: cat.y ?? 228.8, z: cat.z };
    }
    for (const d of this.city.doors) {
      const r = d.rooftop;
      if (!r || r.closetX === undefined || r.closetZ === undefined) continue;
      if (Math.abs(p.y - r.y) < 2.8 && Math.hypot(p.x - r.closetX, p.z - r.closetZ) < 3.8) {
        return { x: r.closetX, y: r.y, z: r.closetZ };
      }
    }
    return null;
  }

  // =============================================================== Playable Boxing Ring Bouts
  openBoxingModal() {
    if (!this.interior?.room.boxingRing) return;
    this.boxingModalOpen = true;
    this.serviceShop = null;
    this.elevatorOpen = false;
    this.phone.open = false;
    this.bankOpen = false;
    this.input.fire = false;
    this.input.aim = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud(true);
  }
  closeBoxingModal() {
    if (!this.boxingModalOpen) return;
    this.boxingModalOpen = false;
    if (this.state === 'playing' && !this.mobileMode && !this.mapOpen && !this.phone.open && !this.bankOpen && !this.serviceShop && !this.elevatorOpen) {
      this.requestLock();
    }
    this.emitHud(true);
  }
  private isBoxingFinished(m: BoxingMatchState | null): boolean {
    if (!m) return true;
    return m.phase === 'victory_ko' || m.phase === 'victory_decision' || m.phase === 'defeat_ko' || m.phase === 'defeat_decision';
  }
  private boxingWinner(m: BoxingMatchState | null): 'player' | 'opponent' | null {
    if (!m) return null;
    if (m.phase === 'victory_ko' || m.phase === 'victory_decision') return 'player';
    if (m.phase === 'defeat_ko' || m.phase === 'defeat_decision') return 'opponent';
    return null;
  }
  isBoxingMatchActive(): boolean {
    return Boolean(this.interior?.room.boxingRing && this.boxingMatch && !this.isBoxingFinished(this.boxingMatch));
  }
  startBoxingMatch(tierId: BoxingTierId) {
    const ring = this.interior?.room.boxingRing;
    if (!ring) return;
    this.boxingModalOpen = false;
    this.boxingMatch = createBoxingMatch(tierId, ring, this.player.hp);
    const tier = this.boxingMatch.tier;
    this.selectWeapon('fists');
    // Put player in the Blue Corner facing the Opponent Boxer
    this.player.x = ring.cx;
    this.player.z = ring.cz + 1.5;
    this.player.y = ring.y;
    this.player.move.y = ring.y;
    this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
    this.player.yaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.14;
    // Find or revive the ring boxer NPC
    const opp = this.peds.find((q) => q.indoor && q.indoorRole === 'boxer') ?? null;
    if (opp) {
      opp.dead = false;
      opp.hp = this.boxingMatch.opponentMaxHp;
      opp.maxHp = this.boxingMatch.opponentMaxHp;
      opp.x = this.boxingMatch.opponentX;
      opp.z = this.boxingMatch.opponentZ;
      opp.y = ring.y;
      opp.yaw = 0;
      opp.state = 'idle';
      opp.rig.root.rotation.set(0, 0, 0);
      opp.rig.root.position.set(opp.x, opp.y, opp.z);
    }
    this.boxingOpponentPed = opp;
    this.audio.beep(880, 0.16);
    this.ev.onToast(`BELL RINGS! ${tier.title} vs ${tier.opponentName} ($${tier.purse} Purse)`, 'good');
    if (!this.mobileMode) this.requestLock();
    this.emitHud(true);
  }
  stopBoxingMatch(reason?: string) {
    if (!this.boxingMatch) return;
    this.boxingMatch = null;
    this.boxingOpponentPed = null;
    if (reason) this.ev.onToast(reason, 'info');
    this.emitHud(true);
  }
  handleBoxingPlayerPunch(dmg: number, moveLabel: string): 'hit' | 'blocked' | 'miss' {
    if (!this.boxingMatch || this.isBoxingFinished(this.boxingMatch)) return 'miss';
    const isHeavy = /hook|uppercut|haymaker|kick|heavy/i.test(moveLabel);
    const res = registerPlayerPunchOnBoxer(this.boxingMatch, this.player.x, this.player.z, this.player.yaw, dmg, isHeavy);
    if (res.hit) {
      if (this.boxingOpponentPed) {
        this.boxingOpponentPed.flinchT = res.blocked ? 0.14 : 0.34;
        this.fx.spark(this.boxingOpponentPed.x, this.boxingOpponentPed.y + 1.38, this.boxingOpponentPed.z, 0, 0.4, 0);
      }
      if (res.payoutCash > 0) {
        this.player.money += res.payoutCash;
        this.audio.cash();
        this.ev.onToast(`KNOCKOUT VICTORY! Earned $${res.payoutCash.toLocaleString()} boxing purse!`, 'good');
      }
      if (res.knockdown) {
        this.shake(0.35);
        this.audio.beep(920, 0.18);
      }
      this.emitHud(true);
      return res.blocked ? 'blocked' : 'hit';
    }
    return 'miss';
  }
  private updateBoxingMatch(dt: number) {
    const match = this.boxingMatch;
    const ring = this.interior?.room.boxingRing;
    if (!match || !ring) return;
    const finished = this.isBoxingFinished(match);
    // Clamp player inside the ropes during active bout
    if (!finished) {
      const cl = clampInsideRing(ring, this.player.x, this.player.z, 0.35);
      this.player.x = cl.x;
      this.player.z = cl.z;
      this.player.y = ring.y;
      this.player.move.y = ring.y;
      if (this.player.weapon !== 'fists') this.selectWeapon('fists');
    }
    const guarding = Boolean(this.input.aim || this.touch.aim);
    const step = stepBoxingMatch(match, { playerX: this.player.x, playerZ: this.player.z, playerGuarding: guarding }, dt);
    if (step.playerDamageTaken > 0) {
      this.player.hp = Math.max(10, Math.round(match.playerHp));
      this.player.hurtT = 0.45;
      this.audio.punch();
      this.shake(step.opponentHitBlocked ? 0.08 : 0.24);
    }
    const winner = this.boxingWinner(match);
    const opp = this.boxingOpponentPed;
    if (opp) {
      opp.x = match.opponentX;
      opp.z = match.opponentZ;
      opp.y = ring.y;
      opp.yaw = match.opponentYaw;
      opp.hp = Math.max(0, Math.round(match.opponentHp));
      opp.rig.root.position.set(opp.x, opp.y, opp.z);
      if (this.isBoxingFinished(match) && winner === 'player') {
        opp.rig.root.rotation.set(-Math.PI / 2, opp.yaw, 0);
        opp.rig.root.position.y = ring.y + 0.16;
      } else {
        opp.rig.root.rotation.set(0, opp.yaw, 0);
        animateHuman(opp.rig, dt, {
          mode: 'stand',
          speed: match.aiState === 'circle' || match.aiState === 'stalk' ? 2.4 : 0.2,
          aim: 0,
          aimPitch: 0,
          punch: match.aiState === 'punch' ? 0.55 : match.aiState === 'windup' ? 0.18 : 0,
          punchMove: 'cross_right',
          boxingGuard: match.aiState === 'guard' ? 1 : 0.72,
          flinch: opp.flinchT > 0 ? Math.min(1, opp.flinchT * 2.5) : 0,
        });
      }
      if (opp.flinchT > 0) opp.flinchT = Math.max(0, opp.flinchT - dt);
    }
    if (step.bellRing) this.audio.beep(860, 0.14);
    if (step.matchEnded) {
      if (step.payoutCash > 0) {
        this.player.money += step.payoutCash;
        this.audio.cash();
      }
      this.ev.onToast(
        winner === 'player'
          ? `VICTORY! Earned $${step.payoutCash.toLocaleString()} boxing purse!`
          : match.lastCallout,
        winner === 'player' ? 'good' : 'warn',
      );
      this.emitHud(true);
    }
  }

  private syncIndoorLightsElevation() {
    if (!this.interior) return;
    const room = this.interior.room;
    if (room.totalFloors <= 1) return;
    const targetY = this.player.y + 3.0;
    for (let i = 0; i < this.intLights.length; i++) {
      const l = this.intLights[i];
      if (l.intensity > 0) {
        l.position.y = targetY;
      }
    }
  }
  bankDeposit(amount: number): { ok: boolean; message: string } {
    const res = depositCash(this.banking, this.player.money, amount, this.clockString);
    if (res.ok) {
      this.player.money = res.newWallet;
      this.audio.cash();
      this.ev.onToast(res.message, 'good');
    } else {
      this.ev.onToast(res.message, 'warn');
    }
    this.emitHud(true);
    return { ok: res.ok, message: res.message };
  }
  bankWithdraw(amount: number): { ok: boolean; message: string } {
    const res = withdrawCash(this.banking, this.player.money, amount, this.clockString);
    if (res.ok) {
      this.player.money = res.newWallet;
      this.audio.cash();
      this.ev.onToast(res.message, 'cash');
    } else {
      this.ev.onToast(res.message, 'warn');
    }
    this.emitHud(true);
    return { ok: res.ok, message: res.message };
  }
  bankStartRobbery(branchId: string): { ok: boolean; message: string } {
    const res = startBankRobbery(this.banking, branchId);
    if (!res.ok) {
      this.ev.onToast(res.message, 'warn');
      this.emitHud(true);
      return { ok: false, message: res.message };
    }
    this.closeBankModal();
    this.wanted = Math.max(this.wanted, res.wantedStars);
    this.lastSeen = this.time;
    this.audio.beep(880, 0.25);
    this.ev.onToast(res.message, 'warn');
    // Alert nearby guards & frighten tellers
    for (const ped of this.peds) {
      if (ped.dead) continue;
      if (ped.indoor && ped.indoorRole === 'guard') {
        ped.hostile = true;
        ped.aggro = true;
        ped.arm('pistol');
      } else if (ped.indoor) {
        ped.handsUp = 18;
      }
    }
    // Spawn 2 armored bank response guards outside/near the vault
    const branch = BANK_BRANCHES.find((b) => b.id === branchId) ?? BANK_BRANCHES[0];
    const bx = this.interior ? this.interior.room.cx : branch.x;
    const bz = this.interior ? this.interior.room.cz + 6 : branch.z + 8;
    for (let i = 0; i < 2; i++) {
      const gPed = this.spawnEnemy('guard', bx + (i === 0 ? -3.2 : 3.2), bz, { weapon: 'smg', hp: 75, aggro: true, tag: 'bank-guard' });
      if (this.interior) {
        gPed.indoor = true;
        gPed.y = this.interior.room.elevation.baseY;
      }
    }
    this.emitHud(true);
    return { ok: true, message: res.message };
  }

  claimMeleeToken(pedId: number, dist: number): boolean {
    if (dist > 3.2) return false;
    if (this.meleeTokenOwner === pedId) {
      this.meleeTokenTimer = 0.85;
      return true;
    }
    if (this.meleeTokenTimer <= 0 || this.meleeTokenOwner === 0) {
      this.meleeTokenOwner = pedId;
      this.meleeTokenTimer = 0.85;
      return true;
    }
    return false;
  }
  /**
   * Schedules staggered frame-budgeted .glb upgrades instead of upgrading 100+ entities
   * synchronously in a single frame (eliminates main-thread freeze & WebGL crash spikes).
   */
  syncGlbAssets() {
    if (this.glbLastMode !== this.hdGlbMode) {
      this.glbLastMode = this.hdGlbMode;
      this.glbSyncedPeds = new WeakSet<HumanRig>();
      this.glbSyncedProps = new WeakSet<Prop>();
      this.glbSyncedPickups = new WeakSet<Pickup>();
    }
    this.glbLandmarkGroup.visible = this.hdGlbMode;
    this.glbPropCluster.visible = this.hdGlbMode;
    this.glbSyncPending = true;
    this.staticDirty = true;
  }

  /** Executes at most ~4.5ms of proximity-prioritized GLB upgrades per animation frame. */
  private stepGlbUpgrades() {
    this.glbStepTick++;
    if (!this.glbSyncPending && this.glbStepTick % 45 !== 0) return;
    const nowFn = () => performance.now();
    const frameStart = nowFn();
    const budget = DEFAULT_GLB_BUDGET;
    const fx = this.player.x;
    const fz = this.player.z;

    // 1. Player rig always first (instant)
    try {
      if (this.player.rig && (!this.glbSyncedPeds.has(this.player.rig) || (this.hdGlbMode && !this.player.rig.glbAttached))) {
        if (upgradeHumanToGlb(this.player.rig, this.hdGlbMode, 'player') || !this.hdGlbMode) {
          this.glbSyncedPeds.add(this.player.rig);
        }
      }
    } catch { /* isolate player GLB upgrade */ }

    let totalRemaining = 0;

    // 2. Vehicles nearest to player (max 2/frame)
    const vehPending: { item: Vehicle; x: number; z: number }[] = [];
    for (const v of this.vehicles) {
      const wantHero = v === this.player.vehicle || v.tag === 'spawn-ferrari';
      if (v.model.glbModeUsed !== this.hdGlbMode || (this.hdGlbMode && !v.model.glbShell)) {
        vehPending.push({ item: v, x: v.x, z: v.z });
      } else if (wantHero && this.hdGlbMode && v.type === 'sports' && v.model.glbSource !== 'ferrari_hero') {
        vehPending.push({ item: v, x: v.x, z: v.z });
      }
    }
    if (vehPending.length > 0 && nowFn() - frameStart < budget.frameBudgetMs) {
      const st = runBudgetedBatch(
        vehPending, fx, fz, budget.maxVehiclesPerFrame,
        Math.max(0.8, budget.frameBudgetMs - (nowFn() - frameStart)),
        nowFn,
        (v) => upgradeVehicleToGlb(v.model, v.type, this.hdGlbMode, v === this.player.vehicle || v.tag === 'spawn-ferrari'),
      );
      totalRemaining += st.remaining;
    } else {
      totalRemaining += vehPending.length;
    }

    // 3. Pedestrians nearest to player (max 3/frame)
    const pedPending: { item: Ped; x: number; z: number }[] = [];
    for (const p of this.peds) {
      if (!this.glbSyncedPeds.has(p.rig) || (this.hdGlbMode && !p.rig.glbAttached)) {
        pedPending.push({ item: p, x: p.x, z: p.z });
      }
    }
    if (pedPending.length > 0 && nowFn() - frameStart < budget.frameBudgetMs) {
      const st = runBudgetedBatch(
        pedPending, fx, fz, budget.maxPedsPerFrame,
        Math.max(0.8, budget.frameBudgetMs - (nowFn() - frameStart)),
        nowFn,
        (p) => {
          const ok = upgradeHumanToGlb(p.rig, this.hdGlbMode, p.rig.kindHint);
          if (ok || !this.hdGlbMode) this.glbSyncedPeds.add(p.rig);
          return ok;
        },
      );
      totalRemaining += st.remaining;
    } else {
      totalRemaining += pedPending.length;
    }

    // 4. Props & Pickups (max 4/frame each)
    const propPending: { item: Prop; x: number; z: number }[] = [];
    for (const pr of this.props) {
      if (!this.glbSyncedProps.has(pr)) propPending.push({ item: pr, x: pr.x, z: pr.z });
    }
    if (propPending.length > 0 && nowFn() - frameStart < budget.frameBudgetMs) {
      const st = runBudgetedBatch(
        propPending, fx, fz, budget.maxPropsPerFrame,
        Math.max(0.6, budget.frameBudgetMs - (nowFn() - frameStart)),
        nowFn,
        (pr) => {
          const ok = pr.setGlbMode(this.hdGlbMode);
          if (ok || !this.hdGlbMode) this.glbSyncedProps.add(pr);
          return ok;
        },
      );
      totalRemaining += st.remaining;
    } else {
      totalRemaining += propPending.length;
    }

    const pickPending: { item: Pickup; x: number; z: number }[] = [];
    for (const pk of this.pickups) {
      if (!this.glbSyncedPickups.has(pk)) pickPending.push({ item: pk, x: pk.x, z: pk.z });
    }
    if (pickPending.length > 0 && nowFn() - frameStart < budget.frameBudgetMs) {
      const st = runBudgetedBatch(
        pickPending, fx, fz, budget.maxPickupsPerFrame,
        Math.max(0.5, budget.frameBudgetMs - (nowFn() - frameStart)),
        nowFn,
        (pk) => {
          pk.setGlbMode(this.hdGlbMode);
          this.glbSyncedPickups.add(pk);
          return true;
        },
      );
      totalRemaining += st.remaining;
    } else {
      totalRemaining += pickPending.length;
    }

    // 5. Curated city GLB landmarks (max 1/frame so heavy multi-mesh buildings never hitch!)
    if (this.hdGlbMode) {
      const lmPending: { item: (typeof GLB_CITY_LANDMARKS)[number]; x: number; z: number }[] = [];
      for (const lm of GLB_CITY_LANDMARKS) {
        const key = `${lm.key}_${lm.x}_${lm.z}`;
        if (!this.glbLandmarksPlaced.has(key)) lmPending.push({ item: lm, x: lm.x, z: lm.z });
      }
      if (lmPending.length > 0 && nowFn() - frameStart < budget.frameBudgetMs) {
        const st = runBudgetedBatch(
          lmPending, fx, fz, budget.maxLandmarksPerFrame,
          Math.max(0.8, budget.frameBudgetMs - (nowFn() - frameStart)),
          nowFn,
          (lm) => {
            const key = `${lm.key}_${lm.x}_${lm.z}`;
            const mesh = cloneBuildingGlb(lm.key, lm.tint);
            if (!mesh) return false;
            const gy = groundHeight(lm.x, lm.z);
            mesh.position.set(lm.x, gy - 0.08, lm.z);
            mesh.rotation.y = lm.yaw;
            if (lm.scale) mesh.scale.setScalar(lm.scale);
            this.glbLandmarkGroup.add(mesh);
            this.world.addBox(lm.x - lm.halfW, lm.x + lm.halfW, lm.z - lm.halfD, lm.z + lm.halfD, gy + lm.height, lm.label);
            this.glbLandmarksPlaced.add(key);
            return true;
          },
        );
        totalRemaining += st.remaining;
      } else {
        totalRemaining += lmPending.length;
      }

      if (nowFn() - frameStart < budget.frameBudgetMs) {
        const heroProps: { key: 'palm' | 'lamp'; x: number; z: number; yaw: number; scale: number }[] = [
          { key: 'palm', x: -295.6, z: 22, yaw: 0.3, scale: 1.0 },
          { key: 'palm', x: -295.6, z: 38, yaw: 1.9, scale: 0.95 },
          { key: 'lamp', x: -274.4, z: 29, yaw: -Math.PI / 2, scale: 1.0 },
        ];
        for (const hp of heroProps) {
          const k = `${hp.key}_${hp.x}_${hp.z}`;
          if (this.glbPropsPlaced.has(k)) continue;
          try {
            const obj = cloneLandmarkPropGlb(hp.key);
            if (!obj) { totalRemaining++; continue; }
            obj.position.set(hp.x, groundHeight(hp.x, hp.z) - 0.04, hp.z);
            obj.rotation.y = hp.yaw;
            obj.scale.setScalar(hp.scale);
            this.glbPropCluster.add(obj);
            this.glbPropsPlaced.add(k);
          } catch { /* isolate hero prop */ }
        }
      }
    }

    if (totalRemaining === 0) {
      this.glbSyncPending = false;
    }
  }
  setTouchMove(x: number, y: number) {
    this.touch.moveX = clamp(x, -1, 1);
    this.touch.moveY = clamp(y, -1, 1);
  }
  addTouchLook(dx: number, dy: number) {
    this.touch.lookDx += dx;
    this.touch.lookDy += dy;
    this.lastMouse = this.time;
  }
  setTouchAction(
    action:
      | 'fire' | 'aim' | 'sprint' | 'crouch' | 'jump' | 'interact' | 'scope' | 'horn'
      | 'gas' | 'brake' | 'handbrake' | 'pitchUp' | 'pitchDown' | 'thrUp' | 'thrDown'
      | 'prevWeapon' | 'nextWeapon' | 'radio',
    down: boolean,
  ) {
    this.audio.init();
    switch (action) {
      case 'fire': this.touch.fire = down; break;
      case 'aim': this.touch.aim = down; break;
      case 'sprint': this.touch.sprint = down; break;
      case 'crouch':
        this.touch.crouch = down;
        if (down) this.input.pressed.add('KeyC');
        break;
      case 'jump':
        if (down) { this.input.pressed.add('Space'); this.input.keys.add('Space'); }
        else this.input.keys.delete('Space');
        break;
      case 'interact':
        if (down) this.interact(true);
        break;
      case 'scope':
        if (down && !this.player.vehicle) this.input.pressed.add('KeyG');
        break;
      case 'horn': this.touch.horn = down; break;
      case 'gas': this.touch.gas = down ? 1 : 0; break;
      case 'brake': this.touch.brake = down ? 1 : 0; break;
      case 'handbrake': this.touch.handbrake = down; break;
      case 'pitchUp': this.touch.pitch = down ? 1 : 0; break;
      case 'pitchDown': this.touch.pitch = down ? -1 : 0; break;
      case 'thrUp': this.touch.throttle = down ? 1 : 0; break;
      case 'thrDown': this.touch.throttle = down ? -1 : 0; break;
      case 'prevWeapon': if (down && !this.player.vehicle) this.cycleWeapon(-1); break;
      case 'nextWeapon': if (down && !this.player.vehicle) this.cycleWeapon(1); break;
      case 'radio':
        if (down && this.player.vehicle) {
          this.radioStation = (this.radioStation + 1) % this.audio.stations.length;
          this.audio.setStation(this.radioStation);
          this.emitHud(true);
        }
        break;
    }
  }

  togglePause() { this.setPaused(this.state === 'playing'); }
  setPaused(p: boolean) {
    if (this.state === 'dead') return;
    if (p) {
      this.state = 'paused';
      this.input.fire = false; this.input.aim = false;
      this.touch.fire = false; this.touch.aim = false;
      this.voices.stop();
      if (document.pointerLockElement) document.exitPointerLock();
      this.ev.onLock(false);
    } else {
      this.state = 'playing';
      this.audio.init();
      this.voices.unlock();
      this.requestLock();
    }
    this.audio.setEngine(false, 0, 0);
    this.audio.setSiren(0);
    this.staticDirty = true;
    this.emitHud(true);
  }

  teleport(x: number, z: number, yaw?: number) {
    const p = this.player;
    if (this.interior) this.exitInterior();
    if (p.vehicle) this.exitVehicle();
    p.x = x; p.z = z;
    p.y = groundHeight(x, z);
    p.vx = 0; p.vz = 0; p.vy = 0;
    p.move.y = p.y; p.move.vx = 0; p.move.vy = 0; p.move.vz = 0; p.move.onGround = true;
    if (yaw !== undefined) { p.yaw = yaw; this.camYaw = yaw; }
    p.rig.root.position.set(p.x, p.y, p.z);
    for (let i = 0; i < 6; i++) streamCrowds(this, 1);
    this.updateCamera(0.016, true);
    this.city.update(0, this.time, this.camera.position.x, this.camera.position.z, this.camera.position.y, Boolean(this.interior), this.isSoftwareGl);
    this.emitHud(true);
  }

  start() {
    this.running = true;
    this.last = performance.now();
    this.audio.init();
    this.voices.unlock();
    this.syncGlbAssets();
    this.requestLock();
    this.emitHud(true);
    if (!(window as any).__noAutoRun) this.raf = requestAnimationFrame(this.frame);
  }
  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.onlineClient?.disconnect(false);
    this.onlineSync?.clear();
    this.glbUnsub?.();
    this.glbUnsub = null;
    this.voices.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onCtx);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
    if (document.pointerLockElement) document.exitPointerLock();
    for (const h of this.policeHelis) h.dispose(this.scene);
    this.policeHelis.length = 0;
    this.audio.setEngine(false, 0, 0);
    this.audio.setSiren(0);
    this.audio.setHeliRotor(0);
    this.audio.setStation(0);
    this.rayTrace?.dispose();
    this.rtxEnvs.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
  attachMinimap(c: HTMLCanvasElement | null) { this.minimap = c; }
  attachFullmap(c: HTMLCanvasElement | null) { this.fullmap = c; }
  setMapOpen(o: boolean) {
    this.mapOpen = o;
    this.staticDirty = true;
    if (o && document.pointerLockElement) document.exitPointerLock();
    if (!o && this.state === 'playing') this.requestLock();
    this.emitHud(true);
  }
  setWaypointWorld(x: number, z: number, label?: string) {
    this.waypoint = { x, z };
    this.routeT = 0;
    this.updateRoute(1);
    this.ev.onToast(label ? `GPS route set to ${label}` : 'GPS waypoint set', 'info');
  }
  clearWaypoint() {
    this.waypoint = null;
    this.route = null;
    this.routeT = 0;
  }
  mapClick(px: number, py: number) {
    if (!this.fullmap) return;
    const [x, z] = this.mapR.toWorld(this.fullmap, px, py);
    this.setWaypointWorld(x, z);
  }

  // =============================================================== accessors for entity modules
  get playerX() { return this.player.x; }
  get playerZ() { return this.player.z; }
  get playerVX() { return this.player.vehicle ? this.player.vehicle.vx : this.player.vx; }
  get playerVZ() { return this.player.vehicle ? this.player.vehicle.vz : this.player.vz; }
  get playerOnFoot() { return !this.player.vehicle; }
  get playerAlive() { return this.player.alive; }
  get playerVehicle() { return this.player.vehicle; }
  inView(x: number, z: number, r: number) {
    this._frustumSphere.center.set(x, 1, z);
    this._frustumSphere.radius = r;
    return this.frustum.intersectsSphere(this._frustumSphere);
  }
  groundAt(x: number, z: number, curY = 0) {
    if (this.interior) return interiorFloorHeight(this.interior.room.elevation, x, z, curY);
    const gh = groundHeight(x, z, curY);
    const rf = this.world.roofHeightAt(x, z, curY);
    return rf > gh ? rf : gh;
  }
  panOf(x: number, z: number) {
    const dx = x - this.camX, dz = z - this.camZ;
    const rx = -Math.cos(this.camYaw), rz = Math.sin(this.camYaw);
    return clamp((dx * rx + dz * rz) / (Math.hypot(dx, dz) + 5), -0.8, 0.8);
  }
  shake(a: number) {
    const scaled = a * this.cameraSettings.shakeScale;
    this.shakeAmt = Math.max(this.shakeAmt, scaled);
  }
  kick(a: number) {
    this.camPitch = clampCamPitch(this.camPitch + a);
    this.recoilT = Math.min(1, this.recoilT + 0.72);
  }
  addPed(p: Ped) {
    p.experimentalBodyLogic = this.experimentalBodyLogic;
    if ((p.kind === 'civ' || p.kind === 'tourist') && !p.indoor && p.tag !== 'playerbody') {
      p.lifeProfile = registerCitizen(this.npcLife, p.id);
    }
    this.peds.push(p);
    this.scene.add(p.rig.root);
  }
  removePed(p: Ped) {
    unregisterCitizen(this.npcLife, p.id);
    const i = this.peds.indexOf(p);
    if (i >= 0) this.peds.splice(i, 1);
    p.dispose(this);
  }
  spawnVehicle(type: VehicleType, x: number, z: number, yaw: number, o: SpawnOpts = {}) { return doSpawnVehicle(this, type, x, z, yaw, o); }
  spawnEnemy(kind: PedKind, x: number, z: number, o: { weapon?: GunKind; look?: Look; hp?: number; sight?: number; aggro?: boolean; tag?: string; dmg?: number; acc?: number } = {}) {
    const rng = new Rng((Math.random() * 1e9) | 0);
    const look = o.look ?? (kind === 'guard' ? guardLook(rng) : kind === 'target' ? TARGET_LOOK : gangLook(rng, rng.pick([0x7d1f1f, 0x1f3d7d, 0x4b1f7d, 0x111111])));
    const p = new Ped(kind, look);
    p.hostile = true;
    p.hp = p.maxHp = o.hp ?? 60;
    p.sight = o.sight ?? 38;
    p.aggro = !!o.aggro;
    p.tag = o.tag ?? '';
    p.mission = true;
    p.dmg = o.dmg ?? 6;
    p.accuracy = o.acc ?? 1;
    p.place(x, z);
    p.yaw = Math.random() * 6.28;
    p.arm(o.weapon ?? 'smg');
    this.addPed(p);
    return p;
  }
  spawnPickup(kind: PickKind, x: number, z: number, value: number, weapon = '') {
    if (this.pickups.length > 160) return;
    const p = new Pickup(kind, x, z, value, weapon);
    p.life = kind === 'package' ? -1 : 80;
    this.scene.add(p.group);
    this.pickups.push(p);
  }
  deployCops(car: Vehicle) { doDeploy(this, car); }
  npcShoot(p: Ped, acc: number) { doNpcShoot(this, p, acc); }
  explode(x: number, y: number, z: number, r: number, dmg: number, src: Vehicle | null) { doExplode(this, x, y, z, r, dmg, src); }
  spawnDebris(v: Vehicle) {
    for (let i = 0; i < 5; i++) {
      const p = new Prop('debris', v.x, v.z);
      p.y = 0.8;
      p.mesh.scale.set(1 + Math.random() * 1.5, 1 + Math.random(), 1 + Math.random());
      p.vx = (Math.random() - 0.5) * 16; p.vz = (Math.random() - 0.5) * 16; p.vy = 6 + Math.random() * 8;
      p.wx = (Math.random() - 0.5) * 14; p.wz = (Math.random() - 0.5) * 14;
      p.awake = true; p.life = 25;
      this.scene.add(p.mesh);
      this.props.push(p);
      this.debris.push(p);
    }
    if (this.debris.length > 40) {
      const o = this.debris.shift()!;
      this.scene.remove(o.mesh);
      const i = this.props.indexOf(o);
      if (i >= 0) this.props.splice(i, 1);
    }
  }

  // =============================================================== gameplay events
  crime(level: number, reason: string) {
    if (!this.player.alive) return;
    const reqLevel = reason === 'cop-kill' ? Math.min(5, Math.max(this.wanted + 1, 3)) : Math.min(5, level);
    let directCopWitness = reason === 'cop-kill' || reason === 'bank-robbery' || reason.includes('Military') || reason.includes('LSPD');
    let civilianWitnessNear = false;
    for (const p of this.peds) {
      if (p.dead || Boolean(this.interior) !== p.indoor) continue;
      const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
      if ((p.kind === 'cop' || p.kind === 'swat' || p.kind === 'soldier') && d < 62) {
        if (this.interior || this.world.los(p.x, p.y + 1.5, p.z, this.playerX, this.player.y + 1.4, this.playerZ)) {
          directCopWitness = true;
          break;
        }
      } else if (!p.hostile && d < 42) {
        civilianWitnessNear = true;
      }
    }
    if (!directCopWitness && !this.interior) {
      for (const v of this.vehicles) {
        if (v.mode !== 'police') continue;
        if (Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 65) { directCopWitness = true; break; }
      }
      for (const h of this.policeHelis) {
        if (h.state.spottingPlayer) { directCopWitness = true; break; }
      }
    }
    const rep = registerCrimeIncident(this.policeInv, {
      x: this.playerX,
      z: this.playerZ,
      severity: reqLevel,
      reason,
      directCopWitness,
      civilianWitnessNear,
      currentWanted: this.wanted,
      vehicleId: this.player.vehicle ? this.player.vehicle.id : null,
    });
    if (rep.newWanted > this.wanted) {
      this.wanted = Math.min(5, rep.newWanted);
      this.lastSeen = this.time;
    }
    if (rep.radioBanner && (rep.startedWitnessCall || rep.newWanted > 0)) {
      this.ev.onToast(rep.radioBanner, 'warn');
    }
  }
  setWanted(n: number) {
    this.wanted = clamp(n, 0, 5);
    this.lastSeen = this.time;
    if (this.wanted === 0) {
      resetPoliceInvestigation(this.policeInv);
      this.policeInvHud = null;
    }
  }
  hurtPlayer(dmg: number, _src: string) {
    const p = this.player;
    if (!p.alive || dmg <= 0) return;
    // Brief tactical combat-roll invulnerability window against gunfire/melee
    if (this.rollInvulnT > 0 && (_src === 'bullet' || _src === 'melee' || _src === 'LSPD Chopper')) return;
    if (p.armor > 0) {
      const a = Math.min(p.armor, dmg * 0.7);
      p.armor -= a; dmg -= a;
    }
    p.hp -= dmg;
    p.hurtT = Math.min(1, p.hurtT + dmg / 25 + 0.2);
    if (p.hp <= 0) this.killPlayer();
  }
  alarm(x: number, z: number, radius: number, gunfire: boolean) {
    const playerArmed = !isMeleeWeapon(this.player.weapon) && (this.player.ammo[this.player.weapon] ?? 0) > 0;
    const sev = this.banking.heist.active ? 'robbery' : gunfire ? 'gunfire' : 'assault';
    for (const p of this.peds) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > radius) continue;
      if (!p.hostile) {
        if (p.lifeProfile && !p.indoor) {
          const w = evaluateWitnessReasoning(p.lifeProfile, sev, null, playerArmed);
          p.freeCityLastHint = w.line;
          if (w.decision === 'confront' && d < 18 && !gunfire) {
            p.state = 'brawl';
            p.brawlT = 16;
            p.guardT = 4;
            continue;
          }
          if (w.decision === 'film_video' && d > 7) {
            p.state = 'photo';
            p.photoT = 5.5;
            p.yaw = Math.atan2(x - p.x, z - p.z);
            continue;
          }
          if (w.decision === 'call_911') {
            p.lifeProfile.situation = 'phone_call';
            p.lifeProfile.situationTimer = 5;
            if (this.wanted === 0 && d < 28) this.crime(1, 'witness-911');
          }
        }
        if (p.state !== 'flee' || Math.random() < 0.2) p.flee(this, x, z, 8 + Math.random() * 5);
      } else if (gunfire && p.kind !== 'cop' && p.kind !== 'swat' && d < radius * 0.6) {
        p.aggro = true;
      }
    }
  }
  onViolenceEvent(
    x: number,
    z: number,
    radius: number,
    weaponKind: ViolenceWeaponKind,
    byPlayer: boolean,
    excludePed?: Ped,
  ) {
    for (const p of this.peds) {
      if (p.dead || p === excludePed || p.kind === 'ally') continue;
      // Keep indoor & outdoor violence isolated to the active space
      if (Boolean(this.interior) !== p.indoor) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > radius) continue;
      if (p.state === 'brawl' || (p.hostile && p.aggro)) continue;
      p.reactToViolence(this, x, z, weaponKind, false, byPlayer);
    }
  }
  alertAround(src: Ped, radius: number) {
    for (const p of this.peds) if (p.hostile && !p.dead && !p.aggro && p.kind !== 'cop' && p.kind !== 'swat' && Math.hypot(p.x - src.x, p.z - src.z) < radius) p.aggro = true;
  }
  onPedKilled(p: Ped, byPlayer: boolean) {
    if (byPlayer && p.tag !== 'playerbody') {
      this.playerKills++;
      this.emitHud(true);
    }
    if (byPlayer && p.kind === 'swat') this.ev.onToast('SWAT operator down! Heavy reinforcements inbound', 'warn');
    else if (byPlayer && p.kind === 'cop') this.ev.onToast('Officer down! Wanted level increased', 'warn');
  }
  ejectPlayer(dead: boolean) {
    const p = this.player;
    const v = p.vehicle;
    if (!v) return;
    this.detachRig(v);
    p.vehicle = null;
    p.x = v.x + v.fz * 1.5; p.z = v.z - v.fx * 1.5;
    p.y = groundHeight(p.x, p.z);
    p.vx = v.vx * 0.6; p.vz = v.vz * 0.6; p.vy = 4;
    if (!dead) v.mode = 'idle';
    this.audio.setEngine(false, 0, 0);
    if (this.radioStation) this.audio.setStation(0);
  }
  killPlayer() {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    this.state = 'dead';
    this.deadT = 0;
    this.input.fire = false;
    const v = p.vehicle;
    if (v) { this.ejectPlayer(true); v.mode = 'idle'; }
    // ragdoll body
    const body = new Ped('civ', PLAYER_LOOK);
    body.tag = 'playerbody';
    body.place(p.x, p.z);
    body.yaw = p.yaw;
    this.addPed(body);
    body.kill(this, p.vx * 0.8 + (Math.random() - 0.5) * 2, 3.5, p.vz * 0.8 + (Math.random() - 0.5) * 2, false);
    p.rig.root.visible = false;
    this.audio.wasted();
    this.audio.setEngine(false, 0, 0);
    this.ev.onBanner('wasted', 'WASTED');
    if (this.mission) this.failMission('You died.');
  }
  respawn() {
    const p = this.player;
    const nearest = findNearestHospital(p.x, p.z);
    const h = nearest
      ? { x: nearest.respawnX, z: nearest.respawnZ, name: nearest.name }
      : { ...(this.city.places.hospital ?? { x: -342, z: -183 }), name: 'GTA STIX GENERAL HOSPITAL' };
    for (let i = this.peds.length - 1; i >= 0; i--) if (this.peds[i].tag === 'playerbody') this.removePed(this.peds[i]);
    if (this.interior) {
      this.saveAndCleanupInterior();
    }
    const fee = Math.min(p.money, Math.floor(p.money * 0.1) + 100);
    p.money -= fee;
    p.hp = 100; p.armor = 0; p.alive = true;
    p.x = h.x; p.z = h.z; p.y = groundHeight(h.x, h.z); p.vx = p.vz = 0; p.vy = 0;
    p.rig.root.visible = true;
    this.wanted = 0;
    resetPoliceInvestigation(this.policeInv);
    this.policeInvHud = null;
    this.state = 'playing';
    this.timeScale = 1;
    this.ev.onBanner(null);
    this.ev.onToast(`Discharged from ${h.name} · Bill: $${fee}`, 'warn');
    this.requestLock();
  }

  // =============================================================== missions API
  missionGivers() {
    if (this.mission || this.missionIdx >= MISSIONS.length) return [];
    const d = MISSIONS[this.missionIdx];
    return [{ x: d.giver.x, z: d.giver.z, name: d.giver.name, def: d }];
  }
  say(who: string, text: string, dur = 4, after?: () => void) { this.subQ.push({ who, text, dur, after }); }
  sayLater(who: string, text: string, dur: number, delay: number) { setTimeout(() => this.say(who, text, dur), delay * 1000); }
  setObjective(t: string) { this.objective = t; }
  setGoals(g: Goal[]) { this.goals = g; }
  setTimer(t: number | null, label = '') { this.timer = { t, label }; }
  setProgress(p: number | null) { this.progress = p; }
  launchMissionById(id: string) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return;
    if (this.interior) this.exitInterior();
    if (this.phone.open) this.togglePhone(false);
    if (this.bankOpen) this.closeBankModal();
    if (this.mission) this.cleanupMission();
    this.startMission(def);
    this.emitHud(true);
  }
  cancelActiveMission() {
    if (!this.mission) return;
    const title = this.mission.def.title;
    this.cleanupMission();
    this.ev.onToast(`Aborted contract: ${title}`, 'warn');
    this.emitHud(true);
  }
  startMission(def: MissionDef) {
    if (this.mission) return;
    this.mission = { def, s: { stage: 0, t: 0 } };
    this.objective = '';
    this.goals = [];
    def.briefing.forEach((line, i) => {
      this.say(def.giver.name, line, 4.2, i === def.briefing.length - 1 ? () => this.beginMission() : undefined);
    });
    this.ev.onToast(`Mission: ${def.title}`, 'info');
  }
  beginMission() {
    if (!this.mission) return;
    this.mission.s.started = true;
    this.mission.def.start(this, this.mission.s);
  }
  completeMission(msg = '') {
    if (!this.mission) return;
    const def = this.mission.def;
    this.player.money += def.reward;
    this.completedMissions.add(def.id);
    this.cleanupMission();
    const nextUnfinished = MISSIONS.findIndex((m) => !this.completedMissions.has(m.id));
    this.missionIdx = nextUnfinished >= 0 ? nextUnfinished : MISSIONS.length;
    this.audio.missionPass();
    this.ev.onBanner('passed', 'MISSION PASSED', `${def.title}  ·  +$${def.reward.toLocaleString()}${msg ? '  ·  ' + msg : ''}`);
    setTimeout(() => this.ev.onBanner(null), 5200);
    if (this.completedMissions.size >= MISSIONS.length) {
      this.sayLater('Narrator', 'You have completed every single contract in San Nova! Replay any job from your Phone Contracts app.', 6, 5);
    }
    this.emitHud(true);
  }
  failMission(reason: string) {
    if (!this.mission) return;
    const def = this.mission.def;
    this.cleanupMission();
    this.audio.missionFail();
    this.ev.onBanner('failed', 'MISSION FAILED', `${def.title}  ·  ${reason}`);
    setTimeout(() => { if (this.state !== 'dead') this.ev.onBanner(null); }, 5200);
  }
  cleanupMission() {
    const m = this.mission;
    if (m) m.def.cleanup?.(this, m.s);
    this.mission = null;
    this.goals = [];
    this.objective = '';
    this.timer = { t: null, label: '' };
    this.progress = null;
    this.subQ = this.subQ.filter((q) => !q.after);
    for (const v of this.vehicles.slice()) {
      if (!v.mission || v.spec.isAircraft) continue;
      v.mission = false;
      if (v.mode === 'idle' && !v.hasDriver && v !== this.player.vehicle && Math.hypot(v.x - this.player.x, v.z - this.player.z) > 80) removeVehicle(this, v);
      else if (v.mode === 'racer') { v.mode = 'ai'; v.ai.route = null; v.resnap(this); }
    }
    for (const p of this.peds.slice()) {
      if (!p.mission) continue;
      p.mission = false;
      if (p.dead || Math.hypot(p.x - this.player.x, p.z - this.player.z) > 90) this.removePed(p);
      else if (p.hostile) { p.aggro = false; p.hostile = false; p.flee(this, this.player.x, this.player.z, 12); }
    }
  }

  // =============================================================== main loop
  private afterDraw(next: () => void) {
    if (!this.isSoftwareGl) {
      this.raf = requestAnimationFrame(next);
      return;
    }
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) {
      window.setTimeout(() => { this.raf = requestAnimationFrame(next); }, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      window.setTimeout(() => { this.raf = requestAnimationFrame(next); }, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (!this.running) { gl.deleteSync(sync); return; }
      const s = gl.clientWaitSync(sync, 0, 0);
      if (s === gl.WAIT_FAILED || s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) {
        gl.deleteSync(sync);
        window.setTimeout(() => { if (this.running) this.raf = requestAnimationFrame(next); }, 80);
      } else {
        window.setTimeout(poll, 16);
      }
    };
    window.setTimeout(poll, 16);
  }

  frame = (now: number) => {
    if (!this.running) return;
    let dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    if (this.state === 'paused' || this.mapOpen) {
      if (!this.isSoftwareGl || this.staticDirty) {
        this.updateCamera(0, false);
        this.render();
        this.staticDirty = false;
      }
      this.emitHud(false);
      this.input.pressed.clear();
      if (this.mapOpen && this.fullmap) this.mapR.drawFull(this.fullmap, this);
      if (this.isSoftwareGl) {
        window.setTimeout(() => { if (this.running) this.raf = requestAnimationFrame(this.frame); }, 150);
      } else {
        this.afterDraw(() => this.frame(performance.now()));
      }
      return;
    }
    const rawDt = dt;
    stepSlomoKillcam(this.slomoKillcam, rawDt);
    if (this.state === 'dead') {
      this.deadT += dt;
      this.timeScale = lerp(this.timeScale, 0.3, 0.1);
      if (this.deadT > 4.2) this.respawn();
    }
    const effectiveScale = this.state === 'dead' ? this.timeScale : this.slomoKillcam.timeScale;
    dt *= effectiveScale;
    this.dt = dt;
    this.time += dt;
    if (this.interior) this.insideT += dt;
    try {
      this.update(dt);
    } catch (err) {
      console.error('[SanNova] update error recovered:', err);
    }
    try {
      this.render();
    } catch (err) {
      console.error('[SanNova] render error recovered:', err);
    }
    this.input.pressed.clear();
    this.afterDraw(() => this.frame(performance.now()));
  };

  render() {
    if (this.renderer.getContext().isContextLost()) return;
    const budget = QUALITY_PERF_BUDGETS[this.qualityName] ?? QUALITY_PERF_BUDGETS.high;
    if (this.renderer.shadowMap.enabled) {
      // Motion + frame-cadence throttled shadow updates across ALL GPUs (huge FPS win with zero shadow pop!)
      const moved = Math.hypot(this.camX - this._lastShadowX, this.camZ - this._lastShadowZ);
      const moveThresh = this.isSoftwareGl ? 2.5 : budget.shadowMoveThresholdM;
      const frameCadence = this.isSoftwareGl ? 999 : budget.shadowUpdateFrames;
      if (this._shadowFrame === 0 || moved >= moveThresh || this._shadowFrame % frameCadence === 0) {
        this.renderer.shadowMap.needsUpdate = true;
        this._lastShadowX = this.camX;
        this._lastShadowZ = this.camZ;
      }
      this._shadowFrame++;
    }
    const isUltra = this.qualityName === 'ultra';
    const isLow = this.qualityName === 'low';
    const dlssOn = this.dlssMode !== 'off';
    const usePost =
      this.rayTrace &&
      !this.isSoftwareGl &&
      !isLow &&
      (this.rtxEnabled || this.motionBlurEnabled || this.slomoKillcam.grayscale > 0.01 || dlssOn || isUltra);
    if (usePost && this.rayTrace) {
      this._sunPosTmp.copy(this.sun.position).sub(this.sun.target.position);
      // Restrained wetness so dry streets & building interiors stay naturally matte instead of glossy glass
      const wetness = this.interior ? 0.02 : (this.night > 0.4 ? 0.12 : 0.03);
      const fx = this._postFx;
      fx.motionBlur = this.motionBlurEnabled ? this.motionBlurIntensity : 0;
      fx.blurX = this.blurVecX;
      fx.blurY = this.blurVecY;
      fx.grayscale = this.slomoKillcam.grayscale;
      fx.slomoVignette = this.slomoKillcam.vignette;
      fx.dlssActive = dlssOn;
      fx.dlssSharpness = this.dlssSharpness;
      fx.ultraBoost = isUltra ? 1.0 : 0.0;
      fx.rayQuality = isUltra ? 1.0 : this.qualityName === 'high' ? 0.85 : 0.55;
      this.rayTrace.render(
        this.renderer,
        this.scene,
        this.camera,
        this._sunPosTmp,
        this.night,
        wetness,
        this.rtxEnabled || isUltra ? 1.0 : 0.0,
        fx,
      );
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  update(dt: number) {
    const p = this.player;
    const k = this.input;
    if (this.rollCooldownT > 0) this.rollCooldownT = Math.max(0, this.rollCooldownT - dt);
    if (this.rollInvulnT > 0) this.rollInvulnT = Math.max(0, this.rollInvulnT - dt);
    if (this.doorAnimCooldownT > 0) this.doorAnimCooldownT = Math.max(0, this.doorAnimCooldownT - dt);
    this.stepGlbUpgrades();
    this.applyTime(dt);
    const near = nearestNode(p.x, p.z);
    this.playerK = near[0]; this.playerL = near[1];
    this.playerSpeed = p.vehicle ? p.vehicle.speed : Math.hypot(p.vx, p.vz);
    this.firingT -= dt;
    if (this.firingT <= 0) this.playerFiring = false;
    if (this.meleeTokenTimer > 0) {
      this.meleeTokenTimer = Math.max(0, this.meleeTokenTimer - dt);
      if (this.meleeTokenTimer <= 0) this.meleeTokenOwner = 0;
    }
    if (this.phone.activeCall) {
      this.phone.activeCall.elapsedSec += dt;
    }
    if (this.aimLock.hitmarkerT > 0) {
      this.aimLock.hitmarkerT = Math.max(0, this.aimLock.hitmarkerT - dt);
    }
    p.hurtT = Math.max(0, p.hurtT - dt * 1.4);
    if (this.speedBoostT > 0) this.speedBoostT = Math.max(0, this.speedBoostT - dt);
    if (this.milWarningCd > 0) this.milWarningCd = Math.max(0, this.milWarningCd - dt);
    // toggles (suppressed while typing in smartphone, bank modal, service shop, Gemini NPC talk, or online lobby/chat)
    const uiBlockingKeys = this.phone.open || this.bankOpen || this.transitModal !== null || this.serviceShop !== null || this.boxingModalOpen || this.elevatorOpen || this.geminiTalkPedId !== null || this.onlineLobbyOpen || this.onlineChatOpen;
    if (!uiBlockingKeys && this.geminiNpcsEnabled && k.pressed.has('KeyV') && !p.vehicle && !this.activeTransitRide) {
      this.openGeminiTalk();
    }
    if (!uiBlockingKeys && !this.onlineClient.connected && k.pressed.has('KeyT')) { this.finderOn = !this.finderOn; this.ev.onToast(this.finderOn ? 'Package finder ON' : 'Package finder OFF', 'info'); }
    if (!uiBlockingKeys && k.pressed.has('KeyG') && !p.vehicle && !this.activeTransitRide) {
      if (!isMeleeWeapon(p.weapon)) {
        this.scope = !this.scope;
        this.input.aim = false;
        this.audio.beep(this.scope ? 900 : 500, 0.09);
        this.ev.onToast(this.scope ? 'Scope engaged — G to release' : 'Scope released', 'info');
      } else this.ev.onToast('Melee weapons cannot be scoped', 'warn');
    }
    if (!uiBlockingKeys && k.pressed.has('KeyR') && p.vehicle) {
      this.radioStation = (this.radioStation + 1) % this.audio.stations.length;
      this.audio.setStation(this.radioStation);
    }
    if (!uiBlockingKeys && (k.pressed.has('KeyF') || k.pressed.has('KeyE'))) this.interact(k.pressed.has('KeyE'));
    if (p.vehicle && this.scope) this.scope = false;
    if (p.alive) {
      if (this.activeTransitRide) this.syncActiveTransitRide(false);
      else if (p.vehicle) this.updateDriving(dt);
      else this.updateOnFoot(dt);
    } else this.syncDeadPlayer();
    // simulation (skip heavy outdoor traffic/NPC/collision work while inside a building to drastically reduce lag!)
    const isInInterior = Boolean(this.interior);
    if (isInInterior !== this._wasIndoorVis) {
      this._wasIndoorVis = isInInterior;
      for (const v of this.vehicles) v.group.visible = !isInInterior;
      for (const pd of this.peds) {
        if (!pd.indoor) pd.rig.root.visible = !isInInterior;
      }
      for (const pr of this.props) pr.mesh.visible = !isInInterior;
      for (const pk of this.pickups) pk.group.visible = !isInInterior;
      this.glbLandmarkGroup.visible = !isInInterior;
      this.glbPropCluster.visible = !isInInterior;
    }
    if (!isInInterior) {
      const perfBudget = QUALITY_PERF_BUDGETS[this.qualityName] ?? QUALITY_PERF_BUDGETS.high;
      const pedLodSq = perfBudget.pedAnimLodDist * perfBudget.pedAnimLodDist;
      const lodPhase = this._shadowFrame & 3;
      for (const v of this.vehicles) v.step(dt, this);
      this.collideVehicles();
      this.pedVehicle(dt);
      this.updateNpcLife(dt);
      this.updateGeminiNpcs(dt);
      for (let pi = 0; pi < this.peds.length; pi++) {
        const pd = this.peds[pi];
        const dxp = pd.x - p.x;
        const dzp = pd.z - p.z;
        const d2 = dxp * dxp + dzp * dzp;
        // Distant civilian LOD: step far ambient peds at 1/4 tick cadence (with 4x dt) to slash CPU skinning/AI overhead
        if (
          d2 > pedLodSq &&
          !pd.mission &&
          (pd.kind === 'civ' || pd.kind === 'tourist') &&
          !pd.dead
        ) {
          if ((pi & 3) === lodPhase) pd.update(dt * 4, this);
        } else {
          pd.update(dt, this);
        }
      }
      for (const pr of this.props) pr.update(dt, this);
      this.updatePickups(dt);
      this.updateRandomEvents(dt);
    } else {
      for (const pd of this.peds) {
        if (pd.indoor && pd !== this.boxingOpponentPed) pd.update(dt, this);
      }
    }
    this.updateBankHeist(dt);
    if (!this.interior) {
      const distMult = getDistrictTrafficMultiplier(districtNameAt(p.x, p.z, p.y));
      this.trafficManager.update(this, dt, distMult);
      streamParked(this, dt);
      streamPeds(this, dt);
      streamCrowds(this, dt);
      streamMilitarySoldiers(this, dt);
      // Restricted Fort Nova Military Base airspace/perimeter enforcement
      if (p.alive && isInMilitaryBase(this.playerX, this.playerZ, 0) && this.wanted < 4 && this.milWarningCd <= 0) {
        this.milWarningCd = 18;
        this.crime(4, 'trespassing Fort Nova Military Base');
        this.ev.onToast('RESTRICTED MILITARY BASE — Fort Nova forces engaging!', 'warn');
      }
    } else {
      this.updateIndoorDynamics(dt);
      this.updateBoxingMatch(dt);
      this.syncIndoorLightsElevation();
    }
    updatePolice(this, dt);
    this.updatePoliceHelicopters(dt);
    for (const gr of this.grenadeList.slice()) {
      gr.update(dt, this);
      if (gr.done) { this.scene.remove(gr.mesh); this.grenadeList.splice(this.grenadeList.indexOf(gr), 1); }
    }
    for (const rk of this.rocketList.slice()) {
      rk.update(dt, this);
      if (rk.done) { this.scene.remove(rk.mesh); this.rocketList.splice(this.rocketList.indexOf(rk), 1); }
    }
    if (!isInInterior) this.updateHighwayCars(dt);
    this.allies = this.allies.filter((a) => this.peds.includes(a));
    this.updateWanted(dt);
    this.updateMissions(dt);
    this.handleSideQuestStep(
      this.sideQuests.onPlayerTick(
        p.x,
        p.z,
        p.vehicle ? Math.abs(p.vehicle.fwd) : 0,
        this.interior ? this.interior.room.kind : null,
      ),
    );
    this.updateSub(dt);
    this.updateFinder(dt);
    this.updateRoute(dt);
    this.updateCamera(dt, false);
    this.updateLightsAndAudio(dt);
    this.city.update(dt, this.time, this.camera.position.x, this.camera.position.z, this.camera.position.y, isInInterior, this.isSoftwareGl);
    if (this.onlineClient.connected) {
      this.pushOnlineState(false);
      this.onlineSync.update(dt, this.interior ? this.interior.room.kind : null, this.camera.position);
      if (this.onlineKillFeed.length > 0) {
        const cutoff = Date.now() - 10000;
        if (this.onlineKillFeed[0].at < cutoff) {
          this.onlineKillFeed = this.onlineKillFeed.filter((entry) => entry.at >= cutoff);
        }
      }
    }
    this.fx.update(dt, this.renderer.domElement.height, this.camera.fov);
    this.updateMarkers();
    this.mapT -= dt;
    if (this.mapT <= 0) {
      this.mapT = 1 / 12;
      if (this.minimap) this.mapR.drawMini(this.minimap, this);
      if (this.mapOpen && this.fullmap) this.mapR.drawFull(this.fullmap, this);
    }
    this.emitHud(false);
  }

  private updateNpcLife(dt: number) {
    this.npcPosMap.clear();
    for (const ped of this.peds) {
      if (!ped.dead && ped.lifeProfile && !ped.indoor) {
        this.npcPosMap.set(ped.id, { x: ped.x, z: ped.z });
      }
    }
    stepNpcLifeWorld(this.npcLife, dt, this.npcPosMap);
    this.npcLifePlanT -= dt;
    if (this.npcLifePlanT <= 0) {
      this.npcLifePlanT = 3.2;
      const outdoorIds = Array.from(this.npcPosMap.keys());
      if (outdoorIds.length >= 2) {
        const idx = Math.floor(Math.random() * outdoorIds.length);
        const id = outdoorIds[idx];
        // Attempt cooperative shared plan first; otherwise trigger an unrelated everyday life situation
        const plan = tryCreateSharedPlan(this.npcLife, id, this.npcPosMap, 120);
        if (!plan && Math.random() < 0.62) {
          triggerUnrelatedLifeSituation(this.npcLife, id);
        }
      }
    }
  }

  private updateGeminiNpcs(dt: number) {
    if (!this.geminiNpcsEnabled) return;
    const activeIds = new Set<number>();
    const candidates: GeminiNpcCandidate[] = [];
    for (const ped of this.peds) {
      if (ped.dead) continue;
      activeIds.add(ped.id);
      const d = Math.hypot(ped.x - this.player.x, ped.z - this.player.z);
      if (d <= 56) candidates.push(this.buildGeminiCandidate(ped));
    }
    this.geminiDirector.pruneStale(activeIds);
    if (this.geminiTalkPedId !== null && !activeIds.has(this.geminiTalkPedId)) {
      this.geminiTalkPedId = null;
    }

    const world = this.buildGeminiWorldContext();
    this.geminiDirector.step(
      dt,
      this.time,
      world,
      candidates,
      (decisions) => {
        let closestSpoken: { ped: Ped; dist: number; text: string; name: string } | null = null;
        for (const dec of decisions) {
          const ped = this.peds.find((q) => q.id === dec.id && !q.dead);
          if (!ped) continue;
          ped.geminiDecision = dec;
          if (dec.speech) {
            ped.freeCityLastHint = dec.speech;
            const d = Math.hypot(ped.x - this.player.x, ped.z - this.player.z);
            if (d < 26 && (!closestSpoken || d < closestSpoken.dist)) {
              const name = ped.lifeProfile?.fullName ?? (ped.freeCity ? FREE_CITY_LABELS[ped.freeCity.archetype] : 'Citizen');
              closestSpoken = { ped, dist: d, text: dec.speech, name };
            }
          }
        }
        if (closestSpoken && !this.sub && !this.subQ.length && this.geminiTalkPedId === null) {
          this.ambientSub = {
            pedId: closestSpoken.ped.id,
            who: `${closestSpoken.name} (Gemini AI)`,
            text: closestSpoken.text,
            kind: closestSpoken.ped.kind === 'soldier' || closestSpoken.ped.kind === 'swat' ? 'cop' : closestSpoken.ped.kind,
            remaining: 4.5,
            x: closestSpoken.ped.x,
            z: closestSpoken.ped.z,
          };
          closestSpoken.ped.speakingT = Math.max(2.8, closestSpoken.text.length * 0.055);
          if (this.voicesEnabled) {
            try {
              this.voices.speak(
                closestSpoken.ped.id,
                closestSpoken.ped.kind as VoiceKind,
                closestSpoken.text,
                closestSpoken.dist,
                false,
                Boolean(this.interior),
              );
            } catch {
              // Isolate voice engine
            }
          }
        }
        this.emitHud(true);
      },
      (msg) => {
        this.ev.onToast(msg, 'warn');
        this.emitHud(true);
      },
    );
  }

  private updateBankHeist(dt: number) {
    const h = this.banking.heist;
    const branch = BANK_BRANCHES.find((b) => b.id === h.branchId) ?? BANK_BRANCHES[0];
    const inBank = Boolean(this.interior && this.interior.room.kind === 'bank');
    let nearVault = false;
    if (inBank && this.interior?.room.vaultPos) {
      const vp = this.interior.room.vaultPos;
      nearVault = Math.hypot(this.player.x - vp.x, this.player.z - vp.z) < 5.5;
    } else if (branch) {
      nearVault = Math.hypot(this.player.x - branch.x, this.player.z - branch.z) < 9.0;
    }
    const distFromBank = inBank
      ? 0
      : Math.hypot(this.player.x - branch.x, this.player.z - branch.z);
    const res = stepBankHeist(this.banking, {
      dt,
      playerInBank: inBank,
      nearVault,
      distFromBank,
      wantedLevel: this.wanted,
      playerAlive: this.player.alive,
    });
    if (res.cashGainedNow > 0) {
      this.player.money += res.cashGainedNow;
      if (Math.random() < 0.22) this.audio.cash();
    }
    if (res.bumpWantedTo > this.wanted) {
      this.wanted = res.bumpWantedTo;
      this.lastSeen = this.time;
    }
    if (res.banner) {
      this.ev.onToast(res.banner, res.completed ? 'good' : res.failed ? 'warn' : 'info');
      if (res.completed) this.audio.missionPass();
    }
  }

  private updateRandomEvents(dt: number) {
    if (this.interior) {
      if (this.eventMarker) this.eventMarker.visible = false;
      return;
    }
    const mgr = this.randomEvents;
    if (mgr.active) {
      mgr.active.timeRemaining -= dt;
      const dist = Math.hypot(mgr.active.x - this.player.x, mgr.active.z - this.player.z);
      if (this.eventMarker) {
        this.eventMarker.visible = true;
        const gy = groundHeight(mgr.active.x, mgr.active.z);
        this.eventMarker.position.set(mgr.active.x, gy, mgr.active.z);
        const pulse = 1 + Math.sin(this.time * 4.5) * 0.14;
        this.eventMarker.children[1].scale.set(pulse, 1, pulse);
      }
      if (mgr.active.timeRemaining <= 0 || dist > 260) {
        mgr.active = null;
        mgr.cooldown = 18;
      }
    } else {
      if (this.eventMarker) this.eventMarker.visible = false;
      mgr.cooldown -= dt;
      if (mgr.cooldown <= 0 && this.player.alive && !this.banking.heist.active) {
        const ev = spawnRandomEventNear(mgr, this.player.x, this.player.z, this.hour);
        this.ev.onToast(`Random Event Nearby: ${ev.def.title} (Check gold ? on radar)`, 'info');
      }
    }
  }

  // =============================================================== time of day
  applyTime(dt: number) {
    this.hour = (this.hour + (dt * this.timeScale > 0 ? dt : 0) / this.dayLength) % 24;
    const h = this.hour;
    const a = ((h - 6) / 24) * Math.PI * 2;
    // Architectural sun trajectory with persistent lateral azimuth so facades always catch warm raking light & sculpted shadow sides
    const sunDir = this._sunDirTmp.set(Math.cos(a) * 0.88, Math.sin(a) * 0.80, 0.44).normalize();
    const elev = sunDir.y;
    const day = smooth(-0.08, 0.2, elev);
    this.night = 1 - smooth(-0.06, 0.16, elev);
    const dusk = Math.exp(-Math.pow(elev / 0.24, 2));
    const U = this.skyMat.uniforms;
    const top = this._colTop
      .setHex(0x050b1e)
      .lerp(this._colTmpA.setHex(0x1850a4), day)
      .lerp(this._colTmpB.setHex(0x283270), dusk * 0.50 * day);
    const hor = this._colHor
      .setHex(0x0d1732)
      .lerp(this._colTmpA.setHex(0xc6e2f8), day)
      .lerp(this._colTmpB.setHex(0xff8e4c), dusk * 0.65);
    U.top.value.copy(top); U.hor.value.copy(hor);
    U.sunDir.value.copy(sunDir);
    const sunC = this._colSun
      .setRGB(1.0, 0.94, 0.82)
      .lerp(this._colTmpA.setRGB(1.0, 0.54, 0.20), 1 - smooth(0, 0.54, elev));
    U.sunCol.value.copy(sunC).multiplyScalar(day);
    U.night.value = this.night;
    U.time.value = this.time;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(hor).lerp(top, 0.10).lerp(this._colTmpC.setHex(0xffcfa2), dusk * 0.18 * day);
    const camAlt = Math.max(0, this.camera.position.y);
    fog.near = this.interior ? 260 : Math.min(720, 175 + camAlt * 0.85);
    fog.far = this.interior ? 2800 : Math.min(8600, 4100 + Math.max(0, camAlt - 40) * 6.0);
    this.city.setAtmosphere(top, hor, sunDir, U.sunCol.value, fog.color, this.night, fog.near, fog.far);
    if (this.interior) {
      // Venue-aware architectural interior lighting with warm/cool contrast & real spatial mood (zero flat washout!)
      const fy = this.player.y;
      const rKind = this.interior.room.kind;
      const openBalcony = rKind === 'cathedral' || rKind === 'apartment';
      const isNightlife = rKind === 'nightclub' || rKind === 'arcade' || rKind === 'casino';
      const isWarmCozy =
        rKind === 'diner' || rKind === 'cafe' || rKind === 'house' || rKind === 'apartment' ||
        rKind === 'clothing' || rKind === 'shop' || rKind === 'barber' || rKind === 'fastfood' || rKind === 'liquor';
      const isArena = rKind === 'boxing' || rKind === 'garage' || rKind === 'gun';

      if (isNightlife) {
        this.hemi.color.setHex(0x6e58a8);
        this.hemi.groundColor.setHex(0x20182e);
        this.hemi.intensity = 0.30;
        this.sun.position.set(this.interior.room.cx + 18, fy + 32, this.interior.room.cz + 14);
        this.sun.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.sun.color.setHex(rKind === 'casino' ? 0xffd28a : 0xd8a8ff);
        this.sun.intensity = rKind === 'casino' ? 0.62 : 0.44;
        this.bounceLight.position.set(this.interior.room.cx - 24, fy + 14, this.interior.room.cz - 20);
        this.bounceLight.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.bounceLight.color.setHex(0x36c8f4);
        this.bounceLight.intensity = 0.28;
        this.rimLight.intensity = 0.20;
        const pulse = 0.78 + 0.22 * Math.sin(this.time * 2.6);
        this.neonLight.color.setHex(rKind === 'casino' ? 0xffb84a : 0xff3cb8);
        this.neonLight.position.set(this.interior.room.cx - 5.5, fy + 3.6, this.interior.room.cz - 3.5);
        this.neonLight.intensity = 2.4 * pulse;
        this.neonLight2.color.setHex(rKind === 'casino' ? 0xffe49c : 0x26e2ff);
        this.neonLight2.position.set(this.interior.room.cx + 5.5, fy + 3.6, this.interior.room.cz + 3.0);
        this.neonLight2.intensity = 2.1 * (1.56 - pulse);
        this.renderer.toneMappingExposure = 1.04;
        (this.scene as any).environmentIntensity = 0.22;
      } else if (isArena) {
        this.hemi.color.setHex(0xd4dce6);
        this.hemi.groundColor.setHex(0x3a322a);
        this.hemi.intensity = 0.38;
        this.sun.position.set(this.interior.room.cx + 14, fy + 36, this.interior.room.cz + 12);
        this.sun.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.sun.color.setHex(0xfff0d4);
        this.sun.intensity = 0.82;
        this.bounceLight.position.set(this.interior.room.cx - 24, fy + 14, this.interior.room.cz - 22);
        this.bounceLight.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.bounceLight.color.setHex(0x7ca2c8);
        this.bounceLight.intensity = 0.24;
        this.rimLight.intensity = 0.18;
        this.neonLight.intensity = 0;
        this.neonLight2.intensity = 0;
        this.renderer.toneMappingExposure = 1.00;
        (this.scene as any).environmentIntensity = 0.24;
      } else if (isWarmCozy) {
        // Cozy golden hospitality & residential lighting with crisp shadow contrast
        this.hemi.color.setHex(openBalcony ? 0xf6eedf : 0xffebd0);
        this.hemi.groundColor.setHex(0x523f30);
        this.hemi.intensity = openBalcony ? 0.54 : 0.44;
        this.sun.position.set(this.interior.room.cx + 34, fy + 40, this.interior.room.cz + 30);
        this.sun.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.sun.color.setHex(0xffe4ba);
        this.sun.intensity = openBalcony ? 0.76 : 0.68;
        this.bounceLight.position.set(this.interior.room.cx - 32, fy + 16, this.interior.room.cz - 24);
        this.bounceLight.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.bounceLight.color.setHex(0xc4daf2);
        this.bounceLight.intensity = 0.24;
        this.rimLight.intensity = 0.16;
        this.neonLight.intensity = 0;
        this.neonLight2.intensity = 0;
        this.renderer.toneMappingExposure = 1.00;
        (this.scene as any).environmentIntensity = 0.24;
      } else {
        // Crisp civic, medical, showroom, and cathedral architectural lighting
        this.hemi.color.setHex(0xedf4fc);
        this.hemi.groundColor.setHex(0x5e626a);
        this.hemi.intensity = openBalcony ? 0.58 : 0.50;
        this.sun.position.set(this.interior.room.cx + 42, fy + 48, this.interior.room.cz + 38);
        this.sun.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.sun.color.setHex(0xfff6e8);
        this.sun.intensity = openBalcony ? 0.78 : 0.66;
        this.bounceLight.position.set(this.interior.room.cx - 34, fy + 16, this.interior.room.cz - 24);
        this.bounceLight.target.position.set(this.interior.room.cx, fy, this.interior.room.cz);
        this.bounceLight.color.setHex(0xd2e4f8);
        this.bounceLight.intensity = 0.24;
        this.rimLight.intensity = 0.15;
        this.neonLight.intensity = 0;
        this.neonLight2.intensity = 0;
        this.renderer.toneMappingExposure = 1.00;
        (this.scene as any).environmentIntensity = 0.26;
      }
    } else {
      // High-contrast cinematic warm-key / cool-shadow outdoor lighting (zero per-frame heap allocations!)
      this.hemi.color
        .setHex(0x324c88)
        .lerp(this._colTmpA.setHex(0x82bef4), day)
        .lerp(this._colTmpB.setHex(0xffae78), dusk * 0.42);
      this.hemi.groundColor
        .setHex(0x1a202e)
        .lerp(this._colTmpA.setHex(0x4a3d30), day);
      this.hemi.intensity = 0.38 + day * 0.32 + dusk * 0.09;
      const useSun = elev > 0.02;
      const dir = useSun ? sunDir : this._negSunDirTmp.copy(sunDir).negate();
      // Forward-biased, texel-snapped shadow frustum so crisp shadows cover the full forward view with zero shimmer!
      const span = this.rtxEnabled ? 58 : 74;
      const shadowRes = Math.max(1024, this.sun.shadow.mapSize.x || 2048);
      const texelWorld = (span * 2) / shadowRes;
      const fwdLen = Math.hypot(this.camDir.x, this.camDir.z) || 1;
      const focusX = this.camX + (this.camDir.x / fwdLen) * (span * 0.44);
      const focusZ = this.camZ + (this.camDir.z / fwdLen) * (span * 0.44);
      const snapX = Math.round(focusX / texelWorld) * texelWorld;
      const snapZ = Math.round(focusZ / texelWorld) * texelWorld;
      this.sun.position.set(snapX + dir.x * 220, dir.y * 220 + 24, snapZ + dir.z * 220);
      this.sun.target.position.set(snapX, 0, snapZ);
      this.sun.target.updateMatrixWorld();
      if (useSun) this.sun.color.copy(sunC);
      else this.sun.color.setHex(0x9ec4ff);
      this.sun.intensity = useSun
        ? day * (this.rtxEnabled ? 3.55 : 3.25) * (0.62 + 0.38 * smooth(0, 0.34, elev))
        : this.night * (this.rtxEnabled ? 0.92 : 0.70);
      if (this.rtxShadowTight !== this.rtxEnabled) {
        this.rtxShadowTight = this.rtxEnabled;
        const sc = this.sun.shadow.camera;
        sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span;
        sc.near = 28; sc.far = 420;
        sc.updateProjectionMatrix();
        this.sun.shadow.bias = this.rtxEnabled ? -0.00012 : -0.00028;
        this.sun.shadow.normalBias = this.rtxEnabled ? 0.015 : 0.030;
        this.sun.shadow.radius = this.rtxEnabled ? 1.75 : 2.2;
      }
      // Dynamic HDR PMREM environment selection (Day / Golden-Hour Sunset / Night / Flat)
      const targetEnv = !this.rtxEnabled
        ? this.rtxEnvs.flat
        : dusk > 0.30 && this.night < 0.72
          ? this.rtxEnvs.sunset
          : this.night > 0.45
            ? this.rtxEnvs.night
            : this.rtxEnvs.day;
      if (this.scene.environment !== targetEnv) {
        this.scene.environment = targetEnv;
      }
      // Cool azure sky fill on shaded facades (preserves strong 3D key-to-fill shadow modeling!)
      const cx = snapX, cz = snapZ;
      this.bounceLight.position.set(cx - dir.x * 165, 52, cz - dir.z * 165);
      this.bounceLight.target.position.set(cx, 0, cz);
      this.bounceLight.color.setHex(0x64a2e6).lerp(this._colTmpA.setHex(0xf4a270), dusk * 0.56);
      this.bounceLight.intensity = this.rtxEnabled ? (0.24 + day * 0.16 + dusk * 0.18) : (0.18 + day * 0.14);
      // Warm golden edge-rim light separating silhouettes from the sky & background
      this.rimLight.position.set(cx - dir.z * 130, 88, cz + dir.x * 130);
      this.rimLight.target.position.set(cx, 0, cz);
      this.rimLight.color.setHex(0xffe4be).lerp(this._colTmpA.setHex(0x7cb8f4), this.night * 0.85);
      this.rimLight.intensity = this.rtxEnabled ? (0.36 + dusk * 0.30 + this.night * 0.22) : 0.22;
      if (this.rtxEnabled) {
        const neonPhase = (Math.sin(this.time * 0.35 + this.player.x * 0.018) + 1) * 0.5;
        const sx = Math.cos(this.camYaw), sz = -Math.sin(this.camYaw);
        this.neonLight.color.setHex(0xf05c9a).lerp(this._colTmpA.setHex(0xf29658), dusk * 0.65 + neonPhase * 0.25);
        this.neonLight.position.set(this.player.x + sx * 17, this.player.y + 9.5, this.player.z + sz * 17);
        this.neonLight.intensity = this.night * 2.4 + dusk * 0.35;
        this.neonLight2.color.setHex(0x3cc8e8).lerp(this._colTmpA.setHex(0xf2ba74), dusk * 0.55 + (1 - neonPhase) * 0.25);
        this.neonLight2.position.set(this.player.x - sx * 17, this.player.y + 9.5, this.player.z - sz * 17);
        this.neonLight2.intensity = this.night * 2.1 + dusk * 0.30;
      } else {
        this.neonLight.intensity = 0;
        this.neonLight2.intensity = 0;
      }
      this.renderer.toneMappingExposure = lerp(this.rtxEnabled ? 1.04 : 1.02, this.rtxEnabled ? 1.12 : 1.08, day);
      (this.scene as any).environmentIntensity = this.rtxEnabled
        ? (0.50 + day * 0.28 + dusk * 0.20 + this.night * 0.24)
        : (0.30 + day * 0.20);
    }
    this.city.setNight(this.night);
    headMat.emissiveIntensity = 0.2 + this.night * 2.2;
    tailDim.emissiveIntensity = 0.18 + this.night * 0.95;
    beamMaterial.opacity = this.night * 0.28;
    this.sky.position.set(this.camera.position.x, Math.max(0, this.camera.position.y * 0.65), this.camera.position.z);
  }
  get clockString() {
    const hh = Math.floor(this.hour), mm = Math.floor((this.hour - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  // =============================================================== player: on foot
  cycleWeapon(dir: number) {
    const p = this.player;
    const owned = WEAPON_ORDER.filter((w) => p.owned.has(w));
    const i = owned.indexOf(p.weapon);
    this.selectWeapon(owned[(i + dir + owned.length) % owned.length]);
  }
  selectWeapon(w: WeaponId) {
    const p = this.player;
    if (!p.owned.has(w)) return;
    if (isMeleeWeapon(w)) this.scope = false;
    p.weapon = w;
    setWeapon(p.rig, w === 'fists' ? null : (w as GunKind));
  }

  updateOnFoot(dt: number) {
    const p = this.player;
    const k = this.input;
    // weapon keys (1-9, 0, -, =, Q/Z cycle)
    const slotCodes = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
    slotCodes.forEach((code, i) => { if (k.pressed.has(code) && WEAPON_ORDER[i]) this.selectWeapon(WEAPON_ORDER[i]); });
    if (k.pressed.has('KeyQ')) {
      if (this.scope) {
        this.scopeZoom = this.scopeZoom === 4 ? 8 : 4;
        this.audio.beep(this.scopeZoom === 8 ? 1020 : 760, 0.05);
      } else {
        this.cycleWeapon(1);
      }
    }
    if (k.pressed.has('KeyZ')) this.cycleWeapon(-1);
    const meleeW = isMeleeWeapon(p.weapon);
    if (this.scope && (meleeW || !!p.vehicle)) this.scope = false;
    const aiming = (k.aim || this.touch.aim || this.playerFiring || this.scope) && !meleeW;

    // Realistic scope breath-hold stamina & gentle figure-8 breathing sway
    const holdBreathInput = this.scope && (k.keys.has('ShiftLeft') || k.keys.has('ShiftRight'));
    if (holdBreathInput && this.scopeBreath > 0.04) {
      this.scopeHoldingBreath = true;
      this.scopeBreath = Math.max(0, this.scopeBreath - dt * 0.24);
    } else {
      this.scopeHoldingBreath = false;
      this.scopeBreath = Math.min(1, this.scopeBreath + dt * 0.18);
    }

    // camera look
    this.lookInput(dt);
    const ix = clamp(((k.keys.has('KeyD') ? 1 : 0) - (k.keys.has('KeyA') ? 1 : 0)) + this.touch.moveX, -1, 1);
    const iz = clamp(((k.keys.has('KeyW') ? 1 : 0) - (k.keys.has('KeyS') ? 1 : 0)) + this.touch.moveY, -1, 1);
    const sY = Math.sin(this.camYaw), cY = Math.cos(this.camYaw);
    let mx = sY * iz - cY * ix, mz = cY * iz + sY * ix;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }

    const sprint = !this.scope && (k.keys.has('ShiftLeft') || k.keys.has('ShiftRight') || this.touch.sprint);
    const crouch = k.keys.has('ControlLeft') || k.keys.has('KeyC') || this.touch.crouch;
    const crouchPressed = k.pressed.has('ControlLeft') || k.pressed.has('KeyC');
    const gh = this.groundAt(p.x, p.z, p.y);
    const sandF = this.interior ? 0 : sandFactorAt(p.x, p.z, p.y);
    const wasSliding = p.move.slideT > 0;

    p.move.vx = p.vx; p.move.vy = p.vy; p.move.vz = p.vz; p.move.y = p.y; p.move.onGround = p.onGround;
    const mRes = stepMovementState(p.move, {
      wishX: ml > 0.05 ? mx : 0,
      wishZ: ml > 0.05 ? mz : 0,
      sprint,
      crouch,
      crouchPressed,
      jumpPressed: k.pressed.has('Space'),
      jumpHeld: k.keys.has('Space'),
      aiming,
      scoping: this.scope,
      groundY: gh,
      sandFactor: sandF,
    }, dt);
    const boostMult = this.speedBoostT > 0 ? 1.18 : 1.0;
    p.vx = p.move.vx * boostMult; p.vy = p.move.vy; p.vz = p.move.vz * boostMult; p.y = p.move.y; p.onGround = p.move.onGround;

    // Skydiving Freefall & Ram-Air Parachute Gliding (triggered when leaping off 750ft Cathedral broken fence or any tall rooftop!)
    const skyRes = stepSkydiving(this.skydive, {
      x: p.x,
      y: p.y,
      z: p.z,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      yaw: p.yaw,
      camYaw: this.camYaw,
      groundY: gh,
      onGround: p.onGround,
      forwardIn: iz,
      strafeIn: ix,
      deployPressed: k.pressed.has('Space') || k.pressed.has('KeyE'),
      cutPressed: k.pressed.has('KeyF'),
      inInterior: Boolean(this.interior),
    }, dt);
    if (skyRes.active) {
      p.vx = skyRes.vx; p.vy = skyRes.vy; p.vz = skyRes.vz;
      p.y = skyRes.y; p.yaw = skyRes.yaw; p.onGround = skyRes.onGround;
      p.move.vx = p.vx; p.move.vy = p.vy; p.move.vz = p.vz; p.move.y = p.y; p.move.onGround = p.onGround;
      if (skyRes.justEnteredFreefall) {
        this.ev.onToast(
          this.skydive.hasParachute
            ? 'FREEFALL! Press SPACE or E to deploy your parachute!'
            : 'FREEFALL! Grab a parachute from the rooftop closet next time!',
          this.skydive.hasParachute ? 'info' : 'warn',
        );
      }
      if (skyRes.justDeployed) {
        this.audio.slide();
        this.shake(0.18);
        this.ev.onToast('Parachute Deployed! W/S Dive & Flare · A/D Steer to any rooftop or beach', 'good');
      }
      if (skyRes.justLanded) {
        if (skyRes.fallDamage > 0) {
          this.hurtPlayer(skyRes.fallDamage, 'impact');
        } else if (skyRes.landedSoft) {
          this.audio.footstep('pavement');
          this.ev.onToast('Smooth parachute touchdown!', 'good');
        }
      }
    }
    if (this.parachuteGroup) {
      const showCanopy = !this.interior && !p.vehicle && this.skydive.phase === 'gliding';
      this.parachuteGroup.visible = showCanopy;
      if (showCanopy) {
        const s = 1 - this.skydive.deployT * 0.45;
        this.parachuteGroup.scale.set(s, s, s);
        this.parachuteGroup.position.set(p.x, p.y, p.z);
        this.parachuteGroup.rotation.set(this.skydive.canopyTiltX, p.yaw, this.skydive.canopyTiltZ);
      }
    }

    const stepSurface: 'wood' | 'sand' | 'pavement' = this.interior ? 'wood' : sandF > 0.1 ? 'sand' : 'pavement';
    if (!wasSliding && mRes.sliding) this.audio.slide();
    if (mRes.landed) this.audio.footstep(stepSurface);

    const horizSp = Math.hypot(p.vx, p.vz);
    if (p.onGround && horizSp > 0.9 && !mRes.sliding) {
      p.stepT -= dt * (horizSp / 4.2);
      if (p.stepT <= 0) {
        p.stepT = 0.42;
        this.audio.footstep(stepSurface);
      }
    }
    const sandFoot = applySandFootPhysics(horizSp, sandF);
    if (p.onGround && (sandFoot.puffRate > 0.5 || (mRes.sliding && sandF > 0.1))) {
      p.sandPuffT -= dt;
      if (p.sandPuffT <= 0) {
        p.sandPuffT = mRes.sliding ? 0.05 : 0.14;
        this.fx.sandSpray(p.x, p.y, p.z, -p.vx * 0.25, -p.vz * 0.25, mRes.sliding ? 1.0 : 0.48);
      }
    }

    // Apply moving indoor escalator conveyance smoothly!
    let escVx = 0, escVz = 0;
    if (this.interior) {
      const esc = sampleEscalatorConveyance(this.interior.room.elevation, p.x, p.z, p.y);
      if (esc.onEscalator) {
        escVx = esc.vx;
        escVz = esc.vz;
      }
    }

    p.x += (p.vx + escVx) * dt; p.z += (p.vz + escVz) * dt;
    this.world.resolve(p.x, p.z, 0.4, p.y, _po);
    if (_po.hit) { p.x = _po.x; p.z = _po.z; }
    // vehicles block the player
    for (const v of this.vehicles) {
      const dx = p.x - v.x, dz = p.z - v.z;
      const maxR = v.spec.isAircraft ? 64 : 20;
      if (dx * dx + dz * dz > maxR) continue;
      if (v.spec.isAircraft && Math.abs(p.y - v.y) > 4) continue;
      const c = v.circles();
      for (let i = 0; i < c.length; i += 3) {
        const ox = p.x - c[i], oz = p.z - c[i + 1];
        const rr = c[i + 2] + 0.4;
        const d2 = ox * ox + oz * oz;
        if (d2 < rr * rr && p.y < v.y + 1.5) {
          const d = Math.sqrt(d2) || 0.01;
          p.x += (ox / d) * (rr - d); p.z += (oz / d) * (rr - d);
          const sp2 = v.speed;
          if (sp2 > 3 && v.mode !== 'wreck' && this.time - this.lastVehHit > 0.7) {
            this.lastVehHit = this.time;
            this.hurtPlayer(Math.min(60, sp2 * 2.2), 'vehicle');
            p.vx = v.vx * 0.6; p.vz = v.vz * 0.6; p.vy = 3.5; p.onGround = false;
            this.audio.hit(1);
            if (v.mode === 'player') this.crime(1, 'hitrun');
          }
        }
      }
    }
    // facing
    const prevYaw = this.prevPlayerYaw;
    const moving = horizSp > 0.4;
    if (aiming) p.yaw = dampAngle(p.yaw, this.camYaw, 16, dt);
    else if (moving) p.yaw = dampAngle(p.yaw, Math.atan2(p.vx, p.vz), 12, dt);
    let dyaw = p.yaw - prevYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const turnRate = clamp(dyaw / Math.max(dt, 0.008), -5, 5);
    this.prevPlayerYaw = p.yaw;

    // fire (supports mouse and mobile fire button)
    p.fireT -= dt;
    this.recoilT = Math.max(0, this.recoilT - dt * 5.2);
    if (p.comboResetT > 0) {
      p.comboResetT = Math.max(0, p.comboResetT - dt);
      if (p.comboResetT === 0) p.comboIdx = 0;
    }
    if (p.guardT > 0) p.guardT = Math.max(0, p.guardT - dt);
    if (p.punchT > 0) {
      p.punchT += dt / Math.max(0.18, p.punchDur);
      if (p.punchT >= 1) p.punchT = 0;
    }
    const firingNow = k.fire || this.touch.fire;
    if (firingNow && p.fireT <= 0 && this.input.locked !== undefined) {
      const w = WEAPONS[p.weapon];
      if (meleeW) playerMelee(this);
      else if (w.auto || !this.fireHeld) playerFire(this);
    }
    this.fireHeld = firingNow;
    // animate
    p.rig.root.position.set(p.x, p.y - sandFoot.sinkY, p.z);
    p.rig.root.rotation.set(0, p.yaw, 0);
    p.rig.root.visible = !this.scope;
    const fistGuard = p.weapon === 'fists' ? clamp(Math.max(aiming ? 1 : 0, p.guardT * 0.55), 0, 1) : 0;
    animateHuman(p.rig, dt, {
      mode: 'stand',
      speed: horizSp,
      aim: aiming ? 1 : 0,
      aimPitch: clamp(-this.camPitch * 0.92 + 0.15, -0.55, 1.42),
      punch: p.punchT,
      punchMove: p.punchMove,
      boxingGuard: fistGuard,
      crouch: p.move.crouching,
      slide: mRes.sliding,
      airborne: !p.onGround,
      recoil: this.recoilT,
      turnRate,
      flinch: p.hurtT > 0.25 ? Math.min(1, p.hurtT) : 0,
      isPlayer: true,
    });
  }
  fireHeld = false;
  lastVehHit = -10;
  lockFailed = false;

  lookInput(dt: number) {
    const k = this.input;
    const zoomScale = this.scope ? (this.scopeZoom >= 8 ? 0.20 : 0.36) : 1;
    const sens = 0.0044 * zoomScale;
    if (this.touch.lookDx || this.touch.lookDy) {
      this.camYaw -= this.touch.lookDx * sens * 1.15;
      this.camPitch = clampCamPitch(this.camPitch + this.touch.lookDy * sens * 1.0);
      this.lastMouse = this.time;
      this.touch.lookDx = 0;
      this.touch.lookDy = 0;
    }
    if (k.locked && !this.mobileMode) {
      this.camYaw -= k.dx * sens;
      this.camPitch = clampCamPitch(this.camPitch + k.dy * sens);
      if (k.dx || k.dy) this.lastMouse = this.time;
    } else if (this.state === 'playing' && this.lockFailed && !this.mobileMode) {
      // fallback: edge steering when pointer lock is unavailable
      const W = window.innerWidth, H = window.innerHeight;
      const ox = (k.mx - W / 2) / (W / 2), oy = (k.my - H / 2) / (H / 2);
      if (Math.abs(ox) > 0.35) { this.camYaw -= Math.sign(ox) * (Math.abs(ox) - 0.35) * 3 * dt; this.lastMouse = this.time; }
      if (Math.abs(oy) > 0.4) { this.camPitch = clampCamPitch(this.camPitch + Math.sign(oy) * (Math.abs(oy) - 0.4) * 1.9 * dt); this.lastMouse = this.time; }
    }
    k.dx = 0; k.dy = 0;
    const ar = 1.9 * dt;
    if (k.keys.has('ArrowLeft')) { this.camYaw += ar; this.lastMouse = this.time; }
    if (k.keys.has('ArrowRight')) { this.camYaw -= ar; this.lastMouse = this.time; }
    if (!this.player.vehicle?.spec.isAircraft) {
      if (k.keys.has('ArrowUp')) { this.camPitch = clampCamPitch(this.camPitch - ar * 0.85); this.lastMouse = this.time; }
      if (k.keys.has('ArrowDown')) { this.camPitch = clampCamPitch(this.camPitch + ar * 0.85); this.lastMouse = this.time; }
    }
  }

  syncDeadPlayer() { /* body handled as a ragdoll ped */ }

  // =============================================================== player: vehicles & world interactions
  interact(preferBankOrEvent = false) {
    const p = this.player;
    if (!p.alive) return;
    if (this.activeTransitRide) {
      this.disembarkTransit();
      return;
    }
    if (p.vehicle) {
      // Allow resolving nearby random world event with E even while cruising slowly
      if (preferBankOrEvent && this.randomEvents.active) {
        const dEv = Math.hypot(this.randomEvents.active.x - p.x, this.randomEvents.active.z - p.z);
        if (dEv < 12) {
          const res = resolveActiveRandomEvent(this.randomEvents);
          if (res) {
            p.money += res.rewardCash;
            this.audio.cash();
            this.ev.onToast(`${res.title}: ${res.resolutionText} (+$${res.rewardCash})`, 'good');
            this.emitHud(true);
            return;
          }
        }
      }
      this.exitVehicle();
      return;
    }
    if (this.interior) {
      const room = this.interior.room;
      if (room.kind === 'bank') {
        const nearTeller = room.tellerPos ? Math.hypot(p.x - room.tellerPos.x, p.z - room.tellerPos.z) < 5.5 : false;
        const nearAtm = Math.hypot(p.x - (room.cx - 8.2), p.z - (room.cz + 4.4)) < 3.6;
        if (nearTeller || nearAtm || preferBankOrEvent) {
          const nearBranch = findNearestBankOrAtm(this.interior.back.x, this.interior.back.z, 26);
          const bId = nearBranch?.branch?.id ?? BANK_BRANCHES[0].id;
          const bName = nearBranch?.branch?.name ?? this.interior.name;
          this.openBankModal('bank', bId, bName);
          return;
        }
      }
      if (room.kind === 'casino' && preferBankOrEvent) {
        const wager = 250;
        if (p.money < wager) {
          this.ev.onToast('Need $250 cash to play High-Stakes Casino Tables!', 'warn');
        } else {
          p.money -= wager;
          const roll = Math.random();
          if (roll > 0.88) {
            const win = 1800;
            p.money += win;
            this.audio.missionPass();
            this.ev.onToast(`ROYAL JACKPOT! You hit 00 on Roulette (+$${win.toLocaleString()})`, 'good');
          } else if (roll > 0.44) {
            const win = 600;
            p.money += win;
            this.audio.cash();
            this.ev.onToast(`BLACKJACK WIN! Dealer busts (+$${win.toLocaleString()})`, 'good');
          } else {
            this.audio.beep(220, 0.12);
            this.ev.onToast('House wins this hand (-$250). Press E to spin again!', 'info');
          }
          this.emitHud(true);
        }
        return;
      }
      if (room.kind === 'dealership' && preferBankOrEvent) {
        const price = 2500;
        const paid = p.money >= price;
        if (paid) p.money -= price;
        const back = { ...this.interior.back };
        this.exitInterior();
        const fx = Math.sin(back.yaw), fz = Math.cos(back.yaw);
        const car = doSpawnVehicle(
          this,
          'sports',
          back.x + fx * 6.5,
          back.z + fz * 6.5,
          back.yaw + Math.PI / 2,
          { mode: 'idle', paint: paid ? 0xd97706 : 0x2563eb, allowHeroSite: true },
        );
        this.audio.cash();
        this.ev.onToast(
          paid
            ? `Purchased ${car.spec.name} (-$2,500) — parked right outside the showroom!`
            : `Complimentary VIP Test-Drive: ${car.spec.name} waiting right outside!`,
          'good',
        );
        this.emitHud(true);
        return;
      }
      // Always check Exit Doors FIRST so pressing E or F near any entrance/exit cleanly leaves the building!
      if (this.insideT > 0.55) {
        const exitRad = room.kind === 'cathedral' ? 4.2 : 3.2;
        for (const ex of room.exits) {
          if (Math.hypot(p.x - ex.x, p.z - ex.z) < exitRad && Math.abs(p.y - ex.y) < 1.8) {
            this.exitInterior();
            return;
          }
        }
      }
      // Elevator uses dedicated Y keybind (never hijacks E for shops/services or G for scope)
      // Boxing Ring Bout Trigger when standing on or beside the Championship Boxing Ring!
      if (room.boxingRing && Math.hypot(p.x - room.boxingRing.cx, p.z - room.boxingRing.cz) < 5.2) {
        if (this.isBoxingMatchActive()) {
          this.stopBoxingMatch('Stepped out of the boxing ring.');
        } else {
          this.openBoxingModal();
        }
        return;
      }
      // City Services, Clothing Boutiques, Restaurants, Nightclubs, Boxing Pro Shop, Barber, Arcade, Liquor & Cathedral Mall Shops
      if (preferBankOrEvent) {
        if (room.kind === 'cathedral') {
          const flNum = Math.max(1, Math.min(room.totalFloors, Math.round((p.y - room.elevation.baseY) / Math.max(1, room.floorHeight)) + 1));
          const mallKind: ServiceShopKind = flNum <= 6 ? 'clothing' : flNum === 7 ? 'diner' : flNum === 8 ? 'shop' : 'apartment';
          this.openServiceShop(mallKind, `${this.interior.name} · ${room.floorLabels?.[flNum - 1] ?? `Floor ${flNum}`}`);
          return;
        }
        const svcCat = getServiceCatalogForVenue(room.kind, this.interior.name);
        if (svcCat) {
          this.openServiceShop(svcCat.kind, this.interior.name);
          return;
        }
      }
      if (room.kind === 'gun' && Math.hypot(p.x - (room.cx - 4.8), p.z - (room.cz + 1.0)) < 5.5 && p.y < 1.6) {
        this.openServiceShop('gun', this.interior.name);
        return;
      }
      for (const pp of this.peds) {
        if (pp.indoor && pp.kind === 'civ' && Math.hypot(pp.x - p.x, pp.z - p.z) < 2.2 && Math.abs(pp.y - p.y) < 1.2) {
          const svcCat = getServiceCatalog(room.kind);
          if (svcCat && (pp.indoorRole === 'clerk' || pp.indoorRole === 'server' || pp.indoorRole === 'doctor' || pp.indoorRole === 'nurse')) {
            this.openServiceShop(svcCat.kind, this.interior.name);
            return;
          }
          if (pp.indoorRole === 'clerk' || pp.indoorRole === 'server') {
            this.ev.onToast('Welcome in! Press E for services or F at any EXIT sign to leave', 'info');
          } else {
            this.ev.onToast('Excusing yourself past a customer — press F at any EXIT sign to leave', 'info');
          }
          return;
        }
      }
      return;
    }
    // 0. Rooftop Utility Closet Parachute Pickup (750ft Cathedral & Apartment Rooftops!)
    const closet = this.findNearestParachuteCloset();
    if (closet) {
      const res = equipParachuteFromCloset(this.skydive);
      this.audio.beep(780, 0.12);
      this.ev.onToast(res.message, 'good');
      this.emitHud(true);
      return;
    }
    // 1. Active Random World Event interaction
    if (this.randomEvents.active) {
      const dEv = Math.hypot(this.randomEvents.active.x - p.x, this.randomEvents.active.z - p.z);
      if (dEv < 10.5) {
        const res = resolveActiveRandomEvent(this.randomEvents);
        if (res) {
          p.money += res.rewardCash;
          this.audio.cash();
          this.ev.onToast(`${res.title}: ${res.resolutionText} (+$${res.rewardCash})`, 'good');
          this.emitHud(true);
          return;
        }
      }
    }
    // 2. Sidewalk NovaBank ATM or quick bank access via E
    const nearBankAtm = findNearestBankOrAtm(p.x, p.z, preferBankOrEvent ? 10 : 4.5);
    if (nearBankAtm && (nearBankAtm.kind === 'atm' || preferBankOrEvent)) {
      this.openBankModal(nearBankAtm.kind, nearBankAtm.id, nearBankAtm.name);
      return;
    }
    // 2b. Public Transit Hubs (Green-Dome Bus HQ, Bus Stops, SkyTrain Stations, Airport Flights, Tour Boat Piers)
    if (preferBankOrEvent) {
      const hub = nearestTransitHub(p.x, p.z, 34);
      if (hub) {
        this.openTransitModal(hub.mode, hub.name, hub.id);
        return;
      }
    }
    const dn = this.doorNear();
    if (dn) { this.enterInterior(dn.door); return; }
    for (const a of this.allies) {
      if (!a.recruited && !a.dead && Math.hypot(a.x - p.x, a.z - p.z) < 2.8) { this.recruitAlly(a); return; }
    }
    // shop
    const gs = this.city.places.gunshop;
    if (gs && Math.hypot(p.x - gs.x, p.z - gs.z) < 3.5) { this.shop(); return; }
    let best: Vehicle | null = null, bd = 3.2;
    for (const v of this.vehicles) {
      if (v.mode === 'wreck') continue;
      if (v.spec.isAircraft) {
        const d = Math.hypot(p.x - v.x, p.z - v.z);
        const reach = v.type === 'jumbo_jet' ? 16.5 : 7.2;
        if (d < reach && d < bd + reach) { bd = d; best = v; }
        continue;
      }
      const c = v.circles();
      for (let i = 0; i < c.length; i += 3) {
        const d = Math.hypot(p.x - c[i], p.z - c[i + 1]) - c[i + 2];
        if (d < bd) { bd = d; best = v; }
      }
    }
    if (best) this.enterVehicle(best);
  }
  shop() {
    const p = this.player;
    const need = WEAPON_SHOP_ORDER.filter((w) => !p.owned.has(w));
    if (need.length) {
      const w = need[0];
      const def = WEAPONS[w];
      const price = ('price' in def ? def.price : 1500) ?? 1500;
      if (p.money >= price) {
        p.money -= price; p.owned.add(w);
        if (!isMeleeWeapon(w)) p.ammo[w] = Math.max(p.ammo[w], Math.ceil(def.ammo * 0.6));
        this.selectWeapon(w);
        this.audio.cash();
        this.ev.onToast(`Bought ${def.name} (-$${price})`, 'good');
      } else this.ev.onToast(`${def.name} costs $${price}`, 'warn');
    } else {
      const cost = 300;
      if (p.money >= cost) {
        p.money -= cost;
        for (const w of WEAPON_ORDER) if (!isMeleeWeapon(w)) p.ammo[w] = WEAPONS[w].ammo;
        p.owned.add('grenade');
        this.audio.cash();
        this.ev.onToast('All ammo, rockets & grenades refilled (-$300)', 'good');
      } else this.ev.onToast('Not enough cash for ammo', 'warn');
    }
  }
  enterVehicle(v: Vehicle) {
    const p = this.player;
    // carjack
    if (v.hasDriver) {
      const kind = v.driverKind;
      const rx = -v.fz, rz = v.fx;
      const x = v.x - rx * (v.spec.W / 2 + 0.9), z = v.z - rz * (v.spec.W / 2 + 0.9);
      v.removeDriverBust();
      if (kind === 'cop') {
        const rng = new Rng(v.id);
        const d = new Ped('cop', civilianLook(rng));
        d.place(x, z); d.hostile = true; d.aggro = true; d.arm('pistol'); d.hp = d.maxHp = 55;
        this.addPed(d);
        this.crime(3, 'carjack-cop');
      } else {
        const rng = new Rng(v.id + 11);
        const d = new Ped('civ', civilianLook(rng));
        d.place(x, z);
        d.handsUp = 1.4;
        d.yaw = Math.atan2(p.x - x, p.z - z);
        this.addPed(d);
        if (Math.random() < 0.5) this.crime(1, 'carjack');
      }
      this.audio.horn(true);
    }
    if (v.type === 'police' && this.wanted < 2) this.crime(2, 'stole-police');
    this.scope = false;
    p.vehicle = v;
    v.mode = 'player';
    if (v.type === 'sports') upgradeVehicleToGlb(v.model, v.type, this.hdGlbMode, true);
    v.ai.finished = false;
    v.ai.route = null;
    v.siren = false;
    // attach rig
    const rig = p.rig;
    this.scene.remove(rig.root);
    v.model.tiltGroup.add(rig.root);
    rig.root.position.set(v.spec.seat[0], v.spec.seat[1], v.spec.seat[2]);
    rig.root.rotation.set(0, 0, 0);
    rig.root.visible = true;
    setWeapon(rig, null);
    v.triggerDoorAnim(1);
    triggerActionSubAnim(rig.motionState, 'enter_vehicle', 1, 1.0);
    this.audio.door();
    this.camDist = v.spec.isAircraft ? 15 + v.spec.L * 0.45 : 6 + v.spec.L * 0.35;
    if (v.spec.isAircraft) {
      this.ev.onToast(`${v.spec.name}: W/S Throttle · A/D Roll · Space/↓ Climb · ↑ Dive · Q/E Rudder`, 'info');
    }
    if (this.radioStation) this.audio.setStation(this.radioStation);
    else this.audio.setStation(0);
  }
  detachRig(v: Vehicle) {
    const rig = this.player.rig;
    v.model.tiltGroup.remove(rig.root);
    this.scene.add(rig.root);
    rig.root.visible = true;
    if (this.player.weapon !== 'fists') setWeapon(rig, this.player.weapon as GunKind);
  }
  exitVehicle() {
    const p = this.player;
    const v = p.vehicle;
    if (!v) return;
    this.detachRig(v);
    const left = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const sides = [1, -1];
    let placed = false;
    let exitSide = 1;
    for (const s of sides) {
      const x = v.x + left[0] * s * (v.spec.W / 2 + 0.9), z = v.z + left[1] * s * (v.spec.W / 2 + 0.9);
      if (!this.world.solidAt(x, 0.5, z)) { p.x = x; p.z = z; placed = true; exitSide = s; break; }
    }
    if (!placed) { p.x = v.x + v.fx * 3; p.z = v.z + v.fz * 3; }
    p.y = groundHeight(p.x, p.z, v.y);
    if (v.y > 2) p.y = Math.max(p.y, v.y);
    p.vx = v.vx * 0.5; p.vz = v.vz * 0.5; p.vy = 0;
    p.yaw = v.yaw;
    p.vehicle = null;
    v.mode = 'idle';
    if (v.type === 'sports' && v.tag !== 'spawn-ferrari') upgradeVehicleToGlb(v.model, v.type, this.hdGlbMode, false);
    v.throttle = 0; v.brake = 0.6;
    v.triggerDoorAnim(exitSide);
    triggerActionSubAnim(p.rig.motionState, 'exit_vehicle', exitSide, 1.0);
    if (v.speed > 8) this.hurtPlayer((v.speed - 7) * 1.2, 'jump');
    this.audio.door();
    this.audio.setEngine(false, 0, 0);
    this.audio.setStation(0);
    this.camDist = this.cameraSettings.followDist;
  }

  updateDriving(dt: number) {
    const p = this.player;
    const v = p.vehicle!;
    const k = this.input;
    this.lookInput(dt);

    if (v.spec.isAircraft) {
      // 6-DOF Aircraft Flight Controls (keyboard + mobile touch)
      const thrUp = k.keys.has('KeyW') || this.touch.throttle > 0;
      const thrDn = k.keys.has('KeyS') || this.touch.throttle < 0;
      v.throttleDelta = (thrUp ? 1 : 0) - (thrDn ? 1 : 0);
      const pitchUp = k.keys.has('ArrowDown') || k.keys.has('KeyK') || k.keys.has('Space') || this.touch.pitch > 0 || this.touch.moveY < -0.35;
      const pitchDn = k.keys.has('ArrowUp') || k.keys.has('KeyI') || this.touch.pitch < 0 || this.touch.moveY > 0.35;
      v.pitchIn = (pitchUp ? 1 : 0) - (pitchDn ? 1 : 0);
      const rollTarget = clamp(((k.keys.has('KeyA') ? 1 : 0) - (k.keys.has('KeyD') ? 1 : 0)) - this.touch.moveX, -1, 1);
      v.rollIn += (rollTarget - v.rollIn) * (1 - Math.exp(-8 * dt));
      v.yawIn = (k.keys.has('KeyQ') ? 1 : 0) - (k.keys.has('KeyE') ? 1 : 0);
      v.hand = k.keys.has('ShiftLeft') || k.keys.has('ShiftRight') || this.touch.handbrake;
      v.brake = v.hand ? 1 : 0;
      v.lightsOn = this.night > 0.35;
      p.x = v.x; p.z = v.z; p.y = v.y;
      p.yaw = v.yaw;
      p.vx = v.vx; p.vz = v.vz;
      animateHuman(p.rig, dt, { mode: 'drive', speed: 0, aim: 0, aimPitch: 0, punch: 0, steer: v.rollIn });
      if (this.time - this.lastMouse > 1.2 && this.cameraSettings.autoCenterSpeed > 0.02) {
        const autoRate = 3.2 * this.cameraSettings.autoCenterSpeed;
        this.camYaw = dampAngle(this.camYaw, v.yaw, autoRate, dt);
        this.camPitch += (clamp(0.18 - v.pitch * 0.45, -0.35, 0.55) - this.camPitch) * (1 - Math.exp(-2.8 * this.cameraSettings.autoCenterSpeed * dt));
      }
      return;
    }

    const up = k.keys.has('KeyW') || this.touch.gas > 0;
    const dn = k.keys.has('KeyS') || this.touch.brake > 0;
    v.throttle = (up ? 1 : 0) - (dn ? 1 : 0);
    v.brake = 0;
    if (dn && v.fwd > 1) v.brake = 0.85;
    if (k.keys.has('Space') || this.touch.handbrake) { v.hand = true; v.brake = Math.max(v.brake, 0.2); } else v.hand = false;
    const target = clamp(((k.keys.has('KeyA') ? 1 : 0) - (k.keys.has('KeyD') ? 1 : 0)) - this.touch.moveX, -1, 1);
    v.steerIn += (target - v.steerIn) * (1 - Math.exp(-(target === 0 ? 10 : 6) * dt));
    if (k.keys.has('KeyH') || this.touch.horn) { this.hornT -= dt; if (this.hornT <= 0) { this.audio.horn(true); this.hornT = 0.3; } }
    v.lightsOn = this.night > 0.4;
    p.x = v.x; p.z = v.z; p.y = v.y;
    p.yaw = v.yaw;
    p.vx = v.vx; p.vz = v.vz;
    // camera yaw follow (respects cameraSettings.autoCenterSpeed)
    const sp = v.speed;
    const rig = p.rig;
    animateHuman(rig, dt, { mode: 'drive', speed: 0, aim: 0, aimPitch: 0, punch: 0, steer: v.steerIn });
    if (this.time - this.lastMouse > 2.8 && sp > 2 && this.cameraSettings.autoCenterSpeed > 0.02) {
      const heading = sp > 4 && v.fwd > 0 ? Math.atan2(v.vx, v.vz) : v.yaw + (v.fwd < -1 ? Math.PI : 0);
      this.camYaw = dampAngle(this.camYaw, heading, 2.2 * this.cameraSettings.autoCenterSpeed, dt);
      this.camPitch += (0.2 - this.camPitch) * (1 - Math.exp(-1.5 * this.cameraSettings.autoCenterSpeed * dt));
    }
  }

  collideVehicles() {
    const V = this.vehicles;
    for (let i = 0; i < V.length; i++) {
      const a = V[i];
      for (let j = i + 1; j < V.length; j++) {
        const b = V[j];
        const dx = a.x - b.x, dz = a.z - b.z;
        const mr = (a.spec.L + b.spec.L) / 2 + 0.6;
        if (dx * dx + dz * dz > mr * mr) continue;
        if ((a.ghost > 0 || b.ghost > 0) && a.mode !== 'player' && b.mode !== 'player') continue;
        const ca = a.circles(), cb = b.circles();
        let best = 0, nx = 0, nz = 0, px = 0, pz = 0;
        for (let m = 0; m < ca.length; m += 3)
          for (let n = 0; n < cb.length; n += 3) {
            const ex = ca[m] - cb[n], ez = ca[m + 1] - cb[n + 1];
            const d = Math.hypot(ex, ez);
            const pen = ca[m + 2] + cb[n + 2] - d;
            if (pen > best) { best = pen; nx = ex / (d || 1); nz = ez / (d || 1); px = (ca[m] + cb[n]) / 2; pz = (ca[m + 1] + cb[n + 1]) / 2; }
          }
        if (best <= 0) continue;
        const ma = a.mode === 'parked' ? a.spec.mass * 1.4 : a.spec.mass, mb = b.mode === 'parked' ? b.spec.mass * 1.4 : b.spec.mass;
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        a.x += nx * best * wa; a.z += nz * best * wa;
        b.x -= nx * best * wb; b.z -= nz * best * wb;
        const rvx = a.vx - b.vx, rvz = a.vz - b.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const j2 = (-(1 + 0.28) * vn) / (1 / ma + 1 / mb);
          a.vx += (nx * j2) / ma; a.vz += (nz * j2) / ma;
          b.vx -= (nx * j2) / mb; b.vz -= (nz * j2) / mb;
          a.omega += ((px - a.x) * nz - (pz - a.z) * nx) * -vn * 0.03 * wa;
          b.omega -= ((px - b.x) * nz - (pz - b.z) * nx) * -vn * 0.03 * wb;
          const imp = -vn;
          if (imp > 2) {
            a.impact(this, imp, px, pz, nx, nz, 0.55 * wb * 2);
            b.impact(this, imp, px, pz, -nx, -nz, 0.55 * wa * 2);
            if (a.mode === 'player' || b.mode === 'player') {
              const other = a.mode === 'player' ? b : a;
              if (imp > 4 && other.mode === 'police') this.crime(2, 'ram');
              else if (imp > 7 && other.hasDriver) this.crime(1, 'crash');
              if (other.mode === 'parked' || other.mode === 'ai') { other.stunned = Math.max(other.stunned, 2.5); if (other.mode === 'parked') other.hasDriver = other.hasDriver; }
            }
          }
        }
      }
    }
  }

  pedVehicle(_dt: number) {
    for (const v of this.vehicles) {
      const sp = v.speed;
      if (sp < 1.8 || v.mode === 'wreck') continue;
      const c = v.circles();
      for (const p of this.peds) {
        if (p.dead && p.landed) continue;
        const dx = p.x - v.x, dz = p.z - v.z;
        if (dx * dx + dz * dz > 25) continue;
        if (p.dead) continue;
        for (let i = 0; i < c.length; i += 3) {
          const ox = p.x - c[i], oz = p.z - c[i + 1];
          const rr = c[i + 2] + 0.35;
          if (ox * ox + oz * oz < rr * rr) {
            const d = Math.hypot(ox, oz) || 1;
            // Pass genuine vehicle speed & mass so light taps cause stumbles with ZERO blood explosion
            const pushX = v.vx + (ox / d) * Math.min(2.2, sp * 0.35);
            const pushZ = v.vz + (oz / d) * Math.min(2.2, sp * 0.35);
            p.knock(this, pushX, pushZ, sp * 3.0, v.mode === 'player', v.spec.mass);
            v.vx *= sp < 5.5 ? 0.94 : 0.97;
            v.vz *= sp < 5.5 ? 0.94 : 0.97;
            this.audio.hit(sp < 5.5 ? 0.38 : 1.0);
            if (v.mode === 'player') this.shake(sp < 5.5 ? 0.04 : 0.16);
            break;
          }
        }
      }
    }
  }

  // =============================================================== pickups / finder
  updatePickups(dt: number) {
    const p = this.player;
    const reach = p.vehicle ? 3.4 : 1.7;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.update(dt);
      if (pk.taken) {
        this.scene.remove(pk.group);
        this.pickups.splice(i, 1);
        continue;
      }
      if (!p.alive) continue;
      const dx = pk.x - p.x, dz = pk.z - p.z;
      if (dx * dx + dz * dz > reach * reach) continue;
      pk.taken = true;
      switch (pk.kind) {
        case 'cash': p.money += pk.value; this.audio.cash(); this.ev.onToast(`+$${pk.value}`, 'cash'); break;
        case 'health': p.hp = Math.min(100, p.hp + pk.value); this.audio.pickup(); this.ev.onToast('Health restored', 'good'); break;
        case 'armor': p.armor = Math.min(100, p.armor + pk.value); this.audio.pickup(); this.ev.onToast('Body armor +' + pk.value, 'good'); break;
        case 'weapon': {
          const w = pk.weapon as WeaponId;
          p.owned.add(w); p.ammo[w] = Math.min(WEAPONS[w].ammo, p.ammo[w] + pk.value);
          this.audio.pickup(); this.ev.onToast(`Picked up ${WEAPONS[w].name}`, 'good');
          if (!p.vehicle) this.selectWeapon(w);
          break;
        }
        case 'package':
          this.packagesFound++;
          p.money += pk.value;
          this.audio.pickup(); this.audio.cash();
          this.ev.onToast(`Hidden package ${this.packagesFound}/${this.packagesTotal}  +$${pk.value}`, 'good');
          if (this.packagesFound === this.packagesTotal) { p.money += 10000; this.ev.onToast('ALL PACKAGES FOUND! +$10,000', 'good'); }
          break;
      }
    }
  }
  updateFinder(dt: number) {
    if (!this.finderOn) return;
    this.finderT -= dt;
    let best: Pickup | null = null, bd = 1e9;
    for (const pk of this.pickups) {
      if (pk.kind !== 'package' || pk.taken) continue;
      const d = Math.hypot(pk.x - this.player.x, pk.z - this.player.z);
      if (d < bd) { bd = d; best = pk; }
    }
    this.finderBest = best;
    this.finderDist = bd;
    if (best && this.finderT <= 0 && bd < 200) {
      this.audio.beep(900 + Math.max(0, 200 - bd) * 4, 0.1);
      this.finderT = clamp(bd / 70, 0.1, 2.4);
    }
  }
  finderBest: Pickup | null = null;
  finderDist = 0;

  // =============================================================== wanted & police investigation
  updateWanted(dt: number) {
    if (this.wanted === 0 && this.policeInv.phase === 'clear') {
      this.policeInvHud = null;
      this.searching = false;
      return;
    }
    let copDirectSight = false;
    let copProximitySight = false;
    let copAtLkp = false;
    if (!this.interior) {
      const disguised = this.policeInv.vehicleDisguised;
      for (const v of this.vehicles) {
        if (v.mode !== 'police') continue;
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (Math.hypot(v.x - this.policeInv.lkpX, v.z - this.policeInv.lkpZ) < 48) copAtLkp = true;
        if (d < 16) { copProximitySight = true; copDirectSight = true; break; }
        if (isWithinPoliceVisionCone(v.x, v.z, v.yaw, this.playerX, this.playerZ, 110, disguised) && this.world.los(v.x, 1.4, v.z, this.playerX, 1.4, this.playerZ)) {
          copDirectSight = true;
        }
      }
      if (!copProximitySight) {
        for (const p of this.peds) {
          if ((p.kind !== 'cop' && p.kind !== 'swat' && p.kind !== 'soldier') || p.dead || p.indoor) continue;
          const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
          if (Math.hypot(p.x - this.policeInv.lkpX, p.z - this.policeInv.lkpZ) < 44) copAtLkp = true;
          if (d < 15) { copProximitySight = true; copDirectSight = true; break; }
          if (isWithinPoliceVisionCone(p.x, p.z, p.yaw, this.playerX, this.playerZ, 68, disguised) && this.world.los(p.x, p.y + 1.5, p.z, this.playerX, this.player.y + 1.4, this.playerZ)) {
            copDirectSight = true;
          }
        }
      }
      if (!copDirectSight) {
        for (const h of this.policeHelis) {
          if (h.state.spottingPlayer) { copDirectSight = true; break; }
        }
      }
    }

    const stepRes = stepPoliceInvestigation(this.policeInv, {
      dt,
      wanted: this.wanted,
      inInterior: Boolean(this.interior),
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerVehicleId: this.player.vehicle ? this.player.vehicle.id : null,
      playerCrouching: this.player.move.crouching,
      copDirectSight,
      copProximitySight,
      copAtLkp,
    });
    if (stepRes.clearWanted) {
      this.wanted = 0;
    } else if (stepRes.wantedDelta !== 0) {
      this.wanted = clamp(this.wanted + stepRes.wantedDelta, 0, 5);
    }
    this.policeInvHud = stepRes.hudStatus;
    this.searching = this.wanted > 0 && (!stepRes.hudStatus || stepRes.hudStatus.phase !== 'pursuit');
    if (copDirectSight) this.lastSeen = this.time;
    if (stepRes.radioMessage) {
      this.ev.onToast(stepRes.radioMessage, stepRes.clearWanted || stepRes.wantedDelta < 0 ? 'good' : 'warn');
    }

    // pay n spray quick drive-through
    const ps = this.city.places.payspray;
    const pv = this.player.vehicle;
    if (!this.interior && this.wanted > 0 && ps && pv && Math.hypot(pv.x - ps.x, pv.z - ps.z) < (ps.r ?? 7) && pv.speed < 5 && this.player.money >= 0) {
      const cost = Math.min(this.player.money, 100);
      this.player.money -= cost;
      this.wanted = 0;
      resetPoliceInvestigation(this.policeInv);
      this.policeInvHud = null;
      pv.hp = pv.maxHp;
      const newPaint = [0xc0392b, 0x2c3e8f, 0xe8e8e8, 0x15171a, 0x0e6e8c][Math.floor(Math.random() * 5)];
      pv.model.body.material = paintMat(newPaint);
      repaintVehicleGlb(pv.model, newPaint);
      this.audio.cash();
      this.ev.onToast('Pay N\' Spray: car repaired & repainted, wanted level cleared!', 'good');
    }
  }

  // =============================================================== police helicopters (Air Support)
  damagePoliceHelicopter(h: PoliceHelicopter, dmg: number, byPlayer = true) {
    const res = damagePoliceHeli(h.state, dmg);
    if (!res.damaged) return;
    if (byPlayer && this.wanted < 3) {
      this.crime(3, 'attacking LSPD aircraft');
    }
    if (res.startedCrash) {
      this.policeHeliRespawnT = 32;
      this.audio.explosion(0.65);
      this.fx.explosion(h.state.x, h.state.y, h.state.z, 1.45);
      this.ev.onToast('Police Helicopter hit — going down!', 'good');
    }
  }

  updatePoliceHelicopters(dt: number) {
    this.policeHeliRespawnT = Math.max(0, this.policeHeliRespawnT - dt);
    const targetCount = policeHeliTargetCount(this.wanted);
    let activeCount = 0;
    for (const h of this.policeHelis) {
      if (h.state.phase === 'pursuing' || h.state.phase === 'orbiting') activeCount++;
    }
    if (!this.interior && activeCount < targetCount && this.policeHeliRespawnT <= 0 && this.policeHelis.length < 3) {
      const id = this.policeHeliNextId++;
      const angle = (id * 2.1 + this.time * 0.35) % (Math.PI * 2);
      const orbitDir: 1 | -1 = id % 2 === 0 ? 1 : -1;
      const spawnGround = this.groundAt(this.playerX, this.playerZ, 0);
      const st = createPoliceHeliState(id, this.playerX, this.playerZ, spawnGround, angle, orbitDir);
      const heli = new PoliceHelicopter(this.scene, st);
      this.policeHelis.push(heli);
      this.policeHeliRespawnT = 8;
      if (activeCount === 0) {
        this.ev.onToast('LSPD Air Support deployed — Police Helicopter inbound!', 'warn');
      }
    }

    const targetGroundY = this.interior ? 0 : this.groundAt(this.playerX, this.playerZ, this.player.y);
    const indoors = Boolean(this.interior);
    for (let i = this.policeHelis.length - 1; i >= 0; i--) {
      const h = this.policeHelis[i];
      const s = h.state;
      const groundBelowHeli = this.groundAt(s.x, s.z, 0);
      const step = stepPoliceHeliAI(
        s,
        {
          targetX: this.playerX,
          targetY: this.player.y,
          targetZ: this.playerZ,
          targetGroundY,
          groundBelowHeli,
          wanted: this.wanted,
          targetIndoors: indoors,
          playerVehicleSpeed: this.playerSpeed,
        },
        dt,
      );

      if (step.emitSmoke && Math.random() < 0.55) {
        this.fx.smoke(s.x, s.y + 0.6, s.z, 1.35, true);
      }
      if (step.emitFire && Math.random() < 0.6) {
        this.fx.fire(s.x, s.y + 0.5, s.z, 1.3);
      }

      if (step.firedShot && !indoors && this.player.alive) {
        const gunX = s.x + Math.sin(s.yaw) * 1.4;
        const gunY = s.y + 0.25;
        const gunZ = s.z + Math.cos(s.yaw) * 1.4;
        const spread = this.player.vehicle ? 3.2 : 2.6;
        const tx = this.playerX + (Math.random() - 0.5) * spread;
        const ty = this.player.y + 1.0 + (Math.random() - 0.5) * 0.9;
        const tz = this.playerZ + (Math.random() - 0.5) * spread;
        this.fx.tracer(gunX, gunY, gunZ, tx, ty, tz, 0xffd27d);
        this.fx.muzzle(gunX, gunY, gunZ);
        const dToCam = Math.hypot(gunX - this.camX, gunY - this.camera.position.y, gunZ - this.camZ);
        this.audio.shot('rifle', clamp(1 - dToCam / 150, 0.14, 0.65));
        const hitDist = Math.hypot(tx - this.playerX, tz - this.playerZ);
        const hitChance = this.player.vehicle ? 0.34 : 0.24;
        if (hitDist < 1.8 && Math.random() < hitChance) {
          if (this.player.vehicle) {
            this.player.vehicle.damage(7, this);
            this.fx.spark(tx, ty, tz, 0, 1, 0);
          } else {
            this.hurtPlayer(6, 'LSPD Chopper');
          }
        }
      }

      if (step.justExploded) {
        this.explode(s.x, Math.max(groundBelowHeli + 0.6, s.y), s.z, 13, 95, null);
        this.player.money += 250;
        this.playerKills++;
        this.emitHud(true);
        this.ev.onToast('Police Helicopter destroyed (+$250)', 'good');
      }

      if (step.despawn) {
        h.dispose(this.scene);
        this.policeHelis.splice(i, 1);
        continue;
      }

      h.updateVisual(dt, this.time, this.playerX, targetGroundY, this.playerZ, indoors);
    }
  }
  searching = false;
  scope = false;
  scopeZoom: 4 | 8 = 4;
  scopeBreath = 1.0;
  scopeHoldingBreath = false;
  scopeRangeM: number | null = null;
  grenadeList: Grenade[] = [];
  rocketList: Rocket[] = [];
  rooms: Room[] = [];
  interior: { room: Room; back: { x: number; z: number; yaw: number }; name: string; doorKey: string; door: Door } | null = null;
  interiorStore = new InteriorPersistenceStore();
  indoorDynamicGroup = new THREE.Group();
  indoorDecalsGroup = new THREE.Group();
  private activeSwingDoors: { spec: InteriorSwingDoorSpec; pivot: THREE.Group; angle: number }[] = [];
  private activeSlidingDoors: { spec: InteriorSlidingDoorSpec; leftPanel: THREE.Group; rightPanel: THREE.Group; openAmt: number }[] = [];
  private activeEscalators: { spec: InteriorEscalatorSpec; steps: THREE.Mesh[]; phase: number }[] = [];
  elevatorOpen = false;
  insideT = 0;
  intLights: THREE.PointLight[] = [];
  allies: Ped[] = [];
  hwCars: { v: Vehicle; pts: [number, number][]; i: number; speed: number; elevated: boolean }[] = [];

  // =============================================================== missions loop
  updateMissions(dt: number) {
    const p = this.player;
    if (!this.mission) {
      if (!p.alive || this.subQ.length || this.sub) return;
      const g = this.missionGivers()[0];
      if (g && Math.hypot(p.x - g.x, p.z - g.z) < 3.2 && !p.vehicle) this.startMission(g.def);
      return;
    }
    const m = this.mission;
    m.s.t += dt;
    if (m.s.started) m.def.update(this, dt, m.s);
  }
  updateSub(dt: number) {
    if (this.sub) {
      this.sub.t -= dt;
      if (this.sub.t <= 0) this.sub = null;
    }
    if (!this.sub && this.subQ.length) {
      const q = this.subQ.shift()!;
      this.sub = { who: q.who, text: q.text, t: q.dur };
      if (this.voicesEnabled) {
        try {
          this.voices.speak(99000 + (this.storyVoiceSeq++), 'story', q.text, 2.0, true);
        } catch {
          // Never allow voice playback issues to interrupt subtitle or game loop
        }
      }
      q.after?.();
    }
    // Proximity-based ambient NPC dialogue when walking on foot (yields to mission subtitles)
    const p = this.player;
    this.ambientCandidates.length = 0;
    if (p.alive && !p.vehicle && !this.sub && !this.subQ.length) {
      for (const ped of this.peds) {
        if (ped.dead) continue;
        if (Math.abs(ped.x - p.x) > 25 || Math.abs(ped.z - p.z) > 25) continue;
        this.ambientCandidates.push({
          id: ped.id,
          kind: ped.kind === 'soldier' || ped.kind === 'swat' ? 'cop' : ped.kind,
          x: ped.x,
          y: ped.y,
          z: ped.z,
          dead: ped.dead,
          panicking: ped.state === 'flee' || ped.state === 'cower' || ped.panicT > 0.2,
          speakerName:
            this.geminiNpcsEnabled && ped.geminiDecision
              ? `${ped.lifeProfile?.fullName ?? (ped.freeCity ? FREE_CITY_LABELS[ped.freeCity.archetype] : 'Citizen')} (Gemini AI)`
              : ped.freeCity
                ? FREE_CITY_LABELS[ped.freeCity.archetype]
                : undefined,
          freeCityLine:
            this.geminiNpcsEnabled && ped.geminiDecision?.speech
              ? ped.geminiDecision.speech
              : ped.freeCityLastHint,
        });
      }
    }
    const moving = Math.hypot(p.move.vx, p.move.vz) > 0.6;
    const armed = !isMeleeWeapon(p.weapon) && (p.ammo[p.weapon] ?? 0) > 0;
    const district = this.interior ? this.interior.name.toUpperCase() : districtNameAt(p.x, p.z, p.y);
    const nextAmbient = this.ambientDialogue.step(
      {
        playerX: p.x,
        playerY: p.y,
        playerZ: p.z,
        playerMoving: moving,
        inVehicle: Boolean(p.vehicle),
        playerAlive: p.alive,
        playerArmed: armed,
        missionSubActive: Boolean(this.sub || this.subQ.length),
        district,
        isNight: this.night > 0.45,
        candidates: this.ambientCandidates,
      },
      dt,
    );
    this.ambientSub = nextAmbient;
    if (nextAmbient) {
      const key = `${nextAmbient.pedId}|${nextAmbient.text}`;
      if (key !== this.lastSpokenAmbientKey) {
        this.lastSpokenAmbientKey = key;
        const speaker = this.peds.find((q) => q.id === nextAmbient.pedId);
        let dist = 5;
        if (speaker) {
          dist = Math.hypot(speaker.x - p.x, speaker.z - p.z);
          speaker.speakingT = Math.max(2.6, nextAmbient.text.length * 0.055);
        }
        if (this.voicesEnabled) {
          try {
            this.voices.speak(nextAmbient.pedId, nextAmbient.kind as VoiceKind, nextAmbient.text, dist, false, Boolean(this.interior));
          } catch {
            // Fault-isolated: never disrupt gameplay if voice engine errors
          }
        }
      }
    } else {
      this.lastSpokenAmbientKey = '';
    }
  }
  updateRoute(dt: number) {
    this.routeT -= dt;
    if (this.routeT > 0) return;
    this.routeT = 0.6;
    let target: { x: number; z: number } | null = null;
    if (this.waypoint) {
      target = this.waypoint;
      if (Math.hypot(this.waypoint.x - this.playerX, this.waypoint.z - this.playerZ) < 18) { this.waypoint = null; target = null; }
    }
    if (!target) {
      const sq = this.sideQuests.getActive();
      const gl = this.goals.find((q) => q.kind !== 'enemy');
      if (gl) target = gl;
      else if (sq) target = { x: sq.targetX, z: sq.targetZ };
      else {
        const gv = this.missionGivers()[0];
        if (gv) target = gv;
      }
    }
    this.route = target ? buildRoute(this.playerX, this.playerZ, target.x, target.z) : null;
  }
  updateMarkers() {
    const list: { x: number; z: number; r: number; color: number; beam: boolean }[] = [];
    for (const g of this.missionGivers()) list.push({ x: g.x, z: g.z, r: 1.6, color: 0xffd23d, beam: true });
    const activeSq = this.sideQuests.getActive();
    if (activeSq && !this.interior) {
      list.push({ x: activeSq.targetX, z: activeSq.targetZ, r: 2.0, color: 0x38bdf8, beam: true });
    }
    for (const g of this.goals) {
      const col = g.kind === 'enemy' ? 0xff4040 : g.kind === 'vehicle' ? 0x3dd6ff : 0xffd23d;
      if (g.kind === 'enemy') continue;
      list.push({ x: g.x, z: g.z, r: g.r, color: col, beam: g.beam !== false });
    }
    for (const g of this.city.places.gunshop ? [this.city.places.gunshop] : []) list.push({ x: g.x, z: g.z, r: 1.4, color: 0xff6a3d, beam: false });
    for (const a of this.allies) if (!a.dead && !a.recruited && Math.hypot(a.x - this.playerX, a.z - this.playerZ) < 120) list.push({ x: a.x, z: a.z, r: 1.5, color: 0x4ade80, beam: false });
    if (!this.interior) for (const d of this.city.doors) {
      if (list.length > 9) break;
      if (d.kind !== 'shop' && d.kind !== 'diner' && d.kind !== 'bank' && d.kind !== 'hospital' && d.kind !== 'police' && d.kind !== 'casino' && d.kind !== 'dealership') continue;
      if (Math.hypot(d.x - this.playerX, d.z - this.playerZ) < 32) {
        const col = d.kind === 'casino' ? 0xf59e0b : d.kind === 'dealership' ? 0x38bdf8 : 0x7fd6c8;
        list.push({ x: d.x, z: d.z, r: 1.15, color: col, beam: false });
      }
    }
    this.markers.forEach((m, i) => {
      const d = list[i];
      if (!d) { m.visible = false; return; }
      m.visible = true;
      m.position.set(d.x, groundHeight(d.x, d.z), d.z);
      const [beam, ring, disc] = m.children as THREE.Mesh[];
      beam.scale.set(d.r, 1, d.r);
      ring.scale.set(d.r, 1, d.r);
      disc.scale.set(d.r, 1, d.r);
      beam.visible = d.beam;
      for (const c of [beam, ring, disc]) (c.material as THREE.MeshBasicMaterial).color.setHex(d.color);
      ring.rotation.y = this.time * 0.6;
    });
  }

  // =============================================================== lights / audio per frame
  updateLightsAndAudio(_dt: number) {
    const night = this.night;
    const on = night > 0.4;
    const pv = this.player.vehicle;
    for (const v of this.vehicles) {
      if (v.mode !== 'player') v.lightsOn = on;
    }
    // flashing police lights
    const ph = Math.floor(this.time * 7) % 2;
    sirenRed.emissiveIntensity = ph ? 4 : 0.2;
    sirenBlue.emissiveIntensity = ph ? 0.2 : 4;
    // headlight spots on player's vehicle
    this.spots.forEach((s, i) => {
      if (pv && pv.mode === 'player' && on) {
        const side = i === 0 ? 1 : -1;
        const lx = pv.x + pv.fx * (pv.spec.L / 2) - pv.fz * 0 + Math.cos(pv.yaw) * side * 0.6 * -1 * -1;
        const lz = pv.z + pv.fz * (pv.spec.L / 2) - Math.sin(pv.yaw) * side * 0.6;
        s.position.set(lx, 0.9, lz);
        s.target.position.set(lx + pv.fx * 20, 0, lz + pv.fz * 20);
        s.intensity = 140 * night;
      } else s.intensity = 0;
    });
    // audio
    if (pv && pv.mode === 'player') {
      this.audio.setEngine(true, clamp(Math.abs(pv.fwd) / pv.spec.maxSpeed, 0, 1), Math.max(0, pv.throttle));
    }
    let sirenVol = 0;
    for (const v of this.vehicles) if (v.siren && v.mode === 'police') sirenVol = Math.max(sirenVol, 1 - Math.hypot(v.x - this.camX, v.z - this.camZ) / 160);
    this.audio.setSiren(sirenVol);
    let heliVol = 0;
    for (const h of this.policeHelis) {
      if (h.state.phase === 'crashed') continue;
      const hd = Math.hypot(h.state.x - this.camX, h.state.y - this.camera.position.y, h.state.z - this.camZ);
      heliVol = Math.max(heliVol, clamp(1 - hd / 195, 0, 1));
    }
    if (this.interior) heliVol *= 0.3;
    this.audio.setHeliRotor(heliVol);

    // Smooth environmental background noise crossfading (ocean surf, wind, urban hum, night, indoor room tone & crowd murmur)
    const distToOcean = this.interior ? 9999 : Math.max(0, 610 - this.player.z);
    const inDunes = !this.interior && this.player.x < -900 && this.player.z > -400;
    this.audio.updateAmbience({
      indoor: Boolean(this.interior),
      indoorKind: this.interior ? this.interior.room.kind : null,
      distToOcean,
      inDunes,
      speedMps: this.playerSpeed,
      altitudeM: pv?.spec.isAircraft ? pv.y : 0,
      night01: this.night,
      voiceActive: this.voices.isSpeaking,
      inVehicle: Boolean(pv),
    });
  }

  // =============================================================== camera
  updateCamera(dt: number, snap: boolean) {
    const p = this.player;
    const pv = p.vehicle;
    const cs = this.cameraSettings;
    const isHoodFp = cs.viewMode === 'hood_first_person';
    const isClose = cs.viewMode === 'close_cinematic';
    const aiming = !pv && (this.input.aim || this.playerFiring || this.scope) && !isMeleeWeapon(p.weapon) && p.alive;
    const tgtEye = p.move.slideT > 0 ? 0.9 : p.move.crouching ? 1.15 : 1.55;
    p.eyeH += (tgtEye - p.eyeH) * (snap ? 1 : 1 - Math.exp(-10 * dt));
    const distMul = isClose ? 0.72 : 1.0;
    const tgtDist = this.scope
      ? 0.55
      : isHoodFp
        ? (pv ? (pv.spec.isAircraft ? 0.45 : 0.22) : 0.14)
        : pv
          ? pv.spec.isAircraft
            ? pv.type === 'jumbo_jet'
              ? 34.0 + Math.min(12, pv.speed * 0.1)
              : 14.5 + pv.spec.L * 0.45 + Math.min(8, pv.speed * 0.08)
            : (cs.followDist * 1.32 + pv.spec.L * 0.36 + Math.min(4, pv.speed * 0.07)) * distMul
          : aiming
            ? 2.35
            : this.activeTransitRide
              ? (this.activeTransitRide.kind === 'boat' ? 20 : this.activeTransitRide.kind === 'train' ? 22 : 13.5)
              : this.interior
                ? Math.min(3.1, cs.followDist * 0.68)
                : cs.followDist * distMul;
    this.camDist += (tgtDist - this.camDist) * (snap ? 1 : 1 - Math.exp(-6.5 * dt));
    if (!snap && dt > 0.0001) {
      const recDown = stepRecoilRecovery(this.recoilState, dt);
      if (recDown > 0) this.camPitch = clampCamPitch(this.camPitch + recDown);
    }
    const vLook = computeVerticalLookParams(this.camPitch, this.camDist, cs.shoulderSide, isHoodFp || this.scope, Boolean(pv));
    const cosP = Math.cos(this.camPitch), sinP = Math.sin(this.camPitch);
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    let tx: number, ty: number, tz: number;
    if (pv) {
      if (isHoodFp && !pv.spec.isAircraft) {
        tx = pv.x + pv.fx * (pv.spec.L * 0.24);
        ty = pv.y + (pv.type === 'van' ? 1.92 : pv.type === 'suv' || pv.type === 'pickup' ? 1.58 : 1.28);
        tz = pv.z + pv.fz * (pv.spec.L * 0.24);
      } else {
        tx = pv.x;
        ty = (pv.type === 'jumbo_jet' ? 6.2 : pv.spec.isAircraft ? 2.8 : 1.5 + cs.heightOffset * 0.55) + pv.y + vLook.extraPivotY;
        tz = pv.z;
      }
    } else {
      tx = p.x;
      ty = p.y + p.eyeH + (isHoodFp ? 0.1 : cs.heightOffset) + vLook.extraPivotY;
      tz = p.z;
    }
    const shoulderSide = cs.shoulderSide;
    const baseShoulder = this.scope
      ? 0.42 * (shoulderSide || 1)
      : isHoodFp
        ? 0
        : aiming
          ? 0.74 * (shoulderSide || 1)
          : !pv && shoulderSide !== 0
            ? 0.38 * shoulderSide
            : 0;
    const shoulder = baseShoulder + vLook.extraShoulder;
    const rx = -fz, rz = fx;
    tx += rx * shoulder; tz += rz * shoulder;
    let d = vLook.followDist;
    if (!pv?.spec.isAircraft && !isHoodFp) {
      // Exact analytical DDA camera pull-in (zero thin-wall clipping, ~10x faster than fixed-step marching)
      const camDx = -fx * cosP;
      const camDy = sinP;
      const camDz = -fz * cosP;
      const hit = this.world.rayHit(tx, ty, tz, camDx, camDy, camDz, d, false);
      if (hit && hit.t > 0.35) {
        d = Math.max(0.85, hit.t - 0.34);
      }
      // Terrain/deck clearance check along shortened camera boom
      const endX = tx + camDx * d;
      const endY = ty + camDy * d;
      const endZ = tz + camDz * d;
      const endFloorY = this.groundAt(endX, endZ, p.y) + 0.38;
      if (endY < endFloorY && camDy < -0.02) {
        const safeT = (endFloorY - ty) / camDy;
        if (safeT > 0.35 && safeT < d) d = Math.max(0.85, safeT);
      }
    }
    let cx = tx - fx * cosP * d, cy = ty + sinP * d, cz = tz - fz * cosP * d;
    cy = Math.max(cy, 0.42 + this.groundAt(cx, cz, p.y));
    if (this.interior) {
      const ceilClamp = p.y < -1.0 ? -0.45 : this.interior.room.h - 0.34;
      cy = Math.min(cy, ceilClamp);
    }
    if (this.shakeAmt > 0.001) {
      cx += (Math.random() - 0.5) * this.shakeAmt * 0.6;
      cy += (Math.random() - 0.5) * this.shakeAmt * 0.6;
      cz += (Math.random() - 0.5) * this.shakeAmt * 0.6;
      this.shakeAmt *= Math.exp(-6 * dt);
    }
    // Hide player body in true First-Person mode, inside closed buses/trains, or if camera is compressed inside player
    if (!pv && p.alive) {
      const nearBodyUp = vLook.upFactor > 0.9 && Math.hypot(cx - p.x, cz - p.z) < 0.48;
      if (this.activeTransitRide) {
        p.rig.root.visible = this.activeTransitRide.kind === 'boat' && !this.scope && !isHoodFp;
      } else {
        p.rig.root.visible = !this.scope && !isHoodFp && !nearBodyUp;
      }
    }
    // Realistic optical scope figure-8 breathing sway (steadied when holding Shift) + live raycast rangefinder
    let effYaw = this.camYaw;
    let effPitch = this.camPitch;
    if (this.scope) {
      const swayAmp = this.scopeHoldingBreath ? 0.0005 : (p.move.crouching ? 0.0024 : 0.0044);
      effYaw += Math.sin(this.time * 1.45) * swayAmp;
      effPitch += Math.sin(this.time * 2.9) * swayAmp * 0.72 - this.recoilT * 0.012;
    }
    const eCosP = Math.cos(effPitch), eSinP = Math.sin(effPitch);
    const eFx = Math.sin(effYaw), eFz = Math.cos(effYaw);
    // Adaptive near/far frustum: maximizes 24-bit depth precision while never clipping the player's body near walls
    const camToPlayer = Math.hypot(cx - p.x, cy - (p.y + 1.35), cz - p.z);
    const desiredNear = this.interior
      ? 0.22
      : (isHoodFp || this.scope ? 0.24 : Math.max(0.22, Math.min(0.55, camToPlayer * 0.28)));
    const desiredFar = this.interior ? 2800 : Math.min(14000, 11800 + Math.max(0, cy - 120) * 4);
    if (Math.abs(this.camera.near - desiredNear) > 0.01 || Math.abs(this.camera.far - desiredFar) > 1) {
      this.camera.near = desiredNear;
      this.camera.far = desiredFar;
      this.camera.updateProjectionMatrix();
    }
    this.sky.scale.setScalar(this.interior ? 0.22 : 1.0);
    this.camera.position.set(cx, cy, cz);
    this.sky.position.set(cx, this.interior ? 0 : Math.max(0, cy * 0.65), cz);
    this.camDir.set(eFx * eCosP, -eSinP, eFz * eCosP);
    this.camera.lookAt(cx + this.camDir.x * 10, cy + this.camDir.y * 10, cz + this.camDir.z * 10);

    // Live smart reticle target-lock detection + subtle ADS magnetism for effortless, realistic aiming
    if (!pv && !isMeleeWeapon(p.weapon) && p.alive && !this.phone.open && !this.bankOpen) {
      const wDef = WEAPONS[p.weapon];
      const t0Aim = Math.max(0, (p.x - cx) * this.camDir.x + (p.y + 1.5 - cy) * this.camDir.y + (p.z - cz) * this.camDir.z);
      const aox = cx + this.camDir.x * t0Aim;
      const aoy = cy + this.camDir.y * t0Aim;
      const aoz = cz + this.camDir.z * t0Aim;
      const cands: AimTargetCandidate[] = [];
      for (const ped of this.peds) {
        if (ped.dead) continue;
        const dxp = ped.x - aox, dzp = ped.z - aoz;
        if (dxp * dxp + dzp * dzp > wDef.range * wDef.range) continue;
        cands.push({
          id: ped.id,
          x: ped.x,
          y: ped.y,
          z: ped.z,
          heightScale: ped.rig.root.scale.y,
          hostile: ped.hostile || ped.kind === 'gang' || ped.kind === 'cop' || ped.kind === 'swat' || ped.kind === 'guard',
        });
      }
      const aimPrev = computeAimAssist(aox, aoy, aoz, this.camDir.x, this.camDir.y, this.camDir.z, cands, aiming, this.scope, wDef.range);
      this.aimLock.locked = aimPrev.locked;
      this.aimLock.headLocked = aimPrev.headLocked;
      const baseGap = aiming ? 4.5 : 8.5;
      this.aimLock.spreadPx = Math.round(clamp(baseGap + this.recoilState.bloom * 12 + Math.min(6, Math.hypot(p.vx, p.vz) * 0.7), 3.5, 24));
      if (aimPrev.locked && (this.input.aim || this.touch.aim) && !snap && dt > 0.0001) {
        const pull = Math.min(0.28, dt * 3.4);
        this.camYaw += aimPrev.pullYaw * pull;
        this.camPitch = clampCamPitch(this.camPitch + aimPrev.pullPitch * pull);
      }
    } else {
      this.aimLock.locked = false;
      this.aimLock.headLocked = false;
      this.aimLock.spreadPx = 8;
    }

    // Directional camera & speed motion-blur vector for optional motion blur post-FX
    if (snap || dt <= 0.0001) {
      this.prevCamYaw = this.camYaw;
      this.prevCamPitch = this.camPitch;
      this.blurVecX = 0;
      this.blurVecY = 0;
    } else {
      let dYaw = this.camYaw - this.prevCamYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = this.camPitch - this.prevCamPitch;
      this.prevCamYaw = this.camYaw;
      this.prevCamPitch = this.camPitch;
      const spdNorm = pv ? clamp(Math.abs(pv.fwd) / 42, 0, 1) : clamp(Math.hypot(p.vx, p.vz) / 14, 0, 0.35);
      const tgtBx = clamp(-dYaw * 0.42 + (pv ? pv.steerAng * spdNorm * 0.025 : 0), -0.055, 0.055);
      const tgtBy = clamp(dPitch * 0.38 + spdNorm * 0.014, -0.045, 0.045);
      const sm = 1 - Math.exp(-16 * dt);
      this.blurVecX += (tgtBx - this.blurVecX) * sm;
      this.blurVecY += (tgtBy - this.blurVecY) * sm;
    }

    if (this.scope) {
      const h = castRay(this, cx, cy, cz, this.camDir.x, this.camDir.y, this.camDir.z, 520, p.vehicle, null);
      this.scopeRangeM = h.kind !== 'none' ? Math.max(1, Math.round(h.t)) : null;
    } else {
      this.scopeRangeM = null;
    }
    this.camX = cx; this.camZ = cz;
    const baseFov = cs.fov;
    const onFootSprint = !pv && !aiming && Math.hypot(p.vx, p.vz) > 6.8;
    const targetFov = this.scope
      ? (this.scopeZoom >= 8 ? 8.0 : 14.5)
      : aiming
        ? Math.max(40, baseFov - 15)
        : pv
          ? pv.spec.isAircraft
            ? baseFov + 4 + Math.min(22, pv.speed * 0.2)
            : baseFov + (isHoodFp ? 6 : 0) + Math.min(18, pv.speed * 0.42)
          : onFootSprint
            ? baseFov + 6
            : isHoodFp
              ? baseFov + 8
              : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (snap ? 1 : 1 - Math.exp(-8 * dt));
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
    this.projM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projM);
  }

  // =============================================================== interiors (Persistent + Doors + Escalators + Decals)
  doorNear(): { door: Door; d: number } | null {
    let best: { door: Door; d: number } | null = null;
    for (const d of this.city.doors) {
      const dy = Math.abs((d.y ?? 0) - this.player.y);
      if (dy > 3.4) continue;
      const dd = Math.hypot(d.x - this.player.x, d.z - this.player.z);
      if (dd < 3.4 && (!best || dd < best.d)) best = { door: d, d: dd };
    }
    return best;
  }

  recordIndoorImpact(impact: SavedIndoorImpact) {
    if (!this.interior) return;
    this.interiorStore.addImpact(this.interior.doorKey, impact);
    this.spawnIndoorImpactMesh(impact);
  }

  private spawnIndoorImpactMesh(imp: SavedIndoorImpact) {
    const color = imp.kind === 'blood' ? 0x6b0b0b : imp.kind === 'scorch' ? 0x18181b : 0x1c1e22;
    const isFloor = Math.abs(imp.ny) > 0.6;
    const geo = new THREE.CircleGeometry(imp.radius, imp.kind === 'bullet' ? 8 : 14);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: imp.kind === 'blood' ? 0.35 : 0.94,
      metalness: 0.02,
      transparent: true,
      opacity: imp.kind === 'blood' ? 0.86 : 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    if (isFloor) {
      m.rotation.x = -Math.PI / 2;
      m.position.set(imp.x, imp.y + 0.012, imp.z);
    } else {
      m.position.set(imp.x + imp.nx * 0.015, imp.y, imp.z + imp.nz * 0.015);
      m.lookAt(imp.x + imp.nx, imp.y + imp.ny, imp.z + imp.nz);
    }
    this.indoorDecalsGroup.add(m);
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      const child = g.children[g.children.length - 1];
      g.remove(child);
      child.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const m = mesh.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m?.dispose();
        }
      });
    }
  }

  private buildIndoorDynamicElements(room: Room, savedDoorAngles?: Record<string, number>) {
    this.clearGroup(this.indoorDynamicGroup);
    this.activeSwingDoors = [];
    this.activeSlidingDoors = [];
    this.activeEscalators = [];

    // 1. Real Articulated Hinged Opening Interior Doors
    for (const d of room.swingDoors) {
      const pivot = new THREE.Group();
      pivot.position.set(d.hingeX, d.y, d.hingeZ);
      const leafCol = d.style === 'steel' ? 0x9aa4b0 : d.style === 'glass' ? 0x4b7e96 : 0x7c5332;
      const leafMat = new THREE.MeshStandardMaterial({
        color: leafCol,
        roughness: d.style === 'glass' ? 0.18 : d.style === 'steel' ? 0.42 : 0.62,
        metalness: d.style === 'steel' ? 0.55 : 0.08,
        transparent: d.style === 'glass',
        opacity: d.style === 'glass' ? 0.52 : 1.0,
      });
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height, 0.075), leafMat);
      leaf.position.set(d.width / 2, d.height / 2, 0);
      pivot.add(leaf);
      const handleMat = new THREE.MeshStandardMaterial({ color: 0xd8b44c, roughness: 0.3, metalness: 0.78 });
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.18), handleMat);
      handle.position.set(d.width - 0.16, 1.02, 0);
      pivot.add(handle);
      if (d.style === 'steel') {
        const portMat = new THREE.MeshStandardMaterial({ color: 0x264454, roughness: 0.15, transparent: true, opacity: 0.65 });
        const port = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.09), portMat);
        port.position.set(d.width * 0.52, d.height * 0.68, 0);
        pivot.add(port);
      }
      const startAngle = savedDoorAngles?.[d.id] ?? 0;
      pivot.rotation.y = d.closedYaw + startAngle;
      this.indoorDynamicGroup.add(pivot);
      this.activeSwingDoors.push({ spec: d, pivot, angle: startAngle });
    }

    // 1b. Automatic Dual-Panel Glass Sliding Doors (Grand Lobby Entrance + Walk-out Sky Balcony Patio Doors)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xc8d2de, roughness: 0.25, metalness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8fd4f2,
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.38,
    });
    const brassHandleMat = new THREE.MeshStandardMaterial({ color: 0xe6c368, roughness: 0.22, metalness: 0.88 });
    for (const sd of room.slidingDoors ?? []) {
      const panelW = sd.width * 0.5;
      const makePanel = (side: -1 | 1) => {
        const grp = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.04, sd.height - 0.06, 0.055), glassMat);
        pane.position.set(0, sd.height * 0.5, 0);
        grp.add(pane);
        // Brushed aluminum perimeter frame stiles
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.08, 0.08), frameMat);
        topBar.position.set(0, sd.height - 0.04, 0);
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.09, 0.08), frameMat);
        botBar.position.set(0, 0.045, 0);
        const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.07, sd.height, 0.08), frameMat);
        stileL.position.set(-panelW * 0.5 + 0.035, sd.height * 0.5, 0);
        const stileR = new THREE.Mesh(new THREE.BoxGeometry(0.07, sd.height, 0.08), frameMat);
        stileR.position.set(panelW * 0.5 - 0.035, sd.height * 0.5, 0);
        // Vertical architectural pull handle near the meeting center edge
        const pull = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.62, 0.14), brassHandleMat);
        pull.position.set(-side * (panelW * 0.5 - 0.16), 1.15, 0);
        grp.add(topBar, botBar, stileL, stileR, pull);
        if (sd.axis === 'z') grp.rotation.y = Math.PI / 2;
        const offset = side * (panelW * 0.5);
        grp.position.set(
          sd.x + (sd.axis === 'x' ? offset : 0),
          sd.y,
          sd.z + (sd.axis === 'z' ? offset : 0),
        );
        this.indoorDynamicGroup.add(grp);
        return grp;
      };
      const leftPanel = makePanel(-1);
      const rightPanel = makePanel(1);
      this.activeSlidingDoors.push({ spec: sd, leftPanel, rightPanel, openAmt: 0 });
    }

    // 2. Live Animated Moving Escalator Steps
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.55, metalness: 0.58 });
    const nosingMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.5, metalness: 0.1 });
    for (const esc of room.elevation.escalators) {
      const stepCount = 12;
      const w = Math.max(0.5, esc.x1 - esc.x0 - 0.06);
      const stepRun = (esc.z1 - esc.z0) / stepCount;
      const steps: THREE.Mesh[] = [];
      for (let i = 0; i < stepCount; i++) {
        const g = new THREE.BoxGeometry(w, 0.09, stepRun * 0.88);
        const m = new THREE.Mesh(g, stepMat.clone());
        const edge = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.025, 0.055), nosingMat.clone());
        edge.position.set(0, 0.048, stepRun * 0.36);
        m.add(edge);
        this.indoorDynamicGroup.add(m);
        steps.push(m);
      }
      this.activeEscalators.push({ spec: esc, steps, phase: 0 });
    }
    stepMat.dispose();
    nosingMat.dispose();
  }

  private updateIndoorDynamics(dt: number) {
    if (!this.interior) return;
    // Animate Hinged Opening Interior Doors whenever player or live indoor NPCs/cops approach
    for (const door of this.activeSwingDoors) {
      const d = door.spec;
      const midX = d.hingeX + Math.cos(d.closedYaw) * (d.width * 0.5);
      const midZ = d.hingeZ - Math.sin(d.closedYaw) * (d.width * 0.5);
      const playerNearDoor = Math.hypot(this.player.x - midX, this.player.z - midZ) < 2.75 && Math.abs(this.player.y - d.y) < 2.0;
      let nearActor = playerNearDoor;
      if (playerNearDoor && Math.abs(door.angle) < 0.22 && this.doorAnimCooldownT <= 0) {
        this.doorAnimCooldownT = 0.8;
        triggerActionSubAnim(this.player.rig.motionState, 'open_door', d.openDir, 1.0);
        this.audio.door();
      }
      if (!nearActor) {
        for (const p of this.peds) {
          if (p.indoor && !p.dead && Math.abs(p.y - d.y) < 2.0 && Math.hypot(p.x - midX, p.z - midZ) < 2.3) {
            nearActor = true;
            break;
          }
        }
      }
      const targetAngle = nearActor ? d.openDir * 1.48 : 0;
      door.angle += (targetAngle - door.angle) * Math.min(1, dt * 8.5);
      door.pivot.rotation.y = d.closedYaw + door.angle;
    }

    // Animate Automatic Dual-Panel Glass Sliding Doors (Grand Lobby Entrance & Sky Balconies)
    for (const sd of this.activeSlidingDoors) {
      const s = sd.spec;
      const playerNear = Math.abs(this.player.y - s.y) < 2.2 && Math.hypot(this.player.x - s.x, this.player.z - s.z) < 4.4;
      let nearActor = playerNear;
      if (playerNear && sd.openAmt < 0.12 && this.doorAnimCooldownT <= 0) {
        this.doorAnimCooldownT = 0.7;
        this.audio.beep(520, 0.04);
      }
      if (!nearActor) {
        for (const p of this.peds) {
          if (p.indoor && !p.dead && Math.abs(p.y - s.y) < 2.2 && Math.hypot(p.x - s.x, p.z - s.z) < 3.6) {
            nearActor = true;
            break;
          }
        }
      }
      const target = nearActor ? 1.0 : 0.0;
      sd.openAmt += (target - sd.openAmt) * Math.min(1, dt * 6.5);
      const halfOffset = s.width * 0.25 + sd.openAmt * s.slideDist;
      if (s.axis === 'x') {
        sd.leftPanel.position.x = s.x - halfOffset;
        sd.rightPanel.position.x = s.x + halfOffset;
      } else {
        sd.leftPanel.position.z = s.z - halfOffset;
        sd.rightPanel.position.z = s.z + halfOffset;
      }
    }

    // Walk-through Auto-Exit at the Cathedral of Commerce Grand Sliding Lobby Doors & Real Exterior Balcony Step-Out
    if (this.interior && this.insideT > 1.1) {
      const rm = this.interior.room;
      if (rm.kind === 'cathedral') {
        const lobbyThresholdZ = rm.cz + rm.d / 2 - 0.92;
        if (
          this.player.z > lobbyThresholdZ &&
          Math.abs(this.player.x - rm.cx) < 2.45 &&
          Math.abs(this.player.y - rm.elevation.baseY) < 1.3
        ) {
          this.exitInterior();
          return;
        }
        const curIdx = Math.max(0, Math.min(rm.totalFloors - 1, Math.round((this.player.y - rm.elevation.baseY) / Math.max(1, rm.floorHeight))));
        if (curIdx >= 1 && this.player.z > rm.cz + 11.15) {
          this.goToBuildingBalcony(curIdx);
          return;
        }
      } else if (rm.kind === 'apartment') {
        const curIdx = Math.max(0, Math.min(rm.totalFloors - 1, Math.round((this.player.y - rm.elevation.baseY) / Math.max(1, rm.floorHeight))));
        if ((curIdx === 1 || curIdx === 2) && this.player.z > rm.cz + 7.25) {
          this.goToBuildingBalcony(curIdx);
          return;
        }
      }
    }

    // Animate Moving Escalator Treads smoothly along their flight path
    for (const esc of this.activeEscalators) {
      const s = esc.spec;
      const len = Math.max(0.5, s.z1 - s.z0);
      esc.phase = (esc.phase + dt * (s.speed / len) * s.travelDir) % 1;
      if (esc.phase < 0) esc.phase += 1;
      const cx = (s.x0 + s.x1) * 0.5;
      const n = esc.steps.length;
      for (let i = 0; i < n; i++) {
        let t = (i / n + esc.phase) % 1;
        if (t < 0) t += 1;
        // t = 0 is bottom (z1, y0), t = 1 is top (z0, y1) when dir === -1
        const z = s.dir === -1 ? s.z1 - t * (s.z1 - s.z0) : s.z0 + t * (s.z1 - s.z0);
        const y = s.y0 + t * (s.y1 - s.y0);
        esc.steps[i].position.set(cx, y + 0.03, z);
      }
    }
  }

  enterInterior(door: Door) {
    if (this.player.vehicle) return;
    const room = roomForDoor(door, this.rooms);
    const doorKey = makeBuildingKey(door);
    // If entering via a rooftop bulkhead or exterior balcony door, preserve the street-level return door so exiting at 1F puts player on the street
    let backDoor = door;
    if (door.isRoofAccess || door.isBalconyAccess) {
      const streetMatch = this.city.doors.find(
        (d) => !d.isRoofAccess && !d.isBalconyAccess && d.kind === door.kind && d.name === door.name,
      );
      if (streetMatch) backDoor = streetMatch;
    }
    const back = { x: backDoor.x, z: backDoor.z, yaw: backDoor.yaw };
    this.interior = { room, back, name: door.name, doorKey, door: backDoor };
    this.elevatorOpen = false;
    this.boxingModalOpen = false;
    this.boxingMatch = null;
    this.boxingOpponentPed = null;
    this.insideT = 0;
    this.skydive.phase = 'none';
    if (this.parachuteGroup) this.parachuteGroup.visible = false;
    resetPoliceBreach(this.policeBreach);
    this.policeBreachHud = null;
    const baseY = room.elevation.baseY;
    let spawnYaw = room.spawn.yaw;
    // Entering from a real exterior balcony returns the player just inside that floor's patio door facing inward
    if (door.isBalconyAccess) {
      const flIdx = Math.max(0, Math.min(room.totalFloors - 1, door.balconyFloorIdx ?? 1));
      const flY = baseY + flIdx * room.floorHeight;
      this.player.x = room.kind === 'apartment' ? room.cx - 5.4 : room.cx;
      this.player.z = room.kind === 'apartment' ? room.cz + 5.6 : room.cz + 9.2;
      this.player.y = flY;
      this.player.move.y = flY;
      spawnYaw = Math.PI;
    } else if (door.isRoofAccess && room.elevatorPos && room.elevatorPos.floors.length > 0) {
      // Entering from a rooftop bulkhead spawns player right by the top-floor elevator lobby!
      const topFl = room.elevatorPos.floors[room.elevatorPos.floors.length - 1];
      this.player.x = room.elevatorPos.x;
      this.player.z = room.elevatorPos.z + 2.2;
      this.player.y = topFl.y;
      this.player.move.y = topFl.y;
    } else {
      this.player.x = room.spawn.x;
      this.player.z = room.spawn.z;
      this.player.y = baseY;
      this.player.move.y = baseY;
    }
    this.player.vx = 0; this.player.vz = 0; this.player.vy = 0;
    this.player.move.vx = 0; this.player.move.vy = 0; this.player.move.vz = 0;
    this.player.yaw = spawnYaw;
    this.camYaw = spawnYaw; this.camPitch = 0.14;
    this.world.boundsOff = true;
    this.scope = false;
    this.player.rig.root.visible = true;
    const tint = room.warmTint ?? 0xfff4e4;
    const mood = room.mood ?? 'bright';
    this.intLights.forEach((l, i) => {
      const pos = room.pendantLights[i];
      if (pos) {
        l.position.set(pos[0], pos[1], pos[2]);
        if (mood === 'club') {
          l.color.setHex(i % 2 === 0 ? 0xe879f9 : 0x38bdf8);
          l.intensity = i < 4 ? 2.6 : 1.8;
        } else if (mood === 'ring') {
          l.color.setHex(i === 0 ? 0xfff4d6 : 0xffd7a8);
          l.intensity = i === 0 ? 4.4 : 2.1;
        } else {
          l.color.setHex(tint);
          l.intensity = i < 6 ? 3.2 : 2.0;
        }
      } else {
        l.intensity = 0;
      }
    });
    this.syncIndoorLightsElevation();
    this.renderer.toneMappingExposure = mood === 'club' ? 0.88 : mood === 'ring' ? 0.96 : 1.00;
    const saved = this.interiorStore.get(doorKey);
    this.buildIndoorDynamicElements(room, saved?.doorAngles);
    this.clearGroup(this.indoorDecalsGroup);
    if (saved) {
      for (const imp of saved.impacts) this.spawnIndoorImpactMesh(imp);
      this.restoreRoomNpcs(saved.peds);
    } else {
      this.spawnRoomNpcs(room);
    }
    triggerActionSubAnim(this.player.rig.motionState, 'open_door', 1, 1.0);
    this.audio.door();
    this.ev.onToast(`Entering ${door.name}`, 'info');
    this.emitHud(true);
  }

  private restoreRoomNpcs(savedPeds: SavedIndoorPed[]) {
    for (const sp of savedPeds) {
      const p = new Ped(sp.kind, { ...sp.look });
      p.indoor = true;
      p.indoorRole = sp.role;
      p.indoorHomeX = sp.indoorHomeX;
      p.indoorHomeZ = sp.indoorHomeZ;
      p.indoorBaseYaw = sp.indoorBaseYaw;
      p.mission = true;
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.hp = sp.hp;
      p.maxHp = sp.maxHp;
      p.hostile = sp.hostile;
      p.aggro = sp.aggro;
      p.dmg = sp.dmg;
      p.accuracy = sp.accuracy;
      p.state = sp.state as Ped['state'];
      p.panicT = sp.panicT;
      p.brawlT = sp.brawlT;
      p.handsUp = sp.handsUp;
      p.freeCityLastHint = sp.lastHint;
      p.arm(sp.weapon as GunKind | null);
      p.place(sp.x, sp.z);
      if (sp.dead) {
        p.dead = true;
        p.rotX = sp.rotX;
        p.restX = sp.restX;
        p.deadT = 10;
        p.rig.root.position.set(p.x, p.y + 0.18, p.z);
        p.rig.root.rotation.set(p.restX || Math.PI / 2, p.yaw, 0);
      } else {
        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(0, p.yaw, 0);
      }
      this.addPed(p);
    }
    this.glbSyncPending = true;
  }

  spawnRoomNpcs(room: Room) {
    const rng = new Rng(room.id * 97 + 13);
    for (let i = 0; i < room.npcSpots.length; i++) {
      const spot = room.npcSpots[i];
      const useTourist = (spot.role === 'customer' || spot.role === 'queue' || spot.role === 'seated') && rng.chance(0.32);
      let look: Look;
      let pedKind: PedKind = useTourist ? 'tourist' : 'civ';
      switch (spot.role) {
        case 'guard':
          look = guardLook(rng);
          pedKind = 'guard';
          break;
        case 'doctor':
          look = doctorLook(rng);
          break;
        case 'nurse':
          look = nurseLook(rng);
          break;
        case 'patient':
          look = patientLook(rng);
          break;
        case 'chef':
          look = chefLook(rng);
          break;
        case 'server':
          look = room.kind === 'diner' ? serverLook(rng) : baristaLook(rng);
          break;
        case 'attendant':
          look = attendantLook(rng);
          break;
        case 'clerk':
          look = room.kind === 'bank'
            ? bankTellerLook(rng)
            : room.kind === 'hospital'
              ? nurseLook(rng)
              : room.kind === 'diner'
                ? serverLook(rng)
                : baristaLook(rng);
          break;
        case 'family_parent':
        case 'family_kid':
          look = civilianLook(rng);
          pedKind = 'civ';
          break;
        default:
          look = useTourist ? touristLook(rng) : civilianLook(rng);
          break;
      }
      const p = new Ped(pedKind, look);
      p.indoor = true;
      p.indoorRole = spot.role;
      p.indoorHomeX = spot.x;
      p.indoorHomeZ = spot.z;
      p.indoorBaseYaw = spot.yaw;
      p.mission = true;
      p.state = 'idle';
      p.idleT = 9999;
      p.x = spot.x;
      p.z = spot.z;
      p.y = spot.role === 'patient' ? (spot.y ?? 0.26) + 0.42 : (spot.y ?? 0.26);
      p.yaw = spot.yaw;
      p.place(spot.x, spot.z);
      p.rig.root.position.set(p.x, p.y, p.z);
      p.rig.root.rotation.set(spot.role === 'patient' ? -0.46 : 0, p.yaw, 0);
      if (spot.role === 'family_kid') {
        p.rig.root.scale.setScalar(0.76);
      }
      if (spot.role === 'guard') {
        p.hp = p.maxHp = 85;
        p.dmg = 7;
        p.accuracy = 0.9;
        p.arm('pistol');
      } else {
        p.arm(null);
      }
      this.addPed(p);
    }
    this.glbSyncPending = true;
  }

  private saveAndCleanupInterior() {
    if (!this.interior) return;
    const savedPeds: SavedIndoorPed[] = [];
    for (const p of this.peds) {
      if (!p.indoor || p.tag === 'playerbody') continue;
      savedPeds.push({
        kind: p.kind,
        role: p.indoorRole,
        look: { ...(p.look ?? p.rig.look) },
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        hp: p.hp,
        maxHp: p.maxHp,
        dead: p.dead,
        rotX: p.rotX,
        restX: p.restX || Math.PI / 2,
        hostile: p.hostile,
        aggro: p.aggro,
        weapon: p.weapon,
        dmg: p.dmg,
        accuracy: p.accuracy,
        state: p.state,
        panicT: p.panicT,
        brawlT: p.brawlT,
        handsUp: p.handsUp,
        indoorHomeX: p.indoorHomeX,
        indoorHomeZ: p.indoorHomeZ,
        indoorBaseYaw: p.indoorBaseYaw,
        lastHint: p.freeCityLastHint ?? '',
      });
    }
    const doorAngles: Record<string, number> = {};
    for (const d of this.activeSwingDoors) doorAngles[d.spec.id] = d.angle;
    this.interiorStore.saveBuilding(this.interior.doorKey, savedPeds, doorAngles, this.time);

    this.interior = null;
    this.elevatorOpen = false;
    this.serviceShop = null;
    this.boxingModalOpen = false;
    this.boxingMatch = null;
    this.boxingOpponentPed = null;
    this.world.boundsOff = false;
    this.intLights.forEach((l) => (l.intensity = 0));
    this.clearGroup(this.indoorDynamicGroup);
    this.clearGroup(this.indoorDecalsGroup);
    this.activeSwingDoors = [];
    this.activeSlidingDoors = [];
    this.activeEscalators = [];
    for (let i = this.peds.length - 1; i >= 0; i--) if (this.peds[i].indoor) this.removePed(this.peds[i]);
  }

  exitInterior() {
    if (!this.interior) return;
    const b = this.interior.back;
    resetPoliceBreach(this.policeBreach);
    this.policeBreachHud = null;
    this.saveAndCleanupInterior();
    const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw);
    this.player.x = b.x + nx * 2.4; this.player.z = b.z + nz * 2.4;
    this.player.y = groundHeight(this.player.x, this.player.z);
    this.player.move.y = this.player.y;
    this.player.vx = 0; this.player.vz = 0;
    this.player.yaw = b.yaw + Math.PI;
    this.camYaw = this.player.yaw;
    triggerActionSubAnim(this.player.rig.motionState, 'open_door', -1, 1.0);
    this.audio.door();
    this.ev.onToast('Exited to GTA STIX street', 'info');
    this.emitHud(true);
  }

  // =============================================================== allies & weapons
  spawnAllies() {
    const spots: [number, number][] = [[-295.6, 35.5], [blockCenter(2) + 34, blockCenter(1) + 34], [this.city.places.gunshop ? this.city.places.gunshop.x + 5 : 4, this.city.places.gunshop ? this.city.places.gunshop.z + 2 : -160]];
    const rng = new Rng(8181);
    for (const [x, z] of spots) {
      const p = new Ped('ally', gangLook(rng, 0x2f5d50));
      p.hp = p.maxHp = 130;
      p.mission = true;
      p.place(x, z);
      p.arm('carbine');
      p.y = groundHeight(x, z);
      this.addPed(p);
      this.allies.push(p);
    }
  }
  recruitAlly(a: Ped) {
    if (a.recruited || this.allies.filter((q) => q.recruited).length >= 3) {
      if (!a.recruited) this.ev.onToast('Your crew is full (3 max)', 'warn');
      return;
    }
    a.recruited = true;
    a.formation = this.allies.filter((q) => q.recruited).length - 1;
    a.followT = 0;
    this.audio.pickup();
    this.ev.onToast('Crew member joined your crew', 'good');
  }
  allyShoot(shooter: Ped, target: Ped) {
    const m = shooter.muzzle(new THREE.Vector3());
    const tx = target.x, ty = 1.2, tz = target.z;
    const hit = Math.random() < 0.62;
    const ex = tx + (hit ? 0 : (Math.random() - 0.5) * 3);
    const ez = tz + (hit ? 0 : (Math.random() - 0.5) * 3);
    this.fx.tracer(m.x, m.y, m.z, ex, ty, ez);
    this.audio.shot('carbine', Math.max(0.1, 1 - Math.hypot(m.x - this.camX, m.z - this.camZ) / 90), this.panOf(m.x, m.z));
    if (hit && !target.dead) {
      const dx = tx - shooter.x, dz = tz - shooter.z;
      const l = Math.hypot(dx, dz) || 1;
      target.hit(this, 22, dx / l, dz / l, false);
      this.fx.blood(tx, 1.2, tz, dx / l, dz / l);
    } else this.fx.spark(ex, 1.0, ez, 0, 1, 0);
  }
  throwGrenade(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const gr = new Grenade(x, y, z, vx, vy, vz);
    this.scene.add(gr.mesh);
    this.grenadeList.push(gr);
  }
  fireRocket(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    const rk = new Rocket(x, y, z, dx, dy, dz);
    this.scene.add(rk.mesh);
    this.rocketList.push(rk);
  }
  spawnHighwayCars() {
    const H = DECK.H;
    // Inner elevated ring highway traffic
    const ringPts: [number, number][] = [[-634, -634], [634, -634], [634, 614], [-634, 614]];
    for (let i = 0; i < 8; i++) {
      const seg = i % 4;
      const a = ringPts[seg], b = ringPts[(seg + 1) % 4];
      const t = (i / 8) % 1;
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const v = this.spawnVehicle((['sedan', 'suv', 'sports', 'van'] as VehicleType[])[i % 4], x, z, Math.atan2(b[0] - a[0], b[1] - a[1]), { mode: 'hw', tag: 'hw', driver: 'civ' });
      v.y = H;
      v.lightsOn = true;
      this.hwCars.push({ v, pts: ringPts, i: (seg + 1) % 4, speed: 20 + Math.random() * 9, elevated: true });
    }
    // Outer 15-Mile Beltway & Regional Expressway traffic (±5200m)
    const beltPts: [number, number][] = [[-5194, -5194], [5194, -5194], [5194, 0], [-5194, 0]];
    for (let i = 0; i < 12; i++) {
      const seg = i % 4;
      const a = beltPts[seg], b = beltPts[(seg + 1) % 4];
      const t = ((i * 0.29) % 1);
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const v = this.spawnVehicle((['sports', 'pickup', 'suv', 'sedan'] as VehicleType[])[i % 4], x, z, Math.atan2(b[0] - a[0], b[1] - a[1]), { mode: 'hw', tag: 'hw-outer', driver: 'civ' });
      v.y = groundHeight(x, z);
      v.lightsOn = true;
      this.hwCars.push({ v, pts: beltPts, i: (seg + 1) % 4, speed: 28 + Math.random() * 12, elevated: false });
    }
  }
  spawnAircraft() {
    // Commercial aircraft parked across San Nova International Airport's 3 runways & coastal marinas
    const jumbo = this.spawnVehicle('jumbo_jet', 1940, -240, Math.PI / 2, { mode: 'idle', paint: 0xf6f8fc, tag: 'airport-jumbo' });
    jumbo.place(1940, -240, Math.PI / 2, groundHeight(1940, -240));
    const jet = this.spawnVehicle('jet', 1620, -520, Math.PI / 2, { mode: 'idle', paint: 0x3b4450, tag: 'airport-jet' });
    jet.place(1620, -520, Math.PI / 2, groundHeight(1620, -520));
    const prop = this.spawnVehicle('prop_plane', 1760, -760, Math.PI / 2 - 0.34, { mode: 'idle', paint: 0xf4f6f8, tag: 'airport-prop' });
    prop.place(1760, -760, Math.PI / 2 - 0.34, groundHeight(1760, -760));
    const sea1 = this.spawnVehicle('seaplane', 1520, -168, Math.PI / 2, { mode: 'idle', paint: 0xf5f2e8, tag: 'airport-seaplane' });
    sea1.place(1520, -168, Math.PI / 2, groundHeight(1520, -168));
    const seaBeach = this.spawnVehicle('seaplane', 220, 650, Math.PI * 0.15, { mode: 'idle', paint: 0xf5f2e8, tag: 'marina-seaplane' });
    seaBeach.place(220, 650, Math.PI * 0.15, -0.35);
    const seaKeys = this.spawnVehicle('seaplane', 240, 2340, 0, { mode: 'idle', paint: 0xf5f2e8, tag: 'keys-seaplane' });
    seaKeys.place(240, 2340, 0, groundHeight(240, 2340));

    // Fort Nova Military Base tactical aircraft & armored utility vehicles
    const milF1 = this.spawnVehicle('jet', 7050, -920, Math.PI / 2, { mode: 'idle', paint: 0x475569, tag: 'mil-fighter-1', allowHeroSite: true });
    milF1.place(7050, -920, Math.PI / 2, groundHeight(7050, -920));
    const milF2 = this.spawnVehicle('jet', 7420, -1240, Math.PI / 2, { mode: 'idle', paint: 0x334155, tag: 'mil-fighter-2', allowHeroSite: true });
    milF2.place(7420, -1240, Math.PI / 2, groundHeight(7420, -1240));
    const milCargo = this.spawnVehicle('jumbo_jet', 7200, -760, Math.PI / 2, { mode: 'idle', paint: 0x55604c, tag: 'mil-cargo-jet', allowHeroSite: true });
    milCargo.place(7200, -760, Math.PI / 2, groundHeight(7200, -760));
    const milProp = this.spawnVehicle('prop_plane', 7650, -760, Math.PI / 2, { mode: 'idle', paint: 0x4b5642, tag: 'mil-recon-prop', allowHeroSite: true });
    milProp.place(7650, -760, Math.PI / 2, groundHeight(7650, -760));
    const hum1 = this.spawnVehicle('suv', 6580, -340, Math.PI / 2, { mode: 'idle', paint: 0x4a553d, tag: 'mil-humvee-1', allowHeroSite: true });
    hum1.place(6580, -340, Math.PI / 2, groundHeight(6580, -340));
    const hum2 = this.spawnVehicle('suv', 6580, -420, Math.PI / 2, { mode: 'idle', paint: 0x4a553d, tag: 'mil-humvee-2', allowHeroSite: true });
    hum2.place(6580, -420, Math.PI / 2, groundHeight(6580, -420));
  }
  updateHighwayCars(dt: number) {
    for (const c of this.hwCars) {
      const v = c.v;
      if (v.mode !== 'hw') continue;
      const tgt = c.pts[c.i];
      const dx = tgt[0] - v.x, dz = tgt[1] - v.z;
      const d = Math.hypot(dx, dz);
      if (d < 16) { c.i = (c.i + 1) % c.pts.length; continue; }
      const yaw = Math.atan2(dx, dz);
      v.yaw = dampAngle(v.yaw, yaw, 3, dt);
      v.x += Math.sin(v.yaw) * c.speed * dt;
      v.z += Math.cos(v.yaw) * c.speed * dt;
      v.vx = Math.sin(v.yaw) * c.speed; v.vz = Math.cos(v.yaw) * c.speed;
      v.y = c.elevated ? DECK.H : groundHeight(v.x, v.z);
      v.fwd = c.speed; v.steerIn = clamp((yaw - v.yaw) * 0.4, -1, 1);
      v.wheelRot += (c.speed * dt) / v.spec.wheelR;
      v.updateVisual(this);
    }
  }

  // =============================================================== HUD
  prompts(): string | null {
    const p = this.player;
    if (!p.alive) return null;
    if (this.interior) {
      const room = this.interior.room;
      if (this.insideT > 0.55) {
        const exitRad = room.kind === 'cathedral' ? 4.2 : 3.2;
        for (const ex of room.exits) {
          if (Math.hypot(p.x - ex.x, p.z - ex.z) < exitRad && Math.abs(p.y - ex.y) < 1.8) {
            return `Press E or F — ${ex.label} (Exit to Street)`;
          }
        }
      }
      if (room.kind === 'bank') {
        const nearTeller = room.tellerPos ? Math.hypot(p.x - room.tellerPos.x, p.z - room.tellerPos.z) < 5.5 : false;
        const nearAtm = Math.hypot(p.x - (room.cx - 8.2), p.z - (room.cz + 4.4)) < 3.6;
        if (nearTeller) return 'Press E — NovaBank Teller (Deposit / Withdraw / Rob Bank)';
        if (nearAtm) return 'Press E — NovaBank Lobby ATM';
      }
      if (room.elevatorPos && Math.hypot(p.x - room.elevatorPos.x, p.z - room.elevatorPos.z) < 5.0) {
        return `Press Y — Push Elevator Buttons (${room.totalFloors} Floors)  |  [ / ] Quick Floor`;
      }
      if (room.boxingRing && Math.hypot(p.x - room.boxingRing.cx, p.z - room.boxingRing.cz) < 5.2) {
        return this.isBoxingMatchActive()
          ? 'IN THE RING — [LMB] Punch  |  [RMB] Guard  |  [ESC] Step Out'
          : 'Press E — Enter Boxing Ring Bout ($150–$900 Purse)';
      }
      if (room.kind === 'casino') return 'Press E — Play High-Stakes Roulette / Blackjack ($250)';
      if (room.kind === 'cathedral') {
        const curFl = Math.max(1, Math.min(room.totalFloors, Math.round((p.y - room.elevation.baseY) / Math.max(1, room.floorHeight)) + 1));
        return curFl === 1
          ? 'Press E — Mall Clothing & Shops  |  Press Y — Elevator (Real 750ft Roof!)  |  Walk to Sliding Doors to Exit'
          : `Floor ${curFl}F  |  Press E — Mall Shops  |  Press Y — Elevator (Real 750ft Roof / 1F Exit)`;
      }
      const svcCat = getServiceCatalogForVenue(room.kind, this.interior.name);
      if (svcCat) return `Press E — ${svcCat.title} (Order Meals & Services)`;
      return null;
    }
    const closet = this.findNearestParachuteCloset();
    if (closet) {
      return this.skydive.hasParachute
        ? 'Parachute Ready! Head to the Broken Fence & jump off (SPACE to deploy)'
        : 'Press E — Grab Skydiving Parachute from Closet';
    }
    if (this.randomEvents.active) {
      const dEv = Math.hypot(this.randomEvents.active.x - p.x, this.randomEvents.active.z - p.z);
      if (dEv < 10.5) return `Press E — ${this.randomEvents.active.def.title} (+$${this.randomEvents.active.def.rewardCash})`;
    }
    if (this.activeTransitRide) {
      return `Aboard ${this.activeTransitRide.label} — Press F to Disembark`;
    }
    if (p.vehicle) return null;
    const nearAtm = findNearestBankOrAtm(p.x, p.z, 4.5);
    if (nearAtm?.kind === 'atm') return `Press E — ${nearAtm.name} (Deposit / Withdraw Cash)`;
    const nearHub = nearestTransitHub(p.x, p.z, 26);
    if (nearHub) return `Press E — ${nearHub.name} (${nearHub.subtitle})`;
    for (const a of this.allies) if (!a.recruited && !a.dead && Math.hypot(a.x - p.x, a.z - p.z) < 2.8) return 'Press F — Recruit ally to your crew';
    const dn = this.doorNear();
    if (dn) {
      if (dn.door.isBalconyAccess) return `Press F — Step Back Inside ${dn.door.name}`;
      if (dn.door.isRoofAccess) return `Press F — Return Inside ${dn.door.name}`;
      if (dn.door.kind === 'bank') return `Press F — Enter ${dn.door.name}  |  Press E — Quick Bank / Rob`;
      return `Press F — Enter ${dn.door.name}`;
    }
    const gs = this.city.places.gunshop;
    if (gs && Math.hypot(p.x - gs.x, p.z - gs.z) < 3.5) return 'Press F — Ammu-Nation (buy weapons / refill ammo)';
    let bd = 3.2;
    let foundVeh: Vehicle | null = null;
    for (const v of this.vehicles) {
      if (v.mode === 'wreck') continue;
      if (v.spec.isAircraft) {
        const d = Math.hypot(p.x - v.x, p.z - v.z);
        const reach = v.type === 'jumbo_jet' ? 16.5 : 7.2;
        if (d < reach) { foundVeh = v; break; }
        continue;
      }
      const c = v.circles();
      for (let i = 0; i < c.length; i += 3) if (Math.hypot(p.x - c[i], p.z - c[i + 1]) - c[i + 2] < bd) foundVeh = v;
    }
    if (foundVeh) {
      const key = this.mobileMode ? 'Tap USE' : 'Press F';
      return foundVeh.spec.isAircraft ? `${key} — Fly ${foundVeh.spec.name}` : `${key} — Enter ${foundVeh.spec.name}`;
    }
    if (this.geminiNpcsEnabled && this.geminiTalkPedId === null) {
      const nearNpc = this.findNearestGeminiNpc(6.2);
      if (nearNpc) {
        const name = nearNpc.lifeProfile?.fullName ?? (nearNpc.freeCity ? FREE_CITY_LABELS[nearNpc.freeCity.archetype] : 'Citizen');
        return this.mobileMode ? `Tap TALK — Speak to ${name} (Gemini AI)` : `Press V — Talk to ${name} (Gemini AI)`;
      }
    }
    return null;
  }

  emitHud(force: boolean) {
    this.hudT -= force ? 1 : this.dt || 0.016;
    if (this.hudT > 0 && !force) return;
    this.hudT = 0.1;
    const p = this.player;
    const pv = p.vehicle;
    const w = WEAPONS[p.weapon];
    const m = this.mission;
    const owned = WEAPON_ORDER.filter((id) => p.owned.has(id));
    let finder: HudState['finder'] = null;
    if (this.finderOn) {
      let ang = 0;
      if (this.finderBest) {
        const dx = this.finderBest.x - p.x, dz = this.finderBest.z - p.z;
        ang = Math.atan2(dx, dz) - this.camYaw;
      }
      finder = { on: true, dist: this.finderBest ? this.finderDist : -1, angle: ang };
    }
    const next = !m && this.missionIdx < MISSIONS.length ? MISSIONS[this.missionIdx].title : null;
    const surf = this.interior ? 'interior' : surfaceAt(p.x, p.z, p.y);
    const aircraft = pv && pv.spec.isAircraft && pv.flight
      ? {
          altitude: Math.max(0, Math.round(pv.y)),
          airspeed: Math.round(pv.flight.airspeed * 3.6),
          throttle: Math.round(pv.flight.throttle * 100),
          stalling: pv.flight.stalling,
          onGround: pv.flight.onGround,
        }
      : null;
    const glbStat = getGlbStatus();
    const phoneUnread = Object.values(this.phone.unreadByContact).reduce((s, n) => s + n, 0);
    const activeEv = this.randomEvents.active
      ? {
          title: this.randomEvents.active.def.title,
          headline: this.randomEvents.active.def.headline,
          dialogue: this.randomEvents.active.def.dialogue,
          dist: Math.round(Math.hypot(this.randomEvents.active.x - p.x, this.randomEvents.active.z - p.z)),
          rewardCash: this.randomEvents.active.def.rewardCash,
          category: this.randomEvents.active.def.category,
        }
      : null;
    this.ev.onHud({
      hp: Math.max(0, Math.round(p.hp)),
      armor: Math.round(p.armor),
      stamina: Math.round(p.move.stamina),
      money: p.money,
      wanted: this.wanted,
      searching: this.searching,
      weapon: w.name,
      weaponIdx: owned.indexOf(p.weapon) + 1,
      weaponCount: owned.length,
      ammo: isMeleeWeapon(p.weapon) ? null : p.ammo[p.weapon],
      time: this.clockString,
      mission: m ? { title: m.def.title, objective: this.objective, timer: this.timer.t, timerLabel: this.timer.label, progress: this.progress } : null,
      subtitle: this.sub ? { who: this.sub.who, text: this.sub.text } : null,
      ambientSubtitle: this.ambientSub ? { who: this.ambientSub.who, text: this.ambientSub.text, kind: this.ambientSub.kind } : null,
      prompt: this.prompts(),
      speed: pv ? Math.round(Math.abs(pv.fwd) * 3.6) : null,
      vehicleName: pv ? pv.spec.name : null,
      vehicleHp: pv ? Math.round((pv.hp / pv.maxHp) * 100) : null,
      radio: pv ? this.audio.stations[this.radioStation] : null,
      packages: [this.packagesFound, this.packagesTotal],
      finder,
      aiming: !pv && (this.input.aim || this.touch.aim || this.scope),
      crosshair: !pv && !this.activeTransitRide && !isMeleeWeapon(p.weapon) && p.alive && !this.scope && !this.phone.open && !this.bankOpen && !this.transitModal && !this.serviceShop && !this.elevatorOpen && !this.onlineLobbyOpen && !this.onlineChatOpen,
      scope: this.scope,
      scopeZoom: this.scopeZoom,
      scopeRangeM: this.scopeRangeM,
      scopeBreath: Math.round(this.scopeBreath * 100),
      scopeHoldingBreath: this.scopeHoldingBreath,
      allies: this.allies.filter((a) => a.recruited && !a.dead).length,
      recruitable: this.allies.filter((a) => !a.recruited && !a.dead).length,
      grenades: p.ammo.grenade,
      indoor: this.interior ? this.interior.name : null,
      hurt: p.hurtT,
      fps: this.fps,
      mapOpen: this.mapOpen,
      paused: this.state === 'paused',
      locked: this.input.locked,
      nextMission: next,
      crouching: p.move.crouching,
      sliding: p.move.slideT > 0,
      district: this.interior ? this.interior.name.toUpperCase() : districtNameAt(p.x, p.z, p.y),
      surface: surf,
      sandGrip: !this.interior && (surf === 'sand' || surf === 'wet_sand'),
      coords: [Math.round(p.x), Math.round(p.z)],
      aircraft,
      mobileMode: this.mobileMode,
      rtxEnabled: this.rtxEnabled,
      goreEnabled: this.goreEnabled,
      voicesEnabled: this.voicesEnabled,
      hdGlbMode: this.hdGlbMode,
      microtexturesEnabled: this.microtexturesEnabled,
      experimentalBodyLogic: this.experimentalBodyLogic,
      trafficSummary: this.trafficManager.getSummary(),
      freeCityCount: this.peds.filter((q) => !q.dead && Boolean(q.freeCity)).length,
      speakingVoice: this.voices.speakingVoiceName,
      animCount: ANIMATION_COUNT,
      playerAnim: p.rig.animClipName,
      glbLoaded: glbStat.loaded,
      glbTotal: glbStat.total,
      glbFailed: glbStat.failed,
      storeCount: this.city.doors.length,
      bankBalance: this.banking.bankBalance,
      bankOpen: this.bankOpen,
      bankModalInfo: this.bankModalInfo,
      heist: { ...this.banking.heist },
      phoneOpen: this.phone.open,
      phoneUnread,
      activeEvent: activeEv,
      randomEventsTotal: RANDOM_EVENTS.length,
      randomEventsDone: this.randomEvents.completedCount,
      activePlansCount: this.npcLife.plans.size,
      completedMissions: Array.from(this.completedMissions),
      geminiNpcsEnabled: this.geminiNpcsEnabled,
      geminiNpcError: this.geminiDirector.lastError,
      nearbyGeminiNpc: (() => {
        if (!this.geminiNpcsEnabled || p.vehicle) return null;
        const n = this.findNearestGeminiNpc(7.5);
        if (!n) return null;
        const dec = this.geminiDirector.getDecision(n.id);
        return {
          id: n.id,
          name: n.lifeProfile?.fullName ?? (n.freeCity ? FREE_CITY_LABELS[n.freeCity.archetype] : 'Citizen'),
          role: n.kind,
          dist: Math.round(Math.hypot(n.x - p.x, n.z - p.z) * 10) / 10,
          mood: dec?.mood ?? 'chill',
        };
      })(),
      geminiTalk: (() => {
        if (this.geminiTalkPedId === null) return null;
        const target = this.peds.find((q) => q.id === this.geminiTalkPedId && !q.dead);
        if (!target) return null;
        const cand = this.buildGeminiCandidate(target);
        const dec = this.geminiDirector.getDecision(target.id);
        return {
          pedId: target.id,
          name: cand.name,
          role: cand.role,
          occupation: cand.occupation,
          mood: dec?.mood ?? cand.mood,
          thought: dec?.thought ?? '',
          history: [...this.geminiDirector.getHistory(target.id)],
        };
      })(),
      carSensitivity: this.carSensitivity,
      motionBlurEnabled: this.motionBlurEnabled,
      motionBlurIntensity: this.motionBlurIntensity,
      microFidelity: this.microFidelity,
      microResolution: microtextures.getResolution(),
      aimLock: { ...this.aimLock },
      slomo: {
        active: this.slomoKillcam.active,
        grayscale: this.slomoKillcam.grayscale,
        distFeet: this.slomoKillcam.distanceFeet,
        label: this.slomoKillcam.label,
        timeScale: this.slomoKillcam.timeScale,
      },
      kills: this.playerKills,
      policeBreach: this.policeBreachHud,
      policeInvestigation: this.policeInvHud,
      serviceShop: this.serviceShop,
      elevatorOpen: this.elevatorOpen,
      indoorFloor: (() => {
        if (!this.interior || this.interior.room.totalFloors <= 1) return null;
        const rm = this.interior.room;
        const idx = Math.max(0, Math.min(rm.totalFloors - 1, Math.round((p.y - rm.elevation.baseY) / Math.max(1, rm.floorHeight))));
        const floors = rm.elevatorPos?.floors ?? Array.from({ length: rm.totalFloors }, (_, i) => ({
          floor: i + 1,
          label: rm.floorLabels?.[i] ?? `Floor ${i + 1}`,
          y: rm.elevation.baseY + i * rm.floorHeight,
        }));
        const bals =
          this.interior.door?.rooftop?.balconies ??
          (rm.kind === 'cathedral'
            ? this.city.doors.find((d) => d.kind === 'cathedral' && d.rooftop?.balconies?.length)?.rooftop?.balconies
            : rm.kind === 'apartment'
              ? this.city.doors.find((d) => d.kind === 'apartment' && d.rooftop?.balconies?.length)?.rooftop?.balconies
              : undefined);
        return {
          current: idx + 1,
          total: rm.totalFloors,
          label: rm.floorLabels?.[idx] ?? `Floor ${idx + 1}`,
          floors,
          hasRealBalcony: Boolean(bals && bals.length > 0),
        };
      })(),
      qualityName: this.qualityName,
      dlssMode: this.dlssMode,
      dlssSharpness: this.dlssSharpness,
      dlssScale: DLSS_PRESETS[this.dlssMode].scale,
      cameraSettings: { ...this.cameraSettings },
      skydive: {
        hasParachute: this.skydive.hasParachute,
        phase: this.skydive.phase,
        altitudeFt: Math.max(0, Math.round(p.y * 3.28084)),
        speedMph: Math.round(Math.hypot(p.vx, p.vy, p.vz) * 2.23694),
      },
      boxingModalOpen: this.boxingModalOpen,
      boxingHud: this.boxingMatch
        ? {
            active: !this.isBoxingFinished(this.boxingMatch),
            tierName: this.boxingMatch.tier.title,
            opponentName: this.boxingMatch.tier.opponentName,
            purse: this.boxingMatch.tier.purse,
            round: this.boxingMatch.round,
            maxRounds: this.boxingMatch.maxRounds,
            roundTimer: Math.ceil(this.boxingMatch.roundTimeLeft),
            playerHp: Math.max(0, Math.round(this.boxingMatch.playerHp)),
            opponentHp: Math.max(0, Math.round(this.boxingMatch.opponentHp)),
            opponentMaxHp: this.boxingMatch.opponentMaxHp,
            playerHits: this.boxingMatch.playerPoints,
            callout: this.boxingMatch.lastCallout,
            finished: this.isBoxingFinished(this.boxingMatch),
            winner: this.boxingWinner(this.boxingMatch),
          }
        : null,
      transitModal: this.transitModal,
      activeTransitRide: this.activeTransitRide
        ? { kind: this.activeTransitRide.kind, label: this.activeTransitRide.label }
        : null,
      nearbyTransitHub: !this.interior && !this.activeTransitRide && !p.vehicle
        ? (() => {
            const h = nearestTransitHub(p.x, p.z, 26);
            return h ? { mode: h.mode, name: h.name, subtitle: h.subtitle } : null;
          })()
        : null,
      sideQuests: this.sideQuests.getSnapshot(),
      online: {
        connected: this.onlineClient.connected,
        connecting: this.onlineClient.connecting,
        statusText: this.onlineStatusText,
        error: this.onlineError,
        selfId: this.onlineClient.selfId,
        selfName: this.onlineSelfName,
        selfColor: this.onlineSelfColor,
        roomCode: this.onlineClient.roomCode,
        isPrivate: this.onlineIsPrivate,
        pvpEnabled: this.onlinePvpEnabled,
        passive: this.onlinePassive,
        pingMs: this.onlinePingMs,
        playerCount: this.onlinePlayers.length,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        players: this.onlinePlayers,
        chat: this.onlineChat,
        killFeed: this.onlineKillFeed,
        lobbyOpen: this.onlineLobbyOpen,
        chatOpen: this.onlineChatOpen,
        unreadChat: this.onlineUnreadChat,
      },
    });
  }
}
void SIDE_QUESTS; void MILITARY_BASE; void MOUNT_NOVA;
void HALF; void BOUNDS; void doNpcShoot; void castRay; void doDeploy; void TARGET_LOOK;
export type { Collider };
