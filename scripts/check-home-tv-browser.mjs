// Optional browser smoke: CHROMIUM_BIN=/path/to/chromium bun scripts/check-home-tv-browser.mjs
// Only a temporary browser profile, an ephemeral loopback server, and seeded
// Solo test fixtures. Never sign in, touch a live save, or open a paid service.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve} from "node:path";
import {createGameServer} from "../server/index.js";

const output=resolve(process.env.HOME_BROWSER_OUT??tmpdir()+"/gta2d-home-tv-qa");
const executable=process.env.CHROMIUM_BIN??"chromium";
const profile=await mkdtemp(tmpdir()+"/gta2d-home-profile-");
await mkdir(output,{recursive:true});
const server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",devMode:true,
  serveStatic:true,trustProxy:false,apiUrl:"",googleClientId:"",metaPixelId:""});
const chrome=spawn(executable,["--headless=new",...(process.env.HOME_CHROMIUM_NO_SANDBOX==="1"?["--no-sandbox"]:[]),
  "--mute-audio","--enable-unsafe-swiftshader",
  "--use-gl=angle","--use-angle=swiftshader","--in-process-gpu","--disable-dev-shm-usage",
  "--disable-background-networking","--no-first-run","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0",
  "--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let browserError,socket,seq=0;
chrome.on("error",error=>browserError=error);
const replies=new Map(),uncaught=[];
const command=(method,params={})=>new Promise((ok,no)=>{
  const id=++seq,t=setTimeout(()=>no(Error(method+" timed out")),30_000);
  replies.set(id,r=>{clearTimeout(t);r.error?no(Error(r.error.message)):ok(r.result);});
  socket.send(JSON.stringify({id,method,params}));
});
const evaluate=async expression=>{
  assert.equal(uncaught.length,0,uncaught.join("\n"));
  const r=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result.value;
};
async function wait(label,expression,n=130){
  for(let i=0;i<n;i++){
    const value=await evaluate(expression);
    if(value)return value;
    await Bun.sleep(100);
  }
  const observed=await evaluate(`({title:document.title,status:document.querySelector("#loadingStatus")?.textContent,
    prompt:document.querySelector("#interactPrompt")?.textContent,toast:document.querySelector(".pickup-toast")?.textContent,
    room:window.qa?.p.interior?.type,host:window.qa?.p.interior?.position,
    guest:window.qa?.p.interior?.cast.filter(a=>a.companion).map(({x,z,seat,homeRoutine})=>({x,z,seat,routine:homeRoutine?.id}))})`);
  throw Error("Timed out: "+label+" "+JSON.stringify(observed));
}
async function key(k){
  const params={key:k,code:"Key"+k.toUpperCase(),windowsVirtualKeyCode:k.toUpperCase().charCodeAt(0)};
  await command("Input.dispatchKeyEvent",{...params,type:"keyDown"});
  await Bun.sleep(85);
  await command("Input.dispatchKeyEvent",{...params,type:"keyUp"});
}
async function shot(name){
  const png=await command("Page.captureScreenshot",{format:"png"});
  await Bun.write(resolve(output,name+".png"),Buffer.from(png.data,"base64"));
}
async function settleEntry(){
  await wait("owned room",`qa.d.interiorState?.property?.access==="owner"`);
  // The body can be set to the doorway spawn after the first indoor state.
  await Bun.sleep(1350);
}
async function walkToTv(){
  await evaluate(`(()=>{
    qa.go({...qa.tv.approach[0],heading:1.4});
    qa.d.renderer.azimuth=1.27;qa.d.renderer.zoom=.88;
    qa.d.renderer.cameraSettings.walkingTilt=39;
  })()`);
}

try {
  let target;
  for(let i=0;i<130&&!target;i++){
    if(browserError)throw browserError;
    try{
      const [port]=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n");
      target=(await (await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page");
    }catch{}
    if(!target)await Bun.sleep(100);
  }
  assert.ok(target,"Chromium did not expose the isolated game tab");
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
  socket.onmessage=({data})=>{
    const m=JSON.parse(data);
    if(m.id){replies.get(m.id)?.(m);replies.delete(m.id);}
    if(m.method==="Runtime.exceptionThrown")uncaught.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
  };
  await command("Runtime.enable");await command("Page.enable");
  await command("Emulation.setDeviceMetricsOverride",{width:1356,height:884,deviceScaleFactor:1,mobile:false});
  await command("Page.navigate",{url:server.url+"/game.html?offline=1&regionId=vice-key-1&lang=pt-BR&debug=1"});
  await wait("local Solo settled",`Boolean(window.__TV_DEBUG__?.net.soloRoom && !document.querySelector("#loadingScreen:not(.done):not([hidden])"))`,250);
  await evaluate(`(async()=>{
    const d=window.__TV_DEBUG__,room=d.net.soloRoom,p=room.players.get(d.net.playerId);
    const [{companionProfile},{listProperties},{homeTelevisions},{interiorRoom}]=await Promise.all([
      import("/shared/companions.js"),import("/shared/property-catalog.js"),import("/shared/home-tv.js"),import("/shared/interiors.js"),
    ]);
    const def=listProperties(room.map,"vice-key-1").find(x=>x.modelId==="palm_bend_garage_house"&&!x.storyOnly);
    const door=room.doorsById.get(def.doorId),npc=companionProfile("companion:kandy");
    room.store.sessionHousing.grant(p.id,def,"qa-isolated");
    room.npcs.recordCompanion(p,npc,"tv-test-outing","first_ride",5,12);
    await Promise.all(p.npcs.companionWrites.values());
    window.qa={d,room,p,door,tv:homeTelevisions(def.modelId)[0],interiorRoom,
      go(pt){d.net.beginVisit(p.interior.visitId);Object.assign(p.interior.position,{...pt,vx:0,vz:0});d.player.setPosition(pt.x,pt.z,pt.heading??0);},
      tvVisible(){return d.renderer.scene.getObjectByName("Active television screen")?.visible===true;}
    };
    d.teleport(door.x,door.z,door.exitHeading);
    document.querySelector("#gameCanvas").focus();
 })()`);
  await wait("door prompt",`!document.querySelector("#interactPrompt").classList.contains("hidden")`);
  await key("e");await settleEntry();await walkToTv();
  await wait("PT-BR TV prompt",`document.querySelector("#interactPrompt").textContent.includes("Ligar a TV")`);
  await key("e");
  await wait("TV powered by real E action",`qa.p.interior.homeTvSettings?.get(qa.tv.fixtureId)===true && qa.tvVisible() &&
    document.querySelector("#interactPrompt").textContent.includes("Desligar a TV")`);
  await shot("tv-on-palm-bend");

  await key("p");
  await wait("regular phone open",`!document.querySelector("#vice-key-phone").hidden`);
  await evaluate(`[...document.querySelectorAll("#vice-key-phone .dockside-list-row")].find(b=>b.textContent.includes("Waifus")).click()`);
  await wait("eligible home invitation",`document.querySelector("[data-home-invite]")?.disabled===false`);
  await evaluate(`document.querySelector("[data-home-invite]").click()`);
  await wait("Kandy enters through the door",`Boolean(qa.p.interior.cast.find(a=>a.companion))`);
  // Stay at the switch, within conversational range but clear of her path.
  // Moving the host back to the entrance spawn would put them at Kandy's
  // exact coordinates, where the real request correctly asks for room.
  await wait("guest and host have space to talk by the TV",`(()=>{
    const actor=qa.p.interior.cast.find(a=>a.companion), host=qa.p.interior.position;
    const gap=Math.hypot(actor.x-host.x,actor.z-host.z);
    return gap>.67 && gap<4 && Boolean(document.querySelector("#partyHud .party-hud-member"));
  })()`);
  await evaluate(`(()=>{
    document.querySelector("#partyHud .party-hud-member").click();
    [...document.querySelectorAll("#partyHud .party-hud-menu button")].find(b=>b.textContent==="Em casa").click();
    [...document.querySelectorAll("#partyHud .party-hud-menu button")].find(b=>b.textContent==="Colocar algo na TV").click();
  })()`);
  await wait("Kandy joins the already-on TV",`(()=>{
    const a=qa.p.interior.cast.find(a=>a.companion);
    return a?.homeRoutine?.id==="watch" && a.homeRoutine.screenAlreadyOn && a.seat>.2;
  })()`,185);
  const seat=await evaluate(`(()=>{
    const a=qa.p.interior.cast.find(a=>a.companion);return qa.seat=[a.x,a.z,a.seat,a.heading,a.homeRoutine.seatFixtureId];
  })()`);
  await walkToTv();
  await wait("TV off prompt",`document.querySelector("#interactPrompt").textContent.includes("Desligar a TV")`);
  await Bun.sleep(500);await shot("kandy-watches-palm-bend");
  await key("e");
  await wait("quiet guest starts reading in the same seat",`(()=>{
    const a=qa.p.interior.cast.find(a=>a.companion);
    return a?.homeRoutine?.id==="read" && !qa.tvVisible() &&
      JSON.stringify([a.x,a.z,a.seat,a.heading,a.homeRoutine.seatFixtureId])===JSON.stringify(qa.seat);
  })()`);
  await Bun.sleep(780);await shot("kandy-reads-palm-bend");

  await evaluate(`{qa.previous=qa.p.interior;qa.go(qa.interiorRoom(qa.previous.type).exit);}`);
  await wait("own front exit prompt",`document.querySelector("#interactPrompt").textContent.includes("Sair")`);
  await key("e");
  await wait("exit cleans guest and room",`!qa.d.interiorState && !qa.p.interior && !qa.previous.cast.some(a=>a.companion)`);
  await Bun.sleep(1300);
  await evaluate(`qa.d.teleport(qa.door.x,qa.door.z,qa.door.exitHeading)`);
  await wait("front door is reachable again",`!document.querySelector("#interactPrompt").classList.contains("hidden")`);
  await key("e");await settleEntry();await walkToTv();
  await wait("new visit inherits no TV choice",`qa.p.interior.visitId!==qa.previous.visitId && !qa.p.interior.homeTvSettings &&
    !qa.tvVisible() && document.querySelector("#interactPrompt").textContent.includes("Ligar a TV")`);
  console.log("PASS: real PT-BR game, E switch, phone invite, guest watches then reads on same cushion, fresh re-entry. Chromium exceptions: 0.",seat);
  console.log("Review PNGs:",output);
} finally {
  socket?.close();chrome.kill();await Bun.sleep(350);await rm(profile,{recursive:true,force:true});await server.stop();
}
