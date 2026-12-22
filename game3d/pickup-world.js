import * as THREE from "three";
import { PICKUP_CLAIM_RADIUS, PICKUP_TYPES, POLICE_SIDEARM_DROP } from "../shared/pickups.js";
import { surfaceHeight } from "../shared/island-math.js";

// Client side of event-driven pickups: render nearby icons, detect proximity
// locally, claim once. The server validates and replies with respawnAt;
// until then (or a taken notice) the icon stays hidden locally.

function mat(color) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.emissive.setHex(color).multiplyScalar(0.45);
  return m;
}

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function buildIcon(type) {
  const group = new THREE.Group();
  if (type === "health") {
    group.add(box(0.72, 0.72, 0.72, 0xf6f0e2));
    group.add(box(0.52, 0.18, 0.76, 0xe03c3c));
    group.add(box(0.18, 0.52, 0.76, 0xe03c3c));
  } else if (type === "armor") {
    group.add(box(0.66, 0.8, 0.22, 0x2f5f9e));
    group.add(box(0.5, 0.62, 0.26, 0x4da3ff));
    group.add(box(0.16, 0.4, 0.3, 0xd6ecff));
  } else if (type === "ammo") {
    group.add(box(0.78, 0.5, 0.55, 0x5c6e46));
    group.add(box(0.84, 0.12, 0.61, 0x43523a, 0, 0.3, 0));
    for (const bx of [-0.22, 0, 0.22]) {
      const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8), mat(0xf2c144));
      bullet.position.set(bx, 0.52, 0);
      bullet.castShadow = true;
      group.add(bullet);
    }
  } else if (type === "weapon") {
    // Stylized 9mm pistol pickup (uses unique materials so dispose() is safe).
    const grip = box(0.14, 0.38, 0.2, 0x1d222a, 0, -0.14, -0.22);
    grip.rotation.x = -0.22;
    group.add(grip);
    group.add(box(0.08, 0.1, 0.2, 0x2a313c, 0, 0.0, 0.02));
    group.add(box(0.16, 0.12, 0.68, 0x4b5563, 0, 0.1, 0.12));
    group.add(box(0.17, 0.16, 0.74, 0x2b323d, 0, 0.21, 0.14));
    group.add(box(0.18, 0.06, 0.18, 0xc5cdd8, 0, 0.23, 0.12));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8), mat(0xdce5f0));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.21, 0.56);
    barrel.castShadow = true;
    group.add(barrel);
    group.add(box(0.05, 0.06, 0.06, 0xf2c144, 0, 0.31, 0.44));
    group.add(box(0.12, 0.05, 0.06, 0x2b323d, 0, 0.31, -0.18));
  } else if (type === "money") {
    group.add(box(0.8, 0.22, 0.5, 0x2e7d4f));
    group.add(box(0.84, 0.1, 0.54, 0x54d17a, 0, 0.14, 0));
    group.add(box(0.2, 0.3, 0.56, 0xf2c144));
  } else if (type === "flamingo") {
    // Golden flamingo collectible: body, S-neck, head, beak, one leg.
    const gold = 0xf2b33d;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), mat(gold));
    body.scale.set(1.25, 0.85, 0.8);
    body.castShadow = true;
    group.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.75, 8), mat(gold));
    neck.position.set(0.48, 0.42, 0);
    neck.rotation.z = -0.35;
    neck.castShadow = true;
    group.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), mat(gold));
    head.position.set(0.66, 0.82, 0);
    head.castShadow = true;
    group.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 8), mat(0x2f3542));
    beak.position.set(0.88, 0.76, 0);
    beak.rotation.z = -Math.PI / 2.4;
    group.add(beak);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6), mat(gold));
    leg.position.set(0, -0.72, 0);
    group.add(leg);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 8), mat(0xd98e2b));
    tail.position.set(-0.55, 0.18, 0);
    tail.rotation.z = Math.PI / 2.4;
    group.add(tail);
  }
  return group;
}

export class PickupWorld {
  constructor(scene, pickups = [], map = null) {
    this.map = map;
    this.group = new THREE.Group();
    this.group.name = "Pickups";
    this.entries = new Map();
    for (const pickup of pickups) this._add(pickup);
    scene.add(this.group);
    this.time = 0;
  }

  _add(pickup) {
    const holder = new THREE.Group();
    const y = pickup.type === POLICE_SIDEARM_DROP.type ? surfaceHeight(pickup.x, pickup.z, this.map) : 0;
    holder.position.set(pickup.x, y, pickup.z);
    const color = pickup.type === POLICE_SIDEARM_DROP.type ? POLICE_SIDEARM_DROP.color :
      pickup.type === "flamingo" ? 0xf2b33d : PICKUP_TYPES[pickup.type]?.color ?? 0xffffff;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    holder.add(ring);
    const icon = buildIcon(pickup.type === POLICE_SIDEARM_DROP.type ? "weapon" : pickup.type);
    icon.position.y = pickup.type === "flamingo" ? 1.15 : 0.85;
    holder.add(icon);
    holder.visible = false;
    this.group.add(holder);
    this.entries.set(pickup.id, {
      pickup,
      holder,
      icon,
      hiddenUntil: 0,
      lastClaimAt: 0,
      collected: false,
    });
  }

  addCollectibles(collectibles = [], collectedIds = new Set()) {
    for (const item of collectibles) {
      this._add({ ...item, type: "flamingo" });
      if (collectedIds.has(item.id)) this.entries.get(item.id).collected = true;
    }
  }

  syncPoliceDrops(rows) {
    const visible = new Set();
    for (const [id, x, z] of rows) {
      visible.add(id);
      if (!this.entries.has(id)) this._add({ id, x, z, type: POLICE_SIDEARM_DROP.type });
    }
    for (const [id, entry] of this.entries) {
      if (entry.pickup.type !== POLICE_SIDEARM_DROP.type || visible.has(id)) continue;
      this.group.remove(entry.holder);
      entry.holder.traverse((mesh) => {
        mesh.geometry?.dispose();
        mesh.material?.dispose();
      });
      this.entries.delete(id);
    }
  }

  markCollected(id) {
    const entry = this.entries.get(id);
    if (entry) entry.collected = true;
  }

  /** Server said taken/respawning: hide until respawnAt (epoch ms). */
  markTaken(id, respawnAt) {
    const entry = this.entries.get(id);
    if (entry && respawnAt) entry.hiddenUntil = respawnAt;
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  /**
   * Render nearby pickups and fire onClaim(pickup) when the player walks
   * into one. Claim attempts are throttled per pickup so a rejected claim
   * (full hp etc.) doesn't spam the server.
   */
  update(dt, player, onClaim, { canClaim = true } = {}) {
    this.time += dt;
    const now = Date.now();
    for (const entry of this.entries.values()) {
      if (entry.collected || entry.hiddenUntil > now) {
        entry.holder.visible = false;
        continue;
      }
      const d = Math.hypot(player.x - entry.pickup.x, player.z - entry.pickup.z);
      entry.holder.visible = d < 60;
      if (!entry.holder.visible) continue;
      entry.icon.rotation.y = this.time * 2.2;
      entry.icon.position.y =
        (entry.pickup.type === "flamingo" ? 1.15 : 0.85) + Math.sin(this.time * 3 + entry.pickup.x) * 0.09;
      if (canClaim && d <= PICKUP_CLAIM_RADIUS && now - entry.lastClaimAt > 1200) {
        entry.lastClaimAt = now;
        onClaim(entry.pickup);
      }
    }
  }
}
