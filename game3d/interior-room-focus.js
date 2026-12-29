// Opt-in camera presentation for authored rooms. This module never changes
// colliders, actor routing, minigames or simulation. No plan opt-in, no effect.
const within=(r,x,z,pad=0)=>x>=r.minX-pad&&x<=r.maxX+pad&&z>=r.minZ-pad&&z<=r.maxZ+pad;
const up="mezzanine",ground="ground";
const levelOf=p=>p.level===up?up:ground;
const layerFloor=key=>key?.startsWith("up:")?up:ground;
const prefix=level=>level===up?"up:":"ground:";

export function localInteriorFollowDistance(rooms,player){
  if(!rooms?.length||!player)return null;
  const height=player.elevY??0;
  return rooms.find(r=>r.followDistance&&
    (r.level===up?height>=1.5:height<1.5)&&within(r,player.x,player.z,.07))?.followDistance??null;
}

export function roomFocusLayer(config,p){
  if(!config)return null;
  const floor=levelOf(p);
  if(p.type==="casinoMezzanine"||p.type==="casinoStair"||p.type==="steelColumn")return prefix(floor)+"structure";
  const room=config.rooms.find(r=>r.level===floor&&within(r,p.x,p.z,.105));
  if(room)return prefix(floor)+room.id;
  return prefix(floor)+"public";
}

const planeHit=(eye,target,y)=>{
  const dy=eye.y-target.y;
  if(Math.abs(dy)<.001)return null;
  const t=(y-target.y)/dy;
  return t>0&&t<1?{x:target.x+(eye.x-target.x)*t,z:target.z+(eye.z-target.z)*t}:null;
};

function wallHit(w,target,eye,margin){
  const ax=eye.x-target.x,az=eye.z-target.z,wx=w.x2-w.x1,wz=w.z2-w.z1;
  const qx=w.x1-target.x,qz=w.z1-target.z,det=ax*wz-az*wx;
  if(Math.abs(det)<.001)return false;
  const t=(qx*wz-qz*wx)/det,u=(qx*az-qz*ax)/det;
  if(t<=0||t>=1)return false;
  const edge=margin/Math.hypot(wx,wz), y=target.y+(eye.y-target.y)*t;
  return u>=-edge&&u<=1+edge&&y>=w.bottom-.08&&y<=w.top+margin;
}

export function makeRoomFocus(plan){
  const policy=plan.roomFocus;
  if(!policy)return null;
  const deck=plan.mezzanine;
  const box=deck&&{minX:deck.x-deck.w/2,maxX:deck.x+deck.w/2,minZ:deck.z-deck.d/2,maxZ:deck.z+deck.d/2};
  let floor=ground,active=null,deep=false,wide=false,deckCut=false;
  let player=null,eye=null,head=null,rightX=0,rightZ=0;
  const cuts=new WeakMap(),groupCuts=new Map();

  function update(p,camera,viewX,viewZ){
    player=p;
    if(!p){
      active=null;floor=ground;wide=deep=deckCut=false;eye=head=null;groupCuts.clear();
      return;
    }
    const y=p.elevY??0;
    if(deck&&y>deck.y-.17)floor=up;
    else if(!deck||y<deck.y-.43)floor=ground;

    if(active?.level!==floor||!within(active,p.x,p.z,.22))active=null;
    active??=policy.rooms.find(r=>r.level===floor&&within(r,p.x,p.z,-.075))??null;
    deep=Boolean(active&&within(active,p.x,p.z,deep?-.39:-.63));
    const finite=camera&&[camera.x,camera.y,camera.z].every(Number.isFinite);
    const dist=finite?Math.hypot(camera.x-p.x,camera.y-y,camera.z-p.z):Infinity;
    eye=dist<64?camera:{x:p.x+viewX*5.9,z:p.z+viewZ*5.9,y:y+4.6};
    head={x:p.x,y:y+.80,z:p.z};
    const distance=Math.hypot(eye.x-p.x,eye.y-y,eye.z-p.z);
    wide=distance>policy.farCamera-(wide?.52:0);
    rightX=viewZ;rightZ=-viewX;
    // Follow the *camera-to-avatar* segment, not just the player's XZ.
    // A distant camera can pass through the deck while the avatar is in
    // front of the balcony or inside a room beside it.
    if(box&&floor===ground&&head.y<deck.y-.36){
      const margin=deckCut?.38:.065;
      const points=[
        head,{...head,y:y+.34},
        {x:p.x+rightX*.53,y:y+.81,z:p.z+rightZ*.53},
        {x:p.x-rightX*.53,y:y+.81,z:p.z-rightZ*.53},
        {x:p.x-viewX*.88,y:y+.64,z:p.z-viewZ*.88},
      ];
      deckCut=points.some(t=>{
        const hit=planeHit(eye,t,deck.y-.105);
        return hit&&within(box,hit.x,hit.z,margin);
      });
    }else deckCut=false;
  }
  function allows(key){
    if(!key||!player)return true;
    if(layerFloor(key)===up&&deckCut)return false;
    if(active?.collection&&deep&&(wide||eye.z<head.z-.60)){
      const other=policy.rooms.find(r=>prefix(r.level)+r.id===key);
      if(other?.collection===active.collection&&other!==active)return false;
    }
    return true;
  }
  function cutWall(w){
    if(!head)return false;
    if(w.level===up&&deckCut)return true;
    if((w.level??ground)!==floor)return false;
    const k=cuts.get(w);
    // Some tables, trim and exits are visible through doorways on purpose.
    // Only the physical segments covering the actor, never a whole room
    // selected arbitrarily by azimuth, are eligible.
    const local=active||Math.hypot((w.x1+w.x2)*.5-head.x,(w.z1+w.z2)*.5-head.z)<7.0;
    const on=Boolean(local&&(wallHit(w,head,eye,k ? .28 : .083)||
      wallHit(w,{x:head.x+rightX*.39,y:head.y+.18,z:head.z+rightZ*.39},eye,k ? .26 : .08)||
      wallHit(w,{x:head.x-rightX*.39,y:head.y+.18,z:head.z-rightZ*.39},eye,k ? .26 : .08)));
    cuts.set(w,on);return on;
  }
  function cutGroup(id,walls){
    if(!head)return false;
    const k=groupCuts.get(id);
    // Commit the entire authored face in one decision, including the
    // opening, plaques and mounted lighting. Read the head as well as the
    // torso so a lintel never masks just the top half of the avatar.
    const points=[
      {...head,y:head.y+.55},head,{...head,y:head.y-.33},
      {x:head.x+rightX*.28,y:head.y+.31,z:head.z+rightZ*.28},
      {x:head.x-rightX*.28,y:head.y+.31,z:head.z-rightZ*.28},
    ];
    const on=walls.some(w=>points.some(t=>wallHit(w,t,eye,k ? .20 : .045)));
    groupCuts.set(id,on);
    return on;
  }
  function showCeiling(r){
    // Interior soffits are visible only from below inside their own room.
    // They never present a roof tile to a top-down or pulled-out camera.
    return Boolean(active===r&&eye&&eye.y<r.ceiling-.06&&!wide);
  }
  function actorVisibility(entries){
    if(!player)return;
    for(const {actor,built} of entries??[]){
      if(!actor.casinoGuest)continue;
      built.group.visible=allows(roomFocusLayer(policy,{x:actor.x,z:actor.z,level:(actor.elevY??0)>1.5?up:ground}));
    }
  }
  return {update,allows,cutWall,cutGroup,showCeiling,actorVisibility,
    layer:p=>roomFocusLayer(policy,p),get deckCut(){return deckCut;}};
}

