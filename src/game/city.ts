// City & 15 mi x 15 mi Coastal Open World assembly: terrain/dunes, beach resort, roads, blocks, landmarks, lighting and signals.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BEACH_ZONES, BLOCK_HALF, CAMPSITE_ZONE, COASTAL_ISLETS, DECK, DISTRICTS, FARM_ZONES, FOREST_ZONES, HALF, INNER_HALF, MILITARY_BASE, MOUNT_NOVA, NATIONAL_PARKS, NB, OCEAN_WATER_Y, P, PARK_OFF, PIER_X, ROAD_W, RURAL_GAS_STATIONS, Rng,
  SIDEWALK_Y, SUBURBAN_ZONES, VILLAGE_ZONES, WORLD_HALF, beachAt, blockCenter, coastlineZAt, extraCityAt, farmAt, farmCropFieldAt, forestAt, groundHeight, isInCampsite, isInMilitaryBase, isInSuburbanZone, isOceanAt, isOnOuterHighway,
  nationalParkAt, nearestRuralGasStation, roadLine, shouldIncludeOceanQuad, signalState, signedCoastDistanceAt, surfaceAt, terrainHeightAt, villageAt,
} from './config';
import { Batcher, box, curbFrame, cyl, finish, flat, ringFlat, sph } from './geo';
import * as T from './textures';
import { World } from './world';
import {
  BCtx, Door, Lot, MapRect, Place, PropSpawn, addAirport, addBank, addBeachfront, addBoardwalkWheel, addBuilding,
  addCarDealership, addCasino, addCathedralOfCommerce, addContainers, addCrane, addFlagshipShop, addGas, addGunShop, addHospital, addHouse, addLamp, addLittleHavanaBlock, addPark,
  addParkingGarage, addPaySpray, addPolice, addRuralGasStation, addSilos, addStripMallBlock, addSuburbanDistrict, addSurfaceParkingLot, addTower, addTree, addUrbanPocketPlaza,
  addWarehouse, addWynwoodArtsBlock, beachProps, buildingInLot, splitLots,
} from './buildings';
import type { FacadeStyle } from './textures';
import { buildInfrastructure } from './infra';
import { buildInteriors, Room } from './interiors';
import { microtextures } from './microtextures';
import { ATM_LOCATIONS, BANK_BRANCHES } from './bankingSystem';
import { buildRealisticGrassField } from './grassField';
import { buildRuralFarmsAndForestDetail } from './ruralFarms';
import { buildWorldOverhaul } from './worldOverhaul';
import { DepartingFlightManager } from './flightTraffic';
import { buildCrestForests } from './crestForests';
import { TransitFleetManager, buildBusHeadquarters, buildBusStops, buildTourBoatPiers, buildTrainNetwork } from './transit3d';
import { buildCruisingClouds } from './cruisingClouds';
import { buildHighwayWoodlands } from './highwayWoodlands';
import { buildIntercityFacilities } from './intercityBuildings';
import { QUALITY_PERF_BUDGETS, type TierPerfBudget } from './intercityMath';
import type { QualityTier } from './dlssSim';

export interface ParkingSpot { x: number; z: number; yaw: number; used: boolean; id: number; police?: boolean }
export interface CityData {
  group: THREE.Group;
  world: World;
  mapRects: MapRect[];
  places: Record<string, Place>;
  props: PropSpawn[];
  parking: ParkingSpot[];
  collect: Place[];
  doors: Door[];
  rooms: Room[];
  flights: DepartingFlightManager['flights'];
  transitFleet: TransitFleetManager;
  update(dt: number, time: number, camX?: number, camZ?: number, camY?: number, inInterior?: boolean, softwareGl?: boolean): void;
  setNight(n: number): void;
  setAtmosphere(
    top: THREE.Color,
    hor: THREE.Color,
    sunDir: THREE.Vector3,
    sunCol: THREE.Color,
    fogCol: THREE.Color,
    night: number,
    fogNear: number,
    fogFar: number,
  ): void;
  setRtx(enabled: boolean): void;
  setMicrotextures(enabled: boolean): void;
  setGrassVisible(visible: boolean): void;
  setQualityTier(tier: QualityTier): void;
  ocean: THREE.Mesh;
}

export function buildCity(): CityData {
  const group = new THREE.Group();
  const world = new World();
  const rng = new Rng(20240611);
  const batch = new Batcher();
  const chunk = (x: number, z: number) => `${Math.floor((x + WORLD_HALF + 400) / 820)}_${Math.floor((z + WORLD_HALF + 400) / 820)}`;
  const ctx: BCtx = {
    b: batch, world, rng, mapRects: [], places: {}, props: [], chunk, collect: [], lampBulbs: [], doors: [],
    storeUsed: new Set<number>(), storeCursor: 0,
  };
  const mapRects = ctx.mapRects;

  // ---------------------------------------------------------------- PBR & Simulated RTX materials
  const mats: Record<string, THREE.Material> = {};
  const facadeMats: THREE.MeshStandardMaterial[] = [];
  (['brick', 'office', 'glass', 'stone', 'apartment', 'industrial'] as FacadeStyle[]).forEach((s, i) => {
    const t = T.makeFacade(s, 100 + i * 17);
    const m = s === 'glass'
      ? new THREE.MeshPhysicalMaterial({
        map: t.map, bumpMap: t.bump, bumpScale: 0.10,
        emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true,
        roughness: 0.14, metalness: 0.48, clearcoat: 0.42, clearcoatRoughness: 0.12, envMapIntensity: 0.92,
      })
      : new THREE.MeshStandardMaterial({
        map: t.map, bumpMap: t.bump, bumpScale: 0.36,
        emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true,
        roughness: 0.88, metalness: 0.03, envMapIntensity: 0.28,
      });
    mats['f_' + s] = m;
    facadeMats.push(m);
  });
  const st = T.makeStorefront(55);
  mats.store = new THREE.MeshPhysicalMaterial({
    map: st.map, bumpMap: st.bump, bumpScale: 0.18,
    emissiveMap: st.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true,
    roughness: 0.64, metalness: 0.10, clearcoat: 0.18, clearcoatRoughness: 0.32, envMapIntensity: 0.40,
  });
  facadeMats.push(mats.store as THREE.MeshStandardMaterial);
  const atlas = T.makeSignAtlas();
  const signMat = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.56, vertexColors: true, roughness: 0.42 });
  mats.sign = signMat;
  signMat.userData.cast = false;
  const hwAtlas = T.makeHighwaySignAtlas();
  const hwSignMat = new THREE.MeshStandardMaterial({ map: hwAtlas, emissiveMap: hwAtlas, emissive: 0xffffff, emissiveIntensity: 0.35, vertexColors: true, roughness: 0.45 });
  mats.hwSign = hwSignMat;
  hwSignMat.userData.cast = false;
  const exitGoreAtlas = T.makeExitGoreSignAtlas();
  const exitSignMat = new THREE.MeshStandardMaterial({
    map: exitGoreAtlas,
    emissiveMap: exitGoreAtlas,
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.42,
    metalness: 0.08,
  });
  mats.exitSign = exitSignMat;
  exitSignMat.userData.cast = false;
  const ads = T.makeAdAtlas();
  const adMat = new THREE.MeshStandardMaterial({ map: ads, emissiveMap: ads, emissive: 0xffffff, emissiveIntensity: 0.25, vertexColors: true, roughness: 0.68 });
  mats.ad = adMat;
  const leafAtlas = T.makeLeafAtlas();
  mats.leaf = new THREE.MeshStandardMaterial({ map: leafAtlas, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.86, metalness: 0 });
  // Disable alpha-tested double-sided foliage shadow casting to drastically cut shadow-pass GPU lag across all tiers
  mats.leaf.userData.cast = false;
  mats.emit = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  mats.glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xb8d6ea, roughness: 0.10, metalness: 0.22, clearcoat: 0.55, clearcoatRoughness: 0.10, transparent: true, opacity: 0.42, envMapIntensity: 0.92 });
  mats.greenDome = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    color: 0x10b981,
    emissive: 0x065f46,
    emissiveIntensity: 0.22,
    roughness: 0.10,
    metalness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.80,
    depthWrite: false,
    envMapIntensity: 1.05,
  });
  const brickWallBump = T.makeBrickBump();
  mats.brickWall = new THREE.MeshStandardMaterial({
    map: T.makeBrickWall(),
    bumpMap: brickWallBump,
    bumpScale: 0.44,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });
  const timberSidingBump = T.makeTimberBump();
  mats.woodSiding = new THREE.MeshStandardMaterial({
    map: T.makeTimberSiding(),
    bumpMap: timberSidingBump,
    bumpScale: 0.36,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });
  const floorWoodBump = T.makeFloorboardsBump();
  const upholsteryTex = T.makeUpholstery();
  const upholsteryBump = T.makeUpholsteryBump();
  const plasterBump = T.makeWallPlasterBump();
  const propBump = T.makePropMicroBump();
  const exitSignTex = T.makeExitSign();
  mats.intWall = new THREE.MeshStandardMaterial({ map: T.makeWallPlaster(), bumpMap: plasterBump, bumpScale: 0.045, vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.14 });
  mats.intCeil = new THREE.MeshStandardMaterial({ map: T.makeCeilingTile(), bumpMap: plasterBump, bumpScale: 0.035, vertexColors: true, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.14 });
  mats.intTrim = new THREE.MeshStandardMaterial({ map: T.makeWood(), bumpMap: floorWoodBump, bumpScale: 0.035, vertexColors: true, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.16 });
  mats.intFloorWood = new THREE.MeshStandardMaterial({
    map: T.makeFloorboards(),
    bumpMap: floorWoodBump,
    bumpScale: 0.055,
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  mats.intFloorWood.userData.cast = false;
  mats.intWood = new THREE.MeshStandardMaterial({
    map: T.makeWood(),
    bumpMap: floorWoodBump,
    bumpScale: 0.04,
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  mats.intAccent = new THREE.MeshStandardMaterial({ bumpMap: propBump, bumpScale: 0.04, vertexColors: true, roughness: 0.72, metalness: 0.06, envMapIntensity: 0.20 });
  mats.carpet = new THREE.MeshStandardMaterial({
    map: upholsteryTex,
    bumpMap: upholsteryBump,
    bumpScale: 0.055,
    vertexColors: true,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.10,
    polygonOffset: true,
    polygonOffsetFactor: -1.5,
    polygonOffsetUnits: -1.5,
  });
  mats.carpet2 = new THREE.MeshStandardMaterial({
    map: upholsteryTex,
    bumpMap: upholsteryBump,
    bumpScale: 0.055,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1.5,
    polygonOffsetUnits: -1.5,
  });
  mats.intExitSign = new THREE.MeshStandardMaterial({
    map: exitSignTex,
    emissiveMap: exitSignTex,
    emissive: 0xffffff,
    emissiveIntensity: 1.45,
    vertexColors: true,
    roughness: 0.30,
  });
  mats.intExitSign.userData.cast = false;
  const intTileTex = T.makeInteriorTile();
  intTileTex.repeat.set(1, 1);
  mats.intTile = new THREE.MeshStandardMaterial({ map: intTileTex, bumpMap: propBump, bumpScale: 0.025, vertexColors: true, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mats.intTile.userData.cast = false;
  const marbleTex = T.makeInteriorMarble();
  marbleTex.repeat.set(1, 1);
  mats.intMarble = new THREE.MeshStandardMaterial({ map: marbleTex, bumpMap: propBump, bumpScale: 0.015, color: 0xf4f0e8, vertexColors: true, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.24, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mats.intMarble.userData.cast = false;
  const gravel = T.makeGravel();
  mats.roof = new THREE.MeshStandardMaterial({ map: gravel, bumpMap: propBump, bumpScale: 0.06, vertexColors: true, roughness: 0.98, envMapIntensity: 0.14 });
  mats.prop = new THREE.MeshStandardMaterial({ bumpMap: propBump, bumpScale: 0.045, vertexColors: true, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.24 });
  mats.propMetal = new THREE.MeshStandardMaterial({ bumpMap: propBump, bumpScale: 0.026, vertexColors: true, roughness: 0.28, metalness: 0.72, envMapIntensity: 0.78 });
  mats.red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.12, 0.08), toneMapped: false });
  const roadBump = T.makeRoadBump();
  const concBump = T.makeConcreteBump();
  const grassBump = T.makeGrassBump();
  const gSidewalk = new THREE.MeshStandardMaterial({ map: T.makeSidewalk(), bumpMap: T.makeSidewalkBump(), bumpScale: 0.24, vertexColors: true, roughness: 0.94, envMapIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: 0.35, polygonOffsetUnits: 0.35 });
  const gConc = new THREE.MeshStandardMaterial({ map: T.makeConcrete(), bumpMap: concBump, bumpScale: 0.20, vertexColors: true, roughness: 0.93, envMapIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: 0.35, polygonOffsetUnits: 0.35 });
  const gAsph = new THREE.MeshStandardMaterial({ map: T.makeAsphaltLot(), bumpMap: roadBump, bumpScale: 0.22, vertexColors: true, roughness: 0.93, envMapIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: 0.45, polygonOffsetUnits: 0.45 });
  const gGrass = new THREE.MeshStandardMaterial({ map: T.makeGrass(), bumpMap: grassBump, bumpScale: 0.22, vertexColors: true, roughness: 0.96, envMapIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: 0.4, polygonOffsetUnits: 0.4 });
  const gSand = new THREE.MeshStandardMaterial({ map: T.makeSand(), bumpMap: T.makeSandBump(), bumpScale: 0.24, vertexColors: true, roughness: 0.96, envMapIntensity: 0.14 });
  const gWood = new THREE.MeshStandardMaterial({ map: T.makeWood(), bumpMap: floorWoodBump, bumpScale: 0.18, vertexColors: true, roughness: 0.80, envMapIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: 0.2, polygonOffsetUnits: 0.2 });
  const runwayMat = new THREE.MeshStandardMaterial({ map: T.makeRunwayTexture(), bumpMap: roadBump, bumpScale: 0.16, vertexColors: true, roughness: 0.92, envMapIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -0.25, polygonOffsetUnits: -0.25 });
  for (const m of [gSidewalk, gConc, gAsph, gGrass, gSand, gWood, runwayMat]) m.userData.cast = false;
  Object.assign(mats, { g_sidewalk: gSidewalk, conc: gConc, g_asph: gAsph, g_grass: gGrass, g_sand: gSand, wood: gWood, runway: runwayMat });
  mats.water = new THREE.MeshPhysicalMaterial({ color: 0x2692ba, emissive: 0x0a3044, emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.02, clearcoat: 0.22, clearcoatRoughness: 0.24, vertexColors: true, envMapIntensity: 0.72, polygonOffset: true, polygonOffsetFactor: -0.6, polygonOffsetUnits: -0.6 });
  mats.pool = new THREE.MeshPhysicalMaterial({ color: 0x35c4e6, roughness: 0.12, metalness: 0.04, clearcoat: 0.28, emissive: 0x0e5668, emissiveIntensity: 0.45, envMapIntensity: 0.65, polygonOffset: true, polygonOffsetFactor: -0.6, polygonOffsetUnits: -0.6 });
  mats.water.userData.cast = false; mats.pool.userData.cast = false;
  const roadRough = T.makeRoadRoughness();
  roadRough.repeat.set(1, 1);
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: T.makeRoad(), bumpMap: roadBump, bumpScale: 0.22,
    roughnessMap: roadRough, roughness: 0.94, metalness: 0.0,
    clearcoat: 0.0, clearcoatRoughness: 0.85, envMapIntensity: 0.18, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: 0.25, polygonOffsetUnits: 0.25,
  });
  const interMat = new THREE.MeshPhysicalMaterial({
    map: T.makeIntersection(), bumpMap: roadBump, bumpScale: 0.22,
    roughnessMap: roadRough, roughness: 0.94, metalness: 0.0,
    clearcoat: 0.0, clearcoatRoughness: 0.85, envMapIntensity: 0.18, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: 0.15, polygonOffsetUnits: 0.15,
  });
  const xwMat = new THREE.MeshStandardMaterial({ map: T.makeCrosswalk(), vertexColors: true, roughness: 0.88, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2.0, polygonOffsetUnits: -2.0 });
  for (const m of [roadMat, interMat, xwMat]) m.userData.cast = false;
  Object.assign(mats, { road: roadMat, inter: interMat, xwalk: xwMat });
  microtextures.registerCityMaterials(mats);

  // ---------------------------------------------------------------- 15 mi x 15 mi continuous shoreline-focused terrain mesh (matches terrainHeightAt 1:1)
  {
    const HALF_SPAN = WORLD_HALF + 800; // 12,800m half-span -> 25,600m x 25,600m
    const SEG = 300;
    const tGeo = new THREE.PlaneGeometry(2, 2, SEG, SEG);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const uvAttr = tGeo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(0x6fa14f);
    const cLushMeadow = new THREE.Color(0x558a3e);
    const cWarmPasture = new THREE.Color(0x88ab54);
    const cForestFloor = new THREE.Color(0x2a4522);
    const cForestHumus = new THREE.Color(0x4b3b28);
    const cRedwoodFloor = new THREE.Color(0x4c3724);
    const cForestMoss = new THREE.Color(0x3a5d29);
    const cCanyonRed = new THREE.Color(0xb96846);
    const cCanyonMesa = new THREE.Color(0xcf8458);
    const cFarmDirt = new THREE.Color(0x6e5336);
    const cFarmWheat = new THREE.Color(0xc2a24a);
    const cFarmCropGreen = new THREE.Color(0x5d8d3b);
    const cFarmLane = new THREE.Color(0x9a825c);
    const cSand = new THREE.Color(0xe6d39c);
    const cDune = new THREE.Color(0xe2c789);
    const cWetSand = new THREE.Color(0xa69468);
    const cCliff = new THREE.Color(0x9a8f7a);
    const cRock = new THREE.Color(0x767a7e);
    const cGranite = new THREE.Color(0x686e75);
    const cSnow = new THREE.Color(0xf1f5f9);
    const cBasePad = new THREE.Color(0x626b62);
    const cCityBase = new THREE.Color(0x647a52);
    const cSeabed = new THREE.Color(0x1f566b);
    const cc = new THREE.Color();
    const ap = DECK.AIRPORT;
    // Cubic warp concentrates ~35m vertex resolution around downtown, beaches, coves & islands while reaching 12.8km seamlessly
    const warpCoord = (u: number) => HALF_SPAN * (0.42 * u + 0.58 * u * u * u);
    for (let i = 0; i < pos.count; i++) {
      const vx = warpCoord(pos.getX(i));
      const vz = warpCoord(pos.getZ(i));
      const h = terrainHeightAt(vx, vz);
      const oceanPt = isOceanAt(vx, vz);
      let vy = h;
      if (!oceanPt) {
        // Depress strictly dry paved footprints (-0.24m) so roads, sidewalks, tarmacs & runways never z-fight terrain
        const flatCore = Math.abs(vx) <= 680 && vz >= -680 && vz <= 522;
        const inSuburb = isInSuburbanZone(vx, vz, 16) !== null;
        const inGasPad = nearestRuralGasStation(vx, vz).dist <= 60;
        const inMil = isInMilitaryBase(vx, vz, 12);
        const inVil = villageAt(vx, vz, 8) !== null;
        const inAirport = vx >= ap.x0 - 20 && vx <= ap.x1 + 20 && vz >= ap.z0 - 20 && vz <= ap.z1 + 30;
        const inExtraCity = extraCityAt(vx, vz, 24) !== null;
        const inDowntownBeach = Math.abs(vx) <= 650 && vz > 522 && vz <= coastlineZAt(vx) + 4;
        if (flatCore || inSuburb || inGasPad || inMil || inVil || inAirport || inExtraCity) {
          vy = -0.24;
        } else if (inDowntownBeach) {
          // Sit cleanly beneath the high-res shoreline-conforming downtown beach strip
          vy = Math.min(h - 0.16, OCEAN_WATER_Y - 0.18);
        } else if (isOnOuterHighway(vx, vz, 20)) {
          vy = h - 0.16;
        }
      }
      pos.setXYZ(i, vx, vy, vz);
      uvAttr.setXY(i, vx / 14, vz / 14);

      if (oceanPt) {
        const sd = signedCoastDistanceAt(vx, vz);
        const shoal = Math.min(1, Math.max(0, 1 + sd / 140));
        cc.copy(cSeabed).lerp(cWetSand, shoal * 0.48);
      } else {
        const inMil = isInMilitaryBase(vx, vz, 12);
        const inSuburb = isInSuburbanZone(vx, vz, 16) !== null;
        const flatCore = Math.abs(vx) <= 680 && vz >= -680 && vz <= 522;
        const surf = surfaceAt(vx, vz, h);
        const fz = forestAt(vx, vz);
        const np = nationalParkAt(vx, vz);
        const farmPlot = farmCropFieldAt(vx, vz);
        if (inMil) {
          cc.copy(cBasePad);
        } else if (surf === 'wet_sand') {
          cc.copy(cWetSand);
        } else if (surf === 'sand') {
          if (vx < -1050 && vz > -2600 && !beachAt(vx, vz)) {
            const ridge = Math.min(1, Math.max(0, h / 18));
            cc.copy(cDune).lerp(new THREE.Color(0xefdcab), ridge * 0.45);
          } else {
            cc.copy(cSand);
          }
        } else if (inSuburb || flatCore) {
          cc.copy(cCityBase);
        } else if (farmPlot) {
          if (farmPlot.plot === 'lane' || farmPlot.plot === 'yard') {
            cc.copy(cFarmLane);
          } else if (farmPlot.plot === 'pasture') {
            const m = 0.5 + 0.5 * Math.sin(vx * 0.02 + vz * 0.018);
            cc.copy(cWarmPasture).lerp(cLushMeadow, m * 0.45);
          } else {
            const furrow = 0.5 + 0.5 * Math.sin((farmPlot.plotIndex % 2 === 0 ? vz : vx) * 0.36);
            const cropTone = farmPlot.farm.crop === 'wheat' ? cFarmWheat : cFarmCropGreen;
            cc.copy(cFarmDirt).lerp(cropTone, 0.35 + furrow * 0.55);
          }
        } else if (np && np.biome === 'canyon') {
          const strata = 0.5 + 0.5 * Math.sin(h * 0.24 + vx * 0.002);
          cc.copy(cCanyonRed).lerp(cCanyonMesa, strata * 0.6);
          if (h > 85) cc.lerp(cRock, Math.min(1, (h - 85) / 50) * 0.45);
        } else if (fz || (np && np.biome === 'redwood')) {
          const isRw = fz?.biome === 'redwood' || np?.biome === 'redwood';
          const baseF = isRw ? cRedwoodFloor : fz?.biome === 'palm' ? cLushMeadow : cForestFloor;
          const humusPatch = 0.5 + 0.5 * Math.sin(vx * 0.018 + vz * 0.015) * Math.cos(vx * 0.009 - vz * 0.011);
          const mossPatch = 0.5 + 0.5 * Math.sin(vx * 0.027 - vz * 0.021);
          cc.copy(baseF).lerp(cForestHumus, humusPatch * (isRw ? 0.52 : 0.36)).lerp(cForestMoss, mossPatch * 0.28);
          cc.lerp(cRock, Math.min(1, Math.max(0, (h - 38) / 56)) * 0.62);
        } else {
          const meadowMix = 0.5 + 0.5 * Math.sin(vx * 0.0018 + vz * 0.0014);
          const cloverMottle = 0.5 + 0.5 * Math.cos(vx * 0.012 - vz * 0.0095);
          cc.copy(cGrass).lerp(cLushMeadow, meadowMix * 0.5).lerp(cWarmPasture, cloverMottle * 0.25);
          if (h > 22 && h <= 65) {
            cc.lerp(cCliff, Math.min(1, (h - 22) / 45) * 0.55);
          } else if (h > 65) {
            cc.lerp(cRock, Math.min(1, (h - 55) / 70) * 0.85);
          }
        }
        if (h > 130) {
          cc.lerp(cGranite, Math.min(1, (h - 130) / 75) * 0.82);
        }
        if (h > 205) {
          const snowLine = 212 + Math.sin(vx * 0.008 + vz * 0.007) * 14;
          if (h > snowLine) {
            cc.lerp(cSnow, Math.min(1, (h - snowLine) / 46));
          }
        }
      }
      colors[i * 3] = cc.r; colors[i * 3 + 1] = cc.g; colors[i * 3 + 2] = cc.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();
    const terrainDetail = T.makeGrass();
    terrainDetail.repeat.set(1, 1);
    const terrainBump = T.makeGrassBump();
    terrainBump.repeat.set(1, 1);
    const terrainMesh = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({
        map: terrainDetail, bumpMap: terrainBump, bumpScale: 0.26, vertexColors: true, roughness: 0.95, metalness: 0.01,
        polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5,
      }),
    );
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
  }

  // Single continuous shoreline-conforming Ocean Beach mesh (tracks coastlineZAt(x) 1:1 & slopes seamlessly into OCEAN_WATER_Y!)
  {
    const xMin = -650, xMax = 570;
    const nx = 84, nz = 12;
    const bGeo = new THREE.PlaneGeometry(1, 1, nx, nz);
    bGeo.rotateX(-Math.PI / 2);
    const bPos = bGeo.attributes.position;
    const bUv = bGeo.attributes.uv;
    const bCol = new Float32Array(bPos.count * 3);
    const cDry = new THREE.Color(0xf4ead0);
    const cWet = new THREE.Color(0xa69468);
    const cShoal = new THREE.Color(0x52888c);
    const tmpC = new THREE.Color();
    for (let iz = 0; iz <= nz; iz++) {
      const tz = iz / nz;
      for (let ix = 0; ix <= nx; ix++) {
        const idx = iz * (nx + 1) + ix;
        const tx = ix / nx;
        const vx = xMin + (xMax - xMin) * tx;
        const cz = coastlineZAt(vx);
        const zStart = 524;
        const zEnd = cz + 22;
        const vz = zStart + (zEnd - zStart) * tz;
        // Smooth beach profile: flat dry beach -> wet surf slope passing through OCEAN_WATER_Y at exact cz -> submerged shoal
        let vy: number;
        if (vz <= cz - 22) {
          vy = 0.01;
        } else if (vz <= cz) {
          const u = (vz - (cz - 22)) / 22;
          const s = u * u * (3 - 2 * u);
          vy = 0.01 + (OCEAN_WATER_Y - 0.01) * s;
        } else {
          const u = Math.min(1, (vz - cz) / 22);
          vy = OCEAN_WATER_Y - u * 0.95;
        }
        bPos.setXYZ(idx, vx, vy, vz);
        bUv.setXY(idx, vx / 8.5, vz / 8.5);
        if (vz < cz - 18) {
          tmpC.copy(cDry);
        } else if (vz < cz + 2) {
          const w = Math.min(1, Math.max(0, (vz - (cz - 18)) / 20));
          tmpC.copy(cDry).lerp(cWet, w);
        } else {
          const w = Math.min(1, Math.max(0, (vz - (cz + 2)) / 18));
          tmpC.copy(cWet).lerp(cShoal, w);
        }
        bCol[idx * 3] = tmpC.r; bCol[idx * 3 + 1] = tmpC.g; bCol[idx * 3 + 2] = tmpC.b;
      }
    }
    bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
    bGeo.computeVertexNormals();
    const sandTex = T.makeSand();
    sandTex.repeat.set(1, 1);
    const sandB = T.makeSandBump();
    sandB.repeat.set(1, 1);
    const beachStrip = new THREE.Mesh(
      bGeo,
      new THREE.MeshStandardMaterial({
        map: sandTex, bumpMap: sandB, bumpScale: 0.16, vertexColors: true, roughness: 0.94,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }),
    );
    beachStrip.receiveShadow = true;
    group.add(beachStrip);
  }

  // Land-excluded subdivided coastal ocean mesh with bathymetry depth & physically-inspired sunlit coastal shader (never black at any altitude or grazing angle!)
  const oceanGeo = (() => {
    const INNER_HALF_OCEAN = WORLD_HALF + 800; // 12,800m
    const OUTER_HALF_OCEAN = 22000;
    const N = 192;
    const step = (INNER_HALF_OCEAN * 2) / N;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const depths: number[] = [];
    const indices: number[] = [];
    for (let j = 0; j <= N; j++) {
      const z = -INNER_HALF_OCEAN + j * step;
      for (let i = 0; i <= N; i++) {
        const x = -INNER_HALF_OCEAN + i * step;
        positions.push(x, 0, z);
        normals.push(0, 1, 0);
        uvs.push(x / 42, z / 42);
        // Distance offshore in meters (0 at coastline, positive offshore)
        const sd = signedCoastDistanceAt(x, z);
        depths.push(Math.max(0, -sd));
      }
    }
    const row = N + 1;
    for (let j = 0; j < N; j++) {
      const z0 = -INNER_HALF_OCEAN + j * step;
      const z1 = z0 + step;
      for (let i = 0; i < N; i++) {
        const x0 = -INNER_HALF_OCEAN + i * step;
        const x1 = x0 + step;
        if (!shouldIncludeOceanQuad(x0, z0, x1, z1, 160)) continue;
        const a = j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    // Outer open-sea horizon frame extending seamlessly from ±12.8km out to ±22km
    const addSeaStrip = (x0: number, z0: number, x1: number, z1: number) => {
      const base = positions.length / 3;
      const pts: [number, number][] = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];
      for (const [px, pz] of pts) {
        positions.push(px, 0, pz);
        normals.push(0, 1, 0);
        uvs.push(px / 42, pz / 42);
        depths.push(800);
      }
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    };
    const I = INNER_HALF_OCEAN, O = OUTER_HALF_OCEAN;
    addSeaStrip(-O, -O, O, -I);  // Far North sea
    addSeaStrip(-O, I, O, O);    // Far South sea
    addSeaStrip(-O, -I, -I, I);  // Far West sea
    addSeaStrip(I, -I, O, I);    // Far East sea

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  })();

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(0x1656b8) },
      uSkyHor: { value: new THREE.Color(0x9ad4f2) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uSunCol: { value: new THREE.Color(1.0, 0.96, 0.88) },
      uFogColor: { value: new THREE.Color(0x9cc3e6) },
      uFogNear: { value: 360.0 },
      uFogFar: { value: 6600.0 },
      uNight: { value: 0.0 },
      uRtx: { value: 1.0 },
    },
    vertexShader: `
      attribute float aDepth;
      varying vec3 vWorldPos;
      varying float vDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vDepth = aDepth;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHor;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uNight;
      uniform float uRtx;
      varying vec3 vWorldPos;
      varying float vDepth;

      // Smooth procedural 4-octave ocean swell derivatives in world space
      vec2 waveGrad(vec2 p, float t) {
        vec2 g = vec2(0.0);
        float p1 = dot(p, vec2(0.085, 0.042)) + t * 1.15;
        g += vec2(0.085, 0.042) * cos(p1) * 0.42;
        float p2 = dot(p, vec2(-0.062, 0.094)) - t * 0.92;
        g += vec2(-0.062, 0.094) * cos(p2) * 0.34;
        float p3 = dot(p, vec2(0.19, -0.15)) + t * 1.65;
        g += vec2(0.19, -0.15) * cos(p3) * 0.18;
        float p4 = dot(p, vec2(-0.27, -0.21)) - t * 2.10;
        g += vec2(-0.27, -0.21) * cos(p4) * 0.11;
        return g;
      }

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.001);

        // Fade wave normal amplitude smoothly with distance to prevent grazing aliasing/darkening
        float detailFade = 1.0 - smoothstep(180.0, 2600.0, dist);
        vec2 wg = waveGrad(vWorldPos.xz, uTime) * (0.28 + 0.72 * detailFade);
        vec3 N = normalize(vec3(-wg.x * 1.35, 1.0, -wg.y * 1.35));

        // Coastal bathymetry: luminous turquoise shoals -> sunlit azure midwater -> rich Atlantic sapphire
        float shallowT = 1.0 - smoothstep(0.0, 140.0, vDepth);
        float deepT = smoothstep(85.0, 560.0, vDepth);
        vec3 cShallow = vec3(0.09, 0.58, 0.65);
        vec3 cMid = vec3(0.045, 0.34, 0.54);
        vec3 cDeep = vec3(0.025, 0.19, 0.40);
        vec3 waterBody = mix(cMid, cDeep, deepT);
        waterBody = mix(waterBody, cShallow, shallowT);

        // Day/night illumination on subsurface water body
        float dayLit = 1.0 - uNight * 0.78;
        float sunHeight = clamp(uSunDir.y * 1.25 + 0.38, 0.28, 1.18);
        waterBody *= dayLit * sunHeight;
        // Subtle turquoise subsurface sun scatter in wave crests & shallows
        float sss = pow(clamp(dot(V, -uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.2) * (0.40 + 0.60 * shallowT);
        waterBody += vec3(0.05, 0.28, 0.32) * sss * (1.0 - uNight);

        // Live sky reflection — reflection Y clamped strictly > 0 so grazing angles NEVER reflect black!
        vec3 R = reflect(-V, N);
        float ry = clamp(abs(R.y), 0.04, 1.0);
        vec3 skyRefl = mix(uSkyHor, uSkyTop, pow(ry, 0.48));
        skyRefl = mix(skyRefl, uFogColor, smoothstep(0.38, 0.04, ry) * 0.34);

        // Calibrated Schlick Fresnel (keeps vivid ocean color alongside natural sky glint)
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = clamp(0.05 + 0.64 * pow(1.0 - ndotv, 3.4), 0.05, 0.72);
        fresnel *= mix(0.80, 1.0, uRtx);

        vec3 col = mix(waterBody, skyRefl, fresnel);

        // Animated coastal shoreline surf & subtle offshore wave whitecaps
        float surfBand = 1.0 - smoothstep(0.0, 24.0, vDepth);
        float surfWave = sin(vDepth * 0.62 - uTime * 2.4 + sin(vWorldPos.x * 0.05 + vWorldPos.z * 0.05) * 2.2);
        float foam = smoothstep(0.45, 0.92, surfWave) * surfBand * (1.0 - smoothstep(200.0, 1800.0, dist));
        foam += smoothstep(0.0, 6.0, 6.0 - vDepth) * 0.48 * (1.0 - smoothstep(240.0, 2200.0, dist));
        float crestFoam = smoothstep(0.44, 0.72, length(wg)) * 0.22 * detailFade;
        vec3 foamCol = mix(vec3(0.90, 0.96, 0.99), vec3(0.24, 0.34, 0.48), uNight);
        col = mix(col, foamCol, clamp(foam * 0.70 + crestFoam, 0.0, 0.78));

        // Sun & Moon specular glitter path
        vec3 lightDir = uNight > 0.55 ? normalize(-uSunDir) : normalize(uSunDir);
        vec3 H = normalize(lightDir + V);
        float ndoth = max(dot(N, H), 0.0);
        float specTight = pow(ndoth, 160.0) * (1.35 + 0.65 * uRtx);
        float specBroad = pow(ndoth, 20.0) * 0.22;
        vec3 specCol = uNight > 0.55 ? vec3(0.55, 0.68, 0.92) * 0.55 : uSunCol;
        col += specCol * (specTight + specBroad) * (0.38 + 0.62 * smoothstep(-0.02, 0.25, lightDir.y));

        // Seamless distance atmospheric fog matching scene.fog so ocean melts naturally into horizon sky
        float fogFactor = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, fogFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: 0.5,
    polygonOffsetUnits: 0.5,
  });
  oceanMat.userData.isCoastalOcean = true;
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, OCEAN_WATER_Y, 0);
  group.add(ocean);

  // Distant mountain silhouette peaks ringing the far 15-mile northern/eastern/western horizon
  {
    const parts: THREE.BufferGeometry[] = [];
    const mr = new Rng(99);
    for (let i = 0; i < 42; i++) {
      const a = Math.PI * 0.06 + (i / 42) * Math.PI * 1.88;
      const ang = a + Math.PI / 2;
      const dist = mr.range(11200, 12400);
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist - 600;
      if (z > 2400) continue;
      const rad = mr.range(680, 1180);
      const g = new THREE.IcosahedronGeometry(rad, 1);
      const p = g.attributes.position;
      const peak = mr.range(0.45, 0.92);
      for (let k = 0; k < p.count; k++) {
        const hsh = Math.sin(p.getX(k) * 0.01 + p.getZ(k) * 0.012 + i) * 0.08;
        const f = 1 + hsh;
        const yy = p.getY(k) < 0 ? p.getY(k) * 0.2 : p.getY(k) * peak;
        p.setXYZ(k, p.getX(k) * f * 1.2, Math.max(-rad * 0.18, yy), p.getZ(k) * f * 1.2);
      }
      g.computeVertexNormals();
      const col = new Float32Array(p.count * 3);
      const c1 = new THREE.Color(0x3a5c40), c2 = new THREE.Color(0x888b82), cc = new THREE.Color();
      for (let k = 0; k < p.count; k++) {
        const h = Math.max(0, p.getY(k)) / (rad * 0.7);
        cc.copy(c1).lerp(c2, Math.min(1, h * 1.2));
        col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.translate(x, -rad * 0.2, z);
      const ng = g.index ? g.toNonIndexed() : g;
      ng.deleteAttribute('uv');
      parts.push(ng);
    }
    const mg = mergeGeometries(parts, false)!;
    const mm = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    group.add(mm);
  }

  // ---------------------------------------------------------------- roads
  const roadG: THREE.BufferGeometry[] = [], interG: THREE.BufferGeometry[] = [], xwG: THREE.BufferGeometry[] = [];
  const RW = ROAD_W / 2;
  for (let k = 0; k <= NB; k++)
    for (let l = 0; l < NB; l++) {
      const x = roadLine(k), z0 = roadLine(l) + RW, z1 = roadLine(l + 1) - RW;
      roadG.push(flat(x - RW, z0, x + RW, z1, 0.02, (px, pz) => [(px - (x - RW)) / ROAD_W, (pz - z0) / T.ROAD_TILE_LEN]));
    }
  for (let l = 0; l <= NB; l++)
    for (let k = 0; k < NB; k++) {
      const z = roadLine(l), x0 = roadLine(k) + RW, x1 = roadLine(k + 1) - RW;
      roadG.push(flat(x0, z - RW, x1, z + RW, 0.02, (px, pz) => [(pz - (z - RW)) / ROAD_W, (px - x0) / T.ROAD_TILE_LEN]));
    }
  for (let k = 0; k <= NB; k++)
    for (let l = 0; l <= NB; l++) {
      const x = roadLine(k), z = roadLine(l);
      interG.push(flat(x - RW, z - RW, x + RW, z + RW, 0.024, (px, pz) => [(px - (x - RW)) / ROAD_W, (pz - (z - RW)) / ROAD_W]));
      const y = 0.055;
      if (k < NB) xwG.push(flat(x + 11, z - RW, x + 14, z + RW, y, (px, pz) => [(px - (x + 11)) / 3, (pz - (z - RW)) / ROAD_W]));
      if (k > 0) xwG.push(flat(x - 14, z - RW, x - 11, z + RW, y, (px, pz) => [(px - (x - 14)) / 3, (pz - (z - RW)) / ROAD_W]));
      if (l < NB) xwG.push(flat(x - RW, z + 11, x + RW, z + 14, y, (px, pz) => [(pz - (z + 11)) / 3, (px - (x - RW)) / ROAD_W]));
      if (l > 0) xwG.push(flat(x - RW, z - 14, x + RW, z - 11, y, (px, pz) => [(pz - (z - 14)) / 3, (px - (x - RW)) / ROAD_W]));
    }
  const addMerged = (arr: THREE.BufferGeometry[], mat: THREE.Material, order = 0) => {
    const mesh = new THREE.Mesh(mergeGeometries(arr, false)!, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    group.add(mesh);
  };
  addMerged(roadG, roadMat);
  addMerged(interG, interMat);
  addMerged(xwG, xwMat, 1);
  for (let k = 0; k <= NB; k++) mapRects.push({ x0: roadLine(k) - RW, z0: -HALF - RW, x1: roadLine(k) + RW, z1: HALF + RW, c: '#2a2d33' });
  for (let l = 0; l <= NB; l++) mapRects.push({ x0: -HALF - RW, z0: roadLine(l) - RW, x1: HALF + RW, z1: roadLine(l) + RW, c: '#2a2d33' });

  // Open outer sidewalk ring around the core city (vertical curb walls without coplanar top caps — zero z-fighting!)
  {
    const o = HALF + 10, e = HALF + 16;
    const strips: [number, number, number, number][] = [[-e, -e, e, -o], [-e, o, e, e], [-e, -o, -o, o], [o, -o, e, o]];
    for (const [x0, z0, x1, z1] of strips) {
      batch.add('g_sidewalk', flat(x0, z0, x1, z1, SIDEWALK_Y, (px, pz) => [px / 4, pz / 4]));
      batch.add('prop', curbFrame(x0, z0, x1, z1, -0.18, SIDEWALK_Y, 0x9a9a96));
    }
  }

  // ---------------------------------------------------------------- core city blocks
  const shift = (lot: Lot, bx: number, bz: number): Lot => ({ x0: lot.x0 + bx, x1: lot.x1 + bx, z0: lot.z0 + bz, z1: lot.z1 + bz, faces: lot.faces });
  const mapColors: Record<string, string> = { R: '#5b6b4a', C: '#6c675e', M: '#6c675e', D: '#6c675e', B: '#6c675e', L: '#596068', V: '#b5923e', A: '#4c6d8c', P: '#4f7a3a', I: '#5b5d60', H: '#6c675e', Q: '#6c675e', T: '#8a8160', K: '#55575c', S: '#55575c', Y: '#55575c', G: '#6c675e' };
  for (let bj = 0; bj < NB; bj++)
    for (let bi = 0; bi < NB; bi++) {
      const bx = blockCenter(bi), bz = blockCenter(bj);
      const t = DISTRICTS[bj][bi];
      const ch = chunk(bx, bz);
      mapRects.push({ x0: bx - BLOCK_HALF, z0: bz - BLOCK_HALF, x1: bx + BLOCK_HALF, z1: bz + BLOCK_HALF, c: mapColors[t] ?? '#555' });
      // Vertical curb walls + disjoint 4-strip sidewalk perimeter ring + disjoint inner pad (ZERO stacked coplanar planes!)
      batch.add('prop', curbFrame(bx - BLOCK_HALF, bz - BLOCK_HALF, bx + BLOCK_HALF, bz + BLOCK_HALF, -0.18, SIDEWALK_Y, 0x9d9d99), ch);
      for (const sw of ringFlat(
        bx - BLOCK_HALF, bz - BLOCK_HALF, bx + BLOCK_HALF, bz + BLOCK_HALF,
        bx - INNER_HALF, bz - INNER_HALF, bx + INNER_HALF, bz + INNER_HALF,
        SIDEWALK_Y, (px, pz) => [px / 4, pz / 4],
      )) {
        batch.add('g_sidewalk', sw, ch);
      }
      const innerMat = t === 'R' || t === 'P' ? 'g_grass' : t === 'I' || t === 'K' || t === 'S' || t === 'Y' ? 'g_asph' : 'conc';
      const inner = (x0: number, z0: number, x1: number, z1: number, m = innerMat, y = SIDEWALK_Y) =>
        batch.add(m, flat(x0, z0, x1, z1, y, (px, pz) => [px / (m === 'g_grass' ? 6 : 4), pz / (m === 'g_grass' ? 6 : 4)]), ch);
      // Blocks whose landmark function lays its own full-inner-pad plaza/asphalt skip the duplicate base inner slab!
      const ownsFullInnerPad = t === 'V' || t === 'A' || t === 'L';
      if (!ownsFullInnerPad) {
        inner(bx - INNER_HALF, bz - INNER_HALF, bx + INNER_HALF, bz + INNER_HALF);
      }
      const lotsOf = (cols: number, rows: number, gap: number) => splitLots(rng, cols, rows, gap).map((l) => shift(l, bx, bz));
      const styleMid = (): FacadeStyle => rng.pick(['brick', 'office', 'stone', 'apartment', 'brick']);
      switch (t) {
        case 'D': {
          // Flagship Downtown centerpiece block directly north of Bank Plaza: 750ft Cathedral of Commerce!
          if (bi === 4 && bj === 3) {
            addCathedralOfCommerce(ctx, bx, bz);
            break;
          }
          const dLots = lotsOf(2, 2, 6);
          dLots.forEach((lot, idx) => {
            // Carve breathing sunlit urban pocket plazas on selected Downtown corners to break up the grid!
            if (idx === 0 && (bi + bj) % 2 === 1) {
              addUrbanPocketPlaza(ctx, lot);
              return;
            }
            addTower(ctx, lot, rng.int(18, 46));
          });
          break;
        }
        case 'M': {
          // Dedicated flagship FreshMart 24/7 Grocery & San Nova Cycles & Moto right near player spawn / Downtown West!
          if (bi === 2 && bj === 4) {
            addFlagshipShop(ctx, bx - 18, bz - 10, 'grocery');
            addFlagshipShop(ctx, bx + 18, bz - 10, 'bikeshop');
            batch.add('g_asph', flat(bx - 38, bz + 8, bx + 38, bz + 38, 0.21, (px, pz) => [px / 6, pz / 6]), ch);
            for (let sx = -26; sx <= 26; sx += 6.5) {
              batch.add('prop', box(0.14, 0.03, 5.2, bx + sx, 0.225, bz + 26, 0xebedf0), ch);
            }
            break;
          }
          const dist: 'havana' | 'wynwood' | 'downtown' = bi <= 2 ? 'havana' : bi >= 6 ? 'wynwood' : 'downtown';
          const midLots = lotsOf(rng.chance(0.5) ? 2 : 3, 2, 4);
          midLots.forEach((lot, idx) => {
            // Mix sunlit neighborhood pocket plazas & urban surface parking lots across Midtown!
            if (idx === midLots.length - 1 && (bi + bj) % 3 === 1) {
              addSurfaceParkingLot(ctx, lot);
              return;
            }
            if (idx === 0 && (bi + bj) % 3 === 2) {
              addUrbanPocketPlaza(ctx, lot);
              return;
            }
            const style = styleMid();
            buildingInLot(ctx, lot, { floors: rng.int(5, 14), style, store: true, fire: true, ad: rng.chance(0.25), district: dist });
          });
          break;
        }
        case 'C':
        case 'G':
        case 'T': {
          if (t === 'T') { addBeachfront(ctx, bx, bz, bi); break; }
          if (t === 'C') {
            // Hand-crafted Leonida / GTA-6 neighborhood diversity across commercial blocks!
            if (bj <= 1 || (bj === 6 && bi === 5) || (bj === 7 && bi === 5)) {
              addStripMallBlock(ctx, bx, bz);
              break;
            }
            if (bi <= 2) {
              addLittleHavanaBlock(ctx, bx, bz);
              break;
            }
            if (bi >= 6) {
              addWynwoodArtsBlock(ctx, bx, bz);
              break;
            }
          }
          let lots: Lot[];
          if (t === 'G') {
            addGunShop(ctx, bx, bz);
            lots = [
              { x0: -42, x1: -18, z0: -42, z1: 42, faces: 8 | 4 | 1 }, { x0: 18, x1: 42, z0: -42, z1: 42, faces: 2 | 4 | 1 }, { x0: -14, x1: 14, z0: -2, z1: 42, faces: 1 },
            ].map((l) => shift(l, bx, bz));
          } else lots = lotsOf(3, rng.chance(0.5) ? 2 : 3, 4);
          lots.forEach((lot, idx) => {
            if (t === 'C' && idx === 0 && (bi + bj) % 2 === 0) {
              addSurfaceParkingLot(ctx, lot);
              return;
            }
            if (rng.chance(0.05)) {
              addTree(ctx, (lot.x0 + lot.x1) / 2, (lot.z0 + lot.z1) / 2, 3);
              return;
            }
            const style = rng.pick(['brick', 'apartment', 'stone', 'brick'] as FacadeStyle[]);
            buildingInLot(ctx, lot, { floors: rng.int(2, 5), style, store: true, fire: true, ad: rng.chance(0.15), district: 'strip' });
          });
          break;
        }
        case 'R': {
          for (const row of [-1, 1]) {
            for (let i = 0; i < 4; i++) {
              const lx = bx - 42 + 10.5 + i * 21;
              addHouse(ctx, lx, bz + row * 42, row, lx - 10.5, lx + 10.5);
            }
          }
          break;
        }
        case 'I': {
          if (rng.chance(0.5)) {
            for (const lot of lotsOf(2, 2, 10)) {
              const lw = lot.x1 - lot.x0 - 4, ld = lot.z1 - lot.z0 - 4;
              addWarehouse(ctx, (lot.x0 + lot.x1) / 2, (lot.z0 + lot.z1) / 2, Math.floor(lw / 3.5) * 3.5, Math.floor(ld / 3.5) * 3.5, lot.faces);
            }
          } else {
            addWarehouse(ctx, bx, bz - 24, 80, 34, 4);
            addContainers(ctx, bx - 36, bz + 4, 8, 3, 3);
            addSilos(ctx, bx + 12, bz + 30, 3);
          }
          for (let i = 0; i < 5; i++) ctx.props.push({ kind: rng.chance(0.4) ? 'xbarrel' : 'barrel', x: bx + rng.range(-40, 40), z: bz + rng.range(-5, 40) });
          for (let i = 0; i < 6; i++) ctx.props.push({ kind: 'crate', x: bx + rng.range(-40, 40), z: bz + rng.range(10, 40) });
          break;
        }
        case 'K': {
          addContainers(ctx, bx - 38, bz - 38, 13, 3, 3);
          addContainers(ctx, bx - 38, bz + 2, 13, 3, 2);
          if (bj === 8) addCrane(ctx, bx, bz + 40);
          for (let i = 0; i < 6; i++) ctx.props.push({ kind: 'crate', x: bx + rng.range(-40, 40), z: bz + rng.range(-5, 5) });
          break;
        }
        case 'P': addPark(ctx, bx, bz); break;
        case 'H': addHospital(ctx, bx, bz); break;
        case 'Q': addPolice(ctx, bx, bz); break;
        case 'B': addBank(ctx, bx, bz); break;
        case 'U': buildBusHeadquarters(ctx, bx, bz); break;
        case 'L': addParkingGarage(ctx, bx, bz); break;
        case 'V': addCasino(ctx, bx, bz, bi === 5 ? 'ROYAL PALMS CASINO' : 'GOLDEN SANDS CASINO'); break;
        case 'A': addCarDealership(ctx, bx, bz, bi === 6 ? 'APEX MOTORS' : 'NOVA AUTO GALLERY'); break;
        case 'S': {
          addGas(ctx, bx, bz);
          for (const s of [-1, 1]) addBuilding(ctx, { cx: bx + s * 33, cz: bz - 8, w: 14, d: 38, floors: 3, style: 'apartment', store: true, faces: s > 0 ? 2 : 8, fire: false });
          break;
        }
        case 'Y': {
          addPaySpray(ctx, bx, bz);
          const lots = [{ x0: -42, x1: -2, z0: -42, z1: 0, faces: 8 | 4 }, { x0: 2, x1: 42, z0: -42, z1: 0, faces: 2 | 4 }].map((l) => shift(l, bx, bz));
          for (const lot of lots) buildingInLot(ctx, lot, { floors: rng.int(2, 4), style: 'brick', store: true, fire: true });
          break;
        }
      }
    }

  // ---------------------------------------------------------------- outer 10km landmarks, beach cabanas & desert outposts
  buildOuterLandmarks(ctx, rng);

  // ---------------------------------------------------------------- public transit infrastructure (bus stops, train lines, tour boat piers)
  buildBusStops(ctx);
  buildTrainNetwork(ctx);
  buildTourBoatPiers(ctx);

  // ---------------------------------------------------------------- elevated highways, 15-mile beltway, bridges, intercity hospitals & waystations
  buildInfrastructure(ctx);
  buildIntercityFacilities(ctx);
  const rooms = buildInteriors(ctx);

  // ---------------------------------------------------------------- beach / pier + Vice Wheel + tourist umbrellas
  beachProps(ctx, PIER_X);
  addBoardwalkWheel(ctx, 78, 560);
  buildBeachTouristZone(ctx, rng);

  // ---------------------------------------------------------------- street furniture along every road segment
  const parking: ParkingSpot[] = [];
  let spotId = 0;
  const hydrant = finish(new THREE.CylinderGeometry(0.17, 0.2, 0.7, 8).translate(0, 0.35, 0), 0xc0392b);
  const segs: { x0: number; z0: number; dx: number; dz: number; len: number; k: number; l: number }[] = [];
  for (let k = 0; k <= NB; k++) for (let l = 0; l < NB; l++) segs.push({ x0: roadLine(k), z0: roadLine(l) + RW, dx: 0, dz: 1, len: P - ROAD_W, k, l });
  for (let l = 0; l <= NB; l++) for (let k = 0; k < NB; k++) segs.push({ x0: roadLine(k) + RW, z0: roadLine(l), dx: 1, dz: 0, len: P - ROAD_W, k, l });
  const cones = new Set<number>();
  for (let i = 0; i < 7; i++) cones.add(rng.int(0, segs.length - 1));
  segs.forEach((s, si) => {
    const rx = -s.dz, rz = s.dx;
    const at = (a: number, lat: number): [number, number] => [s.x0 + s.dx * a + rx * lat, s.z0 + s.dz * a + rz * lat];
    const bannerCols = [0xc83e4d, 0x2563eb, 0xd97706, 0x0f766e, 0x7c3aed];
    for (let i = 0; i < 2; i++) {
      const side = (i + si) % 2 ? 1 : -1;
      const [lx, lz] = at(26 + i * 42, side * (RW + 1.4));
      addLamp(ctx, lx, lz, -rx * side, -rz * side);
      // Hanging fabric streetlamp district banner (mounted flush to lamp mast)
      const byaw = Math.atan2(-rx * side, -rz * side);
      const bCol = bannerCols[(si + i) % bannerCols.length];
      batch.add('propMetal', box(0.06, 0.06, 0.72, lx - rx * side * 0.42, 5.45, lz - rz * side * 0.42, 0x3a3f46, byaw), chunk(lx, lz));
      batch.add('prop', box(0.05, 1.38, 0.56, lx - rx * side * 0.44, 4.08, lz - rz * side * 0.44, bCol, byaw), chunk(lx, lz));
    }
    const dist = Math.hypot(s.x0 + s.dx * 47, s.z0 + s.dz * 47);
    const treeP = dist < 150 ? 0.45 : 0.8;
    for (const side of [-1, 1]) {
      for (let a = 20; a < s.len - 18; a += 22) {
        if (!rng.chance(treeP)) continue;
        const aa = a + rng.range(-2, 2) + (side > 0 ? 6 : 0);
        const [tx, tz] = at(aa, side * (RW + 2.35));
        addTree(ctx, tx, tz, rng.chance(0.15) ? 2 : -1, 0.8);
        // Cast-iron square sidewalk tree grate seated flush around tree trunk
        batch.add('propMetal', box(1.65, 0.04, 1.65, tx, SIDEWALK_Y + 0.005, tz, 0x2d3238), chunk(tx, tz));
      }

      // Rich Sidewalk Streetscape Details: wooden/cast-iron benches, newspaper boxes, parking meters, storm grates & cafe seating
      const faceYaw = Math.atan2(-rx * side, -rz * side);
      const benchA = side > 0 ? 34 : 58;
      if (rng.chance(0.58)) {
        const [bx3, bz3] = at(benchA, side * (RW + 3.4));
        const bCh = chunk(bx3, bz3);
        batch.add('wood', box(1.85, 0.08, 0.48, bx3, SIDEWALK_Y + 0.46, bz3, 0x7d5533, faceYaw), bCh);
        batch.add('wood', box(1.85, 0.42, 0.07, bx3 + rx * side * 0.22, SIDEWALK_Y + 0.56, bz3 + rz * side * 0.22, 0x7d5533, faceYaw), bCh);
        for (const off of [-0.72, 0.72]) {
          batch.add('propMetal', box(0.08, 0.46, 0.48, bx3 + s.dx * off, SIDEWALK_Y, bz3 + s.dz * off, 0x2a2f36, faceYaw), bCh);
        }
        world.addBox(bx3 - 0.95, bx3 + 0.95, bz3 - 0.5, bz3 + 0.5, SIDEWALK_Y + 0.95);
      }
      // Colorful sidewalk newspaper & mail boxes near street corners
      if (rng.chance(0.42)) {
        const [nx, nz] = at(18, side * (RW + 1.35));
        const nCh = chunk(nx, nz);
        batch.add('propMetal', box(0.52, 1.12, 0.46, nx, SIDEWALK_Y, nz, 0x1d4ed8, faceYaw), nCh);
        batch.add('prop', box(0.46, 1.02, 0.42, nx + s.dx * 0.58, SIDEWALK_Y, nz + s.dz * 0.58, 0xd97706, faceYaw), nCh);
        batch.add('prop', box(0.46, 1.02, 0.42, nx + s.dx * 1.12, SIDEWALK_Y, nz + s.dz * 1.12, 0xb91c1c, faceYaw), nCh);
      }
      // Curb storm-drain grates & street manhole covers (realistic urban street detail!)
      const [gx, gz] = at(22, side * (RW - 0.55));
      batch.add('propMetal', box(0.65, 0.02, 0.95, gx, 0.02, gz, 0x2b3036, faceYaw), chunk(gx, gz));
      if (side === 1) {
        const [mx, mz] = at(s.len * 0.52, 0);
        batch.add('propMetal', cyl(0.44, 0.44, 0.025, mx, 0.02, mz, 0x32373e, 10), chunk(mx, mz));
      }
      // Sidewalk cafe bistro table + umbrella in lively downtown/commercial zones
      if (dist < 280 && rng.chance(0.32)) {
        const [cx3, cz3] = at(48, side * (RW + 3.9));
        const cCh = chunk(cx3, cz3);
        batch.add('propMetal', cyl(0.04, 0.04, 2.25, cx3, SIDEWALK_Y, cz3, 0x3b424c, 6), cCh);
        batch.add('prop', cyl(0.58, 0.58, 0.06, cx3, SIDEWALK_Y + 0.74, cz3, 0xf2ede4, 10), cCh);
        const uCol = bannerCols[(si + (side > 0 ? 1 : 3)) % bannerCols.length];
        const umb = new THREE.ConeGeometry(1.18, 0.42, 8);
        umb.translate(cx3, SIDEWALK_Y + 2.25, cz3);
        batch.add('prop', finish(umb, uCol), cCh);
        world.addCircle(cx3, cz3, 0.65, SIDEWALK_Y + 2.4, 'cafe');
      }
    }
    if (rng.chance(0.4)) {
      const side = rng.chance(0.5) ? 1 : -1;
      const [hx, hz] = at(rng.range(30, s.len - 30), side * (RW + 1.0));
      batch.add('prop', finish(hydrant.clone(), 0xc0392b, { x: hx, z: hz }), chunk(hx, hz));
      world.addCircle(hx, hz, 0.22, 0.7, 'hydrant');
    }
    if (rng.chance(0.35)) {
      const side = rng.chance(0.5) ? 1 : -1;
      const [bx2, bz2] = at(rng.range(24, s.len - 24), side * (RW + 1.0));
      ctx.props.push({ kind: 'bin', x: bx2, z: bz2 });
    }
    if (rng.chance(0.18)) {
      const side = rng.chance(0.5) ? 1 : -1;
      const [px, pz] = at(s.len / 2 + rng.range(-8, 8), side * (RW + 2.2));
      const yaw = Math.atan2(-rx * side, -rz * side);
      const g: THREE.BufferGeometry[] = [
        box(3.6, 0.1, 1.6, 0, 2.6, 0, 0x2d3a46), box(0.1, 2.6, 0.1, -1.7, 0, -0.7, 0x2d3a46), box(0.1, 2.6, 0.1, 1.7, 0, -0.7, 0x2d3a46),
        box(3.4, 1.7, 0.04, 0, 0.7, -0.75, 0x8fb7c9), box(2.4, 0.08, 0.5, 0, 0.5, -0.4, 0x6b4a2a),
        box(0.7, 1.4, 0.06, 1.2, 0.5, -0.82, 0xffffff),
      ];
      for (const gg of g) {
        gg.rotateY(yaw);
        gg.translate(px, 0, pz);
        batch.add('prop', gg, chunk(px, pz));
      }
      world.addBox(px - 1.9, px + 1.9, pz - 1.9, pz + 1.9, 2.7, 'busstop');
    }
    if (cones.has(si)) {
      for (let q = 0; q < 6; q++) {
        const [cx2, cz2] = at(24 + q * 1.9, 6.1 + (q > 3 ? (q - 3) * 0.3 : 0));
        ctx.props.push({ kind: 'cone', x: cx2, z: cz2 });
      }
      const [wx, wz] = at(22, 7.2);
      batch.add('prop', box(0.12, 1.1, 0.12, wx, 0, wz, 0x888888), chunk(wx, wz));
      batch.add('prop', box(1.6, 0.5, 0.06, wx, 1.0, wz, 0xf39c12, Math.atan2(rx, rz)), chunk(wx, wz));
    }
    for (const dirSign of [1, -1]) {
      let meterIdx = 0;
      for (let a = 30; a < s.len - 24; a += 6.4) {
        if (!rng.chance(0.4)) continue;
        const lat = PARK_OFF * dirSign;
        const [px, pz] = at(a, lat);
        const yaw = Math.atan2(s.dx * dirSign, s.dz * dirSign);
        parking.push({ x: px, z: pz, yaw, used: false, id: spotId++ });
        // Sidewalk stainless parking meter alongside parked curb bays
        if (meterIdx++ % 2 === 0) {
          const [mx, mz] = at(a, (RW + 0.65) * dirSign);
          const mCh = chunk(mx, mz);
          batch.add('propMetal', cyl(0.035, 0.04, 1.15, mx, SIDEWALK_Y, mz, 0x4b5563, 6), mCh);
          batch.add('propMetal', box(0.16, 0.24, 0.12, mx, SIDEWALK_Y + 1.15, mz, 0x374151, yaw), mCh);
        }
      }
    }
  });

  if (ctx.places.police) {
    const pp = ctx.places.police;
    for (let i = 0; i < 6; i++) parking.push({ x: pp.x - 25 + i * 10, z: pp.z + 8, yaw: Math.PI, used: false, id: spotId++, police: true });
  }
  if (ctx.places.parking) {
    const pg = ctx.places.parking;
    for (let i = 0; i < 5; i++) {
      const ox = -19.2 + i * 9.6;
      if (Math.abs(ox) < 5) continue;
      parking.push({ x: pg.x + ox, z: pg.z + 2.5, yaw: 0, used: false, id: spotId++ });
    }
  }

  // ---------------------------------------------------------------- traffic signals
  const heads: { k: number; l: number; axis: 0 | 1; idx: number; last: number }[] = [];
  const lensPos: THREE.Vector3[] = [];
  const dirs: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let k = 0; k <= NB; k++)
    for (let l = 0; l <= NB; l++) {
      for (const [dx, dz] of dirs) {
        if (dx === 1 && k === 0) continue;
        if (dx === -1 && k === NB) continue;
        if (dz === 1 && l === 0) continue;
        if (dz === -1 && l === NB) continue;
        const rx = -dz, rz = dx;
        const cx = roadLine(k), cz = roadLine(l);
        const px = cx - dx * 11 + rx * 11, pz = cz - dz * 11 + rz * 11;
        const hx = px - rx * 4.2, hz = pz - rz * 4.2;
        const ch = chunk(px, pz);
        batch.add('propMetal', cyl(0.1, 0.13, 5.5, px, 0, pz, 0x3a3d42, 8), ch);
        batch.add('propMetal', box(0.12, 0.12, 4.4, (px + hx) / 2, 5.4, (pz + hz) / 2, 0x3a3d42, Math.atan2(-rx, -rz)), ch);
        batch.add('prop', box(0.42, 1.4, 0.34, hx, 4.7, hz, 0x1b1c1f, Math.atan2(dx, dz)), ch);
        world.addCircle(px, pz, 0.16, 5.5, 'signal');
        const idx = lensPos.length;
        for (let q = 0; q < 3; q++) lensPos.push(new THREE.Vector3(hx - dx * 0.2, 5.4 + (1 - q) * 0.42, hz - dz * 0.2));
        heads.push({ k, l, axis: dx !== 0 ? 0 : 1, idx, last: -1 });
      }
    }

  // Spawn-corner curb props so sculpted prop_cone.glb & wooden crate are visible near spawn
  ctx.props.push(
    { kind: 'cone', x: -292, z: 33.8 },
    { kind: 'cone', x: -288.5, z: 33.8 },
    { kind: 'crate', x: -293.5, z: 36.2 },
    { kind: 'barrel', x: -292.0, z: 36.4 },
  );

  // Handcrafted NovaBank Sidewalk ATM Kiosks & Branch Entrance Plinths
  for (const atm of ATM_LOCATIONS) {
    const ch = chunk(atm.x, atm.z);
    const gy = Math.max(0, groundHeight(atm.x, atm.z));
    batch.add('propMetal', box(0.95, 2.05, 0.72, atm.x, gy, atm.z, 0x18262e), ch);
    batch.add('propMetal', box(1.12, 0.14, 0.96, atm.x, gy + 2.05, atm.z, 0x0f9d76), ch);
    batch.add('emit', box(0.68, 0.52, 0.06, atm.x, gy + 1.24, atm.z + 0.37, 0x1cf2a8), ch);
    batch.add('emit', box(0.68, 0.52, 0.06, atm.x, gy + 1.24, atm.z - 0.37, 0x1cf2a8), ch);
    world.addBox(atm.x - 0.52, atm.x + 0.52, atm.z - 0.42, atm.z + 0.42, gy + 2.2);
  }
  for (const br of BANK_BRANCHES) {
    ctx.doors.push({ x: br.x, z: br.z, yaw: br.doorYaw, name: br.name, kind: 'bank' });
  }
  // Register quick-access map landmarks for the nearest Boxing Gym & Nightclub so players can easily visit them
  const firstBoxing = ctx.doors.find((d) => d.kind === 'boxing');
  if (firstBoxing) ctx.places.boxing = { x: firstBoxing.x, z: firstBoxing.z };
  const firstClub = ctx.doors.find((d) => d.kind === 'nightclub');
  if (firstClub) ctx.places.nightclub = { x: firstClub.x, z: firstClub.z };

  // ---------------------------------------------------------------- build batches, 3D grass, crest forests, wooded highways & cruising clouds
  const chunkMeshes: THREE.Mesh[] = [];
  batch.build(group, mats, chunkMeshes);
  const grassField = buildRealisticGrassField(world, rng);
  group.add(grassField.mesh);
  const crestForests = buildCrestForests(world, isClearNaturalSpot);
  group.add(crestForests.group);
  const highwayWoodlands = buildHighwayWoodlands();
  group.add(highwayWoodlands.group);
  const cruisingClouds = buildCruisingClouds();
  group.add(cruisingClouds.group);

  // instanced traffic lenses
  const lens = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), lensPos.length);
  const m4 = new THREE.Matrix4();
  lensPos.forEach((p, i) => lens.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
  lens.instanceMatrix.needsUpdate = true;
  lens.setColorAt(0, new THREE.Color(0.1, 0.1, 0.1));
  lens.frustumCulled = false;
  group.add(lens);
  const cRed = new THREE.Color(3.2, 0.12, 0.08), cYel = new THREE.Color(3.2, 2.0, 0.05), cGrn = new THREE.Color(0.08, 3, 0.7);
  const dRed = new THREE.Color(0.14, 0.015, 0.015), dYel = new THREE.Color(0.14, 0.09, 0.0), dGrn = new THREE.Color(0.0, 0.12, 0.03);

  // lamp bulbs + warm street light pools
  const bulbGeo = new THREE.BoxGeometry(0.5, 0.1, 0.3);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x555555, toneMapped: false });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, ctx.lampBulbs.length));
  const glow = T.makeGlow();
  const poolMat = new THREE.MeshBasicMaterial({
    map: glow, color: 0xffcf8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), poolMat, Math.max(1, ctx.lampBulbs.length));
  ctx.lampBulbs.forEach((b, i) => {
    bulbs.setMatrixAt(i, m4.makeTranslation(b.x, b.y, b.z));
    const py = Math.max(0.08, groundHeight(b.x, b.z) + 0.08);
    pools.setMatrixAt(i, m4.makeTranslation(b.x, py, b.z));
  });
  bulbs.frustumCulled = false;
  pools.frustumCulled = false;
  pools.renderOrder = 2;
  group.add(bulbs, pools);

  const flightMgr = new DepartingFlightManager();
  group.add(flightMgr.group);
  const transitFleet = new TransitFleetManager();
  group.add(transitFleet.group);

  let grassUserVisible = true;
  let lastNight = -1;
  let tierBudget: TierPerfBudget = QUALITY_PERF_BUDGETS.high;
  let lastCullX = 1e9;
  let lastCullZ = 1e9;
  let lastCullY = 1e9;
  let lastCullInterior: boolean | null = null;
  let forceCull = true;

  const city: CityData = {
    group, world, mapRects, places: ctx.places, props: ctx.props, parking, collect: ctx.collect, ocean,
    doors: ctx.doors, rooms, flights: flightMgr.flights, transitFleet,
    setNight(n: number) {
      if (Math.abs(n - lastNight) < 0.01) return;
      lastNight = n;
      for (const m of facadeMats) m.emissiveIntensity = n * (m === mats.store ? 0.9 : 1.95);
      signMat.emissiveIntensity = 0.58 + n * 1.55;
      hwSignMat.emissiveIntensity = 0.28 + n * 1.1;
      exitSignMat.emissiveIntensity = 0.14 + n * 0.65;
      adMat.emissiveIntensity = 0.22 + n * 0.9;
      const k = 0.35 + n * 3.3;
      bulbMat.color.setRGB(k, k * 0.88, k * 0.62);
      poolMat.opacity = n * 0.56;
      pools.visible = n > 0.04;
    },
    setRtx(enabled: boolean) {
      // Natural physically-grounded non-shiny outdoor material response (matte asphalt/brick, satin glass, crisp relief)
      const cc = 0.0;
      const rEnv = enabled ? 0.20 : 0.14;
      roadMat.clearcoat = cc;
      roadMat.clearcoatRoughness = 0.85;
      roadMat.roughnessMap = enabled ? roadRough : null;
      roadMat.roughness = enabled ? 0.95 : 0.97;
      roadMat.metalness = 0.0;
      roadMat.envMapIntensity = rEnv;
      roadMat.needsUpdate = true;
      interMat.clearcoat = cc;
      interMat.clearcoatRoughness = 0.85;
      interMat.roughnessMap = enabled ? roadRough : null;
      interMat.roughness = enabled ? 0.95 : 0.97;
      interMat.metalness = 0.0;
      interMat.envMapIntensity = rEnv;
      interMat.needsUpdate = true;
      const fGlass = mats.f_glass as THREE.MeshPhysicalMaterial;
      if (fGlass) {
        fGlass.clearcoat = enabled ? 0.42 : 0.08;
        fGlass.clearcoatRoughness = enabled ? 0.12 : 0.30;
        fGlass.metalness = enabled ? 0.48 : 0.28;
        fGlass.roughness = enabled ? 0.14 : 0.34;
        fGlass.envMapIntensity = enabled ? 0.92 : 0.42;
        fGlass.needsUpdate = true;
      }
      const pm = mats.propMetal as THREE.MeshStandardMaterial;
      if (pm) {
        pm.roughness = enabled ? 0.28 : 0.42;
        pm.metalness = enabled ? 0.72 : 0.52;
        pm.envMapIntensity = enabled ? 0.78 : 0.36;
        pm.needsUpdate = true;
      }
      const stM = mats.store as THREE.MeshPhysicalMaterial;
      if (stM) {
        stM.clearcoat = enabled ? 0.18 : 0.0;
        stM.clearcoatRoughness = 0.32;
        stM.roughness = 0.64;
        stM.envMapIntensity = enabled ? 0.40 : 0.22;
        stM.needsUpdate = true;
      }
      oceanMat.uniforms.uRtx.value = enabled ? 1.0 : 0.45;
    },
    setAtmosphere(
      top: THREE.Color,
      hor: THREE.Color,
      sunDir: THREE.Vector3,
      sunCol: THREE.Color,
      fogCol: THREE.Color,
      night: number,
      fogNear: number,
      fogFar: number,
    ) {
      oceanMat.uniforms.uSkyTop.value.copy(top);
      oceanMat.uniforms.uSkyHor.value.copy(hor);
      oceanMat.uniforms.uSunDir.value.copy(sunDir);
      oceanMat.uniforms.uSunCol.value.copy(sunCol);
      oceanMat.uniforms.uFogColor.value.copy(fogCol);
      oceanMat.uniforms.uNight.value = night;
      oceanMat.uniforms.uFogNear.value = fogNear;
      oceanMat.uniforms.uFogFar.value = fogFar;
      cruisingClouds.setLighting(sunCol, hor, night);
    },
    setMicrotextures(enabled: boolean) {
      microtextures.setEnabled(enabled);
    },
    setGrassVisible(visible: boolean) {
      grassUserVisible = visible;
      grassField.setVisible(visible);
    },
    setQualityTier(tier: QualityTier) {
      tierBudget = QUALITY_PERF_BUDGETS[tier] ?? QUALITY_PERF_BUDGETS.high;
      grassField.setDensityRatio(tierBudget.grassRatio);
      cruisingClouds.setQualityRatio(tierBudget.cloudRatio);
      highwayWoodlands.setQualityRatio(tierBudget.highwayTreeRatio);
      forceCull = true;
    },
    update(dt: number, time: number, camX = 0, camZ = 0, camY = 0, inInterior = false, softwareGl = false) {
      // Zero-allocation indoor/outdoor + altitude-adaptive chunk culling (only rescans when camera moves > 3.5m or state flips!)
      const cullOutdoor = inInterior;
      const movedSq = (camX - lastCullX) * (camX - lastCullX) + (camZ - lastCullZ) * (camZ - lastCullZ);
      const altChanged = Math.abs(camY - lastCullY) > 6;
      if (forceCull || cullOutdoor !== lastCullInterior || movedSq > 12.25 || altChanged) {
        forceCull = false;
        lastCullX = camX;
        lastCullZ = camZ;
        lastCullY = camY;
        lastCullInterior = cullOutdoor;
        const baseD = softwareGl ? Math.min(1150, tierBudget.baseViewDist) : tierBudget.baseViewDist;
        const maxCapD = softwareGl ? Math.min(2400, tierBudget.maxViewDist) : tierBudget.maxViewDist;
        const viewDist = Math.min(maxCapD, baseD + Math.max(0, camY) * (softwareGl ? 12 : 22));
        // Clamp active shadow-caster chunks tightly to directional shadow frustum coverage (~45-55% fewer shadow-pass draw calls!)
        const shadowDist = tierBudget.shadowDist > 0 ? Math.min(tierBudget.shadowDist, 88) : 0;
        highwayWoodlands.cullToCamera(camX, camZ, viewDist);
        for (let i = 0; i < chunkMeshes.length; i++) {
          const m = chunkMeshes[i];
          const ud = m.userData;
          if (ud.isInterior) {
            if (!cullOutdoor) {
              m.visible = false;
              continue;
            }
            const dx = ud.cx - camX;
            const dz = ud.cz - camZ;
            const rad = (ud.radius || 45) + 180;
            m.visible = dx * dx + dz * dz <= rad * rad;
            m.castShadow = m.visible && ud.baseCastShadow && shadowDist > 0;
          } else {
            if (cullOutdoor) {
              m.visible = false;
              continue;
            }
            const dx = ud.cx - camX;
            const dz = ud.cz - camZ;
            const r = ud.radius || 120;
            const maxD = viewDist + r;
            const d2 = dx * dx + dz * dz;
            const vis = d2 <= maxD * maxD;
            m.visible = vis;
            if (vis && ud.baseCastShadow) {
              if (shadowDist <= 0) {
                m.castShadow = false;
              } else {
                const sMax = shadowDist + r;
                m.castShadow = d2 <= sMax * sMax;
              }
            }
          }
        }
      }

      ocean.visible = !cullOutdoor;
      crestForests.group.visible = !cullOutdoor;
      highwayWoodlands.group.visible = !cullOutdoor;
      cruisingClouds.group.visible = !cullOutdoor;
      grassField.setVisible(!cullOutdoor && grassUserVisible);
      lens.visible = !cullOutdoor;
      bulbs.visible = !cullOutdoor;
      pools.visible = !cullOutdoor && lastNight > 0.04;
      flightMgr.group.visible = !cullOutdoor;
      transitFleet.group.visible = !cullOutdoor;

      if (!cullOutdoor) {
        flightMgr.update(dt, time);
        transitFleet.update(dt, time);
        cruisingClouds.update(dt, camX, camZ);
        if (grassUserVisible && tierBudget.grassRatio > 0) grassField.update(time);
        oceanMat.uniforms.uTime.value = time;
        let dirty = false;
        for (const h of heads) {
          const s = signalState(h.k, h.l, h.axis, time);
          if (s === h.last) continue;
          h.last = s;
          dirty = true;
          lens.setColorAt(h.idx, s === 2 ? cRed : dRed);
          lens.setColorAt(h.idx + 1, s === 1 ? cYel : dYel);
          lens.setColorAt(h.idx + 2, s === 0 ? cGrn : dGrn);
        }
        if (dirty && lens.instanceColor) lens.instanceColor.needsUpdate = true;
      }
    },
  };
  void sph;
  return city;
}

/** Colorful beach umbrellas, towels, cabanas, and boardwalk lifeguard towers for tourist crowds. */
function buildBeachTouristZone(c: BCtx, rng: Rng) {
  const cols = [0xff4b5c, 0x2ec4b6, 0xffbe0b, 0x3a86ff, 0xff6f91, 0x06d6a0];
  for (let i = 0; i < 28; i++) {
    const x = -480 + i * 32 + rng.range(-7, 7);
    const z = 545 + rng.range(-8, 36);
    if (Math.abs(x - PIER_X) < 16) continue;
    const y0 = Math.max(0, terrainHeightAt(x, z));
    const ch = c.chunk(x, z);
    const col = cols[i % cols.length];
    // umbrella pole embedded cleanly into sand + canopy
    c.b.add('propMetal', cyl(0.05, 0.05, 2.55, x, y0 - 0.2, z, 0xe8eaec, 6), ch);
    const cone = new THREE.ConeGeometry(1.75, 0.58, 8);
    cone.translate(x, y0 + 2.35, z);
    c.b.add('prop', finish(cone, col), ch);
    // beach towel & cooler seated flush on sand
    c.b.add('prop', box(1.05, 0.04, 2.1, x + 0.9, y0 + 0.01, z + 0.5, cols[(i + 2) % cols.length], rng.range(-0.3, 0.3)), ch);
    if (i % 3 === 0) c.b.add('prop', box(0.65, 0.42, 0.42, x - 0.85, y0, z + 0.4, 0x2a7de1), ch);
  }
  // Lifeguard towers with grounded pilings
  for (const lx of [-340, 20, 260]) {
    const lz = 576, ch = c.chunk(lx, lz);
    const y0 = Math.max(0, terrainHeightAt(lx, lz));
    for (const ox of [-1.2, 1.2]) for (const oz of [-1.2, 1.2]) c.b.add('wood', box(0.22, 2.85, 0.22, lx + ox, y0 - 0.25, lz + oz, 0xa87d4b), ch);
    c.b.add('prop', box(3.0, 2.2, 3.0, lx, y0 + 2.5, lz, 0xf2f4f7), ch);
    c.b.add('prop', box(3.4, 0.28, 3.4, lx, y0 + 4.7, lz, 0xd63638), ch);
    c.b.add('glass', box(2.5, 0.9, 3.05, lx, y0 + 3.3, lz, 0x2a4e60), ch);
    c.world.addBox(lx - 1.5, lx + 1.5, lz - 1.5, lz + 1.5, y0 + 4.8, 'lifeguard');
  }
}

/** Populates expanded suburbs, 6 rural highway gas stations, airport, island resort, desert motel & outer landmarks. */
function buildOuterLandmarks(c: BCtx, rng: Rng) {
  // 0a. Expanded Suburban Neighborhoods ringing the urban core
  for (const sub of SUBURBAN_ZONES) {
    addSuburbanDistrict(c, sub);
  }

  // 0b. 6 Rural Highway Gas Stations & Truck Stops along the outer expressways & beltway
  for (const st of RURAL_GAS_STATIONS) {
    addRuralGasStation(c, st);
  }

  // 0c. San Nova International Airport (Eastern Coastal Plains, x = 1220..2180, z = -410..-110)
  addAirport(c);

  // 1. Nova Keys Resort Island (south across the cable-stayed ocean causeway)
  const isl = DECK.ISLAND;
  {
    const ch = c.chunk(isl.cx, isl.cz);
    const y0 = Math.max(1.8, terrainHeightAt(isl.cx, isl.cz));
    // Grounded foundation skirt + Resort hotel tower & pool plaza
    c.b.add('prop', box(44, 1.4, 22, isl.cx, y0 - 1.2, isl.cz + 40, 0xb8ad98), ch);
    c.b.add('f_apartment', box(42, 36, 20, isl.cx, y0, isl.cz + 40, 0xfff0d8), ch);
    c.b.add('prop', box(46, 1.2, 24, isl.cx, y0 + 36, isl.cz + 40, 0xd8c8a8), ch);
    c.b.add('pool', box(28, 0.2, 14, isl.cx, y0 + 0.05, isl.cz + 6, 0x35c4e6), ch);
    c.world.addBox(isl.cx - 21, isl.cx + 21, isl.cz + 30, isl.cz + 50, y0 + 36, 'resort');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = isl.cx + Math.cos(a) * 140, pz = isl.cz + Math.sin(a) * 140;
      addTree(c, px, pz, 2, 1.15);
    }
    c.mapRects.push({ x0: isl.cx - 40, z0: isl.cz - 30, x1: isl.cx + 40, z1: isl.cz + 70, c: '#c8b288' });
    c.places.resort = { x: isl.cx, z: isl.cz + 10 };
  }

  // 2. Golden Dunes Oasis & Desert Motel (West Dunes at -2200, 1200)
  {
    const ox = -2200, oz = 1200;
    const y0 = Math.max(0, terrainHeightAt(ox, oz));
    const ch = c.chunk(ox, oz);
    c.b.add('prop', box(112, 0.8, 92, ox, y0 - 0.72, oz, 0x7c7465), ch);
    c.b.add('g_asph', flat(ox - 55, oz - 45, ox + 55, oz + 45, y0 + 0.08, (px, pz) => [px / 6, pz / 6]), ch);
    c.b.add('f_stone', box(38, 8.4, 14, ox, y0, oz - 24, 0xe8caa0), ch);
    c.b.add('prop', box(18, 4.5, 10, ox - 28, y0, oz + 12, 0xd85a3a), ch);
    c.b.add('propMetal', box(22, 0.6, 12, ox + 22, y0 + 5.2, oz + 14, 0xd8dce0), ch);
    for (const sx of [-8, 8]) c.b.add('propMetal', cyl(0.35, 0.35, 5.2, ox + 22 + sx, y0, oz + 14, 0xc0392b, 8), ch);
    c.world.addBox(ox - 19, ox + 19, oz - 31, oz - 17, y0 + 9, 'motel');
    c.mapRects.push({ x0: ox - 55, z0: oz - 45, x1: ox + 55, z1: oz + 45, c: '#b89460' });
    c.places.oasis = { x: ox, z: oz };
  }

  // 3. North Ridge Observatory & Radio Peak (0, -3400)
  {
    const nx = 0, nz = -3400;
    const y0 = Math.max(0, terrainHeightAt(nx, nz));
    const ch = c.chunk(nx, nz);
    c.b.add('prop', cyl(21.5, 22.5, 1.2, nx, y0 - 0.9, nz, 0x8e949c, 20), ch);
    c.b.add('prop', cyl(18, 20, 10, nx, y0, nz, 0xe6e8ec, 20), ch);
    c.b.add('prop', sph(17, nx, y0 + 10, nz, 0xf2f4f8, 1, 0.85, 1, 16), ch);
    c.b.add('propMetal', box(3, 18, 3, nx + 24, y0 - 0.35, nz - 10, 0x9aa2a8), ch);
    c.world.addCircle(nx, nz, 20, y0 + 20, 'observatory');
    c.mapRects.push({ x0: nx - 30, z0: nz - 30, x1: nx + 30, z1: nz + 30, c: '#c8d0d8' });
    c.places.observatory = { x: nx, z: nz };
  }

  // 4. Outer Highway Rest Stops & Clusters of Trees/Palms across the 10km expanse
  const hubs: [number, number][] = [[-3000, 0], [3000, 0], [0, -3000], [-3000, -3000], [3000, -3000]];
  for (const [hx, hz] of hubs) {
    const ch = c.chunk(hx, hz);
    const y0 = Math.max(0, terrainHeightAt(hx, hz));
    c.b.add('prop', box(25, 0.8, 19, hx + 46, y0 - 0.6, hz - 38, 0x7c8188), ch);
    c.b.add('prop', box(33, 0.8, 23, hx - 52, y0 - 0.6, hz + 40, 0x7c8188), ch);
    c.b.add('f_office', box(24, 14, 18, hx + 46, y0, hz - 38, 0xd8dce0), ch);
    c.b.add('f_industrial', box(32, 10, 22, hx - 52, y0, hz + 40, 0xb8bec2), ch);
    c.world.addBox(hx + 34, hx + 58, hz - 47, hz - 29, y0 + 14);
    c.world.addBox(hx - 68, hx - 36, hz + 29, hz + 51, y0 + 10);
    c.mapRects.push({ x0: hx - 70, z0: hz - 50, x1: hx + 60, z1: hz + 55, c: '#787e88' });
  }

  // 5. Villages, 2 National Parks, Forest Campsite, Mount Nova Overlook & Fort Nova Military Base
  buildWorldOverhaul(c, rng);

  // 6. Rural Farms, Dense Multi-Biome Forests, Forest Undergrowth & Coastal Beach Props
  buildRuralFarmsAndForestDetail(c, rng);
  buildNaturalForestsAndBeaches(c.b, c, rng);
}

function isClearNaturalSpot(x: number, z: number): boolean {
  const ap = DECK.AIRPORT;
  if (Math.abs(x) < 740 && z > -740 && z < 660) return false;
  if (isOceanAt(x, z)) return false;
  if (isInSuburbanZone(x, z, 24)) return false;
  if (isInMilitaryBase(x, z, 55)) return false;
  if (isInCampsite(x, z, 40)) return false;
  if (extraCityAt(x, z, 55)) return false;
  if (villageAt(x, z, 45)) return false;
  if (farmAt(x, z, 20)) return false;
  if (nearestRuralGasStation(x, z).dist < 78) return false;
  if (x >= ap.x0 - 45 && x <= ap.x1 + 45 && z >= ap.z0 - 45 && z <= ap.z1 + 55) return false;
  if (isOnOuterHighway(x, z, 32)) return false;
  if (Math.hypot(x - 0, z - -3400) < 42) return false; // Observatory
  if (Math.hypot(x - -2200, z - 1200) < 85) return false; // Oasis
  if (Math.hypot(x - MOUNT_NOVA.overlookX, z - MOUNT_NOVA.overlookZ) < 65) return false;
  for (const np of NATIONAL_PARKS) {
    if (Math.hypot(x - np.visitorX, z - np.visitorZ) < 85) return false;
  }
  return true;
}

function buildNaturalForestsAndBeaches(_b: Batcher, c: BCtx, rng: Rng) {
  void CAMPSITE_ZONE; void MILITARY_BASE; void VILLAGE_ZONES;

  // Place iconic beach props, coastal palms, shade umbrellas & boulders across the new natural beaches
  for (const bz of BEACH_ZONES) {
    if (bz.id === 'ocean_beach') continue; // Ocean Beach already has dense boardwalk props
    c.places[bz.id] = { x: bz.cx, z: bz.cz };
    const palmCount = bz.style === 'island' ? 14 : 26;
    for (let i = 0; i < palmCount; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const rad = Math.sqrt(rng.range(0.08, 0.88));
      const px = bz.cx + Math.cos(ang) * bz.rx * rad;
      const pz = bz.cz + Math.sin(ang) * bz.rz * rad;
      if (!isClearNaturalSpot(px, pz)) continue;
      const gy = terrainHeightAt(px, pz);
      if (gy < 0.25 || gy > 14) continue;
      addTree(c, px, pz, 2, rng.range(0.95, 1.42));
    }
    // Colorful beach umbrellas & towels along sandy bays
    const umbCount = bz.style === 'island' ? 5 : 10;
    const umbCols = [0xe85258, 0x2aa8d8, 0xf2b830, 0x3eb878, 0xf47a42];
    for (let i = 0; i < umbCount; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const rad = rng.range(0.15, 0.65);
      const ux = bz.cx + Math.cos(ang) * bz.rx * rad;
      const uz = bz.cz + Math.sin(ang) * bz.rz * rad;
      if (!isClearNaturalSpot(ux, uz)) continue;
      const gy = terrainHeightAt(ux, uz);
      if (gy < 0.12 || gy > 4.2) continue;
      const ch = c.chunk(ux, uz);
      c.b.add('propMetal', cyl(0.04, 0.04, 2.3, ux, gy, uz, 0xd8dce0, 6), ch);
      c.b.add('prop', cyl(0.15, 1.45, 0.48, ux, gy + 2.05, uz, umbCols[i % umbCols.length], 8), ch);
      c.b.add('prop', box(1.9, 0.04, 0.95, ux + 1.15, gy + 0.02, uz, 0xf6f0e4), ch);
    }
  }

  // Register offshore islets & forest viewpoints as navigable landmarks
  for (const isl of COASTAL_ISLETS) {
    c.places[isl.id] = { x: isl.cx, z: isl.cz };
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = rng.range(18, isl.r * 0.68);
      const px = isl.cx + Math.cos(a) * r;
      const pz = isl.cz + Math.sin(a) * r;
      if (!isOceanAt(px, pz)) addTree(c, px, pz, 2, rng.range(0.9, 1.35));
    }
  }

  // Dense Multi-Tier Multi-Biome Forests (canopy giants + mid-story trees + edge saplings, batched per chunk)
  for (const fz of FOREST_ZONES) {
    c.places[fz.id] = { x: fz.cx, z: fz.cz };
    const canopyCount = Math.round(255 * fz.density);
    for (let i = 0; i < canopyCount; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const rad = Math.sqrt(rng.range(0.01, 0.98));
      const tx = fz.cx + Math.cos(ang) * fz.rx * rad;
      const tz = fz.cz + Math.sin(ang) * fz.rz * rad;
      if (!isClearNaturalSpot(tx, tz)) continue;
      const gy = terrainHeightAt(tx, tz);
      if (gy < 0.25 || gy > 185) continue;
      // Mix primary biome species with occasional oak/pine understory variation for genuine woodland realism
      const primary = fz.biome === 'palm' ? 2 : fz.biome === 'oak' ? 0 : 1;
      const kind = i % 5 === 0 && fz.biome !== 'palm' ? (primary === 1 ? 0 : 1) : primary;
      const isSapling = i % 4 === 3;
      const scale = isSapling
        ? rng.range(0.62, 0.96)
        : fz.biome === 'redwood'
          ? rng.range(1.55, 2.55)
          : fz.biome === 'pine'
            ? rng.range(1.15, 1.9)
            : rng.range(1.05, 1.65);
      addTree(c, tx, tz, kind, scale, !isSapling);
    }
  }

  // Windbreak hedgerow trees bordering rural farms + scattered hillside pines/oaks across the countryside
  for (const fm of FARM_ZONES) {
    for (let i = 0; i < 16; i++) {
      const side = i % 4;
      const t = rng.range(-0.88, 0.88);
      const tx = side < 2 ? fm.cx + t * fm.rx : fm.cx + (side === 2 ? -1 : 1) * (fm.rx + 24);
      const tz = side < 2 ? fm.cz + (side === 0 ? -1 : 1) * (fm.rz + 24) : fm.cz + t * fm.rz;
      if (isOceanAt(tx, tz) || isOnOuterHighway(tx, tz, 26)) continue;
      addTree(c, tx, tz, i % 3 === 0 ? 1 : 0, rng.range(0.95, 1.45), true);
    }
  }

  for (let i = 0; i < 320; i++) {
    const rx = rng.range(-10400, 10400), rz = rng.range(-10200, 3200);
    if (!isClearNaturalSpot(rx, rz)) continue;
    const gy = terrainHeightAt(rx, rz);
    if (gy < 0.2 || gy > 115) continue;
    const kind = rx < -1050 && rz > -1200 ? 2 : rz < -750 ? 1 : 0;
    addTree(c, rx, rz, kind, rng.range(0.95, 1.85));
  }
}
