import {isWardrobeFixture} from "./home-wardrobe.js";
import {fixtureSeat} from "./furniture-seating.js";
import { interiorRoom, isHomeInterior } from "./interiors.js";
import { homePropSpec,mountHomeFixture,homeKitchenContacts,isHomeTelevision } from "./home-prop-catalog.js";
import { insideWalkable, dateRoute } from "./date-venues.js";
import { homeRouteColliderQuery } from "./home-route-probe.js";

export const HOME_VISIT_TRUST = 12;
export const HOME_VISIT_ARRIVAL_MS = 3_200;
export const HOME_GUEST_RADIUS = .23;

// Furniture affordances, not items or recipes. NPC routines never spend, grant,
// consume, or move a player's inventory. Local +Z is the furniture front.
const action = (id, need, seconds, options = {}) => Object.freeze({id,need,ms:seconds*1000,...options});
export const HOME_ACTIONS = Object.freeze({
  fridge: action("fridge","snack",5,{hand:"cooler",cue:"home_fridge"}),
  cook: action("cook","snack", 26,{hand:"spoon",cue:"home_cook"}),
  prep: action("prep","snack", 21,{hand:"spoon",cue:"home_prep"}),
  dishes: action("dishes","tidy", 15,{hand:"dishBrush"}),
  relax: action("relax","rest", 21,{seated:true,cue:"home_relax"}),
  read: action("read","curiosity", 23,{seated:true,hand:"book",cue:"home_read"}),
  browse: action("browse","curiosity", 12),
  watch: action("watch","rest", 32,{seated:true,hand:"remote",cue:"home_watch"}),
  snack: action("snack","snack", 14,{hand:"meal",seated:true}),
  wipe: action("wipe","tidy", 13,{hand:"cloth",cue:"home_wipe"}),
  sleep: action("sleep","rest",38,{mounted:true}),
  wardrobe: action("wardrobe","curiosity",12),
  shower: action("shower","tidy",9,{mounted:true}),
  toilet: action("toilet","rest",5,{seated:true}),
  washFace: action("washFace","tidy",8),
  freshen: action("freshen","tidy",6,{cue:"home_mirror"}),
  laundry: action("laundry","tidy", 14,{cue:"home_laundry"}),
  admire: action("admire","curiosity",5,{cue:"home_art"}),
  water: action("water","tidy", 12,{hand:"water",cue:"home_water"}),
  tinkering: action("tinkering","curiosity", 16,{cue:"home_bench"}),
});
const kitchen = ["cook","prep","dishes"];
const seats = ["relax","read","watch","snack"];
const propActions = Object.freeze({
  fridge:["fridge"], kitchenRun:kitchen, trailerGalley:kitchen,
  sofa:seats, loungeChair:seats, trailerBench:seats, entryBench:["relax","read"],
  bookshelf:["browse"], storageShelf:["browse"], coffeeTable:["wipe"],
  diningSet:["wipe"], patioSet:["wipe"], vanity:["freshen","washFace"],
  bed:["sleep"], trailerBunk:["sleep"], wardrobe:["wardrobe"], shower:["shower"], toilet:["toilet"],
  washerDryer:["laundry"], artwork:["admire"], boatingBoard:["admire"],
  plant:["water"], snakePlant:["water"], parlorPalm:["water"],
  workbench:["tinkering"], tackleRack:["browse"],
});
const cache = new Map();
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const toWorld = (p,x,z) => {
  const h=p.heading??0,c=Math.cos(h),s=Math.sin(h);
  return {x:p.x+c*x+s*z,z:p.z-s*x+c*z};
};
const headingTo = (a,b)=>Math.atan2(b.x-a.x,b.z-a.z);

export function homeTrustsVisitor(relationship) {
  return relationship?.flags?.companionRide === true && Number.isFinite(relationship.trust) &&
    relationship.trust >= HOME_VISIT_TRUST;
}
function floorContains(floor,p) {
  if(!floor.polygon) {
    const h=floor.heading??0,c=Math.cos(h),s=Math.sin(h),x=p.x-floor.x,z=p.z-floor.z;
    return Math.abs(x*c-z*s)<=floor.w*.5 && Math.abs(x*s+z*c)<=floor.d*.5;
  }
  let inside=false;
  for(let i=0,j=floor.polygon.length-1;i<floor.polygon.length;j=i++){
    const [x,z]=floor.polygon[i],[u,v]=floor.polygon[j];
    if((z>p.z)!==(v>p.z) && p.x<(u-x)*(p.z-z)/(v-z)+x)inside=!inside;
  }
  return inside;
}
export function homeCanStand(visit,p,radius=HOME_GUEST_RADIUS,colliders=visit?.obstacles) {
  if(!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || !isHomeInterior(visit?.type))return false;
  const {floors}=interiorRoom(visit.type);
  // Walkable rooms may be a concave union (angled garages, lanai). Never
  // route a guest over the cutaway void merely because the AABB includes it.
  const garageMats=interiorRoom(visit.type).garageMats??[];
  return floors?.some(f=>floorContains(f,p)) && !garageMats.some(mat=>{
    const h=mat.heading??0,c=Math.cos(h),s=Math.sin(h),x=p.x-mat.x,z=p.z-mat.z;
    return Math.abs(x*c-z*s)<mat.w*.55+radius && Math.abs(x*s+z*c)<mat.d*.72+radius;
  }) && insideWalkable(visit,p,radius,null,colliders);
}

function adjacent(type,p,x,seat,actionId,contact=null) {
  const room=interiorRoom(type), visit={type,obstacles:room.colliders,cast:[]};
  const points=[];
  const add=(a,b)=>{
    const pos=toWorld(p,a,b);
    // Sidesteps work for most actions, but not if the spoon would miss
    // the dish altogether. Don't make the player watch a fake air stir.
    if(contact && Math.hypot(a-contact.x,b-contact.z)>(actionId==="dishes"?.65:.625))return;
    if(["sleep","shower","toilet","washFace","wardrobe","water"].includes(actionId) && !clearSight(room,pos,p))return;
    if(actionId==="washFace" && Math.hypot(a,b-.024)>.726)return;
    if(homeCanStand(visit,pos,.32) && !points.some(pt=>distance(pt,pos)<.12))points.push(pos);
  };
  if(actionId==="sleep"){
    // Approach from beside the mattress where possible, not through its headboard.
    for(const z of [0,p.d*.22,-p.d*.19])for(const side of [-1,1])add(side*(p.w/2+.37),z);
    for(const side of [0,-.29,.29])add(side,p.d/2+.36);
    return Object.freeze(points.slice(0,6));
  }
  if(actionId==="water"){
    // Round pots have no "back": a plant in a corner can be tended from
    // whichever side is open. Never move the authored prop or its collider.
    for(const margin of [.37,.41,.34]){
      for(let i=0;i<24 && points.length<4;i++){
        const a=i*Math.PI/12;
        add(Math.sin(a)*(p.w/2+margin),Math.cos(a)*(p.d/2+margin));
      }
    }
    return Object.freeze(points.slice(0,4));
  }
  if(actionId==="admire"){
    // Read a print from a natural viewing distance using its actual mounted
    // orientation; touching a wall directly should not be the only option.
    for(const distance of [.72,.99,1.22,1.49,1.76,2.03])for(const side of [0,-.25,.25,-.47,.47,-.69,.69]){
      const view=toWorld(p,side,p.d*.5+distance);
      if(clearSight(room,view,toWorld(p,0,p.d*.5+.12)))add(side,p.d*.5+distance);
    }
    return Object.freeze(points.slice(0,4));
  }
  // Some bathrooms have a basin directly in front of the toilet. Keep a
  // sideways transfer available on the open side of the seat.
  if(actionId==="toilet"){
    for(const sign of [-1,1])for(const z of [.08,.17,0,.35,.57,.76,.82])
      add(sign*(p.w/2+.33),z);
  }
  if(actionId==="washFace"){
    for(const offset of [.34,.32])for(const x of [0,-.20,.20,-.46,.46,-.50,.50])add(x,p.d/2+offset);
    return Object.freeze(points.slice(0,4));
  }
  const forWork=Boolean(contact);
  for(const forward of forWork?[.30,.39,.47]:[.36,.47]){
    for(const side of [0,-.20,.20,-.40,.40,-.54,.54]){
      // A cook can step diagonally around a counter corner, but still stands
      // within arm's reach of her worktop, not on another furniture anchor.
      if(Math.abs(x+side)>p.w/2+.20)continue;
      add(x+side,p.d/2+forward);
      if(points.length>=4)break;
    }
    if(points.length>=4)break;
  }
  if((seat && p.type!=="shower" || p.type==="fridge") && points.length<2){
    for(const side of [-1,1]){
      for(const z of [p.d*.34,p.d*.58,p.d*.79]){
        add(side*(p.w/2+.37),z);
        if(points.length>=4)break;
      }
    }
  }
  return Object.freeze(points);
}
function seatFor(p) {
  // These mounted routine poses are not traditional upright seats.
  if(p.type==="bed")return {x:-p.w*.20,z:p.d*.05,y:p.h*.684+.01};
  if(p.type==="trailerBunk")return {x:0,z:p.d*.06,y:.39};
  if(p.type==="shower")return {x:p.w*.10,z:0,y:.078};
  // Put the rig on the real cushion (or porcelain), not a fraction of the
  // overall furniture height, which includes backrests and storage cubbies.
  const x=p.type==="sofa" && p.w>1.3 ? -(p.w-2*Math.min(.24,p.w*.18))*.23 : 0;
  const z=p.d*({toilet:.135,trailerBench:.06,entryBench:.04}[p.type]??.08);
  const fit=fixtureSeat(p,x,z);
  return fit?{x,z,y:fit.height,fit}:null;
}
function clearSight(room,from,to) {
  for(let i=1;i<12;i++){
    const f=i/12,point={x:from.x+(to.x-from.x)*f,z:from.z+(to.z-from.z)*f};
    if(room.walls?.some(w=>wallDistance(w,point)<.08))return false;
  }
  return true;
}
export const homeSharesSight=(type,a,b)=>isHomeInterior(type) && clearSight(interiorRoom(type),a,b);
function nearTv(type,seat,p,all) {
  const room=interiorRoom(type);
  return all.filter(o=>isHomeTelevision(o.type) && distance(seat,o)<=5.5)
    .filter(o=>{
      // Face the screen only if the seat actually looks that way and
      // there's no partition separating the sofa from the glass.
      const h=p.heading??0, angle=headingTo(seat,o)-h;
      if(Math.cos(angle)<.48)return false;
      const arm=toWorld(o,0,o.d/2+.22);
      return clearSight(room,seat,arm) && room.floors?.some(f=>floorContains(f,arm));
    })
    .sort((a,b)=>distance(a,seat)-distance(b,seat))[0]??null;
}
function wallDistance(w,p){
  if(w.entryDoor || w.door || w.kind==="rail")return Infinity;
  const dx=w.x2-w.x1,dz=w.z2-w.z1;
  const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.z-w.z1)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-w.x1-dx*t,p.z-w.z1-dz*t);
}

export const homeFixtureId = index => "furniture:"+index;

export function homeFurnitureSites(type) {
  if(!isHomeInterior(type))return [];
  if(cache.has(type))return cache.get(type);
  const room=interiorRoom(type);
  const specs=(room.props??[]).map((p,i)=>{
    const spec={...homePropSpec(p),id:homeFixtureId(i)};
    return room.rooms?mountHomeFixture(spec,room.walls):spec;
  });
  const sites=[];
  for(const p of specs){
    const actions=isWardrobeFixture(room,p)?propActions.wardrobe:propActions[p.type];
    if(!actions)continue;
    const kitchen=homeKitchenContacts(p);
    for(const id of actions){
      const action=HOME_ACTIONS[id];
      const mount=action.seated || action.mounted ? seatFor(p):null;
      const contact=id==="cook"?kitchen?.pan:id==="dishes"?kitchen?.sink:id==="prep"?kitchen?.prep:null;
      const x=mount?.x??contact?.x??0;
      const approach=adjacent(type,p,x,mount,id,contact);
      if(!approach.length)continue;
      const focal=toWorld(p,x,contact?.z??(id==="water"?0:p.d*.12));
      const workPoint=contact&&Object.freeze({...focal,y:(p.y??0)+contact.y+(id==="cook"?.062:id==="prep"?.047:0)});
      const seat=mount && {...toWorld(p,x,mount.z),seat:mount.fit?.height??(mount.y+(p.y??0)),heading:p.heading??0,fit:mount.fit};
      const tv=id==="watch" ? nearTv(type,seat,p,specs) : null;
      if(id==="watch" && !tv)continue;
      const litCorner=id==="read" && specs.some(o=>o.light && o.type!=="utilityLamp" &&
        distance(seat,o)<Math.min(2.05,o.light.radius*.83) && clearSight(room,seat,o));
      sites.push(Object.freeze({id:p.id+":"+id,fixtureId:p.id,triggers:tv?.id??p.id,fixtureType:p.type,
        action,approach, target:focal,litCorner,workPoint,seat:seat&&{
          ...seat,heading:tv?seat.heading+Math.max(-.29,Math.min(.29,
            Math.atan2(Math.sin(headingTo(seat,tv)-seat.heading),Math.cos(headingTo(seat,tv)-seat.heading)))):seat.heading,
        }}));
    }
  }
  const result=Object.freeze(sites);
  cache.set(type,result);
  return result;
}

export function homeRoute(visit,from,to,extraWalkable=null) {
  const radius=HOME_GUEST_RADIUS+.015;
  const obstacles=visit?.obstacles;
  let candidates=null;
  return dateRoute(visit,from,to,HOME_GUEST_RADIUS,p=>
    homeCanStand(visit,p,radius,candidates?.(p.x,p.z)??obstacles) && (!extraWalkable || extraWalkable(p)),
    ()=>{candidates=homeRouteColliderQuery(obstacles,radius);});
}
export function homeApproachNear(type,pos,point,radius=.63) {
  if(!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z) || distance(pos,point)>radius)return false;
  const walls=interiorRoom(type).walls;
  return !walls?.some(w=>[.25,.5,.75].some(f=>wallDistance(w,{
    x:pos.x+f*(point.x-pos.x),z:pos.z+f*(point.z-pos.z),
  })<.12));
}
export function fridgeAt(type,pos) {
  return homeFurnitureSites(type).find(site=>site.action.id==="fridge" &&
    site.approach.some(point=>homeApproachNear(type,pos,point)))??null;
}

const interests = Object.freeze({
  quiet:{read:3,relax:1.8,admire:2},
  carnival:{watch:2,fridge:2.2,cook:1.5},
  crateDigger:{watch:3,read:1.8,browse:1.45},
  foodie:{cook:3.1,prep:2.35,fridge:2.6,snack:2.2},
  daydreamer:{admire:3,read:2,water:1.7},
  competitor:{tinkering:2.7,dishes:1.7,laundry:1.5},
});
export function createHomeRoutineState(now,random=Math.random) {
  return {needs:Object.fromEntries(["snack","rest","curiosity","tidy"].map(k=>[k,.28+random()*.45])),
    recent:[],nextAt:now+1700,spokenAt:-Infinity};
}
// Time of day gently changes what looks natural; nothing disappears or
// becomes a lockout. Keep explicit asks available on either side of midnight.
const momentWeights=Object.freeze({
  daylight:{sleep:.34,washFace:1.42,wardrobe:1.25,fridge:1.27,prep:1.23,water:1.34,admire:1.16},
  evening:{cook:1.39,watch:1.44,snack:1.25},
  quiet:{sleep:2.35,read:1.53,relax:1.61,watch:1.15,laundry:.64,tinkering:.76},
});
export function homeMoment(time) {
  if(!Number.isFinite(time))return null;
  const value=((time%1)+1)%1;
  return value<.22 || value>=.89 ? "quiet" : value>=.73 ? "evening" : "daylight";
}
export function homeSiteWeight(state,site,persona,position,moment=null) {
  if(state.recent[0]===site.action.id && state.recent.length>0)return 0;
  const need=state.needs[site.action.need]??0.4;
  const lampBoost=site.litCorner && ["quiet","daydreamer"].includes(persona) ? (moment==="quiet"?1.62:1.22):1;
  const score=(.14+need)**2*(interests[persona]?.[site.action.id]??1)*(momentWeights[moment]?.[site.action.id]??1)*lampBoost;
  return score * (state.recent.includes(site.action.id)?.26:1) / (1 + distance(position,site.approach[0])*.085);
}
const followUps=Object.freeze({
  sleep:{default:["washFace","wardrobe"]},
  shower:{default:["wardrobe"]},
  toilet:{default:["washFace"]},
  cook:{foodie:["snack"],competitor:["dishes"],default:["dishes"]},
  prep:{foodie:["snack"],default:["dishes"]},
  fridge:{foodie:["cook","prep","snack"],default:["relax"]},
  browse:{quiet:["read"],crateDigger:["watch","read"],daydreamer:["admire"]},
  water:{daydreamer:["admire"],default:["wipe"]},
  dishes:{competitor:["tinkering"]},
});
export function homeFollowup(state,action,persona,roll,options=null){
  const candidates=followUps[action];
  if(!candidates || roll>=(candidates[persona] ? .42 : .24))return null;
  return (candidates[persona]??candidates.default??[]).find(id=>
    !state.recent.includes(id) && (!options || options.some(site=>site.action.id===id)))??null;
}
export function homeRoutineDone(state,action,now,roll=.5) {
  for(const key of Object.keys(state.needs))state.needs[key]=Math.min(1,state.needs[key]+.12);
  state.needs[action.need]=Math.max(.07,state.needs[action.need]-.59);
  state.recent=[action.id,...state.recent.filter(id=>id!==action.id)].slice(0,4);
  state.nextAt=now+1300+1600*roll;
}
