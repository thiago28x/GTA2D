// Rebuild the Vice Key blueprint from manually traced pixel waypoints in map-shape.png.
// Bright lines are roads and pier stubs; faint parcel lines are not streets.
import fs from "node:fs";
import { normalizeIslandMap, validateIslandMap } from "../shared/island-map-schema.js";
import { emptyZones, zoneCellKey } from "../shared/island-zones.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { closestPointOnSegment2D, getSidewalkSpec, sampleRoadCurve } from "../shared/road-network.js";
import { landHeight, onCustomLand } from "../shared/island-math.js";
import { PRESETS } from "../buildings3d/recipes.js";
import { getAssetApproxSize } from "../shared/island-layout.js";
import { context, addRoadLot, formatNeighborhoodMap } from "./build-island-neighborhoods.mjs";
const file=new URL("../data/island-maps/vice-key-1.json",import.meta.url);
const input=JSON.parse(fs.readFileSync(file,"utf8"));
const r=n=>Math.round(n*1000)/1000, xy=([x,y])=>[r((x-925)*.31),r((y-410)*.31)];
const parse=text=>text.trim().split(/\s+/).map(p=>p.split(",").map(Number));
const pixels = [
 ["blue-spine","Aster Coast Road","suburb","standard","49,120 94,175 150,240 201,282 258,316 313,338 381,353 444,388 505,439 561,475 625,500 693,513 764,510 831,482 904,457 957,445 1022,447 1085,455 1141,479 1201,526 1255,553 1302,566 1358,560 1415,536 1471,503 1512,470 1553,420 1592,346 1629,268 1663,181 1698,92 1722,21"],
 ["blue-north-long","Juniper Cove Crescent","residential","standard","309,329 325,283 354,249 379,243 419,259 466,288 520,329 577,368 635,389 687,397 740,391 786,374 837,347 885,333 944,334 992,320 1040,307 1094,314 1140,319 1228,319 1297,308 1357,292 1379,301 1388,319 1378,351 1361,395 1341,411"],
 ["blue-west-cap","Bellflower Bend","lane","none","226,297 247,271 270,250 291,259 328,282"],
 ["blue-west-coast","Oyster Mill Lane","lane","none","212,299 200,318 212,341 247,373 275,388 294,374 311,340"],
 ["blue-west-inner","Poppy Cut","lane","none","293,372 316,378 363,390 404,409 421,438 444,463 472,480 493,443"],
 ["blue-south-long","Seagrape Crescent","residential","standard","284,383 314,428 348,453 397,474 449,502 502,530 559,565 607,594 658,611 713,617 773,612 833,598 881,582 924,572 977,567 1024,572 1071,587 1123,615 1166,636 1221,643 1272,654 1324,657 1381,643 1430,637 1498,633 1531,631 1570,617 1598,587 1612,545 1611,504 1603,471 1618,437 1634,391 1649,350 1672,328 1698,338"],
 ["blue-north-west-cross","Tamarind Cut","lane","none","451,379 468,348 469,326 464,309 473,295"],
 ["blue-north-slope","Fern Traverse","lane","none","622,495 642,442 655,395"],
 ["blue-south-slope","Saffron Rise","lane","none","622,502 607,539 609,566 618,588 607,601"],
 ["blue-market-arc","Citrus Market Lane","lane","none","764,504 756,467 762,434 783,406 790,390 782,376"],
 ["blue-mid-terrace","Garden Terrace","lane","none","762,441 804,420 847,412 896,406 949,399 982,379 1016,382 1043,379 1072,367 1090,371 1103,387"],
 ["blue-north-neck","Aster Square Cut","lane","none","942,334 947,371 951,411 956,444"],
 ["blue-central-wing","Myrtle Loop","lane","none","1140,320 1125,350 1100,381 1073,408 1051,453 1057,493 1069,520 1081,548 1075,589"],
 ["blue-market-to-east","Fig Tree Lane","lane","none","1100,381 1120,405 1169,422 1207,444 1249,471 1280,477 1309,469 1325,450 1340,409 1359,403 1402,410 1454,420 1484,426"],
 ["blue-north-east-spur","Hibiscus Cross","lane","none","1231,321 1232,356 1230,393 1225,436 1201,477 1189,505"],
 ["blue-eastern-crescent","Laurel Terrace","lane","none","1230,390 1268,389 1300,387 1320,367 1343,344 1376,330"],
 ["blue-south-kidney","Sundial Curve","lane","none","853,477 872,518 883,541 875,566 882,581"],
 ["blue-south-neck","Orange Blossom Lane","lane","none","955,445 961,485 969,517 983,542 987,570"],
 ["blue-south-er","Cicada Walk","lane","none","882,541 916,531 943,515 968,507 1013,506 1048,518 1082,535 1118,560 1155,590"],
 ["blue-lower-east","Windlass Court","lane","none","1185,510 1165,537 1155,568 1160,597 1170,619 1166,636"],
 ["blue-east-long","Frangipani Drive","residential","standard","1434,528 1471,543 1520,544 1568,544 1615,544 1655,544 1690,523 1705,493 1708,449 1708,403 1706,352 1704,304 1694,261 1674,236 1648,228 1626,227"],
 ["blue-harbor-hill","Inlet House Lane","lane","none","1512,470 1490,439 1485,412 1488,377 1492,331 1502,274 1510,218 1521,188 1543,184 1571,192 1596,213 1626,227"],
 ["blue-east-hook","Heron Hook","lane","none","1491,348 1516,351 1542,343 1551,318 1556,284 1560,251 1566,214 1571,192"],
 ["blue-east-south-fork","Pearl Ridge Road","lane","none","1511,471 1533,509 1545,545 1544,586 1539,629"],
];
const coast=parse("170,277 181,241 199,202 225,187 272,192 314,199 348,218 386,232 435,252 479,270 521,276 575,302 623,330 681,350 703,350 742,327 805,310 853,282 897,267 918,268 940,307 967,291 1000,253 1029,228 1053,270 1090,244 1113,250 1161,264 1201,264 1245,276 1290,266 1342,266 1373,262 1410,238 1457,189 1449,260 1439,327 1442,382 1467,389 1481,304 1490,230 1501,142 1538,155 1575,158 1610,142 1635,121 1656,118 1681,137 1710,185 1732,250 1751,324 1772,393 1787,451 1785,491 1776,523 1746,542 1720,558 1704,584 1679,616 1643,629 1601,646 1575,670 1549,700 1525,717 1487,720 1450,705 1421,700 1389,710 1357,695 1325,677 1290,665 1257,661 1216,667 1170,669 1129,666 1089,649 1046,638 1012,639 977,660 942,679 906,691 863,696 823,710 796,715 762,707 728,685 698,675 654,669 613,663 576,655 534,634 498,618 458,599 421,569 388,535 352,511 314,491 275,471 241,442 214,407 191,363 179,328 174,300");
const rim=sampleRoadCurve([...coast,coast[0]],true,11).slice(0,-1).map(xy);
input.terrain={...input.terrain,halfLen:274,bridgeExtent:305,halfWidth:125,polygon:rim,authoredOnly:true,noParkedVehicles:true,roadsideLights:true,
 elevationZones:[
 {bounds:[-219,-57,-147,-17],height:3.15,feather:17},
 {bounds:[-142,-22,-69,28],height:3.2,feather:20},
 {bounds:[-32,-26,25,16],height:2.25,feather:16},
 {bounds:[50,9,130,65],height:3.65,feather:18},
 {bounds:[174,-31,220,38],height:4.6,feather:16},
 {bounds:[-36,28,41,65],height:2.9,feather:15},
 ].map(z=>({...z,feather:Math.max(z.feather,Math.ceil(z.height*9))})),walkways:[]};
delete input.terrain.islets;delete input.terrain.beachWidths;delete input.terrain.beachStrokes;
input.terrain.beachStrokes=[{radius:10,erase:false,points:parse("211,396 262,456 321,489 381,529 436,585 490,618 550,646 619,668 694,677").map(xy).flat()},
{radius:8,erase:false,points:parse("724,681 788,711 844,703 913,690 961,677 1006,645 1050,638 1099,654").map(xy).flat()}];
input.roads={...input.roads,paths:pixels.map(([id,name,type,sidewalk,p])=>({
 id,name,type,sidewalk,smooth:true,poles:type!=="lane",crosswalks:false,
 skipSidewalkAtBridge:id==="blue-spine",bridgeStyle:id==="blue-spine"?"teal":"concrete",bridgeHeight:1.25,points:parse(p).map(xy)
}))};
input.objects=[];
input.zones=emptyZones();
const map=normalizeIslandMap(input,input.regionId),ctx=context(map);
ctx.placementSize=(key,seed,scale)=>{
 const size=getAssetApproxSize("house:"+key,seed,scale);
 // Mansion assets include a large garden, pool, fence and court even with ground pads hidden.
 if(!key.startsWith("mansion_"))return size;
 const dimensions={mansion_mediterranean:[32,29],mansion_colonial:[34,30],mansion_spanish:[36,31]};
 const [w,d]=dimensions[key]??[42,35];
 return {...size,w:w*scale,d:d*scale};
};
const rand=(seed)=>{let n=seed>>>0;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)};
const rng=rand(2931147), choose=a=>a[Math.floor(rng()*a.length)];
function density(x,z) {
 if(x<-143&&z>0||x<-188)return "housing-budget";
 if(x>145&&z < -10 || x>109&&z>34)return "housing-rich";
 if(x>52&&x<116&&z>-18&&z<37)return "commercial-premium";
 if(x>-97&&x<62&&z>-22&&z<48)return "commercial-budget";
 return x<36?"housing-budget":"housing-rich";
}
const civic=[
 ["civic-vice-key-1-hospital","hospital","Aster Coast Medical",1010,476,1.12],
 ["civic-vice-key-1-police","policeStation","Vice Key Police",774,473,1.16],
 ["civic-vice-key-1-fire","fireStation","Station 01 · Aster Key",1243,541,1.14],
];
const landmarks=[
 ["citrus-grocery","groceryStore","Citrus Market",888,381,.95],["shoreline-diner","diner","Seagrape Diner",382,417,.94],
 ["house-of-palms","mansion_mediterranean","Pearl Ridge Villa",1640,445,.93],
 ["pearl-veranda","mansion_colonial","Laurel Veranda",1423,603,.95],
 ["laurel-inn","ocean_view_hotel","Laurel Bay Inn",1254,413,.80],
 ["salt-coffee","diner","Salt Coffee",1118,350,.79],["garden-grocery","groceryStore","Hibiscus Corner",1190,411,.85],
 ["west-supplies","fishStand","Bellflower Bait & Ice",269,285,.83],["seagrape-fish","fishStand","Seagrape Fish Counter",597,658,.87],
];
const placements=[];
function place(row,range,tag,idx) {
 const [id,key,name,px,py,scale0]=row; const [x,z]=xy([px,py]);
 let opt, scale;
 for(const factor of [1,.90,.82]){
   scale=r(scale0*factor);
   opt=addRoadLot(ctx,key,id,name,x,z,scale,tag,73500+idx,range);
   if(opt)break;
 }
 if(opt) placements.push({opt,id,tag,scale,key});
 else console.warn("Unplaced",id);
 return opt;
}
civic.forEach((row,i)=>place(row,72,"civic",i));
landmarks.forEach((row,i)=>place(row,40,"landmark",100+i));
const groups={
 "housing-budget":["ref1","ref2","ref3","ref4","trailer_single_wide","ref1","randomStilt"],
 "housing-rich":["mansion_spanish","ref1","ref2","ref3","ref4","ref2","ref3"],
 "commercial-budget":["fishStand","diner","groceryStore","randomShop","ref1","ref2"],
 "commercial-premium":["mansion_colonial","groceryStore","diner","randomCommercial","ref1"],
};
let ix=0;
for(const {road,samples,width} of ctx.roads) {

 let next=7+8*rng(),walk=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(len<.01)continue;
  if(next>walk+len){walk+=len;continue;}
  const t=(next-walk)/len,px=a[0]+t*dx,pz=a[1]+t*dz;
  next+=12+7*rng();walk+=len;
  if(!onCustomLand(px,pz,3,map.terrain))continue;
  for(const side of rng()<.5?[-1,1]:[1,-1]){
   if(rng()<.15)continue;
   const nx=-dz/len*side,nz=dx/len*side;
   const target=[px+nx*(width*.5+9),pz+nz*(width*.5+9)];
   const zone=density(...target);
   const key=choose(groups[zone].filter(k=>PRESETS[k]||["randomShop","randomStilt","randomCommercial"].includes(k)));
   const label=road.name.split(" ")[0]+" "+(7+ix*2)+(zone.startsWith("housing")?"":" · Streetfront");
   ix++;
   // Town-centre parcels remain tight; larger villas have deliberate setbacks.
   const scale=r((zone==="housing-rich"?.84:.75)+rng()*.21);
   if(!PRESETS[key])continue; // never call placement with a nonexistent preset
   const opt=addRoadLot(ctx,key,"vk-lot-"+ix,label,...target,scale,"town",6200+ix,6,
     (x,z)=>density(x,z)===zone && onCustomLand(x,z,4,map.terrain));
   if(opt)placements.push({opt,id:"vk-lot-"+ix,tag:"town",scale,key});
  }
 }
}

const segDist=(x,z,s)=>closestPointOnSegment2D(x,z,...s.a,...s.b).dist;
const marked=[]; map.terrain.walkways ??= [];
for(const [i,p] of placements.entries()){
 if(map.terrain.walkways.length>=32)break;
 const {b,px,pz,nx,nz,half}=p.opt;
 if(!(p.tag==="civic"||p.tag==="landmark"||i%6===0))continue;
 const visual=getAssetApproxSize("house:"+p.key,1,p.scale);
 const edge=[px+nx*(half+.12),pz+nz*(half+.12)];
 const reach=Math.hypot(b.x-edge[0],b.z-edge[1])-visual.d*.5-.45;
 if(reach<.75||reach>14)continue;
 const end=[edge[0]+nx*reach,edge[1]+nz*reach];
 if(ctx.colliders.some(c=>c!==b && closestPointOnSegment2D(c.x,c.z,...edge,...end).dist<Math.min(c.halfW,c.halfD)+1.35))continue;
 map.terrain.walkways.push({id:"drive-"+p.id,name:p.tag==="civic"?"Civic entry":"Private approach",surface:"concrete",
  width:p.tag==="civic"?2.8:1.65,points:[edge.map(r),end.map(r)]});
 marked.push({edge,end});
}
function prop(id,asset,x,z,scale,yaw=0){map.objects.push({id,source:"added",category:["leafy","poinciana","bush","palm","grass"].includes(asset)?"foliage":"prop",name:asset,assetType:asset,seed:7300+map.objects.length,pos:[r(x),0,r(z)],scale:r(scale),rotY:r(yaw)});}
for(let i=0;i<1700;i++){
 const x=-239+512*rng(), z=-69+164*rng(), direct=density(x,z);
 const asset=z>43&&x<-45?choose(["palm","grass","bush","palm"]):
  direct==="housing-rich"?choose(["poinciana","leafy","bush","grass"]):choose(["leafy","leafy","palm","bush","grass"]);
 const radius=asset==="grass"?.9:asset==="bush"?1.6:2.65;
 if(!onCustomLand(x,z,radius+1,map.terrain))continue;
 if(ctx.segments.some(s=>segDist(x,z,s)<s.half+radius+.8))continue;
 if(ctx.colliders.some(c=>Math.abs(x-c.x)<c.halfW+radius&&Math.abs(z-c.z)<c.halfD+radius))continue;
 if(marked.some(p=>closestPointOnSegment2D(x,z,...p.edge,...p.end).dist<radius+1.4))continue;
 if(map.objects.some(o=>o.category==="foliage"&&Math.hypot(x-o.pos[0],z-o.pos[2])<radius+1.35))continue;
 prop("vk-green-"+i,asset,x,z,.68+rng()*.57,rng()*6.28);
}
for(const [i,[x,y,angle,size]] of [[284,193,180,1],[394,232,180,.83],[1028,231,180,.86],[1190,264,180,.87],[1457,187,145,.8],[393,541,22,1],[656,670,8,1.14],[870,696,0,.82],[1188,670,0,1.06],[1324,675,-7,.85],[1548,700,0,.94],[1646,630,-28,.83],[1781,484,-90,.82]].entries()){
 const [a,b]=xy([x,y]); const key="pier:short";
 if(i>=0){
  const yaw=angle*Math.PI/180;
  map.objects.push({id:"vk-coast-pier-"+i,source:"added",category:"pier",name:"Aster Coast dock "+(i+1),assetType:key,
   seed:1,pos:[r(a+Math.sin(yaw)*3.2),0,r(b+Math.cos(yaw)*3.2)],rotY:r(yaw),scale:size});
 }
}
map.zones ??= emptyZones(); const cells=map.zones.cells, cell=map.zones.cell;
for(let x=-80;x<=85;x++)for(let z=-25;z<=30;z++){
 const px=(x+.5)*cell,pz=(z+.5)*cell;
 if(onCustomLand(px,pz,4,map.terrain))cells[zoneCellKey(x,z)]=density(px,pz);
}
for(const {opt:{b},tag} of placements){
 if(tag!=="civic")continue;
 const x=Math.floor(b.x/cell),z=Math.floor(b.z/cell);
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  const k=zoneCellKey(x+dx,z+dz); if(cells[k])map.zones.protected[k]="civic";
 }
}
const results=validateIslandMap(map,map.regionId);
if(!results.ok)throw Error(results.errors.join("\n"));
fs.writeFileSync(file,formatNeighborhoodMap(results.map));
console.log("Vice Key:",map.roads.paths.length,"paths;",placements.length,"buildings;",map.objects.filter(o=>o.category==="foliage").length,"plants;",map.terrain.walkways.length,"entries");
