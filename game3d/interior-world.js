import * as THREE from "three";
import { INTERIOR_ROOM, INTERIOR_TYPES } from "../shared/interiors.js";
import { createNameTag } from "./nametag.js";

// Client-only interior rendering. Rooms are private pocket spaces around the
// origin; the outdoor world is hidden while inside (see main.js), so nothing
// here is networked or shared with other players.

const DOOR_COLOR = 0xffd166;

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

function ring(radius, color) {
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
  mesh.position.y = 0.06;
  return mesh;
}

/** Glowing door rings + labels at enterable shop doors (street side). */
export class DoorMarkers {
  constructor(scene, doors = []) {
    this.group = new THREE.Group();
    this.group.name = "InteriorDoors";
    this.entries = [];
    for (const door of doors) {
      const holder = new THREE.Group();
      holder.position.set(door.x, 0, door.z);
      holder.add(ring(1.15, DOOR_COLOR));
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.5, 3.2, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: DOOR_COLOR,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      beacon.position.y = 1.6;
      holder.add(beacon);
      const tag = createNameTag(door.label, { y: 2.6, color: "#ffd166" });
      holder.add(tag);
      this.group.add(holder);
      this.entries.push({ door, holder, tag });
    }
    scene.add(this.group);
  }

  /** Only render markers near the player; labels hide with distance. */
  update(player, maxDist = 55) {
    for (const entry of this.entries) {
      const d = Math.hypot(player.x - entry.door.x, player.z - entry.door.z);
      entry.holder.visible = d < maxDist;
    }
  }

  setVisible(visible) {
    this.group.visible = visible;
  }
}

/**
 * One generic open-top dollhouse room, re-skinned per interior type.
 * Phase 1 ships the empty shell; themed furniture/NPC land in phase 2.
 */
export class InteriorWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "InteriorRoom";
    this.group.visible = false;
    scene.add(this.group);
    this.type = null;
    this.shopkeeper = null;
    this.time = 0;
  }

  show(type) {
    this.type = type;
    this._build(type);
    this.group.visible = true;
  }

  hide() {
    this.group.visible = false;
    this.type = null;
  }

  _clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.traverse?.((node) => {
        node.geometry?.dispose?.();
        if (node.material && !Array.isArray(node.material)) node.material.dispose?.();
      });
    }
    this.shopkeeper?.built?.dispose?.();
    this.shopkeeper = null;
  }

  _build(type) {
    this._clear();
    const { width, depth, wallHeight } = INTERIOR_ROOM;
    const hw = width / 2;
    const hd = depth / 2;
    const skin = {
      grocery: { floor: 0xd8cfb8, wall: 0xf2e8ce, trim: 0x3f7a4e },
      diner: { floor: 0x9fb6bd, wall: 0xf6e3c8, trim: 0xc22e3e },
      ammuNation: { floor: 0x8a8f96, wall: 0xd8d3c3, trim: 0x3d4c66 },
    }[type] || { floor: 0xd8cfb8, wall: 0xf2e8ce, trim: 0x3f7a4e };

    const floor = box(width + 0.6, 0.12, depth + 0.6, skin.floor, 0, -0.06, 0);
    floor.castShadow = false;
    this.group.add(floor);
    // Checker-ish floor stripes so movement reads at a glance.
    for (let i = -2; i <= 2; i++) {
      const stripe = box(width, 0.02, 0.5, skin.trim, 0, 0.012, i * 1.8);
      stripe.castShadow = false;
      stripe.material.transparent = true;
      stripe.material.opacity = 0.18;
      this.group.add(stripe);
    }

    const t = 0.3;
    const walls = [
      box(width + t * 2, wallHeight, t, skin.wall, 0, wallHeight / 2, -hd - t / 2),
      box(width + t * 2, wallHeight, t, skin.wall, 0, wallHeight / 2, hd + t / 2),
      box(t, wallHeight, depth, skin.wall, -hw - t / 2, wallHeight / 2, 0),
      box(t, wallHeight, depth, skin.wall, hw + t / 2, wallHeight / 2, 0),
    ];
    for (const wall of walls) this.group.add(wall);
    // Trim band + back-wall sign panel with the shop name.
    this.group.add(box(width, 0.32, 0.06, skin.trim, 0, wallHeight - 0.35, -hd + 0.04));
    const sign = box(4.6, 0.85, 0.08, skin.trim, 0, wallHeight - 0.95, -hd + 0.06);
    this.group.add(sign);
    const tag = createNameTag(INTERIOR_TYPES[type]?.label || "Shop", { y: wallHeight - 0.95, color: "#ffffff" });
    tag.position.set(0, 0, -hd + 0.2);
    this.group.add(tag);
    this.signTag = tag;

    // Door slab on the front wall + exit ring in front of it.
    this.group.add(box(1.3, 2.3, 0.1, 0x6b4a2f, 0, 1.15, hd - 0.02));
    this.group.add(box(0.12, 0.12, 0.14, 0xffd166, 0.45, 1.05, hd - 0.1));
    const exitRing = ring(1.05, 0x5bf4ed);
    exitRing.position.set(INTERIOR_ROOM.exit.x, 0.06, INTERIOR_ROOM.exit.z);
    this.group.add(exitRing);
    this.exitRing = exitRing;
  }

  tick(dt) {
    if (!this.group.visible) return;
    this.time += dt;
    if (this.exitRing) {
      const s = 1 + Math.sin(this.time * 3.2) * 0.06;
      this.exitRing.scale.set(s, s, 1);
    }
    if (this.shopkeeper) {
      this.shopkeeper.built.setPose("idle", this.time * 1.4);
    }
  }
}
