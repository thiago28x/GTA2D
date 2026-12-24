// Fresh-profile local game-entry smoke. Run from the checkout under test:
// CHROMIUM_BIN=/path/to/chromium SIMS_CHROMIUM_NO_SANDBOX=1 bun scripts/audit-sims-cold-entry.mjs vice-key-1 integration
// No live login/network save, no audio playback, no asset or map writes.
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
const root=process.cwd(),regionId=process.argv[2],label=process.argv[3]??'local';
if(!['vice-key-1','mangrove-bay-2','rust-harbor-3'].includes(regionId))throw Error('Expected one of the three Sims region IDs');
const {createGameServer}=await import(resolve(root,'server/index.js'));
const server=await createGameServer({host:'127.0.0.1',port:0,databaseUrl:'',devMode:true,serveStatic:true,trustProxy:false,apiUrl:'',googleClientId:'',metaPixelId:''});
const profile=await mkdtemp(tmpdir()+'/sims-final-cold-');
const chrome=spawn(process.env.CHROMIUM_BIN??'chromium',['--headless=new',...(process.env.SIMS_CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'--mute-audio','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--in-process-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let ws;
try{
 let target;for(let i=0;i<150&&!target;i++){try{const [port]=(await Bun.file(profile+'/DevToolsActivePort').text()).split('\n');target=(await(await fetch('http://127.0.0.1:'+port+'/json')).json()).find(x=>x.type==='page')}catch{}if(!target)await Bun.sleep(100)}
 if(!target)throw Error('No isolated Chromium QA target');ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const waiting=new Map(),exceptions=[],failures=[],requests=new Set();
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){waiting.get(m.id)?.(m);waiting.delete(m.id)}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Network.loadingFailed'&&!m.params.canceled)failures.push(m.params.errorText);if(m.method==='Network.requestWillBeSent')requests.add(m.params.requestId)};
 const send=(method,params={})=>new Promise((ok,no)=>{const id=++seq,t=setTimeout(()=>no(Error(method+' stalled')),18000);waiting.set(id,x=>{clearTimeout(t);x.error?no(Error(x.error.message)):ok(x.result)});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});const started=performance.now();await send('Page.navigate',{url:server.url+'/game.html?offline=1&regionId='+encodeURIComponent(regionId)});
 let state;for(let i=0;i<400;i++){await Bun.sleep(100);state=await evaluate(`({title:document.title,pathname:location.pathname,progress:document.querySelector('#loadingPercent')?.textContent,status:document.querySelector('#loadingStatus')?.textContent,done:document.querySelector('#loadingScreen')?.hidden||document.querySelector('#loadingScreen')?.classList.contains('done'),error:document.querySelector('#loadingScreen')?.classList.contains('error')})`);if(exceptions.length||state?.error||state?.done||state?.pathname?.includes('setup')||state?.title==='Internal Server Error')break}
 console.log(JSON.stringify({label,regionId,elapsedMs:Math.round(performance.now()-started),state,requests:requests.size,exceptions,failures:failures.slice(0,10)}));if(!state?.done||exceptions.length)process.exitCode=1;
}finally{ws?.close();chrome.kill();await Bun.sleep(400);await rm(profile,{recursive:true,force:true});await server.stop()}
