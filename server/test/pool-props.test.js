import { expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { POOL_PROPS, poolPropCollider } from "../../shared/pool-props.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";

const row = (prop, extra = {}) => ({
  id: prop.id, source: "added", category: "prop", assetType: prop.type,
  pos: [13,0,7], rotY: Math.PI/2, scale: 1.15, ...extra,
});
test("the pool collection spans a small splash pool through large resort and lap pools", () => {
  expect(new Set(POOL_PROPS.map(p => p.type)).size).toBe(5);
  expect(POOL_PROPS.map(p => p.w)).toEqual([2.18,5.6,7.6,15.4,15.2]);
  expect(POOL_PROPS.map(p => p.type)).toContain("prop:pool-resort");
});
test("the large raised pool has a scaled, rotated physical shell", () => {
  const pool=POOL_PROPS[1], entry=row(pool);
  const c=poolPropCollider(entry);
  expect(c.halfW).toBeCloseTo(pool.d*entry.scale/2);
  expect(c.halfD).toBeCloseTo(pool.w*entry.scale/2);
  expect(canMoveTo(13,7,[c],.25,0)).toBe(false);
  expect(canMoveTo(16,7,[c],.25,0)).toBe(true);
  expect(poolPropCollider({...entry, scale:0})).toBeNull();
  expect(poolPropCollider({...entry, deleted:true})).toBeNull();
});
test("a saved frame pool is solid but the decorative swimming surfaces do not add hidden colliders", () => {
  const objects=POOL_PROPS.map((p,i)=>row(p,{pos:[-30+i*25,0,22]}));
  const layout=buildIslandStaticLayout({map:{regionId:"vice-key-1",objects}});
  for(const { id } of objects) expect(layout.colliders.filter(c=>c.ownerId===id).length).toBe(id==="poolFrame"?1:0);
});
