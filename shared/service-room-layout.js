// Mission-location architecture only. The shared furniture catalog owns the
// footprints. Room data can be authored without importing Three.js.
import {homePropCollisionSpec} from "./home-prop-catalog.js";
import {defaultFurnitureLayout,furnitureOffset,furnitureRotY,sameFurnitureOffset,EMPTY_FURNITURE_OFFSET,parseFurnitureDupId} from "./interior-furniture-layout.js";

export const serviceProp=(type,x,z,heading=0,extra={})=>({type,x,z,heading,...extra});
export const segment=(x1,z1,x2,z2,extra={})=>({x1,z1,x2,z2,...extra});
export const zone=(x,z,w,d,finish,color)=>({x,z,w,d,finish,color});

// The outdoor stilt-deck physics already handles an elevated platform and
// stair ramp. Use the same pure-data contract for an indoor mezzanine,
// with a strict stair-height transition so ground movement cannot snap up
// through the side of a flight. Coordinates are relative to the stair.
function mezzanineCollider(level,props,partitions){
  const s=level.stairs,halfW=s.w/2,halfD=s.d/2;
  const rel=(x,z,w,d)=>({minX:x-s.x-w/2,maxX:x-s.x+w/2,minZ:z-s.z-d/2,maxZ:z-s.z+d/2});
  const deck=rel(level.x,level.z,level.w,level.d);
  const obstacles=props.flatMap(o=>{
    const p=homePropCollisionSpec(o);
    const elevated=p.solid&&p.level==="mezzanine";
    const column=p.type==="steelColumn"&&p.h>level.y+.30&&Math.abs(p.x-level.x)<level.w/2&&Math.abs(p.z-level.z)<level.d/2;
    if(!elevated&&!column)return [];
    const c=Math.abs(Math.cos(p.heading??0)),sin=Math.abs(Math.sin(p.heading??0));
    return [rel(p.x,p.z,p.w*c+p.d*sin,p.w*sin+p.d*c)];
  });
  // Upstairs walls are deck obstacles only; the ground floor underneath stays open.
  for(const w of partitions)if(w.level==="mezzanine"){
    const t=.16, dx=w.x2-w.x1,dz=w.z2-w.z1,len=Math.hypot(dx,dz);
    if(len>.06)obstacles.push(rel((w.x1+w.x2)/2,(w.z1+w.z2)/2,
      Math.abs(dx)+t*Math.abs(dz)/len,Math.abs(dz)+t*Math.abs(dx)/len));
  }
  const landing={minX:-halfW+.11,maxX:halfW-.11,minZ:-halfD-.55,maxZ:-halfD+.035};
  const stair={
    topY:level.y,dirX:0,dirZ:1,
    minX:-halfW,maxX:halfW,minZ:-halfD-.55,maxZ:halfD+.48,
    rampMinX:-halfW,rampMaxX:halfW,rampMinZ:-halfD,rampMaxZ:halfD+.48,
    rampStart:-halfD,rampEnd:halfD,landing,
  };
  const boundRadius=Math.max(...[deck.minX,deck.maxX].flatMap(x=>[deck.minZ,deck.maxZ].map(z=>Math.hypot(x,z))),s.d);
  return {x:s.x,z:s.z,halfW,halfD,rotY:0,body:{halfW,halfD,offsetZ:0},
    platform:{floorY:level.y,deck,stairs:[stair],deckObstacles:obstacles,boundRadius,strictStairHeight:true}};
}

export function serviceRoom(options){
  const {
    label,width,depth,wallHeight=3,entryX=0,entryWidth=1.3,previewElevation=.84,previewAzimuth=.35,
    palette={},style="industrial",props:source=[],partitions=[],zones=[],signs=[],regions=[],
    exterior=null,mezzanine=null,cinemaPrivacy=null,floorProfile=null,perimeter=null,roomFocus=null,floorExtensions=[],swingDoors=[],
    furnitureLayoutId=null,furnitureOverrides=furnitureLayoutId?defaultFurnitureLayout(furnitureLayoutId):null,
  }=options;
  const applyFurnitureOffset=p=>{
    if(!p.editId)return p;
    const offset=furnitureOffset(furnitureLayoutId,p.editId,furnitureOverrides);
    return sameFurnitureOffset(offset,EMPTY_FURNITURE_OFFSET)?p:{...p,x:p.x+offset[0],z:p.z+offset[1],heading:(p.heading??0)+furnitureRotY(offset)};
  };
  const props=furnitureLayoutId?source.map(applyFurnitureOffset):source;
  if(furnitureLayoutId&&furnitureOverrides){
    for(const [id,offset] of Object.entries(furnitureOverrides)){
      const dup=parseFurnitureDupId(id);
      if(!dup)continue;
      const base=source.find(p=>p.editId===dup.sourceId);
      if(!base)continue;
      props.push({...base,editId:id,x:base.x+offset[0],z:base.z+offset[1],heading:(base.heading??0)+furnitureRotY(offset)});
    }
  }
  const hw=width/2,hd=depth/2, t=.16;
  const outer=perimeter??[
    segment(-hw,-hd,hw,-hd,{side:"rear"}),
    segment(-hw,-hd,-hw,hd,{side:"left"}),
    segment(hw,-hd,hw,hd,{side:"right"}),
    segment(-hw,hd,entryX-entryWidth/2,hd,{side:"front"}),
    segment(entryX+entryWidth/2,hd,hw,hd,{side:"front"}),
  ];
  const walls=[...outer.filter(w=>!w.threshold),...partitions.map(p=>({...p,side:"partition"}))]
    .filter(w=>Math.hypot(w.x2-w.x1,w.z2-w.z1)>.06);
  const collision=(x,z,halfW,halfD,rotY=0)=>({x,z,halfW,halfD,rotY,body:{halfW,halfD,offsetZ:0}});
  const wallCollision=w=>{
    const dx=w.x2-w.x1,dz=w.z2-w.z1;
    return collision((w.x1+w.x2)/2,(w.z1+w.z2)/2,Math.hypot(dx,dz)/2,t/2,Math.atan2(-dz,dx));
  };
  // The visual front entry is a cutaway threshold. As in the other private
  // interiors, leaving uses the ring rather than walking off the floor.
  const hull=perimeter?perimeter.map(wallCollision):[collision(0,hd+t/2,hw+t,t/2),collision(0,-hd-t/2,hw+t,t/2),
    collision(-hw-t/2,0,t/2,hd+t),collision(hw+t/2,0,t/2,hd+t)];
  const furnishing=props.map(p=>{
    const spec=homePropCollisionSpec(p);
    if(!spec)throw Error("Unknown service room prop: "+p.type);
    return spec;
  }).filter(p=>p.solid&&p.level!=="mezzanine"&&!(mezzanine&&p.type===(mezzanine.stairType??"steelStair"))).map(p=>collision(p.x,p.z,p.w/2,p.d/2,p.heading??0));
  // Additional floor patches keep the main room frame (entrance and upper
  // storeys) where it was. An overview can fit the full connected plan.
  const minX=Math.min(-hw,...floorExtensions.map(r=>r.minX)),maxX=Math.max(hw,...floorExtensions.map(r=>r.maxX));
  const minZ=Math.min(-hd,...floorExtensions.map(r=>r.minZ)),maxZ=Math.max(hd,...floorExtensions.map(r=>r.maxZ));
  const viewBounds=floorExtensions.length?Object.freeze({
    width:maxX-minX,depth:maxZ-minZ,centerX:(minX+maxX)*.5,centerZ:(minZ+maxZ)*.5,
  }):undefined;
  return Object.freeze({label,width,depth,wallHeight,entryX,entryWidth,palette,style,props,walls,zones,signs,
    regions:furnitureLayoutId?regions.map(applyFurnitureOffset):regions,exterior,mezzanine,
    ...(furnitureLayoutId?{furnitureLayoutId,furnitureSource:source,
      withFurnitureOffsets:offsets=>serviceRoom({...options,furnitureOverrides:offsets})}:{}),
    ...(viewBounds?{floorExtensions,viewBounds}:{}),...(swingDoors.length?{swingDoors}:{}),
    ...(cinemaPrivacy?{cinemaPrivacy}:{}),...(floorProfile?{floorProfile}:{}),...(roomFocus?{roomFocus}:{}),
    previewElevation,previewAzimuth,
    spawn:Object.freeze({x:entryX,z:hd-.82,heading:Math.PI}),
    exit:Object.freeze({x:entryX,z:hd-.52,radius:Math.min(1.05,entryWidth*.69)}),
    colliders:Object.freeze([...hull,...partitions.filter(w=>w.level!=="mezzanine"&&w.collision!==false).map(wallCollision),...furnishing,...(mezzanine?[mezzanineCollider(mezzanine,props,partitions)]:[])]),
  });
}
