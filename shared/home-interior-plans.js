import { homePropSpec } from "./home-prop-catalog.js";
import { homeUpgradesWest } from "./home-interior-upgrades-west.js";
import { homeUpgradesNew } from "./home-interior-upgrades-new.js";
import { homeUpgradesAngle } from "./home-interior-upgrades-angle.js";
const upgrades = {...homeUpgradesWest,...homeUpgradesNew,...homeUpgradesAngle};
// Ground-floor pocket geometry generated from the same local X/Z rectangles as
// the exteriors. Keep the footprint seam, room art and shared movement in sync.
import { FLORIDA_HOME_LAYOUTS, suburbanGarageBays } from "./florida-suburban.js";
import { expandResidentialGarage, garageLocalCoordinates, residentialInteriorBays, RESIDENTIAL_GARAGE_SPACE } from "./residential-garage-space.js";

const eps = 1e-7, thickness = .15;
const point = (p,x,z) => {
  const c=Math.cos(p.heading??0), s=Math.sin(p.heading??0);
  return [p.x+x*c+z*s,p.z-x*s+z*c];
};
const rectangle = ({w,d,...p}) => [
  [-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]
].map(([x,z])=>point(p,x,z));
const edges = a=>a.map((p,i)=>[p,a[(i+1)%a.length]]);
const lerp = (a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const dist = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const cross = (a,b,q)=>(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);
const area = points => Math.abs(edges(points).reduce((n,[[x,z],[u,v]])=>n+x*v-u*z,0))/2;
const contains = (points,q)=>edges(points).every(([a,b])=>cross(a,b,q)>=-eps);

function cut(poly,a,b,side) {
  return edges(poly).flatMap(([p,q])=>{
    const m=cross(a,b,p)*side,n=cross(a,b,q)*side;
    const keep=m>=-eps,next=n>=-eps;
    return [...(keep?[p]:[]),...(keep!==next?[lerp(p,q,m/(m-n))]:[])];
  }).filter((p,i,list)=>!i||dist(p,list[i-1])>eps);
}

function subtract(poly, mask) {
  const pieces=[];
  for(const [a,b] of edges(mask)){
    if(poly.length<3) break;
    const outside=cut(poly,a,b,-1);
    if(outside.length>=3 && area(outside)>eps) pieces.push(outside);
    poly=cut(poly,a,b,1);
  }
  return pieces;
}

function segmentCuts(a,b,masks) {
  const ts=[0,1];
  for(const mask of masks) for(const [p,q] of edges(mask)){
    const from=cross(p,q,a),to=cross(p,q,b),den=to-from;
    if(Math.abs(den)>eps){
      const t=-from/den;
      if(t>eps && t<1-eps) ts.push(t);
    }
  }
  ts.sort((x,y)=>x-y);
  return ts.filter((t,i)=>!i||t-ts[i-1]>eps);
}

function wallCollider({x1,z1,x2,z2}) {
  const len=Math.hypot(x2-x1,z2-z1);
  const halfW=len/2, halfD=thickness/2;
  const rotY=Math.atan2(z1-z2,x2-x1);
  return {x:(x1+x2)/2,z:(z1+z2)/2,rotY,halfW,halfD,
    body:{halfW,halfD,offsetZ:0}};
}

const wall = (a,b,meta) => ({x1:a[0],z1:a[1],x2:b[0],z2:b[1],...meta});
const priority = { main:0, wing:1, porch:2, screen:2, lanai:2, carport:3, garage:3 };
const floorFinish = {main:"wood",wing:"wood",screen:"lanai",lanai:"lanai",porch:"lanai",garage:"concrete",carport:"concrete"};
const isOpen = ({role})=>role==="porch"||role==="carport"||role==="lanai";
const bounds = polygon=>({
  x:(Math.min(...polygon.map(p=>p[0]))+Math.max(...polygon.map(p=>p[0])))/2,
  z:(Math.min(...polygon.map(p=>p[1]))+Math.max(...polygon.map(p=>p[1])))/2,
  w:Math.max(...polygon.map(p=>p[0]))-Math.min(...polygon.map(p=>p[0])),
  d:Math.max(...polygon.map(p=>p[1]))-Math.min(...polygon.map(p=>p[1])),
});

function partition({a,b,height}, opening = 1.36, off = .5, capture = null) {
  const length=dist(a,b);
  if(length<opening+.25) return [];
  const gap=Math.min(opening/length,.86)/2;
  const center=Math.min(1-gap-.025,Math.max(gap+.025,off));
  capture?.(lerp(a,b,center-gap),lerp(a,b,center+gap));
  return [[a,lerp(a,b,center-gap)],[lerp(a,b,center+gap),b]]
    .filter(([p,q])=>dist(p,q)>.07)
    .map(([p,q])=>wall(p,q,{height,kind:"partition"}));
}

function buildGeometry(parts, entry, options) {
  const masks = parts.map(rectangle);
  const floors = [], walls = [], portals = [];
  const insideSeams = parts.map(()=>[]);
  for(const [i,p] of parts.entries()){
    const higher = masks.filter((_,j)=>priority[parts[j].role]>priority[p.role]);
    if(options.tilePatch&&p.role==="main") higher.push(rectangle(options.tilePatch));
    let cells=[masks[i]];
    for(const other of higher) cells=cells.flatMap(cell=>subtract(cell,other));
    for(const polygon of cells){
      floors.push({...bounds(polygon),polygon,role:p.role,finish:options.finishes?.[p.role]??floorFinish[p.role]});
    }
    for(const [edge,[a,b]] of edges(masks[i]).entries()){
      // Edge direction follows a CCW contour. Outward points to its right.
      const length=dist(a,b),normal=[(b[1]-a[1])/length,(a[0]-b[0])/length];
      const cuts=segmentCuts(a,b,masks.filter((_,j)=>i!==j));
      const spans=[];
      for(let u=0;u<cuts.length-1;u++){
        const lo=cuts[u],hi=cuts[u+1],m=lerp(a,b,(lo+hi)/2);
        const outside=[m[0]+normal[0]*.0001,m[1]+normal[1]*.0001];
        const inside = masks.some((mask,j)=>j!==i&&contains(mask,outside));
        if(spans.at(-1)?.inside===inside) spans.at(-1).hi=hi;
        else spans.push({lo,hi,inside});
      }
      for(const {lo,hi,inside} of spans) {
        const start=lerp(a,b,lo),end=lerp(a,b,hi);
        if(inside){
          // Separate the highest-priority room at its original outline. Open
          // portals are chosen from the longest contiguous shared edge.
          const m=lerp(start,end,.5);
          const outside=[m[0]+normal[0]*.0001,m[1]+normal[1]*.0001];
          const j=masks.findIndex((mask,j)=>j!==i&&contains(mask,outside));
          if(j>=0 && priority[p.role]>priority[parts[j].role])
            insideSeams[i].push({a:start,b:end,height:p.h});
          continue;
        }
        if(dist(start,end)<.035) continue;
        const base={height:p.h,kind:p.role==="screen"?"screen":isOpen(p)?"rail":"outer",role:p.role};
        if(base.kind==="rail") base.height=.85;
        if(p.role==="garage" && edge===2){
          // Move left-to-right on the reversed edge, preserving exact bay
          // widths, piers, rotations, and number of exterior sectional doors.
          const bays=(options.expandedGarage?residentialInteriorBays(p):suburbanGarageBays(p)).map(({x,w,h})=>
            ({from:(p.w/2-x-w/2)/p.w,to:(p.w/2-x+w/2)/p.w,h})).sort((u,v)=>u.from-v.from);
          let cursor=lo;
          for(const bay of bays){
            const u=Math.max(lo,bay.from),v=Math.min(hi,bay.to);
            if(u>=v) continue;
            if(u>cursor+eps) walls.push(wall(lerp(a,b,cursor),lerp(a,b,u),base));
            walls.push(wall(lerp(a,b,u),lerp(a,b,v),{...base,garageDoor:true,doorHeight:bay.h}));
            cursor=v;
          }
          if(hi>cursor+eps) walls.push(wall(lerp(a,b,cursor),end,base));
          continue;
        }
        const entryOnEdge = edge===2 && Math.abs(start[1]-entry[1])<.005 &&
          Math.min(start[0],end[0])<entry[0] && Math.max(start[0],end[0])>entry[0];
        if(entryOnEdge && !isOpen(p)){
          const local=(a[0]-entry[0])/length,half=.51/length;
          const u=Math.max(lo,local-half), v=Math.min(hi,local+half);
          if(u>lo+eps) walls.push(wall(start,lerp(a,b,u),{...base,window:dist(start,lerp(a,b,u))>1.48}));
          walls.push(wall(lerp(a,b,u),lerp(a,b,v),{...base,entryDoor:true}));
          if(hi>v+eps) walls.push(wall(lerp(a,b,v),end,{...base,window:dist(lerp(a,b,v),end)>1.48}));
          continue;
        }
        walls.push(wall(start,end,{...base,window:!isOpen(p) && p.role!=="garage" &&
          dist(start,end)>1.46 && (edge===0||edge===2||p.role==="wing")}));
      }
    }
  }
  for(const [i,seams] of insideSeams.entries()){
    const role=parts[i].role;
    if(!seams.length || (role==="wing" && options.openWing)) continue;
    const orient=options.portalAxis?.[role];
    const along=(p)=>orient==="z"?Math.abs(p.a[0]-p.b[0])<eps:
      orient==="x"?Math.abs(p.a[1]-p.b[1])<eps:false;
    const anchor=role==="garage"?options.garagePortalAnchor:null;
    const anchorOffset=(seam)=>{const dx=seam.b[0]-seam.a[0],dz=seam.b[1]-seam.a[1];return ((anchor[0]-seam.a[0])*dx+(anchor[1]-seam.a[1])*dz)/(dx*dx+dz*dz);};
    const anchorDist=(seam)=>dist(anchor,lerp(seam.a,seam.b,Math.max(0,Math.min(1,anchorOffset(seam)))));
    seams.sort((a,b)=>(anchor?anchorDist(a)-anchorDist(b):0)||Number(along(b))-Number(along(a))||dist(b.a,b.b)-dist(a.a,a.b));
    const [portal,...closed]=seams;
    const span=dist(portal.a,portal.b);
    if(span<1.32) continue;
    const opening=Math.min(span-.255,role==="garage"?1.43:role==="porch"?1.34:1.55);
    walls.push(...partition(portal,opening,
      anchor?anchorOffset(portal):(options.portalOffsets?.[role]??.5),(a,b)=>portals.push(wall(a,b,{height:2.06,role}))));
    for(const {a,b,height} of closed) walls.push(wall(a,b,{height,kind:"partition",role}));
  }
  for(const [x1,z1,x2,z2,gap,off] of options.dividers??[])
    walls.push(...partition({a:[x1,z1],b:[x2,z2],height:options.partitionHeight??1.92},gap,off,(a,b)=>portals.push(wall(a,b,{height:1.92,role:"divider"}))));
  if(options.tilePatch){
    const polygon=rectangle(options.tilePatch);
    floors.push({...bounds(polygon),polygon,role:"bath",finish:"tile"});
  }
  for(const [x1,z1,x2,z2] of options.solidDividers??[])
    walls.push(wall([x1,z1],[x2,z2],{height:1.92,kind:"partition",role:"bath"}));
  return { floors,walls,portals };
}

function prop([type,x,z,heading,w,d,color,y,solid]){
  return {type,x,z,...(heading?{heading}:{}),...(w?{w}:{}),...(d?{d}:{}),
    ...(color?{color}:{}),...(y?{y}:{}),...(solid===false?{solid:false}:{})};
}
const colors = (wall,accent,wood,trim,textile) => ({wall,accent,wood,trim,textile});
const q=Math.PI/2, pi=Math.PI;
const family = {
  biscayne_l_wing: {
    label:"Biscayne Ranch", layout:"biscayne",
    palette:colors("#e9cba9","#4d8175","#a46f4d","#f9e9ca","#be775f"),
    portalOffsets:{wing:.5,garage:.53}, portalAxis:{wing:"z"}, finishes:{wing:"carpet"},
  },
  coral_split_level: {
    label:"Coral Split-Level", layout:"coral", openWing:true,
    palette:colors("#ecd1b5","#ae6e65","#975638","#fcf0d9","#647b8e"),
    portalOffsets:{garage:.50},
  },
  suncoast_lanai_court: {
    label:"Suncoast Lanai Court", layout:"suncoast",
    palette:colors("#dbdfc0","#4a8179","#8b6248","#f0e9cd","#9a7557"),
    portalOffsets:{screen:.32,garage:.52}, portalAxis:{garage:"z"}, garageSide:"front",
  },
  palm_bend_garage_house: {
    label:"Palm Bend", layout:"palmBend",
    palette:colors("#d1deda","#326f78","#a46a4e","#f5e4ce","#b16a58"),
    portalOffsets:{wing:.52,garage:.48}, garageSide:"front", finishes:{wing:"carpet"},
  },
  jacaranda_ranch: {
    label:"Jacaranda Ranch", layout:"jacarandaRanch",
    palette:colors("#eed5a3","#566d79","#9d6a3c","#fff1d5","#aa7755"),
    portalOffsets:{wing:.52,garage:.62}, portalAxis:{wing:"z"}, finishes:{wing:"carpet"},
  },
  cypress_screen_court: {
    label:"Cypress Screen Court", layout:"cypressCourt",
    palette:colors("#e6e0c5","#6f8463","#91694c","#f8efd4","#618086"),
    portalOffsets:{lanai:.53,garage:.58}, washerSide:-1,
  },
  kingfisher_split: {
    label:"Kingfisher Split", layout:"kingfisherSplit", openWing:true,
    palette:colors("#ddc9a6","#4e8077","#8e5e45","#f4e7c8","#a4664c"),
    portalOffsets:{garage:.48}, washerSide:-1,
  },
  buttonwood_bend: {
    label:"Buttonwood Bend", layout:"buttonwoodBend",
    palette:colors("#e9d4a9","#51776a","#9b6940","#fff0d2","#b97b4a"),
    portalOffsets:{wing:.38,garage:.55}, finishes:{wing:"carpet"},
  },
  evergreen_family_house: {
    label:"Evergreen", layout:"evergreenFamilyHouse",
    palette:colors("#efd2b1","#41635b","#81543c","#f8e2c0","#b66b58"),
    portalAxis:{garage:"x",wing:"z"}, portalOffsets:{garage:.56,wing:.50},
    garageSide:"front", finishes:{wing:"carpet"},
  },
  ref1: {
    label: "Cottage",
    parts:[{role:"main",x:0,z:0,w:5.2,d:3.5,h:2.25},{role:"porch",x:0,z:2.425,w:5.2,d:1.35,h:2.13}],
    entry:[-1.248,1.75], approachZ:3.10,
    palette:colors("#dfddc6","#5c8194","#a87750","#f9efd4","#a77b61"),
    portalOffsets:{porch:.26},
    props:[
      ["kitchenRun",-1.50,-1.38,0,1.68,.49],["fridge",-.36,-1.35,0,.47,.50],
      ["sofa",1.25,.84,pi,1.39,.63],["rug",.96,-.06,0,1.83,1.28,"#809ba0"],
      ["coffeeTable",1.14,-.12,0,.69,.36],["floorLamp",2.14,1.27],["artwork",.99,1.66,pi,.6],
      ["bookshelf",2.33,-1.08,-q,.67,.26],["entryBench",-2.15,2.47,q,.62,.29],
      ["plant",2.24,2.71],["wallSconce",-1.19,-1.67],
    ],
  },
  ref4: {
    label: "Farmhouse",
    parts:[{role:"main",x:0,z:0,w:4.9,d:3.9,h:2.35},{role:"porch",x:0,z:2.675,w:4.9,d:1.45,h:2.12}],
    entry:[-1.176,1.95], approachZ:3.40,
    palette:colors("#e6ccb0","#8b6c5c","#906347","#f8e7c8","#7b8c68"),
    portalOffsets:{porch:.26},
    props:[
      ["kitchenRun",-1.40,-1.57,0,1.49,.50],["fridge",-2.03,-.96,0,.49,.52],
      ["bed",1.37,-.86,0,1.18,1.56],["nightstand",.56,-1.56],
      ["tableLamp",.56,-1.56,0,0,0,"#f7ce85",.49],["rug",1.01,.32,0,1.59,1.63,"#9b8d71"],
      ["loungeChair",1.61,1.29,-q,.67,.62],["bookshelf",2.19,.21,-q,.68,.26],
      ["artwork",1.58,-1.88,0,.69],["floorLamp",2.14,1.44],
      ["entryBench",1.64,2.98,pi,.77,.30],["plant",2.03,2.31],["wallSconce",-1.02,-1.87],
    ],
  },
  ref6: {
    label: "Coastal Bungalow",
    parts:[{role:"main",x:0,z:0,w:4.1,d:5.4,h:2.35},
      {role:"wing",x:-3.20,z:-.95,w:3.6,d:3.4,h:2.25},
      {role:"carport",x:-6.255,z:-.50,w:2.75,d:3.10,h:2.05}],
    entry:[-.902,2.7],
    palette:colors("#d6dfd3","#5b8a8b","#9d7051","#f9edd6","#b38465"),
    portalOffsets:{wing:.52,carport:.53},
    props:[
      ["kitchenRun",.05,-2.26,0,1.95,.54],["fridge",1.52,-2.27,0,.55,.58],
      ["diningSet",.70,-.94,0,1.18,1.08],["wallSconce",.17,-2.62],
      ["sofa",1.54,1.33,-q,1.44,.64],["coffeeTable",.50,1.28,q,.72,.36],
      ["rug",.61,1.19,0,1.78,1.75,"#8da7a0"],["floorLamp",1.64,2.29],["artwork",1.96,1.42,-q,.65],
      ["bed",-3.80,-1.78,0,1.21,1.49],["nightstand",-2.89,-2.21],
      ["tableLamp",-2.89,-2.21,0,0,0,"#ffdc9f",.49],["dresser",-2.20,.40,pi,.74],
      ["garageMat",-6.25,-.46,0,1.85,2.46],["toolChest",-6.18,-1.75,0,.57,.30],
      ["utilityLamp",-6.18,-1.96],
    ],
  },
};

// Small floor plants hug dead corners, not doorway portals or garage paths.
const housePlants = {
  ref1: [["snakePlant",2.24,-.35,0,.34,.34,"#8e6956"]],
  ref4: [["parlorPalm",-2.08,1.36,0,.46,.46,"#ab8055"]],
  ref6: [["snakePlant",-1.72,2.39,0,.34,.34,"#ad644f"],["parlorPalm",1.59,-1.19,0,.48,.48,"#aa7f54"]],
};

function garageProps(part,portal){
  const heading=part.heading??0;
  const placed=(type,x,z,w,d)=>prop([type,...point(part,x,z),heading,w,d]);
  const {matWidth,matDepth,matZ}=RESIDENTIAL_GARAGE_SPACE;
  const mats=residentialInteriorBays(part).map(b=>placed("garageMat",b.x,matZ,matWidth,matDepth));
  // Reserve the central parking rectangle and its surrounding aisles.
  // All floor-solid utility furniture belongs in the rear .62m service strip.
  const rear=-part.d/2;
  const reserved=[];
  if(portal){
    const a=garageLocalCoordinates(part,portal.x1,portal.z1),b=garageLocalCoordinates(part,portal.x2,portal.z2);
    if(Math.min(a[1],b[1])<rear+1.4){
      const margin=Math.abs(a[0]-b[0])<.12?1.42:.60;
      reserved.push([Math.min(a[0],b[0])-margin,Math.max(a[0],b[0])+margin]);
    }
  }
  const furniture=[];
  const fixtures=[["workbench",1.34,.48],["garageRack",.88,.34],["toolChest",.54,.34],...(part.bays===2?[["washerDryer",1.10,.56]]:[])];
  for(const [type,w,d] of fixtures){
    let pos=null;
    for(let x=-part.w/2+.22+w/2;x<=part.w/2-.22-w/2+1e-6;x+=.08){
      if(reserved.some(([l,r])=>x+w/2+.10>l&&x-w/2-.10<r))continue;
      pos=x;break;
    }
    if(pos==null)continue;
    furniture.push(placed(type,pos,rear+.13+d/2,w,d));
    reserved.push([pos-w/2-.15,pos+w/2+.15]);
  }
  const lamps=part.bays===2?[-part.w*.24,part.w*.24]:[0];
  return [...mats,...furniture,...lamps.map(x=>placed("utilityLamp",x,rear+.16))];
}

function furnishCollider(p) {
  const {w,d,solid}=homePropSpec(p);
  if(!solid) return null;
  const halfW=w/2,halfD=d/2,rotY=p.heading??0;
  return {x:p.x,z:p.z,rotY,halfW,halfD,body:{halfW,halfD,offsetZ:0}};
}

// Authored floor zones are intersected with the actual habitable polygon;
// no finish patch ever paints across the garage or porch. These named
// room footprints can also be consumed by future house storage systems.
function labelRooms(floors, roomSpecs) {
  if(!roomSpecs?.length) return floors;
  return floors.flatMap(f=>{
    if(f.role!=="main"&&f.role!=="wing")return [f];
    let open=[f.polygon], zones=[];
    for(const room of roomSpecs){
      const mask=rectangle(room);
      for(const poly of open){
        let inside=poly;
        for(const [a,b] of edges(mask)){
          if(inside.length<3)break;
          inside=cut(inside,a,b,1);
        }
        if(inside.length>=3&&area(inside)>eps)
          zones.push({...bounds(inside),polygon:inside,role:f.role,room:room.role,finish:room.finish??f.finish,sampleFrame:{x:f.x,z:f.z,w:f.w,d:f.d}});
      }
      open=open.flatMap(poly=>subtract(poly,mask));
    }
    return [...zones,...open.filter(poly=>area(poly)>eps).map(poly=>({...bounds(poly),polygon:poly,role:f.role,finish:f.finish,sampleFrame:{x:f.x,z:f.z,w:f.w,d:f.d}}))];
  });
}

// Divide a window-bearing facade by room, without moving the wall or
// altering the entry/garage doors. Bathrooms get privacy glazing; storage
// stays blank for shelving and bedrooms get their own independent windows.
function roomWallWindows(walls,roomSpecs){
  if(!roomSpecs?.length)return walls;
  const masks=roomSpecs.map(rectangle);
  return walls.flatMap(w=>{
    if(w.kind!=="outer"||!w.window||w.entryDoor||w.garageDoor)return [w];
    const a=[w.x1,w.z1],b=[w.x2,w.z2],len=dist(a,b);
    if(len<1.05)return [w];
    const normal=[(a[1]-b[1])/len,(b[0]-a[0])/len];
    const cuts=segmentCuts(a,b,masks),spans=[];
    for(let i=0;i<cuts.length-1;i++){
      const lo=cuts[i],hi=cuts[i+1],m=lerp(a,b,(lo+hi)/2);
      const index=masks.findIndex(mask=>contains(mask,[m[0]+normal[0]*.13,m[1]+normal[1]*.13]));
      const role=roomSpecs[index]?.role??null;
      if(spans.at(-1)?.role===role)spans.at(-1).hi=hi;
      else spans.push({lo,hi,role});
    }
    return spans.map(({lo,hi,role})=>wall(lerp(a,b,lo),lerp(a,b,hi),{
      height:w.height,kind:w.kind,role:w.role,window:role!=="storage"&&(hi-lo)*len>1.37,
      ...(role==="bathroom"?{privacyWindow:true}:{})
    }));
  });
}

export const HOME_INTERIOR_PLANS = Object.freeze(Object.fromEntries(Object.entries(family).map(([preset,base])=>{
  const upgrade=upgrades[preset];
  const def=upgrade?{...base,...upgrade}:base;
  const layout=FLORIDA_HOME_LAYOUTS[def.layout];
  const baseParts=(layout?.parts??def.parts).map(p=>{
    const rear=p.role==="main"?(def.rearExtension??0):0;
    return {...p,z:p.z-rear/2,d:p.d+rear,h:Math.min(2.52,p.h)};
  });
  const entry=layout?.entry??def.entry;
  const oldGarage=baseParts.find(p=>p.role==="garage");
  const oldPortal=oldGarage?buildGeometry(baseParts,entry,def).portals.find(p=>p.role==="garage"):null;
  const parts=baseParts.map(p=>p===oldGarage?expandResidentialGarage(p,baseParts.find(p=>p.role==="main")):p);
  const garage=parts.find(p=>p.role==="garage");
  const geometry=buildGeometry(parts,entry,{...def,expandedGarage:Boolean(garage),
    ...(oldPortal?{garagePortalAnchor:[(oldPortal.x1+oldPortal.x2)/2,(oldPortal.z1+oldPortal.z2)/2]}:{})});
  const {portals}=geometry;
  const walls=roomWallWindows(geometry.walls,def.rooms);
  const floors=labelRooms(geometry.floors,def.rooms);
  const garagePortal=garage?portals.find(pt=>pt.role==="garage"):null;
  const props=[...def.props.map(prop),...(def.plants??housePlants[preset]??[]).map(prop),...(garage?garageProps(garage,garagePortal):[])];
  const garageMats = garage ? props.filter(p => p.type === "garageMat").map(p => ({
    x: p.x, z: p.z, heading: p.heading ?? 0, w: p.w, d: p.d,
  })) : [];
  let garageSpawn = null;
  if (garage && garagePortal) {
    const gx = (garagePortal.x1 + garagePortal.x2) / 2;
    const gz = (garagePortal.z1 + garagePortal.z2) / 2;
    const target = garageMats[0] ?? garage;
    const dx=garagePortal.x2-garagePortal.x1,dz=garagePortal.z2-garagePortal.z1;
    const len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
    const sign=(garage.x-gx)*nx+(garage.z-gz)*nz>=0?1:-1;
    const sx=gx+nx*sign*.68,sz=gz+nz*sign*.68;
    garageSpawn = {
      x: sx,
      z: sz,
      heading: Math.atan2(target.x - sx, target.z - sz),
    };
  }
  const exteriorEntry={x:entry[0],z:entry[1],...(def.approachZ?{approachZ:def.approachZ}:{})};
  const spawn={x:entry[0],z:entry[1]-.89,heading:pi};
  const exit={x:entry[0],z:entry[1]-.23,radius:.94};
  const colliders=[...geometry.walls.map(wallCollider),...props.map(furnishCollider).filter(Boolean)];
  const frame=bounds(floors.flatMap(p=>p.polygon));
  return [preset,Object.freeze({
    label:def.label,width:frame.w,depth:frame.d,centerX:frame.x,centerZ:frame.z,
    wallHeight:2.52,previewAzimuth:.25,previewElevation:def.layout ? .87 : .94,
    floors,walls,portals,props,palette:def.palette,colliders,
    ...(def.rooms?{rooms:def.rooms,storage:floors.filter(f=>f.room==="storage").map(f=>({x:f.x,z:f.z,w:f.w,d:f.d,polygon:f.polygon}))}:{}),
    spawn,exit,exteriorEntry,garageBays:garage?suburbanGarageBays(garage).length:0,
    ...(garageMats.length ? { garageMats } : {}),
    ...(garageSpawn ? { garageSpawn } : {}),
  })];
})));
