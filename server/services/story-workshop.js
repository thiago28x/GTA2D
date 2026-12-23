import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { validateWorkshop, workshopMeta } from "../../shared/story-workshop.js";
import { readTextBounded } from "../http/util.js";
import { writeAtomicAuthoringFile } from "../world/map-writer.js";

const MAX_CATALOG_BYTES=96*1024;
const digest=raw=>createHash("sha256").update(raw).digest("hex");
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
function sourceStamp(path){
  const stat=lstatSync(path,{bigint:true});
  if(!stat.isFile())throw new Error("Mission catalog must be a regular file.");
  if(stat.size>BigInt(MAX_CATALOG_BYTES))throw new Error("Mission catalog is too large.");
  return [stat.dev,stat.ino,stat.size,stat.mtimeNs??stat.mtimeMs,stat.ctimeNs??stat.ctimeMs].join(":");
}

export function createStoryWorkshop(path){
  const meta=workshopMeta();
  function read(){
    const stamp=sourceStamp(path),bytes=readFileSync(path);
    if(bytes.length>MAX_CATALOG_BYTES)throw new Error("Mission catalog is too large.");
    const revision=digest(bytes);
    try{return {stamp,revision,catalog:validateWorkshop(JSON.parse(bytes.toString("utf8"))),error:null};}
    catch(error){return {stamp,revision,catalog:null,error:error.message,invalidBytes:bytes};}
  }
  let observed=read();
  // With no previously valid revision, fail visibly instead of substituting
  // an unrelated story. Once running, keep the last playable snapshot.
  if(observed.error)throw new Error("Mission catalog: "+observed.error);
  let cached={revision:observed.revision,catalog:observed.catalog},lastWarning=null;
  function inspect(force=false){
    if(force||sourceStamp(path)!==observed.stamp)observed=read();
    if(observed.catalog){cached={revision:observed.revision,catalog:observed.catalog};lastWarning=null;}
    return observed;
  }
  function warn(error){
    const message=String(error?.message??error);
    if(lastWarning!==message){console.warn("[story-workshop]",message);lastWarning=message;}
  }
  function snapshot(){
    try{const current=inspect();if(current.error)warn(current.error);}
    catch(error){warn(error);}
    return cached.catalog;
  }
  return {
    snapshot,
    async handle(request,availableAnchors={}){
      const responseMeta={...meta,unplacedAnchors:Object.keys(meta.anchors).filter(id=>!Object.hasOwn(availableAnchors,id)||!availableAnchors[id])};
      if(request.method!=="GET"&&request.method!=="PUT")return json({error:"Use GET or PUT."},405);
      let update;
      if(request.method==="PUT"){
        if(request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return json({error:"A JSON request is required."},415);
        try{
          const {text,bad}=await readTextBounded(request,MAX_CATALOG_BYTES);
          if(bad)throw new Error("Mission catalog is too large or could not be read.");
          update=JSON.parse(text);
          if(!update||typeof update.revision!=="string"||Object.hasOwn(update,"recover")&&update.recover!==true)throw new Error("Load the latest catalog before saving.");
          validateWorkshop(update.catalog);
        }catch(error){return json({error:error.message},400);}
      }
      try{
        // Re-read the source bytes regardless of its timestamp. No await
        // between the revision check and atomic replacement.
        const current=inspect(true);
        if(!update){
          if(current.error){
            warn(current.error);
            // Deliberately expose the malformed file's revision so explicit
            // recovery cannot overwrite another edit. Never auto-replace it.
            return json({revision:current.revision,catalog:cached.catalog,meta:responseMeta,sourceError:current.error});
          }
          return json({...cached,meta:responseMeta});
        }
        if(update.revision!==current.revision)return json({error:"The catalog changed in another tab or on disk. Reload it before saving."},409);
        if(current.error&&update.recover!==true)return json({error:"The source catalog is invalid. Reload recovery data and explicitly restore a valid catalog."},409);
        const raw=JSON.stringify(update.catalog,null,2)+"\n";
        if(Buffer.byteLength(raw)>MAX_CATALOG_BYTES)return json({error:"Mission catalog is too large."},400);
        if(sourceStamp(path)!==current.stamp)return json({error:"The catalog changed on disk during validation. Reload it before saving."},409);
        let recoveryBackup=null;
        if(current.error){
          // Preserve the exact malformed bytes before replacing them. logs/
          // is ignored by Git; digest naming ties this backup to its revision.
          recoveryBackup=join("logs","story-workshop-recovery",basename(path)+"."+current.revision+".invalid.json");
          writeAtomicAuthoringFile(join(dirname(path),recoveryBackup),current.invalidBytes,{label:"Mission recovery backup",createDirectory:true});
          if(sourceStamp(path)!==current.stamp)return json({error:"The catalog changed on disk during recovery. Reload it before saving."},409);
        }
        writeAtomicAuthoringFile(path,raw,{label:"Mission catalog"});
        // Successful rename is authoritative, even if a subsequent stat
        // cannot be obtained. A later snapshot will re-read the file.
        const revision=digest(raw),catalog=JSON.parse(raw);
        cached={revision,catalog};lastWarning=null;
        try{observed={stamp:sourceStamp(path),revision,catalog,error:null};}
        catch{observed={stamp:null,revision,catalog,error:null};}
        return json({...cached,meta:responseMeta,...(recoveryBackup?{recoveryBackup}:{} )});
      }catch(error){
        warn(error);
        return json({error:"Could not read or save the story catalog. The last playable catalog is unchanged."},500);
      }
    },
  };
}
