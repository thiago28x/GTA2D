import * as THREE from "three";

// Coordinates are local to real authored models. District identities come
// from small sources of plausible light, not from a global color wash.
const fixtures=[
  // face, shade, reach, pattern. Reach is metres for the halo and local spill.
  ["rh-canal-rooms",[-4.9,2.63,6.0],"#efb474",11,"window"],
  ["rh-canal-rooms",[4.1,2.65,6.0],"#edbb71",10,"window"],
  ["rh-half-light-records",[-4.65,2.98,4.28],"#72dac6",11,"sign"],
  ["rh-canal-signal-box",[0,5.59,3.87],"#d7a45b",8,"window"],
  ["rh-off-the-hook",[.4,2.59,2.7],"#75bcaa",7,"window"],
  ["rh-clock-four",[0,1.89,1.01],"#df9f64",6,"window"],
  ["rh-harrow-depot",[-6.7,3.76,5.3],"#b5cbc0",13,"cold"],
  ["rh-harrow-depot",[6.7,3.76,5.3],"#b5cbc0",13,"cold"],
  ["rh-third-shift",[5.70,2.86,6.44],"#f77f64",12,"sign"],
  ["rh-third-shift",[-4.8,2.50,7.35],"#efad72",10,"window"],
  ["rh-night-shift",[-5.90,3.18,4.46],"#78c6b2",12,"sign"],
  ["rh-low-tide",[5.80,4.72,5.44],"#e989bf",13,"sign"],
  ["rh-last-stop-main",[5.4,4.65,8.6],"#e1a468",15,"sodium"],
  ["rh-burnoff-fuel",[7.4,4.20,13.5],"#ebc281",13,"sodium"],
  ["rh-lockhouse-canteen",[1.1,3.55,6.4],"#e7a171",10,"window"],
  ["rh-northstar-1",[-11.8,18.2,6],"#ebac4f",20,"sodium"],
  ["rh-northstar-2",[12.1,18.2,6],"#db9846",18,"sodium"],
  ["rh-red-crane",[0,20.5,1.17],"#e2604b",9,"slow"],
  ["rh-morrow-intake",[-6.3,4.3,8.5],"#e5a752",15,"sodium"],
  ["rh-morrow-intake",[6.3,4.3,8.5],"#e5a752",15,"sodium"],
  ["rh-morrow-lookout-1",[0,10.6,2.7],"#e2ae6f",18,"slow"],
  ["rh-morrow-lookout-3",[0,10.6,2.7],"#cc9565",14,"slow"],
  ["rh-cinder-orange",[2.27,39.2,1.5],"#fa5b50",13,"beacon"],
  ["rh-cinder-orange",[39.7,39.2,1.3],"#eb5a57",8,"beacon"],
  ["rh-cinder-saddle",[1.55,39.2,1.3],"#ff7962",10,"beacon"],
  ["rh-cinder-frame-3",[6.3,2.55,9.7],"#e6b36b",15,"sodium"],
  ["rh-birdcage-radio",[-4.4,2.95,4.38],"#7fbad1",9,"sign"],
  ["rh-grayside-bait-locker",[0,2.53,2.7],"#87b2a9",7,"window"],
  ["rh-grayside-main-hall",[9.2,4.7,12.5],"#abd4d7",18,"cold"],
  ["rh-grayside-main-hall",[-10.4,4.7,12.5],"#abd4d7",18,"cold"],
  ["rh-grayside-water-hall",[-11,4.8,12.65],"#bfdae1",19,"cold"],
  ["rh-grayside-water-hall",[9.6,4.8,12.65],"#b7d9e4",20,"cold"],
  ["rh-grayside-security",[0.9,3.45,2.9],"#dfbb81",10,"sodium"],
  ["rh-grayside-light-5",[0.2,11.9,0.49],"#c7dfdf",22,"cold"],
  ["rh-grayside-yard-b",[6.1,5.18,5.16],"#a7ccd1",12,"cold"],
  ["rh-grayside-tower-a",[-9.9,46.65,10.0],"#ff7765",15,"beacon"],
  ["rh-grayside-tower-b",[8.0,46.77,10.4],"#ff685f",12,"beacon"],
  ["rh-slip-house",[-3.1,3.95,7.43],"#f7dba6",14,"window"],
  ["rh-slip-house",[4.2,3.95,7.43],"#ffe0a8",13,"window"],
  ["rh-maris-atelier",[.8,3.42,4.39],"#ede4c7",11,"window"],
  ["rh-foundry-design",[3.0,4.51,6.54],"#eecb9c",13,"window"],
  ["rh-miss-gator-diner",[-8.0,3.38,8.0],"#78d0bd",13,"sign"],
  ["rh-miss-gator-diner",[7.0,4.0,8.0],"#f0a585",14,"window"],
  ["rh-velvet-panther-diner",[7.75,3.45,8.5],"#efaac9",13,"sign"],
  ["rh-velvet-panther-diner",[-5.1,4.0,8.5],"#f3b072",13,"window"],
  ["rh-shale-light",[0,8.8,0.4],"#e9b45b",15,"slow"],
];

function glowTexture() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext("2d");
  const grad=ctx.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,"rgba(255,255,255,0.99)");
  grad.addColorStop(.21,"rgba(255,255,255,.50)");
  grad.addColorStop(.52,"rgba(255,255,255,.16)");
  grad.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(canvas);
}
function smooth(a,b,n){
  const t=THREE.MathUtils.clamp((n-a)/(b-a),0,1);
  return t*t*(3-2*t);
}
function strength(time) {
  return time>.5?smooth(.769,.885,time):1-smooth(.135,.243,time);
}
function rhythm(style,clock,phase) {
  if(style==="beacon")return .18+.82*Math.pow((1+Math.sin(clock*2.45+phase))*.5,5);
  if(style==="slow")return .37+.63*Math.pow((1+Math.sin(clock*.61+phase))*.5,2.15);
  if(style==="sign")return .90+.10*Math.sin(clock*1.8+phase);
  return 1;
}
export class HarborAfterDark {
  constructor(scene,root){
    this.group=new THREE.Group();
    this.group.name="Rust Harbor landmark lighting";
    scene.add(this.group);
    const byId=new Map();
    root.traverse(o=>{if(o.userData.stableId)byId.set(o.userData.stableId,o);});
    const texture=glowTexture(), lensGeo=new THREE.SphereGeometry(1,8,5);
    this.entries=[];
    this.clock=0;this.refresh=0;this.near=[];
    for(const [i,[id,xyz,paint,reach,style]] of fixtures.entries()){
      const model=byId.get(id);
      if(!model)continue;
      const position=model.localToWorld(new THREE.Vector3(...xyz)), color=new THREE.Color(paint);
      const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color,opacity:0,
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
      halo.layers.set(1);
      halo.position.copy(position);
      halo.scale.setScalar(style==="beacon"?1.25:style==="sign"?1.55:1.95);
      this.group.add(halo);
      const lens=new THREE.Mesh(lensGeo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false}));
      lens.position.copy(position);
      lens.scale.setScalar(style==="sign"?.080:.110);
      lens.layers.set(1);
      this.group.add(lens);
      this.entries.push({id,position,color,reach,style,phase:i*1.81,halo,lens,amount:0});
    }
    // Only nearby practicals get actual point lights. The distant skyline
    // keeps its recognizable markers without adding one light per building.
    this.pool=Array.from({length:4},()=>{
      const lamp=new THREE.PointLight(0xffffff,0,17,1.8);
      this.group.add(lamp);
      return lamp;
    });
  }

  // Two landmarks have their own near-field sound. Share the game's SFX
  // bus and its existing user-gesture unlock; no autoplay or external assets.
  updateAudio(ctx,master,player,time) {
    if(!ctx || !master || ctx.state!=="running" || !player)return;
    const k=strength(time);
    const locations=[
      {id:"rh-half-light-records",range:9,frequency:120,harmonic:240,peak:.015},
      {id:"rh-grayside-main-hall",range:23,frequency:73,harmonic:146,peak:.018},
    ];
    if(!this.voices)this.voices=locations.map(source=>{
      const emitter=this.entries.find(e=>e.id===source.id);
      const gain=ctx.createGain(),tone=ctx.createOscillator(), overtone=ctx.createOscillator(), mix=ctx.createGain();
      tone.type="sine";overtone.type="triangle";
      tone.frequency.value=source.frequency;overtone.frequency.value=source.harmonic;
      mix.gain.value=.16;gain.gain.value=0;
      tone.connect(gain);overtone.connect(mix);mix.connect(gain);gain.connect(master);
      tone.start();overtone.start();
      return {...source,emitter,gain};
    });
    if(this.audioRefresh>this.clock)return;
    this.audioRefresh=this.clock+.17;
    for(const v of this.voices){
      const p=v.emitter?.position;
      const d=p?Math.hypot(p.x-player.x,p.z-player.z):Infinity;
      const strength=k*(1-smooth(1.5,v.range,d))*v.peak*(player.isInVehicle?.33:1);
      v.gain.gain.setTargetAtTime(strength,ctx.currentTime,.17);
    }
  }

  update(dt,time,target){
    this.clock+=dt;
    const k=strength(time);
    this.group.visible=k>.002;
    if(!this.group.visible){
      for(const p of this.pool)p.intensity=0;
      return;
    }
    for(const e of this.entries){
      const d=Math.hypot(e.position.x-target.x,e.position.z-target.z);
      const isTall=e.style==="beacon"||e.style==="slow";
      const falloff=1-smooth(isTall?165:48,isTall?310:112,d);
      const amount=k*rhythm(e.style,this.clock,e.phase)*falloff;
      e.amount=amount;
      e.halo.visible=e.lens.visible=amount>.006;
      if(e.halo.visible){
        e.halo.material.opacity=amount*(isTall?.78:e.style==="sign"?.24:.54);
        e.lens.material.opacity=amount;
      }
    }
    this.refresh-=dt;
    if(this.refresh<=0){
      this.refresh=.30;
      this.near=this.entries.filter(e=>e.amount>.06&&e.style!=="beacon"&&Math.abs(e.position.y-target.y)<16)
        .map(e=>[e,Math.hypot(e.position.x-target.x,e.position.z-target.z)])
        .filter(([,d])=>d<=51).sort((a,b)=>a[1]-b[1]).slice(0,this.pool.length).map(([e])=>e);
    }
    for(const [i,p] of this.pool.entries()){
      const e=this.near[i];
      if(!e){p.intensity=0;continue;}
      p.position.copy(e.position);p.color.copy(e.color);
      p.distance=e.reach;
      p.intensity=e.amount*(e.style==="cold"?20:e.style==="sodium"?25:e.style==="sign"?10:17);
    }
  }
}
