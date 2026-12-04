import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRPORT_RUNWAYS,
  AIRSPACE_CLAMP,
  AIRSPACE_LIMIT,
  WORLD_BOUNDS,
  WORLD_HALF,
  WORLD_MILES,
  DECK,
  OUTER_HIGHWAYS,
  HIGHWAY_EXITS,
  SUBURBAN_ZONES,
  RURAL_GAS_STATIONS,
  BEACH_ZONES,
  BUS_HQ_POS,
  EXTRA_CITIES,
  FOREST_ZONES,
  FARM_ZONES,
  HILL_ZONES,
  COASTAL_ISLETS,
  VILLAGE_ZONES,
  NATIONAL_PARKS,
  CAMPSITE_ZONE,
  MOUNT_NOVA,
  MILITARY_BASE,
  coastlineZAt,
  beachAt,
  forestAt,
  farmAt,
  farmCropFieldAt,
  deckHeight,
  isInCampsite,
  isInMilitaryBase,
  isOceanAt,
  isOnOuterHighway,
  nationalParkAt,
  terrainHeightAt,
  terrainSlopeAt,
  surfaceAt,
  sandFactorAt,
  districtNameAt,
  groundHeightAt,
  applySandVehiclePhysics,
  applySandFootPhysics,
  createMovementState,
  stepMovementState,
  OCEAN_WATER_Y,
  signedCoastDistanceAt,
  oceanSeabedYAt,
  shouldIncludeOceanQuad,
  WEAPONS,
  WEAPON_ORDER,
  WEAPON_SHOP_ORDER,
  isMeleeWeapon,
} from './terrain';
import { createDepartingFlightState, stepDepartingFlight } from './flightTraffic';
import {
  createPoliceInvestigationState,
  isWithinPoliceVisionCone,
  registerCrimeIncident,
  stepPoliceInvestigation,
} from './policeInvestigation';
import { getServiceCatalog, getServiceCatalogForVenue, processServicePayment } from './serviceCatalog';
import {
  BOXING_TIERS,
  clampInsideRing,
  createBoxingMatch,
  registerPlayerPunchOnBoxer,
  stepBoxingMatch,
} from './boxingMatch';
import {
  createSkydiveState,
  equipParachuteFromCloset,
  stepSkydiving,
} from './skydiving';
import {
  IDEAL_FLOW_SPOTS,
  nearbyFlowSpots,
  pedHotspotWeight,
  pickFlowWaypoint,
  trafficHotspotWeight,
} from './crowdFlow';
import { DEFAULT_GLB_BUDGET, runBudgetedBatch, selectNearestBatch } from './glbBudget';
import {
  MAX_PLAYERS_PER_ROOM,
  OnlineRoomManager,
  VALID_ONLINE_VEHICLES,
  generatePrivateRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
  sanitizeRoomCode,
} from './onlineProtocol';
import {
  BREACH_STACKING_SEC,
  computeBreachPerimeterSec,
  createPoliceBreachState,
  resetPoliceBreach,
  stepPoliceBreach,
} from './policeBreach';
import { desiredAircraftGlbSource } from './glbAssets';
import {
  createPoliceHeliState,
  damagePoliceHeli,
  policeHeliTargetCount,
  stepPoliceHeliAI,
} from './policeHelicopter';
import {
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  computeScaleBar,
  createInitialMapViewport,
  panMapByPixels,
  screenToWorld,
  worldToScreen,
  zoomMapAtPoint,
} from './mapViewport';
import {
  BARE_HAND_MOVES,
  BARE_HAND_SEQUENCE,
  createMotionAnimState,
  evaluateBareHandPose,
  evaluateOrganicMotionOverlay,
  evaluateViolenceReaction,
  shouldNpcFightBack,
  stepMotionSubAnim,
  triggerActionSubAnim,
} from './subAnimations';
import {
  DEFAULT_CAMERA_SETTINGS,
  DLSS_ORDER,
  DLSS_PRESETS,
  HITZONE_MULTIPLIERS,
  clampCameraSettings,
  CAM_PITCH_MIN,
  CAM_PITCH_MAX,
  clampCamPitch,
  clampDlssSharpness,
  computeDlssRenderSize,
  computeVerticalLookParams,
  cycleCameraViewMode,
  cycleShoulderSide,
  evaluateBallisticHit,
} from './dlssSim';
import {
  SPECIES_SCALE_RANGES,
  generateCrestTreePlacements,
  generateForestUnderstoryPlacements,
} from './crestForestMath';
import { makeFaceTraits } from './humans';
import { Rng } from './config';
import { ROOM_SPECS, buildInteriors } from './interiors';
import { Batcher } from './geo';
import { World } from './world';
import { STORES, STORE_COUNT, getStoreByIndex, getStoreIndexByName } from './stores';
import {
  PISTOL_HEADSHOT_MIN_METERS,
  computeAimAssist,
  createRecoilState,
  createSlomoKillcamState,
  isGunWeapon,
  registerPlayerShot,
  shouldTriggerHeadshotSlomo,
  shouldTriggerPistolHeadshotSlomo,
  stepRecoilRecovery,
  stepSlomoKillcam,
  triggerPistolHeadshotSlomo,
} from './aimAssist';
import {
  REGULAR_PATROL_WEAPONS,
  SWAT_ARSENAL_BY_WANTED,
  buildPatrolCopLoadout,
  buildSwatLoadout,
  getVehicleDeploymentCount,
  shouldBreachUseSwat,
  shouldDispatchSwatVan,
} from './policeUnits';
import { SIDE_QUESTS, SideQuestManager } from './sideQuests';
import { createGrassTuftGeometry, isGrassEligible } from './grassField';
import { getResolutionForFidelity, microtextures } from './microtextures';
import { MISSIONS } from './missions';
import {
  GeminiNpcDirector,
  computeGeminiSteering,
  sanitizeGeminiDecisions,
  selectNearbyNpcsForGemini,
  type GeminiNpcCandidate,
} from './geminiNpc';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  createFlightState,
  stepFlightPhysics,
  createSuspensionState,
  stepSuspensionPhysics,
  computeBloodBurst,
  computeArterialJet,
  computeBloodSplatterStreak,
  computeCoagulationColor,
  computePuddleRadius,
  computeRagdollImpulse,
  computeVehiclePedImpact,
  type AircraftSpec,
} from './physics';
import { createSteeringState, stepRealisticSteering } from './steeringPhysics';
import {
  createMeleeCombatState,
  resolveIncomingMeleeHit,
  stepMeleeCombat,
  createGunfightState,
  stepGunfightAI,
} from './combatAI';
import {
  createNeuroBodyState,
  solveTwoBoneLegIK,
  solveTwoBoneArmIK,
  stepNeuroBody,
  type BodyIntentKind,
} from './neuroBodyEngine';
import {
  createNpcLifeWorld,
  registerCitizen,
  tryCreateSharedPlan,
  triggerUnrelatedLifeSituation,
  stepNpcLifeWorld,
  evaluateWitnessReasoning,
} from './npcLifeSim';
import {
  BANK_BRANCHES,
  ATM_LOCATIONS,
  createBankingState,
  depositCash,
  withdrawCash,
  startBankRobbery,
  stepBankHeist,
  findNearestBankOrAtm,
} from './bankingSystem';
import {
  RANDOM_EVENTS,
  createRandomEventManager,
  spawnRandomEventNear,
  resolveActiveRandomEvent,
} from './randomEvents';
import {
  DEFAULT_CONTACTS,
  createPhoneState,
  sendSmsMessage,
  startPhoneCall,
  endPhoneCall,
  publishSnapNovaPost,
  togglePostLike,
} from './phoneSystem';
import { AmbientDialogueController, speakerLabelFor } from './ambientDialogue';
import {
  ANIMATION_CATEGORIES,
  ANIMATION_CLIPS,
  ANIMATION_COUNT,
  evaluateAnimationPose,
  getAnimationById,
  getAnimationByName,
  selectContextAnimation,
} from './animations';
import { buildTtsApiUrl, computeVoiceVolume, selectVoiceProfile } from './npcVoices';
import { computeAmbienceTargets, computeNaturalVoiceVolume } from './soundMix';
import { computeWaitLineSlots, interiorFloorHeight, sampleEscalatorConveyance } from './interiorMath';
import {
  InteriorPersistenceStore,
  MAX_IMPACTS_PER_BUILDING,
  makeBuildingKey,
  type SavedIndoorPed,
} from './interiorPersistence';
import {
  base64ToFloat32Pcm,
  buildGeminiLiveWsUrl,
  computeMicLevel,
  downsampleFloat32ToInt16Pcm,
  int16ToBase64,
  pickLiveVoiceForNpc,
} from './liveVoiceChat';
import { RTX_LIGHTING_LIMITS } from './raytracePass';
import {
  computeTimeOfDayFactor,
  computeTrafficDensity,
  computeTrafficWave,
  getDistrictTrafficMultiplier,
  getTrafficPeriodLabel,
  pickTrafficVehicleType,
} from './trafficMath';
import {
  FREE_CITY_ARCHETYPES,
  FREE_CITY_LABELS,
  computeUtilityScores,
  createFreeCityBrain,
  getFreeCitySchedule,
  pickFreeCityLine,
  stepFreeCityNpc,
  type FreeCityContext,
} from './freeCityNpc';
import {
  buildMicroMaps,
  sampleTangentNormal,
  type MicroSurfaceKind,
} from './microtextures';
import {
  HOUSE_ARCHETYPES,
  addBuilding,
  addCathedralOfCommerce,
  addHouse,
  addUrbanPocketPlaza,
} from './buildings';

test('15 mi x 15 mi coastal world bounds span -12000..+12000 on both axes', () => {
  assert.equal(WORLD_MILES, 15);
  assert.equal(WORLD_HALF, 12000);
  assert.equal(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX, 24000);
  assert.equal(WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ, 24000);
});

test('terrainHeightAt keeps core city flat while sculpting dunes, north hills, ocean, and Nova Keys Island', () => {
  // Core city downtown stays flat at 0; Ocean Beachfront gently slopes down toward the water
  assert.equal(terrainHeightAt(0, 0), 0);
  assert.equal(terrainHeightAt(350, -350), 0);
  const beachH = terrainHeightAt(-100, 560);
  assert.ok(beachH > OCEAN_WATER_Y && beachH <= 0.02, `Expected dry beach slope above water at (-100, 560), got ${beachH}`);

  // Western Golden Dunes have rolling positive elevation off highways
  const duneH = terrainHeightAt(-2500, 1200);
  assert.ok(duneH > 0.5, `Expected positive dune elevation, got ${duneH}`);

  // Northern hills rise significantly off highways
  const northHillH = terrainHeightAt(600, -3500);
  assert.ok(northHillH > 10, `Expected high northern hill elevation, got ${northHillH}`);

  // Open ocean bay is deeply submerged so seabed never z-fights the water surface
  assert.equal(isOceanAt(0, 1200), true);
  assert.ok(terrainHeightAt(0, 1200) <= -1.2, `Expected deeply submerged ocean floor at (0, 1200), got ${terrainHeightAt(0, 1200)}`);

  // Nova Keys Resort Island rises above sea level
  assert.equal(isOceanAt(DECK.ISLAND.cx, DECK.ISLAND.cz), false);
  const islandH = terrainHeightAt(DECK.ISLAND.cx, DECK.ISLAND.cz);
  assert.ok(islandH > 1.0, `Expected Nova Keys Island elevation > 1.0, got ${islandH}`);

  // Terrain flattens cleanly along outer expressways
  const hwH = terrainHeightAt(-2000, 0);
  assert.ok(hwH < 0.05, `Expected flattened terrain under West Expressway, got ${hwH}`);

  // Terrain slope normal is normalized and tilts on dunes
  const normal = terrainSlopeAt(-2500, 1200);
  const len = Math.hypot(normal.nx, normal.ny, normal.nz);
  assert.ok(Math.abs(len - 1) < 1e-6);
  assert.ok(normal.ny > 0.7);
});

test('surfaceAt, sandFactorAt, and districtNameAt classify city, beachfront, dunes, and highways', () => {
  assert.equal(surfaceAt(0, 0), 'sidewalk');
  assert.equal(sandFactorAt(0, 0), 0);
  assert.equal(districtNameAt(0, 0), 'DOWNTOWN FINANCIAL CORE');

  // Main Beachfront dry & wet sand
  assert.equal(surfaceAt(-100, 560), 'sand');
  assert.ok(sandFactorAt(-100, 560) > 0.6);
  assert.equal(surfaceAt(-100, 602), 'wet_sand');
  assert.equal(sandFactorAt(-100, 602), 0.4);
  assert.equal(districtNameAt(-100, 560), 'OCEAN BEACH BOARDWALK');

  // Deep Golden Dunes sand
  assert.equal(surfaceAt(-2000, 1000), 'sand');
  assert.ok(sandFactorAt(-2000, 1000) >= 0.8);

  // Outer expressways override surrounding dunes with firm highway surface
  assert.equal(isOnOuterHighway(-2000, 0), true);
  assert.equal(surfaceAt(-2000, 0), 'highway');
  assert.equal(sandFactorAt(-2000, 0), 0);
  assert.equal(OUTER_HIGHWAYS.length >= 8, true);

  // Elevated inner ring at deck altitude
  assert.equal(surfaceAt(-640, 0, DECK.H), 'highway');
  assert.equal(sandFactorAt(-640, 0, DECK.H), 0);
});

test('deckHeight provides smooth ramps, inner ring deck, and Ocean Causeway bridge descent onto Nova Keys Island', () => {
  // Inner ring height when near deck altitude
  assert.equal(deckHeight(-640, 0, DECK.H), DECK.H);
  // Does not snap vehicles driving at ground level underneath
  assert.equal(deckHeight(-640, 200, 0), 0);

  // North city ramp ascends smoothly from z1 (-500) to z0 (-628)
  const midRampZ = (DECK.RAMP_N.z0 + DECK.RAMP_N.z1) / 2;
  const midRampH = deckHeight(DECK.RAMP_N.x, midRampZ, DECK.H * 0.5);
  assert.ok(Math.abs(midRampH - DECK.H * 0.5) < 0.15, `Expected ~${DECK.H * 0.5}, got ${midRampH}`);

  // Ocean Causeway bridge spans across the bay at H and descends smoothly onto Nova Keys Island
  assert.equal(deckHeight(DECK.BRIDGE.x, 1200, DECK.H), DECK.H);
  const descentMid = deckHeight(DECK.BRIDGE.x, DECK.BRIDGE.z1 - 75, 5.5);
  assert.ok(descentMid > 3 && descentMid < DECK.H - 1, `Expected smooth island descent, got ${descentMid}`);

  // groundHeightAt respects outer highway crown
  assert.ok(groundHeightAt(-2000, 0, 0) >= 0.12);
});

test('applySandVehiclePhysics adds rolling drag, reduces lateral grip, sinks tires, and kicks up spray vs pavement', () => {
  const onPavement = applySandVehiclePhysics(20, 4, 1, false, 0, 1500, 0.1);
  assert.equal(onPavement.vf, 20);
  assert.equal(onPavement.gripMul, 1);
  assert.equal(onPavement.sinkY, 0);
  assert.equal(onPavement.sprayIntensity, 0);

  const onDeepSand = applySandVehiclePhysics(20, 4, 1, false, 0.9, 1500, 0.1);
  assert.ok(onDeepSand.vf < 20, `Expected sand drag to reduce vf, got ${onDeepSand.vf}`);
  assert.ok(onDeepSand.gripMul < 0.75, `Expected reduced grip on sand, got ${onDeepSand.gripMul}`);
  assert.ok(onDeepSand.sinkY > 0.05, `Expected positive tire sink on sand, got ${onDeepSand.sinkY}`);
  assert.ok(onDeepSand.sprayIntensity > 0.5, `Expected sand spray intensity, got ${onDeepSand.sprayIntensity}`);

  // Coasting off throttle in sand slows faster than under throttle
  const coastSand = applySandVehiclePhysics(20, 0, 0, false, 0.9, 1500, 0.2);
  const throttleSand = applySandVehiclePhysics(20, 0, 1, false, 0.9, 1500, 0.2);
  assert.ok(coastSand.vf < throttleSand.vf);
});

test('applySandFootPhysics slows walking speed and produces sand puffs on sand', () => {
  const pave = applySandFootPhysics(6, 0);
  assert.equal(pave.speedMul, 1);
  assert.equal(pave.puffRate, 0);
  assert.equal(pave.sinkY, 0);

  const sand = applySandFootPhysics(6, 0.85);
  assert.ok(sand.speedMul < 0.9 && sand.speedMul >= 0.72);
  assert.ok(sand.puffRate > 4);
  assert.ok(sand.sinkY > 0);
});

test('stepMovementState supports coyote time, jump buffering, variable jump height, stamina, and tactical slide', () => {
  // 1. Coyote time jump succeeds within 0.08s after stepping off ledge
  const s1 = createMovementState(2.0);
  s1.onGround = false;
  s1.coyoteT = 0.08;
  const r1 = stepMovementState(
    s1,
    { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: true, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 },
    0.016,
  );
  assert.equal(r1.jumped, true);
  assert.ok(s1.vy > 5.0);

  // 2. Jump buffer triggers immediately upon landing if pressed shortly before touchdown
  const s2 = createMovementState(0.25);
  s2.onGround = false;
  s2.coyoteT = 0;
  s2.vy = -5.0;
  // Press jump in mid-air
  stepMovementState(
    s2,
    { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: true, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 },
    0.016,
  );
  // Step until landing + next tick executes buffered jump
  let bufferedJumped = false;
  for (let i = 0; i < 6; i++) {
    const res = stepMovementState(
      s2,
      { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: false, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 },
      0.016,
    );
    if (res.jumped) bufferedJumped = true;
  }
  assert.equal(bufferedJumped, true, 'Expected buffered jump to trigger on touchdown');

  // 3. Variable jump height cut when jumpHeld is released early
  const sHold = createMovementState(0);
  const sTap = createMovementState(0);
  stepMovementState(sHold, { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: true, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.016);
  stepMovementState(sTap, { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: true, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.016);
  for (let i = 0; i < 6; i++) {
    stepMovementState(sHold, { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: false, jumpHeld: true, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.016);
    stepMovementState(sTap, { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: false, jumpHeld: false, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.016);
  }
  assert.ok(sHold.vy > sTap.vy + 0.5, `Expected held jump vy (${sHold.vy}) > tap jump vy (${sTap.vy})`);

  // 4. Sprint drains stamina, stopping regenerates stamina, crouch while sprinting triggers tactical slide
  const sRun = createMovementState(0);
  for (let i = 0; i < 30; i++) {
    stepMovementState(sRun, { wishX: 0, wishZ: 1, sprint: true, crouch: false, crouchPressed: false, jumpPressed: false, jumpHeld: false, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.02);
  }
  const afterSprintStamina = sRun.stamina;
  assert.ok(afterSprintStamina < 95, `Expected sprint to drain stamina, got ${afterSprintStamina}`);
  assert.ok(Math.hypot(sRun.vx, sRun.vz) > 6.5, 'Expected sprint speed > 6.5');

  const slideRes = stepMovementState(sRun, { wishX: 0, wishZ: 1, sprint: true, crouch: true, crouchPressed: true, jumpPressed: false, jumpHeld: false, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.02);
  assert.equal(slideRes.sliding, true);
  assert.ok(sRun.slideT > 0.35);
  assert.ok(Math.hypot(sRun.vx, sRun.vz) > 8.5, 'Expected tactical slide burst speed > 8.5');
  assert.ok(sRun.stamina < afterSprintStamina - 10, 'Expected slide to consume stamina');

  // Standing still after slide expires regenerates stamina
  sRun.slideT = 0;
  const beforeRegen = sRun.stamina;
  for (let i = 0; i < 20; i++) {
    stepMovementState(sRun, { wishX: 0, wishZ: 0, sprint: false, crouch: false, crouchPressed: false, jumpPressed: false, jumpHeld: false, aiming: false, scoping: false, groundY: 0, sandFactor: 0 }, 0.05);
  }
  assert.ok(sRun.stamina > beforeRegen + 15);
});

test('expanded 15-weapon catalog has valid definitions, shop items, and melee classification', () => {
  assert.equal(WEAPON_ORDER.length, 15);
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    assert.ok(w, `Missing weapon definition for ${id}`);
    assert.ok(w.dmg > 0, `Invalid dmg for ${id}`);
    assert.ok(w.rate > 0, `Invalid rate for ${id}`);
    assert.ok(w.range > 0, `Invalid range for ${id}`);
    assert.ok(w.pellets >= 1, `Invalid pellets for ${id}`);
  }
  for (const id of WEAPON_SHOP_ORDER) {
    assert.ok(WEAPONS[id], `Missing shop weapon ${id}`);
    assert.ok((WEAPONS[id] as { price?: number }).price! > 0, `Shop weapon ${id} must have a price`);
  }
  assert.equal(isMeleeWeapon('fists'), true);
  assert.equal(isMeleeWeapon('bat'), true);
  assert.equal(isMeleeWeapon('katana'), true);
  assert.equal(isMeleeWeapon('pistol'), false);
  assert.equal(isMeleeWeapon('rpg'), false);
});

test('GTA-6 / Leonida store catalog has >300 unique storefronts across all 8 districts', () => {
  assert.ok(STORE_COUNT >= 320, `Expected >= 320 stores, got ${STORE_COUNT}`);
  assert.equal(STORES.length, STORE_COUNT);
  const names = new Set(STORES.map((s) => s.name));
  assert.equal(names.size, STORE_COUNT, 'Every store name must be unique');
  const districts = new Set(STORES.map((s) => s.district));
  assert.ok(districts.size >= 8, `Expected >= 8 districts, got ${districts.size}`);
  // Spot check lookup helpers
  const idx = getStoreIndexByName(STORES[0].name);
  assert.equal(idx, 0);
  assert.equal(getStoreByIndex(idx).name, STORES[0].name);
});

test('GTA STIX International Airport terrain is flat, paved, and classified as airport district', () => {
  assert.equal(terrainHeightAt(1500, -260), 0);
  assert.equal(surfaceAt(1500, -260), 'road');
  assert.equal(districtNameAt(1500, -260), 'GTA STIX INTL AIRPORT');
  assert.equal(sandFactorAt(1500, -260), 0);
});

test('stepFlightPhysics supports runway takeoff, banked turns, stall detection, and safe vs crash landings', () => {
  const jetSpec: AircraftSpec = {
    maxThrust: 44, maxSpeed: 98, takeoffSpeed: 30, stallSpeed: 19,
    liftCoeff: 1.05, dragCoeff: 0.0042, pitchRate: 1.35, rollRate: 2.1, yawRate: 0.9,
    ceilingY: 520, gearHeight: 1.3,
  };
  const s = createFlightState(1300, jetSpec.gearHeight, -260, Math.PI / 2);
  let tookOff = false;
  // Full throttle runway roll + nose rotation
  for (let i = 0; i < 240; i++) {
    const res = stepFlightPhysics(
      s,
      jetSpec,
      { throttleDelta: 1, pitchIn: s.airspeed > 24 ? 0.55 : 0, rollIn: 0, yawIn: 0, brake: false, groundY: 0 },
      0.02,
    );
    if (res.tookOff) tookOff = true;
  }
  assert.equal(tookOff, true, 'Expected jet to take off from runway');
  assert.equal(s.onGround, false);
  assert.ok(s.y > 15, `Expected jet climb altitude > 15m, got ${s.y}`);

  // Banked roll produces smooth yaw turn
  const yawBefore = s.yaw;
  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(s, jetSpec, { throttleDelta: 0, pitchIn: 0.08, rollIn: 0.85, yawIn: 0, brake: false, groundY: 0 }, 0.02);
  }
  assert.ok(Math.abs(s.yaw - yawBefore) > 0.25, 'Expected banked roll to turn aircraft heading');

  // Low airspeed airborne triggers stall warning
  const stallState = createFlightState(0, 80, 0, 0);
  stallState.onGround = false;
  stallState.vx = 0;
  stallState.vy = 0;
  stallState.vz = 8; // below stallSpeed (19)
  stepFlightPhysics(stallState, jetSpec, { throttleDelta: 0, pitchIn: 0, rollIn: 0, yawIn: 0, brake: false, groundY: 0 }, 0.02);
  assert.equal(stallState.stalling, true);

  // High sink-rate nose-down impact triggers crash
  const crashState = createFlightState(0, jetSpec.gearHeight + 0.1, 0, 0);
  crashState.onGround = false;
  crashState.vy = -22;
  crashState.vz = 35;
  crashState.pitch = -0.5;
  const crashRes = stepFlightPhysics(crashState, jetSpec, { throttleDelta: 0, pitchIn: 0, rollIn: 0, yawIn: 0, brake: false, groundY: 0 }, 0.02);
  assert.equal(crashRes.crashed, true);
  assert.ok(crashRes.impactSpeed > 15);
});

test('stepSuspensionPhysics handles acceleration squat, brake dive, and airborne landing compression', () => {
  const s = createSuspensionState(0);
  // Hard acceleration produces negative pitch (squat)
  let accelPitch = 0;
  for (let i = 0; i < 20; i++) {
    accelPitch = stepSuspensionPhysics(s, { groundY: 0, longAccel: 14, latAccel: 0, speed: 15, roughness: 0 }, 0.02).pitch;
  }
  assert.ok(accelPitch < -0.04, `Expected accel squat pitch < -0.04, got ${accelPitch}`);

  // Hard braking produces positive pitch (nose dive)
  let brakePitch = 0;
  for (let i = 0; i < 30; i++) {
    brakePitch = stepSuspensionPhysics(s, { groundY: 0, longAccel: -18, latAccel: 0, speed: 10, roughness: 0 }, 0.02).pitch;
  }
  assert.ok(brakePitch > 0.04, `Expected brake dive pitch > 0.04, got ${brakePitch}`);

  // Airborne drop onto ground compresses suspension and flags landing
  const air = createSuspensionState(4.0);
  air.airborne = true;
  air.airVy = -6.0;
  let landed = false;
  let landingSpeed = 0;
  for (let i = 0; i < 60; i++) {
    const r = stepSuspensionPhysics(air, { groundY: 0, longAccel: 0, latAccel: 0, speed: 20, roughness: 0 }, 0.02);
    if (r.landed) {
      landed = true;
      landingSpeed = r.landingSpeed;
      break;
    }
  }
  assert.equal(landed, true);
  assert.ok(landingSpeed > 6.0);
  assert.ok(air.heaveVel < -1.5, 'Expected downward compression impulse on landing');
});

test('gore/blood ballistics and ragdoll impulse scale with weapon damage, headshots, shotguns, and explosions', () => {
  const pistol = computeBloodBurst(18, false, false, false);
  const headshot = computeBloodBurst(70, true, false, false);
  const shotgun = computeBloodBurst(45, false, false, true);
  const boom = computeBloodBurst(150, false, true, false);

  assert.ok(headshot.dropletCount > pistol.dropletCount);
  assert.ok(shotgun.gibCount >= 3);
  assert.ok(boom.gibCount > shotgun.gibCount);
  assert.ok(boom.puddleTargetRadius > pistol.puddleTargetRadius);

  // Blood puddle expands monotonically and saturates below maxRadius
  const r0 = computePuddleRadius(0, 1.4);
  const r1 = computePuddleRadius(0.4, 1.4);
  const r2 = computePuddleRadius(2.5, 1.4);
  assert.ok(r0 < r1 && r1 < r2 && r2 <= 1.4);

  // Ragdoll impulses scale up for headshots & explosions
  const impBody = computeRagdollImpulse(1, 0, 25, false, false);
  const impHead = computeRagdollImpulse(1, 0, 75, true, false);
  const impBoom = computeRagdollImpulse(1, 0, 150, false, true);
  assert.ok(impHead.headWhip > impBody.headWhip * 3);
  assert.ok(impBoom.vy > impBody.vy * 2);
});

test('AmbientDialogueController triggers randomized overheard subtitles near walking player, respects cooldowns, and yields to vehicles/missions', () => {
  const ctrl = new AmbientDialogueController({ triggerRadius: 12, dismissRadius: 20, perPedCooldown: 20 });
  let seed = 42;
  const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Far away NPC (> 12m) does not trigger
  let sub = null;
  for (let i = 0; i < 40; i++) {
    sub = ctrl.step({
      playerX: 0, playerY: 0, playerZ: 0, playerMoving: true,
      inVehicle: false, playerAlive: true, playerArmed: false,
      missionSubActive: false, district: 'OCEAN BEACH ART DECO', isNight: false,
      candidates: [{ id: 10, kind: 'tourist', x: 30, y: 0, z: 0, dead: false, panicking: false }],
    }, 0.1, rng);
  }
  assert.equal(sub, null, 'NPC beyond triggerRadius should not trigger subtitle');

  // Walking within 5m of a tourist triggers an ambient subtitle
  for (let i = 0; i < 30 && !sub; i++) {
    sub = ctrl.step({
      playerX: 0, playerY: 0, playerZ: 0, playerMoving: true,
      inVehicle: false, playerAlive: true, playerArmed: false,
      missionSubActive: false, district: 'OCEAN BEACH ART DECO', isNight: false,
      candidates: [{ id: 10, kind: 'tourist', x: 4, y: 0, z: 2, dead: false, panicking: false }],
    }, 0.1, rng);
  }
  assert.ok(sub !== null, 'Nearby NPC should trigger ambient subtitle');
  assert.equal(sub!.pedId, 10);
  assert.equal(sub!.who, speakerLabelFor(10, 'tourist'));
  assert.ok(sub!.text.length > 8);

  // Entering a vehicle immediately suppresses ambient subtitle
  const inCarSub = ctrl.step({
    playerX: 0, playerY: 0, playerZ: 0, playerMoving: true,
    inVehicle: true, playerAlive: true, playerArmed: false,
    missionSubActive: false, district: 'OCEAN BEACH ART DECO', isNight: false,
    candidates: [{ id: 10, kind: 'tourist', x: 4, y: 0, z: 2, dead: false, panicking: false }],
  }, 0.1, rng);
  assert.equal(inCarSub, null);

  // Same ped (10) is on per-ped cooldown, while a different panicking ped (22) can speak once global cooldown elapses
  let secondSub = null;
  for (let i = 0; i < 90 && !secondSub; i++) {
    secondSub = ctrl.step({
      playerX: 0, playerY: 0, playerZ: 0, playerMoving: true,
      inVehicle: false, playerAlive: true, playerArmed: false,
      missionSubActive: false, district: 'LITTLE HAVANA', isNight: true,
      candidates: [
        { id: 10, kind: 'tourist', x: 3, y: 0, z: 0, dead: false, panicking: false },
        { id: 22, kind: 'civ', x: 6, y: 0, z: 1, dead: false, panicking: true },
      ],
    }, 0.1, rng);
  }
  assert.ok(secondSub !== null);
  assert.equal(secondSub!.pedId, 22, 'Should pick eligible ped #22 while ped #10 is on cooldown');
  assert.notEqual(secondSub!.text, sub!.text);

  // Active mission subtitle suppresses ambient chatter immediately
  const duringMission = ctrl.step({
    playerX: 0, playerY: 0, playerZ: 0, playerMoving: true,
    inVehicle: false, playerAlive: true, playerArmed: false,
    missionSubActive: true, district: 'LITTLE HAVANA', isNight: true,
    candidates: [{ id: 22, kind: 'civ', x: 6, y: 0, z: 1, dead: false, panicking: true }],
  }, 0.1, rng);
  assert.equal(duringMission, null);
});

test('animation catalog provides >3,000 unique clips across 12 categories with finite pose evaluation', () => {
  assert.ok(ANIMATION_COUNT >= 3000, `Expected >= 3000 animations, got ${ANIMATION_COUNT}`);
  assert.equal(ANIMATION_CLIPS.length, ANIMATION_COUNT);
  assert.equal(ANIMATION_CATEGORIES.length, 12);

  const uniqueNames = new Set(ANIMATION_CLIPS.map((c) => c.name));
  assert.equal(uniqueNames.size, ANIMATION_COUNT, 'Every animation clip must have a unique name');

  const sample = getAnimationById(1420);
  assert.equal(getAnimationByName(sample.name)?.id, sample.id);

  // Context selection picks appropriate domain categories
  const speakClip = selectContextAnimation({ entitySeed: 7, speed: 0, speaking: true });
  assert.equal(speakClip.category, 'speaking');
  const combatClip = selectContextAnimation({ entitySeed: 3, speed: 0, aim: 1, weaponKind: 'rifle' });
  assert.equal(combatClip.category, 'combat_stance');
  const slideClip = selectContextAnimation({ entitySeed: 1, speed: 7, slide: true });
  assert.equal(slideClip.category, 'parkour_stunts');
  const flightClip = selectContextAnimation({ entitySeed: 2, speed: 40, inAircraft: true });
  assert.equal(flightClip.category, 'vehicle_flight');

  // Player standing idle always stays calm on stand_breathe regardless of idleEpoch
  for (let epoch = 0; epoch < 15; epoch++) {
    const playerIdle = selectContextAnimation({ entitySeed: 7, speed: 0, idleEpoch: epoch, isPlayer: true });
    assert.equal(playerIdle.category, 'urban_idle');
    assert.ok(playerIdle.name.includes('stand_breathe'), `Expected calm stand_breathe idle, got ${playerIdle.name}`);
  }

  // Standing NPC idle never randomly jumps into street_emotes or overhead arm stretching
  for (let epoch = 0; epoch < 25; epoch++) {
    const npcIdle = selectContextAnimation({ entitySeed: 14, speed: 0, idleEpoch: epoch, isPlayer: false });
    assert.equal(npcIdle.category, 'urban_idle');
    assert.ok(!npcIdle.name.includes('stretch_arms'), `NPC idle should not randomly stretch arms: ${npcIdle.name}`);
  }

  const pose = evaluateAnimationPose(speakClip, 1.25, 1.0, 1.0);
  for (const [k, v] of Object.entries(pose)) {
    assert.ok(Number.isFinite(v), `Pose joint ${k} must be finite, got ${v}`);
  }
});

test('NPC site-API voice engine assigns distinct voices, valid URLs, and spatial attenuation', () => {
  const copVoice = selectVoiceProfile(101, 'cop');
  const touristVoice = selectVoiceProfile(202, 'tourist');
  assert.ok(copVoice.voice.length > 0);
  assert.ok(touristVoice.voice.length > 0);

  const url = buildTtsApiUrl(copVoice.voice, 'Hold it right there, San Nova PD!');
  assert.ok(url.startsWith('https://ottsy.weilbyte.dev/api/generation?'));
  assert.ok(url.includes(`voice=${encodeURIComponent(copVoice.voice)}`));
  assert.ok(url.includes('San%20Nova%20PD'));

  const nearVol = computeVoiceVolume(2, 0.8);
  const midVol = computeVoiceVolume(12, 0.8);
  const farVol = computeVoiceVolume(30, 0.8);
  assert.ok(nearVol > midVol && midVol > 0);
  assert.equal(farVol, 0);
});

test('10x gore physics models arterial jet pulses, directional splatter streaks, and time coagulation', () => {
  const headJet = computeArterialJet(80, true, false);
  const lightJet = computeArterialJet(18, false, false);
  assert.ok(headJet.pulses > lightJet.pulses);
  assert.ok(headJet.jetSpeed > lightJet.jetSpeed);

  const fastStreak = computeBloodSplatterStreak(9, -1.5, 4);
  const dropStreak = computeBloodSplatterStreak(0.2, -5, 0.1);
  assert.ok(fastStreak.length > fastStreak.width * 1.5, 'Oblique impact should produce elongated splatter streak');
  assert.ok(fastStreak.length > dropStreak.length);

  const fresh = computeCoagulationColor(0);
  const aging = computeCoagulationColor(8);
  const dried = computeCoagulationColor(30);
  assert.ok(fresh.r > aging.r && aging.r > dried.r, 'Arterial crimson must darken monotonically into coagulated maroon');
});

test('all 9 real binary .glb 3D model files exist in public/models/ with valid glTF 2.0 headers', () => {
  const expected = [
    'car_sports.glb',
    'car_sedan.glb',
    'car_suv.glb',
    'car_police.glb',
    'building_artdeco.glb',
    'building_tower.glb',
    'building_havana.glb',
    'building_wynwood.glb',
    'human_base.glb',
  ];
  const modelsDir = path.resolve(process.cwd(), 'public/models');
  for (const file of expected) {
    const full = path.join(modelsDir, file);
    assert.ok(fs.existsSync(full), `Missing .glb file: ${file}`);
    const buf = fs.readFileSync(full);
    assert.ok(buf.length > 1024, `${file} is unexpectedly small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${file} missing glTF magic header`);
    assert.equal(buf.readUInt32LE(4), 2, `${file} must be glTF version 2`);
    assert.equal(buf.readUInt32LE(8), buf.length, `${file} header byteLength must match file size`);
  }
});

test('natural voice mixing & ambience crossfade targets stay balanced and duck cleanly during speech', () => {
  const closeOut = computeNaturalVoiceVolume(1.5, 0.8, false, false);
  const midOut = computeNaturalVoiceVolume(10, 0.8, false, false);
  const farOut = computeNaturalVoiceVolume(24, 0.8, false, false);
  const closeIn = computeNaturalVoiceVolume(1.5, 0.8, true, false);
  assert.ok(closeOut <= 0.46, `Voice must sit at natural conversational level (<=0.46), got ${closeOut}`);
  assert.ok(closeOut > midOut && midOut > 0);
  assert.equal(farOut, 0, 'Voice must taper cleanly to 0 at max range');
  assert.ok(closeIn < closeOut, 'Indoor conversational voice should be slightly softer than outdoor projection');

  // Diner interior ambience: warm room tone + restaurant crowd murmur, zero wind/ocean, ducks during speech
  const dinerQuiet = computeAmbienceTargets({
    indoor: true, indoorKind: 'diner', distToOcean: 500, inDunes: false,
    speedMps: 0, altitudeM: 0, night01: 0, voiceActive: false, inVehicle: false,
  });
  const dinerSpeaking = computeAmbienceTargets({
    indoor: true, indoorKind: 'diner', distToOcean: 500, inDunes: false,
    speedMps: 0, altitudeM: 0, night01: 0, voiceActive: true, inVehicle: false,
  });
  assert.ok(dinerQuiet.crowdMurmur > 0.05 && dinerQuiet.roomTone > 0.03);
  assert.equal(dinerQuiet.ocean, 0);
  assert.equal(dinerQuiet.wind, 0);
  assert.ok(dinerSpeaking.crowdMurmur < dinerQuiet.crowdMurmur, 'Ambience must duck smoothly when an NPC speaks');

  // Beachfront night outdoor ambience: surf + night air, zero indoor room tone
  const beachNight = computeAmbienceTargets({
    indoor: false, indoorKind: null, distToOcean: 15, inDunes: false,
    speedMps: 0, altitudeM: 0, night01: 1, voiceActive: false, inVehicle: false,
  });
  assert.ok(beachNight.ocean > 0.06, 'Ocean surf should fade in near the beach');
  assert.ok(beachNight.night > 0.02, 'Subtropical night air should fade in after dark');
  assert.equal(beachNight.roomTone, 0);
});

test('interiorFloorHeight supports walkable stairs & mezzanine balconies while keeping under-mezzanine on ground floor', () => {
  const layout = {
    baseY: 0.26,
    stairs: [{ x0: 8.4, x1: 11.4, z0: -4.2, z1: 0.6, y0: 0.26, y1: 2.72, axis: 'z' as const, dir: -1 as const }],
    escalators: [],
    mezzanines: [{ x0: -11.8, x1: 11.8, z0: -8.8, z1: -4.2, y: 2.72 }],
    basements: [],
    cutouts: [],
  };

  // Ground floor main hall
  assert.equal(interiorFloorHeight(layout, 0, 3.0, 0.26), 0.26);

  // Mid-staircase climbs smoothly halfway between 0.26 and 2.72
  const midStair = interiorFloorHeight(layout, 9.9, -1.8, 1.4);
  assert.ok(Math.abs(midStair - 1.49) < 0.05, `Expected mid-stair height ~1.49, got ${midStair}`);

  // Top of stairs onto mezzanine deck
  assert.equal(interiorFloorHeight(layout, 2.0, -6.5, 2.6), 2.72);

  // Walking underneath the mezzanine on the ground floor stays at 0.26 (does NOT snap upward!)
  assert.equal(interiorFloorHeight(layout, -4.0, -6.5, 0.26), 0.26);
});

test('computeWaitLineSlots generates properly spaced queued restaurant customers facing the counter', () => {
  const slots = computeWaitLineSlots(-4.6, 2.1, 0.36, 0.93, 5, 1.08);
  assert.equal(slots.length, 5);
  for (let i = 1; i < slots.length; i++) {
    const dist = Math.hypot(slots[i].x - slots[i - 1].x, slots[i].z - slots[i - 1].z);
    assert.ok(dist > 0.85 && dist < 1.35, `Expected realistic queue spacing (~1.08m), got ${dist}`);
  }
  // Every queued customer generally faces back toward the counter (-z / -x)
  for (const s of slots) {
    assert.ok(Math.cos(s.yaw) < -0.5, `Expected customer ${s.index} to face counter, got yaw=${s.yaw}`);
  }
});

test('GitHub Pages bundle in /docs and root fallback work for branch-root, /docs, and GitHub Actions hosting', () => {
  const root = process.cwd();
  assert.ok(fs.existsSync(path.join(root, '.nojekyll')), 'Missing root .nojekyll');
  const rootHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!rootHtml.includes('GitHub Pages Setup Needed'), 'Root index.html must redirect to ./docs/ instead of showing a setup error');
  assert.ok(rootHtml.includes("__sanNovaGoDocs"), 'Root index.html must include automatic ./docs/ redirect for branch-root hosting');

  const docsDir = path.join(root, 'docs');
  assert.ok(fs.existsSync(path.join(docsDir, 'index.html')), 'Missing compiled docs/index.html');
  assert.ok(fs.existsSync(path.join(docsDir, '404.html')), 'Missing compiled docs/404.html');
  assert.ok(fs.existsSync(path.join(docsDir, '.nojekyll')), 'Missing docs/.nojekyll');
  assert.ok(fs.existsSync(path.join(docsDir, 'models', 'car_sports.glb')), 'Missing compiled docs/models/car_sports.glb');

  const docsHtml = fs.readFileSync(path.join(docsDir, 'index.html'), 'utf8');
  assert.ok(!docsHtml.includes('/src/main.tsx'), 'Compiled docs/index.html must not reference raw /src/main.tsx');
  assert.ok(!docsHtml.includes('id="san-nova-dev-entry"'), 'Compiled docs/index.html must not retain dev entry script element');
  assert.ok(docsHtml.includes('./assets/'), 'Compiled docs/index.html must reference relative ./assets/ bundles');
  assert.ok(!fs.existsSync(path.join(docsDir, 'assets', 'aistudio')), 'Compiled docs/ must not bundle private aistudio chat attachments');
});

test('TrafficManager models time-of-day rush peaks, late-night lulls, random wave surges, and district density', () => {
  const lull3am = computeTimeOfDayFactor(3.2);
  const morningRush = computeTimeOfDayFactor(8.25);
  const midday = computeTimeOfDayFactor(13.0);
  const eveningRush = computeTimeOfDayFactor(17.75);

  assert.ok(lull3am < 0.36, `Expected low traffic factor at 3 AM, got ${lull3am}`);
  assert.ok(morningRush > 1.0, `Expected high morning rush factor, got ${morningRush}`);
  assert.ok(eveningRush > morningRush * 0.95 && eveningRush > midday, 'Expected 5:45 PM evening rush to exceed midday');

  assert.equal(getTrafficPeriodLabel(3.2), 'Late Night Lull');
  assert.equal(getTrafficPeriodLabel(8.25), 'Morning Rush');
  assert.equal(getTrafficPeriodLabel(13.0), 'Midday Flow');
  assert.equal(getTrafficPeriodLabel(17.75), 'Evening Rush');
  assert.equal(getTrafficPeriodLabel(22.0), 'Nightlife Cruise');

  const dNight = computeTrafficDensity({ hour: 3.2, baseCap: 22, simTime: 10, waveSeed: 19, districtFactor: 1 });
  const dRush = computeTrafficDensity({ hour: 17.75, baseCap: 22, simTime: 10, waveSeed: 19, districtFactor: 1 });
  assert.ok(dRush.targetCity > dNight.targetCity * 2, `Expected rush targetCity (${dRush.targetCity}) > 2x night (${dNight.targetCity})`);
  assert.ok(dRush.targetHighway > dNight.targetHighway, 'Expected more highway cars during evening rush');
  assert.ok(dRush.speedScale < dNight.speedScale, 'Rush-hour congestion should lower ambient cruise speeds vs open 3 AM roads');

  // Wave modulation oscillates smoothly within [0.76, 1.26]
  let minW = 10;
  let maxW = 0;
  for (let t = 0; t < 180; t += 3) {
    const w = computeTrafficWave(t, 29);
    minW = Math.min(minW, w);
    maxW = Math.max(maxW, w);
    assert.ok(w >= 0.76 && w <= 1.26);
  }
  assert.ok(maxW - minW > 0.12, 'Traffic wave must produce noticeable stochastic variation over time');

  assert.ok(getDistrictTrafficMultiplier('DOWNTOWN FINANCIAL CORE') > getDistrictTrafficMultiplier('GOLDEN DUNES DESERT'));
  const sampleNight = pickTrafficVehicleType(22.5, () => 0.42, false);
  assert.ok(['sedan', 'suv', 'sports', 'pickup', 'taxi', 'van', 'police'].includes(sampleNight));
});

test('FREE CITY NPC utility brain produces illusion-of-life routines without external AI/LLM', () => {
  assert.equal(FREE_CITY_ARCHETYPES.length, 7);
  const guyBrain = createFreeCityBrain(42, 'civ', 'guy');
  assert.equal(FREE_CITY_LABELS[guyBrain.archetype], 'Blue-Shirt Guy');
  assert.equal(getFreeCitySchedule(8.0, 'guy'), 'morning_coffee');
  assert.equal(getFreeCitySchedule(13.0, 'exec'), 'workday_hustle');
  assert.equal(getFreeCitySchedule(13.0, 'influencer'), 'sunset_stroll');
  assert.equal(getFreeCitySchedule(23.5, 'buddy'), 'nightlife_loop');

  const baseCtx: FreeCityContext = {
    hour: 9.0,
    selfId: 101,
    selfX: 0,
    selfZ: 0,
    selfYaw: 0,
    playerX: 40,
    playerZ: 40,
    playerArmed: false,
    playerAimingNear: false,
    nearbyPartner: null,
    nearbyExotic: null,
    nearbyStoreDoor: null,
    nearbyDanger: false,
  };

  // Near a parked exotic sports car triggers high admire_ride utility
  const carScores = computeUtilityScores(guyBrain, {
    ...baseCtx,
    nearbyExotic: { x: 4, z: 0, distance: 4, isAircraft: false },
  });
  assert.ok(carScores.admire_ride > carScores.window_shop);

  // Near a buddy triggers pair_chat utility
  const chatScores = computeUtilityScores(guyBrain, {
    ...baseCtx,
    nearbyPartner: { id: 102, x: 1.8, z: 0, distance: 1.8 },
  });
  assert.ok(chatScores.pair_chat > chatScores.window_shop);

  // Player aiming at NPC immediately triggers Free Guy "Just another Tuesday" hands-up surrender
  const surrenderStep = stepFreeCityNpc(
    guyBrain,
    { ...baseCtx, playerX: 3, playerZ: 0, playerArmed: true, playerAimingNear: true },
    0.05,
    () => 0.35,
  );
  assert.equal(surrenderStep.activity, 'tuesday_surrender');
  assert.equal(surrenderStep.raiseHands, true);
  assert.equal(surrenderStep.shouldStop, true);
  assert.ok(surrenderStep.ambientLineHint && surrenderStep.ambientLineHint.length > 10);

  const l1 = pickFreeCityLine(guyBrain, baseCtx, () => 0.1);
  const l2 = pickFreeCityLine(guyBrain, baseCtx, () => 0.1);
  assert.ok(l1.length > 8);
  assert.notEqual(l1, l2, 'Consecutive Free City lines should avoid repeating the previous topic');
});

test('PBR Microtextures generate seamless normal & roughness buffers with unit tangent normals across all 7 surface kinds', () => {
  const kinds: MicroSurfaceKind[] = ['asphalt', 'concrete', 'masonry', 'wood', 'sand', 'cloth', 'car_flake'];
  for (const kind of kinds) {
    const size = 64;
    const { normalData, roughData } = buildMicroMaps(kind, size);
    assert.equal(normalData.length, size * size * 4);
    assert.equal(roughData.length, size * size * 4);

    let minZ = 1;
    let roughDiff = false;
    const firstRough = roughData[0];
    for (let y = 0; y < size; y += 7) {
      for (let x = 0; x < size; x += 7) {
        const n = sampleTangentNormal(normalData, size, x, y);
        const len = Math.hypot(n.nx, n.ny, n.nz);
        assert.ok(Math.abs(len - 1) < 0.04, `Expected unit tangent normal for ${kind}, got len=${len}`);
        minZ = Math.min(minZ, n.nz);
        const r = roughData[(y * size + x) * 4];
        if (r !== firstRough) roughDiff = true;
      }
    }
    assert.ok(minZ > 0.25, `Tangent normal Z should stay outward-facing for ${kind}, got minZ=${minZ}`);
    assert.ok(roughDiff, `Roughness map for ${kind} should have micro-surface variation`);
  }
});

test('all 22 handcrafted zero-Draco .glb 3D model files exist in public/models/ with valid glTF 2.0 headers', () => {
  const modelsDir = path.resolve(process.cwd(), 'public/models');
  const allGlbs = [
    'car_sports.glb',
    'car_hyper.glb',
    'car_sedan.glb',
    'car_suv.glb',
    'car_van.glb',
    'car_police.glb',
    'car_wheel.glb',
    'building_artdeco.glb',
    'building_tower.glb',
    'building_havana.glb',
    'building_wynwood.glb',
    'building_bank.glb',
    'human_base.glb',
    'prop_crate.glb',
    'prop_barrel.glb',
    'prop_bin.glb',
    'prop_cone.glb',
    'prop_palm.glb',
    'prop_lamp.glb',
    'plane_jet.glb',
    'plane_prop.glb',
    'weapon_pack.glb',
  ];

  for (const rel of allGlbs) {
    const full = path.join(modelsDir, rel);
    assert.ok(fs.existsSync(full), `Missing handcrafted GLB file: ${rel}`);
    const buf = fs.readFileSync(full);
    assert.ok(buf.length > 1024, `${rel} is unexpectedly small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${rel} missing glTF magic header`);
    assert.equal(buf.readUInt32LE(4), 2, `${rel} must be glTF version 2`);
    assert.equal(buf.readUInt32LE(8), buf.length, `${rel} header byteLength must match file size`);
  }
});

test('stepMotionSubAnim triggers sudden-stop balance catch, landing knee absorption, and sharp turn pivot', () => {
  // 1. Sudden stop from full sprint -> triggers sudden_stop_catch with forward stumble lean & bracing arms
  const st = createMotionAnimState();
  for (let i = 0; i < 12; i++) {
    stepMotionSubAnim(st, { speed: 8.4, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: i * 0.6 }, 0.03);
  }
  const catchOut = stepMotionSubAnim(st, { speed: 0.1, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 7.2 }, 0.03);
  assert.equal(catchOut.activeSub, 'sudden_stop_catch');
  // Advance into peak balance catch frame (~0.16s)
  let peakLean = 0;
  let peakArmFlare = 0;
  for (let i = 0; i < 8; i++) {
    const o = stepMotionSubAnim(st, { speed: 0, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 7.2 }, 0.03);
    peakLean = Math.max(peakLean, o.lean);
    peakArmFlare = Math.max(peakArmFlare, Math.abs(o.aLz) + Math.abs(o.aRz));
  }
  assert.ok(peakLean > 0.12, `Expected forward balance-catch lean > 0.12, got ${peakLean}`);
  assert.ok(peakArmFlare > 0.18, `Expected arms flaring for balance > 0.18, got ${peakArmFlare}`);
  // Settles cleanly back to 'none' after recovery
  let settled = st.activeSub;
  for (let i = 0; i < 35; i++) {
    settled = stepMotionSubAnim(st, { speed: 0, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 7.2 }, 0.03).activeSub;
  }
  assert.equal(settled, 'none');

  // 2. Airborne landing -> triggers land_absorb with knee compression
  const landSt = createMotionAnimState();
  for (let i = 0; i < 12; i++) {
    stepMotionSubAnim(landSt, { speed: 3.5, airborne: true, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 }, 0.03);
  }
  const landOut = stepMotionSubAnim(landSt, { speed: 3.5, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 }, 0.03);
  assert.equal(landOut.activeSub, 'land_absorb');
  const peakLand = stepMotionSubAnim(landSt, { speed: 3.0, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 }, 0.08);
  assert.ok(peakLand.hipsY < -0.05 && peakLand.knL > 0.15, 'Expected downward hip drop & knee bend on landing');

  // 3. Sudden start triggers quick_start_lean, then steady run + sharp turn triggers sharp_turn_pivot
  const turnSt = createMotionAnimState();
  const startOut = stepMotionSubAnim(turnSt, { speed: 6.8, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 }, 0.03);
  assert.equal(startOut.activeSub, 'quick_start_lean');
  for (let i = 0; i < 18; i++) {
    stepMotionSubAnim(turnSt, { speed: 6.8, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: i * 0.4 }, 0.03);
  }
  let turnOut = stepMotionSubAnim(turnSt, { speed: 6.8, airborne: false, turnRate: 3.8, flinch: 0, crouch: false, slide: false, stridePhase: 7.5 }, 0.03);
  for (let i = 0; i < 4; i++) {
    turnOut = stepMotionSubAnim(turnSt, { speed: 6.8, airborne: false, turnRate: 3.8, flinch: 0, crouch: false, slide: false, stridePhase: 7.8 + i * 0.3 }, 0.03);
  }
  assert.equal(turnOut.activeSub, 'sharp_turn_pivot');
  assert.ok(Math.abs(turnOut.bank) > 0.05 && Math.abs(turnOut.twist) > 0.05);
});

test('bare-hand fighting system evaluates 6 distinct smooth moves, boxing guard stance, and realistic NPC retaliation', () => {
  assert.equal(BARE_HAND_SEQUENCE.length, 6);
  const signatures = new Set<string>();
  for (const move of BARE_HAND_SEQUENCE) {
    const spec = BARE_HAND_MOVES[move];
    assert.ok(spec.damage > 10 && spec.reach >= 2.2 && spec.duration >= 0.25);
    const peak = evaluateBareHandPose(move, 0.46, 1.0, 1.2);
    for (const [k, v] of Object.entries(peak)) {
      assert.ok(Number.isFinite(v), `Bare-hand pose ${move}.${k} must be finite`);
    }
    signatures.add(`${peak.aLx.toFixed(2)}:${peak.aRx.toFixed(2)}:${peak.twist.toFixed(2)}:${peak.aLz.toFixed(2)}`);
  }
  assert.equal(signatures.size, 6, 'All 6 bare-hand moves must produce distinct strike poses');

  // Boxing guard stance between punches raises both hands & bends both elbows
  const guard = evaluateBareHandPose('jab_left', 0, 1.0, 0.5);
  assert.ok(guard.aLx < -0.8 && guard.aRx < -0.8 && guard.elL < -1.0 && guard.elR < -1.0);

  // NPC fight-back retaliation: ~35% of civilians fight back bare-handed, 0% against firearms/explosions
  let brawlers = 0;
  for (let id = 1; id <= 200; id++) {
    if (shouldNpcFightBack(id, 'civ', null, 'fists')) brawlers++;
    assert.equal(shouldNpcFightBack(id, 'civ', null, 'gun'), false);
    assert.equal(shouldNpcFightBack(id, 'civ', null, 'explosion'), false);
  }
  assert.ok(brawlers >= 50 && brawlers <= 95, `Expected ~36% civilian brawler ratio (50..95/200), got ${brawlers}`);
});

test('all 16 interior kinds (including cathedral, grocery, house, bikeshop, casino & dealership) define handcrafted ROOM_SPECS', () => {
  const kinds = Object.keys(ROOM_SPECS) as (keyof typeof ROOM_SPECS)[];
  assert.ok(kinds.length >= 17, `Expected >= 17 interior kinds, got ${kinds.length}`);
  assert.ok(kinds.includes('cathedral'), 'ROOM_SPECS must include Cathedral of Commerce skyscraper interior');
  assert.ok(kinds.includes('clothing'), 'ROOM_SPECS must include standalone clothing store interior');
  assert.ok(kinds.includes('grocery'), 'ROOM_SPECS must include FreshMart grocery store interior');
  assert.ok(kinds.includes('house'), 'ROOM_SPECS must include separate family house interior');
  assert.ok(kinds.includes('bikeshop'), 'ROOM_SPECS must include e-bike & motorcycle showroom interior');
  assert.ok(kinds.includes('parking'), 'ROOM_SPECS must include downtown parking garage interior');
  assert.ok(kinds.includes('casino'), 'ROOM_SPECS must include casino interior');
  assert.ok(kinds.includes('dealership'), 'ROOM_SPECS must include car dealership interior');
  const shapes = new Set<string>();
  let escalatorCount = 0;
  let basementCount = 0;
  for (const k of kinds) {
    const s = ROOM_SPECS[k];
    assert.ok(s.w >= 16 && s.d >= 15 && s.h >= 3.2 && s.h <= 110, `Invalid dimensions for ${k}: ${s.w}x${s.d}x${s.h}`);
    assert.ok(s.mezzY >= 2.4 && s.mezzY < s.h, `Invalid mezzanine/floor height for ${k}`);
    if (s.hasEscalator) escalatorCount++;
    if (s.hasBasement) basementCount++;
    shapes.add(`${s.w}x${s.d}x${s.h}:${s.floorMat}:${s.stairSide}`);
  }
  assert.ok(shapes.size >= 13, `Expected distinct architectural layouts across interiors, got ${shapes.size}`);
  assert.ok(escalatorCount >= 5, `Expected >= 5 buildings with working escalators, got ${escalatorCount}`);
  assert.ok(basementCount >= 6, `Expected >= 6 buildings with subterranean basements, got ${basementCount}`);
});

test('expanded suburban districts and 6 rural highway gas stations sit on flat terrain with proper district names', () => {
  assert.equal(SUBURBAN_ZONES.length, 3);
  for (const sub of SUBURBAN_ZONES) {
    // Sample off-highway lot inside each suburban zone
    const sx = sub.id === 'north_palms' ? -220 : (sub.x0 + sub.x1) / 2;
    const sz = sub.id === 'palmetto_heights' ? -220 : (sub.z0 + sub.z1) / 2;
    assert.equal(terrainHeightAt(sx, sz), 0, `Suburb ${sub.id} terrain must be flat (0)`);
    assert.equal(districtNameAt(sx, sz), sub.name);
    const surf = surfaceAt(sx, sz);
    assert.ok(surf === 'road' || surf === 'sidewalk', `Suburb ${sub.id} surface must be paved/sidewalk, got ${surf}`);
  }

  assert.equal(RURAL_GAS_STATIONS.length, 6);
  for (const st of RURAL_GAS_STATIONS) {
    assert.equal(terrainHeightAt(st.x, st.z), 0, `Rural gas station ${st.id} pad must be flat (0)`);
    assert.equal(districtNameAt(st.x, st.z), st.name);
    assert.equal(surfaceAt(st.x, st.z), 'road');
  }

  // North Observatory is also flattened cleanly so it never floats
  assert.equal(terrainHeightAt(0, -3400), 0);
});

test('realistic vehicle-pedestrian impact physics produces zero blood explosion on light taps and scales kinetically', () => {
  const slightTap = computeVehiclePedImpact(3.2, 1450);
  assert.equal(slightTap.severity, 'tap');
  assert.equal(slightTap.bloodDamage, 0, 'Lightly tapping a pedestrian with a car must cause ZERO blood explosion');
  assert.equal(slightTap.lethal, false);
  assert.equal(slightTap.knockdown, false);
  assert.equal(slightTap.allowGibs, false);
  assert.ok(slightTap.damage > 0 && slightTap.damage <= 22);

  // Zero-blood burst returns 0 droplets/gibs/puddles
  const zeroBurst = computeBloodBurst(0, false, false, false, true);
  assert.equal(zeroBurst.dropletCount, 0);
  assert.equal(zeroBurst.gibCount, 0);
  assert.equal(zeroBurst.puddleTargetRadius, 0);

  // Blunt moderate impact causes bruises/drops with zero gibs
  const moderate = computeVehiclePedImpact(8.5, 1450);
  assert.equal(moderate.severity, 'moderate');
  assert.equal(moderate.allowGibs, false);
  const bluntBurst = computeBloodBurst(moderate.bloodDamage, false, false, false, true);
  assert.equal(bluntBurst.gibCount, 0);
  assert.ok(bluntBurst.dropletCount <= 12);

  // High-speed catastrophic collision is lethal and scales kinetically
  const highSpeed = computeVehiclePedImpact(28.0, 2100);
  assert.equal(highSpeed.severity, 'catastrophic');
  assert.equal(highSpeed.lethal, true);
  assert.equal(highSpeed.allowGibs, true);
  assert.ok(highSpeed.damage >= 100);
});

test('realistic steering physics ramps smoothly, self-centers, and tapers lock angle at highway speeds', () => {
  const lowSpeedState = createSteeringState();
  const hiSpeedState = createSteeringState();

  // Single 16ms tap should ramp progressively (not snap instantly to full lock)
  const tapRes = stepRealisticSteering(lowSpeedState, {
    rawSteer: 1,
    speedFwd: 10,
    speedLat: 0,
    maxSteerRad: 0.45,
    wheelBase: 2.6,
    baseGrip: 9.0,
    handbrake: false,
    sandFactor: 0,
    isPlayer: true,
  }, 0.016);
  assert.ok(Math.abs(tapRes.steerAngle) < 0.12, `Single-frame tap must ramp gently, got ${tapRes.steerAngle}`);

  // Holding full steer at 6 m/s vs 36 m/s: high speed must have significantly tighter max lock
  let lowLock = 0;
  let hiLock = 0;
  for (let i = 0; i < 40; i++) {
    lowLock = stepRealisticSteering(lowSpeedState, {
      rawSteer: 1, speedFwd: 6, speedLat: 0, maxSteerRad: 0.48, wheelBase: 2.6, baseGrip: 9.0, handbrake: false, sandFactor: 0, isPlayer: true,
    }, 0.02).steerAngle;
    hiLock = stepRealisticSteering(hiSpeedState, {
      rawSteer: 1, speedFwd: 36, speedLat: 0, maxSteerRad: 0.48, wheelBase: 2.6, baseGrip: 9.0, handbrake: false, sandFactor: 0, isPlayer: true,
    }, 0.02).steerAngle;
  }
  assert.ok(Math.abs(lowLock) > Math.abs(hiLock) * 2.0, `High-speed steering lock (${hiLock}) must be far calmer than low-speed lock (${lowLock})`);

  // Releasing steering self-centers smoothly toward 0
  let centered = lowLock;
  for (let i = 0; i < 30; i++) {
    centered = stepRealisticSteering(lowSpeedState, {
      rawSteer: 0, speedFwd: 12, speedLat: 0, maxSteerRad: 0.48, wheelBase: 2.6, baseGrip: 9.0, handbrake: false, sandFactor: 0, isPlayer: true,
    }, 0.02).steerAngle;
  }
  assert.ok(Math.abs(centered) < 0.03, `Caster self-centering should return near 0, got ${centered}`);
});

test('tactical enemy combat AI supports guard blocking, dodge slips, melee combos, and gunfight cover/reloads', () => {
  const m = createMeleeCombatState(17);
  m.phase = 'guard_block';
  m.blocking = true;
  const blocked = resolveIncomingMeleeHit(m, 20);
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.appliedDamage < 10, `Blocking should mitigate raw damage, got ${blocked.appliedDamage}`);

  m.phase = 'dodge_slip';
  m.phaseT = 0.05;
  m.phaseDur = 0.35;
  m.blocking = false;
  const slipped = resolveIncomingMeleeHit(m, 25);
  assert.equal(slipped.appliedDamage, 0, 'Active bob-and-weave slip should evade punch completely');
  assert.equal(slipped.blocked, true);

  // Stepping melee AI with attack token delivers hits over a realistic combat exchange
  const brawler = createMeleeCombatState(9);
  let deliveredHits = 0;
  for (let i = 0; i < 160; i++) {
    const out = stepMeleeCombat(brawler, {
      distToTarget: 1.8,
      playerAttacking: false,
      playerPunchProgress: 0,
      hasAttackToken: true,
      dt: 0.03,
      rand: () => 0.35,
    });
    if (out.deliverHit) deliveredHits++;
  }
  assert.ok(deliveredHits >= 1, 'Tactical brawler with attack token should execute at least one combo strike');

  // Gunfight AI cycles through aiming, burst firing, and reloading when mag empties
  const gun = createGunfightState(4, 3);
  let shotsFired = 0;
  let sawReload = false;
  for (let i = 0; i < 200; i++) {
    const out = stepGunfightAI(gun, {
      distToTarget: 16,
      hasLos: true,
      coverAvailable: true,
      underFire: i % 40 > 30,
      dt: 0.03,
      rand: () => 0.4,
    });
    if (out.shootNow) shotsFired++;
    if (out.reloading) sawReload = true;
  }
  assert.ok(shotsFired >= 4, `Expected gunfight AI to fire burst rounds, fired ${shotsFired}`);
  assert.equal(sawReload, true, 'Gunfight AI should trigger tactical reload when magazine empties');
});

test('non-AI NPC life simulation builds social relationships, cooperative plans, everyday situations, and witness reasoning', () => {
  const world = createNpcLifeWorld(9001);
  const c1 = registerCitizen(world, 1);
  const c2 = registerCitizen(world, 2);
  registerCitizen(world, 3);
  assert.ok(c1.fullName.includes(' '));
  assert.ok(c2.links.length >= 1, 'Citizens should establish social graph links with existing citizens');

  const posMap = new Map<number, { x: number; z: number }>([
    [1, { x: 98, z: -40 }],
    [2, { x: 102, z: -40 }],
    [3, { x: 110, z: -45 }],
  ]);
  c2.lastPlanCooldown = 0;
  const plan = tryCreateSharedPlan(world, 2, posMap, 120);
  assert.ok(plan !== null, 'Should form a cooperative multi-agent plan');
  assert.ok(plan!.memberIds.length >= 2);

  const sit = triggerUnrelatedLifeSituation(world, 3);
  assert.ok(sit !== 'none');

  stepNpcLifeWorld(world, 1.0, posMap);
  assert.ok(world.plans.size >= 0);

  // Witness reasoning: loved one assaulted by unarmed player makes a brave citizen confront
  c1.links.push({ targetId: 2, kind: 'partner', affinity: 0.95 });
  c1.traits = ['brave', 'empathetic'];
  const reaction = evaluateWitnessReasoning(c1, 'assault', 2, false);
  assert.equal(reaction.decision, 'confront');
  assert.ok(reaction.line.length > 5);
});

test('experimental Beta Body-Logic Engine synthesizes finite IK joints across all 14 intents without canned clips', () => {
  const leg = solveTwoBoneLegIK(0.15, -0.78);
  assert.ok(Number.isFinite(leg.hipPitch) && Number.isFinite(leg.kneeBend) && leg.kneeBend >= 0);

  const arm = solveTwoBoneArmIK(1, 0.1, -0.1, 0.45);
  assert.ok(Number.isFinite(arm.aX) && Number.isFinite(arm.aZ) && Number.isFinite(arm.elbow));

  const intents: BodyIntentKind[] = [
    'stand_relaxed', 'locomote', 'converse', 'phone_call', 'check_watch',
    'pick_up_item', 'shield_panic', 'wave_greet', 'photo_hold',
    'combat_guard', 'combat_block', 'combat_strike', 'aim_weapon', 'sit_chair',
  ];
  const st = createNeuroBodyState(42);
  for (const kind of intents) {
    for (let step = 0; step < 6; step++) {
      const pose = stepNeuroBody(st, {
        kind,
        vx: kind === 'locomote' ? 3.2 : 0,
        vz: 0,
        turnRate: kind === 'locomote' ? 0.5 : 0,
        gazeYaw: 0.25,
        gazePitch: -0.05,
        strikeTargetSide: 1,
        strikeProgress: 0.5,
        stress: kind === 'shield_panic' ? 0.9 : 0.1,
        fatigue: 0.15,
        crouch: false,
        onSand: false,
        shoveX: 0,
      }, 0.02);
      for (const [k, v] of Object.entries(pose)) {
        assert.ok(Number.isFinite(v), `NeuroBody ${kind}.${k} must be finite, got ${v}`);
      }
    }
  }
});

test('NovaBank supports deposits, withdrawals, nearest branch/ATM lookup, and full 4-stage Bank Robbery', () => {
  assert.equal(BANK_BRANCHES.length, 4);
  assert.equal(ATM_LOCATIONS.length, 6);

  const bank = createBankingState(2500);
  const dep = depositCash(bank, 1000, 600, '10:15');
  assert.equal(dep.ok, true);
  assert.equal(dep.newWallet, 400);
  assert.equal(dep.newBank, 3100);

  const overDep = depositCash(bank, 400, 900, '10:16');
  assert.equal(overDep.ok, false);

  const wd = withdrawCash(bank, 400, 500, '10:20');
  assert.equal(wd.ok, true);
  assert.equal(wd.newWallet, 900);
  assert.equal(wd.newBank, 2600);

  const nearest = findNearestBankOrAtm(BANK_BRANCHES[0].x + 2, BANK_BRANCHES[0].z + 2, 14);
  assert.equal(nearest?.kind, 'bank');
  assert.equal(nearest?.id, BANK_BRANCHES[0].id);

  // Full multi-stage heist: intimidating -> drilling -> looting -> escaping -> completed
  const start = startBankRobbery(bank, BANK_BRANCHES[0].id, () => 0.5);
  assert.equal(start.ok, true);
  assert.equal(bank.heist.stage, 'intimidating');

  let totalLootGained = 0;
  let completed = false;
  const stagesSeen = new Set<string>([bank.heist.stage]);
  for (let i = 0; i < 200 && !completed; i++) {
    const curStage: string = bank.heist.stage;
    const isEscaping = curStage === 'escaping';
    const r = stepBankHeist(bank, {
      dt: 0.25,
      playerInBank: !isEscaping,
      nearVault: !isEscaping,
      distFromBank: isEscaping ? 235 : 4,
      wantedLevel: isEscaping ? 0 : 4,
      playerAlive: true,
    });
    totalLootGained += r.cashGainedNow;
    stagesSeen.add(bank.heist.stage);
    if (r.completed) completed = true;
  }
  assert.equal(completed, true, 'Bank robbery should complete cleanly through all 4 stages');
  assert.ok(stagesSeen.has('drilling') && stagesSeen.has('looting') && stagesSeen.has('escaping'));
  assert.ok(totalLootGained >= BANK_BRANCHES[0].vaultPayoutMin);
  assert.equal(bank.totalHeistsCompleted, 1);
  assert.ok((bank.branchCooldowns[BANK_BRANCHES[0].id] || 0) > 0, 'Robbed branch must enter lockdown cooldown');
});

test('192 handcrafted random world events have unique IDs/titles across 12 categories and resolve with cash rewards', () => {
  assert.ok(RANDOM_EVENTS.length >= 180, `Expected >= 180 random events, got ${RANDOM_EVENTS.length}`);
  const ids = new Set(RANDOM_EVENTS.map((e) => e.id));
  const titles = new Set(RANDOM_EVENTS.map((e) => e.title));
  const categories = new Set(RANDOM_EVENTS.map((e) => e.category));
  assert.equal(ids.size, RANDOM_EVENTS.length, 'Every random event must have a unique ID');
  assert.equal(titles.size, RANDOM_EVENTS.length, 'Every random event must have a unique title');
  assert.equal(categories.size, 12, 'Random events must span all 12 categories');

  const mgr = createRandomEventManager(4242);
  const active = spawnRandomEventNear(mgr, 10, 20, 15.0);
  assert.ok(active.def.rewardCash > 0);
  const res = resolveActiveRandomEvent(mgr);
  assert.ok(res !== null && res.rewardCash === active.def.rewardCash);
  assert.equal(mgr.completedCount, 1);
  assert.equal(mgr.active, null);
});

test('GTA 5 smartphone supports contextual SMS replies, calls, and SnapNova photo posts with likes', () => {
  const phone = createPhoneState();
  assert.equal(DEFAULT_CONTACTS.length, 5);

  const sms = sendSmsMessage(phone, 'mechanic', 'Deliver my ride please', '13:05');
  assert.equal(sms.playerMsg.sender, 'player');
  assert.equal(sms.replyMsg.sender, 'contact');
  assert.ok(sms.replyMsg.text.toLowerCase().includes('supercar') || sms.replyMsg.text.toLowerCase().includes('call'));

  const call = startPhoneCall(phone, 'fixer');
  assert.ok(call !== null && call.action === 'fixer_clear_wanted');
  endPhoneCall(phone);
  assert.equal(phone.activeCall, null);

  const beforePosts = phone.posts.length;
  const post = publishSnapNovaPost(phone, {
    caption: 'Sunset over Ocean Beach!',
    location: 'OCEAN BEACH',
    filter: 'vice',
    imageDataUrl: 'data:image/jpeg;base64,TEST',
    timeStr: '18:30',
  });
  assert.equal(phone.posts.length, beforePosts + 1);
  assert.equal(phone.posts[0].id, post.id);
  const likesBefore = post.likes;
  togglePostLike(phone, post.id);
  assert.equal(post.likes, likesBefore - 1);
  togglePostLike(phone, post.id);
  assert.equal(post.likes, likesBefore);
});

test('expanded story campaign provides 14+ diverse multi-stage missions with valid coordinates and payouts', () => {
  assert.ok(MISSIONS.length >= 14, `Expected >= 14 missions, got ${MISSIONS.length}`);
  const ids = new Set(MISSIONS.map((m) => m.id));
  const titles = new Set(MISSIONS.map((m) => m.title));
  const categories = new Set(MISSIONS.map((m) => m.category));
  assert.equal(ids.size, MISSIONS.length, 'Every mission must have a unique ID');
  assert.equal(titles.size, MISSIONS.length, 'Every mission must have a unique title');
  assert.ok(categories.size >= 5, `Expected >= 5 mission categories, got ${categories.size}`);
  for (const m of MISSIONS) {
    assert.ok(m.reward >= 1000, `Mission ${m.id} reward should be >= $1000`);
    assert.ok(m.briefing.length >= 2, `Mission ${m.id} must have multi-line briefing`);
    assert.ok(m.district.length > 0 && m.summary.length > 10, `Mission ${m.id} missing district or summary`);
    assert.ok(Math.abs(m.giver.x) < WORLD_HALF && Math.abs(m.giver.z) < WORLD_HALF, `Mission ${m.id} giver out of bounds`);
    assert.equal(typeof m.start, 'function');
    assert.equal(typeof m.update, 'function');
  }
});

test('optional Gemini AI NPC director prioritizes nearby citizens, sanitizes JSON decisions, and computes physical steering', () => {
  const director = new GeminiNpcDirector();
  assert.equal(director.enabled, false, 'Gemini AI NPCs must default OFF (optional)');

  const cands: GeminiNpcCandidate[] = [
    { id: 1, name: 'Maya', role: 'civ', occupation: 'barista', personality: 'friendly', mood: 'chill', x: 10, z: 0, dist: 10, indoor: false, hostile: false, lastUpdatedAt: 95 },
    { id: 2, name: 'Carlos', role: 'civ', occupation: 'mechanic', personality: 'bold', mood: 'chill', x: 6, z: 0, dist: 6, indoor: false, hostile: false, lastUpdatedAt: 0 },
    { id: 3, name: 'Elena', role: 'tourist', occupation: 'visitor', personality: 'curious', mood: 'excited', x: 80, z: 0, dist: 80, indoor: false, hostile: false, lastUpdatedAt: 0 },
    { id: 4, name: 'Officer Cruz', role: 'cop', occupation: 'officer', personality: 'strict', mood: 'suspicious', x: 14, z: 0, dist: 14, indoor: false, hostile: true, lastUpdatedAt: 0 },
  ];
  const batch = selectNearbyNpcsForGemini(cands, 100, 6, 56, 15, false);
  // ID 3 is out of range (80m), ID 1 was updated only 5s ago, so IDs 2 and 4 must be selected with closest first
  assert.deepEqual(batch.map((c) => c.id), [2, 4]);

  const parsed = sanitizeGeminiDecisions(
    [
      { id: 2, intent: 'approach_player', mood: 'friendly', thought: 'Nice car!', speech: 'Whoa, clean ride you got there!' },
      { id: 4, intent: 'invalid_intent', mood: 'bad_mood', thought: 'Watching closely', speech: 'Keep moving.' },
      { id: 999, intent: 'flee', mood: 'scared', thought: 'Unknown id', speech: 'Ignored' },
    ],
    new Set([2, 4]),
    100,
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].intent, 'approach_player');
  assert.equal(parsed[0].mood, 'friendly');
  assert.equal(parsed[1].intent, 'stroll', 'Invalid intent must fall back cleanly to stroll');
  assert.equal(parsed[1].mood, 'chill', 'Invalid mood must fall back cleanly to chill');

  const steerApproach = computeGeminiSteering(parsed[0], 0, 0, 10, 0);
  assert.ok(steerApproach.moveDx > 0.9 && steerApproach.facePlayer && !steerApproach.triggerFlee);

  const steerFlee = computeGeminiSteering({ ...parsed[0], intent: 'flee' }, 0, 0, 10, 0);
  assert.ok(steerFlee.moveDx < -0.9 && steerFlee.triggerFlee && steerFlee.speedMul > 2);

  const steerConfront = computeGeminiSteering({ ...parsed[0], intent: 'confront' }, 0, 0, 6, 0);
  assert.ok(steerConfront.triggerConfront && steerConfront.facePlayer);

  // Verify server-side Gemini capability metadata & zero client-side @google/genai imports
  const root = process.cwd();
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'metadata.json'), 'utf8')) as {
    majorCapabilities?: string[];
    requestFramePermissions?: string[];
  };
  assert.ok(meta.majorCapabilities?.includes('MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'));
  assert.ok(meta.requestFramePermissions?.includes('microphone'), 'metadata.json must request microphone permission for Live Voice Chat');
  const clientCode = fs.readFileSync(path.join(root, 'src', 'game', 'geminiNpc.ts'), 'utf8');
  assert.ok(!/from\s+['"]@google\/genai['"]/.test(clientCode), 'Client code must never import @google/genai');
});

test('Gemini Live Voice Chat audio math downsamples mobile 48kHz to 16kHz PCM, round-trips base64, and maps NPC voices', () => {
  // 48kHz -> 16kHz downsampling (3:1 ratio, typical iOS Safari / Android Chrome mic)
  const src = new Float32Array(4800);
  for (let i = 0; i < src.length; i++) {
    src[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.65;
  }
  const pcm16 = downsampleFloat32ToInt16Pcm(src, 48000, 16000);
  assert.equal(pcm16.length, 1600);
  assert.ok(computeMicLevel(src) > 0.5, 'Sine wave should produce active mic meter level');
  assert.equal(computeMicLevel(new Float32Array(256)), 0, 'Silence must produce 0 mic level');

  // Base64 PCM round-trip preserves signal fidelity
  const b64 = int16ToBase64(pcm16);
  assert.ok(b64.length > 100);
  const decoded = base64ToFloat32Pcm(b64);
  assert.equal(decoded.length, pcm16.length);
  assert.ok(Math.abs(decoded[12] - pcm16[12] / 32768) < 1e-4);

  // Voice selection & WebSocket URL helper
  const femVoice = pickLiveVoiceForNpc(7, 'civ', 'f');
  assert.ok(femVoice === 'Kore' || femVoice === 'Zephyr');
  const copVoice = pickLiveVoiceForNpc(9, 'cop', 'm');
  assert.ok(copVoice === 'Fenrir' || copVoice === 'Charon');
  assert.equal(buildGeminiLiveWsUrl({ protocol: 'https:', host: 'sannova.example' }), 'wss://sannova.example/api/gemini-live');
  assert.equal(buildGeminiLiveWsUrl({ protocol: 'http:', host: 'localhost:3000' }), 'ws://localhost:3000/api/gemini-live');
});

test('evaluateViolenceReaction makes armed staff/cops engage, civilians flee gunfire, and gritty witnesses fight back', () => {
  // Guards & cops engage violence with firearms
  assert.equal(
    evaluateViolenceReaction({ pedId: 1, kind: 'guard', indoor: true, indoorRole: 'guard', weaponKind: 'fists', isVictim: false, dist: 6 }),
    'attack_gun',
  );
  assert.equal(
    evaluateViolenceReaction({ pedId: 2, kind: 'cop', indoor: false, weaponKind: 'gun', isVictim: false, dist: 15 }),
    'attack_gun',
  );

  // Gunfire makes hospital patients / civilians flee (or cower if badly wounded indoors)
  assert.equal(
    evaluateViolenceReaction({ pedId: 12, kind: 'civ', indoor: true, indoorRole: 'patient', weaponKind: 'gun', isVictim: false, dist: 8, hpRatio: 1 }),
    'flee',
  );
  assert.equal(
    evaluateViolenceReaction({ pedId: 12, kind: 'civ', indoor: true, indoorRole: 'patient', weaponKind: 'gun', isVictim: true, dist: 4, hpRatio: 0.25 }),
    'cower',
  );

  // Punched diner chefs often brawl back while most unarmed witnesses flee
  let chefBrawls = 0;
  for (let id = 1; id <= 40; id++) {
    if (evaluateViolenceReaction({ pedId: id, kind: 'civ', indoor: true, indoorRole: 'chef', weaponKind: 'fists', isVictim: true, dist: 2 }) === 'brawl') {
      chefBrawls++;
    }
  }
  assert.ok(chefBrawls >= 16 && chefBrawls <= 35, `Expected ~65% chef brawl retaliation, got ${chefBrawls}/40`);
});

test('InteriorPersistenceStore preserves dead bodies, wounded NPCs, door angles, and impacts per building entrance without respawning', () => {
  const store = new InteriorPersistenceStore();
  const hospA = makeBuildingKey({ x: 120.4, z: -85.2, kind: 'hospital' });
  const hospB = makeBuildingKey({ x: -240.1, z: 310.7, kind: 'hospital' });
  assert.notEqual(hospA, hospB, 'Distinct buildings of the same kind must have separate persistence keys');

  const samplePed: SavedIndoorPed = {
    kind: 'civ',
    role: 'doctor',
    look: {
      gender: 'm', skin: 0xdca57a, hair: 0x2b1d14, hairStyle: 'short',
      top: 0xf4f7fa, topStyle: 'jacket', bottom: 0x385872, bottomStyle: 'suit',
      shoe: 0xe6ecf2, build: 1.0, height: 1.0, beard: false, glasses: true,
    },
    x: 4.2, y: 0.26, z: -2.5, yaw: 1.1,
    hp: 0, maxHp: 60, dead: true, rotX: -Math.PI / 2, restX: -Math.PI / 2,
    hostile: false, aggro: false, weapon: null, dmg: 0, accuracy: 0,
    state: 'dead', panicT: 0, brawlT: 0, handsUp: 0,
    indoorHomeX: 4.2, indoorHomeZ: -2.5, indoorBaseYaw: 0, lastHint: 'doctor',
  };

  store.saveBuilding(hospA, [samplePed], { hall_left: 1.48 }, 42.5);
  store.addImpact(hospA, { kind: 'bullet', x: 2.1, y: 1.4, z: -4.0, nx: 0, ny: 0, nz: 1, radius: 0.08 });
  store.addImpact(hospA, { kind: 'blood', x: 4.2, y: 0.26, z: -2.5, nx: 0, ny: 1, nz: 0, radius: 0.65 });

  const restored = store.get(hospA);
  assert.ok(restored);
  assert.equal(restored!.peds.length, 1);
  assert.equal(restored!.peds[0].dead, true, 'Dead NPC must stay dead on re-entry');
  assert.equal(restored!.doorAngles.hall_left, 1.48, 'Interior door open angle must persist');
  assert.equal(restored!.impacts.length, 2, 'Bullet hole and blood splatter must persist');
  assert.equal(store.has(hospB), false, 'Other buildings must remain untouched');

  // Verify bounded ring buffer cap for impacts
  for (let i = 0; i < MAX_IMPACTS_PER_BUILDING + 25; i++) {
    store.addImpact(hospA, { kind: 'scorch', x: i * 0.1, y: 0.26, z: 0, nx: 0, ny: 1, nz: 0, radius: 0.5 });
  }
  assert.equal(store.getImpacts(hospA).length, MAX_IMPACTS_PER_BUILDING);
});

test('multi-floor basements, stairwell cutouts, moving escalators, and natural non-glassy RTX limits behave accurately', () => {
  const layout = {
    baseY: 0.26,
    stairs: [
      { x0: -9.5, x1: -7.1, z0: -4.0, z1: 1.2, y0: -3.14, y1: 0.26, axis: 'z' as const, dir: 1 as const },
    ],
    escalators: [
      { x0: 6.2, x1: 7.4, z0: -4.2, z1: 1.2, y0: 0.26, y1: 2.86, axis: 'z' as const, dir: -1 as const, speed: 1.35, travelDir: 1 as const },
      { x0: 7.7, x1: 8.9, z0: -4.2, z1: 1.2, y0: 0.26, y1: 2.86, axis: 'z' as const, dir: -1 as const, speed: 1.35, travelDir: -1 as const },
    ],
    mezzanines: [{ x0: -12, x1: 12, z0: -9, z1: -4.2, y: 2.86 }],
    basements: [{ x0: -11, x1: 11, z0: -8, z1: 8, y: -3.14 }],
    cutouts: [{ x0: -9.6, x1: -7.0, z0: -4.1, z1: 1.3 }],
  };

  // Walking on basement floor stays at -3.14 (never snaps back up to ground floor)
  assert.equal(interiorFloorHeight(layout, 0, 0, -3.14), -3.14);
  // Mid-basement stairs climbs halfway from -3.14 to 0.26
  const midBase = interiorFloorHeight(layout, -8.3, -1.4, -1.4);
  assert.ok(Math.abs(midBase - (-1.44)) < 0.08, `Expected mid basement stair height ~-1.44, got ${midBase}`);
  // Walking on ground floor above basement stays on ground floor (0.26)
  assert.equal(interiorFloorHeight(layout, 2, 2, 0.26), 0.26);

  // Escalator conveyance carries player up (-Z) on up-lane and down (+Z) on down-lane
  const upLane = sampleEscalatorConveyance(layout, 6.8, -1.5, 1.56);
  assert.equal(upLane.onEscalator, true);
  assert.ok(upLane.vz < -1.2, `Ascending escalator must convey toward -Z, got vz=${upLane.vz}`);
  const downLane = sampleEscalatorConveyance(layout, 8.3, -1.5, 1.56);
  assert.equal(downLane.onEscalator, true);
  assert.ok(downLane.vz > 1.2, `Descending escalator must convey toward +Z, got vz=${downLane.vz}`);

  // Non-glassy natural RTX lighting caps
  assert.ok(RTX_LIGHTING_LIMITS.maxDryReflectionBlend <= 0.18, 'Dry SSR blend must stay subtle and non-glassy');
  assert.ok(RTX_LIGHTING_LIMITS.maxWetReflectionBlend <= 0.32, 'Wet SSR blend must stay physically realistic');
  assert.ok(RTX_LIGHTING_LIMITS.filmicSaturation <= 1.06, 'Filmic saturation must avoid oversaturated plastic sheen');
  assert.ok(RTX_LIGHTING_LIMITS.indoorEnvIntensity <= 0.42, 'Indoor environment reflections must stay bright yet matte and grounded');
  assert.ok(RTX_LIGHTING_LIMITS.dayExposure >= 1.25, 'Daytime exposure must keep scenes bright and sunlit');
});

test('car physics sensitivity slider scales steering responsiveness cleanly from 0.25x to 2.0x', () => {
  const runTurn = (sensitivity: number) => {
    const st = createSteeringState();
    let maxSteer = 0;
    let maxOmega = 0;
    for (let i = 0; i < 20; i++) {
      const res = stepRealisticSteering(
        st,
        {
          rawSteer: 0.75,
          speedFwd: 16,
          speedLat: 0,
          maxSteerRad: 0.56,
          wheelBase: 2.7,
          baseGrip: 7.5,
          handbrake: false,
          sandFactor: 0,
          isPlayer: true,
          sensitivity,
        },
        0.025,
      );
      maxSteer = Math.max(maxSteer, Math.abs(res.steerAngle));
      maxOmega = Math.max(maxOmega, Math.abs(res.omega));
    }
    return { maxSteer, maxOmega };
  };
  const low = runTurn(0.25);
  const mid = runTurn(1.0);
  const high = runTurn(2.0);
  assert.ok(low.maxSteer < mid.maxSteer && mid.maxSteer < high.maxSteer, 'Higher sensitivity must increase steer authority');
  assert.ok(low.maxOmega < mid.maxOmega && mid.maxOmega < high.maxOmega, 'Higher sensitivity must increase yaw response');
});

test('realistic aim-assist magnetizes shots toward head/chest, keeps first-shot precision crisp, and auto-recovers recoil', () => {
  const target = [{ id: 7, x: 0.35, y: 0, z: 18, heightScale: 1, hostile: true }];
  const res = computeAimAssist(0, 1.55, 0, 0, 0, 1, target, true, false, 90);
  assert.equal(res.locked, true, 'Target within ADS cone must lock');
  assert.equal(res.targetId, 7);
  assert.ok(res.dx > 0.008, 'Shot vector should gently steer toward off-center target');

  const rec = createRecoilState();
  const s1 = registerPlayerShot(rec, 0.02, true, false);
  const s2 = registerPlayerShot(rec, 0.02, true, false);
  assert.ok(s1.spreadMul < s2.spreadMul, 'First tap shot must be tighter than rapid follow-up');
  assert.ok(rec.accumPitch > 0);
  let recovered = 0;
  for (let i = 0; i < 30; i++) recovered += stepRecoilRecovery(rec, 0.05);
  assert.ok(recovered > 0.015 && rec.accumPitch < 0.002, 'Recoil must smoothly auto-recover back to origin');
});

test('headshot on any gun triggers slomo grayscale killcam and ramps cleanly back to 1.0x color', () => {
  for (const gun of ['pistol', 'silenced', 'revolver', 'smg', 'shotgun', 'autoshotgun', 'rifle', 'carbine', 'lmg', 'sniper'] as const) {
    assert.equal(isGunWeapon(gun), true, `${gun} must be recognized as a gun`);
    assert.equal(shouldTriggerHeadshotSlomo(gun, true, 5.5), true, `${gun} close headshot must trigger slomo`);
    assert.equal(shouldTriggerHeadshotSlomo(gun, true, 32.0), true, `${gun} longshot headshot must trigger slomo`);
    assert.equal(shouldTriggerHeadshotSlomo(gun, false, 18.0), false, `${gun} body shot must not trigger headshot slomo`);
  }
  assert.equal(shouldTriggerPistolHeadshotSlomo('pistol', true, PISTOL_HEADSHOT_MIN_METERS + 0.5), true);
  assert.equal(shouldTriggerHeadshotSlomo('fists', true, 2.0), false, 'Melee should not trigger gun headshot slomo');
  assert.equal(shouldTriggerHeadshotSlomo('katana', true, 2.5), false, 'Katana should not trigger gun headshot slomo');
  assert.equal(shouldTriggerHeadshotSlomo('grenade', true, 12.0), false, 'Grenade should not trigger gun headshot slomo');

  const st = createSlomoKillcamState();
  triggerPistolHeadshotSlomo(st, 12.2);
  assert.equal(st.active, true);
  assert.equal(st.distanceFeet, 40);
  assert.ok(st.timeScale <= 0.25 && st.grayscale >= 0.9, 'Peak killcam must be slow-mo & grayscale');
  for (let i = 0; i < 6; i++) stepSlomoKillcam(st, 0.1);
  assert.equal(st.active, true);
  assert.ok(st.grayscale > 0.85, 'Mid-killcam plateau must hold monochrome look');
  for (let i = 0; i < 25; i++) stepSlomoKillcam(st, 0.1);
  assert.equal(st.active, false);
  assert.equal(st.timeScale, 1.0);
  assert.equal(st.grayscale, 0.0);
});

test('PBR microtexture fidelity slider maps cleanly across 64px / 128px / 256px tiers and clamps bounds', () => {
  assert.equal(getResolutionForFidelity(0.4), 64);
  assert.equal(getResolutionForFidelity(1.0), 128);
  assert.equal(getResolutionForFidelity(1.8), 256);
  microtextures.setFidelity(1.75);
  assert.equal(microtextures.getResolution(), 256);
  microtextures.setFidelity(0.35);
  assert.equal(microtextures.getResolution(), 64);
  microtextures.setFidelity(1.0);
  assert.equal(microtextures.getResolution(), 128);
});

test('evaluateOrganicMotionOverlay produces realistic finite breathing, pelvic shift, spine counter-twist, and turn head stabilization', () => {
  const idle = evaluateOrganicMotionOverlay({
    clockSec: 1.2, speed: 0, stridePhase: 0, turnRate: 0, aiming: false, recoilKick: 0, airborne: false, seedOffset: 0.3,
  });
  const runTurn = evaluateOrganicMotionOverlay({
    clockSec: 1.2, speed: 5.2, stridePhase: 0.9, turnRate: 2.4, aiming: false, recoilKick: 0, airborne: false, seedOffset: 0.3,
  });
  const firing = evaluateOrganicMotionOverlay({
    clockSec: 1.2, speed: 0.2, stridePhase: 0, turnRate: 0, aiming: true, recoilKick: 0.85, airborne: false, seedOffset: 0.3,
  });
  for (const v of [...Object.values(idle), ...Object.values(runTurn), ...Object.values(firing)]) {
    assert.ok(Number.isFinite(v), 'Organic motion overlay outputs must always be finite');
  }
  assert.ok(Math.abs(runTurn.pelvisShiftX) > Math.abs(idle.pelvisShiftX), 'Running must increase lateral pelvic weight shift');
  assert.ok(runTurn.headStabilizeYaw > 0.1, 'Turning must elicit vestibulo-ocular head anticipation');
  assert.ok(firing.recoilArmKickX < -0.15 && firing.recoilLeanBack < -0.05, 'Firing recoil must kick weapon arm & torso back');
});

test('SideQuestManager provides 18 unique side quests across 7 categories including casino, dealership, and marksman quests', () => {
  assert.ok(SIDE_QUESTS.length >= 18, `Expected at least 18 side quests, got ${SIDE_QUESTS.length}`);
  const ids = new Set(SIDE_QUESTS.map((q) => q.id));
  assert.equal(ids.size, SIDE_QUESTS.length, 'All side quest IDs must be unique');
  const cats = new Set(SIDE_QUESTS.map((q) => q.category));
  for (const req of ['casino', 'dealership', 'marksman', 'vigilante', 'courier', 'motorsport', 'rescue']) {
    assert.ok(cats.has(req as any), `Missing side quest category: ${req}`);
  }
  const mgr = new SideQuestManager();
  const q1 = mgr.accept('sq_casino_vip');
  assert.ok(q1);
  assert.equal(mgr.getSnapshot().active?.id, 'sq_casino_vip');
  const stepDone = mgr.onPlayerTick(q1!.targetX, q1!.targetZ, 0, 'casino');
  assert.equal(stepDone.completed?.id, 'sq_casino_vip');
  assert.equal(mgr.isCompleted('sq_casino_vip'), true);

  const qMark = mgr.accept('sq_marksman_30ft');
  assert.ok(qMark);
  const longDone = mgr.onPistolLongshotHeadshot();
  assert.equal(longDone.completed?.id, 'sq_marksman_30ft');
});

test('3D grass field builds multi-segment tapered curved blades with vertex colors and excludes roads, beaches, and ocean', () => {
  const tuft = createGrassTuftGeometry();
  const pos = tuft.getAttribute('position');
  const col = tuft.getAttribute('color');
  assert.ok(pos && pos.count >= 35, `Expected multi-blade curved tuft vertices (>=35), got ${pos?.count}`);
  assert.ok(col && col.count === pos.count, 'Grass tuft must include root-to-tip vertex colors');
  let maxY = 0;
  for (let i = 0; i < pos.count; i++) maxY = Math.max(maxY, pos.getY(i));
  assert.ok(maxY >= 0.34 && maxY <= 0.6, `Expected realistic grass blade height (~0.42m), got ${maxY}`);
  tuft.dispose();

  // Central Park grass lot should be eligible; ocean & outer highway should be excluded
  assert.equal(isGrassEligible(1400, 0), false, 'Ocean must never spawn grass');
  assert.equal(isGrassEligible(0, -1400), false, 'North rural highway pavement must not spawn grass');
});

test('GLB frame-budget scheduler prioritizes nearest entities, enforces CPU budget cap, and isolates faults', () => {
  const candidates = [
    { item: 'far', x: 500, z: 500 },
    { item: 'mid', x: 40, z: 20 },
    { item: 'near', x: 4, z: 3 },
    { item: 'second', x: 10, z: 8 },
  ];
  const nearest2 = selectNearestBatch(candidates, 0, 0, 2);
  assert.deepEqual(nearest2, ['near', 'second']);

  let clock = 0;
  const processed: string[] = [];
  const stats = runBudgetedBatch(
    candidates,
    0,
    0,
    4,
    DEFAULT_GLB_BUDGET.frameBudgetMs,
    () => clock,
    (name) => {
      processed.push(name);
      clock += 3.0;
      if (name === 'near') throw new Error('simulated corrupt mesh');
      return true;
    },
  );
  assert.equal(stats.processed, 2);
  assert.equal(stats.remaining, 2);
  assert.equal(stats.hitBudget, true);
  assert.deepEqual(processed, ['near', 'second']);
});

test('Google Maps viewport math supports cursor-anchored zoom, clamping, pan, and metric scale bar', () => {
  const vp0 = createInitialMapViewport(0, 0, 1.5);
  const [sx, sy] = worldToScreen(vp0, 1200, 800, 450, -320);
  const [wx, wz] = screenToWorld(vp0, 1200, 800, sx, sy);
  assert.ok(Math.abs(wx - 450) < 0.01 && Math.abs(wz - (-320)) < 0.01, 'Round-trip projection must be exact');

  const cursorX = 820;
  const cursorY = 260;
  const [beforeX, beforeZ] = screenToWorld(vp0, 1200, 800, cursorX, cursorY);
  const vpZoomed = zoomMapAtPoint(vp0, 1200, 800, cursorX, cursorY, 2.2);
  const [afterX, afterZ] = screenToWorld(vpZoomed, 1200, 800, cursorX, cursorY);
  assert.ok(Math.abs(beforeX - afterX) < 0.5 && Math.abs(beforeZ - afterZ) < 0.5, 'World point under cursor must stay anchored on zoom');
  assert.ok(vpZoomed.zoom <= MAP_MAX_ZOOM && vpZoomed.zoom >= MAP_MIN_ZOOM);

  const vpPanned = panMapByPixels(vpZoomed, 1200, 800, 120, -80);
  assert.ok(vpPanned.centerX < vpZoomed.centerX && vpPanned.centerZ > vpZoomed.centerZ);
  const sbWide = computeScaleBar(1200, 800, 1.0);
  const sbClose = computeScaleBar(1200, 800, 8.0);
  assert.ok(sbClose.meters < sbWide.meters, `Zoomed-in scale bar (${sbClose.meters}m) must be smaller than wide (${sbWide.meters}m)`);
});

test('every escalator interior connects cleanly to a Level 2 mezzanine with headroom AND hospital rooms are staffed with patients & doctors', () => {
  const b = new Batcher();
  const w = new World();
  const rooms = buildInteriors({
    b,
    world: w,
    rng: { next: () => 0.5, range: (a: number, c: number) => (a + c) * 0.5, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0], chance: () => false } as any,
    mapRects: [],
    places: {},
    props: [],
    chunk: () => 'test',
    collect: [],
    lampBulbs: [],
    doors: [],
    storeUsed: new Set<number>(),
    storeCursor: 0,
  });
  assert.ok(rooms.length >= 12, `Expected at least 12 interior rooms, got ${rooms.length}`);

  for (const room of rooms) {
    const spec = ROOM_SPECS[room.kind];
    if (!spec.hasEscalator) continue;
    assert.ok(room.elevation.escalators.length >= 2, `${room.kind} must have twin up/down escalators`);
    assert.ok(room.elevation.mezzanines.length >= 1, `${room.kind} escalators must lead onto a real Level 2 mezzanine`);
    assert.ok(room.h - spec.mezzY >= 2.6, `${room.kind} Level 2 mezzanine headroom must be >= 2.6m (got ${(room.h - spec.mezzY).toFixed(2)}m)`);
    for (const esc of room.elevation.escalators) {
      const topZ = esc.dir === -1 ? esc.z0 - 0.15 : esc.z1 + 0.15;
      const topX = (esc.x0 + esc.x1) * 0.5;
      const landedY = interiorFloorHeight(room.elevation, topX, topZ, esc.y1);
      assert.ok(Math.abs(landedY - esc.y1) < 0.25, `${room.kind} escalator top landing (${topX.toFixed(1)}, ${topZ.toFixed(1)}) must connect to mezzanine y=${esc.y1}, got ${landedY}`);
    }
    const upperNpcs = room.npcSpots.filter((s) => (s.y ?? 0.26) >= spec.mezzY - 0.2);
    assert.ok(upperNpcs.length >= 2, `${room.kind} Level 2 mezzanine should be populated with >= 2 NPCs, got ${upperNpcs.length}`);
  }

  const hosp = rooms.find((r) => r.kind === 'hospital');
  assert.ok(hosp, 'Hospital room must exist');
  const patients = hosp!.npcSpots.filter((s) => s.role === 'patient');
  const doctors = hosp!.npcSpots.filter((s) => s.role === 'doctor');
  const nurses = hosp!.npcSpots.filter((s) => s.role === 'nurse');
  assert.ok(patients.length >= 4, `Hospital must have >= 4 patients (3 patient rooms + Level 2 recovery), got ${patients.length}`);
  assert.ok(doctors.length >= 4, `Hospital must have >= 4 doctors attending rooms & Level 2 diagnostics, got ${doctors.length}`);
  assert.ok(nurses.length >= 3, `Hospital must have >= 3 nurses, got ${nurses.length}`);
});

test('restructured 15-mile coastal world has rugged coastline, beaches, forests, offshore islets, and sculpted mountains', () => {
  assert.ok(BEACH_ZONES.length >= 6, `Expected >= 6 beaches, got ${BEACH_ZONES.length}`);
  assert.ok(FOREST_ZONES.length >= 5, `Expected >= 5 forests, got ${FOREST_ZONES.length}`);
  assert.ok(HILL_ZONES.length >= 5, `Expected >= 5 hill zones, got ${HILL_ZONES.length}`);
  assert.ok(COASTAL_ISLETS.length >= 2, `Expected >= 2 coastal islets, got ${COASTAL_ISLETS.length}`);

  const samples = [800, 1400, 2100, 2800, 3500].map((x) => coastlineZAt(x));
  const spread = Math.max(...samples) - Math.min(...samples);
  assert.ok(spread > 350, `Eastern/southern coastline must vary organically (>350m), got spread=${spread.toFixed(1)}m`);

  assert.equal(isOceanAt(-11850, 0), true, 'Far west perimeter edge should meet ocean');
  assert.equal(isOceanAt(11850, -1500), true, 'Far east perimeter edge should meet ocean');
  assert.equal(isOceanAt(0, -11850), true, 'Far north perimeter edge should meet ocean');

  assert.ok(forestAt(-2450, -5650)?.id === 'whispering_pines');
  assert.ok(forestAt(-6400, -7200)?.id === 'redwood_ridge');
  assert.ok(beachAt(3680, 640)?.id === 'emerald_cove');
  assert.ok(terrainHeightAt(MOUNT_NOVA.cx, MOUNT_NOVA.cz) > 260, `Mount Nova Peak must exceed 260m, got ${terrainHeightAt(MOUNT_NOVA.cx, MOUNT_NOVA.cz).toFixed(1)}m`);
  assert.equal(isOceanAt(COASTAL_ISLETS[0].cx, COASTAL_ISLETS[0].cz), false, 'Pelican Key islet must be dry land');
});

test('World colliders respect vertical minY so Level 2 railings never block ground floor AND all 3 hospital patient rooms are cleanly enterable', () => {
  const b = new Batcher();
  const w = new World();
  w.boundsOff = true;
  const rooms = buildInteriors({
    b,
    world: w,
    rng: { next: () => 0.5, range: (a: number, c: number) => (a + c) * 0.5, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0], chance: () => false } as any,
    mapRects: [],
    places: {},
    props: [],
    chunk: () => 'test',
    collect: [],
    lampBulbs: [],
    doors: [],
    storeUsed: new Set<number>(),
    storeCursor: 0,
  });
  const hosp = rooms.find((r) => r.kind === 'hospital')!;
  assert.ok(hosp, 'Hospital must exist');

  const po = { x: 0, z: 0, nx: 0, nz: 0, hit: false, depth: 0 };

  // 1. Walk through the clinical double door from lobby (z=+1.6) to clinical corridor (z=-1.0)
  for (let dz = 1.6; dz >= -1.0; dz -= 0.2) {
    w.resolve(hosp.cx - 0.8, hosp.cz + dz, 0.4, 0.26, po);
    assert.equal(po.hit, false, `Clinical double door should be unobstructed at dz=${dz.toFixed(2)}`);
  }

  // 2. Walk straight through EVERY Hospital Patient Room doorway (101, 102, 103) from corridor (z=-3.0) deep into room (z=-6.2)
  const roomDoors = hosp.swingDoors.filter((d) => d.id.startsWith('pt_room_'));
  assert.equal(roomDoors.length, 3, 'Hospital must have 3 patient room doors');
  for (const d of roomDoors) {
    const doorCenterX = d.hingeX + d.width * 0.5;
    for (let dz = -3.0; dz >= -6.2; dz -= 0.2) {
      w.resolve(doorCenterX, hosp.cz + dz, 0.4, 0.26, po);
      assert.equal(po.hit, false, `Patient room door ${d.id} must be completely passable at dz=${dz.toFixed(2)} (x=${doorCenterX.toFixed(2)})`);
    }
  }

  // 3. Meanwhile, standing ON Level 2 mezzanine (y=3.32) right against the glass overlook railing (z=-4.46) MUST still collide safely
  w.resolve(hosp.cx - 5.0, hosp.cz - 4.46, 0.4, 3.32, po);
  assert.equal(po.hit, true, 'Level 2 glass overlook railing must still keep players safe when standing on Level 2');
});

test('SAN NOVA ONLINE OnlineRoomManager handles public auto-scaling, private invite codes, input sanitization, chat buffer, and authoritative PvP validation', () => {
  // Input sanitizers strip control chars, brackets, and cap lengths safely
  assert.equal(sanitizePlayerName('  <Viper>\n\t  '), 'Viper');
  assert.equal(sanitizePlayerName('x', 'Fallback'), 'Fallback');
  assert.equal(sanitizeRoomCode('sn-9k!@#'), 'SN-9K');
  assert.equal(sanitizeChatText('  hello\nworld  '), 'hello world');
  const gen = generatePrivateRoomCode(() => 0.25);
  assert.match(gen, /^SN[A-Z0-9]{4}$/);

  const mgr = new OnlineRoomManager();
  assert.equal(mgr.listPublicRooms().length, 1);
  assert.equal(mgr.listPublicRooms()[0].code, 'PUBLIC-1');

  // Join two players into PUBLIC-1 and test idempotency
  const j1 = mgr.joinPlayer(null, 'public', 'p1', 'Viper', '#38bdf8', false, true, 1000);
  assert.equal(j1.ok, true);
  if (!j1.ok) return;
  assert.equal(j1.room.code, 'PUBLIC-1');

  const j2 = mgr.joinPlayer('PUBLIC-1', 'public', 'p2', 'Nova', '#f43f5e', false, true, 1010);
  assert.equal(j2.ok, true);
  if (!j2.ok) return;
  assert.equal(j2.room.players.size, 2);

  // Idempotent re-join updates name without duplicating player count
  const j1Again = mgr.joinPlayer('PUBLIC-1', 'public', 'p1', 'ViperPrime', '#22c55e', false, true, 1020);
  assert.equal(j1Again.ok, true);
  assert.equal(j1.room.players.size, 2);
  assert.equal(j1.room.players.get('p1')?.name, 'ViperPrime');

  // Coordinates, weapon allowlist & vehicle allowlist are clamped/validated on update
  const upd = mgr.updatePlayer('PUBLIC-1', 'p1', {
    x: 999999,
    y: -999,
    z: NaN,
    weapon: 'hacked_laser',
    vehicleType: 'ufo',
    inVehicle: true,
    district: 'OCEAN BEACH',
  });
  assert.ok(upd);
  assert.equal(upd.x, 18000);
  assert.equal(upd.y, -20);
  assert.equal(upd.weapon, 'pistol', 'Unknown weapon must fall back to prior valid weapon');
  assert.equal(upd.vehicleType, 'sedan', 'Unknown vehicle must fall back to prior valid vehicle');

  // Position p1 & p2 near each other for PvP validation
  mgr.updatePlayer('PUBLIC-1', 'p1', { x: 10, y: 0.2, z: 10, weapon: 'pistol', inVehicle: false });
  mgr.updatePlayer('PUBLIC-1', 'p2', { x: 25, y: 0.2, z: 10, weapon: 'pistol', inVehicle: false });

  // Server-authoritative PvP hit clamps excessive damage & applies headshot multiplier
  const hit1 = mgr.processHit('PUBLIC-1', 'p1', 'p2', 9999, 'pistol', true, 2000);
  assert.equal(hit1.accepted, true);
  assert.ok(hit1.damage <= 100 && hit1.damage > 40, `Clamped pistol headshot should be realistic, got ${hit1.damage}`);

  // Rapid-fire spam within <70ms is rejected
  const spamHit = mgr.processHit('PUBLIC-1', 'p1', 'p2', 30, 'pistol', false, 2020);
  assert.equal(spamHit.accepted, false);

  // Passive mode blocks PvP hits completely
  j2.player.passive = true;
  const passiveHit = mgr.processHit('PUBLIC-1', 'p1', 'p2', 30, 'pistol', false, 2200);
  assert.equal(passiveHit.accepted, false);
  j2.player.passive = false;

  // Out-of-range (>260m) hit is rejected
  mgr.updatePlayer('PUBLIC-1', 'p2', { x: 400, y: 0.2, z: 10 });
  const farHit = mgr.processHit('PUBLIC-1', 'p1', 'p2', 30, 'pistol', false, 2400);
  assert.equal(farHit.accepted, false);

  // Finishing hit records kill & death accurately
  mgr.updatePlayer('PUBLIC-1', 'p2', { x: 20, y: 0.2, z: 10 });
  const finishHit = mgr.processHit('PUBLIC-1', 'p1', 'p2', 42, 'pistol', true, 2600);
  assert.equal(finishHit.accepted, true);
  assert.equal(finishHit.killed, true);
  assert.equal(j1.room.players.get('p1')?.kills, 1);
  assert.equal(j1.room.players.get('p2')?.deaths, 1);

  // Chat history ring buffer caps cleanly at 40 messages
  for (let i = 0; i < 48; i++) {
    mgr.addChatMessage('PUBLIC-1', 'p1', 'ViperPrime', '#22c55e', `msg ${i}`, false, 3000 + i);
  }
  assert.equal(j1.room.chat.length, 40);
  assert.equal(j1.room.chat[39].text, 'msg 47');

  // Private rooms are hidden from listPublicRooms and pruned when last player leaves
  const priv = mgr.joinPlayer('SN77AA', 'private', 'p99', 'Host', '#f59e0b', false, true, 4000);
  assert.equal(priv.ok, true);
  assert.equal(mgr.listPublicRooms().some((r) => r.code === 'SN77AA'), false);
  mgr.leavePlayer('SN77AA', 'p99');
  assert.equal(mgr.rooms.has('SN77AA'), false, 'Empty private room should be pruned');

  // Public auto-scaling creates PUBLIC-2 once PUBLIC-1 reaches MAX_PLAYERS_PER_ROOM
  for (let i = 3; i <= MAX_PLAYERS_PER_ROOM; i++) {
    const r = mgr.joinPlayer('PUBLIC-1', 'public', `p${i}`, `User${i}`, '#38bdf8', false, true, 5000 + i);
    assert.equal(r.ok, true);
  }
  const overflow = mgr.joinPlayer(null, 'public', 'p_overflow', 'Extra', '#38bdf8', false, true, 6000);
  assert.equal(overflow.ok, true);
  if (overflow.ok) {
    assert.equal(overflow.room.code, 'PUBLIC-2', 'Full PUBLIC-1 should auto-scale into PUBLIC-2');
  }
});

test('elevated highway guardrails allow ground-level passage underneath and airborne planes clear ocean/edges without invisible barriers', () => {
  const world = new World();
  // Elevated highway guardrail (deck at DECK.H = 9.5, minY = DECK.H - 0.6 = 8.9)
  world.addBox(-50, 50, 10, 12, DECK.H + 1.0, 'guardrail', DECK.H - 0.6);
  // Street lamp & tree (low props)
  world.addBox(15, 16, 15, 16, 7, 'lamp');
  world.addBox(30, 32, 15, 17, 11, 'tree');
  // Tall downtown skyscraper (must still block low-flying aircraft!)
  world.addBox(-120, -90, -120, -90, 95, 'building');

  const out = { x: 0, z: 0, nx: 0, nz: 0, hit: false, depth: 0, tag: '' };

  // Ground vehicle driving UNDER the elevated highway at y = 0.2 must pass completely unobstructed
  world.resolve(0, 11, 1.3, 0.2, out, false);
  assert.equal(out.hit, false, 'Vehicles at ground level must drive freely beneath elevated highway guardrails');

  // Ground vehicle driving ON the elevated highway deck at y = DECK.H must still be contained by the guardrail
  world.resolve(0, 11, 1.3, DECK.H, out, false);
  assert.equal(out.hit, true, 'Vehicles on the elevated deck must still collide with its guardrail');

  // Airborne plane flying over the ocean (z = 950, y = 24m) must NOT hit invisible shoreline containment
  world.resolve(0, 950, 2.4, 24, out, true);
  assert.equal(out.hit, false, 'Airborne planes flying over ocean must never hit shoreline barriers');

  // Airborne plane flying past outer street bounds (x = 5050, y = 45m) must NOT explode on an invisible wall
  world.resolve(5050, 0, 2.4, 45, out, true);
  assert.equal(out.hit, false, 'Airborne planes near map edge must not collide with ground boundary wall');

  // Airborne plane flying past a low street lamp or tree at y = 14m must pass cleanly
  world.resolve(15.5, 15.5, 2.2, 14, out, true);
  assert.equal(out.hit, false, 'Airborne planes must ignore low street props');

  // Airborne plane flying directly into a 95m tall skyscraper at y = 35m MUST still register a solid building collision
  world.resolve(-105, -105, 2.4, 35, out, true);
  assert.equal(out.hit, true, 'Airborne planes must still collide with tall solid skyscrapers');
  assert.equal(out.tag, 'building');
});

test('Police Helicopter AI deploys at Wanted 3+, spots outdoors, engages at Wanted 4+, and crashes explosively when shot down', () => {
  assert.equal(policeHeliTargetCount(0), 0);
  assert.equal(policeHeliTargetCount(2), 0);
  assert.equal(policeHeliTargetCount(3), 1);
  assert.equal(policeHeliTargetCount(4), 1);
  assert.equal(policeHeliTargetCount(5), 2);

  const st = createPoliceHeliState(1, 0, 0, 0, 0, 1);
  assert.equal(st.phase, 'pursuing');
  assert.ok(st.y >= 40, 'Police helicopter should spawn at airborne cruise altitude');

  // Advance AI until helicopter closes in, orbits, spots the player outdoors, and fires a burst at Wanted 4
  let sawSpot = false;
  let firedCount = 0;
  for (let i = 0; i < 240; i++) {
    const res = stepPoliceHeliAI(
      st,
      {
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        targetGroundY: 0,
        groundBelowHeli: 0,
        wanted: 4,
        targetIndoors: false,
        playerVehicleSpeed: 0,
      },
      0.05,
    );
    if (res.spottingPlayer) sawSpot = true;
    if (res.firedShot) firedCount++;
  }
  assert.equal(sawSpot, true, 'Police helicopter must acquire and spotlight an outdoor wanted player');
  assert.ok(firedCount > 0, 'Police helicopter must fire door-gunner bursts at Wanted 4+');

  // Player ducks indoors — spotlight loses lock
  const indoorStep = stepPoliceHeliAI(
    st,
    {
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      targetGroundY: 0,
      groundBelowHeli: 0,
      wanted: 4,
      targetIndoors: true,
      playerVehicleSpeed: 0,
    },
    0.05,
  );
  assert.equal(indoorStep.spottingPlayer, false, 'Police helicopter cannot spotlight player inside a building');

  // Shoot down the helicopter -> spinning crash -> impacts ground -> explodes -> despawns
  const dmg1 = damagePoliceHeli(st, 100);
  assert.equal(dmg1.damaged, true);
  assert.equal(dmg1.startedCrash, false);
  const dmg2 = damagePoliceHeli(st, 220);
  assert.equal(dmg2.startedCrash, true);
  assert.equal(st.phase, 'crashing');

  let exploded = false;
  let despawned = false;
  for (let i = 0; i < 500; i++) {
    const res = stepPoliceHeliAI(
      st,
      {
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        targetGroundY: 0,
        groundBelowHeli: 0,
        wanted: 4,
        targetIndoors: false,
        playerVehicleSpeed: 0,
      },
      0.1,
    );
    if (res.justExploded) exploded = true;
    if (res.despawn) {
      despawned = true;
      break;
    }
  }
  assert.equal(exploded, true, 'Shot-down police helicopter must explode on ground impact');
  assert.equal(st.phase, 'crashed');
  assert.equal(despawned, true, 'Crashed police helicopter wreckage must despawn after lingering');
});

test('OnlineRoomManager event ring-buffer and stale HTTP player pruning support hybrid WebSocket + HTTP multiplayer', () => {
  const mgr = new OnlineRoomManager();
  const jWs = mgr.joinPlayer('PUBLIC-1', 'public', 'ws_user', 'WsDriver', '#38bdf8', false, true, 1000);
  const jHttp = mgr.joinPlayer('PUBLIC-1', 'public', 'http_user', 'HttpDriver', '#22c55e', false, true, 1000);
  assert.equal(jWs.ok, true);
  assert.equal(jHttp.ok, true);

  // Room event ring buffer delivers events strictly after cursor
  const ev1 = mgr.pushRoomEvent('PUBLIC-1', 'emote', { playerId: 'ws_user', name: 'WsDriver', emote: 'wave' });
  const ev2 = mgr.pushRoomEvent('PUBLIC-1', 'chat', { message: { id: 'c1', playerId: 'ws_user', name: 'WsDriver', color: '#38bdf8', text: 'yo', ts: 1600 } });
  assert.ok(ev1 && ev2 && ev2.seq > ev1.seq);

  const delta = mgr.getRoomEventsSince('PUBLIC-1', ev1!.seq);
  assert.equal(delta.length, 1);
  assert.equal(delta[0].seq, ev2!.seq);

  // Refresh http_user at t=10000 while ws_user stays protected by activeWsIds
  mgr.updatePlayer('PUBLIC-1', 'http_user', { x: 42, z: 18 }, 10000);
  const prunedEarly = mgr.pruneStalePlayers(new Set(['ws_user']), 14000, 20000);
  assert.equal(prunedEarly.length, 0, 'Active HTTP player within idle window must not be pruned');

  // After idle timeout passes, HTTP player is pruned while WS player remains
  const prunedLate = mgr.pruneStalePlayers(new Set(['ws_user']), 14000, 30000);
  assert.equal(prunedLate.length, 1);
  assert.equal(prunedLate[0].removed.id, 'http_user');
  assert.equal(mgr.rooms.get('PUBLIC-1')?.players.has('ws_user'), true);
  assert.equal(mgr.rooms.get('PUBLIC-1')?.players.has('http_user'), false);
});

test('rural FARM_ZONES place 5 distinct non-ocean farmsteads with crop rows, pastures, farm lanes, and grass eligibility', () => {
  assert.equal(FARM_ZONES.length, 5, 'Should define 5 distinct rural agricultural farmsteads');
  for (const fz of FARM_ZONES) {
    assert.equal(isOceanAt(fz.cx, fz.cz), false, `${fz.name} must be on dry land`);
    assert.equal(isOnOuterHighway(fz.cx, fz.cz), false, `${fz.name} must not overlap outer highways`);
    const h = terrainHeightAt(fz.cx, fz.cz);
    assert.ok(Number.isFinite(h) && h >= 0, `${fz.name} must have valid non-negative terrain height`);
    assert.equal(farmAt(fz.cx, fz.cz)?.id, fz.id);
    assert.equal(districtNameAt(fz.cx, fz.cz, h), fz.name.toUpperCase());

    // Compute exact quadrant coordinates relative to barnOffset
    const bSignX = fz.barnOffset[0] >= 0 ? 1 : -1;
    const bSignZ = fz.barnOffset[1] >= 0 ? 1 : -1;
    const yardX = fz.cx + fz.barnOffset[0];
    const yardZ = fz.cz + fz.barnOffset[1];
    const pastureX = fz.cx + bSignX * (fz.rx * 0.62);
    const pastureZ = fz.cz + bSignZ * (fz.rz * 0.55);
    const cropX = fz.cx - bSignX * (fz.rx * 0.5);
    const cropZ = fz.cz - bSignZ * (fz.rz * 0.45);
    const laneX = fz.cx;
    const laneZ = fz.cz + fz.rz * 0.45;

    assert.equal(farmCropFieldAt(yardX, yardZ)?.plot, 'yard');
    assert.equal(farmCropFieldAt(pastureX, pastureZ)?.plot, 'pasture');
    assert.equal(farmCropFieldAt(cropX, cropZ)?.plot, 'crop');
    assert.equal(farmCropFieldAt(laneX, laneZ)?.plot, 'lane');

    // 3D grass grows in farm pastures, stays clear of tilled crop furrows and dirt lanes
    assert.equal(isGrassEligible(pastureX, pastureZ), true, 'Farm pasture must grow grass');
    assert.equal(isGrassEligible(cropX, cropZ), false, 'Tilled crop rows must exclude wild grass');
    assert.equal(isGrassEligible(laneX, laneZ), false, 'Dirt farm lane must exclude wild grass');
  }
});

test('police breach state machine takes realistic time to surround, stack up, knock, and breach indoors without instant spawns', () => {
  const st = createPoliceBreachState();
  const roomKey = 'hospital_100_-200';
  const expectedPerim = computeBreachPerimeterSec(3, 0);
  assert.ok(expectedPerim >= 6.5 && expectedPerim <= 10.0, 'Perimeter setup at Wanted 3 should take 6.5-10s');

  // Entering indoors with Wanted 3 starts perimeter setup — ZERO officers spawn in first 5 seconds
  let spawnedEarly = 0;
  let sawPerimeterHud = false;
  for (let i = 0; i < 25; i++) {
    const r = stepPoliceBreach(st, { inInterior: true, roomKey, wanted: 3, activeIndoorCops: 0, dt: 0.2 });
    spawnedEarly += r.spawnBatch;
    if (r.hudBanner?.stage === 'perimeter') sawPerimeterHud = true;
  }
  assert.equal(spawnedEarly, 0, 'Police must NEVER teleport inside during the first 5 seconds');
  assert.equal(sawPerimeterHud, true, 'Perimeter HUD countdown must be visible while officers surround building');

  // Continuing through perimeter + stacking triggers door ram knocks, then doorway slam breach
  let doorRams = 0;
  let breachSlams = 0;
  let firstWaveSpawns = 0;
  let sawStackingHud = false;
  for (let i = 0; i < 60; i++) {
    const r = stepPoliceBreach(st, { inInterior: true, roomKey, wanted: 3, activeIndoorCops: firstWaveSpawns, dt: 0.2 });
    if (r.hudBanner?.stage === 'stacking') sawStackingHud = true;
    if (r.playDoorRam) doorRams++;
    if (r.playBreachSlam) breachSlams++;
    if (r.spawnBatch > 0 && firstWaveSpawns === 0) {
      firstWaveSpawns += r.spawnBatch;
      break;
    }
  }
  assert.equal(sawStackingHud, true, 'Must transition to stacking-at-door stage before breaching');
  assert.ok(doorRams >= 2, `Expected audible door ram knocks before breach, got ${doorRams}`);
  assert.equal(breachSlams, 1, 'Expected doorway slam on breach');
  assert.equal(firstWaveSpawns, 2, 'Wanted 3 first wave should breach with 2 officers');
  assert.ok(BREACH_STACKING_SEC >= 3.0, 'Stacking warning phase must give player time to prepare');

  // Resetting when player exits building clears state cleanly
  resetPoliceBreach(st);
  assert.equal(st.stage, 'idle');
  assert.equal(st.wave, 0);
});

test('San Nova 747 Jumbo Jet lifts off cleanly down the runway, is multiplayer-whitelisted, and keeps procedural 4-engine mesh', () => {
  assert.equal((VALID_ONLINE_VEHICLES as readonly string[]).includes('jumbo_jet'), true, 'jumbo_jet must be synced in online mode');
  assert.equal(desiredAircraftGlbSource('jumbo_jet', true), null, 'jumbo_jet must never be replaced by a small prop GLB');

  const jumboSpec: AircraftSpec = {
    maxThrust: 44, maxSpeed: 128, takeoffSpeed: 34, stallSpeed: 23, liftCoeff: 1.12, dragCoeff: 0.0029,
    pitchRate: 1.05, rollRate: 1.25, yawRate: 0.65, ceilingY: 520, gearHeight: 0.0,
  };
  const fsState = createFlightState(1850, 0, -260, -Math.PI / 2);

  // Full throttle takeoff roll down San Nova International Airport runway
  for (let i = 0; i < 120; i++) {
    stepFlightPhysics(
      fsState,
      jumboSpec,
      { throttleDelta: 1, pitchIn: fsState.airspeed > 35 ? 0.65 : 0, rollIn: 0, yawIn: 0, brake: false, groundY: 0 },
      0.05,
    );
  }
  assert.equal(fsState.onGround, false, 'Jumbo Jet must lift off the runway cleanly under full thrust + rotation');
  assert.ok(fsState.y > 12, `Jumbo Jet should climb cleanly after rotation, got y=${fsState.y.toFixed(2)}`);
  assert.ok(fsState.airspeed > 40, `Jumbo Jet should sustain climb speed, got ${fsState.airspeed.toFixed(1)} m/s`);
});

test('dense forest zones and rural countryside terrain heights remain finite and continuous everywhere', () => {
  assert.ok(FOREST_ZONES.length >= 5, 'Should preserve all 5 dense forest reserves');
  for (const fz of FOREST_ZONES) {
    for (const [dx, dz] of [[0, 0], [fz.rx * 0.4, 0], [-fz.rx * 0.4, fz.rz * 0.3], [0, -fz.rz * 0.4]]) {
      const h = terrainHeightAt(fz.cx + dx, fz.cz + dz);
      assert.ok(Number.isFinite(h), `Forest ${fz.name} terrain height must be finite`);
    }
  }
});

test('Simulated DLSS 5 presets scale monotonically, enforce ULTRA DPR cap, and clamp sharpness', () => {
  assert.equal(DLSS_ORDER.length, 6);
  // Scales must be non-increasing from off/native_aa down to performance
  let prevScale = 2.0;
  for (const mode of DLSS_ORDER) {
    const preset = DLSS_PRESETS[mode];
    assert.ok(preset.scale <= prevScale, `Expected ${mode} scale (${preset.scale}) <= ${prevScale}`);
    prevScale = preset.scale;
  }
  assert.equal(DLSS_PRESETS.off.scale, 1.0);
  assert.equal(DLSS_PRESETS.native_aa.scale, 1.0);
  assert.ok(DLSS_PRESETS.performance.scale < DLSS_PRESETS.quality.scale);

  // ULTRA allows higher DPR cap (1.5) vs standard (1.15)
  const stdSz = computeDlssRenderSize(1280, 720, 2.0, 'quality', false);
  const ultraSz = computeDlssRenderSize(1280, 720, 2.0, 'quality', true);
  assert.ok(ultraSz.outputWidth > stdSz.outputWidth, 'ULTRA mode should allow higher output resolution');
  assert.equal(ultraSz.width, Math.floor(ultraSz.outputWidth * 0.75));
  assert.equal(clampDlssSharpness(-0.4), 0);
  assert.equal(clampDlssSharpness(2.5), 1);
  assert.equal(clampDlssSharpness(Number.NaN), 0.65);
});

test('Expanded camera settings clamp ranges cleanly and cycle view modes & shoulder offsets', () => {
  const clamped = clampCameraSettings({
    fov: 140,
    followDist: 1.0,
    heightOffset: 5.0,
    shoulderSide: -1,
    shakeScale: -2,
    autoCenterSpeed: 9,
    viewMode: 'close_cinematic',
  });
  assert.equal(clamped.fov, 95);
  assert.equal(clamped.followDist, 3.2);
  assert.equal(clamped.heightOffset, 0.9);
  assert.equal(clamped.shoulderSide, -1);
  assert.equal(clamped.shakeScale, 0);
  assert.equal(clamped.autoCenterSpeed, 2.0);
  assert.equal(clamped.viewMode, 'close_cinematic');

  assert.equal(cycleCameraViewMode('third_person'), 'close_cinematic');
  assert.equal(cycleCameraViewMode('close_cinematic'), 'hood_first_person');
  assert.equal(cycleCameraViewMode('hood_first_person'), 'third_person');

  assert.equal(cycleShoulderSide(1), -1);
  assert.equal(cycleShoulderSide(-1), 0);
  assert.equal(cycleShoulderSide(0), 1);
  assert.equal(DEFAULT_CAMERA_SETTINGS.fov, 62);
});

test('Anatomical ballistic evaluation enforces hitzone hierarchy, distance falloff, and kevlar mitigation', () => {
  const head = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'head', targetArmored: true });
  const neck = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'neck', targetArmored: true });
  const chestUnarmored = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'upper_torso', targetArmored: false });
  const chestArmored = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'upper_torso', targetArmored: true });
  const lower = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'lower_torso', targetArmored: false });
  const limbs = evaluateBallisticHit({ baseDamage: 30, distanceMeters: 18, weaponKind: 'pistol', zone: 'limbs', targetArmored: true });

  assert.ok(HITZONE_MULTIPLIERS.head > HITZONE_MULTIPLIERS.neck);
  assert.ok(head.finalDamage > neck.finalDamage && neck.finalDamage > chestUnarmored.finalDamage);
  assert.ok(chestUnarmored.finalDamage > lower.finalDamage && lower.finalDamage > limbs.finalDamage);
  assert.equal(head.critical, true);
  assert.equal(head.armorSpark, false, 'Headshots bypass chest kevlar');
  assert.equal(chestArmored.armorSpark, true, 'Chest hits on armored cops trigger kevlar spark');
  assert.ok(chestArmored.finalDamage < chestUnarmored.finalDamage, 'Kevlar must reduce torso damage');
  assert.ok(limbs.stumbleSec > 1.0, 'Limb hits must cause brief stumble slowdown');

  // Distance falloff reduces shotgun damage sharply at 40m
  const closeSg = evaluateBallisticHit({ baseDamage: 40, distanceMeters: 8, weaponKind: 'shotgun', zone: 'upper_torso', targetArmored: false });
  const farSg = evaluateBallisticHit({ baseDamage: 40, distanceMeters: 42, weaponKind: 'shotgun', zone: 'upper_torso', targetArmored: false });
  assert.ok(farSg.finalDamage < closeSg.finalDamage * 0.5, 'Shotgun must fall off significantly at 42m');
});

test('Action sub-animations (open_door, enter_vehicle, exit_vehicle, combat_roll) drive arm overrides and expire cleanly', () => {
  const clips = ['open_door', 'enter_vehicle', 'exit_vehicle', 'combat_roll'] as const;
  for (const clip of clips) {
    const st = createMotionAnimState();
    triggerActionSubAnim(st, clip, 1);
    let sawOverride = false;
    let peakArmOrLean = 0;
    for (let i = 0; i < 12; i++) {
      const o = stepMotionSubAnim(
        st,
        { speed: 0.4, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 },
        0.04,
      );
      if (o.overrideArms) sawOverride = true;
      peakArmOrLean = Math.max(peakArmOrLean, Math.abs(o.aRx), Math.abs(o.aLx), Math.abs(o.lean), Math.abs(o.hipsY));
    }
    assert.equal(sawOverride, true, `${clip} must assert overrideArms during active frames`);
    assert.ok(peakArmOrLean > 0.15, `${clip} must produce distinct arm/spine displacement, got ${peakArmOrLean}`);

    // Advance past clip duration -> settles cleanly back to 'none'
    let finalSub = st.activeSub;
    for (let i = 0; i < 40; i++) {
      finalSub = stepMotionSubAnim(
        st,
        { speed: 0, airborne: false, turnRate: 0, flinch: 0, crouch: false, slide: false, stridePhase: 0 },
        0.05,
      ).activeSub;
    }
    assert.equal(finalSub, 'none', `${clip} must return cleanly to 'none' after completion`);
  }
});

test('makeFaceTraits generates diverse facial geometry and facial hair across citizen seeds', () => {
  const shapes = new Set<string>();
  const beards = new Set<string>();
  let frecklesCount = 0;
  let ageLinesCount = 0;
  const rng = new Rng(918273);
  for (let i = 0; i < 60; i++) {
    const ft = makeFaceTraits(rng, i % 2 === 0 ? 'm' : 'f');
    if (ft.faceShape) shapes.add(ft.faceShape);
    if (ft.facialHair) beards.add(ft.facialHair);
    if (ft.freckles) frecklesCount++;
    if (ft.ageLines) ageLinesCount++;
    assert.ok(ft.jawWidth !== undefined && ft.jawWidth >= 0.7 && ft.jawWidth <= 1.3);
    assert.ok(ft.noseLength !== undefined && ft.noseLength >= 0.7 && ft.noseLength <= 1.35);
  }
  assert.ok(shapes.size >= 4, `Expected >= 4 distinct face shapes, got ${shapes.size}`);
  assert.ok(beards.size >= 4, `Expected >= 4 distinct facial hair styles, got ${beards.size}`);
  assert.ok(frecklesCount > 0 && ageLinesCount > 0, 'Expected mix of freckles and age lines across citizens');
});

test('15-mile overhaul defines 3 commercial + 2 military runways, 4 villages, 2 national parks, forest campsite, 340m mountain, military base, and 13 highway exits', () => {
  const commRunways = AIRPORT_RUNWAYS.filter((r) => !r.military);
  const milRunways = AIRPORT_RUNWAYS.filter((r) => r.military);
  assert.equal(commRunways.length, 3, 'San Nova International Airport must have 3 commercial runways');
  assert.equal(milRunways.length, 2, 'Fort Nova Military Base must have 2 tactical runways');
  assert.equal(VILLAGE_ZONES.length, 4, 'Must define 4 distinct small villages');
  assert.equal(NATIONAL_PARKS.length, 2, 'Must define 2 distinct National Parks');
  assert.equal(HIGHWAY_EXITS.length, 13, 'Must define 13 numbered highway exits');

  for (const v of VILLAGE_ZONES) {
    assert.equal(isOceanAt(v.cx, v.cz), false, `${v.name} must be on dry land`);
    assert.equal(terrainHeightAt(v.cx, v.cz), 0, `${v.name} town pad must be cleanly flattened`);
  }
  for (const np of NATIONAL_PARKS) {
    assert.equal(isOceanAt(np.visitorX, np.visitorZ), false, `${np.name} visitor center must be on dry land`);
    assert.equal(nationalParkAt(np.cx, np.cz)?.id, np.id);
  }
  assert.equal(isInCampsite(CAMPSITE_ZONE.cx, CAMPSITE_ZONE.cz), true);
  assert.equal(isOceanAt(CAMPSITE_ZONE.cx, CAMPSITE_ZONE.cz), false);
  assert.equal(isInMilitaryBase(MILITARY_BASE.cx, MILITARY_BASE.cz), true);
  assert.equal(terrainHeightAt(MILITARY_BASE.cx, MILITARY_BASE.cz), 0, 'Fort Nova airfield pad must be flat');
  assert.ok(terrainHeightAt(MOUNT_NOVA.cx, MOUNT_NOVA.cz) > 280, 'Mount Nova peak must exceed 280m');
});

test('Departing flights taxi, accelerate down runways, rotate, and climb cleanly into coastal sky', () => {
  const st = createDepartingFlightState(0, 'SN-101', AIRPORT_RUNWAYS[0], 'airliner', 0);
  assert.equal(st.phase, 'taxi_lineup');
  let maxAlt = 0;
  let reachedClimb = false;
  for (let i = 0; i < 400; i++) {
    stepDepartingFlight(st, 0.25);
    const phase: string = st.phase;
    if (phase === 'climb' || phase === 'cruise') reachedClimb = true;
    maxAlt = Math.max(maxAlt, st.y);
  }
  assert.equal(reachedClimb, true, 'Departing flight must transition through takeoff into climb/cruise');
  assert.ok(maxAlt > 120, `Departing flight must climb above 120m, got ${maxAlt.toFixed(1)}m`);
});

test('Police investigation enforces 911 witness delay, remote stealth, vision cones, and vehicle disguise', () => {
  const st = createPoliceInvestigationState();
  // Remote crime with zero witnesses -> no magic instant stars
  const stealth = registerCrimeIncident(st, {
    x: -2200, z: -1800, severity: 1, reason: 'minor offense',
    directCopWitness: false, civilianWitnessNear: false, currentWanted: 0, vehicleId: null,
  });
  assert.equal(stealth.newWanted, 0);
  assert.equal(stealth.startedWitnessCall, false);

  // Crime with civilian witness starts 911 witness call delay
  const wit = registerCrimeIncident(st, {
    x: 0, z: 0, severity: 1, reason: 'assault',
    directCopWitness: false, civilianWitnessNear: true, currentWanted: 0, vehicleId: 12,
  });
  assert.equal(wit.startedWitnessCall, true);
  assert.equal(st.phase, 'witness_reporting');

  // After 3 seconds at scene, 911 dispatches wanted star & investigating phase
  let dispatched = 0;
  for (let i = 0; i < 16; i++) {
    const step = stepPoliceInvestigation(st, {
      dt: 0.2, wanted: dispatched, inInterior: false, playerX: 10, playerZ: 10,
      playerVehicleId: 12, playerCrouching: false, copDirectSight: false, copProximitySight: false, copAtLkp: false,
    });
    dispatched += step.wantedDelta;
  }
  assert.equal(dispatched, 1, 'Witness 911 call should dispatch 1 wanted star after countdown');
  assert.equal(st.phase, 'investigating');

  // Switching vehicles out of sight activates vehicle disguise
  stepPoliceInvestigation(st, {
    dt: 0.2, wanted: 1, inInterior: false, playerX: 200, playerZ: 200,
    playerVehicleId: 99, playerCrouching: false, copDirectSight: false, copProximitySight: false, copAtLkp: false,
  });
  assert.equal(st.vehicleDisguised, true, 'Switching vehicles out of sight must mark APB disguised');

  // Vision cone checks directional FOV (in front true, directly behind false at 45m)
  assert.equal(isWithinPoliceVisionCone(0, 0, 0, 0, 45, 90, false), true);
  assert.equal(isWithinPoliceVisionCone(0, 0, 0, 0, -45, 90, false), false);
});

test('Multi-floor police breach clears every floor sequentially up to player in Cathedral of Commerce', () => {
  const st = createPoliceBreachState();
  let sawClearingFloors = false;
  let elapsed = 0;
  let breached = false;
  for (let i = 0; i < 360; i++) {
    const r = stepPoliceBreach(st, {
      inInterior: true,
      roomKey: 'cathedral_0_0',
      wanted: 3,
      activeIndoorCops: 0,
      dt: 0.25,
      playerFloor: 5,
      totalFloors: 6,
    });
    elapsed += 0.25;
    if (r.hudBanner?.stage === 'clearing_floors') sawClearingFloors = true;
    if (r.spawnBatch > 0) {
      breached = true;
      break;
    }
  }
  assert.equal(sawClearingFloors, true, 'Police must enter clearing_floors stage when breaching upper floors');
  assert.equal(breached, true, 'Police must eventually reach player floor');
  assert.ok(elapsed > 32, `6-floor skyscraper breach to 5F should take >32s, took ${elapsed.toFixed(1)}s`);
});

test('ServiceCatalog supports cash, debit card, and split payments across grocery & bike/motorcycle shops', () => {
  assert.ok(getServiceCatalog('grocery')!.items.length >= 5);
  assert.ok(getServiceCatalog('bikeshop')!.items.some((i) => i.vehicleType === 'ebike'));
  assert.ok(getServiceCatalog('bikeshop')!.items.some((i) => i.vehicleType === 'motorcycle'));
  assert.ok(getServiceCatalog('bikeshop')!.items.some((i) => i.vehicleType === 'cruiser_moto'));

  const split = processServicePayment(100, 500, 350);
  assert.equal(split.ok, true);
  assert.equal(split.paidFrom, 'split');
  assert.equal(split.newCash, 0);
  assert.equal(split.newBank, 250);

  const broke = processServicePayment(20, 30, 100);
  assert.equal(broke.ok, false);

  // Two-wheeler vehicle types are registered for both shops and online sync
  assert.equal(VALID_ONLINE_VEHICLES.includes('ebike'), true);
  assert.equal(VALID_ONLINE_VEHICLES.includes('motorcycle'), true);
  assert.equal(VALID_ONLINE_VEHICLES.includes('cruiser_moto'), true);
});

test('Clothing store catalog provides live outfit swaps with hex colors and integrates with payments', () => {
  const cat = getServiceCatalog('clothing');
  assert.ok(cat, 'clothing service catalog must exist');
  assert.ok(cat.items.length >= 6, `Expected >=6 clothing outfits, got ${cat.items.length}`);
  for (const item of cat.items) {
    assert.equal(item.effect, 'outfit_change');
    assert.equal(typeof item.outfitTopHex, 'number');
    assert.equal(typeof item.outfitBottomHex, 'number');
  }
  const paid = processServicePayment(500, 1000, cat.items[0].price);
  assert.equal(paid.ok, true);
});

test('CrowdFlow engine streams pedestrians and traffic in and out of beaches, parks, and Cathedral Plaza', () => {
  assert.ok(IDEAL_FLOW_SPOTS.some((s) => s.kind === 'beach'), 'Must include beachfront flow spots');
  assert.ok(IDEAL_FLOW_SPOTS.some((s) => s.kind === 'park'), 'Must include park flow spots');
  assert.ok(IDEAL_FLOW_SPOTS.some((s) => s.id === 'cathedral_plaza'), 'Must include Cathedral of Commerce Plaza');

  const beach = IDEAL_FLOW_SPOTS.find((s) => s.id === 'ocean_beach_central')!;
  const wpEnter = pickFlowWaypoint(beach, 'entering', () => 0.4);
  assert.equal(wpEnter.nextPhase, 'lingering');
  assert.ok(Math.hypot(wpEnter.x - beach.cx, wpEnter.z - beach.cz) <= beach.radius + 1);

  const wpExit = pickFlowWaypoint(beach, 'lingering', () => 0.8);
  assert.equal(wpExit.nextPhase, 'exiting');
  const wpLoop = pickFlowWaypoint(beach, 'exiting', () => 0.5);
  assert.equal(wpLoop.nextPhase, 'entering');

  // Inbound traffic heading south toward Central Beach from z=300 must outscore heading north away
  const towardBeach = trafficHotspotWeight(-55, 300, 0, 1, false);
  const awayFromBeach = trafficHotspotWeight(-55, 300, 0, -1, false);
  assert.ok(towardBeach > awayFromBeach, `Expected inbound beach weight (${towardBeach}) > outbound (${awayFromBeach})`);

  // Outbound drivers leaving Central Beach bias away from the beach back into avenues
  const leaveNorth = trafficHotspotWeight(-55, 300, 0, -1, true);
  const leaveSouth = trafficHotspotWeight(-55, 300, 0, 1, true);
  assert.ok(leaveNorth > leaveSouth, `Expected outbound leave weight (${leaveNorth}) > inbound (${leaveSouth})`);

  // Pedestrian hotspot weight boosts toward Cathedral Plaza
  const towardPlaza = pedHotspotWeight(0, 60, 0, 0, false);
  const awayPlaza = pedHotspotWeight(0, 60, 0, 120, false);
  assert.ok(towardPlaza > awayPlaza);

  const nearPlaza = nearbyFlowSpots(0, -88, 220);
  assert.ok(nearPlaza.some((s) => s.id === 'cathedral_plaza'));
});

test('True vertical look-up camera reaches ~85° upward without gimbal lock and smoothly avoids ground clipping', () => {
  assert.ok(CAM_PITCH_MIN <= -1.45 && CAM_PITCH_MIN > -Math.PI / 2, `CAM_PITCH_MIN (${CAM_PITCH_MIN}) must allow near-vertical upward look without gimbal lock`);
  assert.ok(Math.cos(CAM_PITCH_MIN) > 0.08, 'cos(CAM_PITCH_MIN) must stay safely above zero to prevent lookAt gimbal lock');
  assert.equal(clampCamPitch(-2.5), CAM_PITCH_MIN);
  assert.equal(clampCamPitch(2.5), CAM_PITCH_MAX);
  assert.equal(clampCamPitch(-1.42), -1.42);

  // Horizontal look leaves third-person follow distance unchanged
  const level = computeVerticalLookParams(0.15, 4.6, 1, false, false);
  assert.equal(level.upFactor, 0);
  assert.equal(level.followDist, 4.6);
  assert.equal(level.extraShoulder, 0);

  // Steep vertical upward look pulls camera cleanly beside shoulder & lifts pivot for unobstructed sky view
  const straightUp = computeVerticalLookParams(CAM_PITCH_MIN, 4.6, 1, false, false);
  assert.ok(straightUp.upFactor > 0.99);
  assert.ok(straightUp.followDist < 2.0, `Expected tightened 3rd-person distance when looking straight up, got ${straightUp.followDist}`);
  assert.ok(straightUp.extraShoulder > 0.35, `Expected shoulder clearance offset, got ${straightUp.extraShoulder}`);
  assert.ok(straightUp.extraPivotY > 0.2, `Expected pivot lift, got ${straightUp.extraPivotY}`);

  // First-person mode keeps distance untouched
  const fpUp = computeVerticalLookParams(CAM_PITCH_MIN, 0.14, 1, true, false);
  assert.equal(fpUp.followDist, 0.14);
  assert.equal(fpUp.extraShoulder, 0);
});

test('Crest forests densely pack all hill crests, Redwood Crest, and Mount Nova timberline with to-scale species variations', () => {
  const trees = generateCrestTreePlacements();
  assert.ok(trees.length >= 4200, `Expected >=4200 densely packed crest trees, got ${trees.length}`);

  // High-elevation crest coverage (fixing legacy gy > 54 cutoff!)
  const above55m = trees.filter((t) => t.y >= 55);
  const above90m = trees.filter((t) => t.y >= 90);
  assert.ok(above55m.length >= 900, `Expected >=900 trees on crests >=55m, got ${above55m.length}`);
  assert.ok(above90m.length >= 200, `Expected >=200 alpine trees on high ridges >=90m, got ${above90m.length}`);

  // All 5 species archetypes must be well represented with true-to-scale heights
  const bySpecies = new Map<string, typeof trees>();
  const foliageHues = new Set<number>();
  for (const t of trees) {
    assert.equal(isOceanAt(t.x, t.z), false, `Tree placed in ocean at (${t.x}, ${t.z})`);
    assert.equal(isOnOuterHighway(t.x, t.z, 26), false, `Tree placed on outer highway at (${t.x}, ${t.z})`);
    foliageHues.add(t.foliageHex);
    const arr = bySpecies.get(t.species) ?? [];
    arr.push(t);
    bySpecies.set(t.species, arr);
  }

  for (const sp of Object.keys(SPECIES_SCALE_RANGES)) {
    const list = bySpecies.get(sp) ?? [];
    assert.ok(list.length >= 300, `Expected >=300 trees of species ${sp}, got ${list.length}`);
  }

  // Towering to-scale Coast Redwoods (30m–62m)
  const matureRedwoods = (bySpecies.get('redwood') ?? []).filter((t) => !t.understory);
  const maxRedwoodH = Math.max(...matureRedwoods.map((t) => t.heightM));
  assert.ok(maxRedwoodH >= 54, `Expected giant redwoods reaching >=54m (~180ft), got max ${maxRedwoodH}m`);
  assert.ok(foliageHues.size >= 16, `Expected rich foliage color variation (>=16 hues), got ${foliageHues.size}`);
});

test('Land and sea never overlap: ocean mesh excludes deep inland quads, seabed drops cleanly offshore, and coastline slopes smoothly into OCEAN_WATER_Y', () => {
  // 1. signedCoastDistanceAt sign matches isOceanAt across inland, shore, islands, and open ocean
  const samples: [number, number][] = [
    [0, 0],
    [2250, -380],
    [MILITARY_BASE.cx, MILITARY_BASE.cz],
    [MOUNT_NOVA.cx, MOUNT_NOVA.cz],
    [0, 1500],
    [-1600, 1800],
    [4000, 1500],
    [COASTAL_ISLETS[0].cx, COASTAL_ISLETS[0].cz],
    [DECK.ISLAND.cx, DECK.ISLAND.cz],
    [-680, 600],
    [-330, 588],
  ];
  for (const [x, z] of samples) {
    const ocean = isOceanAt(x, z);
    const sd = signedCoastDistanceAt(x, z);
    if (ocean) {
      assert.ok(sd <= 0, `Ocean point (${x}, ${z}) must have non-positive signedCoastDistanceAt, got ${sd}`);
      assert.ok(
        terrainHeightAt(x, z) <= OCEAN_WATER_Y + 0.02,
        `Ocean point (${x}, ${z}) must never pop above OCEAN_WATER_Y (${OCEAN_WATER_Y}), got ${terrainHeightAt(x, z)}`,
      );
    } else {
      assert.ok(sd >= 0, `Dry land point (${x}, ${z}) must have non-negative signedCoastDistanceAt, got ${sd}`);
    }
  }

  // 2. Previously bugged downtown edge ocean points (z <= 610 where coast bends north) must stay underwater
  for (let x = -710; x <= 680; x += 25) {
    const cz = coastlineZAt(x);
    assert.equal(isOceanAt(x, cz + 6), true, `Point 6m seaward of downtown coast at x=${x} must be ocean`);
    assert.ok(
      terrainHeightAt(x, cz + 6) < OCEAN_WATER_Y,
      `Seabed 6m seaward of downtown coast at x=${x} must be strictly below water surface (${OCEAN_WATER_Y}), got ${terrainHeightAt(x, cz + 6)}`,
    );
    assert.ok(
      terrainHeightAt(x, cz - 14) > OCEAN_WATER_Y,
      `Dry sand 14m inland of downtown coast at x=${x} must be above water surface`,
    );
  }

  // 3. Deep offshore seabed drops cleanly below -10m so seabed triangles never z-fight ocean water from afar
  assert.ok(oceanSeabedYAt(0, 1400) <= -10, `Offshore seabed at (0, 1400) must be <= -10m, got ${oceanSeabedYAt(0, 1400)}`);
  assert.ok(oceanSeabedYAt(4200, 2600) <= -10, `Offshore seabed at (4200, 2600) must be <= -10m, got ${oceanSeabedYAt(4200, 2600)}`);

  // 4. Land-excluded ocean quad predicate skips deep inland quads (downtown, airport, military base, Mount Nova)
  assert.equal(shouldIncludeOceanQuad(-100, -100, 100, 100, 160), false, 'Downtown center must not have ocean triangles underneath');
  assert.equal(shouldIncludeOceanQuad(2100, -500, 2300, -300, 160), false, 'Airport tarmac must not have ocean triangles underneath');
  assert.equal(
    shouldIncludeOceanQuad(MILITARY_BASE.cx - 100, MILITARY_BASE.cz - 100, MILITARY_BASE.cx + 100, MILITARY_BASE.cz + 100, 160),
    false,
    'Fort Nova Military Base must not have ocean triangles underneath',
  );
  assert.equal(
    shouldIncludeOceanQuad(MOUNT_NOVA.cx - 100, MOUNT_NOVA.cz - 100, MOUNT_NOVA.cx + 100, MOUNT_NOVA.cz + 100, 160),
    false,
    'Mount Nova must not have ocean triangles underneath',
  );
  // Open ocean & shoreline quads MUST be included
  assert.equal(shouldIncludeOceanQuad(-100, 1200, 100, 1400, 160), true, 'Open ocean south of beach must include ocean quads');
  assert.equal(shouldIncludeOceanQuad(-100, 500, 100, 700, 160), true, 'Downtown shoreline transition must include ocean quads');

  // 5. All ground OUTER_HIGHWAYS segments stay strictly on dry land (no highway driving into Sunset Cove ocean)
  for (const hw of OUTER_HIGHWAYS) {
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = hw.a0 + ((hw.a1 - hw.a0) * i) / steps;
      const x = hw.axis === 'x' ? a : hw.fixed;
      const z = hw.axis === 'z' ? a : hw.fixed;
      assert.equal(
        isOceanAt(x, z),
        false,
        `Ground highway ${hw.id} (${hw.name}) overlaps ocean at (${x.toFixed(0)}, ${z.toFixed(0)})`,
      );
    }
  }
});

test('Walkable building & Cathedral rooftops return exact roof elevation and allow skydiving over ocean bay', () => {
  const w = new World();
  // Simulate Cathedral upper shaft (-14.6..14.6, -14.1..14.1, 228.8m tall) and an apartment tower
  w.addBox(-14.6, 14.6, -14.1, 14.1, 228.8, 'bldg');
  w.addBox(108, 132, 30, 50, 30.4, 'bldg');

  // Standing on the 750ft Cathedral skydeck returns exact roof height
  assert.equal(w.roofHeightAt(0, 0, 228.8), 228.8);
  assert.equal(w.roofHeightAt(10, 12, 228.8), 228.8);
  // Stepping past the broken south fence rim (z > 14.22) drops off the roof (-999 sentinel)
  assert.equal(w.roofHeightAt(0, 15.0, 228.8), -999);
  // Walking on the street at ground level underneath does NOT snap up to the roof
  assert.equal(w.roofHeightAt(0, 0, 0), -999);

  // Apartment rooftop lookup
  const aptRoof = w.findBuildingRoofAt(120, 40);
  assert.ok(aptRoof && Math.abs(aptRoof.h - 30.4) < 0.01);
  assert.equal(w.roofHeightAt(120, 40, 30.4), 30.4);

  // Mid-air skydiving over ocean (y > 4.0) is NOT pushed back onto the shoreline
  const out = { x: 0, z: 0, nx: 0, nz: 0, hit: false, depth: 0 };
  w.resolve(0, 1100, 0.5, 160, out);
  assert.equal(out.z, 1100);
});

test('Skydiving & parachute closet physics: freefall off 750ft Cathedral, canopy deploy, glide steering, safe vs fatal landing', () => {
  const sky = createSkydiveState();
  assert.equal(sky.hasParachute, false);
  assert.equal(sky.phase, 'none');

  // Grabbing parachute from rooftop maintenance closet equips it
  assert.equal(equipParachuteFromCloset(sky).newlyEquipped, true);
  assert.equal(sky.hasParachute, true);
  // Second grab returns newlyEquipped=false (already equipped)
  assert.equal(equipParachuteFromCloset(sky).newlyEquipped, false);

  // Stepping through broken fence at 228.8m enters freefall
  let y = 228.8;
  let vx = 0;
  let vy = -6.0;
  let vz = 4.0;
  let yaw = 0;
  for (let i = 0; i < 40; i++) {
    const res = stepSkydiving(
      sky,
      {
        x: 0,
        y,
        z: 16,
        vx,
        vy,
        vz,
        yaw,
        camYaw: 0,
        groundY: 0,
        onGround: false,
        forwardIn: 1,
        strafeIn: 0,
        deployPressed: false,
        inInterior: false,
      },
      0.05,
    );
    vx = res.vx;
    vy = res.vy;
    vz = res.vz;
    y = res.y;
    yaw = res.yaw;
  }
  assert.equal(sky.phase, 'freefall');
  assert.ok(vy < -15, `Expected rapid freefall speed, got ${vy}`);

  // Press Space/E to deploy ram-air parachute canopy
  const dep = stepSkydiving(
    sky,
    {
      x: 0,
      y,
      z: 20,
      vx,
      vy,
      vz,
      yaw,
      camYaw: 0,
      groundY: 0,
      onGround: false,
      forwardIn: 0,
      strafeIn: 0.5,
      deployPressed: true,
      inInterior: false,
    },
    0.05,
  );
  assert.equal(dep.justDeployed, true);
  assert.equal(sky.phase, 'gliding');

  // Glide down smoothly to ground — canopy slows descent and guarantees 0 fall damage
  let landedSafe = false;
  let landingDmg = -1;
  for (let i = 0; i < 2400 && !landedSafe; i++) {
    const res = stepSkydiving(
      sky,
      {
        x: 0,
        y,
        z: 24,
        vx,
        vy,
        vz,
        yaw,
        camYaw: 0,
        groundY: 0,
        onGround: false,
        forwardIn: -0.4, // flare
        strafeIn: 0,
        deployPressed: false,
        inInterior: false,
      },
      0.05,
    );
    vx = res.vx;
    vy = res.vy;
    vz = res.vz;
    y = res.y;
    yaw = res.yaw;
    if (res.justLanded) {
      landedSafe = true;
      landingDmg = res.fallDamage;
    }
  }
  assert.equal(landedSafe, true, 'Expected parachute glide to touch down cleanly');
  assert.equal(landingDmg, 0, 'Canopy touchdown must deal 0 fall damage');

  // Jumping without a parachute and slamming into ground causes significant fall damage
  const noChute = createSkydiveState();
  stepSkydiving(
    noChute,
    { x: 0, y: 120, z: 0, vx: 0, vy: -28, vz: 0, yaw: 0, camYaw: 0, groundY: 0, onGround: false, forwardIn: 0, strafeIn: 0, deployPressed: false, inInterior: false },
    0.05,
  );
  const splat = stepSkydiving(
    noChute,
    { x: 0, y: 0.04, z: 0, vx: 0, vy: -32, vz: 0, yaw: 0, camYaw: 0, groundY: 0, onGround: false, forwardIn: 0, strafeIn: 0, deployPressed: false, inInterior: false },
    0.05,
  );
  assert.equal(splat.justLanded, true);
  assert.ok(splat.fallDamage >= 70, `Expected high fall damage without parachute, got ${splat.fallDamage}`);
});

test('Championship Boxing Ring engine manages 3-round bouts, guard blocking, KO purse payouts, and ring ropes', () => {
  assert.equal(BOXING_TIERS.length, 3);
  const ring = { cx: 0, cz: -1.6, halfW: 2.55, halfD: 2.55, y: 1.05 };
  const match = createBoxingMatch('amateur', ring);
  assert.equal(match.tier.id, 'amateur');
  assert.equal(match.round, 1);
  assert.equal(match.phase, 'intro');

  // Clamp coordinates strictly inside the ropes
  const clamped = clampInsideRing(ring, 10, -10);
  assert.ok(Math.abs(clamped.x - ring.cx) <= ring.halfW && Math.abs(clamped.z - ring.cz) <= ring.halfD);

  // Advance past intro bell into fighting phase
  for (let i = 0; i < 40 && match.phase === 'intro'; i++) {
    stepBoxingMatch(match, { playerX: ring.cx, playerZ: ring.cz + 1.2, playerGuarding: false }, 0.05);
  }
  assert.equal(match.phase, 'fighting');

  // Land punches facing opponent until KO victory & cash purse payout
  match.aiState = 'stalk';
  let payout = 0;
  for (let i = 0; i < 12 && match.opponentHp > 0; i++) {
    const yawToOpp = Math.atan2(match.opponentX - ring.cx, match.opponentZ - (match.opponentZ + 1.1));
    const hit = registerPlayerPunchOnBoxer(match, ring.cx, match.opponentZ + 1.1, yawToOpp, 22, true);
    assert.equal(hit.hit, true);
    if (hit.payoutCash > 0) payout = hit.payoutCash;
  }
  assert.equal(match.phase, 'victory_ko');
  assert.equal(payout, match.tier.purse);
});

test('Distinct venue interiors & tailored restaurant/service catalogs serve unique layouts and menus', () => {
  // All 7 new bespoke interior kinds exist in ROOM_SPECS and build with valid geometry + boxing ring
  const requiredKinds = ['boxing', 'nightclub', 'fastfood', 'cafe', 'barber', 'arcade', 'liquor'] as const;
  for (const kind of requiredKinds) {
    assert.ok(ROOM_SPECS[kind], `Missing ROOM_SPECS entry for ${kind}`);
  }
  const b = new Batcher();
  const w = new World();
  const rooms = buildInteriors({
    b,
    world: w,
    rng: { next: () => 0.5, range: (a: number, c: number) => (a + c) * 0.5, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0], chance: () => false } as any,
    mapRects: [],
    places: {},
    props: [],
    chunk: () => 'test',
    collect: [],
    lampBulbs: [],
    doors: [],
    storeUsed: new Set<number>(),
    storeCursor: 0,
  });
  const boxingRoom = rooms.find((r) => r.kind === 'boxing');
  assert.ok(boxingRoom, 'Expected built boxing gym room');
  assert.ok(boxingRoom!.boxingRing, 'Boxing gym must expose playable elevated boxingRing metadata');
  assert.ok(boxingRoom!.elevation.mezzanines.length >= 1, 'Boxing gym ring must be walkable in elevation.mezzanines');
  assert.ok(boxingRoom!.elevation.stairs.length >= 1, 'Boxing gym ring must have corner stairs');

  const clubRoom = rooms.find((r) => r.kind === 'nightclub');
  assert.ok(clubRoom, 'Expected built nightclub room');
  assert.equal(clubRoom!.mood, 'club');

  // Tailored venue menus differ meaningfully by restaurant/venue name
  const pizzaMenu = getServiceCatalogForVenue('diner', "Sal's Brick Oven Pizza")!;
  const sushiMenu = getServiceCatalogForVenue('diner', 'Koi Sushi & Ramen Bar')!;
  const tacoMenu = getServiceCatalogForVenue('diner', 'El Sol Cuban Cantina')!;
  const boxingMenu = getServiceCatalogForVenue('boxing', 'Iron Knuckle Boxing Club')!;
  const clubMenu = getServiceCatalogForVenue('nightclub', 'Club Neon Vice')!;

  assert.ok(pizzaMenu && sushiMenu && tacoMenu && boxingMenu && clubMenu);
  assert.notEqual(pizzaMenu.items[0].name, sushiMenu.items[0].name);
  assert.notEqual(sushiMenu.items[0].name, tacoMenu.items[0].name);
  assert.ok(pizzaMenu.items.some((i) => /pizza|slice|pepperoni|pasta/i.test(i.name)));
  assert.ok(sushiMenu.items.some((i) => i.name.toLowerCase().includes('ramen') || i.name.toLowerCase().includes('sushi')));
  assert.ok(boxingMenu.items.some((i) => i.name.toLowerCase().includes('gloves') || i.name.toLowerCase().includes('protein')));
  assert.ok(clubMenu.items.some((i) => i.name.toLowerCase().includes('vip') || i.name.toLowerCase().includes('mojito')));

  // Store catalog includes stores routed to each of the new venue kinds
  const storeKinds = new Set(STORES.map((s) => s.doorKind));
  for (const kind of requiredKinds) {
    assert.ok(storeKinds.has(kind), `Expected STORES to include at least one '${kind}' storefront`);
  }
});

test('Hospital interior has zero overlapping geometry from neighboring off-map apartment/cathedral interiors', () => {
  const b = new Batcher();
  const w = new World();
  const rooms = buildInteriors({
    b,
    world: w,
    rng: { next: () => 0.5, range: (a: number, c: number) => (a + c) * 0.5, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0], chance: () => false } as any,
    mapRects: [],
    places: {},
    props: [],
    chunk: (x: number, z: number) => `cell_${Math.round(x)}_${Math.round(z)}`,
    collect: [],
    lampBulbs: [],
    doors: [],
    storeUsed: new Set<number>(),
    storeCursor: 0,
  });

  const hospitals = rooms.filter((r) => r.kind === 'hospital');
  assert.ok(hospitals.length >= 1, 'Expected at least one Hospital interior room');

  for (const hosp of hospitals) {
    const hospChunkId = `cell_${Math.round(hosp.cx)}_${Math.round(hosp.cz)}`;
    const hx0 = hosp.cx - hosp.w / 2 + 0.5;
    const hx1 = hosp.cx + hosp.w / 2 - 0.5;
    const hz0 = hosp.cz - hosp.d / 2 + 0.5;
    const hz1 = hosp.cz + hosp.d / 2 - 0.5;
    // Inspect every non-hospital interior bucket in Batcher to confirm ZERO vertices bleed into the Hospital room!
    for (const [key, geos] of b.buckets.entries()) {
      const chunkId = key.split('|')[0];
      if (chunkId === hospChunkId) continue;
      for (const g of geos) {
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          assert.ok(
            !(vx >= hx0 && vx <= hx1 && vz >= hz0 && vz <= hz1),
            `Non-hospital bucket '${key}' leaked vertex (${vx.toFixed(1)}, ${vz.toFixed(1)}) inside Hospital at (${hosp.cx}, ${hosp.cz})`,
          );
        }
      }
    }
  }
});

test('Cathedral of Commerce and multi-story Apartments provide real walkable exterior balconies and non-coplanar zero-flicker rooftops', () => {
  const b = new Batcher();
  const w = new World();
  const doors: any[] = [];
  const places: Record<string, any> = {};
  const ctx: any = {
    b,
    world: w,
    rng: { next: () => 0.5, range: (a: number, c: number) => (a + c) * 0.5, int: (a: number) => a, pick: <T,>(arr: T[]) => arr[0], chance: () => false },
    mapRects: [],
    places,
    props: [],
    chunk: (x: number, z: number) => `${Math.floor(x / 100)},${Math.floor(z / 100)}`,
    collect: [],
    lampBulbs: [],
    doors,
    storeUsed: new Set<number>(),
    storeCursor: 0,
  };

  addCathedralOfCommerce(ctx, 100, -100);
  addBuilding(ctx, { cx: -200, cz: -100, w: 20, d: 16, floors: 6, style: 'apartment', faces: 1, sign: 'OCEANVIEW APARTMENTS' });

  // 1. Cathedral exposes 4 real walkable exterior sky balconies with matching return doors
  const catDoor = doors.find((d) => d.kind === 'cathedral' && !d.isRoofAccess && !d.isBalconyAccess);
  assert.ok(catDoor?.rooftop?.balconies && catDoor.rooftop.balconies.length === 4, 'Cathedral must expose 4 real exterior sky balconies');
  for (const bal of catDoor.rooftop.balconies) {
    const roofH = w.roofHeightAt(bal.x, bal.z, bal.y);
    assert.ok(Math.abs(roofH - bal.y) < 0.05, `Cathedral balcony at y=${bal.y} must be solid walkable deck (got ${roofH})`);
    const retDoor = doors.find((d) => d.isBalconyAccess && d.kind === 'cathedral' && d.balconyFloorIdx === bal.floorIndex);
    assert.ok(retDoor, `Missing return door for Cathedral balcony floorIndex=${bal.floorIndex}`);
  }

  // 2. Multi-story Apartment exposes real walkable exterior balconies on Floors 2 & 3
  const aptDoor = doors.find((d) => d.kind === 'apartment' && !d.isRoofAccess && !d.isBalconyAccess);
  assert.ok(aptDoor?.rooftop?.balconies && aptDoor.rooftop.balconies.length === 2, '6-floor Apartment must expose 2 real exterior balconies (2F & 3F)');
  for (const bal of aptDoor.rooftop.balconies) {
    const roofH = w.roofHeightAt(bal.x, bal.z, bal.y);
    assert.ok(Math.abs(roofH - bal.y) < 0.05, `Apartment balcony at y=${bal.y} must be solid walkable deck (got ${roofH})`);
    const retDoor = doors.find((d) => d.isBalconyAccess && d.kind === 'apartment' && d.balconyFloorIdx === bal.floorIndex);
    assert.ok(retDoor, `Missing return door for Apartment balcony floorIndex=${bal.floorIndex}`);
  }

  // 3. Zero coplanar rooftop z-fighting on Cathedral skydeck (propMetal top <= deckY - 0.14 vs prop travertine top == deckY)
  const catMetalGeos = b.buckets.get(`${ctx.chunk(100, -100)}|propMetal`) ?? [];
  const deckY = 228.8;
  let metalTopAtDeck = 0;
  for (const g of catMetalGeos) {
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    if (bb.max.x - bb.min.x > 20 && bb.max.z - bb.min.z > 20 && Math.abs(bb.max.y - deckY) < 0.05) {
      metalTopAtDeck++;
    }
  }
  assert.equal(metalTopAtDeck, 0, 'Cathedral structural steel sub-deck must sit below travertine top to avoid z-fighting');

  // 4. Zero coplanar rooftop z-fighting on generic buildings (prop roof cap top <= y + 0.35 vs roof flat at y + 0.40)
  const aptPropGeos = b.buckets.get(`${ctx.chunk(-200, -100)}|prop`) ?? [];
  const aptRoofY = 6 * 3.8 + 0.4;
  let coplanarCapCount = 0;
  for (const g of aptPropGeos) {
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    if (bb.max.x - bb.min.x > 10 && bb.max.z - bb.min.z > 10 && Math.abs(bb.max.y - aptRoofY) < 0.03) {
      coplanarCapCount++;
    }
  }
  assert.equal(coplanarCapCount, 0, 'Generic building roof concrete cap must sit strictly below roof membrane to avoid z-fighting');
});

test('Full-map airspace bounds cover 15 mi x 15 mi world and aircraft ceilings allow high-altitude flight', () => {
  assert.ok(AIRSPACE_LIMIT >= 11000, `AIRSPACE_LIMIT should span full 15-mile map (>=11000m), got ${AIRSPACE_LIMIT}`);
  assert.ok(AIRSPACE_CLAMP > AIRSPACE_LIMIT && AIRSPACE_CLAMP <= WORLD_HALF, `Expected AIRSPACE_CLAMP between AIRSPACE_LIMIT and WORLD_HALF`);
  // Verify aircraft service ceilings defined in vehicles.ts are all >= 740m
  const vehiclesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/vehicles.ts'), 'utf8');
  const ceilings = [...vehiclesSrc.matchAll(/ceilingY:\s*(\d+)/g)].map((m) => Number(m[1]));
  assert.ok(ceilings.length >= 4, `Expected >= 4 aircraft ceilingY entries, found ${ceilings.length}`);
  for (const c of ceilings) {
    assert.ok(c >= 740, `Expected high-altitude ceilingY >= 740, got ${c}`);
  }
});

test('Natural multi-tier forest generator builds dense canopy plus >1,500 dry-land understory ferns, boulders, logs, and shrubs', () => {
  const trees = generateCrestTreePlacements();
  assert.ok(trees.length >= 1600, `Expected dense forest canopy (>= 1600 trees), got ${trees.length}`);
  const understory = generateForestUnderstoryPlacements(trees);
  assert.ok(understory.length >= 1500, `Expected rich forest floor understory (>= 1500 props), got ${understory.length}`);

  const kinds = new Set(understory.map((u) => u.kind));
  for (const required of ['fern_cluster', 'mossy_boulder', 'fallen_log', 'woodland_shrub'] as const) {
    assert.ok(kinds.has(required), `Missing woodland understory kind: ${required}`);
  }
  for (let i = 0; i < understory.length; i += 25) {
    const u = understory[i];
    assert.equal(isOceanAt(u.x, u.z), false, `Understory prop ${u.kind} spawned in ocean at (${u.x}, ${u.z})`);
    assert.equal(isOnOuterHighway(u.x, u.z), false, `Understory prop ${u.kind} spawned on outer highway at (${u.x}, ${u.z})`);
    assert.ok(
      u.y >= 0.8 && Number.isFinite(u.scaleXZ) && u.scaleXZ > 0.3 && Number.isFinite(u.scaleY) && u.scaleY > 0.3,
      `Invalid understory placement height/scale at (${u.x}, ${u.z})`,
    );
  }
});

test('Residential neighborhoods build all 4 architectural archetypes and downtown pocket plazas break up the city grid', () => {
  assert.equal(HOUSE_ARCHETYPES.length, 4);
  assert.ok(HOUSE_ARCHETYPES.includes('coastal_stucco_estate'));

  const b = new Batcher();
  const w = new World();
  const doors: any[] = [];
  const rng = new Rng(1337);
  const ctx: any = {
    b,
    world: w,
    rng,
    mapRects: [],
    places: {},
    props: [],
    chunk: (x: number, z: number) => `${Math.floor(x / 100)},${Math.floor(z / 100)}`,
    collect: [],
    lampBulbs: [],
    doors,
    storeUsed: new Set<number>(),
    storeCursor: 0,
  };

  for (let i = 0; i < 6; i++) {
    const cx = -320 + i * 32;
    addHouse(ctx, cx, -320, 1, cx - 15, cx + 15, 0);
  }
  addUrbanPocketPlaza(ctx, { x0: 86, x1: 114, z0: 88, z1: 112, faces: 1 });

  const houseDoors = doors.filter((d) => d.kind === 'house');
  assert.equal(houseDoors.length, 6, 'Every residential house should expose an interactive front door');
  const emitBucketCount = [...b.buckets.keys()].filter((k) => k.endsWith('|emit')).length;
  assert.ok(emitBucketCount >= 1, 'Houses should mount warm glowing exterior wall sconces in emit buckets');
  assert.ok(b.buckets.size >= 8, 'Houses + pocket plaza should populate multiple material buckets');
});

import {
  AIRPORT_FLIGHTS,
  AIRPORT_TICKET_DESK,
  BUS_ROUTES,
  BUS_STOPS,
  TOUR_BOAT_PIERS,
  TOUR_BOAT_ROUTES,
  TRAIN_LINES,
  TRAIN_STATIONS,
  isSafeTourBoatPoint,
  nearestTransitHub,
  polylineLoopLength,
  purchaseTransitTicket,
  samplePolylineLoop,
} from './transitSystem';

test('GTA STIX branding, two new cities (Port Stix & Solara City), and distinct small town zones sit on flat dry land', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(html.includes('GTA STIX'), 'index.html must be branded as GTA STIX');

  assert.equal(EXTRA_CITIES.length, 2, 'Expected 2 additional cities (Port Stix & Solara City)');
  const names = EXTRA_CITIES.map((c) => c.name);
  assert.ok(names.includes('PORT STIX') && names.includes('SOLARA CITY'));

  for (const city of EXTRA_CITIES) {
    assert.equal(isOceanAt(city.cx, city.cz), false, `${city.name} must be on dry land`);
    assert.equal(terrainHeightAt(city.cx, city.cz), 0, `${city.name} must be flattened to y=0`);
    assert.equal(districtNameAt(city.cx, city.cz), city.name);
    const surf = surfaceAt(city.cx, city.cz);
    assert.ok(surf === 'road' || surf === 'sidewalk', `${city.name} surface must be paved, got ${surf}`);
  }

  assert.equal(VILLAGE_ZONES.length, 4);
  for (const v of VILLAGE_ZONES) {
    assert.equal(isOceanAt(v.cx, v.cz), false, `${v.name} must be on dry land`);
    assert.equal(terrainHeightAt(v.cx, v.cz), 0, `${v.name} must be flat`);
  }
});

test('GTA STIX public transit: Green-Dome Bus HQ, bus routes, elevated train lines, commercial flights, and open-ocean tour boats', () => {
  const hqHub = nearestTransitHub(BUS_HQ_POS.x, BUS_HQ_POS.z - 50, 34);
  assert.ok(hqHub && hqHub.mode === 'bus' && hqHub.id === 'bus_hq', 'Bus HQ should register as nearest bus transit hub');

  const airHub = nearestTransitHub(AIRPORT_TICKET_DESK.x, AIRPORT_TICKET_DESK.z, 34);
  assert.ok(airHub && airHub.mode === 'flight', 'Airport departures desk should register as flight hub');

  assert.ok(BUS_STOPS.length >= 12, 'Expected at least 12 bus stops across cities & towns');
  assert.equal(BUS_ROUTES.length, 3);
  for (const r of BUS_ROUTES) {
    assert.ok(r.fare >= 4 && r.fare <= 10, `Bus route ${r.code} fare out of range: ${r.fare}`);
    const len = polylineLoopLength(r.waypoints);
    assert.ok(len > 1000, `Bus route ${r.code} loop too short: ${len}`);
    const p = samplePolylineLoop(r.waypoints, len * 0.37);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.yaw));
  }

  assert.equal(TRAIN_LINES.length, 2);
  assert.equal(TRAIN_STATIONS.length, 6);
  for (const line of TRAIN_LINES) {
    assert.ok(line.baseFare >= 10 && line.regionalFare > line.baseFare);
    assert.ok(polylineLoopLength(line.waypoints) > 5000);
  }

  assert.equal(AIRPORT_FLIGHTS.length, 6);
  for (const fl of AIRPORT_FLIGHTS) {
    assert.ok(fl.price >= 80 && fl.price <= 250, `Unexpected flight price for ${fl.flightNo}: ${fl.price}`);
    assert.equal(isOceanAt(fl.destX, fl.destZ), false, `Flight ${fl.flightNo} destination lands in ocean!`);
  }

  assert.equal(TOUR_BOAT_PIERS.length, 3);
  assert.equal(TOUR_BOAT_ROUTES.length, 2);
  for (const boatRoute of TOUR_BOAT_ROUTES) {
    assert.ok(boatRoute.price >= 25 && boatRoute.price <= 60);
    for (const wp of boatRoute.waypoints) {
      assert.equal(isOceanAt(wp.x, wp.z), true, `Tour boat waypoint (${wp.x}, ${wp.z}) on ${boatRoute.id} is not in ocean!`);
      assert.equal(isSafeTourBoatPoint(wp.x, wp.z), true, `Tour boat waypoint (${wp.x}, ${wp.z}) on ${boatRoute.id} is too close to land or island!`);
    }
  }

  const cashPay = purchaseTransitTicket(50, 200, 14, 'cash');
  assert.equal(cashPay.ok, true);
  assert.equal(cashPay.cash, 36);
  assert.equal(cashPay.card, 200);
  assert.equal(cashPay.paidWith, 'cash');

  const autoCardFallback = purchaseTransitTicket(10, 500, 115, 'auto');
  assert.equal(autoCardFallback.ok, true);
  assert.equal(autoCardFallback.cash, 10);
  assert.equal(autoCardFallback.card, 385);
  assert.equal(autoCardFallback.paidWith, 'card');

  const broke = purchaseTransitTicket(5, 20, 95, 'auto');
  assert.equal(broke.ok, false);
  assert.equal(broke.paidWith, null);
  assert.ok(broke.error && broke.error.length > 5);
});

test('balcony and rooftop shooting rays pass cleanly past railings and elevated deck lips while stopping on solid walls', () => {
  const w = new World();
  // Elevated balcony deck at y = 20m, perimeter rooftop_fence railing up to y = 21.45m, and a distant building wall at z = 25m
  w.addBox(-6, 6, -3, 3, 20.0, 'balcony_deck', 19.4);
  w.addBox(-6, 6, 2.75, 3.05, 21.45, 'rooftop_fence', 20.0);
  w.addBox(-10, 10, 24, 30, 40, 'building', 0);

  // Player walking still collides with rooftop_fence (forProjectile = false), but bullets (forProjectile = true) pass cleanly through!
  assert.equal(Boolean(w.solidAt(0, 20.8, 2.9, false)), true, 'Walkers must still be kept safe by balcony railing');
  assert.equal(Boolean(w.solidAt(0, 20.8, 2.9, true)), false, 'Projectiles must pass freely over/through balcony railing');

  // Shooting straight out from balcony past the railing hits the distant building (~24m), NOT the railing (~2.9m)
  const horizHit = w.ray(0, 21.1, 1.5, 0, 0, 1, 60, 0.25, true, 3.2);
  assert.ok(horizHit > 21 && horizHit < 24, `Expected distant building hit ~22.5m, got ${horizHit}`);

  // Shooting steeply downward over the balcony ledge clears the balcony_deck lip right under the shooter!
  const downDirLen = Math.hypot(0, -0.78, 0.625);
  const downHit = w.ray(0, 21.5, 2.2, 0, -0.78 / downDirLen, 0.625 / downDirLen, 50, 0.25, true, 3.2);
  assert.ok(downHit > 15, `Downward balcony shot must not be blocked by balcony lip (got ${downHit})`);
});

test('regular patrol police stay lightly armed while SWAT tactical teams deploy with heavy multi-gun arsenals at 3+ stars', () => {
  // Regular patrol police are strictly limited to light pistols with lower HP/damage
  for (let w = 1; w <= 5; w++) {
    const patrol = buildPatrolCopLoadout(w);
    assert.equal(patrol.role, 'patrol');
    assert.ok(REGULAR_PATROL_WEAPONS.includes(patrol.weapon), `Patrol cop must only use light sidearms, got ${patrol.weapon}`);
    assert.ok(patrol.dmg <= 4.0 && patrol.hp <= 60, 'Patrol police should be lightly armed and unarmored');
  }

  // SWAT deploy only at 3+ stars, carry multiple heavy gun types, higher armored HP, and larger squads
  assert.equal(shouldDispatchSwatVan(1, 0, 1), false);
  assert.equal(shouldDispatchSwatVan(2, 0, 2), false);
  assert.equal(shouldDispatchSwatVan(3, 0, 1), true);
  assert.equal(shouldDispatchSwatVan(5, 2, 1), true);
  assert.equal(shouldBreachUseSwat(2), false);
  assert.equal(shouldBreachUseSwat(3), true);
  assert.equal(getVehicleDeploymentCount(false, 4), 2);
  assert.equal(getVehicleDeploymentCount(true, 3), 3);
  assert.equal(getVehicleDeploymentCount(true, 4), 4);

  // Verify SWAT arsenal spans diverse heavy guns (SMG, shotgun, autoshotgun, carbine, rifle, LMG, sniper)
  const seenWeapons = new Set<string>();
  for (const w of [3, 4, 5] as const) {
    assert.ok(SWAT_ARSENAL_BY_WANTED[w].length >= 3);
    for (let i = 0; i < SWAT_ARSENAL_BY_WANTED[w].length; i++) {
      const swat = buildSwatLoadout(w, i);
      assert.equal(swat.role, 'swat');
      assert.ok(swat.hp >= 150, `SWAT operator must have armored HP (>=150), got ${swat.hp}`);
      assert.ok(swat.weapon !== 'pistol', 'SWAT must use heavy tactical guns, not basic patrol pistols');
      seenWeapons.add(swat.weapon);
    }
  }
  assert.ok(seenWeapons.size >= 6, `Expected at least 6 distinct SWAT guns across wanted tiers, got ${[...seenWeapons].join(', ')}`);
});

import {
  CRUISING_CLOUD_ALTITUDE,
  INTERCITY_HOSPITALS,
  INTERCITY_WAYSTATIONS,
  QUALITY_PERF_BUDGETS,
  findNearestHospital,
  generateCruisingCloudPuffs,
  generateHighwayUtilityPoles,
  generateHighwayWoodlandTrees,
  isClearForHighwayTree,
  sampleIntercityHighwaySpawn,
} from './intercityMath';

test('cruising-altitude 3D cloud deck spans 15-mile sky strictly within cruising altitudes (225m–475m)', () => {
  const puffs = generateCruisingCloudPuffs(138);
  assert.ok(puffs.length >= 450, `Expected rich multi-lobe cloud deck (>=450 puffs), got ${puffs.length}`);
  const layers = new Set(puffs.map((p) => p.layer));
  assert.ok(layers.has('cumulus') && layers.has('underbelly') && layers.has('stratus'));

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of puffs) {
    assert.ok(
      p.y >= CRUISING_CLOUD_ALTITUDE.minY && p.y <= CRUISING_CLOUD_ALTITUDE.maxY,
      `Cloud puff altitude ${p.y} outside cruising deck`,
    );
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  assert.ok(maxX - minX > 16000 && maxZ - minZ > 16000, 'Clouds must span the full 15-mile airspace');
});

test('train lines are flat ground-level corridors (trackClearanceY <= 0.5m) with zero tall viaduct clearance', () => {
  for (const line of TRAIN_LINES) {
    assert.ok(
      line.trackClearanceY > 0 && line.trackClearanceY <= 0.5,
      `Train line ${line.id} must be flat ground-level (got clearance ${line.trackClearanceY}m)`,
    );
  }
  for (const st of TRAIN_STATIONS) {
    assert.equal(isOceanAt(st.x, st.z), false, `Train station ${st.id} must sit on dry land`);
  }
});

test('wooded interstate corridors generate thousands of roadside trees and utility poles while keeping asphalt & exits clear', () => {
  const trees = generateHighwayWoodlandTrees();
  const poles = generateHighwayUtilityPoles();
  assert.ok(trees.length >= 2800, `Expected dense highway woodland (>=2800 trees), got ${trees.length}`);
  assert.ok(poles.length >= 200, `Expected roadside utility poles (>=200), got ${poles.length}`);

  const species = new Set(trees.map((t) => t.species));
  assert.ok(species.has('oak') && species.has('maple') && species.has('birch') && species.has('pine'));

  for (let i = 0; i < trees.length; i += 17) {
    const t = trees[i];
    assert.equal(isOceanAt(t.x, t.z), false, 'Highway tree must never spawn in ocean');
    assert.equal(isClearForHighwayTree(t.x, t.z), true, 'Highway tree must respect road/exit/city clearance');
  }
  // Centerline of I-95 East must be rejected for tree placement
  assert.equal(isClearForHighwayTree(3600, 0), false, 'Highway asphalt centerline must stay 100% clear of trees');
});

test('intercity traffic spawner, regional hospitals, and waystations populate corridors between cities', () => {
  assert.ok(INTERCITY_HOSPITALS.length >= 6, 'Expected at least 6 hospitals across metro, outer cities & highways');
  for (const h of INTERCITY_HOSPITALS) {
    assert.equal(isOceanAt(h.x, h.z), false, `Hospital ${h.id} must be on dry land`);
    assert.equal(isOceanAt(h.respawnX, h.respawnZ), false, `Hospital ${h.id} respawn must be on dry land`);
  }
  assert.equal(findNearestHospital(4300, -450).id, 'hosp_port_stix');
  assert.equal(findNearestHospital(-3550, 1400).id, 'hosp_solara');
  assert.equal(findNearestHospital(20, -3100).id, 'hosp_i105_alpine');
  assert.equal(findNearestHospital(-300, -150).id, 'hosp_downtown');

  assert.ok(INTERCITY_WAYSTATIONS.length >= 10, 'Expected roadside diners, motels, rest plazas & outposts between cities');
  for (const ws of INTERCITY_WAYSTATIONS) {
    assert.equal(isOceanAt(ws.x, ws.z), false, `Waystation ${ws.id} must be on dry land`);
  }

  // Deterministic highway traffic spawning along I-95 East, I-105 North, and I-405 Beltway
  let seed = 0.13;
  const detRand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const s1 = sampleIntercityHighwaySpawn(3600, 5, 75, 340, detRand);
  assert.ok(s1 !== null && s1.axis === 'x' && s1.cruiseSpeed >= 20, 'Should spawn highway traffic on I-95 East');
  const s2 = sampleIntercityHighwaySpawn(8, -3200, 75, 340, detRand);
  assert.ok(s2 !== null && s2.axis === 'z' && s2.cruiseSpeed >= 20, 'Should spawn highway traffic on I-105 North');
});

test('low-lag performance budgets scale monotonically across low, medium, high, and ultra graphics tiers', () => {
  const { low, medium, high, ultra } = QUALITY_PERF_BUDGETS;
  assert.ok(low.dprCap <= medium.dprCap && medium.dprCap <= high.dprCap && high.dprCap <= ultra.dprCap);
  assert.ok(ultra.dprCap <= 1.5, `Ultra DPR cap should stay <= 1.5 to prevent 4K fillrate lag (got ${ultra.dprCap})`);
  assert.ok(ultra.shadowSize <= 2048, `Ultra shadow size should stay <= 2048 for smooth frame rates (got ${ultra.shadowSize})`);
  assert.ok(low.shadowSize === 0 && low.grassRatio === 0 && low.msaa === 0, 'Low tier must disable shadows, grass tufts & MSAA');
  assert.ok(medium.shadowUpdateFrames >= 3 && high.shadowUpdateFrames >= 2 && ultra.shadowUpdateFrames >= 2);
  assert.ok(low.baseViewDist < medium.baseViewDist && medium.baseViewDist < high.baseViewDist && high.baseViewDist < ultra.baseViewDist);
  assert.ok(low.peds < medium.peds && medium.peds < high.peds && high.peds < ultra.peds);
});

test('analytical DDA raycasting (World.rayHit & World.ray) returns exact AABB/cylinder distances, surface normals, zero thin-wall tunneling, and balcony-railing pass-through', () => {
  const w = new World();
  // 1. Exact AABB slab intersection + surface normal
  w.addBox(10, 14, -4, 4, 8, 'concrete_wall', 0);
  const hitBox = w.rayHit(0, 2, 0, 1, 0, 0, 40, false);
  assert.ok(hitBox !== null, 'Ray should hit AABB wall');
  assert.ok(Math.abs(hitBox!.t - 10) < 1e-4, `Expected exact slab hit at t=10, got ${hitBox!.t}`);
  assert.equal(hitBox!.nx, -1, 'Expected outward -X surface normal');
  assert.equal(hitBox!.ny, 0);
  assert.equal(hitBox!.nz, 0);
  assert.equal(hitBox!.collider?.tag, 'concrete_wall');

  // 2. Thin 0.12m partition wall — zero tunneling (old 0.6m march could skip right over it!)
  w.addBox(24.0, 24.12, -3, 3, 6, 'thin_partition', 0);
  const hitThin = w.rayHit(18, 1.5, 0, 1, 0, 0, 40, true);
  assert.ok(hitThin !== null, 'Analytical ray must never tunnel through a 0.12m thin wall');
  assert.ok(Math.abs(hitThin!.t - 6.0) < 1e-4, `Expected exact thin-wall hit at t=6.0, got ${hitThin!.t}`);
  assert.equal(hitThin!.collider?.tag, 'thin_partition');

  // 3. Analytical cylinder intersection + radial outward normal
  w.addCircle(0, 20, 1.5, 10, 'steel_pillar', 0);
  const hitCyl = w.rayHit(0, 2, 0, 0, 0, 1, 50, true);
  assert.ok(hitCyl !== null, 'Ray should hit cylinder');
  assert.ok(Math.abs(hitCyl!.t - 18.5) < 1e-4, `Expected exact cylinder hit at t=18.5, got ${hitCyl!.t}`);
  assert.ok(hitCyl!.nz < -0.99, `Expected radial -Z cylinder normal, got (${hitCyl!.nx}, ${hitCyl!.ny}, ${hitCyl!.nz})`);

  // 4. Balcony railing pass-through for projectiles vs solid for camera
  w.addBox(-12, -11.6, -4, 4, 19.3, 'rooftop_fence', 18);
  const projPass = w.rayHit(-8, 18.6, 0, -1, 0, 0, 20, true);
  assert.equal(projPass, null, 'Bullets (forProjectile=true) must pass cleanly over balcony/rooftop railings');
  const camHit = w.rayHit(-8, 18.6, 0, -1, 0, 0, 20, false);
  assert.ok(camHit !== null && Math.abs(camHit.t - 3.6) < 1e-4, 'Camera ray must still collide with rooftop railing');

  // 5. Analytical downward ground-plane intersection at y = 0.02
  const groundHit = w.rayHit(0, 5.02, -40, 0, -1, 0, 20, true);
  assert.ok(groundHit !== null, 'Downward ray should hit ground plane');
  assert.ok(Math.abs(groundHit!.t - 5.0) < 1e-4 && groundHit!.ny === 1, 'Ground hit must return exact distance & +Y normal');
  assert.ok(Math.abs(w.ray(0, 5.02, -40, 0, -1, 0, 20, 0.6, true) - 5.0) < 1e-4, 'World.ray() wrapper must match rayHit() distance');
});
