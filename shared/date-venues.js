import {BAR_COUNTER_SURFACE_Y,BAR_LAYOUTS} from "./bar-layouts.js";
import {GATOR_GALS_ROOM} from "./gator-gals-room.js";
import {SHOP_COUNTER, interiorRoom} from "./interiors.js";
import {canPlayerMoveTo} from "./player-physics.js";
import {legacySeat} from "./furniture-seating.js";

const d = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const facing = (from,to) => Math.atan2(to.x-from.x,to.z-from.z);
const point = (x,z) => ({x,z});
const place = (x,z,fit,heading,ax,az) => ({x,z,seat:fit.height,fit,heading,approach:point(ax,az)});
const cafeSeat=legacySeat("diner",.50), boothSeat=legacySeat("gatorGals",.4915);
const saloonStool=legacySeat("bar",.86), tropicalStool=legacySeat("tikiBar",.888);
const venue = (key,name,building,type,favorite,items,pairs,dance=null) =>
  Object.freeze({key,name,doorId:"door:"+building,type,favorite,items:Object.freeze(items),pairs:Object.freeze(pairs),dance});
const pair = (id,player,partner,x,z,y,serve,props=null) => ({id,player,partner,
  surface:{x,z,y},serve,props});
const cafe = [-2.4,0,2.4].map(x=>pair("cafe-"+x,
  place(x,1.75,cafeSeat,Math.PI,x+1.04,1.90),
  place(x,.05,cafeSeat,0,x+.73,.02), x,.9,.84,point(x-.90,.9)));
const counterPair = (id,x1,x2,z,y,barZ,barY,staff,approachZ=z+.92) =>
  pair(id,place(x2,z,y,Math.PI+.24,x2,approachZ),
    place(x1,z,y,Math.PI-.24,x1,approachZ), (x1+x2)/2,barZ,barY,staff,
    [point(x2,barZ),point(x1,barZ)]);
const browsePair=(id,player,partner,heading)=>pair(id,
  {...player,seat:0,heading,approach:player},
  {...partner,seat:0,heading,approach:partner},
  partner.x,partner.z,0,partner);
const browseVenue=(key,name,building,type,choices,pairs)=>Object.freeze({
  ...venue(key,name,building,type,"browse",choices,pairs),mode:"browse",
});
const gator = GATOR_GALS_ROOM.booths.map(({x,z,w,d:depth},i)=>{
  const side=Math.sign(x), chairX=x-side*.45;
  return pair("booth-"+i,
    place(chairX,z+depth/2-.365,boothSeat,Math.PI,x-side*(w/2+.52),z+.79),
    place(chairX,z-depth/2+.365,boothSeat,0,x-side*(w/2+.52),z-.79),
    chairX,z,.84,point(x-side*(w/2+.53),z));
});
const tiki = pair("tiki-counter",
  place(2.65,-1.08,tropicalStool,Math.PI+.58,2.63,-.25),
  place(1.32,-.52,tropicalStool,Math.PI+.22,1.45,.27),
  1.8,-1.44,BAR_COUNTER_SURFACE_Y+.002,point(1.6,-2.60),[point(2.37,-1.97),point(1.32,-1.33)]);

// Each pair describes real furniture, not a free-form marker. Seats may
// overlap their own fixture; the two access points and service route never do.
export const COMPANION_VENUES = Object.freeze({
  diner: venue("diner","Seagrape Diner","shoreline-diner","diner","diner",["coffee","meal"],cafe),
  bar: venue("bar","Midnight Bar","added-12-house-midnightBar","bar","bar",["beer","rum"],[
    counterPair("midnight-stools",-1.3,0,SHOP_COUNTER.stoolZ,saloonStool,-2.90,SHOP_COUNTER.height+.002,point(-.65,-3.72),-1.53),
  ],point(-2.3,4.0)),
  donut: venue("donut","Glazed","added-5-house-donutShop","donut","diner",["coffee","glazedDonut"],cafe),
  gator: venue("gator","Gator Gal’s","added-1-house-gatorGals","gatorGals","diner",["swampStack","keyLimeShake"],gator),
  tiki: venue("tiki","Salty Parrot","added-2-house-tikiBar","tikiBar","bar",["rum","special"],[tiki],point(.10,2.72)),
  neon: venue("neon","Rusty Anchor","added-3-house-neonBar","neonBar","bar",["beer","special"],[
    pair("rusty-stools",place(.95,-2.07,tropicalStool,Math.PI+.22,.65,-1.14),
      place(-.12,-2.07,tropicalStool,Math.PI-.22,-.12,-1.23),
      .42,-3.04,BAR_COUNTER_SURFACE_Y+.002,point(.48,-4.20),[point(.95,-3.04),point(-.12,-3.04)]),
  ],point(-2.03,-.43)),
  fish: venue("fish","Snapper Jack","added-1-house-fishBar","fishBar","bar",["special","beer"],[
    counterPair("snapper-stools",-3.45,-2.61,-1.21,tropicalStool,-2.11,BAR_COUNTER_SURFACE_Y+.002,point(-3.03,-3.34),-.41),
  ]),
  surf: browseVenue("surf","Surf Shop","vk-lot-225","surf",["boards","colors","day_off"],[
    browsePair("surf-rack",point(3.66,1.75),point(3.60,.40),Math.PI/2),
  ]),
  market: browseVenue("market","Corner Market","added-1-house-sevenEleven","grocery",["snack","picnic","day_off"],[
    browsePair("market-rack",point(1.10,1.60),point(1.10,.28),Math.PI/2),
  ]),
});

const servesFood = new Set(["meal","glazedDonut","swampStack"]);
export function dateServingKind(venue,item) {
  if(venue==="fish" && item==="special")return "fish";
  if(servesFood.has(item))return item==="glazedDonut"?"donut":"meal";
  if (item==="coffee") return "coffee";
  if (item==="beer") return "beer";
  if (item==="keyLimeShake") return "shake";
  return item==="rum"?"rum":"cooler";
}
export const dateIsFood = kind => kind==="meal" || kind==="donut" || kind==="fish";

function withinOutline(outline,p) {
  let inside=false;
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [x,z]=outline[i],[u,v]=outline[j];
    if((z>p.z)!==(v>p.z) && p.x<(u-x)*(p.z-z)/(v-z)+x)inside=!inside;
  }
  return inside;
}
export function insideWalkable(visit,p,radius=.29,ignore=null,colliders=visit.obstacles) {
  const rect=interiorRoom(visit.type);
  const outline=BAR_LAYOUTS[visit.type]?.outline;
  if (outline ? !withinOutline(outline,p) : (
    Math.abs(p.x-(rect.centerX??0))>=rect.width/2-radius ||
    Math.abs(p.z-(rect.centerZ??0))>=rect.depth/2-radius))return false;
  return canPlayerMoveTo(p.x,p.z,colliders,[],radius,0,{interior:true}) &&
    !visit.cast.some(a=>a!==ignore && !a.companion && !a.vendor && d(a,p)<.43+radius*.4);
}

export function chooseDatePair(visit,def) {
  return def.pairs.filter(p=>
    !visit.cast.some(a=>!a.companion && [p.player,p.partner].some(chair=>d(chair,a)<.68)) &&
    insideWalkable(visit,p.player.approach,.42) && insideWalkable(visit,p.partner.approach,.24) &&
    insideWalkable(visit,p.serve,.24)
  ).reduce((best,p)=>!best || d(p.player.approach,visit.position)<d(best.player.approach,visit.position)?p:best,null);
}

function clearLine(a,b,stand) {
  const steps=Math.ceil(d(a,b)/.045);
  for(let i=1;i<=steps;i++){
    if(!stand(point(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps)))return false;
  }
  return true;
}

// Bounded, deterministic room-local routing only for a date escort/service.
// No global navigation system or per-tick pathfinding. Smooth the result
// using the exact same obstacle checks as the grid edges.
export function dateRoute(visit,from,to,radius=.24,walkable=null,beginGridSearch=null) {
  // A small sweep margin plus sub-cell samples prevents corner grazing
  // between the otherwise valid A* grid points.
  const stand=walkable??(p=>insideWalkable(visit,p,radius+.012));
  if (!stand(to)) return null;
  if (clearLine(from,to,stand)) return [point(to.x,to.z)];
  beginGridSearch?.();
  const cell=.38;
  const grid=(i,j)=>point(i*cell,j*cell);
  const key=(i,j)=>i+","+j;
  const nodes=new Map(), open=[];
  const a=Math.round(from.x/cell),b=Math.round(from.z/cell);
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    const p=grid(i,j);
    if(!stand(p) || !clearLine(from,p,stand))continue;
    const g=d(from,p),k=key(i,j);
    open.push({p,i,j,k,g,f:g+d(p,to),prev:null});nodes.set(k,g);
  }
  for(let steps=0;open.length && steps<1700;steps++){
    let best=0;
    for(let i=1;i<open.length;i++)if(open[i].f<open[best].f)best=i;
    const n=open.splice(best,1)[0];
    if(n.g!==nodes.get(n.k))continue;
    if(d(n.p,to)<cell*1.65 && clearLine(n.p,to,stand)){
      const result=[point(to.x,to.z)];
      for(let it=n;it;it=it.prev)result.unshift(it.p);
      const smooth=[];
      for(let begin=from,i=0;i<result.length;){
        let j=result.length-1;
        while(j>i && !clearLine(begin,result[j],stand))j--;
        smooth.push(begin=result[j]);i=j+1;
      }
      return smooth;
    }
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]){
      const i=n.i+di,j=n.j+dj,k=key(i,j),p=grid(i,j);
      const g=n.g+d(n.p,p);
      if(g>=(nodes.get(k)??Infinity) || !stand(p) || !clearLine(n.p,p,stand))continue;
      nodes.set(k,g);open.push({p,i,j,k,g,f:g+d(p,to),prev:n});
    }
  }
  return null;
}
export function chooseDateDancePair(visit,def,table) {
  const floor=def.dance;
  if(!floor || !table || !insideWalkable(visit,floor,.40))return null;
  const route=dateRoute(visit,table.partner.approach,floor);
  if(!route)return null;
  const walk=makeDateWalk(table.partner.approach,route,3.2);
  if(walk.ms>3800)return null;
  for(const [dx,dz] of [[.99,0],[-.99,0],[0,.99],[0,-.99],[.82,.71],[-.82,.71]]){
    const other={x:floor.x+dx,z:floor.z+dz};
    if(!insideWalkable(visit,other,.45))continue;
    // The mark should be reachable by the player without crossing a prop.
    if(!dateRoute(visit,table.player.approach,other,.36))continue;
    return {partner:{...floor,heading:facing(floor,other)},player:{...other,heading:facing(other,floor)},walk};
  }
  return null;
}
export function makeDateWalk(from,points,speed=2.3) {
  const track=[];
  let prior=from,ms=0;
  for(const p of points) {
    const duration=d(prior,p)/speed*1000;
    if(duration<5)continue;
    track.push({from:point(prior.x,prior.z),to:p,at:ms,duration,heading:facing(prior,p)});
    prior=p;ms+=duration;
  }
  return {track,ms};
}
export function sampleDateWalk(walk,elapsed,result) {
  const legs=walk?.track;
  if(!legs?.length)return null;
  let index=0;
  while(index<legs.length-1 && elapsed>=legs[index].at+legs[index].duration)index++;
  const leg=legs[index], t=Math.min(1,Math.max(0,(elapsed-leg.at)/leg.duration));
  const point=result??{};
  point.x=leg.from.x+(leg.to.x-leg.from.x)*t;
  point.z=leg.from.z+(leg.to.z-leg.from.z)*t;
  point.heading=leg.heading;
  point.moving=elapsed<walk.ms;
  return point;
}

// Vendors in counter-service venues remain behind the bar. For table
// service, route a tray along the staff aisle, then back by the same path.
export function dateService(visit,def,table) {
  const host=visit.cast.find(a=>a.vendor);
  if(!host)return null;
  const start=point(host.x,host.z);
  // The keeper's own collider occupies their anchor. Step sideways into
  // the staff aisle, then walk only through validated floor space.
  const aisle=[.58,-.58,.86,-.86].map(dx=>point(host.x+dx,host.z))
    .filter(p=>insideWalkable(visit,p,.23));
  let best=null;
  for(const f of aisle) {
    const route=dateRoute(visit,f,table.serve,.23);
    if(!route)continue;
    const outward=makeDateWalk(f,route,3.1);
    if(outward.ms>6500 || best && best.outward.ms<=outward.ms)continue;
    const returning=makeDateWalk(table.serve,[...route.slice(0,-1).reverse(),f],3.6);
    best={hostId:host.id,start:f,outward,returning,
      heading:facing(table.serve,table.surface),placeAt:Math.round(outward.ms)+540,
      duration:Math.round(outward.ms)+1080};
  }
  return best ?? {hostId:host.id,heading:host.heading,placeAt:900,duration:1600};
}
