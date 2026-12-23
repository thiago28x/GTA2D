#!/usr/bin/env node
// Chrome DevTools Protocol cold-load waterfall and actual game-ready benchmark.
// Node 22+, Chromium/Chrome. No real account or purchases: public solo URL.
import {spawn} from "node:child_process";
import {mkdtempSync, rmSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {parseArgs} from "node:util";
const {values:o}=parseArgs({options:{url:{type:"string",default:"https://turbovice.online/game.html?offline=1"},out:{type:"string",default:"/tmp/game-load.json"},runs:{type:"string",default:"1"},rtt:{type:"string",default:"0"},mbps:{type:"string",default:"0"},cpu:{type:"string",default:"1"},help:{type:"boolean"},hardware:{type:"boolean"},verify:{type:"boolean"},profile:{type:"boolean"},mobile:{type:"boolean"},cache:{type:"boolean"},warm:{type:"boolean"},chrome:{type:"string",default:process.env.CHROME_BIN||"chromium"},timeout:{type:"string",default:"180000"}}});
if(o.help){
 console.log("node scripts/game-load-benchmark.mjs --url URL --out report.json [--runs 3] [--rtt 150 --mbps 10 --cpu 2 --mobile] [--cache|--warm] [--profile] [--hardware] [--verify (loopback debug only)]");
 process.exit(0);
}
if(o.verify && !["localhost","127.0.0.1"].includes(new URL(o.url).hostname))throw Error("--verify is loopback only");
if(o.verify){const debugUrl=new URL(o.url);debugUrl.searchParams.set("debug","1");o.url=debugUrl.href;}
for(const [k,min] of [["runs",1],["rtt",0],["mbps",0],["cpu",1],["timeout",1000]])if(!Number.isFinite(Number(o[k]))||Number(o[k])<min)throw Error("Invalid --"+k);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let reports=[];
for(let run=0;run<Number(o.runs);run++){
 const dir=mkdtempSync(join(tmpdir(),"tv-load-")), browser=spawn(o.chrome,["--headless=new",...(process.env.CHROME_NO_SANDBOX==="1"||process.getuid?.()===0?["--no-sandbox"]:[]),"--disable-dev-shm-usage","--no-first-run","--disable-background-networking","--disable-component-update","--disable-default-apps","--disable-sync",...(!o.hardware?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[]),...(process.env.HTTPS_PROXY && !["localhost","127.0.0.1","[::1]"].includes(new URL(o.url).hostname) ? ["--proxy-server="+process.env.HTTPS_PROXY,"--proxy-bypass-list=<-loopback>"] : []),"--remote-debugging-port=0","--user-data-dir="+dir,"about:blank"],{stdio:["ignore","ignore","pipe"]});
 let chromeErr="";browser.stderr.on("data",b=>chromeErr=(chromeErr+b).slice(-2000));
 let ws;
 try{
  let port;for(let i=0;i<200;i++){if(browser.exitCode!==null)break;try{port=readFileSync(join(dir,"DevToolsActivePort"),"utf8").split("\n")[0];break}catch{await sleep(50)}}
  if(!port)throw Error("Chrome didn't start: "+chromeErr);
  const tabs=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
  ws=new WebSocket(tabs.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let seq=0,pending=new Map(),reqs=new Map(),messages=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(m.error.message)):p?.resolve(m.result);return}
   const p=m.params||{},id=p.requestId;
   if(m.method==="Network.requestWillBeSent"){const row={id,url:p.request.url,method:p.request.method,type:p.type,start:p.timestamp,initiator:p.initiator?.type,initiatorUrl:p.initiator?.url||p.initiator?.stack?.callFrames?.[0]?.url};reqs.set(id,row)}
   if(m.method==="Network.responseReceived"&&reqs.has(id)){Object.assign(reqs.get(id),{status:p.response.status,protocol:p.response.protocol,mime:p.response.mimeType,ttfb:p.timestamp-reqs.get(id).start,headers:Object.fromEntries(Object.entries(p.response.headers).filter(([k])=>["cache-control","content-encoding","content-length","content-type","cf-cache-status","server-timing","etag","vary"].includes(k.toLowerCase()))),cache:p.response.fromDiskCache||p.response.fromServiceWorker})}
   if(m.method==="Network.loadingFinished"&&reqs.has(id))Object.assign(reqs.get(id),{end:p.timestamp,bytes:p.encodedDataLength});
   if(m.method==="Network.loadingFailed"&&reqs.has(id))Object.assign(reqs.get(id),{end:p.timestamp,error:p.errorText});
   if(m.method==="Runtime.exceptionThrown")messages.push({exception:p.exceptionDetails?.exception?.description||p.exceptionDetails?.text});
   if(m.method==="Runtime.consoleAPICalled"&&["error","warning"].includes(p.type))messages.push({type:p.type,text:p.args?.map(a=>a.value??a.description).join(" ")});
  };
  const c=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out"));},45000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});ws.send(JSON.stringify({id,method,params}))});
  await c("Page.enable");await c("Network.enable");await c("Runtime.enable");await c("Performance.enable");
  await c("Network.setCacheDisabled",{cacheDisabled:!(o.warm||o.cache)});
  await c("Emulation.setCPUThrottlingRate",{rate:Number(o.cpu)});
  if(Number(o.rtt)||Number(o.mbps))await c("Network.emulateNetworkConditions",{offline:false,latency:Number(o.rtt),downloadThroughput:Number(o.mbps)?Number(o.mbps)*125000:-1,uploadThroughput:Number(o.mbps)?Number(o.mbps)*62500:-1});
  await c("Emulation.setDeviceMetricsOverride",{width:o.mobile?852:1280,height:o.mobile?393:720,deviceScaleFactor:o.mobile?2:1,mobile:!!o.mobile});
  if(o.mobile)await c("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  await c("Page.addScriptToEvaluateOnNewDocument",{source:`window.__loadBench={progress:[],long:[]}; new PerformanceObserver(l=>window.__loadBench.long.push(...l.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:"longtask",buffered:true});const watch=()=>{const el=document.getElementById("loadingPercent"),label=document.getElementById("loadingStatus"),screen=document.getElementById("loadingScreen");if(el&&label&&screen){const log=()=>{const last=window.__loadBench.progress.at(-1),percent=el.textContent,text=label.textContent;if(last?.percent!==percent||last?.text!==text)window.__loadBench.progress.push({t:performance.now(),percent,text});};log();new MutationObserver(log).observe(el,{childList:true,subtree:true,characterData:true});new MutationObserver(log).observe(label,{childList:true,subtree:true,characterData:true});new MutationObserver(()=>{if(screen.classList.contains("done")&&!window.__loadBench.done)window.__loadBench.done=performance.now()}).observe(screen,{attributes:true,attributeFilter:["class"]});return true;}return false;};const observer=new MutationObserver(()=>{if(watch())observer.disconnect()});observer.observe(document,{childList:true,subtree:true});if(watch())observer.disconnect();`});
  if(process.env.TV_BENCH_TOKEN){
    if(!["localhost","127.0.0.1"].includes(new URL(o.url).hostname))throw Error("Fixture token only allowed on loopback");
    await c("Page.addScriptToEvaluateOnNewDocument",{source:'if(location.hostname==="127.0.0.1"||location.hostname==="localhost")localStorage.setItem("vk_token",'+JSON.stringify(process.env.TV_BENCH_TOKEN)+');'});
  }
  const iterations=o.warm?2:1;
  let lastOrigin=null;
  for(let iteration=0;iteration<iterations;iteration++){
   reqs.clear();messages=[];if(o.profile){await c("Profiler.enable");await c("Profiler.start")}await c("Page.navigate",{url:o.url});
   let result={};const start=Date.now();
   while(Date.now()-start<Number(o.timeout)){
    await sleep(250);
    try{const r=await c("Runtime.evaluate",{expression:`(()=>{let w=document.getElementById("landscapeGame")?.contentWindow || window;let s=w.document.getElementById("loadingScreen"),offset=w.performance.timeOrigin-performance.timeOrigin;return {url:location.href,frameUrl:w.location.href,ready:!!s?.classList.contains("done"),hidden:!!s?.hidden,error:!!s?.classList.contains("error"),progress:(w.__loadBench?.progress||[]).map(p=>({...p,t:p.t+offset})),long:(w.__loadBench?.long||[]).map(p=>({...p,start:p.start+offset})),elapsed:performance.now(),timeOrigin:performance.timeOrigin,doneMs:w.__loadBench?.done==null?null:w.__loadBench.done+offset,navigation:performance.getEntriesByType("navigation")[0]?.toJSON(),frameNavigation:w.performance.getEntriesByType("navigation")[0]?.toJSON()}})()`,returnByValue:true});result=r.result.value||{};if(result.timeOrigin===lastOrigin){result={};continue}if(result.ready||result.error||(!result.url?.includes("game.html")&&Date.now()-start>10000))break}catch{}
   }
   if(result.timeOrigin)lastOrigin=result.timeOrigin;
   if(o.profile){const profile=await c("Profiler.stop");writeFileSync(o.out.replace(/\.json$/,"")+"-"+run+".cpuprofile",JSON.stringify(profile.profile))}
   const metrics=await c("Performance.getMetrics").catch(()=>({}));
   let gpu=null;
   if(result.ready)try{
    const reply=await c("Runtime.evaluate",{expression:`(()=>{const w=document.getElementById("landscapeGame")?.contentWindow||window;const gl=w.document.getElementById("gameCanvas")?.getContext("webgl2");if(!gl)return null;const info=gl.getExtension("WEBGL_debug_renderer_info");return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)})()`,returnByValue:true});
    gpu=reply.result.value??null;
   }catch{}

   const base=Math.min(...[...reqs.values()].map(r=>r.start));
   const rows=[...reqs.values()].map(r=>({...r,startMs:Math.round((r.start-base)*1000),endMs:r.end?Math.round((r.end-base)*1000):null,ttfbMs:r.ttfb?Math.round(r.ttfb*1000):null}));
   const report={run,iteration,options:o,...result,gpu,rows,metrics:metrics.metrics,messages,requestCount:rows.length,transferred:rows.reduce((sum,r)=>sum+(r.bytes||0),0),readyMs:result.doneMs??result.progress?.find(p=>p.percent==="100%")?.t??(result.ready?result.elapsed:null)};
   if(result.ready && o.verify){
    try{
     const evalValue=async expression=>(await c("Runtime.evaluate",{expression,returnByValue:true})).result.value;
     const state=()=>evalValue(`(()=>{const w=document.getElementById("landscapeGame")?.contentWindow||window,d=w.__TV_DEBUG__;return d?{x:d.player.x,z:d.player.z,state:d.net.state,doors:d.doors.length,canvas:!!w.document.getElementById("gameCanvas"),money:w.document.getElementById("hudMoney")?.textContent}:null})()`);
     const before=await state();
     if(!before||before.state!=="online"||!before.canvas||!before.doors)throw Error("Game did not initialize live state: "+JSON.stringify(before));
     let after=before;
     if(!o.mobile){
      await evalValue('document.getElementById("gameCanvas").focus()');
      // A random roadside spawn may be facing a wall. Try opposite and
      // lateral movement before calling an input failure.
      for(const key of ["w","s","a","d"]){
       const input={key,code:"Key"+key.toUpperCase(),windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0)};
       await c("Input.dispatchKeyEvent",{type:"keyDown",...input});
       await sleep(800);
       await c("Input.dispatchKeyEvent",{type:"keyUp",...input});
       after=await state();
       if(Math.hypot(after.x-before.x,after.z-before.z)>=.1)break;
      }
      if(Math.hypot(after.x-before.x,after.z-before.z)<.1)throw Error("Game did not respond to movement input");
     }
     report.smoke={before,after};
    }catch(error){report.smoke={error:String(error)};messages.push({type:"smoke",text:String(error)})}
   }
   reports.push(report);writeFileSync(o.out,JSON.stringify(reports,null,2));console.log(JSON.stringify({run,iteration,ready:result.ready,error:result.error,url:result.url,progress:result.progress,requests:rows.length,MB:(report.transferred/1e6).toFixed(2),messages:messages.slice(-4)}));if(!result.ready)break;
   if(iteration===iterations-1){await sleep(600);const shot=await c("Page.captureScreenshot",{format:"jpeg",quality:85}).catch(()=>null);if(shot?.data)writeFileSync(o.out.replace(/\.json$/,"")+"-"+run+".jpg",Buffer.from(shot.data,"base64"))}
  }
 }finally{ws?.close();browser.kill();await sleep(500);rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}

if(reports.some(r=>!r.ready||r.error||r.smoke?.error))process.exitCode=1;
