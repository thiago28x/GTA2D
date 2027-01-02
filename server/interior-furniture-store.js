import {closeSync,fsyncSync,ftruncateSync,openSync,readFileSync,writeSync} from "node:fs";
import {writeAtomicAuthoringFile} from "./world/map-writer.js";
import {SERVICE_INTERIORS} from "../shared/service-interiors.js";
import {INTERIOR_FURNITURE_PREFIX,EMPTY_FURNITURE_OFFSET,sameFurnitureOffset,validFurnitureOffset,
  canPlaceInteriorFurniture,findFurnitureSource,parseFurnitureDupId} from "../shared/interior-furniture-layout.js";

const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const planFor=layout=>typeof layout==="string"&&Object.hasOwn(SERVICE_INTERIORS,layout)&&
  SERVICE_INTERIORS[layout].furnitureLayoutId===layout?SERVICE_INTERIORS[layout]:null;
function parseAuthoringSource(bytes){
  const source=bytes.toString("utf8").replace(/\r\n/g,"\n").trimEnd();
  if(!source.startsWith(INTERIOR_FURNITURE_PREFIX)||!source.endsWith(";"))
    throw Error("Unrecognized furniture authoring file.");
  const data=JSON.parse(source.slice(INTERIOR_FURNITURE_PREFIX.length,-1));
  if(!record(data)||Object.entries(data).some(([layout,items])=>!planFor(layout)||!record(items)||
    Object.entries(items).some(([id,offset])=>!findFurnitureSource(planFor(layout),id)||!validFurnitureOffset(offset))))
    throw Error("Invalid furniture authoring data.");
  return data;
}
export const readInteriorFurniture=path=>parseAuthoringSource(readFileSync(path));

function writeFurnitureSource(path,encoded,expectedBytes){
  try{
    writeAtomicAuthoringFile(path,encoded,{label:"Interior furniture"});
    return;
  }catch(error){
    if(process.platform!=="win32"||!["EPERM","EACCES","EBUSY"].includes(error.code))throw error;
  }
  // Windows may allow writing an open file but deny replacing its directory
  // entry (for example while a watcher has the file open). Never delete or
  // rename away the old file. Recheck the exact bytes before editing in place.
  const fd=openSync(path,"r+");
  function rewrite(bytes){
    for(let i=0;i<bytes.length;){
      const n=writeSync(fd,bytes,i,bytes.length-i,i);
      if(!n)throw Error("Could not complete the furniture write.");
      i+=n;
    }
    ftruncateSync(fd,bytes.length);
    fsyncSync(fd);
  }
  try{
    const previous=readFileSync(fd);
    if(!previous.equals(expectedBytes))throw Object.assign(Error("Furniture source changed before save."),{code:"SOURCE_CHANGED"});
    try{rewrite(Buffer.from(encoded,"utf8"));}
    catch(error){rewrite(previous);throw error;}
  }finally{closeSync(fd);}
}
export function saveInteriorFurniture(path,{layout,id,offset,expected}={}){
  const plan=planFor(layout);
  if(!plan||typeof id!=="string"||!id||!findFurnitureSource(plan,id)||
    !validFurnitureOffset(offset)||!validFurnitureOffset(expected))
    return {status:400,body:{error:"Choose a recognized furniture piece and a valid position."}};
  const source=readFileSync(path),data=parseAuthoringSource(source),items=data[layout]??{};
  const current=items[id]??EMPTY_FURNITURE_OFFSET;
  if(sameFurnitureOffset(current,offset))return {status:200,body:{ok:true,offset}};
  if(!sameFurnitureOffset(current,expected))
    return {status:409,body:{error:"This furniture was moved in another editor. Reload before editing it."}};
  const deletingDup=Boolean(parseFurnitureDupId(id))&&sameFurnitureOffset(offset,EMPTY_FURNITURE_OFFSET);
  if(!deletingDup&&!canPlaceInteriorFurniture(plan,id,offset,items))
    return {status:422,body:{error:"Keep furniture inside the room and out of walls, doors and other fixtures."}};
  const next={...items};
  if(sameFurnitureOffset(offset,EMPTY_FURNITURE_OFFSET))delete next[id];else next[id]=offset;
  if(Object.keys(next).length)data[layout]=next;else delete data[layout];
  writeFurnitureSource(path,INTERIOR_FURNITURE_PREFIX+JSON.stringify(data,null,2)+";\n",source);
  return {status:200,body:{ok:true,offset}};
}
export async function handleInteriorFurniture(req,path){
  const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
  if(req.method!=="GET"&&req.method!=="PUT")return json({error:"Method not allowed."},405);
  let input;
  if(req.method==="PUT"){
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??""))return json({error:"Expected JSON."},415);
    if(Number(req.headers.get("content-length"))>2048)return json({error:"Request is too large."},413);
    try{
      const raw=await req.text();
      if(raw.length>2048)return json({error:"Request is too large."},413);
      input=JSON.parse(raw);
      if(!record(input))return json({error:"Expected an object."},400);
    }catch{return json({error:"Invalid JSON."},400);}
  }
  try{
    if(req.method==="GET")return json({ok:true,layouts:readInteriorFurniture(path)});
    const result=saveInteriorFurniture(path,input);
    return json(result.body,result.status);
  }catch(error){
    if(error.code==="SOURCE_CHANGED")return json({error:"The layout changed before saving. Reload before retrying."},409);
    console.error("[interior furniture]",error);
    return json({error:"Could not read or write the authored furniture layout."},500);
  }
}
