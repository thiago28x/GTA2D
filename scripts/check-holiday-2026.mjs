// Run: bun scripts/check-holiday-2026.mjs [asset ids...]
// Writes local evidence only; uses an isolated memory server and browser profile.
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
const root=resolve(import.meta.dir,".."),out=process.env.HOLIDAY_REVIEW_OUT || join(tmpdir(),"gta2d-holiday-review");
const chromeBin=process.env.CHROME_BIN || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium",process.env.PROGRAMFILES && join(process.env.PROGRAMFILES,"Google/Chrome/Application/chrome.exe")].filter(Boolean).find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to a Chrome/Chromium executable.");
await mkdir(out,{recursive:true});
const {HOLIDAY_2026}=await import(root+"/shared/holiday-2026-catalog.js");
const {createGameServer}=await import(root+"/server/index.js");
const server=await createGameServer({databaseUrl:"",host:"127.0.0.1",port:0,devMode:true,serveStatic:true,trafficCount:0,liveViceKeyStory:false});
const profile=await mkdtemp(join(tmpdir(),"tv-xmas-review-"));
const chrome=spawn(chromeBin,["--headless=new","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let target;for(let i=0;i<140&&!target;i++){try{const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page")}catch{}await Bun.sleep(100)}
 if(!target)throw Error("Chrome debugging port unavailable");
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const waits=new Map(),faults=[];
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){waits.get(m.id)?.(m);waits.delete(m.id)}if(m.method==="Runtime.exceptionThrown")faults.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error(method+" timeout")),20000);waits.set(id,x=>{clearTimeout(timer);x.error?no(Error(x.error.message)):ok(x.result)});ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const wait=async(expr,label)=>{for(let i=0;i<120;i++){try{if(await evalJS(expr))return}catch{}await Bun.sleep(150)}throw Error(label+" not ready: "+JSON.stringify(faults)+" status="+await evalJS("document.querySelector('#loading')?.textContent"))};
 const size=(width,height,mobile=false)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 const shot=async(name,canvas=true)=>{const clip=canvas?await evalJS("(()=>{const r=document.querySelector('#viewportWrap').getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height,scale:1}})()"):undefined;const res=await call("Page.captureScreenshot",{format:"png",...(clip?{clip,captureBeyondViewport:true}:{})});await Bun.write(out+"/"+name+".png",Buffer.from(res.data,"base64"))};
 await call("Runtime.enable");await call("Page.enable");await size(1366,900);
 await call("Page.navigate",{url:server.url+"/holiday2026.html"});
 const results=[];
 const only=process.argv.slice(2);const list=only.length?HOLIDAY_2026.filter(a=>only.includes(a.id)):HOLIDAY_2026;
 if(only.length&&list.length!==new Set(only).size)throw Error("Unknown asset id");
 await wait("document.querySelectorAll('[data-asset]').length===10","asset list");
 for(const asset of list){
  await evalJS(`document.querySelector('[data-light="day"]').click();document.querySelector('[data-asset="${asset.id}"]').click()`);
  await wait(`document.querySelector('#viewport').dataset.model===${JSON.stringify(asset.id)} && document.querySelector('#loading').hidden`,asset.name);
  await Bun.sleep(200);await shot(asset.id+"-day");
  const triangles=await evalJS("Number(document.querySelector('#viewport').dataset.triangles)");
  if(!Number.isFinite(triangles)||triangles<=0)throw Error("Invalid triangles "+asset.name);
  await evalJS("document.querySelector('#rear').click()");await shot(asset.id+"-rear");
  await evalJS("document.querySelector('#reset').click();document.querySelector('[data-light=\"dusk\"]').click()");await shot(asset.id+"-dusk");
  results.push({id:asset.id,triangles});console.log("OK",asset.name,triangles);
 }
 await evalJS("document.querySelector('[data-light=\"day\"]').click()");await shot("studio",false);
 await size(390,844,true);await Bun.sleep(200);await shot("mobile",false);
 if(!await evalJS("document.documentElement.scrollWidth<=innerWidth"))throw Error("Mobile overflow");
 await evalJS("document.querySelector('#pixelScale').value='3';document.querySelector('#pixelScale').dispatchEvent(new Event('change'))");
 if(!await evalJS("document.querySelector('#viewport').width===Math.floor(document.querySelector('#viewportWrap').clientWidth/3)"))throw Error("Pixel control failed");
 if(faults.length)throw Error(JSON.stringify(faults));
 await Bun.write(out+"/stats.json",JSON.stringify(results,null,2));console.log("All selected meshes rendered, day/rear/dusk; pixel and mobile controls passed.");
}finally{ws?.close();chrome.kill();await Bun.sleep(200);await rm(profile,{recursive:true,force:true});await server.stop()}
