import * as THREE from "three";
import {readyOutfit} from "./companion-look.js";
import {buildWorldNpc,NPC_FLOOR_OFFSET} from "./world-npc-look.js";
import {buildCasinoGown} from "../npcs3d/casino-look.js";
import { routinePose } from "../shared/interior-life.js";
import {interiorRoom} from "../shared/interiors.js";
import {interiorFloorHeight} from "../shared/interior-floor-profile.js";
import {CasinoActivities} from "./casino-activities.js";
import {LandmarkActivities} from "./landmark-activities.js";
import {isLandmarkActorType} from "../shared/landmark-interior-cast.js";
import { applyDancePose, dancerTiming } from "./interior-dance.js";
import { createNameTag } from "./nametag.js";
import { DateSceneVisual,disposeDateProp,makeDateServing } from "./date-scene.js";
import {applyFurnitureSeat,retainFurnitureFeet} from "./furniture-seat-pose.js";
import {legacySeat} from "../shared/furniture-seating.js";
import {animateDateGrip,DATE_HAND_OFFSET} from "./date-grips.js";
import { activeCompanionEmote, companionEmote } from "./companion-emotes.js";
import {AmbientInteriorService} from "./ambient-interior-service.js";
import {applyHomeActivityPose,clearHomeAccessories,reclineOnBed} from "./home-activity-pose.js";
import { applyInteriorBrowse, createBrowseSample, interiorBrowseProfile } from "./ambient-interior-browse.js";

const tagHeight=actor=>actor.homeRoutine?.id==="sleep"?.63:actor.homeRoutine?.id==="shower"?1.95:actor.seat?1.2:1.75;
function handProp(built, routine, serving) {
  if(serving){
    const food=makeDateServing(serving,true);
    food.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
    built.parts.rightHandMount.add(food);return food;
  }
  if (routine !== "sip" && routine !== "pour") return null;
  const prop = new THREE.Group();
  const bottle = routine === "pour";
  function piece(r,h,y,color) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r,r*.94,h,8),
      new THREE.MeshLambertMaterial({color}));
    mesh.position.y = y;
    prop.add(mesh);
  }
  piece(.086,.23,.058,bottle ? 0x167355 : 0xe78427);
  piece(.089,.054,.132,0xffe1a1);
  if (bottle) piece(.044,.16,.237,0x248865);
  prop.position.z = .076;
  built.parts.rightHandMount.add(prop);
  return prop;
}

export class InteriorPeople {
  constructor(parent, cast, type, casinoVisuals=null, landmarkVisuals=null, previewPlan=null) {
    this.cast = cast;
    this.parent=parent;
    this.type=type;
    const plan=previewPlan??interiorRoom(type);
    this.floorProfile=plan?.floorProfile;
    this.actors = cast.map(actor => this.makeActor(actor));
    this.casino=type==="luckyTideCasino"?new CasinoActivities(plan,this.actors,casinoVisuals):null;
    this.landmark=isLandmarkActorType(type)?new LandmarkActivities(type,plan,this.actors,landmarkVisuals):null;
    this.dateScene=new DateSceneVisual(parent);
    this.ambientService=new AmbientInteriorService(parent,type,cast);
  }

  makeActor(actor){
      const outfitId=actor.companion?readyOutfit(actor.outfitId):null;
      const options={outfitId,articulated:true};
      const fitted=this.type==="luckyTideCasino"&&!actor.companion?
        buildCasinoGown(actor.presetId,{...options,casinoWardrobe:actor.casinoWardrobe}):null;
      const built=fitted??buildWorldNpc(actor.presetId,options);
      built.group.name = actor.id;
      const floor=this.floorProfile?interiorFloorHeight(this.floorProfile,actor.x,actor.z):0;
      const y=this.floorProfile?floor+(actor.seat||NPC_FLOOR_OFFSET):actor.seat||(actor.elevY??0)+NPC_FLOOR_OFFSET;
      built.group.position.set(actor.x,y,actor.z);
      built.group.rotation.y = actor.heading;
      this.parent.add(built.group);
      const dance = actor.routine === "dance" && !actor.landmarkGuest && !actor.vendor && !actor.seat ? dancerTiming(actor) : null;
      const tag = actor.companion && actor.name ? createNameTag(actor.name, {y:tagHeight(actor), maxDist:16}) : null;
      if (tag) built.group.add(tag);
      const browseProfile=!actor.companion && actor.routine==="browse"?interiorBrowseProfile(this.type,actor):null;
      return {actor,built,outfitId,tag,browseProfile,browseSample:createBrowseSample(built,browseProfile),prop:actor.companion || actor.landmarkGuest ? null : handProp(built,actor.routine,actor.serving),dance,speakingFrom:0,speakingUntil:0,rainFrom:0,rainUntil:0,rainLook:0,rainPower:1};
  }

  removeCompanion(id) {
    const i=this.actors.findIndex(e=>e.actor.id===id && e.actor.companion);
    if(i<0)return;
    const [old]=this.actors.splice(i,1);
    old.tag?.userData.dispose();
    old.tag?.removeFromParent();
    old.built.group.removeFromParent();
    disposeDateProp(old.prop);
    disposeDateProp(old.browseSample);
    clearHomeAccessories(old);
    old.built.dispose();
  }

  syncCompanion(actor){
    const entry=this.actors.find(e=>e.actor.id===actor.id && e.actor.companion);
    if(!entry || entry.actor.presetId!==actor.presetId || entry.outfitId!==readyOutfit(actor.outfitId)){
      this.removeCompanion(actor.id);
      const next=this.makeActor(actor);
      if(entry && entry.actor.homeRoutine?.id===actor.homeRoutine?.id)next.homeActivityAt=entry.homeActivityAt;
      this.actors.push(next);return;
    }
    const old=entry.actor,g=entry.built.group;
    if(Boolean(old.seat)!==Boolean(actor.seat)) {
      entry.seatMove={at:this.time??0,from:g.position.clone(),heading:g.rotation.y,
        seated:Boolean(actor.seat),wasSeated:Boolean(old.seat),previous:old.homeRoutine?.id,
        fit:old.fit??legacySeat(this.type,old.seat,old.routine)};
    } else if(!entry.seatMove && actor.routine!=="party_follow"){
      g.position.set(actor.x,actor.seat||.04,actor.z);g.rotation.y=actor.heading;
    }
    if(old.homeRoutine?.id!==actor.homeRoutine?.id || old.homeRoutine?.fixtureId!==actor.homeRoutine?.fixtureId){
      clearHomeAccessories(entry);entry.homeBagChecked=false;entry.homeActivityAt=this.time??0;
    }
    entry.actor=actor;entry.partyMoving=false;
    entry.dance=actor.routine==="dance" && !actor.seat ? dancerTiming(actor):null;
    if(entry.tag)entry.tag.position.y=tagHeight(actor);
  }

  moveCompanion(pose) {
    const entry=this.actors.find(e=>e.actor.id===pose.id && e.actor.companion);
    if(!entry)return;
    Object.assign(entry.actor, {x:pose.x,z:pose.z,heading:pose.heading});
    entry.partyMoving=pose.moving;
    entry.partyRunning=pose.running;
  }

  respond(id, player) {
    const entry = this.actors.find(e => e.actor.id === id);
    if (!entry) return;
    const {actor} = entry;
    const turn = Math.atan2(player.x-actor.x,player.z-actor.z)-actor.heading;
    entry.look = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.97,.97);
    if (this.time >= entry.speakingUntil) entry.speakingFrom = this.time;
    entry.speakingUntil = this.time+2.6;
  }

  celebrateRain(origin, radius = 7.0, duration = 3.2, intensity = 1) {
    const now = this.time ?? 0;
    const reacting = [];
    for (const entry of this.actors) {
      const {actor} = entry;
      const dist = Math.hypot(origin.x-actor.x, origin.z-actor.z);
      if (dist > radius) continue;
      const turn = Math.atan2(origin.x-actor.x, origin.z-actor.z)-actor.heading;
      entry.rainLook = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-1.15,1.15);
      if (now >= entry.rainUntil) entry.rainFrom = now;
      reacting.push(actor);
      entry.rainUntil = Math.max(entry.rainUntil, now + duration);
      entry.rainPower = Math.max(now < entry.rainUntil ? entry.rainPower : 1, intensity);
    }
    return reacting;
  }

  get homeActivity(){
    const entry=this.actors.find(e=>e.actor.companion && e.actor.homeRoutine);
    const now=this.time??0;
    return entry?{...entry.actor.homeRoutine,age:Math.max(0,now-(entry.homeActivityAt??now))}:null;
  }

  setDateScene(scene) {
    if(scene)this.ambientService.clear(this.time??0);
    this.dateScene.set(scene,performance.now()/1000);
  }
  stopServing(){
    this.ambientService.clear(this.time??0);
    this.dateScene.clear();
  }
  playCompanionEmote(id,clip,delay=0) {
    const entry=this.actors.find(a=>a.actor.companion && a.actor.id===id);
    if(entry)entry.socialEmote=companionEmote(clip,this.time??0,delay);
  }
  playSocialEmote(id,clip,delay=0) {
    const entry=this.actors.find(a=>a.actor.id===id);
    if(entry)entry.socialEmote=companionEmote(clip,this.time??0,delay);
  }

  tick(time,player,hideUpper=false,speakerId=null) {
    const dt=Math.min(.1,Math.max(0,time-(this.time??time)));
    this.time = time;
    // Stage animations follow a real elapsed clock, not the room's capped
    // frame delta. Returning from a hidden tab must not replay old service.
    const dateTime=performance.now()/1000;
    const pending=this.actors.find(e=>e.actor.companion && !e.outfitId && e.actor.outfitId);
    if(pending && readyOutfit(pending.actor.outfitId))this.syncCompanion(pending.actor);
    this.dateScene.tick(dateTime,player);
    const ambientHost=this.ambientService.tick(time,dt,player,this.actors,Boolean(this.dateScene.scene));
    this.casino?.tick(time,dt,player,hideUpper,speakerId);
    this.landmark?.tick(time,dt,player,hideUpper,speakerId);
    this.actors.forEach((entry,i) => {
      if((this.casino&&entry.actor.casinoGuest)||(this.landmark&&entry.actor.landmarkGuest))return;
      if(entry.missionStaged)return;
      const {actor,built,dance,look,speakingFrom,speakingUntil,rainFrom,rainUntil,rainLook,rainPower,partyMoving}=entry;
      if(entry===ambientHost || this.dateScene.actorService(entry,dateTime))return;
      const motion=routinePose(actor,time,i,time < speakingUntil);
      const {seated,routine,beat,turn,responding}=motion;
      this.ambientService.guestGrip(entry,motion);
      const p = built.parts;
      let seatWeight=1,standingWeight=0,previous,previousFit;
      if(entry.seatMove){
        const m=entry.seatMove,g=built.group,lr=THREE.MathUtils.lerp;
        previous=m.previous;previousFit=m.fit;
        const ease=THREE.MathUtils.smoothstep(time-m.at,0,actor.homeRoutine?.id==="sleep"?.86:.43);
        g.position.set(lr(m.from.x,actor.x,ease),lr(m.from.y,actor.seat||.04,ease),lr(m.from.z,actor.z,ease));
        g.rotation.y=m.heading+Math.atan2(Math.sin(actor.heading-m.heading),Math.cos(actor.heading-m.heading))*ease;
        seatWeight=m.seated?ease:1;standingWeight=m.wasSeated?1-ease:0;
        if(ease===1)entry.seatMove=null;
      } else if(actor.routine==="party_follow"){
        const g=built.group, blend=1-Math.exp(-dt*12);
        g.position.x+=(actor.x-g.position.x)*blend;
        g.position.z+=(actor.z-g.position.z)*blend;
        const turn=Math.atan2(Math.sin(actor.heading-g.rotation.y),Math.cos(actor.heading-g.rotation.y));
        g.rotation.y+=turn*blend;
      }
      if(this.floorProfile){
        const g=built.group;
        actor.elevY=interiorFloorHeight(this.floorProfile,g.position.x,g.position.z);
        g.position.y=actor.elevY+(actor.seat||NPC_FLOOR_OFFSET);
      }
      if (actor.routine==="party_follow") {
        const running = partyMoving && entry.partyRunning;
        entry.partyPhase = (entry.partyPhase ?? i) + dt*(running ? 7.6 : partyMoving ? 8.32 : 1.4);
        built.setPose(running ? "run" : partyMoving ? "walk" : "idle",entry.partyPhase);
      } else built.setPose("idle",time+i);
      if(standingWeight>0 && previous!=="shower"){
        if(previous==="sleep")reclineOnBed(p,standingWeight);
        else applyFurnitureSeat(p,previousFit,standingWeight);
      }
      p.headPivot.rotation.y = responding ? look : turn;
      p.headPivot.rotation.x = responding ? .09*Math.sin(time*10) : .035;
      const raining = time < rainUntil;
      if(raining && entry.homeHand)entry.homeHand.visible=false;
      const rainWeight = raining ? Math.min(1,(time-rainFrom)/.16,(rainUntil-time)/.35) : 0;
      if(this.dateScene.partnerDance(entry,dateTime))return;
      if (dance && !raining) {
        const reply = responding ? Math.min(1,(time-speakingFrom)/.25,(speakingUntil-time)/.3) : 0;
        applyDancePose(p,dance,time,1-reply,responding);
        if (responding) {
          p.leftArmPivot.rotation.x -= reply*(.7+.19*Math.sin(time*5));
          p.leftElbow.rotation.x -= .32*reply;
        }
        return;
      }
      if(this.dateScene.partner(entry,dateTime,seatWeight)){
        if(seatWeight===1 && this.dateScene.scene?.stage!=="activity" &&
          activeCompanionEmote(entry.socialEmote,time,built,{seated:true}))return;
        if(responding)p.leftArmPivot.rotation.x=-.48-.12*Math.sin(time*5);
        return;
      }
      const mountOnly=actor.homeRoutine?.id==="sleep"||actor.homeRoutine?.id==="shower";
      const fit=seated&&!mountOnly?(actor.fit??legacySeat(this.type,actor.seat,routine)):null;
      if(!partyMoving && !raining && !mountOnly &&
        activeCompanionEmote(entry.socialEmote,time,built,{seated,fit,weight:seatWeight})){
        if(entry.homeHand)entry.homeHand.visible=false;
        return;
      }
      if(!raining && actor.homeRoutine && applyHomeActivityPose(entry,
        Math.max(0,time-(entry.homeActivityAt??=time)),seatWeight,responding))return;
      if(fit)applyFurnitureSeat(p,fit,seatWeight);
      if (routine === "sip" || routine === "eat") {
        if(!animateDateGrip(built,actor.serving,beat)){
          p.rightArmPivot.rotation.set(-.29-.56*beat,.18+.37*beat,0);
          p.rightElbow.rotation.x=-1.04-.98*beat;
          p.rightHandMount.rotation.x=-p.rightArmPivot.rotation.x-p.rightElbow.rotation.x-.57*beat;
          p.headPivot.rotation.x-=.14*beat;
        }
      } else if (routine === "cut") {
        p.bodyPivot.rotation.x = .16;
        p.rightArmPivot.rotation.x = -1.57-.27*beat;
        p.rightElbow.rotation.x = -.47+.15*Math.sin(time*12);
        p.leftArmPivot.rotation.x = -1.53;
        p.leftElbow.rotation.x = -.63;
      } else if (routine === "trim") {
        p.headPivot.rotation.x += .28*beat;
        p.headPivot.rotation.y *= responding ? 1 : .42;
      } else if (routine === "play") {
        p.leftArmPivot.rotation.x = p.rightArmPivot.rotation.x = -1.46;
        p.leftElbow.rotation.x = -.29+.14*Math.sin(time*9);
        p.rightElbow.rotation.x = -.21+.15*Math.cos(time*12);
      } else if (routine === "pour" || routine === "serve") {
        p.rightArmPivot.rotation.x = -.44-.82*beat;
        p.rightElbow.rotation.x = -1.26;
        p.rightHandMount.rotation.x = -p.rightArmPivot.rotation.x+1.26+1.87*beat;
        p.leftArmPivot.rotation.x = -.32-.77*beat;
        p.leftElbow.rotation.x = -.93;
        p.bodyPivot.rotation.y = .25*Math.sin(time*1.6);
      } else if (routine === "browse") {
        applyInteriorBrowse(p,entry.browseSample,time,i,responding||raining,entry.browseProfile);
      }
      if (responding) p.leftArmPivot.rotation.x = -.7-.19*Math.sin(time*5);
      if (rainWeight > 0) {
        // Silly excited hands-up / grabbing falling cash reaction, scaled by hype tier.
        const power = Math.min(2.0, Math.max(1, rainPower || 1));
        const t = time * (8.5 + (power - 1) * 5.2) + i * 1.7;
        const wave = Math.sin(t);
        const scoop = 0.5 + 0.5 * Math.sin(t * 0.5 + 0.8);
        const reachL = -2.75 + wave * (0.34 + 0.1 * (power - 1));
        const reachR = -2.75 - wave * (0.34 + 0.1 * (power - 1));
        p.leftArmPivot.rotation.x = THREE.MathUtils.lerp(p.leftArmPivot.rotation.x, reachL, rainWeight);
        p.rightArmPivot.rotation.x = THREE.MathUtils.lerp(p.rightArmPivot.rotation.x, reachR, rainWeight);
        p.leftArmPivot.rotation.z = THREE.MathUtils.lerp(p.leftArmPivot.rotation.z, 0.32 + wave * (0.16 + 0.08 * (power - 1)), rainWeight);
        p.rightArmPivot.rotation.z = THREE.MathUtils.lerp(p.rightArmPivot.rotation.z, -(0.32 - wave * (0.16 + 0.08 * (power - 1))), rainWeight);
        p.leftElbow.rotation.x = THREE.MathUtils.lerp(p.leftElbow.rotation.x, -0.35 - 0.32 * Math.max(0, wave), rainWeight);
        p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, -0.35 - 0.32 * Math.max(0, -wave), rainWeight);
        p.rightHandMount.rotation.x *= (1 - rainWeight);
        p.headPivot.rotation.y = THREE.MathUtils.lerp(p.headPivot.rotation.y, rainLook + wave * 0.18, rainWeight);
        p.headPivot.rotation.x = THREE.MathUtils.lerp(p.headPivot.rotation.x, -0.26 + 0.14 * scoop, rainWeight);
        if (!seated && !actor.vendor) {
          const hop = Math.abs(Math.sin(t * 0.7)) * (0.09 + 0.075 * (power - 1));
          const crouch = (0.07 + 0.03 * (power - 1)) * scoop;
          p.bodyPivot.position.y += (hop - crouch) * rainWeight;
          p.bodyPivot.rotation.z = THREE.MathUtils.lerp(p.bodyPivot.rotation.z, wave * (0.09 + 0.04 * (power - 1)), rainWeight);
          p.bodyPivot.rotation.x = THREE.MathUtils.lerp(p.bodyPivot.rotation.x, 0.12 * scoop, rainWeight);
          p.leftKnee.rotation.x = THREE.MathUtils.lerp(p.leftKnee.rotation.x, (0.28 + 0.14 * (power - 1)) * scoop, rainWeight);
          p.rightKnee.rotation.x = THREE.MathUtils.lerp(p.rightKnee.rotation.x, (0.28 + 0.14 * (power - 1)) * scoop, rainWeight);
        } else {
          p.bodyPivot.position.y += Math.abs(wave) * (0.035 + 0.03 * (power - 1)) * rainWeight;
          p.bodyPivot.rotation.z = THREE.MathUtils.lerp(p.bodyPivot.rotation.z, wave * (0.06 + 0.04 * (power - 1)), rainWeight);
        }
      }
      retainFurnitureFeet(p);
    });
  }

  dispose() {
    this.stopServing();
    this.casino?.dispose();
    this.landmark?.dispose();
    for (const entry of this.actors) {
      const {built,prop,browseSample,tag}=entry;
      clearHomeAccessories(entry);
      tag?.userData.dispose();
      tag?.removeFromParent();
      built.group.removeFromParent();
      disposeDateProp(prop);
      disposeDateProp(browseSample);
      built.dispose();
    }
  }
}
