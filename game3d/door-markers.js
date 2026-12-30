import * as THREE from "three";
import { isHomeInterior, matchesInteriorDoorHeight } from "../shared/interiors.js";
import { AVAILABLE_ACTION_COLOR } from "./interaction-colors.js";

const PROPERTY_PREVIEW_COLOR = 0xffd166;

export function createInteriorRing(radius, color, y = 0.06) {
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
      const entryRing = createInteriorRing(raised ? .53 : home ? .65 : 1.15,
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
