import * as THREE from "three";
import { applyNpcEmote } from "../npcs3d/emotes.js";
import { NPC_STUDIO_PRESETS } from "../npcs3d/presets.js";
import { NPC_EMOTES } from "../shared/npc-emote-catalog.js";
import { buildWorldNpc,NPC_FLOOR_OFFSET } from "./world-npc-look.js";
import { projectOverlayPoint } from "./nametag.js";
import { compileDirectorScene } from "./director-timeline.js";
import { DIRECTOR_PLAYER_LOOK,DIRECTOR_PLAYER_PRESET,DIRECTOR_SCENES } from "./director-scenes.js";

// Loaded only by the loopback developer Solo capture page.
export function createSceneDirector({renderer,player,dayNight,regionId,ready,openVenue,
  venueMatches,floorAt,crowd,venues,clearInput,clearDialogue,lightActor}) {
  const projection=new THREE.Vector3();
  let take=null,last={state:"idle"};
  const status=()=>take ? {id:take.scene.id,state:take.state,seconds:take.time,duration:take.scene.duration} : {...last};

  function stop(state="stopped") {
    if(!take) return status();
    const job=take;
    take=null;
    job.abort.abort();
    for(const actor of job.actors) {
      actor.npc.group.removeFromParent();
      actor.npc.dispose();
    }
    job.overlay?.remove();
    if(job.saved) {
      for(const group of job.hiddenCrowd) group.visible=true;
      player.group.visible=job.saved.playerVisible;
      document.body.classList.toggle("game-ui-hidden",job.saved.hudHidden);
      document.body.classList.toggle("wake-cinematic",job.saved.namesHidden);
      renderer.perspectiveCamera.fov=job.saved.fov;
      renderer.perspectiveCamera.updateProjectionMatrix();
      if(renderer.mode!==job.saved.mode) renderer.setMode(job.saved.mode);
      dayNight.setManualOverride(job.saved.time);
      clearInput();
    }
    return last={id:job.scene.id,state,seconds:job.time,duration:job.scene.duration};
  }

  async function prepare(source) {
    const scene=compileDirectorScene(typeof source==="string" && Object.hasOwn(DIRECTOR_SCENES,source)
      ? DIRECTOR_SCENES[source] : source);
    if(scene.regionId!==regionId) throw Error("Director: open the "+scene.regionId+" map first");
    stop();
    const job=take={scene,state:"loading",time:0,actors:[],hiddenCrowd:[],abort:new AbortController()};
    try {
      await ready(job.abort.signal);
      await openVenue(scene.venue,job.abort.signal);
      job.abort.signal.throwIfAborted();
      job.saved={playerVisible:player.group.visible,hudHidden:document.body.classList.contains("game-ui-hidden"),
        namesHidden:document.body.classList.contains("wake-cinematic"),
        fov:renderer.perspectiveCamera.fov,mode:renderer.mode,time:dayNight.manualTime};
      clearInput();
      clearDialogue();
      document.body.classList.add("game-ui-hidden","wake-cinematic");
      if(renderer.mode!=="thirdPerson") renderer.setMode("thirdPerson");
      if(scene.hour!==null) dayNight.setManualOverride(scene.hour/24);
      job.overlay=document.createElement("div");
      job.overlay.id="director-speech-overlay";
      job.overlay.style.cssText="position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:55";
      job.overlay.setAttribute("aria-live","polite");
      document.body.append(job.overlay);
      for(const entry of scene.cast) {
        const npc=buildWorldNpc(entry.preset===DIRECTOR_PLAYER_PRESET?DIRECTOR_PLAYER_LOOK:entry.preset,{articulated:true});
        const el=document.createElement("div");
        el.className="world-speech-text";
        el.style.fontSize="clamp(16px,3.6vw,25px)";
        el.hidden=true;
        job.actors.push({npc,el,text:""});
        renderer.scene.add(npc.group);
        lightActor?.(npc);
        job.overlay.append(el);
      }
      // Leave venue background life intact except for extras on cast marks.
      for(const group of crowd()) {
        if(group.visible && (scene.hideCrowd || scene.cast.some(a=>
          Math.hypot(a.x-group.position.x,a.z-group.position.z)<.72))) {
          job.hiddenCrowd.push(group);
          group.visible=false;
        }
      }
      job.state="ready";
      return status();
    } catch(error) {
      if(take===job) stop("error");
      throw error;
    }
  }

  async function play(source) {
    if(source!==undefined) await prepare(source);
    if(!take || take.state==="loading") throw Error("Director: no prepared scene");
    take.time=0;
    take.started=performance.now();
    take.state="playing";
    return status();
  }

  function seek(seconds) {
    if(!take || take.state==="loading" || !Number.isFinite(seconds)) throw Error("Director: prepare a scene before seeking");
    take.time=Math.max(0,Math.min(take.scene.duration,seconds));
    take.state="paused";
    return status();
  }

  function update(now) {
    if(!take || take.state==="loading") return;
    const job=take;
    if(!venueMatches(job.scene.venue)) {stop("venue-changed");return;}
    if(job.state==="playing") {
      job.time=Math.max(0,Math.min(job.scene.duration,(now-job.started)/1000));
      if(job.time>=job.scene.duration) {stop("finished");return;}
    }
    const frame=job.scene.frame(job.time);
    const {eye,target,fov}=frame.camera;
    const camera=renderer.camera;
    camera.position.set(...eye);
    camera.lookAt(...target);
    if(camera.fov!==fov) {camera.fov=fov;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld();
    player.group.visible=false;
    for(const group of job.hiddenCrowd) group.visible=false;
    let previousLine=null;
    for(let i=0;i<job.actors.length;i++) {
      const a=job.actors[i],pose=frame.actors[i],group=a.npc.group;
      group.position.set(pose.x,floorAt(pose.x,pose.z)+NPC_FLOOR_OFFSET,pose.z);
      group.rotation.y=pose.heading;
      if(pose.emote) applyNpcEmote(a.npc,pose.emote,pose.emoteTime);
      else a.npc.setPose(pose.walking?"walk":"idle",job.time*(pose.walking?9:2)+i);
      if(pose.text!==a.text) a.el.textContent=a.text=pose.text;
      a.npc.parts.headPivot.getWorldPosition(projection);
      projection.y+=.38;
      const visible=!!pose.text && projectOverlayPoint(projection,camera) &&
        Math.abs(projection.x)<1 && Math.abs(projection.y)<1;
      a.el.hidden=!visible;
      if(visible) {
        const width=window.innerWidth,height=window.innerHeight,margin=Math.min(120,width*.22);
        const x=Math.max(margin,Math.min(width-margin,(1+projection.x)*width/2));
        let y=Math.max(75,(1-projection.y)*height/2);
        if(previousLine && Math.abs(x-previousLine.x)<2*margin && Math.abs(y-previousLine.y)<60)
          y=Math.max(48,previousLine.y-60);
        previousLine={x,y};
        a.el.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-100%)`;
      }
    }
  }

  window.addEventListener("pagehide",()=>stop());
  for(const name of ["keydown","keyup","pointerdown","wheel"]) window.addEventListener(name,event=>{
    if(!take || event.metaKey || event.ctrlKey || event.altKey) return;
    if(name==="keydown" && event.key==="Escape") stop();
    event.stopImmediatePropagation();
    event.preventDefault();
  },{capture:true,passive:false});

  return {update,get active(){return Boolean(take?.saved);},api:Object.freeze({
    list:()=>Object.keys(DIRECTOR_SCENES),
    venues,
    presets:()=>[DIRECTOR_PLAYER_LOOK,...NPC_STUDIO_PRESETS].map(({id,name})=>({id,name})),
    emotes:()=>NPC_EMOTES.map(({id,duration})=>({id,duration})),
    prepare,play,seek,stop:()=>stop(),status,
  })};
}
