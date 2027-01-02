import { registerStaticCoastline } from "../shared/coastline-index.js";
import { registerStaticColliders } from "../shared/static-collider-index.js";
import { prepareCityBuildingLod } from "./city-building-lod.js";
import { taxiDepotColliders } from "../shared/taxi-depot.js";
import { impoundColliders } from "../shared/impound-yard.js";
import { manateeMailboxCollider } from "../shared/manatee-mailbox.js";
import { beachShowerColliders } from "../shared/beach-shower.js";
import { roadClosureCollider } from "../shared/road-closure-props.js";
import { poolBasinSpec, poolPropCollider } from "../shared/pool-props.js";
import { poolBaseHeight, poolGroundOpenings } from "../shared/pool-depth.js";
import { beehivePropCollider } from "../shared/beehive-prop.js";
import { fishingCampCollider } from "../shared/fishing-camp-props.js";
import { fenderBenderColliders } from "../shared/fender-bender-billboard.js";
import { lotRecipe } from "../buildings3d/building-options.js";
import { getMangroveAsset } from "../shared/mangrove-assets.js";
import { resolveMapGround } from "../shared/ground-resolver.js";
import { standaloneTerraces, createGroundLayer, fitSitePads } from "./resolved-ground.js";
import { bridgeHeight, hasTerrainGrade, landHeight, surfaceHeight, OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { getHarborAsset } from "../shared/rust-harbor.js";
import { drapeMeshes, fitHouseFoundation } from "./terrain-grade.js";
import { RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import { indexPadFloors, padMeshes, padTerrain, updatePads } from "./ground-pads.js";
import * as THREE from "three";
import { buildProceduralHouse, retainProceduralHouseEditorResources } from "../buildings3d/generator.js";
import {
  createConcreteTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../buildings3d/textures.js";
import { createGroundPad, createWorldBox } from "../buildings3d/geometry.js";
import { createPicketFence, createPicnicTable, createTrashCan } from "../buildings3d/props.js";
import {
  getCrossStreetsX,
  getIslandBoundsZ,
  getIslandHalfLen,
  getMainRoadZ,
  getNorthRoadBaseZ,
  getNorthRoadZ,
  getSouthRoadZ,
  getBasePierDefs,
  isOnLandOrBridge,
} from "../shared/island-math.js";
import { createPierObject } from "./pier.js";
import {
  buildIslandStaticLayout,
  getApproxBuildingSize,
  getAssetApproxSize,
  getBuildingPartColliders,
  buildingDrivingFootprint,
  getBuildingColliderExtents,
  getViceKeyLots,
  isVehicleFootprintClearOfRoads,
} from "../shared/island-layout.js";
import { getRoadLayout, registerStaticRoadLayout } from "../shared/road-furniture.js";
import { createAssetObject } from "./editor-assets.js";
import { addPlacedTrailerParking } from "./trailer-parking-view.js";
import { batchMarshWaterPlants } from "./marsh-water-plants.js";
import { batchMeadowGrass } from "./meadow-grass.js";
import {
  createPalmTree,
  createTreeCluster,
  createGrassTuftCluster,
  createGroundBush,
  createHedgeRow,
} from "./foliage.js";
import { buildCar } from "../cars3d/builders.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { vehicleWaterY } from "./vehicle-waterline.js";

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Populates the coastal island with grounded building lots (concrete pads,
 * driveways to the nearest road, parking lots, yard patches, fences/hedges/walls),
 * natural tree clusters, scattered lawn grass tufts, and optional parked cars
 * and authored region map object overrides.
 */
const foundationMat = new THREE.MeshStandardMaterial({color:"#797567", roughness:.96});
const FOUNDATION_KINDS = new Set(["shed","brick","shop","fuel","duplex","tank","stack","jib","mast","beacon","container","wreck","panel","prison","watch","frame","crane","reactor","cooling","switchgear","depot","kiosk","shelter","districtsign","pallets","mural","cornerhall","stepshop","taproom","signalbox","fishhut","lookout","payphone","servicebin","sliphouse","showroom","atelier","art","watertower","billboard","mascotdiner","dockstack","dockreefer","docktanks","dockcrates","docklift","trailerhome"]);

const CIVIC_PRESETS = new Set(["house:policeStation","house:fireStation","house:hospital"]);

function groundAuthoredObject(obj, assetType, scale, map) {
  if (poolBasinSpec(assetType)) {
    obj.position.y = poolBaseHeight({assetType,scale,rotY:obj.rotation.y,pos:obj.position.toArray()},map) ?? obj.position.y;
    return;
  }
  // Fitted homes are handled together with default lots after all overrides.
  if (obj.userData.fitFoundation) return;
  const spec = getHarborAsset(assetType) ?? getMangroveAsset(assetType);
  const {x,z} = obj.position, angle = obj.rotation.y;
  const base = landHeight(x,z,map);
  if (spec && ["yard","hardstand","gravel","rail","arrivalMark","fence","quay","wall","playcourt","paving","hoarding","boardwalk","glassrail","lotwire","lotpicket","lothedge","lotwall","securitypanel","securitygate"].includes(spec.kind)) {
    drapeMeshes(obj,map);
    return;
  }
  const civic = !spec && CIVIC_PRESETS.has(assetType) ? getAssetApproxSize(assetType,1,scale).body : null;
  if ((spec && FOUNDATION_KINDS.has(spec.kind)) || civic) {
    const worldW=civic?civic.halfW*2:spec.w*scale, worldD=civic?civic.halfD*2:spec.d*scale;
    const c=Math.cos(angle), s=Math.sin(angle);
    let high=base, low=base;
    for(const ix of [-1,0,1]) for(const iz of [-1,0,1]) {
      const a=worldW*ix/2, b=worldD*iz/2;
      const elevation=landHeight(x+a*c+b*s,z-a*s+b*c,map);
      high=Math.max(high,elevation); low=Math.min(low,elevation);
    }
    if (high-low > .15) {
      const modelScale=obj.scale.x;
      const depth=(high-low+.10)/modelScale;
      const slab=new THREE.Mesh(new THREE.BoxGeometry(worldW/modelScale,depth,worldD/modelScale),foundationMat);
      slab.position.y=-depth/2;
      slab.receiveShadow=true;
      obj.add(slab);
    }
    obj.position.y+=high;
  } else {
    obj.position.y+=base;
  }
}

export function buildLocalParkedCar({ modelId: carId, colorHex, x, z, heading, ownerId = null }, seq, map = null) {
  const built = buildCar(carId, { forwardAxis: "z", color: colorHex });
  const y = isWaterCapableVehicle(getVehicleSpec(carId)) && !isOnLandOrBridge(x, z, 0, map) ? vehicleWaterY(carId) : 0.06;
  built.group.position.set(x, y, z);
  built.group.rotation.y = heading;
  built.group.userData.stableId = `parked-car-${seq}`;
  built.group.userData.parkingOwnerId = ownerId || null;
  return {
    id: `parked_${seq}_${carId}`,
    carId, colorHex, ownerId: ownerId || null, name: built.meta.name, x, z, heading,
    rotY: heading - Math.PI * 0.5, built, group: built.group, dispose: built.dispose,
  };
}

export function populateIslandWorld(
  poleColliders = [],
  { spawnLocalParkedCars = true, map = null, applyMapObjects = true, cityDetail = null, trackEditorResources = false } = {}
) {
  if (applyMapObjects) {
    // Reuse the final gameplay map's startup caches if terrain construction
    // already registered them; standalone world construction may register here.
    registerStaticCoastline(map?.terrain, { preserveExisting: true });
    registerStaticRoadLayout(map, { preserveExisting: true });
  }
  const ground = applyMapObjects && map ? resolveMapGround(map) : null;
  const derived = ground ? createGroundLayer(map, ground, { deferDriveways: true }) : applyMapObjects && standaloneTerraces(map);
  const root = new THREE.Group();
  root.name = "IslandBuildingsAndFoliage";

  const rng = makeRng(7777);
  const halfLen = getIslandHalfLen(map);
  const crossStreetsX = getCrossStreetsX(map);
  const northRoadBaseZ = getNorthRoadBaseZ(map);
  const southRoadZ = getSouthRoadZ(map);

  const colliders = [...poleColliders]; // { x, z, halfW, halfD }
  const footprints = []; // for minimap rendering
  const noFoliageRects = []; // { xMin, xMax, zMin, zMax }
  const parkedCars = [];
  const pois = []; // Points of interest for NPC routines (stores, homes, waterfronts)
  const cullables = []; // Distance-culled & LOD-managed static world entries
  const marshWaterPlants = [], meadowGrass = [];
  const lotEntriesById = new Map(); // lotId -> { lot, group, sz, colliderRef, footprintRef }
  const sampledRoads = spawnLocalParkedCars && applyMapObjects ? getRoadLayout(map).sampledRoads : [];

  // Shared ground-integration materials
  const concreteTex = createConcreteTexture("#ded5bc", 811);
  const gravelTex = createDrivewayTexture("#e2d4ae", 812);
  const sandPatchTex = createDrivewayTexture("#ead8a4", 813);
  const deckPatchTex = createWoodPlankTexture("#a67144", 814);

  const concreteMat = createPixelMaterial(concreteTex);
  const gravelMat = createPixelMaterial(gravelTex);
  const sandPatchMat = createPixelMaterial(sandPatchTex);
  const deckPatchMat = createPixelMaterial(deckPatchTex);
  const wallFenceMat = createPixelMaterial("#ebe5d4");
  const wallCapMat = createPixelMaterial("#cfc5b0");
  const stripeMat = createPixelMaterial("#f2efe4");
  const curbStopMat = createPixelMaterial("#c9ccd1");

  function registerNoFoliage(cx, cz, w, d) {
    noFoliageRects.push({
      xMin: cx - w * 0.5,
      xMax: cx + w * 0.5,
      zMin: cz - d * 0.5,
      zMax: cz + d * 0.5,
    });
  }

  function addLowWall(length, height = 0.54) {
    const g = new THREE.Group();
    const body = createWorldBox(length, height, 0.24, wallFenceMat, 2.0);
    body.position.y = height * 0.5;
    g.add(body);
    const cap = createWorldBox(length + 0.08, 0.09, 0.3, wallCapMat, 2.0);
    cap.position.y = height + 0.04;
    g.add(cap);
    return g;
  }

  function addBorderSegment(style, len, x, z, rotY = 0) {
    if (len < 0.8) return;
    let obj;
    if (style === "hedge") {
      obj = createHedgeRow(len);
    } else if (style === "wall") {
      obj = addLowWall(len);
    } else {
      obj = createPicketFence(len, style === "wood" ? "#9c6b42" : "#ede7d8");
    }
    obj.position.set(x, 0, z);
    obj.rotation.y = rotY;
    root.add(obj);
    cullables.push({
      obj,
      x,
      z,
      tier: "fence",
      lodNear: obj.userData?.lodNear || null,
      lodFar: obj.userData?.lodFar || null,
    });
  }

  function getTargetRoadCurbZ(x, z, facingSouth) {
    if (z > southRoadZ + 2) return southRoadZ + 4.3;
    if (z < northRoadBaseZ - 2) return getNorthRoadZ(x, map) - 4.3;
    if (facingSouth) return getMainRoadZ(x, map) - 6.0;
    return getMainRoadZ(x, map) + 6.0;
  }

  const lotOverrides = new Map();
  if (applyMapObjects) {
    for (const entry of map?.objects ?? []) {
      if (entry.source === "default") lotOverrides.set(entry.id, entry);
    }
  }
  function placeIntegratedLot(lot) {
    const {
      id: lotId,
      recipe,
      x,
      z,
      rotY = 0,
      scale = 1.0,
      lotKind = "residential",
      borderStyle = "picket",
    } = lot;

    const childStartIdx = root.children.length;
    const cleanRecipe = lotRecipe(recipe, lotOverrides.get(lotId));

    const { group } = buildProceduralHouse(cleanRecipe,{trackEditorResources});
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    group.scale.setScalar(scale * (cleanRecipe.modelScale ?? 1));
    group.userData.stableId = lotId;
    group.userData.lotId = lotId;
    group.userData.isBuilding = true;
    root.add(group);
    cullables.push({ obj: group, x, z, tier: "building" });

    const arch = cleanRecipe.archetype || "bungalow";
    const sz = getApproxBuildingSize(cleanRecipe, scale);
    const rotExt = getBuildingColliderExtents(sz, rotY);
    const colliderRef = { x, z, rotY, body: sz.body, platform: sz.platform, halfW: rotExt.halfW, halfD: rotExt.halfD,
      drivingFootprint: buildingDrivingFootprint(map, lotId, sz) };
    colliders.push(colliderRef);

    const footprintRef = {
      x,
      z,
      w: rotExt.halfW * 1.8,
      d: rotExt.halfD * 1.8,
      color: cleanRecipe.palette?.roof || "#318264",
    };
    footprints.push(footprintRef);

    const facingSouth = Math.abs(rotY) < Math.PI * 0.5;
    const frontDirZ = facingSouth ? 1 : -1;
    const roadCurbZ = getTargetRoadCurbZ(x, z, facingSouth);

    const doorZ = z + frontDirZ * (sz.radiusZ + 1.35);
    const curbPullZ = roadCurbZ - frontDirZ * 1.65;
    const poiRef = {
      id: `poi_${pois.length + 1}_${lotKind}_${arch}`,
      kind:
        lotKind === "commercial" || lotKind === "boatShed" || arch === "roadsideStand"
          ? "store"
          : lotKind === "waterfront"
            ? "waterfront"
            : "residential",
      lotKind,
      archetype: arch,
      x,
      z,
      doorX: x,
      doorZ,
      curbX: x,
      curbZ: roadCurbZ,
      parkX: x + (lotKind === "commercial" || lotKind === "boatShed" ? 2.3 : 0),
      parkZ: curbPullZ,
      parkHeading: facingSouth ? 0 : Math.PI,
      frontDirZ,
    };
    pois.push(poiRef);

    lotEntriesById.set(lotId, {
      lot,
      group,
      recipe: cleanRecipe,
      baseSize: getApproxBuildingSize(cleanRecipe, 1.0),
      colliderRef,
      footprintRef,
      poiRef,
    });

    if (lotKind === "commercial" || lotKind === "boatShed") {
      const padW = lotKind === "boatShed" ? sz.w + 4.4 : Math.max(sz.w + 3.6, 10.6);
      const frontEdgeZ = z + frontDirZ * (sz.radiusZ + 0.6);
      const lotZStart = Math.min(frontEdgeZ, roadCurbZ);
      const lotZEnd = Math.max(frontEdgeZ, roadCurbZ);
      const apronDepth = Math.max(4.5, lotZEnd - lotZStart);
      const padZMin = Math.min(z - sz.radiusZ - 1.0, lotZStart);
      const padZMax = Math.max(z + sz.radiusZ + 1.0, lotZEnd);
      const fullD = padZMax - padZMin;
      const fullMidZ = (padZMin + padZMax) * 0.5;

      const pad = createGroundPad(padW, 0.036, fullD, concreteMat, 2.5);
      pad.position.set(x, 0.018, fullMidZ);
      pad.castShadow = false;
      root.add(pad);
      registerNoFoliage(x, fullMidZ, padW + 1.0, fullD + 1.0);

      if (lotKind === "boatShed") {
        const b = getIslandBoundsZ(x, map);
        if (b) {
          const waterApronEnd = b.southZ - 0.5;
          const waterApronStart = z + sz.radiusZ - 0.4;
          if (waterApronEnd > waterApronStart) {
            const rampD = waterApronEnd - waterApronStart;
            const ramp = createWorldBox(padW * 0.78, 0.04, rampD, deckPatchMat, 2.2);
            ramp.position.set(x, 0.02, (waterApronStart + waterApronEnd) * 0.5);
            ramp.castShadow = false;
            root.add(ramp);
            registerNoFoliage(x, (waterApronStart + waterApronEnd) * 0.5, padW * 0.85, rampD);
          }
        }
      }

      const stallBaseZ = roadCurbZ - frontDirZ * 2.35;
      const stallCount = lotKind === "commercial" || lotKind === "boatShed" ? 3 : 2;
      const stallXs =
        stallCount === 3
          ? [x - 3.3, x - 0.5, x + 2.3]
          : [x - 2.6, x + 0.4];

      for (const sx of stallXs) {
        const line = createGroundPad(0.14, 0.044, 2.8, stripeMat, 1.0);
        line.position.set(sx - 1.15, 0.022, stallBaseZ);
        line.castShadow = false;
        root.add(line);

        const stop = createGroundPad(1.45, 0.1, 0.18, curbStopMat, 1.0);
        stop.position.set(sx, 0.05, stallBaseZ - frontDirZ * 1.25);
        stop.castShadow = false;
        root.add(stop);
      }
      const endLine = createGroundPad(0.14, 0.044, 2.8, stripeMat, 1.0);
      endLine.position.set(stallXs[stallXs.length - 1] + 1.15, 0.022, stallBaseZ);
      endLine.castShadow = false;
      root.add(endLine);


      if (arch === "roadsideStand") {
        const picnic = createPicnicTable();
        const px = x + padW * 0.28;
        const pz = z + frontDirZ * (sz.radiusZ + 1.6);
        picnic.position.set(px, 0, pz);
        root.add(picnic);
        cullables.push({ obj: picnic, x: px, z: pz, tier: "prop" });
      }
      const trash = createTrashCan();
      const tx = x - padW * 0.42;
      const tz = roadCurbZ - frontDirZ * 0.9;
      trash.position.set(tx, 0, tz);
      root.add(trash);
      cullables.push({ obj: trash, x: tx, z: tz, tier: "prop" });

      const sideEdgeLen = Math.min(fullD - 1.8, apronDepth + sz.d * 0.5);
      addBorderSegment(borderStyle, sideEdgeLen, x - padW * 0.5 + 0.15, fullMidZ, Math.PI * 0.5);
      addBorderSegment(borderStyle, sideEdgeLen, x + padW * 0.5 - 0.15, fullMidZ, Math.PI * 0.5);
    } else if (lotKind === "waterfront") {
      const padW = sz.w + 2.4;
      const padD = sz.d + 2.2;
      const yardPad = createGroundPad(padW, 0.036, padD, sandPatchMat, 2.5);
      yardPad.position.set(x, 0.018, z);
      yardPad.castShadow = false;
      root.add(yardPad);
      registerNoFoliage(x, z, padW + 1.0, padD + 1.0);

      const deckPad = createGroundPad(sz.w * 0.72, 0.044, 1.5, deckPatchMat, 1.5);
      deckPad.position.set(x, 0.022, z + frontDirZ * (sz.radiusZ + 0.4));
      deckPad.castShadow = false;
      root.add(deckPad);

      const driveX = x + (facingSouth ? -sz.radiusX * 0.55 : sz.radiusX * 0.55);
      const startZ = z + frontDirZ * (sz.radiusZ * 0.5);
      const driveLen = Math.abs(roadCurbZ - startZ);
      if (driveLen > 1.2) {
        const driveZ = (startZ + roadCurbZ) * 0.5;
        const drive = createGroundPad(2.6, 0.032, driveLen + 0.5, gravelMat, 2.0);
        drive.position.set(driveX, 0.016, driveZ);
        drive.castShadow = false;
        root.add(drive);
        registerNoFoliage(driveX, driveZ, 3.2, driveLen + 0.8);

      }

      addBorderSegment("wood", padD * 0.72, x - padW * 0.48, z, Math.PI * 0.5);
      addBorderSegment("wood", padD * 0.72, x + padW * 0.48, z, Math.PI * 0.5);
    } else {
      const padW = sz.w + 2.0;
      const padD = sz.d + 1.8;
      const housePad = createGroundPad(padW, 0.036, padD, concreteMat, 2.0);
      housePad.position.set(x, 0.018, z);
      housePad.castShadow = false;
      root.add(housePad);
      registerNoFoliage(x, z, padW + 1.0, padD + 1.0);

      const driveSide = arch === "bungalow" ? -1 : 1;
      const driveX = x + (facingSouth ? driveSide : -driveSide) * (sz.radiusX * 0.65);
      const driveStartZ = z + frontDirZ * (sz.radiusZ * 0.45);
      const driveLen = Math.abs(roadCurbZ - driveStartZ);
      if (driveLen > 1.0) {
        const driveZ = (driveStartZ + roadCurbZ) * 0.5;
        const drive = createGroundPad(2.75, 0.034, driveLen + 0.5, concreteMat, 2.0);
        drive.position.set(driveX, 0.017, driveZ);
        drive.castShadow = false;
        root.add(drive);
        registerNoFoliage(driveX, driveZ, 3.3, driveLen + 0.8);

      }

      const walkX = x - (facingSouth ? driveSide : -driveSide) * 0.7;
      const walkStartZ = z + frontDirZ * (sz.radiusZ * 0.85);
      const walkLen = Math.abs(roadCurbZ - walkStartZ);
      if (walkLen > 0.8) {
        const walkZ = (walkStartZ + roadCurbZ) * 0.5;
        const walk = createGroundPad(1.15, 0.034, walkLen + 0.4, concreteMat, 1.5);
        walk.position.set(walkX, 0.017, walkZ);
        walk.castShadow = false;
        root.add(walk);
        registerNoFoliage(walkX, walkZ, 1.6, walkLen + 0.6);
      }

      const sideFenceZ = z;
      addBorderSegment(borderStyle, padD * 0.82, x - padW * 0.5 + 0.1, sideFenceZ, Math.PI * 0.5);
      addBorderSegment(borderStyle, padD * 0.82, x + padW * 0.5 - 0.1, sideFenceZ, Math.PI * 0.5);

      const frontFenceZ = z + frontDirZ * (padD * 0.5 + 0.4);
      const gapSide = driveX < x ? -1 : 1;
      const frontSegLen = padW * 0.42;
      addBorderSegment(borderStyle, frontSegLen, x - gapSide * (padW * 0.28), frontFenceZ, 0);
    }

    // Tag all lot accessories with stable IDs and lotId
    let partIdx = 1;
    for (let i = childStartIdx + 1; i < root.children.length; i++) {
      const child = root.children[i];
      child.userData.stableId = `${lotId}__part_${partIdx++}`;
      child.userData.lotId = lotId;
    }
  }

  // Place all canonical Vice Key base lots (from shared/island-layout.js)
  const lots = getViceKeyLots(map);
  for (const lot of lots) {
    placeIntegratedLot(lot);
  }

  // =========================================================
  // NATURAL TREE CLUSTERS & SCATTERED LAWN GRASS TUFTS
  // =========================================================
  function isSpotFreeForFoliage(tx, tz, pad = 2.6) {
    if (!isOnLandOrBridge(tx, tz, pad + 0.6, map)) return false;
    if (Math.abs(tz - getMainRoadZ(tx, map)) < 7.2 + pad * 0.4) return false;
    if (Math.abs(tz - southRoadZ) < 5.2 + pad * 0.3 && tx > -(halfLen - 26) && tx < halfLen - 24) return false;
    if (Math.abs(tz - getNorthRoadZ(tx, map)) < 5.2 + pad * 0.3 && tx > -(halfLen - 26) && tx < halfLen - 28) return false;
    for (const cx of crossStreetsX) {
      if (Math.abs(tx - cx) < 5.0 + pad * 0.3 && tz > getNorthRoadZ(cx, map) - 2 && tz < southRoadZ + 2) {
        return false;
      }
    }
    for (const c of colliders) {
      if (Math.abs(tx - c.x) < c.halfW + pad && Math.abs(tz - c.z) < c.halfD + pad) {
        return false;
      }
    }
    for (const r of noFoliageRects) {
      if (tx >= r.xMin - pad * 0.5 && tx <= r.xMax + pad * 0.5 && tz >= r.zMin - pad * 0.5 && tz <= r.zMax + pad * 0.5) {
        return false;
      }
    }
    return true;
  }

  if (map?.regionId !== RUST_HARBOR_ID && !map?.terrain?.authoredOnly) {
    let foliageSeq = 0;

    // Beachfront palm clusters along the golden north beach
    for (let x = -18; x <= Math.min(96, halfLen - 24); x += 11) {
      const b = getIslandBoundsZ(x, map);
      if (!b) continue;
      const tz = b.northZ + 5.8 + (rng() - 0.5) * 3.0;
      if (isSpotFreeForFoliage(x, tz, 2.0)) {
        const cluster = rng() > 0.35
          ? createTreeCluster(rng, "palm")
          : createPalmTree(0.95 + rng() * 0.4, rng() * Math.PI * 2);
        cluster.position.set(x, 0, tz);
        cluster.userData.stableId = `foliage-beach-${++foliageSeq}`;
        root.add(cluster);
        cullables.push({ obj: cluster, x, z: tz, tier: "tree" });
        registerNoFoliage(x, tz, 3.6, 3.6);
      }
    }

    // Tight multi-tree clusters
    let placedClusters = 0;
    for (let attempt = 0; attempt < 360 && placedClusters < 34; attempt++) {
      const tx = -(halfLen - 12) + rng() * ((halfLen - 12) * 2);
      const tz = -46 + rng() * 92;
      if (!isSpotFreeForFoliage(tx, tz, 2.7)) continue;

      const r = rng();
      const style = r < 0.25 ? "palm" : r > 0.80 ? "poinciana" : "mixed";
      const cluster = createTreeCluster(rng, style);
      cluster.position.set(tx, 0, tz);
      cluster.userData.stableId = `foliage-cluster-${++foliageSeq}`;
      root.add(cluster);
      cullables.push({ obj: cluster, x: tx, z: tz, tier: "tree" });
      registerNoFoliage(tx, tz, 4.4, 4.4);
      placedClusters++;
    }

    // Small flowering shrubs near building corners / yard edges
    let placedShrubs = 0;
    for (let attempt = 0; attempt < 220 && placedShrubs < 42; attempt++) {
      const sx = -(halfLen - 16) + rng() * ((halfLen - 16) * 2);
      const sz = -46 + rng() * 92;
      if (!isSpotFreeForFoliage(sx, sz, 0.9)) continue;
      const bush = createGroundBush(0.75 + rng() * 0.45, rng() > 0.5);
      bush.position.set(sx, 0, sz);
      bush.userData.stableId = `foliage-shrub-${++foliageSeq}`;
      root.add(bush);
      cullables.push({ obj: bush, x: sx, z: sz, tier: "prop" });
      placedShrubs++;
    }

    // Scatter small outlined grass/weed/bush tufts across open green lawns
    let placedTufts = 0;
    for (let attempt = 0; attempt < 650 && placedTufts < 210; attempt++) {
      const gx = -(halfLen - 8) + rng() * ((halfLen - 8) * 2);
      const gz = -48 + rng() * 96;
      const b = getIslandBoundsZ(gx, map);
      if (!b) continue;
      if (gx >= -24 && gx <= 108 && gz < Math.min(b.northZ + 14.5, northRoadBaseZ - 4.5)) continue;
      if (!isSpotFreeForFoliage(gx, gz, 0.45)) continue;

      const tuft = createGrassTuftCluster(rng);
      tuft.position.set(gx, 0, gz);
      tuft.rotation.y = rng() * Math.PI * 2;
      tuft.userData.stableId = `foliage-tuft-${++foliageSeq}`;
      root.add(tuft);
      cullables.push({ obj: tuft, x: gx, z: gz, tier: "grass" });
      placedTufts++;
    }
  }

  // =========================================================
  // WOODEN BOAT DOCKS / PIERS (editable world objects)
  // =========================================================
  for (const p of getBasePierDefs(map)) {
    const pier = createPierObject(p.length, p.width);
    pier.name = p.name;
    pier.position.set(p.x, 0, p.zCenter);
    pier.rotation.y = p.rotY;
    pier.userData.stableId = p.id;
    root.add(pier);
    cullables.push({ obj: pier, x: p.x, z: p.zCenter, tier: "pier" });
  }

  // =========================================================
  // OPTIONAL LOCAL PARKED CARS (map-editor / offline preview)
  // =========================================================
  if (spawnLocalParkedCars) {
    // The editor creates its own authored objects below. Use the same
    // generated stalls, model selection and clearance as the server.
    const { initialParkedVehicles } = buildIslandStaticLayout({ map, generatedLotsOnly: true });
    for (const vehicle of initialParkedVehicles) {
      const car = buildLocalParkedCar(vehicle, parkedCars.length + 1, map);
      root.add(car.group);
      parkedCars.push(car);
    }
  }

  // =========================================================
  // APPLY AUTHORED MAP OBJECTS (OVERRIDES / ADDED / CLONED)
  // =========================================================
  const padSettings = new Map();
  if (applyMapObjects && Array.isArray(map?.objects) && map.objects.length > 0) {
    const byStableId = new Map();
    const creationOrder = [...root.children];
    for (const child of creationOrder) {
      if (child.userData?.stableId) {
        byStableId.set(child.userData.stableId, child);
      }
    }

    const resolveDefaultChild = (id) => {
      if (byStableId.has(id)) return byStableId.get(id);
      const m = /^default-(\d+)$/.exec(id);
      if (m) {
        const idx = Number(m[1]) - 1;
        return creationOrder[idx] || null;
      }
      return null;
    };

    const removedObjects = new Set();
    const removedColliders = new Set();
    const removedFootprints = new Set();
    const removedPois = new Set();
    const cullableByObj = new Map();
    for (let i = 0; i < cullables.length; i++) {
      if (cullables[i]?.obj) cullableByObj.set(cullables[i].obj, cullables[i]);
    }

    for (const entry of map.objects) {
      if (!entry || typeof entry.id !== "string") continue;
      const pos = Array.isArray(entry.pos) ? entry.pos : [0, 0, 0];
      const rotY = Number(entry.rotY) || 0;
      const scale = Number(entry.scale) || 1;

      if (entry.source === "default" || !entry.source) {
        const obj = resolveDefaultChild(entry.id);
        if (!obj) continue;
        if (entry.pad) padSettings.set(obj, entry.pad);
        const lotEntry = lotEntriesById.get(obj.userData?.stableId);
        if (entry.deleted) {
          obj.visible = false;
          obj.userData.deletedByMap = true;
          root.remove(obj);
          removedObjects.add(obj);
        } else {
          obj.visible = true;
          obj.userData.deletedByMap = false;
          obj.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
          obj.rotation.y = rotY;
          obj.scale.setScalar(scale * (lotEntry?.recipe?.modelScale ?? 1));
          const cullEntry = cullableByObj.get(obj);
          if (cullEntry) {
            cullEntry.x = obj.position.x;
            cullEntry.z = obj.position.z;
          }
        }

        if (lotEntry) {
          if (entry.deleted) {
            removedColliders.add(lotEntry.colliderRef);
            removedFootprints.add(lotEntry.footprintRef);
            if (lotEntry.poiRef) removedPois.add(lotEntry.poiRef);
          } else {
            const sz = getApproxBuildingSize(lotEntry.recipe, scale);
            const rotExt = getBuildingColliderExtents(sz, rotY);
            lotEntry.colliderRef.rotY = rotY;
            lotEntry.colliderRef.body = sz.body;
            lotEntry.colliderRef.platform = sz.platform;
            lotEntry.colliderRef.drivingFootprint = buildingDrivingFootprint(map, entry.id, sz);
            lotEntry.colliderRef.x = obj.position.x;
            lotEntry.colliderRef.z = obj.position.z;
            lotEntry.colliderRef.halfW = rotExt.halfW;
            lotEntry.colliderRef.halfD = rotExt.halfD;

            lotEntry.footprintRef.x = obj.position.x;
            lotEntry.footprintRef.z = obj.position.z;
            lotEntry.footprintRef.w = rotExt.halfW * 1.8;
            lotEntry.footprintRef.d = rotExt.halfD * 1.8;

            if (lotEntry.poiRef) {
              const dx = obj.position.x - lotEntry.poiRef.x;
              const dz = obj.position.z - lotEntry.poiRef.z;
              lotEntry.poiRef.x = obj.position.x;
              lotEntry.poiRef.z = obj.position.z;
              lotEntry.poiRef.doorX += dx;
              lotEntry.poiRef.doorZ += dz;
              lotEntry.poiRef.curbX += dx;
              lotEntry.poiRef.curbZ += dz;
              lotEntry.poiRef.parkX += dx;
              lotEntry.poiRef.parkZ += dz;
            }
          }
        }
      } else if (entry.source === "added" && !entry.deleted) {
        if (derived?.replaced?.has(entry.id)) continue;
        if (!spawnLocalParkedCars && entry.assetType?.startsWith("car:")) continue;
        if (entry.assetType?.startsWith("car:")) {
          const modelId = entry.assetType.slice("car:".length);
          const spec = getVehicleSpec(modelId);
          if (spec?.category !== "watercraft" && (entry.roadGen || bridgeHeight(Number(pos[0]) || 0, Number(pos[2]) || 0, map) <= 0)) {
            const radius = spec?.radius || 1.44;
            if (!isVehicleFootprintClearOfRoads(
              Number(pos[0]) || 0, Number(pos[2]) || 0, rotY, radius * 1.5, radius * 0.7, sampledRoads
            )) continue;
          }
        }
        const created = createAssetObject(
          entry.assetType, entry.seed ?? 1, entry.buildingProps, entry.propOffsets, entry.shopSignText, entry.accent,
          { regionId: map.regionId, stableId: entry.id, shopMassing: entry.shopMassing, trackEditorResources },
        );
        if (!created) continue;
        const { obj, def } = created;
        obj.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
        obj.rotation.y = rotY;
        const recipeScale = entry.assetType?.startsWith("house:") ? (obj.userData?.modelScale ?? 1) : 1;
        obj.scale.setScalar(scale * recipeScale);
        addPlacedTrailerParking(obj,entry);
        if (entry.pad) padSettings.set(obj, entry.pad);
        obj.userData.stableId = entry.id;
        if (def.surface === "water") {
          obj.position.y += OCEAN_SURFACE_Y;
        } else if (def.category === "car" || def.surface === "road") {
          obj.position.y += surfaceHeight(obj.position.x, obj.position.z, map);
        } else if (hasTerrainGrade(map)) {
          if (!(obj.userData.modelScale && (ground || derived)?.getOwner(entry.id)?.foundationHeight != null)) groundAuthoredObject(obj, entry.assetType, scale, map);
        }
        if (!spawnLocalParkedCars && def.batch === "marsh-water") {
          marshWaterPlants.push(obj);
          continue;
        }
        if (!trackEditorResources && def.batch === "meadow-grass") {
          meadowGrass.push(obj);
          continue;
        }
        root.add(obj);

        const tier =
          def.category === "building"
            ? "building"
            : def.category === "pier"
              ? "pier"
              : def.category === "foliage"
                ? "tree"
                : def.category === "fence"
                  ? "fence"
                  : "prop";
        if (def.category !== "car") {
          cullables.push({ obj, x: obj.position.x, z: obj.position.z, tier });
        }

        const mailbox = manateeMailboxCollider(entry);
        if (mailbox) colliders.push(mailbox);
        colliders.push(...beachShowerColliders(entry));
        colliders.push(...fenderBenderColliders(entry));
        const propObstacle = roadClosureCollider(entry) ?? poolPropCollider(entry) ?? fishingCampCollider(entry) ?? beehivePropCollider(entry);
        if (propObstacle) colliders.push(propObstacle);
        if (entry.assetType?.startsWith("house:")) {
          colliders.push(...(entry.assetType === "house:taxiDepot" ? taxiDepotColliders(entry) : impoundColliders(entry)));
          const sz = getAssetApproxSize(entry.assetType, entry.seed ?? 1, scale, entry.shopMassing);
          const rotExt = getBuildingColliderExtents(sz, rotY);
          if (!sz.isFlat) {
            const walls = getBuildingPartColliders(sz, obj.position.x, obj.position.z, rotY);
            if (walls) colliders.push(...walls);
            else colliders.push({
              x: obj.position.x,
              z: obj.position.z,
              rotY, body: sz.body, platform: sz.platform,
              drivingFootprint: buildingDrivingFootprint(map, entry.id, sz),
              halfW: rotExt.halfW,
              halfD: rotExt.halfD,
            });
          }
          footprints.push({
            x: obj.position.x,
            z: obj.position.z,
            w: rotExt.halfW * 1.8,
            d: rotExt.halfD * 1.8,
            color: sz.roofColor,
          });
        }
      } else if (entry.source === "clone" && !entry.deleted) {
        const src = resolveDefaultChild(entry.cloneFrom);
        if (!src) continue;
        if (!spawnLocalParkedCars && entry.category === "car") continue;
        if (entry.category === "car") {
          const parked = parkedCars.find((car) => car.group === src);
          const spec = parked ? getVehicleSpec(parked.carId) : null;
          if (spec && spec.category !== "watercraft") {
            const radius = spec.radius || 1.44;
            if (!isVehicleFootprintClearOfRoads(
              Number(pos[0]) || 0, Number(pos[2]) || 0, rotY, radius * 1.5, radius * 0.7, sampledRoads
            )) continue;
          }
        }
        const srcLot = lotEntriesById.get(src.userData?.stableId);
        const recipe = srcLot && lotRecipe(srcLot.lot.recipe, entry);
        const obj = recipe ? buildProceduralHouse(recipe,{trackEditorResources}).group : src.clone(true);
        if(trackEditorResources&&!recipe)retainProceduralHouseEditorResources(src,obj);
        obj.visible = true;
        obj.userData.deletedByMap = false;
        obj.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
        obj.rotation.y = rotY;
        obj.scale.setScalar(scale * (recipe?.modelScale ?? 1));
        if (entry.pad) padSettings.set(obj, entry.pad);
        obj.userData.stableId = entry.id;
        if (hasTerrainGrade(map)) {
          if (!(obj.userData.modelScale && (ground || derived)?.getOwner(entry.id)?.foundationHeight != null)) groundAuthoredObject(obj, entry.assetType, scale, map);
        }
        root.add(obj);

        if (entry.category === "building") {
          cullables.push({ obj, x: obj.position.x, z: obj.position.z, tier: "building" });
          if (srcLot) {
            const sz = getApproxBuildingSize(recipe, scale);
            const rotExt = getBuildingColliderExtents(sz, rotY);
            colliders.push({
              x: obj.position.x,
              z: obj.position.z,
              rotY, body: sz.body, platform: sz.platform,
              drivingFootprint: buildingDrivingFootprint(map, entry.id, sz),
              halfW: rotExt.halfW,
              halfD: rotExt.halfD,
            });
            footprints.push({
              x: obj.position.x,
              z: obj.position.z,
              w: rotExt.halfW * 1.8,
              d: rotExt.halfD * 1.8,
              color: recipe.palette?.roof || "#318264",
            });
          }
        }
      }
    }

    for (const batch of [...batchMarshWaterPlants(marshWaterPlants), ...batchMeadowGrass(meadowGrass)]) {
      root.add(batch.obj);
      cullables.push(batch);
    }

    if (removedObjects.size > 0) {
      for (let i = cullables.length - 1; i >= 0; i--) {
        if (removedObjects.has(cullables[i]?.obj)) cullables.splice(i, 1);
      }
    }
    if (removedColliders.size > 0) {
      for (let i = colliders.length - 1; i >= 0; i--) {
        if (removedColliders.has(colliders[i])) colliders.splice(i, 1);
      }
    }
    if (removedFootprints.size > 0) {
      for (let i = footprints.length - 1; i >= 0; i--) {
        if (removedFootprints.has(footprints[i])) footprints.splice(i, 1);
      }
    }
    if (removedPois.size > 0) {
      for (let i = pois.length - 1; i >= 0; i--) {
        if (removedPois.has(pois[i])) pois.splice(i, 1);
      }
    }
  }

  // Apply after cloning and transforms, before static batching.
  if (applyMapObjects) {
    const land = ground ? null : padTerrain(map);
    const poolOpenings = poolGroundOpenings(map);
    const floors = [];
    const drivewayPads = new Map();
    for (const obj of root.children) {
      if (!obj.userData.groundPad && !obj.userData.modelScale && !obj.userData.fitFoundation) continue;
      const foundationOwner = (ground || derived)?.getOwner(obj.userData.stableId);
      if ((obj.userData.fitFoundation || foundationOwner?.entry.foundation === "flatten") &&
          hasTerrainGrade(map)) {
        obj.position.y += foundationOwner?.entry.foundation === "flatten"
          ? foundationOwner.foundationHeight ?? fitHouseFoundation(obj, map)
          : fitHouseFoundation(obj, map);
      }
      const owner = lotEntriesById.get(obj.userData.lotId)?.group;
      const pads = padMeshes(obj);
      const settings = padSettings.get(obj) ?? padSettings.get(owner);
      if (ground) fitSitePads(pads, ground, obj.userData.stableId, obj.userData.lotId, settings, map, poolOpenings);
      else updatePads(pads, land, settings, map, false, obj.userData.stableId, poolOpenings);
      floors.push(...pads);
      const id = obj.userData.stableId;
      const ownerId = ground?.getSurface(id)?.parentId ?? obj.userData.lotId ?? id;
      if (pads.length && obj.visible && !derived?.replaced?.has(id) && ground?.getOwner(ownerId)?.driveway) {
        if (!drivewayPads.has(ownerId)) drivewayPads.set(ownerId, []);
        drivewayPads.get(ownerId).push(...pads);
      }
    }
    derived?.updateDriveways?.(drivewayPads);
    indexPadFloors(map, [...floors, ...(derived?.floorMeshes || [])]);
    if (derived) root.add(derived.layer);
  }

  if (applyMapObjects && cityDetail) prepareCityBuildingLod({ group: root, cullables }, cityDetail);

  // Gameplay geometry is fixed after population; the editor still owns
  // mutable layout arrays and does not opt into the physics cache.
  if (applyMapObjects) registerStaticColliders(colliders);
  return {
    group: root,
    colliders,
    footprints,
    parkedCars,
    pois,
    cullables,
    buildingCount: footprints.length,
    parkedCarCount: parkedCars.length,
  };
}
