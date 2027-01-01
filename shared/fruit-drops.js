// Shared room-local fruit drops. The ID is unique for the lifetime of a crop
// release, and the inventory ledger uses it as its idempotency key.
export const FRUIT_PICKUP_RADIUS = 4;
export const FRUIT_PICKUP_LIMIT = 10;
export const FRUIT_DROP_TTL_MS = 22_000;
export const FRUIT_READY_MS = 1_100;

export function createFruitDrops({canLand=()=>true}={}) {
  const drops = new Map();
  function prune(now) {
    for (const [id, drop] of drops) if (drop.expiresAt <= now && !drop.pending) drops.delete(id);
  }
  function wire(drop, now) {
    return { id: drop.id, itemId: drop.itemId, x: drop.x, z: drop.z,
      readyInMs: Math.max(0, drop.readyAt - now), ttlMs: Math.max(0, drop.expiresAt - now) };
  }
  return {
    release(tree, count, now, remaining) {
      prune(now);
      const result = [];
      for (let i = 0; i < count; i++) {
        const base = (remaining + i) * Math.PI / 3 + 0.16;
        let point=null;
        // Preserve the normal scattering arc; if there is a road/shore next
        // to this tree, rotate the landing around to a dry safe side.
        for(const radius of [1.15+(i%2)*.35,1.8,.7,2.4]){
          for(let j=0;j<12;j++){
            const angle=base+j*Math.PI/6;
            const x=tree.x+Math.cos(angle)*radius,z=tree.z+Math.sin(angle)*radius;
            if(canLand(x,z)&&!result.some(p=>Math.hypot(p.x-x,p.z-z)<.22)){point={x,z};break;}
          }
          if(point)break;
        }
        if(!point)continue;
        const drop = { id: "fruit:" + crypto.randomUUID(), itemId: tree.fruit,
          ...point,
          readyAt: now + FRUIT_READY_MS, expiresAt: now + FRUIT_DROP_TTL_MS, pending: false };
        drops.set(drop.id, drop);
        result.push(wire(drop, now));
      }
      return result;
    },
    snapshot(now) {
      prune(now);
      return [...drops.values()].filter(drop => drop.expiresAt > now).map(drop => wire(drop, now));
    },
    reserve(id, player, now) {
      prune(now);
      const drop = drops.get(id);
      if (!drop || drop.pending || drop.expiresAt <= now) return null;
      if (now < drop.readyAt || !(Math.hypot(player.x-drop.x,player.z-drop.z) <= FRUIT_PICKUP_RADIUS + .35)) return null;
      drop.pending = true;
      return drop;
    },
    reserveGroup(id, player, now) {
      const first = this.reserve(id,player,now);
      if (!first) return [];
      const nearby = [];
      for (const drop of drops.values()) {
        if (drop.pending || drop.itemId !== first.itemId || drop.readyAt > now) continue;
        const distance = Math.hypot(player.x-drop.x,player.z-drop.z);
        if (distance <= FRUIT_PICKUP_RADIUS) nearby.push({drop,distance});
      }
      nearby.sort((a,b)=>a.distance-b.distance);
      const group = [first];
      for (const {drop} of nearby) {
        if (group.length >= FRUIT_PICKUP_LIMIT) break;
        drop.pending = true;
        group.push(drop);
      }
      return group;
    },
    finish(drop, ok) {
      if (ok) drops.delete(drop.id);
      else drop.pending = false;
    },
  };
}