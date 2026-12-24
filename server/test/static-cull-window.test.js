import { expect, test } from "bun:test";
import { DrawDistanceManager } from "../../game3d/culling.js";

function fixture(seed = 83, count = 500) {
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const tiers = ["building", "grass", "wire", "tree", "pole", "fence", "pier", "unknown"];
  const changes = [];
  const entries = Array.from({length: count}, (_, index) => {
    const x = next() * 1040 - 520, z = next() * 800 - 400;
    const detailNear = { visible: true, userData: { trailerCloseDetail: true } };
    const entry = { x, z, tier: tiers[index % tiers.length],
      obj: { parent: {}, visible: true, children: [detailNear], userData: {} },
      setFoliageVisibility: visible => changes.push([index, visible]),
    };
    if (index % 7 === 0) Object.assign(entry, { x1:x - 18, z1:z + 4, x2:x + 30, z2:z - 10 });
    if (index % 9 === 0) Object.assign(entry, { lodNear:{visible:true}, lodFar:{visible:false} });
    if (index % 5 === 0) {
      const caster = { isMesh:true, castShadow:true };
      Object.assign(entry, { caster, buildingDetail:{visible:true,traverse:fn=>fn(caster)},
        buildingBounds:{minX:x-18,maxX:x+5,minZ:z-10,maxZ:z+9},
        hideBuildingDetail:index % 10 === 0, limitBuildingShadows:true,
      });
    }
    return entry;
  });
  return { entries, changes,
    flags: () => entries.map(({obj,lodNear,lodFar,buildingDetail,caster}) =>
      [obj.visible,obj.children[0].visible,lodNear?.visible,lodFar?.visible,buildingDetail?.visible,caster?.castShadow]),
  };
}

test("scenery window preserves exact culling, LOD, shadow, and callback order through moves and zoom changes", () => {
  const plain = fixture(), optimized = fixture();
  const original = new DrawDistanceManager(), windowed = new DrawDistanceManager(2,{ staticWindowMeters:8 });
  original.addMany(plain.entries);
  windowed.addMany(optimized.entries);
  let totalScannedCandidates = 0;
  for (const [x,z,options] of [
    ...Array.from({length:240},(_,i)=>[i * .68 - 80, Math.sin(i / 30) * 80, {}]),
    [1200,1200,{}], [1000,1200,{}], [0,0,{isOverview:true}], [250,-200,{isOverview:true}], [0,0,{}],
    ...Array.from({length:24},(_,i)=>[i * .25, i * .3, {level:Math.floor(i/5)}]),
    [NaN,0,{}], [2,2,{}], [2,2,{}],
  ]) {
    if (options.level != null && original.limit.id !== options.level) {
      original.setLevel(options.level);
      windowed.setLevel(options.level);
    }
    original.update(x,z,options);
    windowed.update(x,z,options);
    expect(optimized.flags()).toEqual(plain.flags());
    expect(optimized.changes.splice(0)).toEqual(plain.changes.splice(0));
    totalScannedCandidates += windowed._staticWindowEntries.length;
  }
  expect(totalScannedCandidates).toBeLessThan(plain.entries.length * 100);
});

test("boundary, batched insertion and explicitly invalidated object placement retain exact visibility", () => {
  const manager = new DrawDistanceManager(0,{ staticWindowMeters:8 });
  const initial = fixture(1,3).entries;
  Object.assign(initial[0],{x1:73,z1:0,x2:73,z2:0,tier:"building"});
  Object.assign(initial[1],{x:74,z:0,tier:"building"});
  Object.assign(initial[2],{x:200,z:2,tier:"building"});
  const options = { vehicles: [ { x:100, z:0, group:{visible:true} } ] };
  manager.addMany(initial);
  manager.update(0,0,options);
  expect(initial.map(e=>e.obj.visible)).toEqual([false,false,false]);
  manager.update(8,0,options);
  expect(initial.map(e=>e.obj.visible)).toEqual([true,false,false]);
  expect(options.vehicles[0].group.visible).toBe(false);
  options.vehicles[0].x = 12;
  manager.update(8,0,options);
  expect(options.vehicles[0].group.visible).toBe(true);
  // Stable gameplay scenery does not move. An editor-like external change
  // to registered coordinates must explicitly invalidate the static window.
  manager.entries[2].x = 6;
  manager.invalidateStaticWindow();
  manager.update(8,0,options);
  expect(initial[2].obj.visible).toBe(true);

  const added = fixture(2,1).entries[0];
  Object.assign(added,{x1:200,z1:200,x2:220,z2:200});
  manager.add(added);
  manager.update(8,0,options);
  expect(added.obj.visible).toBe(false);
});
