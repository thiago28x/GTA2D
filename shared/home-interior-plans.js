import { homePropSpec } from "./home-prop-catalog.js";
// Ground-floor pocket geometry generated from the same local X/Z rectangles as
// the exteriors. Keep the footprint seam, room art and shared movement in sync.
import { FLORIDA_HOME_LAYOUTS, suburbanGarageBays } from "./florida-suburban.js";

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
          const bays=suburbanGarageBays(p).map(({x,w,h})=>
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
    seams.sort((a,b)=>Number(along(b))-Number(along(a))||dist(b.a,b.b)-dist(a.a,a.b));
    const [portal,...closed]=seams;
    const span=dist(portal.a,portal.b);
    if(span<1.32) continue;
    const opening=Math.min(span-.255,role==="garage"?1.43:role==="porch"?1.34:1.55);
    walls.push(...partition(portal,opening,
      options.portalOffsets?.[role]??.5,(a,b)=>portals.push(wall(a,b,{height:2.06,role}))));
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
    label:"Biscayne L-Wing Ranch", layout:"biscayne",
    palette:colors("#e9cba9","#4d8175","#a46f4d","#f9e9ca","#be775f"),
    portalOffsets:{wing:.5,garage:.53}, portalAxis:{wing:"z"}, finishes:{wing:"carpet"},
    props:[
      ["kitchenRun",-3.45,-4.59,0,2.15,.58],["fridge",-1.93,-4.58],
      ["diningSet",-1.50,-3.73,q,1.19,1.10],["tableLamp",-1.50,-3.73,0,0,0,"#ffd7a3",.76],
      ["rug",.5,-3,0,2.36,2.65,"#78908a"],["sofa",.7,-4.32,0,1.86],
      ["coffeeTable",.73,-3.10,0,.78,.42],["mediaConsole",.42,-.50,pi,1.10],
      ["floorLamp",1.81,-4.44],["artwork",.45,-4.93,0],["plant",1.65,-.47],
      ["bed",-4.72,1.18,pi,1.29,1.70],["nightstand",-5.60,1.98],
      ["tableLamp",-5.60,1.98,0,0,0,"#ffdca3",.49],["bookshelf",-5.61,-.71,q,.9],
      ["artwork",-4.63,2.25,pi,.86],["dresser",-2.28,1.76,-q,.85],
    ],
  },
  coral_split_level: {
    label:"Coral Split-Level", layout:"coral", openWing:true,
    palette:colors("#ecd1b5","#ae6e65","#975638","#fcf0d9","#647b8e"),
    dividers:[[-4.03,-2.98,-.80,-2.98,1.23,.78]],
    portalOffsets:{garage:.50},
    props:[
      ["rug",-3.8,-.1,0,1.72,2.05,"#8c7569"],["sofa",-4.84,-.34,q,1.65,.70],
      ["coffeeTable",-3.68,-.33,q,.75,.44],["entryBench",-2.05,1.42,pi,.76,.32],
      ["floorLamp",-4.96,-1.57],["artwork",-5.19,-.23,q,.85],["plant",-4.93,1.27],
      ["mediaConsole",-1.94,-.29,-q,.95,.35],["kitchenRun",-.28,-4.62,0,2.05,.55],
      ["fridge",1.00,-4.59],["diningSet",.05,-2.45,0,1.20,1.17],
      ["bed",-3.19,-4.12,q,1.19,1.55],["nightstand",-3.69,-3.30],
      ["tableLamp",-3.69,-3.30,0,0,0,"#f3c587",.49],["artwork",-2.97,-4.95,0],
      ["wallSconce",-.68,-4.94],["artwork",-1.81,-4.95,0,.54],["wallSconce",-5.19,.73,q],
    ],
  },
  suncoast_lanai_court: {
    label:"Suncoast Lanai Court", layout:"suncoast",
    palette:colors("#dbdfc0","#4a8179","#8b6248","#f0e9cd","#9a7557"),
    dividers:[[-1.27,-5.18,-1.27,-.68,1.35,.61]],
    portalOffsets:{screen:.32,garage:.52}, portalAxis:{garage:"z"}, garageSide:"front",
    props:[
      ["bed",-3.79,-4.19,0,1.42,1.72],["nightstand",-4.61,-4.64],
      ["tableLamp",-4.61,-4.64,0,0,0,"#ffd990",.49],["dresser",-1.74,-.97,pi,.74],
      ["artwork",-3.72,-5.12,0],["plant",-1.62,-4.83],["rug",-3.37,-3.10,0,1.8,1.18,"#97ae83"],
      ["kitchenRun",2.41,-4.76,0,2.17,.57],["fridge",3.90,-4.73],
      ["diningSet",3.75,-3.52,0,1.29,1.16],["wallSconce",2.55,-5.12],
      ["sofa",-.82,-4.00,q,1.46,.65],["coffeeTable",.26,-3.82,q,.68,.45],
      ["rug",-.05,-3.26,0,1.64,1.92,"#a9a577"],["floorLamp",-.84,-4.87],
      ["patioSet",-4.12,.99,0,1.30,1.28],
      ["plant",-2.35,1.86],["floorLamp",-4.91,1.89],
    ],
  },
  palm_bend_garage_house: {
    label:"Palm Bend Garage House", layout:"palmBend",
    palette:colors("#d1deda","#326f78","#a46a4e","#f5e4ce","#b16a58"),
    portalOffsets:{wing:.52,garage:.48}, garageSide:"front", finishes:{wing:"carpet"},
    props:[
      ["kitchenRun",-.99,-4.64,0,2.32,.58],["fridge",-2.16,-3.84],
      ["diningSet",-.34,-3.51,0,1.35,1.17],["wallSconce",-1.36,-5.00],
      ["rug",3.35,-2.98,0,2.6,2.35,"#758e9c"],["sofa",4.40,-3.40,-q,1.84,.80],
      ["coffeeTable",3.26,-3.38,q,.82,.47],["mediaConsole",2.03,-4.74,0,1.03],
      ["floorLamp",4.99,-4.57],["plant",4.95,-2.14],["artwork",4.36,-4.98,0],
      ["bed",4.32,.61,pi,1.26,1.58],["nightstand",5.14,1.33],
      ["tableLamp",5.14,1.33,0,0,0,"#fbcf85",.49],["dresser",5.37,-.55,-q,.72],
      ["artwork",4.01,1.57,pi],
    ],
  },
  jacaranda_ranch: {
    label:"Jacaranda Ranch", layout:"jacarandaRanch",
    palette:colors("#eed5a3","#566d79","#9d6a3c","#fff1d5","#aa7755"),
    portalOffsets:{wing:.52,garage:.62}, portalAxis:{wing:"z"}, finishes:{wing:"carpet"},
    props:[
      ["kitchenRun",-5.44,-4.93,0,2.43,.58],["fridge",-3.76,-4.95],
      ["diningSet",-3.44,-3.93,0,1.40,1.19],["wallSconce",-5.51,-5.27],
      ["rug",-.54,-2.80,0,2.74,2.72,"#8886a3"],["sofa",-.90,-4.55,0,1.95],
      ["coffeeTable",-.75,-3.20,0,.92,.53],["mediaConsole",.94,-1.11,-q,.92],
      ["floorLamp",.51,-4.67],["artwork",-1.33,-5.26,0,.95],["bookshelf",1.20,-4.91,-q,.79],
      ["bed",-5.30,.96,pi,1.53,1.82],["nightstand",-6.24,1.87],
      ["tableLamp",-6.24,1.87,0,0,0,"#ffdb9a",.49],["dresser",-2.47,.66,-q,.93],
      ["rug",-4.36,.13,0,2.25,1.88,"#a194a7"],["artwork",-5.08,2.18,pi],
    ],
  },
  cypress_screen_court: {
    label:"Cypress Screen Court", layout:"cypressCourt",
    palette:colors("#e6e0c5","#6f8463","#91694c","#f8efd4","#618086"),
    dividers:[[3.23,-5.76,3.23,-.15,1.43,.49],
      [5.15,-2.23,5.15,-.135,1.23,.54]],
    solidDividers:[[5.15,-2.23,6.93,-2.23]],
    tilePatch:{x:6.04,z:-1.1825,w:1.78,d:2.095},
    portalOffsets:{lanai:.53,garage:.58}, washerSide:-1,
    props:[
      ["kitchenRun",-.84,-5.36,0,2.43,.60],["fridge",.92,-5.36],
      ["diningSet",1.35,-3.61,0,1.36,1.36],["wallSconce",-.87,-5.70],
      ["rug",-.32,-1.75,0,2.47,2.62,"#7d9477"],["sofa",-.63,-3.41,0,1.64,.73],
      ["coffeeTable",-.58,-2.09,0,.77,.48],["mediaConsole",2.90,-1.10,-q,1.07],
      ["floorLamp",-1.98,-.54],["bookshelf",2.75,-5.51,0,.70],
      ["bed",5.41,-4.75,0,1.48,1.70],["nightstand",6.38,-5.25],
      ["tableLamp",6.38,-5.25,0,0,0,"#f9d7a2",.49],["dresser",6.57,-3.10,-q,.79],
      ["shower",6.45,-1.76,0,.77,.79],["toilet",6.44,-.65,-q,.39,.55],
      ["vanity",5.59,-1.99,0,.65,.38],["wallSconce",6.85,-1.05,-q],["artwork",5.53,-5.69,0],["plant",3.61,-.59],
      ["patioSet",.40,2.55,0,1.56,1.48],["plant",-1.65,3.57],["plant",2.49,3.57],
      ["floorLamp",2.68,1.38],["rug",.40,2.55,0,2.37,2.16,"#8ba189"],
    ],
  },
  kingfisher_split: {
    label:"Kingfisher Split", layout:"kingfisherSplit", openWing:true,
    palette:colors("#ddc9a6","#4e8077","#8e5e45","#f4e7c8","#a4664c"),
    dividers:[[.68,-1.74,6.38,-1.74,1.47,.29]],
    portalOffsets:{garage:.48}, washerSide:-1,
    props:[
      ["entryBench",.43,.12,-q,.74,.31],["artwork",.64,-.61,-q,.52],
      ["kitchenRun",3.57,-3.67,0,2.31,.58],["fridge",5.19,-3.66],["wallSconce",3.60,-4.06],
      ["diningSet",4.26,-2.42,0,1.34,1.09],["bookshelf",6.15,-2.47,-q,.70],
      ["rug",3.49,.50,0,2.52,2.44,"#829d8a"],["sofa",3.62,1.81,pi,1.94,.74],
      ["coffeeTable",3.66,.57,0,.82,.50],["mediaConsole",5.98,.42,-q,.98],
      ["floorLamp",4.91,1.94],["plant",5.95,1.81],["artwork",3.35,2.24,pi],["artwork",2.56,2.24,pi,.63],["wallSconce",5.97,2.24,pi],
      ["bed",-.73,-3.72,0,1.22,1.42],["tableLamp",.26,-4.23,0,0,0,"#f6d3a1",.49],
      ["nightstand",.26,-4.23],["rug",-.68,-3.43,0,1.51,1.94,"#977c68"],
    ],
  },
  buttonwood_bend: {
    label:"Buttonwood Bend", layout:"buttonwoodBend",
    palette:colors("#e9d4a9","#51776a","#9b6940","#fff0d2","#b97b4a"),
    portalOffsets:{wing:.38,garage:.55}, finishes:{wing:"carpet"},
    props:[
      ["kitchenRun",-3.83,-5.01,0,2.31,.56],["fridge",-2.15,-5.04],["wallSconce",-3.92,-5.34],
      ["diningSet",-2.83,-4.02,0,1.30,1.12],["rug",-.19,-2.70,0,2.57,2.58,"#819267"],
      ["sofa",-.11,-4.68,0,1.88,.78],["coffeeTable",-.08,-3.37,0,.86,.51],
      ["floorLamp",1.18,-4.64],["artwork",-.14,-5.34,0],["mediaConsole",-2.40,-.31,-q,1.05],
      ["bed",-4.86,1.25,pi,1.45,1.74],["nightstand",-5.73,1.95],
      ["tableLamp",-5.73,1.95,0,0,0,"#ffd6a1",.49],["dresser",-2.42,1.02,-q,.90],
      ["plant",-2.55,1.93],["artwork",-4.67,2.30,pi,.88],["artwork",-5.62,2.30,pi,.50],["wallSconce",-2.22,1.86,-q],
    ],
  },
  evergreen_family_house: {
    label:"Evergreen Family House", layout:"evergreenFamilyHouse",
    palette:colors("#efd2b1","#41635b","#81543c","#f8e2c0","#b66b58"),
    portalAxis:{garage:"x",wing:"z"}, portalOffsets:{garage:.56,wing:.50},
    garageSide:"front", finishes:{wing:"carpet"},
    props:[
      ["kitchenRun",-4.48,-3.43,0,2.55,.60],["fridge",-2.74,-3.44],["wallSconce",-4.60,-3.80],
      ["diningSet",-4.61,-1.96,0,1.45,1.30],
      ["sofa",-5.52,.45,q,2.02,.76],["rug",-4.53,.42,0,2.15,2.63,"#708e77"],
      ["coffeeTable",-4.36,.42,q,.92,.53],["mediaConsole",-3.05,.31,-q,1.05,.34],
      ["floorLamp",-5.60,1.84],["bookshelf",.66,-3.59,0,.95,.35],["entryBench",.19,2.17,pi,.94,.34],
      ["bed",3.73,-4.62,0,1.42,1.84],["nightstand",4.65,-5.29],
      ["tableLamp",4.65,-5.29,0,0,0,"#ffd6a0",.49],["dresser",4.68,-2.58,-q,.94],
      ["artwork",3.68,-5.72,0,.86],["rug",3.37,-3.82,0,2.14,1.63,"#ae8d6b"],
    ],
  },
  ref1: {
    label:"Ref #1 — Front-Porch Cottage",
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
    label:"Ref #4 — Brick-Chimney Farmhouse",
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
    label:"Ref #6 — Coastal Bungalow",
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
  biscayne_l_wing: [["snakePlant",-3.68,1.94,0,.36,.36,"#8d6048"],["parlorPalm",-4.39,-3.88,0,.48,.48,"#b38455"]],
  coral_split_level: [["snakePlant",1.90,-4.62,0,.34,.34,"#716c62"]],
  suncoast_lanai_court: [["parlorPalm",-5.01,.23,0,.46,.46,"#a3794e"]],
  palm_bend_garage_house: [["snakePlant",2.74,1.24,0,.36,.36,"#ac6853"]],
  jacaranda_ranch: [["parlorPalm",-2.60,1.92,0,.54,.54,"#a3784f"]],
  cypress_screen_court: [["snakePlant",1.70,-5.36,0,.36,.36,"#a27050"]],
  kingfisher_split: [["snakePlant",5.98,-3.91,0,.34,.34,"#a27050"]],
  buttonwood_bend: [["parlorPalm",-5.48,-4.91,0,.48,.48,"#af865a"],["snakePlant",-5.57,-.73,0,.34,.34,"#ad664d"]],
  evergreen_family_house: [["parlorPalm",-5.57,-.95,0,.49,.49,"#a67d53"],["snakePlant",4.78,-4.04,0,.34,.34,"#a46a50"],["parlorPalm",-1.38,-3.49,0,.54,.54,"#9d7449"]],
  ref1: [["snakePlant",2.24,-.35,0,.34,.34,"#8e6956"]],
  ref4: [["parlorPalm",-2.08,1.36,0,.46,.46,"#ab8055"]],
  ref6: [["snakePlant",-1.72,2.39,0,.34,.34,"#ad644f"],["parlorPalm",1.59,-1.19,0,.48,.48,"#aa7f54"]],
};

function garageProps(part,def){
  const heading = part.heading??0;
  const placed=(type,x,z,w,d) => prop([type,...point(part,x,z),heading,w,d]);
  const mats=suburbanGarageBays(part).map(b=>placed("garageMat",b.x,.57,Math.min(2.13,b.w-.38),Math.min(3.47,part.d-1.6)));
  if(def.garageSide==="front") return [...mats,
    prop(["workbench",...point(part,part.w/2-.29,part.d/2-1.1),heading-q,.91,.43]),
    prop(["garageRack",...point(part,-part.w/2+.25,part.d/2-.92),heading+q,.73,.31]),
    placed("toolChest",part.w/2-.34,part.d/2-.47,.48,.33),
    placed("utilityLamp",0,part.d/2-.24),
  ];
  return [
    ...mats,
    placed("workbench",part.w*.19,-part.d/2+.42,Math.min(1.42,part.w*.46)),
    placed("garageRack",-part.w*.26,-part.d/2+.33,Math.min(.93,part.w*.32)),
    placed("toolChest",-.08,-part.d/2+.38,.54),
    placed("utilityLamp",part.w*.19,-part.d/2+.20),
    ...(part.bays===2?[placed("washerDryer",(def.washerSide??1)*(part.w/2-.71),-.91,.90,.52),
      placed("utilityLamp",-part.w*.29,-part.d/2+.20)]:[]),
  ];
}

function furnishCollider(p) {
  const {w,d,solid}=homePropSpec(p);
  if(!solid) return null;
  const halfW=w/2,halfD=d/2,rotY=p.heading??0;
  return {x:p.x,z:p.z,rotY,halfW,halfD,body:{halfW,halfD,offsetZ:0}};
}

export const HOME_INTERIOR_PLANS = Object.freeze(Object.fromEntries(Object.entries(family).map(([preset,def])=>{
  const layout=FLORIDA_HOME_LAYOUTS[def.layout];
  const parts=(layout?.parts??def.parts).map(p=>({...p,h:Math.min(2.52,p.h)}));
  const entry=layout?.entry??def.entry;
  const garage=parts.find(p=>p.role==="garage");
  const {floors,walls,portals}=buildGeometry(parts,entry,def);
  const props=[...def.props.map(prop),...(housePlants[preset]??[]).map(prop),...(garage?garageProps(garage,def):[])];
  const exteriorEntry={x:entry[0],z:entry[1],...(def.approachZ?{approachZ:def.approachZ}:{})};
  const spawn={x:entry[0],z:entry[1]-.89,heading:pi};
  const exit={x:entry[0],z:entry[1]-.23,radius:.94};
  const colliders=[...walls.map(wallCollider),...props.map(furnishCollider).filter(Boolean)];
  const frame=bounds(floors.flatMap(p=>p.polygon));
  return [preset,Object.freeze({
    label:def.label,width:frame.w,depth:frame.d,centerX:frame.x,centerZ:frame.z,
    wallHeight:2.52,previewAzimuth:.25,previewElevation:def.layout ? .87 : .94,
    floors,walls,portals,props,palette:def.palette,colliders,
    spawn,exit,exteriorEntry,garageBays:garage?suburbanGarageBays(garage).length:0,
  })];
})));
