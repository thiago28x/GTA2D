import {AMBIENT_SERVICE_TYPES,planAmbientServings} from "../shared/ambient-servings.js";
import {sampleDateWalk} from "../shared/date-venues.js";
import {INTERIOR_TYPES} from "../shared/interiors.js";
import {DateSceneVisual} from "./date-scene.js";

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const CLEARANCE=.58;
function blocksRoute(player,walk) {
  return walk.track.some(({from,to})=>{
    const dx=to.x-from.x,dz=to.z-from.z;
    const t=Math.min(1,Math.max(0,((player.x-from.x)*dx+(player.z-from.z)*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(player.x-(from.x+dx*t),player.z-(from.z+dz*t))<CLEARANCE;
  });
}

// Decorative service only. No simulation actor, purchase, save or capacity change.
export class AmbientInteriorService {
  constructor(parent,type,cast){
    this.type=type;this.cast=cast;this.enabled=AMBIENT_SERVICE_TYPES.includes(type);
    this.visual=new DateSceneVisual(parent);
    // Plan once during room construction, not when the first tray appears
    // on an otherwise idle rendering frame.
    this.plans=this.enabled?planAmbientServings(type,cast):[];
    this.enabled=this.plans.length>0;this.index=0;this.active=null;
    this.nextAt=8.5+(type?.length??0)*.42;
    this.sample={x:0,z:0,heading:0,moving:false};
  }
  clear(time=0) {
    if(this.active){
      const a=this.active;
      this.visual.stopActorService(a.motion);
      if(a.guest.prop)a.guest.prop.visible=true;
      this.visual.clear();this.active=null;
    }
    this.nextAt=Math.max(this.nextAt,time+6);
  }
  tick(time,dt,player,entries,occupied=false){
    if(!this.enabled || !player)return null;
    if(occupied){this.clear(time);return null;}
    if(!this.active && time<this.nextAt)return null;
    const counter=INTERIOR_TYPES[this.type].counter;
    if(distance(player,counter)<(counter.radius??1.62)+.28){
      this.clear(time);
      return null;
    }
    if(!this.active){
      const plan=this.plans[this.index++%this.plans.length];
      const host=entries.find(e=>e.actor.id===plan.service.hostId);
      const guest=entries.find(e=>e.actor.id===plan.guestId);
      if(!host || !guest || host.speakingUntil>time || host.rainUntil>time ||
        blocksRoute(player,plan.service.outward) || blocksRoute(player,plan.service.returning)){
        this.nextAt=time+4;return null;
      }
      this.active={plan,host,guest,clock:0,wait:0,placed:false,
        motion:{actor:host.actor,built:host.built,prop:host.prop}};
      this.visual.set({id:"ambient-"+plan.guestId,kind:plan.kind,table:plan.table,
        service:plan.service,serviceAge:0,stage:"serving",singleServe:true},0);
      this.nextAt=time+19+(this.index%3)*3.2;
    }
    const a=this.active,s=a.plan.service,duration=a.clock*1000;
    const returnAt=s.outward.ms+1050;
    const onReturn=duration>=returnAt;
    const walking=duration<returnAt+s.returning.ms;
    const next=walking?sampleDateWalk(onReturn?s.returning:s.outward,
      (onReturn?duration-returnAt:duration)+dt*850,this.sample):null;
    if(a.host.rainUntil>time || a.host.speakingUntil>time){
      this.clear(time);return null;
    }
    if(next && distance(player,next)<CLEARANCE){
      a.wait+=dt;
      if(a.wait>1.6){this.clear(time);return null;}
    }else{a.wait=0;a.clock+=dt*.85;}
    const serving=this.visual.actorService(a.motion,a.clock);
    this.visual.tick(a.clock,null);
    a.placed=this.visual.onTable(a.clock);
    if(!serving && duration>returnAt+s.returning.ms+9500){
      this.clear(time);return null;
    }
    return serving?a.host:null;
  }
  guestGrip(entry,pose) {
    const a=this.active,table=this.visual.tableProps[0];
    if(a?.guest!==entry || !a.placed || !table)return;
    const lifting=pose.beat>.17;
    if(entry.prop)entry.prop.visible=lifting;
    table.dateFood.visible=!lifting;
  }
}
