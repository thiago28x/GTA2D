import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {installNpcPixelCanvas} from "../../scripts/test-fixtures/npc-pixel-canvas.mjs";
mock.module("three",()=>THREE);
const {buildNpc}=await import("../../npcs3d/builders.js");
const {NPC_PRESETS}=await import("../../npcs3d/presets.js");
const {createCachedSolidMaterial,getLimbMaterial,isImmutableNpcPaintMaterial}=await import("../../npcs3d/textures.js");
const {batchNpcBody}=await import("../../game3d/static-batches.js");
const {NpcAtlasCache}=await import("../../game3d/npc-atlas-cache.js");
const {NpcRenderer}=await import("../../game3d/npc-renderer.js");
function firstMat(group){let out;group.traverse(n=>{if(!out&&n.isMesh)out=n.material;});return out;}
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function compareGeometry(a,b){
  const aa=[],bb=[];a.traverse(n=>aa.push(n));b.traverse(n=>bb.push(n));
  assert.equal(aa.length,bb.length);
  for(let i=0;i<aa.length;i++){
    const x=aa[i],y=bb[i];assert.deepEqual([x.type,x.position.toArray(),x.quaternion.toArray(),x.scale.toArray()],[y.type,y.position.toArray(),y.quaternion.toArray(),y.scale.toArray()]);
    if(x.isMesh){
      assert.deepEqual(Object.keys(x.geometry.attributes),Object.keys(y.geometry.attributes));
      for(const k of Object.keys(x.geometry.attributes))assert.equal(bytes(x.geometry.attributes[k]).compare(bytes(y.geometry.attributes[k])),0);
      if(x.geometry.index)assert.equal(bytes(x.geometry.index).compare(bytes(y.geometry.index)),0);
    }
  }
}
test("actual preset atlas pixels, UVs and geometry identical with shared immutable texture only",()=>{
  const fixture=installNpcPixelCanvas(THREE),cache=new NpcAtlasCache(4);
  let hits=0,privateCount=0;
  try{
    for(const {id} of NPC_PRESETS){
      const a=buildNpc(id),b=buildNpc(id),c=buildNpc(id);
      const ra=batchNpcBody(a),rb=batchNpcBody(b,{atlasCache:cache}),rc=batchNpcBody(c,{atlasCache:cache});
      const ma=firstMat(a.group),mb=firstMat(b.group),mc=firstMat(c.group);
      assert.notEqual(ma,mb);assert.notEqual(mb,mc);
      assert.equal(ma.map.image.width,mb.map.image.width);assert.equal(ma.map.image.height,mb.map.image.height);
      assert.deepEqual(ma.map.image.pixels,mb.map.image.pixels);assert.deepEqual(mb.map.image.pixels,mc.map.image.pixels);
      compareGeometry(a.group,b.group);compareGeometry(b.group,c.group);
      if(mb.map===mc.map)hits++;else privateCount++;
      mb.opacity=.25;assert.equal(mc.opacity,1);assert.equal(ma.opacity,1);
      ra();rb();rc();a.dispose();b.dispose();c.dispose();
      assert.ok(cache.idle.size<=4);
    }
    assert.ok(hits>20);
    cache.clearIdle();assert.equal(cache.entries.size,0);
    console.log({hits,privateCount,foreignImages:fixture.stats.foreignImages});
  }finally{cache.clearIdle();fixture.restore();}
});
test("leases, order, bounded eviction, source mutation fallback and independent renderer contexts",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try{
    const c=new NpcAtlasCache(1),other=new NpcAtlasCache(1);
    const a=createCachedSolidMaterial("#102938"),b=createCachedSolidMaterial("#abc123"),d=createCachedSolidMaterial("#456789");
    const tiles=(...mats)=>new Map(mats.map((m,x)=>[m,{x,w:1,h:1}]));
    assert.equal(isImmutableNpcPaintMaterial(a),true);
    const x=c.acquire(tiles(a,b),2,1),y=c.acquire(tiles(a,b),2,1),z=c.acquire(tiles(b,a),2,1),u=other.acquire(tiles(a,b),2,1);
    assert.equal(x.texture,y.texture);assert.notEqual(x.texture,z.texture);assert.notEqual(x.texture,u.texture);
    assert.notDeepEqual(x.texture.image.pixels,z.texture.image.pixels);
    let disposed=0;x.texture.addEventListener("dispose",()=>disposed++);
    x.release();x.release();c.clearIdle();assert.equal(disposed,0);
    y.release();assert.equal(disposed,0);assert.equal(c.idle.size,1);
    z.release();assert.equal(disposed,1);assert.equal(c.idle.size,1);
    const orig=d.color.clone();d.color.setHex(0x112233);
    assert.equal(isImmutableNpcPaintMaterial(d),false);
    const v=c.acquire(tiles(d),1,1),w=c.acquire(tiles(d),1,1);assert.notEqual(v.texture,w.texture);
    v.release();w.release();d.color.copy(orig);
    const limb=getLimbMaterial("#938201"),tile=new Map([[limb,{x:0,w:6,h:8}]]);
    assert.equal(isImmutableNpcPaintMaterial(limb),true);
    const j=c.acquire(tile,6,8);
    limb.map.needsUpdate=true;
    assert.equal(isImmutableNpcPaintMaterial(limb),false);
    const k=c.acquire(tile,6,8),l=c.acquire(tile,6,8);
    assert.notEqual(j.texture,k.texture);assert.notEqual(k.texture,l.texture);
    j.release();k.release();l.release();u.release();c.clearIdle();other.clearIdle();
    assert.equal(c.entries.size,0);assert.equal(other.entries.size,0);
  }finally{fixture.restore();}
});
test("ordinary NPC interest churn reuses atlas but companion/named actor stays private; renderer clear releases all",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try{
    const r=new NpcRenderer(new THREE.Scene(),null,{reuseNpcAtlases:true});
    const npc=(id,extra={})=>({id,presetId:"jason_coastal",x:0,z:0,heading:0,pose:"idle",animPhase:0,floorY:0,...extra});
    const a=npc("a"),b=npc("b"),c=npc("c",{companionId:"private"}),named=npc("named",{npcId:"named-test",name:"Named"});
    r.sync([a,b,c,named],[],1);
    const mat=id=>firstMat(r.entries.get(id).built.group),shared=mat("a").map;
    assert.equal(mat("b").map,shared);assert.notEqual(mat("a"),mat("b"));
    assert.notEqual(mat("c").map,shared);assert.notEqual(mat("named").map,shared);
    assert.notEqual(mat("c").map,mat("named").map);
    let disposed=0;shared.addEventListener("dispose",()=>disposed++);
    r.sync([],[],2);assert.equal(disposed,0);
    r.sync([npc("new")],[],3);assert.equal(mat("new").map,shared);
    r.clear();assert.equal(disposed,1);assert.equal(r.atlasCache.entries.size,0);
  }finally{fixture.restore();}
});

test("automatic cache only starts with a large cohort, then remains bounded across smaller windows",()=>{
  const fixture=installNpcPixelCanvas(THREE,{raster:false});
  try{
    const r=new NpcRenderer(new THREE.Scene());
    const npc=id=>({id,presetId:"jason_coastal",x:0,z:0,heading:0,pose:"idle",animPhase:0,floorY:0});
    r.sync([npc("a"),npc("b")],[],1);assert.equal(r.atlasCache,null);
    assert.notEqual(firstMat(r.entries.get("a").built.group).map,firstMat(r.entries.get("b").built.group).map);
    r.sync(Array.from({length:128},(_,i)=>npc("large-"+i)),[],2);assert.ok(r.atlasCache);
    assert.equal(new Set([...r.entries.values()].map(e=>firstMat(e.built.group).map)).size,1);
    r.sync([npc("small-again")],[],3);assert.ok(r.atlasCache);assert.equal(r.atlasCache.entries.size,1);
    r.clear();assert.equal(r.atlasCache.entries.size,0);
  }finally{fixture.restore();}
});

test("beach colors vary across visitors and survive snapshot IDs and rig rebuilds", () => {
  const fixture = installNpcPixelCanvas(THREE);
  const renderer = new NpcRenderer(new THREE.Scene(), null, {reuseNpcAtlases:true});
  try {
    const visitors = Array.from({length:16}, (_, i) => ({
      id:"npc_"+i, presetId:"mango_cabana", x:i, z:0, heading:0, pose:"idle", animPhase:0, floorY:0,
    }));
    const look = id => renderer.entries.get(id).built.config;
    renderer.sync(visitors, [], 1);
    const colors = visitors.map(n => look(n.id));
    for (const field of ["skin","hairColor","hatColor","topColor","bottomColor"]) {
      assert.ok(new Set(colors.map(c => c[field])).size > 1, field);
    }
    renderer.sync([], [], 2);
    const remote = visitors.map(n => ({...n, id:"town_"+n.id}));
    renderer.sync(remote, [], 3);
    remote.forEach((n,i) => assert.deepEqual(look(n.id), colors[i]));
  } finally {
    renderer.clear();
    fixture.restore();
  }
});
