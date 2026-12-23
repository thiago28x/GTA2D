// Compare exact original committed string-key indexes against current shared-key implementation.
import assert from "node:assert/strict";
const root=import.meta.dir+"/..";
const load=path=>import(root+"/"+path);
const baseline=async path=>{
  const out=Bun.spawnSync(["git","-C",root,"show","0d051207dc7614f92b550a7fb7b45eb48d979c64:"+path]);
  if(out.exitCode!==0)throw Error(out.stderr.toString());
  return import("data:text/javascript;base64,"+Buffer.from(out.stdout).toString("base64"));
};
const [oldColl,newColl,oldRoad,newRoad,{loadRegionMap},{buildIslandStaticLayout},{bridgeProfiles}]=await Promise.all([
  baseline("shared/static-collider-index.js"),load("shared/static-collider-index.js"),
  baseline("shared/road-height-index.js"),load("shared/road-height-index.js"),
  load("server/world/map-loader.js"),load("shared/island-layout.js"),load("shared/island-math.js")
]);
const prng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
function compare(label,a,b,points){
  for(let i=0;i<10000;i++){
    const [x,z]=points[i];assert.deepEqual(a(x,z),b(x,z));
  }
  const sum = (fn,repeat=1)=>{
    let result=0;
    const start=performance.now();
    for(let r=0;r<repeat;r++)for(const [x,z] of points){
      const v=fn(x,z);result+=Array.isArray(v)?v.length:v;
    }
    return {ms:performance.now()-start,result};
  };
  sum(a);sum(b);
  const old=[],newer=[];
  for(let i=0;i<7;i++){
    let x,y;if(i%2){y=sum(b,2);x=sum(a,2);}else{x=sum(a,2);y=sum(b,2);}
    assert.equal(x.result,y.result);old.push(x.ms);newer.push(y.ms);
  }
  console.log(JSON.stringify({label,queries:points.length*2,oldMs:med(old),newMs:med(newer)}));
}
for(const id of ["vice-key-1","rust-harbor-3"]){
  const map=structuredClone(loadRegionMap(id,{strict:true})),layout=buildIslandStaticLayout({map});
  const C=layout.colliders,N=bridgeProfiles(map);
  oldColl.registerStaticColliders(C);newColl.registerStaticColliders(C);
  const oldIdx=oldRoad.createRoadSpanIndex(N.spans),newIdx=newRoad.createRoadSpanIndex(N.spans);
  const rng=prng(12345),points=Array.from({length:50000},(_,i)=>{
    const p=i%2?C[Math.floor(rng()*C.length)]:N.spans[Math.floor(rng()*N.spans.length)];
    return [p.x+(rng()-.5)*40,p.z+(rng()-.5)*40];
  });
  compare(id+" collider candidates",(x,z)=>oldColl.staticColliderCandidates(C,x,z,.42),(x,z)=>newColl.staticColliderCandidates(C,x,z,.42),points);
  compare(id+" road height",(x,z)=>oldRoad.sampleRoadHeight(x,z,N,oldIdx),(x,z)=>newRoad.sampleRoadHeight(x,z,N,newIdx),points);
}
