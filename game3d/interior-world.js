import { groceryTileColor } from "../buildings3d/variations.js";
import { buildStockroom } from "./grocery-stockroom.js";
import { buildKonbini } from "./konbini-interior.js";
import { stockGrocery } from "./grocery-interior.js";
import { buildBar, buildJukebox } from "./bar-interiors.js";
import { buildServiceInterior, CASINO_ATMOSPHERE, SERVICE_ATMOSPHERE, landmarkAtmosphere } from "./service-interior.js";
import {buildAeroAquariumInterior,getAeroAquariumAtmosphere} from "./aquarium-aero-interior.js";
import { isServiceInterior, isLandmarkInterior } from "../shared/service-interiors.js";
import { buildPelicanBankInterior, BANK_ATMOSPHERE } from "./pelican-bank-interior.js";
import { buildGatorGalsInterior } from "./gator-gals-interior.js";
import {HomeSeatVisual} from "./home-seat-visual.js";
import { buildHomeInterior, HOME_ATMOSPHERE } from "./home-interior.js";
import { BAR_LAYOUTS } from "../shared/bar-layouts.js";
import { InteriorFinishes } from "./interior-finishes.js";
import { interiorFloor, shadeInteriorFloor } from "./interior-floor.js";
import * as THREE from "three";
import { STOCKROOM, SHOP_COUNTER, INTERIOR_ROOM, INTERIOR_TYPES, interiorRoom, isHomeInterior, matchesInteriorDoorHeight } from "../shared/interiors.js";
import { createNameTag } from "./nametag.js";
import { InteriorPeople } from "./interior-people.js";
import { AVAILABLE_ACTION_COLOR } from "./interaction-colors.js";
import { interiorCast } from "../shared/interior-life.js";
import { CashRainFX, isBarInterior } from "./make-it-rain.js";
import { buildCar } from "../cars3d/builders.js";
import { batchVehicleBody } from "./static-batches.js";
import { installedPaintFinish } from "../shared/respray-paints.js";
import { installedAfterhoursDecal } from "../shared/afterhours-decals.js";
import { installedMoonlightWing } from "../shared/moonlight.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";

// Client-only interior rendering. Rooms are private pocket spaces around the
// origin; the outdoor world is hidden while inside (see main.js), so nothing
// here is networked or shared with other players.

const PROPERTY_PREVIEW_COLOR = 0xffd166;
const EXIT_RING_RADIUS = 1.05;
const EXIT_RING_SHOW_DISTANCE = 2.65;
const NIGHT_BAR_ATMOSPHERE = Object.freeze({ background: new THREE.Color("#17171d") });

/** Simple, calm deep-purple vertical gradient backdrop for moody interiors. */
export function createDeepPurpleBackdrop() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, "#130a20");
  grad.addColorStop(0.55, "#1e1032");
  grad.addColorStop(1.0, "#2b1642");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ring(radius, color, y = 0.06) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.82, radius, 40),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/** One reusable, unlit texture: teal enamel pin, ivory home and gold door.
 * Drawn in the game's palette rather than using an OS-dependent emoji. */
function ownedHomeMaterial() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext("2d");
  const polygon=(points,fill,stroke=null,width=0)=>{
    ctx.beginPath();
    for(const [i,[x,y]] of points.entries()) i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin="round";ctx.stroke();}
  };
  // The small pointer points at this home's entry ring.
  polygon([[13,5],[51,5],[59,13],[59,43],[50,51],[39,51],[32,60],[25,51],[14,51],[5,42],[5,13]],"#173e45","#15222d",5);
  polygon([[13,6],[51,6],[58,13],[58,42],[50,50],[38,50],[32,58],[26,50],[14,50],[6,42],[6,13]],"#216975","#eabf70",2.5);
  polygon([[15,28],[32,14],[49,28],[44,28],[44,43],[20,43],[20,28]],"#fff1d4");
  ctx.fillStyle="#216975";ctx.fillRect(29,32,7,11);
  ctx.fillStyle="#eabf70";ctx.fillRect(30,33,4,10);
  return new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false});
}

/** Glowing door rings + private ownership markers at enterable street-side doors. */
export class DoorMarkers {
  constructor(scene, doors = [], terrainHeight = () => 0) {
    this.group = new THREE.Group();
    this.group.name = "InteriorDoors";
    this.entries = [];
    this.ownedMaterial = null;
    for (const door of doors) {
      const holder = new THREE.Group();
      const raised = door.elevY != null;
      holder.position.set(door.x, raised ? terrainHeight(door.x,door.z) + door.elevY : 0, door.z);
      const home = isHomeInterior(door.type);
      // Public entries and owned homes are usable. A property preview is
      // distinct from ownership, even if its listing or tour can be opened.
      const entryRing = ring(raised ? .53 : home ? .65 : 1.15,
        home ? PROPERTY_PREVIEW_COLOR : AVAILABLE_ACTION_COLOR, raised ? .07 : .22);
      holder.add(entryRing);
      this.group.add(holder);
      this.entries.push({ door, holder, entryRing, home, badge:null });
    }
    scene.add(this.group);
  }

  setOwnedDoors(ownedDoorIds) {
    for(const entry of this.entries) {
      const owned=ownedDoorIds.has(entry.door.doorId);
      if (entry.home) entry.entryRing.material.color.setHex(owned ? AVAILABLE_ACTION_COLOR : PROPERTY_PREVIEW_COLOR);
      if(owned && !entry.badge) {
        if(!this.ownedMaterial) {
          this.ownedMaterial=ownedHomeMaterial();
          this.ownedMaterial.map.colorSpace=THREE.SRGBColorSpace;
          this.ownedMaterial.map.generateMipmaps=false;
          this.ownedMaterial.map.minFilter=THREE.LinearFilter;
          this.ownedMaterial.map.magFilter=THREE.NearestFilter;
        }
        const badge=new THREE.Sprite(this.ownedMaterial);
        badge.name="OwnedHomeBadge";
        badge.scale.set(.66,.66,1);
        badge.position.y=1.18;
        entry.holder.add(badge);entry.badge=badge;
      } else if(!owned && entry.badge) {
        entry.holder.remove(entry.badge);entry.badge=null;
      }
    }
  }

  /** Only render markers near the player; icons follow the same door culling. */
  update(player, maxDist = 55, now = 0, { hideUnownedHomes = false, missionDoorId = null } = {}) {
    for (const entry of this.entries) {
      const d = Math.hypot(player.x - entry.door.x, player.z - entry.door.z);
      const randomUnownedHome = entry.home && !entry.badge && entry.door.doorId !== missionDoorId;
      entry.holder.visible = !(hideUnownedHomes && randomUnownedHome) &&
        matchesInteriorDoorHeight(entry.door,player.elevY) &&
        d < (entry.home ? Math.min(maxDist, 13) : maxDist);
      if (entry.holder.visible) {
        if (entry.badge) entry.badge.position.y = 1.18 + Math.sin(now * .0027) * .055;
        if (!entry.home || entry.badge) {
          const pulse = 1 + Math.sin(now * 0.0032) * 0.045;
          entry.entryRing.scale.set(pulse, pulse, 1);
          entry.entryRing.material.opacity = 0.78 + Math.sin(now * 0.0032) * 0.14;
        } else {
          entry.entryRing.scale.set(1, 1, 1);
          entry.entryRing.material.opacity = 0.9;
        }
      }
    }
  }

  setVisible(visible) {
    this.group.visible = visible;
  }
}

/**
 * One generic open-top dollhouse room, re-skinned per interior type.
 * Furniture footprints match interiorColliders() in shared/interiors.js.
 */
export class InteriorWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "InteriorRoom";
    this.group.visible = false;
    scene.add(this.group);
    this.type = null;
    this.localFridge = null;
    this.localTv = new Map();
    this.localSeat = new HomeSeatVisual();
    this.people = null;
    this.vehicles = [];
    this.time = 0;
    this.atmosphere = null;
    this._purpleBackdrop = null;
  }

  _getPurpleBackdrop() {
    if (!this._purpleBackdrop) this._purpleBackdrop = createDeepPurpleBackdrop();
    return this._purpleBackdrop;
  }

  show(type, cast = interiorCast(type), placement = {}) {
    this.type = type;
    this._build(type, placement);
    // Color/depth transparency stays intact. Only omit the glass/water
    // overlays from the normal-only pass (game camera enables layer 1).
    // Otherwise the opaque normal override outlines every transparent pane,
    // underwater ray and bubble as though it were a solid wall.
    if(type==="tidalWaveMall"&&!placement.previewBuilder){
      this.homeRoom?.group?.traverse(node=>{
        const material=node.material;
        if(material?.transparent && material.depthWrite===false)node.layers.set(1);
      });
    }
    const home = isHomeInterior(type);
    const landmark=isLandmarkInterior(type);
    const emissiveLift = type === "luckyTideCasino" || landmark ? .10 : type === "tikiBar" ? .13 : .38;
    if (!home) this.group.traverse((node) => {
      const m = node.material;
      // Instanced trim has a white base material and individual tint colors.
      if (m?.isMeshLambertMaterial && m.color && !node.isInstancedMesh) {
        m.emissive.copy(m.color).multiplyScalar(emissiveLift);
      }
    });
    this.atmosphere = placement.previewAtmosphere ?? (type==="tidalWaveMall"?getAeroAquariumAtmosphere():home ? HOME_ATMOSPHERE : landmark ? landmarkAtmosphere(interiorRoom(type)) : isServiceInterior(type) ? (type === "luckyTideCasino" ? CASINO_ATMOSPHERE : SERVICE_ATMOSPHERE) : type === "pelicanBank" ? BANK_ATMOSPHERE : type === "tikiBar"
      ? {
        background: this._getPurpleBackdrop(),
        sunIntensity: 0.36,
        sunColor: 0xb090cf,
        hemiIntensity: 0.0,
      }
      // The seafood shack keeps its daytime atmosphere.
      : isBarInterior(type) && type !== "fishBar" ? NIGHT_BAR_ATMOSPHERE : null);
    // Add people after finishing room materials. NPC materials are shared
    // with outdoor characters and must never be tinted or disposed here.
    this.time = 0;
    this.people = new InteriorPeople(this.group, cast, type, this.homeRoom?.casinoVisuals,this.homeRoom?.landmarkVisuals,placement.previewPlan);
    this.cashRain = isBarInterior(type) ? new CashRainFX(this.group) : null;
    this.group.visible = true;
    this.tick(0);
  }

  hide() {
    this.people?.stopServing();
    this.localFridge=null;
    this.localTv.clear();
    this.localSeat.clear();
    this.group.visible = false;
    this.type = null;
    this.atmosphere = null;
  }

  _clear() {
    this.localSeat.clear();
    this.localTv.clear();
    this.partition = null;
    this.cashRain?.dispose();
    this.cashRain = null;
    this.people?.dispose();
    this.signTag?.userData.dispose?.();
    this.signTag = null;
    this.floorMap?.dispose();
    this.floorMap = null;
    this.homeRoom?.dispose();
    this.homeRoom?.group?.removeFromParent();
    this.homeRoom = null;
    this.gatorRoom?.dispose();
    this.gatorRoom = null;
    this.bar?.dispose();
    this.bar = null;
    this.finish?.dispose();
    this.finish = null;
    for (const v of this.vehicles) v.dispose?.();
    this.vehicles = [];
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.traverse?.((node) => {
        if (node.isInstancedMesh) node.dispose();
        node.geometry?.dispose?.();
        if (node.material && !Array.isArray(node.material)) node.material.dispose?.();
      });
    }
    this.people = null;
  }

  _build(type, placement) {
    this._clear();
    const plan = BAR_LAYOUTS[type];
    if (isServiceInterior(type)) {
      this.homeRoom = placement.previewBuilder ? placement.previewBuilder(this.group) :
        type==="tidalWaveMall" ? buildAeroAquariumInterior(this.group,()=>true) :
        buildServiceInterior(interiorRoom(type), this.group);
    } else if (isHomeInterior(type)) {
      this.homeRoom = buildHomeInterior(interiorRoom(type), this.group);
      for (const pv of placement.parkedVehicles ?? []) {
        const model = buildCar(pv.carId, {
          forwardAxis: "z",
          color: pv.colorHex,
          decal: pv.appearanceDecal??installedAfterhoursDecal(pv.upgrades),
          wing: pv.appearanceWing??installedMoonlightWing(pv.carId,pv.upgrades),
          finish: installedPaintFinish(pv.upgrades),
        });
        batchVehicleBody(model);
        model.group.rotation.order = "YXZ";
        model.group.position.set(pv.x, 0.02, pv.z);
        model.group.rotation.y = pv.heading ?? 0;
        this.group.add(model.group);
        this.vehicles.push({
          netId: pv.netId,
          carId: pv.carId,
          spec: pv.spec??getVehicleSpec(pv.carId),
          x: pv.x,
          z: pv.z,
          heading: pv.heading ?? 0,
          group: model.group,
          dispose: model.dispose,
        });
      }
    } else if (type === "pelicanBank") {
      this.floorMap = buildPelicanBankInterior(interiorRoom(type), this.group).map;
    } else if (type === "gatorGals") {
      this.gatorRoom = buildGatorGalsInterior(interiorRoom(type), this.group);
      this.floorMap = this.gatorRoom.map;
    } else if (plan) {
      this.bar = buildBar(type, plan, this.group);
      this.floorMap = this.bar.map;
    } else {
      this._buildShop(type, placement);
    }
    const { exit } = placement.previewPlan??interiorRoom(type);
    const home = isHomeInterior(type);
    this.exitRing = ring(home ? .37 : isServiceInterior(type) ? Math.min(.72,exit.radius*.65) : EXIT_RING_RADIUS, AVAILABLE_ACTION_COLOR);
    this.exitRing.name = "InteriorExitRing";
    // The smaller home marker sits fully on the threshold's inside edge.
    // The interaction region remains centered on the actual door.
    this.exitRing.position.set(exit.x, 0.06, exit.z - (home ? .27 : isServiceInterior(type) ? .18 : 0));
    this.exitRing.visible = false;
    this.group.add(this.exitRing);
  }

  _buildShop(type, placement) {
    const room = type === "grocery" ? INTERIOR_ROOM : interiorRoom(type);
    const { width, depth, wallHeight, centerZ = 0, exit } = room;
    const hw = width / 2;
    const hd = depth / 2;
    const minZ = centerZ - hd;
    const maxZ = centerZ + hd;
    const skin = {
      grocery: { floor: 0xd8cfb8, wall: 0xf2e8ce, trim: 0x3f7a4e },
      diner: { floor: 0x9fb6bd, wall: 0xf6e3c8, trim: 0xc22e3e },
      ammuNation: { floor: 0x8a8f96, wall: 0xd8d3c3, trim: 0xa51f2a },
      donut: { floor: 0xf3e2d4, wall: 0xfdf3e7, trim: 0xe86a9a },
      barber: { floor: 0xb8b0a4, wall: 0xe8e2d4, trim: 0x2e4a5a },
      surf: { floor: 0xd9c9a3, wall: 0xe6f2f0, trim: 0x2e8a94 },
      bar: { floor: 0x6b4a34, wall: 0x4a3a30, trim: 0xffb02a },
    }[type] || { floor: 0xd8cfb8, wall: 0xf2e8ce, trim: 0x3f7a4e };

    const konbini = type === "grocery" && placement.presetKey === "sevenEleven";
    if (konbini) Object.assign(skin, {wall:0xfff8e5, trim:0x008359, tileColor:0x008359});
    else if (type === "grocery") skin.tileColor = placement.previewTileColor ?? groceryTileColor(placement.id, placement.seed);
    this.finish = new InteriorFinishes(type, skin);
    const floor = box(width + 0.6, 0.12, depth + 0.6, skin.floor, 0, -0.06, centerZ);
    floor.castShadow = false;
    this.group.add(floor);
    this.floorMap = interiorFloor(konbini ? "sevenEleven" : type, width, depth);
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ map: this.floorMap, emissiveMap: this.floorMap }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(0, 0.006, centerZ);
    surface.receiveShadow = true;
    this.group.add(surface);

    const t = 0.3;
    const walls = [
      type === "grocery" ? null : box(width + t * 2, wallHeight, t, skin.wall, 0, wallHeight / 2, minZ - t / 2),
      box(depth, wallHeight, t, skin.wall, -hw - t / 2, wallHeight / 2, centerZ),
      box(depth, wallHeight, t, skin.wall, hw + t / 2, wallHeight / 2, centerZ),
    ];
    walls.forEach((wall, i) => wall && this.group.add(this.finish.wall(wall, i > 0)));
    // Leave room for the exit ring at its widest pulse.
    const halfOpening = EXIT_RING_RADIUS + 0.15;
    for (const side of [-1, 1]) {
      const edge = exit.x + side * halfOpening;
      const span = hw + t - side * edge;
      const x = edge + side * span / 2;
      const z = maxZ + t / 2;
      this.group.add(this.finish.wall(box(span, 0.85, t, skin.wall, x, 0.425, z)));
      this.finish.part(span, 0.05, t + 0.02, 0x272239, x, 0.875, z);
    }
    // Trim band + back-wall sign panel with the shop name.
    const rear = type === "grocery" ? new THREE.Group() : this.group;
    if (type === "grocery") {
      this.partition = rear;
      this.group.add(rear);
      buildStockroom(this.group, rear, this.finish, box, {awning: !konbini});
    }
    if (konbini) {
      buildKonbini(this.group, rear, this.finish, box);
    } else {
      const wallAccent = skin.tileColor ?? skin.trim;
      rear.add(box(width, 0.32, 0.06, wallAccent, 0, wallHeight - 0.35, minZ + 0.04));
      const sign = box(4.6, 0.85, 0.08, wallAccent, 0, wallHeight - 0.95, minZ + 0.06);
      rear.add(sign);
      const tag = createNameTag(INTERIOR_TYPES[type]?.label || "Shop", { y: 0, color: "#ffffff" });
      tag.position.set(0, wallHeight - 0.73, minZ + 0.25);
      rear.add(tag);
      this.signTag = tag;

      if (type === "grocery") this._buildGrocery(skin);
      else if (type === "diner") this._buildDiner(skin);
      else if (type === "donut") this._buildDonut(skin);
      else if (type === "barber") this._buildBarber(skin);
      else if (type === "surf") this._buildSurf(skin);
      else if (type === "ammuNation") this._buildAmmu(skin);
      else if (type === "bar") this._buildBar(skin);
      else this._buildCounter(skin);
    }

    shadeInteriorFloor(this.floorMap, this.group.children, centerZ);
    this.finish.decorate(this.group, room);
    this.finish.build(this.group);
  }

  _buildCounter(skin) {
    const {z, depth, height, halfWidths} = SHOP_COUNTER;
    const halfW = halfWidths[this.type] ?? 3.2;
    const base = height - .09;
    this.group.add(this.finish.counter(box(halfW*2, base, depth, 0x8a5a3b, 0, base/2, z)));
    this.finish.part(halfW*2+.16, .05, depth+.16, skin.trim, 0, base-.02, z);
    this.group.add(box(halfW*2+.15, .09, depth+.15, this.type === "bar" ? 0x714044 : 0xf2e8ce, 0, height-.045, z));
    // Register and card reader sit on the finished top.
    this.group.add(box(.55, .45, .45, 0x2f3542, -halfW+.7, height+.225, z-.05));
    this.group.add(box(.4, .28, .06, 0x9fe8ff, -halfW+.7, height+.535, z+.1));
    this.finish.part(.32, .04, .22, 0x29253c, halfW-.6, height+.02, z+.2);
    this.finish.part(.22, .02, .12, 0x52ddd2, halfW-.6, height+.05, z+.2);
  }

  _buildGrocery(skin) {
    this._buildCounter(skin);
    stockGrocery(this.group, this.finish, box);
  }

  _buildDiner(skin) {
    this._buildCounter(skin);
    // Counter stools.
    for (const sx of [-2.4, -1.2, 0, 1.2, 2.4]) {
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.12, 14),
        new THREE.MeshLambertMaterial({ color: 0xc22e3e }),
      );
      seat.position.set(sx, 0.78, SHOP_COUNTER.stoolZ);
      seat.castShadow = true;
      this.group.add(seat);
      this.group.add(box(0.12, 0.72, 0.12, 0x9aa3ad, sx, 0.36, SHOP_COUNTER.stoolZ));
    }
    // Booths along both walls: bench pair + table.
    for (const sx of [-4.9, 4.9]) {
      for (const sz of [-1.2, 1.4]) {
        this.group.add(this.finish.cushion(box(1.9, 0.55, 0.55, 0xc22e3e, sx, 0.28, sz - 0.78), 0xc22e3e));
        this.group.add(this.finish.cushion(box(1.9, 1.0, 0.18, 0xa32433, sx, 0.5, sz - 1.0), 0xa32433));
        this.group.add(this.finish.cushion(box(1.9, 0.55, 0.55, 0xc22e3e, sx, 0.28, sz + 0.78), 0xc22e3e));
        this.group.add(this.finish.cushion(box(1.9, 1.0, 0.18, 0xa32433, sx, 0.5, sz + 1.0), 0xa32433));
        this.group.add(box(1.5, 0.08, 0.95, 0xf6f0e2, sx, 0.78, sz));
        this.group.add(box(0.14, 0.74, 0.14, 0x9aa3ad, sx, 0.37, sz));
        // Plates + mugs.
        for (const px of [-0.4, 0.4]) {
          const plate = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.16, 0.04, 12),
            new THREE.MeshLambertMaterial({ color: 0xffffff }),
          );
          plate.position.set(sx + px, 0.84, sz);
          this.group.add(plate);
        }
      }
    }
    // Cafe tables in the middle.
    for (const sx of [-2.4, 0, 2.4]) {
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.08, 16),
        new THREE.MeshLambertMaterial({ color: 0xf6f0e2 }),
      );
      top.position.set(sx, 0.8, 0.9);
      top.castShadow = true;
      this.group.add(top);
      this.group.add(box(0.14, 0.76, 0.14, 0x9aa3ad, sx, 0.38, 0.9));
      for (const cz of [0.05, 1.75]) {
        this.group.add(this.finish.cushion(box(0.5, 0.5, 0.5, 0x2e8a94, sx, 0.25, cz), 0x2e8a94));
        this.finish.part(.46,.043,.11,0x9aa3ad,sx,.223,cz+Math.sign(.9-cz)*.23);
      }
    }
    // Pendant lamps over the counter.
    for (const sx of [-2.2, 0, 2.2]) {
      this.group.add(box(0.05, 0.7, 0.05, 0x2f3542, sx, 2.9, -3.0));
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.4, 14, 1, true),
        new THREE.MeshLambertMaterial({ color: 0xc22e3e, side: THREE.DoubleSide }),
      );
      shade.position.set(sx, 2.45, -3.0);
      this.group.add(shade);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
      );
      bulb.position.set(sx, 2.32, -3.0);
      this.group.add(bulb);
      this.finish.lamp(this.group, bulb.position);
    }
    // Menu board on the back wall.
    const menu = box(3.4, 1.1, 0.07, 0x22303a, -2.6, 1.85, -4.42);
    this.group.add(this.finish.coat(menu, "menu", (rect, w, h) => {
      rect("#af6844", 0, 0, w, h);
      rect("#202439", 1, 1, w-2, h-2);
      for (let row = 0; row < 4; row++) {
        const y = 3 + row * 3;
        rect("#ff8a61", 3, y, 2, 2);
        rect("#ffeac3", 7, y, 10 + row % 3 * 4, 1);
        rect("#ffeac3", 27, y, 5 + row % 2 * 3, 1);
        rect("#ffca60", 43, y, 7, 1);
      }
    }));
  }

  _buildDonut(skin) {
    this._buildCounter(skin);
    // Glass display cases with rows of frosted donuts flanking the counter.
    const frosting = [0xef7fae, 0x8a5a34, 0xffffff, 0xf2c144, 0x7ee65a, 0xe85d52];
    for (const sx of [-4.9, 4.9]) {
      this.group.add(box(1.8, 1.0, 0.9, 0xf6e8d8, sx, 0.5, -3.4));
      this.group.add(this.finish.glass(box(1.7, 0.55, 0.8, 0xbfe3ee, sx, 1.28, -3.4)));
      for (let i = 0; i < 6; i++) {
        const donut = new THREE.Mesh(
          new THREE.TorusGeometry(0.13, 0.075, 8, 14),
          new THREE.MeshLambertMaterial({ color: frosting[i % frosting.length] }),
        );
        donut.rotation.x = Math.PI / 2;
        donut.position.set(sx - 0.55 + (i % 3) * 0.55, 1.12, -3.58 + Math.floor(i / 3) * 0.36);
        this.group.add(donut);
      }
    }
    // Giant donut on the back wall.
    const big = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.3, 10, 20),
      new THREE.MeshLambertMaterial({ color: 0xef7fae }),
    );
    big.position.set(-3.9, 1.85, -4.35);
    this.group.add(big);
    // Cafe tables with pink chairs + a donut plate each.
    for (const sx of [-2.4, 0, 2.4]) {
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.08, 16),
        new THREE.MeshLambertMaterial({ color: 0xffffff }),
      );
      top.position.set(sx, 0.8, 0.9);
      top.castShadow = true;
      this.group.add(top);
      this.group.add(box(0.14, 0.76, 0.14, 0x9aa3ad, sx, 0.38, 0.9));
      for (const cz of [0.05, 1.75]) {
        this.group.add(this.finish.cushion(box(0.5, 0.5, 0.5, 0xe86a9a, sx, 0.25, cz), 0xe86a9a));
        this.finish.part(.46,.043,.11,0x9aa3ad,sx,.223,cz+Math.sign(.9-cz)*.23);
      }
      const plateDonut = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.08, 8, 14),
        new THREE.MeshLambertMaterial({ color: 0xef7fae }),
      );
      plateDonut.rotation.x = Math.PI / 2;
      plateDonut.position.set(sx + 0.15, 0.88, 0.9);
      this.group.add(plateDonut);
    }
  }

  _buildBarber(skin) {
    this._buildCounter(skin);
    // Barber pole by the counter.
    const poleColors = [0xc22e3e, 0xffffff, 0x2e5a8a, 0xffffff];
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.24, 12),
        new THREE.MeshLambertMaterial({ color: poleColors[i % poleColors.length] }),
      );
      seg.position.set(3.1, 0.35 + i * 0.24, -3.4);
      this.group.add(seg);
    }
    // Row of barber chairs facing mirrors on the left wall... chairs face
    // the back-wall mirror strip instead, readable from the door.
    this.group.add(box(8.6, 1.15, 0.07, 0xbfe3ee, 0, 1.75, -4.42));
    for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
      this.group.add(this.finish.cushion(box(0.95, 0.18, 0.95, 0x7a2d3a, sx, 0.62, -0.6), 0x7a2d3a));
      this.group.add(this.finish.cushion(box(0.95, 0.66, 0.16, 0x7a2d3a, sx, 1.02, -0.12), 0x7a2d3a));
      this.group.add(box(0.16, 0.55, 0.16, 0x9aa3ad, sx, 0.28, -0.6));
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.46, 0.08, 14),
        new THREE.MeshLambertMaterial({ color: 0x2f3542 }),
      );
      base.position.set(sx, 0.04, -0.6);
      this.group.add(base);
      for (const ax of [-0.55, 0.55]) {
        this.group.add(box(0.12, 0.1, 0.8, 0x2f3542, sx + ax, 0.92, -0.6));
      }
    }
    // Waiting bench + magazine table.
    this.group.add(box(2.8, 0.16, 0.7, 0x8a5a3b, 0, 0.48, 2.2));
    this.group.add(box(2.8, 0.7, 0.14, 0x8a5a3b, 0, 0.85, 2.52));
    for (const lx of [-1.25, 1.25]) this.group.add(box(0.12, 0.48, 0.6, 0x2f3542, lx, 0.24, 2.2));
    this.group.add(box(0.7, 0.05, 0.5, 0xe85d52, -0.5, 0.59, 2.2));
    this.group.add(box(0.7, 0.05, 0.5, 0x4688d9, 0.45, 0.59, 2.2));
  }

  _buildSurf(skin) {
    this._buildCounter(skin);
    // Surfboard racks along both side walls.
    const boardColors = [0x2ec8c0, 0xf2c230, 0xf064a8, 0xe85d52, 0x4688d9, 0x54a852];
    for (const sx of [-4.9, 4.9]) {
      this.group.add(box(0.5, 0.14, 4.0, 0x8a5a34, sx, 0.35, 0.2));
      for (let i = 0; i < 5; i++) {
        const board = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 10, 8),
          new THREE.MeshLambertMaterial({ color: boardColors[(i + (sx > 0 ? 3 : 0)) % boardColors.length] }),
        );
        board.scale.set(0.16, 1.85, 0.52);
        board.position.set(sx, 1.05, -1.35 + i * 0.78);
        board.rotation.z = sx > 0 ? -0.14 : 0.14;
        board.castShadow = true;
        this.group.add(board);
      }
    }
    // Clothing racks mid-room with colorful shirts.
    for (const sx of [-2.2, 2.2]) {
      this.group.add(box(0.08, 0.08, 3.2, 0x9aa3ad, sx, 1.55, 0.6));
      for (const pz of [-0.85, 2.05]) this.group.add(box(0.08, 1.55, 0.08, 0x9aa3ad, sx, 0.78, pz));
      for (let i = 0; i < 6; i++) {
        this.group.add(box(0.5, 0.85, 0.14, boardColors[i % boardColors.length], sx, 1.05, -0.55 + i * 0.46));
      }
    }
    // Beach umbrella in the corner.
    const umb = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 0.4, 10),
      new THREE.MeshLambertMaterial({ color: 0x2ec8c0 }),
    );
    umb.position.set(-4.7, 2.0, 3.4);
    this.group.add(umb);
    this.group.add(box(0.06, 2.0, 0.06, 0xe8ebee, -4.7, 1.0, 3.4));
  }

  _buildAmmu(skin) {
    this._buildCounter(skin);
    // Gun wall behind the counter: pegboard + rifle silhouettes.
    this.group.add(box(7.6, 1.5, 0.08, 0x4a4238, 0, 1.8, -4.42));
    for (let i = 0; i < 6; i++) {
      const gx = -3.1 + i * 1.24;
      this.group.add(box(0.95, 0.14, 0.1, 0x22262e, gx, 2.05, -4.34));
      this.group.add(box(0.3, 0.3, 0.1, 0x6b4a2f, gx - 0.32, 1.88, -4.34));
      this.group.add(box(0.12, 0.34, 0.1, 0x22262e, gx + 0.18, 1.86, -4.34));
      this.group.add(box(0.55, 0.11, 0.1, 0x2f3542, gx, 1.5, -4.34));
    }
    // Glass display cases with pistols either side.
    for (const sx of [-4.4, 4.4]) {
      this.group.add(box(1.4, 0.95, 3.6, 0x3d4c66, sx, 0.48, 0.2));
      this.finish.part(1.28, .025, 3.48, 0xb8a68d, sx, .97, .2);
      this.group.add(this.finish.glass(box(1.3, 0.4, 3.5, 0xbfe3ee, sx, 1.15, 0.2)));
      for (let i = 0; i < 4; i++) {
        const z = -1.15 + i * 0.9;
        this.finish.part(.5, .1, .16, 0x22262e, sx, 1.04, z);
        this.finish.part(.14, .1, .23, 0x392a36, sx-.16, 1.04, z+.18);
        this.finish.part(.18, .025, .14, 0xffe7bd, sx+.4, 1, z+.12);
      }
    }
    // Body-armor vest on a stand mid-room.
    this.group.add(box(0.16, 1.0, 0.16, 0x2f3542, 0, 0.5, 1.6));
    this.group.add(box(0.85, 1.0, 0.42, 0x3a4a3a, 0, 1.35, 1.6));
    this.group.add(box(0.9, 0.28, 0.46, 0x2e3a2e, 0, 1.72, 1.6));
    // Ammo crate stacks by the door.
    for (const [cx, cz] of [[-3.6, 3.3], [3.6, 3.3]]) {
      this.group.add(box(1.0, 0.55, 0.8, 0x5a6b4a, cx, 0.28, cz));
      this.group.add(box(0.85, 0.5, 0.7, 0x4a5a3e, cx, 0.8, cz));
    }
  }

  _buildBar(skin) {
    this._buildCounter(skin);
    // Bottle shelves + neon-ish sign strip on the back wall.
    const bottleColors = [0x2e8a5a, 0xc22e3e, 0xf2c144, 0x4688d9, 0xe86a9a, 0x7ee65a];
    for (const sy of [1.75, 2.2]) {
      this.group.add(box(6.4, 0.07, 0.3, 0x3a2a1e, 0, sy, -4.3));
      for (let i = 0; i < 13; i++) {
        const b = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.08, 0.4, 8),
          new THREE.MeshLambertMaterial({ color: bottleColors[(i + (sy > 2 ? 2 : 0)) % bottleColors.length] }),
        );
        b.position.set(-2.9 + i * 0.48, sy + 0.24, -4.3);
        this.group.add(b);
        this.finish.part(.12, .12, .04, 0xffdda0, b.position.x, sy + .2, -4.23);
        this.finish.part(.08, .075, .08, 0xffba54, b.position.x, sy + .45, -4.3);
      }
    }
    // Counter stools.
    for (const sx of [-2.6, -1.3, 0, 1.3, 2.6]) {
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12),
        new THREE.MeshLambertMaterial({ color: 0x7a2d3a }),
      );
      seat.position.set(sx, 0.8, SHOP_COUNTER.stoolZ);
      this.group.add(seat);
      this.group.add(box(0.12, 0.76, 0.12, 0x2f3542, sx, 0.38, SHOP_COUNTER.stoolZ));
      this.finish.part(.45,.048,.31,0x8e8790,sx,.585,SHOP_COUNTER.stoolZ-.07);
    }
    // Snooker table mid-room (rotated 90 degrees, centered at z = 1.5) with balls.
    this.group.add(box(1.7, 0.22, 3.0, 0x1f6a4a, 0, 0.82, 1.5));
    this.group.add(box(1.9, 0.3, 3.2, 0x5e3a22, 0, 0.62, 1.5));
    for (const [lx, lz] of [[-0.7, 0.1], [0.7, 0.1], [-0.7, 2.9], [0.7, 2.9]]) {
      this.group.add(box(0.16, 0.55, 0.16, 0x3a2a1e, lx, 0.28, lz));
    }
    const ballColors = [0xffffff, 0xf2c144, 0xc22e3e, 0x22262e, 0x4688d9];
    ballColors.forEach((c, i) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshLambertMaterial({ color: c }));
      ball.position.set(-0.15 + (i % 2) * 0.3, 1.0, 0.6 + i * 0.42);
      this.group.add(ball);
    });
    // Raised rails and six recessed pockets.
    for (const side of [-1, 1]) {
      this.finish.part(1.9, .2, .12, 0x613342, 0, .88, 1.5 + side * 1.54);
      this.finish.part(.12, .2, 3.0, 0x613342, side * .89, .88, 1.5);
      for (const z of [0.05, 1.5, 2.95]) {
        this.finish.part(.2, .025, .2, 0x19172b, side * .82, .99, z);
      }
    }
    // Booths on side walls.
    for (const sx of [-4.9, 4.9]) {
      this.group.add(this.finish.cushion(box(1.6, 0.55, 3.2, 0x7a2d3a, sx, 0.28, 1.5), 0x7a2d3a));
      this.group.add(this.finish.cushion(box(0.2, 1.05, 3.2, 0x5e2230, sx + (sx < 0 ? -0.75 : 0.75), 0.55, 1.5), 0x5e2230));
      this.group.add(box(1.1, 0.08, 2.4, 0x8a6a44, sx + (sx < 0 ? 0.55 : -0.55), 0.78, 1.5));
    }
    // Hanging lamps over the snooker table.
    for (const sz of [0.4, 1.5, 2.6]) {
      this.group.add(box(0.04, 0.7, 0.04, 0x22262e, 0, 2.85, sz));
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.4, 0.38, 12, 1, true),
        new THREE.MeshLambertMaterial({ color: 0x1f6a4a, side: THREE.DoubleSide }),
      );
      shade.position.set(0, 2.42, sz);
      this.group.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
      bulb.position.set(0, 2.3, sz);
      this.group.add(bulb);
      this.finish.lamp(this.group, bulb.position);
    }
    // Jukebox on the front-left wall for NPCs to dance to.
    const animateJukebox = buildJukebox(this.group, -5.35, 5.0, Math.PI / 2, skin.trim);
    if (animateJukebox) this.bar = { animate: animateJukebox, dispose() {} };
  }

  makeItRain(player, multiplier = 1) {
    if (!this.group.visible || !this.cashRain || !isBarInterior(this.type)) return false;
    this.cashRain.trigger(player, multiplier);
    const radius = multiplier >= 10 ? 12.0 : multiplier >= 5 ? 9.5 : multiplier >= 2 ? 8.0 : 7.0;
    const duration = multiplier >= 10 ? 4.2 : multiplier >= 5 ? 3.8 : 3.2;
    const intensity = multiplier >= 10 ? 2.0 : multiplier >= 5 ? 1.6 : multiplier >= 2 ? 1.25 : 1.0;
    return this.people?.celebrateRain(player, radius, duration, intensity) ?? [];
  }

  tick(dt, player, azimuth = 0, speakerId = null, camera = null) {
    if (!this.group.visible) return;
    const hideUpper=this.homeRoom?.updateCutaway?.(azimuth,player,camera);
    this.homeRoom?.furnitureMotion?.tick(dt,this.people?.homeActivity??null,this.localFridge,this.localTv);
    if (this.partition && player) {
      const inside = player.z < STOCKROOM.partitionZ;
      this.partition.visible = !inside;
    }
    this.time += dt;
    this.homeRoom?.landmarkVisuals?.update(this.time);
    this.bar?.animate?.(this.time);
    if (this.exitRing && player) {
      const dx = player.x - this.exitRing.position.x;
      const dz = player.z - this.exitRing.position.z;
      this.exitRing.visible = dx * dx + dz * dz <= EXIT_RING_SHOW_DISTANCE ** 2;
      if (this.exitRing.visible) {
        const s = 1 + Math.sin(this.time * 3.2) * 0.06;
        this.exitRing.scale.set(s, s, 1);
      }
    }
    this.people?.tick(this.time,player,hideUpper,speakerId);
    this.homeRoom?.updateActorVisibility?.(this.people?.actors,player);
    this.homeRoom?.updateActorLighting?.(this.people?.actors);
    this.localSeat.tick(dt,player);
    this.cashRain?.tick(dt, player);
  }
}
