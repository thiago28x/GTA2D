// Run: bun scripts/check-holiday-showroom.mjs
// Writes local evidence only; uses an isolated PostgreSQL server and browser profile.
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
const root=resolve(import.meta.dir,".."),out=process.env.HOLIDAY_REVIEW_OUT || join(tmpdir(),"gta2d-holiday-showroom-qa");
const chromeBin=process.env.CHROME_BIN || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium",process.env.PROGRAMFILES && join(process.env.PROGRAMFILES,"Google/Chrome/Application/chrome.exe")].filter(Boolean).find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to a Chrome/Chromium executable.");
await mkdir(out,{recursive:true});
const {HOLIDAY_2026_SHOWROOM}=await import(root+"/shared/holiday-2026-catalog.js");
const {createGameServer}=await import(root+"/server/index.js");
const {startDisposablePostgres}=await import(root+"/server/test/helpers/disposable-postgres.js");
const pg=await startDisposablePostgres();
const server=await createGameServer({databaseUrl:pg.databaseUrl,seasonalClock:()=>Date.parse("2026-12-24T12:00:00Z"),host:"127.0.0.1",port:0,devMode:false,serveStatic:true,trafficCount:0,liveViceKeyStory:false});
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
 const shot=async(name)=>{const res=await call("Page.captureScreenshot",{format:"png"});await Bun.write(out+"/"+name+".png",Buffer.from(res.data,"base64"))};
 const expect=(value,label)=>{if(!value)throw Error(label);console.log("PASS",label)};
 await call("Runtime.enable");await call("Page.enable");await size(1366,900);
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en#christmas"});
 await wait("document.querySelectorAll('[data-holiday-id]').length===4","seasonal row");
 await wait("[...document.querySelectorAll('.holiday-art img')].every(i=>i.complete&&i.naturalWidth>0)","thumbnail loads");
 await Bun.sleep(500);
 await evalJS("document.querySelectorAll('#carGrid img').forEach(i=>i.loading='eager')");
 await wait("[...document.querySelectorAll('#carGrid img')].length===6 && [...document.querySelectorAll('#carGrid img')].every(i=>i.complete&&i.naturalWidth===960&&i.src.includes('/photos/'))","regular photo artwork");
 expect(await evalJS("!window.__GAME_CONFIG__.devMode && !document.querySelector('#holidayReviewLink') && document.querySelectorAll('#holidayRow article').length===4"),"production public four saleable cars");
 expect(await evalJS("document.querySelector('#holidayRow').scrollWidth<=document.querySelector('#holidayRow').clientWidth+1"),"all four cards fit desktop row");
 expect(await evalJS("!document.querySelector('canvas')"),"no WebGL before preview");
 await shot("desktop");
 await evalJS("document.querySelector('#cars').scrollIntoView({block:'start',behavior:'instant'})");await Bun.sleep(350);await shot("regular-cars");
 await evalJS("document.querySelector('#christmas').scrollIntoView({block:'start',behavior:'instant'})");
 for(const asset of HOLIDAY_2026_SHOWROOM.filter(a=>a.kind==="car")){
   await evalJS(`document.querySelector('[data-holiday-id="${asset.id}"] .holiday-inspect').click()`);
   await wait("document.querySelector('#previewDialog canvas') && document.querySelectorAll('#previewDialog .modal-actions button').length===2",asset.name);
   await shot(asset.id);await evalJS("document.querySelector('#previewDialog .modal-actions button').click()");
   await evalJS("document.querySelector('#previewClose').click()");
   await wait("!document.querySelector('#previewDialog canvas')","closed preview disposal");
   console.log("PASS preview",asset.name);
 }
 await evalJS("document.querySelector('#customs').scrollIntoView({block:'start',behavior:'instant'})");
 await wait("document.querySelectorAll('#customGrid img').length===9 && [...document.querySelectorAll('#customGrid img')].slice(0,3).every(i=>i.complete&&i.naturalWidth===960)","featured fitted customization photos");await shot("customs");
 await evalJS("document.querySelector('#customGrid .photo-inspect').click()");
 await wait("document.querySelector('#previewDialog').open&&document.querySelector('#previewBody img')?.naturalWidth===960","fitted vinyl photo in preview");await evalJS("document.querySelector('#previewClose').click()");
 await evalJS("document.querySelector('#allStyles').click();document.querySelectorAll('#customGrid img').forEach(i=>i.loading='eager')");
 await wait("document.querySelectorAll('#customGrid img').length===21 && [...document.querySelectorAll('#customGrid img')].every(i=>i.complete&&i.naturalWidth===960)","all premium cosmetics have fitted photos");
 await evalJS("document.querySelector('#paint').scrollIntoView({block:'start',behavior:'instant'})");
 await wait("document.querySelectorAll('#paintGrid img').length===8 && [...document.querySelectorAll('#paintGrid img')].slice(0,3).every(i=>i.complete&&i.naturalWidth===960)","paint photos");await shot("paint");
 await evalJS("document.querySelector('#allPaints').click();document.querySelectorAll('#paintGrid img').forEach(i=>i.loading='eager')");
 await wait("document.querySelectorAll('#paintGrid img').length===17&&[...document.querySelectorAll('#paintGrid img')].every(i=>i.complete&&i.naturalWidth===960)","all 17 paint presets have photos");
 await evalJS("document.querySelector('[data-paint-id=pink] button.store-get').click()");
 await wait("document.querySelector('#previewDialog').open&&document.querySelector('#previewTitle').textContent==='Bubblegum'&&document.querySelector('#previewBody').textContent.includes('$350')&&document.querySelector('#previewBody').textContent.includes('Pay ’n Spray')","paint is actual vehicle service, not standalone web sale");
 await evalJS("document.querySelector('#previewClose').click()");
 await size(390,844,true);await evalJS("document.querySelector('#christmas').scrollIntoView({block:'start',behavior:'instant'})");await Bun.sleep(350);await shot("mobile");
 expect(await evalJS("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#holidayRow').scrollWidth>document.querySelector('#holidayRow').clientWidth"),"mobile scroll confined to carousel");
 await evalJS("document.querySelector('#holidayNext').click()");await Bun.sleep(400);expect(await evalJS("document.querySelector('#holidayRow').scrollLeft>0"),"next arrow");
 await evalJS("document.querySelector('#holidayRow').scrollLeft=document.querySelector('#holidayRow').scrollWidth");await Bun.sleep(350);await shot("mobile-end");
 await evalJS("document.querySelector('[data-holiday-id=xmas-mistletoe-lowrider] .holiday-inspect').click()");await wait("document.querySelectorAll('#previewDialog .modal-actions button').length===2","mobile car");await shot("mobile-preview");await evalJS("document.querySelector('#previewClose').click()");
 for(const lang of ["pt","es","it"]){await call("Page.navigate",{url:server.url+"/showroom.html?lang="+lang+"#christmas"});await wait("document.querySelectorAll('[data-holiday-id]').length===4","localized row");expect(await evalJS("document.documentElement.scrollWidth<=innerWidth"),"no overflow "+lang)}
 expect(faults.length===0,"no browser exceptions");
}finally{ws?.close();chrome.kill();await Bun.sleep(200);await rm(profile,{recursive:true,force:true});await server.stop();await pg.stop()}
