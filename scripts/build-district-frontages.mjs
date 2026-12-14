// Small first examples of each class. No demolition or automatic bulk
// population: each candidate must fit its actual painted district.
import {readFileSync,writeFileSync} from "node:fs";
import {normalizeIslandMap,validateIslandMap} from "../shared/island-map-schema.js";
import {districtAt,protectionAt} from "../shared/island-zones.js";
import {context,addRoadLot,formatNeighborhoodMap} from "./build-island-neighborhoods.mjs";

export const EXAMPLES={
  "mangrove-bay-2":[
    ["lowbank-wash","mb-laundry","Lowbank Wash House",-74,14,.86,"commercial-budget",23],
    ["cove-rope","mb-supply","Cove Buckets & Rope",-51,-22,.85,"commercial-budget",27],
    ["tideglass","mb-tideglass","Tideglass Trading",75,4,.91,"commercial-premium",26],
    ["waterline","mb-waterline","Waterline Oyster Room",88,-5,.88,"commercial-premium",28],
    ["west-porch","mb-stilt","Lowbank Porch Cottage",-30,49,.88,"housing-budget",29],
    ["netwalk-cottage","mb-stilt","Netwalk Cottage",-36,43,.87,"housing-budget",30],
    ["ridge-veranda","mb-ridge","Hammock Ridge Veranda Home",40,-50,.95,"housing-rich",29],
    ["ridge-villa","mansion_mediterranean","Hammock Ridge House",68,-32,.76,"housing-rich",25],
    ["ridge-terrace","mb-ridge","Hammock Ridge Terrace House",28,-29,.90,"housing-rich",26],
  ],
  "pelican-strip-4":[
    ["value-motor-court","diner","North Motor Court Diner",18,-117,.88,"commercial-budget",26],
    ["north-service","fishStand","North Parkway Fish Counter",8,-159,.78,"commercial-budget",25],
    ["beach-watch","mb-gallery","Pelican Glass Gallery",58,-47,.80,"commercial-premium",20],
    ["beach-salon","mb-couture","Lagoon Atelier",54,-61,.77,"commercial-premium",35],
    ["lagoon-bungalow","ref1","Lagoon Row Bungalow",-31,17,.87,"housing-budget",25],
    ["lagoon-mobile","trailer_single_wide","Lagoon Court Trailer",-27,42,.84,"housing-budget",23],
    ["south-villa","mansion_spanish","South Dune House",32,95,.79,"housing-rich",28],
    ["south-veranda","mansion_colonial","South Shore Villa",36,110,.82,"housing-rich",29],
  ],
};

function run(){
 const dir=new URL("../data/island-maps/",import.meta.url);
 const selected=process.argv.slice(2);
 for(const [region,list] of Object.entries(EXAMPLES)){
  if(selected.length&&!selected.includes(region))continue;
  const url=new URL(region+".json",dir);
  const raw=JSON.parse(readFileSync(url,"utf8"));
  raw.objects=raw.objects.filter(o=>!o.id.startsWith("fd-"));
  const map=normalizeIslandMap(raw,region),ctx=context(map);
  const successes=[];
  for(const [i,[id,type,name,x,z,scale,zone,range]] of list.entries()){
    const fit=(u,v,b)=>{
      if(districtAt(map.zones,u,v)!==zone || protectionAt(map.zones,u,v))return false;
      const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
      return [-1,1].every(i=>[-1,1].every(j=>{
        const a=i*b.w*.82,w=j*b.d*.82;
        const wx=u+c*a+s*w,wz=v-s*a+c*w;
        return !protectionAt(map.zones,wx,wz)&&districtAt(map.zones,wx,wz)===zone;
      }));
    };
    let placed;
    for(const s of [scale,scale*.88,scale*.80]){
      placed=addRoadLot(ctx,type,"fd-"+id,name,x,z,s,"town",5400+i,range,fit);
      if(placed)break;
    }
    if(placed)successes.push([id,zone,placed.b.x,placed.b.z]);
    else console.log("NO SPACE",region,id);
  }
  raw.objects.push(...map.objects.filter(o=>o.id.startsWith("fd-")));
  const valid=validateIslandMap(raw,region);
  if(!valid.ok)throw Error(valid.errors.join("; "));
  writeFileSync(url,formatNeighborhoodMap(raw));
  console.log(region,JSON.stringify(successes));
 }
}
if(import.meta.url===new URL(process.argv[1],"file:").href)run();
