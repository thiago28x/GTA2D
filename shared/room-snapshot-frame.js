import { SpatialGrid } from "./spatial-grid.js";
import { packPedestrian } from "./police-wire.js";

// One synchronous broadcast observes a single authoritative world state.
// Keep caches strictly frame-local: no reuse across ticks or viewers' own
// crime timers, private interiors, story ownership or observation cadence.
export function createSnapshotFrame(observerCount = 4) {
  return {
    playerRows:new Map(),
    playerMetas:new Map(),
    vehicleRows:new Map(),
    vehicleMetas:new Map(),
    denseViewers:new Set(),
    encodedRows:null,
    police:{people:null,unitRows:new Map(),observerCount},
  };
}

// Global NPC data is the same for every observer, but visibility and send
// cadence are not. Use the original list index, never a wire/NPC id, so
// ordering and even a transient duplicate entity id remain identical.
export function visiblePedestrianRows(police,player,nearby,radius,frame) {
  // Per-viewer only. Never add invited contacts to the public simulation
  // or frame cache, or show the same contact twice near her street spawn.
  const guest=police.room?.companions?.privateFollower?.(player);
  const visible=n=>(!guest || n.companionId!==guest.companionId) && nearby(n);
  const withGuest=rows=>{
    if(guest && nearby(guest))rows.push(packPedestrian(guest));
    return rows;
  };
  if(!frame)return withGuest(police.people.npcs.concat(police.fallenResponders,police.overboardPilots,police.people.wildlife??[])
    .filter(n=>!n.dispatched&&!n.companionHidden&&visible(n)).map(packPedestrian));
  if(!frame.people){
    const entities=police.people.npcs.concat(police.fallenResponders,police.overboardPilots,police.people.wildlife??[])
      .filter(n=>!n.dispatched&&!n.companionHidden);
    const grid=entities.length>=48&&frame.observerCount>=8?new SpatialGrid(32):null;
    if(grid)for(let i=0;i<entities.length;i++){
      const n=entities[i];
      if(Number.isFinite(n.x)&&Number.isFinite(n.z))grid.upsert(i,n.x,n.z);
    }
    frame.people={entities,grid,rows:new Array(entities.length)};
  }
  const {entities,grid,rows}=frame.people;
  const result=[];
  // A tiny conservative margin avoids squared-distance vs Math.hypot
  // rounding at the boundary; the original strict predicate decides.
  const append=i=>{
    const person=entities[i];
    if(!visible(person))return;
    if(!rows[i])rows[i]=packPedestrian(person);
    result.push(rows[i]);
  };
  if(grid){
    const ids=grid.queryRadius(player.x,player.z,radius+1e-6);
    ids.sort((a,b)=>a-b);
    for(const id of ids)append(id);
  }else for(let i=0;i<entities.length;i++)append(i);
  return withGuest(result);
}

// The same public entity rows are commonly visible in many players' frames.
// Serialize each row once, then assemble the JSON arrays from those already
// escaped strings. All personal fields and unexpected future keys still
// go through normal JSON.stringify; never interpolate unescaped data.
function encodeRows(rows,frame) {
  if(!Array.isArray(rows))return JSON.stringify(rows);
  const cache=frame.encodedRows??=new WeakMap();
  const encoded=new Array(rows.length);
  for(let i=0;i<rows.length;i++){
    const row=rows[i];
    let value=row&&typeof row==="object"?cache.get(row):undefined;
    if(value===undefined){
      value=JSON.stringify(row)??"null";
      if(row&&typeof row==="object")cache.set(row,value);
    }
    encoded[i]=value;
  }
  return "["+encoded.join(",")+"]";
}

export function encodeRoomSnapshot(snapshot,frame) {
  if(!frame||!snapshot.police||!Array.isArray(snapshot.players)||!Array.isArray(snapshot.vehicles))
    return JSON.stringify(snapshot);
  const {police,players,vehicles,...personal}=snapshot;
  const {units,people,...policePersonal}=police;
  const append=(base,key,value)=>base+(base.length>1?",":"")+key+":"+value;
  let policeJson=JSON.stringify(policePersonal).slice(0,-1);
  if(units!==undefined)policeJson=append(policeJson,'"units"',encodeRows(units,frame));
  if(people!==undefined)policeJson=append(policeJson,'"people"',encodeRows(people,frame));
  policeJson+="}";
  let body=JSON.stringify(personal).slice(0,-1);
  body=append(body,'"police"',policeJson);
  body=append(body,'"players"',encodeRows(players,frame));
  return append(body,'"vehicles"',encodeRows(vehicles,frame))+"}";
}
