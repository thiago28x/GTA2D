// No WebGL or browser: verify the shared mesh poses and actual avatar
// managers that run outside the companion system.
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);}});
function element(){
  return {style:{},children:[],width:1,height:1,appendChild(node){this.children.push(node);node.parent=this;},
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);},
    getContext(){return {fillRect(){},drawImage(){},clearRect(){}};}};
}
globalThis.document={body:element(),createElement:element};
const [THREE,{buildNpc},{NPC_BODY_TYPES},{applyNpcEmote,NPC_EMOTES},{UserPlayer},
  {renderEjection},{createEjection},{NpcRenderer},{RemotePlayersManager},{PLAYER_MODE},
  {highFiveFrame}]=await Promise.all([
  import(threeUrl),import("../npcs3d/builders.js"),import("../npcs3d/archetypes.js"),import("../npcs3d/emotes.js"),
  import("../game3d/player.js"),import("../game3d/ejection.js"),import("../shared/ejection.js"),
  import("../game3d/npc-renderer.js"),import("../game3d/remote-players.js"),import("../shared/protocol.js"),
  import("../game3d/paired-social-pose.js"),
]);

const standard=[
  "idle","walk","run","dodge","beckon","reject","panic","downed","eject","eject_getup",
  "water_panic","swim","swim_idle","sit_jetski","sit_jetski_idle","sit_quad","sit_quad_idle",
  "sit_scooter","sit_scooter_idle","sit_bicycle","sit_bicycle_idle","sit_motorcycle",
  "sit_motorcycle_idle","sit_sportbike","sit_sportbike_idle","sit_speedboat","sit_speedboat_idle",
];
const clips=[
  {aimActive:true,recoil:.28}, {aimActive:false,reloadProgress:.46}, {aimActive:true,pumpPhase:.52},
  {aimActive:true,aimYaw:.53,driveBy:true}, {swingPhase:.42,swingAlt:-1},
];
const holds=["unarmed","knife","bat","pistol","smg","rifle","shotgun","heavy"];
const phases=[0,.37,1.32,3.4];
function meshes(root){
  root.updateWorldMatrix(true,true);
  const list=[];
  root.traverse(node=>{if(node.isMesh)list.push(node);});
  return list;
}
function matricesMatch(a,b,label){
  const left=meshes(a),right=meshes(b);
  assert.equal(left.length,right.length,label);
  for(let i=0;i<left.length;i++){
    const start=left[i].matrixWorld.elements,end=right[i].matrixWorld.elements;
    assert.ok(start.every((n,j)=>Number.isFinite(n) && Math.abs(n-end[j])<1e-7),label+" mesh "+i);
  }
}
let compared=0;
for(const body of Object.keys(NPC_BODY_TYPES)){
  const a=buildNpc({body}),b=buildNpc({body},{articulated:true});
  assert.equal(a.parts.leftPalm,null);
  assert.ok(b.parts.leftPalm?.parent===b.parts.leftElbow);
  for(const state of standard)for(const phase of phases){
    // Follow ordinary idle/run/swimming after a prior articulated social pose.
    applyNpcEmote(b,NPC_EMOTES[1],1);
    a.setPose(state,phase);b.setPose(state,phase);
    matricesMatch(a.group,b.group,[body,state,phase].join(" "));
    compared++;
  }
  for(const style of holds)for(const params of clips){
    const state=params.driveBy?"sit_motorcycle":"walk";
    const opts={weapon:{...params,holdStyle:style}};
    a.setPose(state,1.13,opts);b.setPose(state,1.13,opts);
    matricesMatch(a.group,b.group,[body,state,style].join(" "));
    compared++;
  }
  for(const variant of ["speed","water","bike_crash","explosion"]){
    const e=createEjection({heading:.2,x:4,z:0},{heading:.9,x:5,z:1},5,variant);
    for(const f of [.12,.48,.74,1]){
      e.t=e.cfg.dur*f;
      renderEjection(a.group,a,e,5,.15,1);renderEjection(b.group,b,e,5,.15,1);
      matricesMatch(a.group,b.group,[body,variant,f].join(" "));
      compared++;
    }
  }
  a.dispose();b.dispose();
}

const local=new UserPlayer({npcConfig:{body:"glam"}});
assert.ok(local.npc.parts.leftPalm);
assert.equal(local.weaponMesh.group.parent,local.npc.parts.rightHandMount);
assert.equal(local.weaponMesh.group.visible,true);
local.interiorMode=true;
local.setHolstered(true);
local.update(.016,{}, {azimuth:0,colliders:[],vehicles:[],enterable:[]});
assert.equal(local.weaponMesh.group.visible,false);
local.interiorMode=false;local.setHolstered(false);
assert.equal(local.weaponMesh.group.visible,true);
local.dispose();

const scene=new THREE.Scene();
const remote=new RemotePlayersManager(scene);
const avatar={n:64,x:4,z:5,h:.2,a:"walk",m:PLAYER_MODE.ON_FOOT};
remote.applySnapshot([avatar]);remote.update(.025);
const entry=remote.players.get(64);
assert.ok(entry.npc.group.visible);
assert.equal(entry.npc.parts.leftPalm,null);
remote.applySnapshot([{...avatar,a:"swim",m:PLAYER_MODE.SWIMMING}]);remote.update(.05);
assert.equal(entry.root.position.y,-1.7);
remote.applySnapshot([{...avatar,v:22,m:PLAYER_MODE.IN_VEHICLE}]);remote.update(.05,
  ()=>({carId:"redWedgeSuper",x:4,z:5,heading:.1}));
assert.equal(entry.npc.group.visible,false);
remote.applySnapshot([avatar]);remote.update(.05);
assert.equal(entry.npc.group.visible,true);
remote.clear();assert.equal(remote.group.children.length,0);

const crowd=new NpcRenderer(scene);
const passer={id:"town_safety",x:4,z:4,floorY:0,heading:0,presetId:"jason_coastal",pose:"walk",animPhase:.4};
crowd.sync([passer],[],1);
const pedestrian=crowd.entries.get(passer.id);
const meshCount=root=>meshes(root).length;
assert.equal(pedestrian.articulated,false);
assert.equal(meshCount(pedestrian.built.parts.leftArmPivot),1,"a normal pedestrian arm stays in the atlas batch");
crowd.sync([{...passer,dead:true}],[],1.3);crowd.sync([{...passer,dead:true}],[],1.9);
assert.ok(pedestrian.fall);
crowd.sync([passer],[],2.1);
assert.equal(pedestrian.fall,null);
assert.equal(crowd.entries.get(passer.id),pedestrian);
crowd.clear();assert.equal(crowd.group.children.length,0);

// The service must also reach the palm anchor *after* the actual outdoor
// renderer batches its companion rig, not just on the unbatched prep mesh.
const friend={...passer,id:"town_friend",companionId:"companion:kandy",companionBusy:true,pose:"idle",x:0,z:.86};
crowd.sync([friend],[],2.3);
const batched=crowd.entries.get(friend.id).built;
assert.equal(meshCount(batched.parts.rightElbow),1);
assert.ok(batched.parts.rightPalm.parent===batched.parts.rightElbow);
const player=buildNpc({body:"glam"},{articulated:true});
scene.add(player.group);
player.setPose("idle",0);
assert.ok(highFiveFrame(player,player.group,batched,batched.group,.8));
const gap=player.parts.leftPalm.getWorldPosition(new THREE.Vector3())
  .distanceTo(batched.parts.rightPalm.getWorldPosition(new THREE.Vector3()));
assert.ok(gap>.065 && gap<.21);
player.dispose();crowd.clear();
console.log(`${compared} equivalent full-mesh non-date pose samples; real local weapons/holster, remote walking/swim/car exit, batched pedestrian fall/recover and batched paired gesture verified.`);
