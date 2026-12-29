import * as THREE from "three";
import {applyFurnitureSeat} from "./furniture-seat-pose.js";
import {dateSeatRigReady} from "./date-grips.js";
// Same validated floor/actual cushion split as dining dates. Never move the
// authoritative player or write a position checkpoint at the sofa.
export class HomeSeatVisual {
  set(seat) {
    if(!seat){this.stand();return;}
    if(this.active && this.seat?.id===seat.id)return;
    this.seat=seat;
    this.active=true;
    this.elapsed=0;
  }
  stand(){
    if(!this.active)return;
    this.active=false;
    this.standAt=this.elapsed;
    this.standingTime=0;
  }
  clear(){this.active=false;this.seat=null;this.elapsed=0;this.standingTime=0;}
  tick(dt,player){
    const seat=this.seat;
    if(!seat || !player?.interiorMode || !dateSeatRigReady(player.npc?.parts))return;
    if((this.elapsed>.43 && player.speed>.38) || player.isJumping || Math.hypot(player.x-seat.approach.x,player.z-seat.approach.z)>1.06){
      this.clear();return;
    }
    const delta=Math.min(.1,Math.max(0,dt));
    this.elapsed+=delta;
    if(!this.active)this.standingTime+=delta;
    const rise=this.active?0:THREE.MathUtils.smoothstep(this.standingTime,0,.32);
    const ease=THREE.MathUtils.smoothstep(this.active?this.elapsed:this.standAt,0,.43)*(1-rise);
    if(!this.active && rise===1){this.clear();return;}
    const g=player.group,lerp=THREE.MathUtils.lerp;
    g.position.set(lerp(g.position.x,seat.x,ease),lerp(g.position.y,seat.seat,ease),lerp(g.position.z,seat.z,ease));
    g.rotation.y+=Math.atan2(Math.sin(seat.heading-g.rotation.y),Math.cos(seat.heading-g.rotation.y))*ease;
    applyFurnitureSeat(player.npc.parts,seat.fit??{height:seat.seat,edge:.29},ease);
  }
}
