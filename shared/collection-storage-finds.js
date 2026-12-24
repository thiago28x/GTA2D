// Grounded rare finds in room pockets. The room/door/window tuple is the
// durable entitlement; re-entering the same door does not reroll the loot.
import { interiorRoom, interiorColliders, STOCKROOM } from "./interiors.js";
import { homePropSpec } from "./home-prop-catalog.js";
import { canPlayerMoveTo, DEFAULT_PLAYER_SPEC } from "./player-physics.js";

export const STORAGE_FIND_WINDOW_MS = 6 * 60 * 60 * 1000;
export const STORAGE_FIND_RANGE = 1.65;
export const STORAGE_FIND_TYPES = Object.freeze(["grocery","redbanHangar","bobGarage","fishPacking"]);
const WAREHOUSE_FIXTURES = new Set(["palletStack","steelShelf","garageRack","storageShelf","plasticTotes","fishCrates","dockCrate","toolChest"]);
const cache = new Map();
const RADIUS = DEFAULT_PLAYER_SPEC.radius;
const STEP = .25;
const opts = { interior:true, elevY:0 };
const walkable = (x,z,colliders,radius=RADIUS) =>
  canPlayerMoveTo(x,z,colliders,[],radius,0,opts);

export function storageFindWindow(ms=Date.now()){
  return Math.floor(ms/STORAGE_FIND_WINDOW_MS);
}

export const storageFindClaimKey=id=>"collection-storage:"+id;

function hash(text) {
  let value=2166136261;
  for(const char of String(text)) value=Math.imul(value^char.charCodeAt(0),16777619);
  return value>>>0;
}
const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<=r;
const localPoint=(p,u,v)=>{
  const c=Math.cos(p.heading??0),s=Math.sin(p.heading??0);
  return {x:p.x+u*c+v*s,z:p.z-u*s+v*c};
};
function fixtureCandidates(type) {
  if(type==="grocery")return STOCKROOM.pallets.map(({x,z,halfW,halfD})=>({x,z,w:halfW*2,d:halfD*2,heading:0}));
  const room=interiorRoom(type);
  return (room.props??[]).filter(p=>WAREHOUSE_FIXTURES.has(p.type)&&p.level!=="mezzanine"&&!(p.y>0.1))
    .map(p=>homePropSpec(p)).filter(Boolean);
}

function clearLine(a,b,colliders) {
  const length=Math.hypot(a.x-b.x,a.z-b.z);
  const n=Math.max(1,Math.ceil(length/.12));
  for(let i=1;i<=n;i++){
    if(!walkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,colliders,.09))return false;
  }
  return true;
}

function reachablePoints(room,colliders) {
  // The grid starts at the authored player spawn, not a hand-picked tile.
  // This also prevents an apparent pickup in a completely enclosed aisle.
  const {width,depth,centerZ=0,spawn}=room;
  const bounds=(x,z)=>Math.abs(x)<width/2 && Math.abs(z-centerZ)<depth/2;
  const visited=new Set(["0:0"]), queue=[[0,0]], points=[];
  if(!walkable(spawn.x,spawn.z,colliders))return points;
  for(let n=0;n<queue.length;n++){
    const [ix,iz]=queue[n],x=spawn.x+ix*STEP,z=spawn.z+iz*STEP;
    points.push({x,z});
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      const nx=ix+dx,nz=iz+dz,key=nx+":"+nz;
      if(visited.has(key))continue;
      visited.add(key);
      const xx=spawn.x+nx*STEP,zz=spawn.z+nz*STEP;
      if(bounds(xx,zz)&&walkable(xx,zz,colliders)&&walkable((x+xx)/2,(z+zz)/2,colliders))queue.push([nx,nz]);
    }
  }
  return points;
}

/** Actual reachable positions beside the current room's storage geometry. */
export function storageFindSpots(type) {
  if(!STORAGE_FIND_TYPES.includes(type))return [];
  if(cache.has(type))return cache.get(type);
  const room=interiorRoom(type), colliders=interiorColliders(type), points=reachablePoints(room,colliders);
  const spots=[];
  for(const fixture of fixtureCandidates(type)){
    const {w,d}=fixture;
    for(const side of [-1,1])for(const f of [-.24,0,.24])for(const axis of ["x","z"]){
      const pad=.58;
      const spot=axis==="x"?localPoint(fixture,side*(w/2+pad),d*f):localPoint(fixture,w*f,side*(d/2+pad));
      spot.heading=(fixture.heading??0)+(axis==="x"?Math.PI/2:0);
      // A find should not sit in the retail room, at the exit ring, or up
      // on the hangar's stairs/deck where its floor height would differ.
      if(type==="grocery"&&spot.z>STOCKROOM.partitionZ-.55)continue;
      if(near(spot,room.exit,room.exit.radius+.75))continue;
      const mezz=room.mezzanine;
      if(mezz){
        const s=mezz.stairs;
        if(Math.abs(spot.x-s.x)<s.w/2+.65&&Math.abs(spot.z-s.z)<s.d/2+.65)continue;
      }
      if(!walkable(spot.x,spot.z,colliders,.50))continue;
      if(spots.some(p=>near(p,spot,.46)))continue;
      if(!points.some(p=>near(spot,p,.45)&&clearLine(p,spot,colliders)))continue;
      spots.push(Object.freeze(spot));
    }
  }
  const result=Object.freeze(spots);cache.set(type,result);
  return result;
}

/** One find per actual eligible door per UTC six-hour window. Claimed IDs
 * can be either raw drop ids (live set) or persistent player-flag keys. */
export function storageFindsForVisit(visit,now=Date.now(),claimedSet=new Set()) {
  if(!visit||!STORAGE_FIND_TYPES.includes(visit.type)||typeof visit.doorId!=="string"||
      !visit.doorId||!Number.isFinite(now)||now<0)return [];
  const window=storageFindWindow(now);
  const id="storage-find:"+visit.doorId+":"+window;
  if(claimedSet?.has?.(id)||claimedSet?.has?.(storageFindClaimKey(id)))return [];
  const spots=storageFindSpots(visit.type);
  if(!spots.length)return [];
  const h=hash(visit.type+":"+visit.doorId+":"+window);
  const roll=hash(id+":variant")%100;
  const itemId=roll<65?"catalyticConverter":roll<90?"catalyticConverterSport":"catalyticConverterVintage";
  const p=spots[h%spots.length];
  return [{id,itemId,x:p.x,z:p.z,y:0,heading:p.heading,window}];
}

export function storageFindInRange(find,position,obstacles=[]) {
  if(!find||!position||![position.x,position.z,find.x,find.z].every(Number.isFinite))return false;
  if(Math.abs((position.elevY??0)-(find.y??0))>.4||!near(find,position,STORAGE_FIND_RANGE))return false;
  return clearLine(position,find,obstacles);
}
