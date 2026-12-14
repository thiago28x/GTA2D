import * as THREE from "three";
import { INTERIOR_ROOM, INTERIOR_TYPES } from "../shared/interiors.js";
import { createNameTag } from "./nametag.js";
import { buildNpc } from "../npcs3d/builders.js";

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

    if (type === "grocery") this._buildGrocery(skin);
    else if (type === "diner") this._buildDiner(skin);
    else this._buildCounter(skin, 3.2);

    // Shopkeeper behind the counter, client-only idle animation.
    const preset = type === "diner" ? "diner_waitress" : type === "grocery" ? "pawn_clerk" : "mechanic_bob";
    const built = buildNpc(preset);
    built.group.position.set(0.9, 0.04, -4.05);
    built.group.rotation.y = 0; // faces +Z, toward the player
    this.group.add(built.group);
    this.shopkeeper = { built };
  }

  _buildCounter(skin, halfW) {
    this.group.add(box(halfW * 2, 1.05, 0.9, 0x8a5a3b, 0, 0.53, -3.4));
    this.group.add(box(halfW * 2 + 0.15, 0.09, 1.05, 0xf2e8ce, 0, 1.1, -3.4));
    // Register + counter props.
    this.group.add(box(0.55, 0.45, 0.45, 0x2f3542, -halfW + 0.7, 1.37, -3.45));
    this.group.add(box(0.4, 0.28, 0.06, 0x9fe8ff, -halfW + 0.7, 1.68, -3.3));
  }

  _buildGrocery(skin) {
    this._buildCounter(skin, 2.6);
    // Fridge/freezer banks flanking the counter.
    for (const sx of [-4.9, 4.9]) {
      this.group.add(box(1.8, 2.0, 0.9, 0xdfe9ec, sx, 1.0, -3.4));
      this.group.add(box(1.6, 1.5, 0.06, 0x9fd4e8, sx, 1.1, -2.93));
    }
    // Shelf rows with colorful product boxes.
    const productColors = [0xe85d52, 0xf2c144, 0x54a852, 0x4688d9, 0xe66ca4, 0xf28b50, 0x2eb8a6, 0x8e63c9];
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (const sx of [-4.4, -2.2, 2.2, 4.4]) {
      this.group.add(box(1.1, 1.7, 4.4, 0xb08954, sx, 0.85, 0.4));
      for (const level of [0.45, 0.95, 1.45]) {
        this.group.add(box(1.2, 0.07, 4.5, 0x8a5a3b, sx, level, 0.4));
        for (let i = 0; i < 7; i++) {
          if (rand() < 0.18) continue;
          const color = productColors[Math.floor(rand() * productColors.length)];
          const pz = -1.45 + i * 0.62;
          this.group.add(box(0.42, 0.38, 0.42, color, sx - 0.3, level + 0.23, pz));
          this.group.add(box(0.42, 0.38, 0.42, productColors[Math.floor(rand() * productColors.length)], sx + 0.3, level + 0.23, pz));
        }
      }
    }
    // Produce crates near the door.
    for (const [cx, color] of [[-3.4, 0xf28b50], [3.4, 0x54a852]]) {
      this.group.add(box(1.1, 0.55, 0.9, 0xa9743f, cx, 0.28, 3.3));
      for (let i = 0; i < 4; i++) {
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.17, 10, 8),
          new THREE.MeshLambertMaterial({ color }),
        );
        fruit.position.set(cx - 0.3 + (i % 2) * 0.6, 0.68, 3.15 + Math.floor(i / 2) * 0.35);
        fruit.castShadow = true;
        this.group.add(fruit);
      }
    }
  }

  _buildDiner(skin) {
    this._buildCounter(skin, 3.2);
    // Counter stools.
    for (const sx of [-2.4, -1.2, 0, 1.2, 2.4]) {
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.12, 14),
        new THREE.MeshLambertMaterial({ color: 0xc22e3e }),
      );
      seat.position.set(sx, 0.78, -2.55);
      seat.castShadow = true;
      this.group.add(seat);
      this.group.add(box(0.12, 0.72, 0.12, 0x9aa3ad, sx, 0.36, -2.55));
    }
    // Booths along both walls: bench pair + table.
    for (const sx of [-4.9, 4.9]) {
      for (const sz of [-1.2, 1.4]) {
        this.group.add(box(1.9, 0.55, 0.55, 0xc22e3e, sx, 0.28, sz - 0.78));
        this.group.add(box(1.9, 1.0, 0.18, 0xa32433, sx, 0.5, sz - 1.0));
        this.group.add(box(1.9, 0.55, 0.55, 0xc22e3e, sx, 0.28, sz + 0.78));
        this.group.add(box(1.9, 1.0, 0.18, 0xa32433, sx, 0.5, sz + 1.0));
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
        this.group.add(box(0.5, 0.5, 0.5, 0x2e8a94, sx, 0.25, cz));
      }
    }
    // Pendant lamps over the counter (visual only, sun does the lighting).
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
    }
    // Menu board on the back wall.
    this.group.add(box(3.4, 1.1, 0.07, 0x22303a, -2.6, 1.85, -4.42));
    for (let i = 0; i < 4; i++) {
      this.group.add(box(2.9, 0.09, 0.03, 0xf6e3c8, -2.6, 2.15 - i * 0.24, -4.37));
    }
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
