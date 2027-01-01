import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { pirateCombatTargets } from "../shared/pirate-combat.js";
import { pirateGang } from "../shared/pirate-authoring.js";
import { OCEAN_SURFACE_Y, surfaceHeight } from "../shared/island-math.js";
import { WEAPONS_BY_ID } from "../shared/weapons.js";
import { buildWeaponMesh, getWeaponMuzzleWorldPosition } from "./weapon-models.js";
import { WatercraftWaveMotion, evaluateOceanWave } from "./water-waves.js";
import { createYachtWake } from "./yacht-wake.js";
import { buildPirateBoat, buildPirateChest } from "./pirate-models.js";

const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const adultCrew = [
  {id:"wake_steersman",body:"heavy",skin:"#be8b60",topStyle:"jacket",bottomStyle:"shorts",hair:"short",
    hairColor:"#2b2524",beard:"full",hat:"cap",glasses:"sunglasses",bottomColor:"#39474e"},
  {id:"wake_outrider",body:"woman",skin:"#835537",topStyle:"leatherVest",bottomStyle:"pants",hair:"long",
    hairColor:"#322329",glasses:"aviator",bottomColor:"#2f4357"},
];

// Two shared pixel-art badges, independent of system emoji fonts.
function pirateBadgeMaterial(alert){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext("2d");
  const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const ink="#212638", ivory="#fff4dc";
  fill(ink,3,1,26,25);fill(ink,1,3,30,21);fill(ink,12,26,8,3);fill(ink,14,29,4,2);
  const bg=alert?"#d92f4d":"#454454";
  fill(bg,4,3,24,21);fill(bg,3,5,26,17);fill(bg,14,24,4,4);
  if(alert){
    fill("#ffb0a7",6,4,20,2);
    fill(ivory,13,6,6,11);fill(ivory,13,19,6,3);
  }else{
    fill(ivory,10,5,12,2);fill(ivory,7,7,18,11);
    fill(ivory,10,18,12,4);fill(ivory,10,22,3,2);fill(ivory,15,22,3,2);fill(ivory,20,22,2,2);
    fill(ink,9,10,5,5);fill(ink,18,10,5,5);fill(ink,15,16,2,3);
    fill(ink,14,20,1,3);fill(ink,18,20,1,3);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=THREE.NearestFilter;
  texture.magFilter=THREE.NearestFilter;
  return new THREE.SpriteMaterial({map:texture,transparent:true,alphaTest:.5,depthWrite:false,toneMapped:false});
}

export class PirateView {
  constructor(scene,map){
    this.scene=scene;this.map=map;this.gang=pirateGang(map.regionId,map.pirates);
    this.group=new THREE.Group();this.group.name="Pirate encounters";scene.add(this.group);
    this.boats=new Map();this.chests=new Map();this.drops=new Map();
    this.waterPose={map,spec:{category:"watercraft"}};
    this.muzzle=new THREE.Vector3();
    this.waveSample={};
    this.time=0;
    this.badges=null;
  }
  sync(data){
    this.data=data;
    if(!data&&!this.boats.size&&!this.drops.size&&!this.chests.size)return;
    this.syncList(this.boats,data?.boats,b=>b.id);
    this.syncList(this.chests,data?.chests,b=>b[0]);
    this.syncList(this.drops,data?.drops,b=>b[0]);
  }
  syncList(map,rows,idOf){
    for(const [id,actor] of map){
      if(!rows?.some(row=>idOf(row)===id)){actor.dispose();map.delete(id);}
    }
    for(const row of rows??[]){
      const actor=map.get(idOf(row));
      if(actor)actor.data=row;
    }
  }
  buildBoat(b){
    const boat=buildPirateBoat(b.hull,this.gang.color), spec={length:boat.length,width:boat.width};
    const look=adultCrew[Number(b.weapon==="revolver"||b.hull==="skiff")];
    const crew=buildNpc({...look,topColor:"#34434a",patternColor:"#253338",undershirtColor:this.gang.color,
      hatColor:this.gang.color,bandanaColor:look.body==="woman"?this.gang.color:null,shoesColor:"#272e34"});
    const gun=buildWeaponMesh(b.weapon);
    crew.parts.rightHandMount.add(gun.group);gun.group.visible=false;
    boat.group.rotation.order="YXZ";
    boat.group.position.set(b.x,OCEAN_SURFACE_Y,b.z);
    boat.group.rotation.y=b.heading;
    crew.group.position.set(0,boat.seatY,boat.crewZ);
    boat.group.add(crew.group);
    this.badges??={patrol:pirateBadgeMaterial(false),alert:pirateBadgeMaterial(true)};
    const badge=new THREE.Sprite(this.badges.patrol);
    badge.name="Pirate overhead status";
    badge.center.set(.5,0);
    badge.position.set(0,boat.seatY+1.42,boat.crewZ);
    badge.scale.set(.78,.78,1);
    boat.group.add(badge);
    const wake=createYachtWake(spec);
    boat.group.add(wake.mesh);
    this.group.add(boat.group);
    return {data:b,boat,crew,gun,wake,badge,waves:new WatercraftWaveMotion("speedboat"),
      x:b.x,z:b.z,heading:b.heading,shots:b.shots,recoil:0,fall:0,poseAt:0,waveY:OCEAN_SURFACE_Y,
      dispose(){
        gun.group.removeFromParent();gun.dispose();
        crew.group.removeFromParent();crew.dispose();
        badge.removeFromParent();
        wake.mesh.removeFromParent();wake.dispose();boat.dispose();
      }};
  }
  buildChest(row){
    const chest=buildPirateChest();
    chest.group.position.set(row[1],surfaceHeight(row[1],row[2],this.map),row[2]);
    chest.group.rotation.y=row[3];
    this.group.add(chest.group);
    return {data:row,chest,open:row[4],dispose:chest.dispose};
  }
  buildDrop(row){
    const [id,x,z,weapon]=row;
    const chest=buildPirateChest({floating:true});
    chest.group.position.set(x,OCEAN_SURFACE_Y,z);
    this.group.add(chest.group);
    const gun=weapon?buildWeaponMesh(weapon):null;
    if(gun){
      gun.group.scale.setScalar(.80);gun.group.position.y=.48;
      chest.group.add(gun.group);
    }
    return {data:row,chest,gun,dispose(){gun?.group.removeFromParent();gun?.dispose();chest.dispose();}};
  }
  nearest(player){
    if(!this.data)return null;
    const vehicle=player.vehicle?.spec?.category==="watercraft"&&player.isInVehicle ? player.vehicle:null;
    const water=player.isSwimming || Boolean(vehicle);
    if(player.isInVehicle&&!vehicle)return null;
    if(vehicle&&Math.abs(vehicle.speed)>3.3)return null;
    let chosen=null,best=water?3.8**2:2.25**2;
    for(const row of (water?this.data.drops:this.data.chests)??[]){
      if(!water&&row[4])continue;
      const d=(row[1]-player.x)**2+(row[2]-player.z)**2;
      if(d<best){chosen={id:row[0],kind:water?(row[3]?"weapon":"cache"):"chest",weapon:water?row[3]:null};best=d;}
    }
    return chosen;
  }
  targets(x,z,range){
    if(!this.boats.size)return [];
    return pirateCombatTargets([...this.boats.values()].map(a=>a.data),x,z,range);
  }
  targetHeight(b) {return this.boats.get(b.id)?.waveY??OCEAN_SURFACE_Y;}
  opened(id){const a=this.chests.get(id);if(a){a.data[4]=1;}}
  tick(dt,visible,player,waveTime,waveMask,fx,onSound,onSplash,netId){
    this.group.visible=visible;
    if(!visible||!this.data)return;
    this.time+=dt;
    let build=1; // Never assemble two character/boat rigs in one frame.
    for(const b of this.data.boats??[]){
      let a=this.boats.get(b.id);
      if(!a){
        if(build<=0||sq(b,player)>112**2)continue;
        build--;a=this.buildBoat(b);this.boats.set(b.id,a);
      }
      const {boat,crew,gun,wake,badge,waves}=a;
      const p=boat.group.position,d=Math.sqrt(sq(b,player));
      const t=1-Math.exp(-14*dt);
      a.x+=(b.x-a.x)*t;a.z+=(b.z-a.z)*t;a.heading=wrap(a.heading+wrap(b.heading-a.heading)*t);
      if(b.down)a.fall+=dt;
      const fallen=clamp((a.fall-.15)/2.7,0,1);
      const down=b.down;
      // Skull identifies a patrol; the red ! marks a crew targeting this player.
      const alert=(b.phase==="warning"||b.phase==="chase")&&b.owner===netId;
      badge.material=alert?this.badges.alert:this.badges.patrol;
      badge.visible=!down;
      const badgeSize=clamp(d*.043,.72,4.6);
      badge.scale.set(badgeSize,badgeSize,1);
      const pose=this.waterPose;
      pose.x=a.x;pose.z=a.z;pose.heading=a.heading;pose.speed=b.speed;pose.steer=b.steer;pose.group=boat.group;
      pose.halfD=boat.length*.5;pose.halfW=boat.width*.5;pose.sinking=down;
      const wave=waves.update(dt,pose,waveTime,waveMask);
      a.waveY=OCEAN_SURFACE_Y+wave.y+.04;
      p.set(a.x,a.waveY-fallen*1.66,a.z);
      boat.group.rotation.y=a.heading;
      boat.group.rotation.x=-wave.pitch-fallen*.23;
      boat.group.rotation.z=wave.roll-b.steer*.075+fallen*.66;
      boat.group.visible=fallen<1;
      boat.motors.rotation.y=b.steer*.32;
      boat.rudder.rotation.z=b.steer*.48;
      pose.waveSurfaceY=wave.surfaceY;pose.waveAirborne=wave.airborne;
      wake.update(pose,dt);

      if(down){
        if(a.fall===dt&&d<70)onSplash(a.x,a.z,.72);
        gun.group.visible=false;
        const fall=clamp(a.fall*1.35,0,1);
        crew.group.position.x=fall*1.26;crew.group.position.y=boat.seatY+Math.sin(fall*Math.PI)*.84-fall*.67;
        crew.group.position.z=boat.crewZ-fall*.45;
        crew.setPose(fall<1?"eject":"downed",this.time);
        continue;
      }
      const firing=b.shots>a.shots;
      a.shots=b.shots;
      a.recoil=firing?1:Math.max(0,a.recoil-dt*7.5);
      if(firing||a.poseAt<=this.time){
        a.poseAt=this.time+(d>55?.14:.067);
        const aiming=b.phase==="chase"&&b.aim;
        gun.group.visible=Boolean(aiming);
        const aimYaw=aiming?wrap(Math.atan2(b.aim[0]-a.x,b.aim[1]-a.z)-a.heading):0;
        crew.setPose(b.speed>.8?"sit_speedboat":"sit_speedboat_idle",this.time+d*.11,{
          steer:b.steer,
          ...(aiming?{weapon:{id:b.weapon,holdStyle:WEAPONS_BY_ID[b.weapon].holdStyle,
            driveBy:true,aimActive:true,aimYaw,recoil:a.recoil}}:{}),
        });
      }
      if(firing&&b.shot&&d<88){
        const [x,z,hit,swim]=b.shot;
        getWeaponMuzzleWorldPosition(gun,this.muzzle);
        fx.spawnShot(this.muzzle,{x,z,y:OCEAN_SURFACE_Y+(hit?(swim?.42:.78):.05)},!!hit,
          {tracerColor:"#ffd98b",muzzleLight:false,shake:hit&&b.owner===netId ? .32 : 0});
        if(!hit&&d<55)onSplash(x,z,.15);
        if(d<38)onSound(b.weapon);
      }
    }
    let lootBuild=1;
    for(const row of this.data.chests??[]){
      let a=this.chests.get(row[0]);
      if(!a&&lootBuild>0){lootBuild--;a=this.buildChest(row);this.chests.set(row[0],a);}
      if(!a)continue;
      a.open=clamp(a.open+((row[4]?1:0)-a.open)*(1-Math.exp(-9*dt)),0,1);
      a.chest.hinge.rotation.x=-a.open*1.9;
    }
    for(const row of this.data.drops??[]){
      let a=this.drops.get(row[0]);
      if(!a&&lootBuild>0){lootBuild--;a=this.buildDrop(row);this.drops.set(row[0],a);}
      if(!a)continue;
      const w=evaluateOceanWave(row[1],row[2],waveTime,1,this.waveSample);
      a.chest.group.position.y=OCEAN_SURFACE_Y+Math.max(-.16,w.h)+.045+Math.sin(this.time*2+row[1])*.055;
      a.chest.group.rotation.set(Math.sin(this.time*1.5)*.11,Math.sin(this.time*.9+row[2])*.38,Math.cos(this.time*1.8)*.12);
      if(a.gun)a.gun.group.rotation.y=this.time*.9;
    }
  }
  clear(){
    this.sync(null);
    if(this.badges)for(const material of Object.values(this.badges)){material.map.dispose();material.dispose();}
    this.badges=null;
  }
}
