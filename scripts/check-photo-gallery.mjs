// bun scripts/check-photo-gallery.mjs — disposable Chrome profile, no providers/DB.
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
const root=resolve(import.meta.dir,"..");
const chromeBin=process.env.CHROME_BIN || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium"].find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to Chrome/Chromium");
let writes=0;
const server=Bun.serve({hostname:"127.0.0.1",port:0,async fetch(request){
  if(request.method!=="GET"){writes++;return new Response("No uploads",{status:405});}
  const path=new URL(request.url).pathname;
  if(path==="/")return new Response('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;overflow:hidden}#gameCanvas{position:fixed;inset:0;width:100%;height:100%}</style><link rel="stylesheet" href="/css/theme.css"><link rel="stylesheet" href="/css/dockside-phone.css"><link rel="stylesheet" href="/css/mobile-hud.css"><script type="importmap">{"imports":{"three":"/game3d/vendor/three.module.min.js"}}</script></head><body class="th-game"><canvas id="gameCanvas" tabindex="0"></canvas></body></html>',{headers:{"Content-Type":"text/html"}});
  const file=Bun.file(join(root,path));return await file.exists()?new Response(file):new Response("Missing",{status:404});
}});
const profile=await mkdtemp(join(tmpdir(),"tv-gallery-qa-"));
const chrome=spawn(chromeBin,["--headless=new","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let target;
 for(let i=0;i<100&&!target;i++){try{const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page");}catch{}await Bun.sleep(100);}
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no;});
 let seq=0;const pending=new Map();
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error(method+" timeout")),20000);pending.set(id,m=>{clearTimeout(timer);m.error?no(Error(m.error.message)):ok(m.result);});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const check=async(expression,label)=>{if(!await evaluate(expression))throw Error(label);console.log("PASS",label);};
 await call("Page.enable");await call("Page.navigate",{url:server.url.href+"?lang=en"});
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('#gameCanvas')"))break;await Bun.sleep(50);}
 await evaluate(`(async()=>{
  const mod=await import('/game3d/photo-gallery.js');window.mod=mod;
  window.store=mod.createPhotoStore('gallery-qa');
  window.THREE=await import('three');
  const scene=new THREE.Scene();window.scene=scene;scene.background=new THREE.Color('#44bb88');
  const camera=new THREE.PerspectiveCamera(50,1.6,.1,100);camera.position.set(0,2,-6);camera.lookAt(0,.3,0);
  const webgl=new THREE.WebGLRenderer({canvas:document.querySelector('canvas')});webgl.setSize(640,400,false);
  window.playerGroup=new THREE.Group();scene.add(playerGroup);
  const avatar=new THREE.Mesh(new THREE.BoxGeometry(.6,1.8,.5),new THREE.MeshBasicMaterial({color:0x2222ff}));avatar.position.y=.9;playerGroup.add(avatar);
  window.shadowPlayerVisible=null;
  window.renderer={canvas:webgl.domElement,render:()=>mod.renderCameraScene({render:()=>webgl.render(scene,camera)},playerGroup,view.cameraOpen,()=>{shadowPlayerVisible=playerGroup.visible;})};
  const {createCollectionWildlifeView}=await import('/game3d/collection-wildlife-view.js');
  const {COLLECTION_BIRDS}=await import('/shared/collection-wildlife-catalog.js');
  const [species,def]=Object.entries(COLLECTION_BIRDS)[0];window.itemId='birdPhoto-'+species;
  window.bird={id:'synthetic-bird',speciesId:species,itemId,x:0,y:0,z:0,heading:0,hours:[0,24]};
  scene.add(new THREE.HemisphereLight(0xffffff,0x777777,3));
  window.sent=[];window.statuses=[];
  window.testPlayer={x:0,y:0,z:-2,heading:0,mode:'foot'};
  window.view=createCollectionWildlifeView({scene,camera,player:testPlayer,captureImage:()=>mod.captureGalleryImage(renderer),saveImage:p=>store.save(p),onPhoto:p=>{sent.push(p);return true;},onStatus:s=>statuses.push(s)});
  window.car=new THREE.Mesh(new THREE.BoxGeometry(1.8,.6,1),new THREE.MeshBasicMaterial({color:0xff2222}));car.position.y=.3;scene.add(car);
  view.sync({birds:[]},0);view.update({worldTime:.5});view.openCamera();view.update({worldTime:.5});
 })()`);
 const waitPhotos=async count=>{for(let i=0;i<100;i++){if(await evaluate(`(async()=> (await store.list()).length===${count}&&!document.querySelector('.shutter').disabled)()`))return;await Bun.sleep(50);}throw Error("Photo save timed out");};
 await check("(renderer.render(), !shadowPlayerVisible&&playerGroup.visible)","camera preview hides player before contact shadows, then preserves gameplay visibility");
 await check("!document.querySelector('.shutter').disabled&&view.capturePhoto()&&sent.length===0","car shot works without a bird or museum request");
 await waitPhotos(1);
 await check(`(async()=>{
  const rows=await store.list();window.photo=rows[0];
  const image=await createImageBitmap(photo.blob);const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,image.width,image.height).data;
  let red=0,blue=0;for(let i=0;i<data.length;i+=4){if(data[i]>data[i+1]*2&&data[i]>data[i+2]*2)red++;if(data[i+2]>data[i]*2&&data[i+2]>data[i+1]*2)blue++;}
  return rows.length===1&&photo.itemId===null&&image.width===640&&red>100&&blue===0;
 })()`,"local JPEG contains the framed car and excludes the player");
 await evaluate("scene.remove(car);view.sync({birds:[bird]},0);view.update({worldTime:.5})");
 await check("view.capturePhoto()&&sent.length===1","bird shot also requests museum evidence");
 await evaluate("view.photoResult({ok:false,nonce:sent.at(-1).nonce})");
 await waitPhotos(2);
 await check("store.list().then(p=>p.length===2)","museum rejection does not discard a local photo");
 await check("view.capturePhoto()&&sent.length===2","bird image saves before museum acknowledgement");
 await waitPhotos(3);
 await evaluate("view.sync({birds:[]},0);view.update({worldTime:.5})");
 await check("view.capturePhoto()&&sent.length===2","ordinary shutter remains available while bird evidence is pending");
 await waitPhotos(4);
 await evaluate("view.photoResult({ok:true,nonce:sent[0].nonce,itemId});view.photoResult({ok:true,nonce:sent.at(-1).nonce,itemId});view.photoResult({ok:true,nonce:sent.at(-1).nonce,itemId})");
 await check("store.list().then(p=>p.length===4)","stale and duplicate museum replies never duplicate local photos");
 await check("mod.createPhotoStore('another-player').list().then(p=>p.length===0)","local images isolated by profile");
 await evaluate(`(async()=>{
  const {createDocksidePhone}=await import('/game3d/dockside-phone.js');
  view.closeCamera();renderer.render();window.phone=createDocksidePhone({profileId:'gallery-qa',photoStore:store,onCamera:()=>view.openCamera(),canUse:()=>true,canAccept:()=>true});
  phone.update({ready:true,catalog:[],taxiJobs:{onShift:false}});phone.show();

 })()`);
 await check("document.querySelector('#vice-key-phone').dataset.app==='apps'&&!document.querySelector('.dockside-tabs').hidden&&document.querySelector('.dockside-body').hidden", "phone opens the Apps launcher");
 await evaluate("[...document.querySelectorAll('.dockside-tabs button')].find(b=>b.textContent==='Missions').click()");
 await check("document.querySelector('.dockside-tabs').hidden&&!document.querySelector('.dockside-body').hidden&&document.querySelector('#vice-key-phone h2').textContent==='Missions'", "opening an app gives the content its own screen");
 await evaluate("document.querySelector('.dockside-apps-back').click();phone.update({ready:true,catalog:[],taxiJobs:{onShift:false}})");
 await check("document.querySelector('#vice-key-phone').dataset.app==='apps'&&document.activeElement.closest('.dockside-tabs')!==null", "Apps back restores launcher focus and survives state updates");
 await evaluate("[...document.querySelectorAll('.dockside-tabs button')].find(b=>b.textContent==='Gallery').click()");
 await check("shadowPlayerVisible&&playerGroup.visible","closing camera restores player rendering");
 await check("(()=>{playerGroup.visible=false;renderer.render();const hidden=!playerGroup.visible;playerGroup.visible=true;return hidden;})()","camera closure preserves an already hidden player");
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('.phone-gallery-tile')"))break;await Bun.sleep(50);}
 await check("document.querySelectorAll('.phone-gallery-tile').length===4&&!document.querySelector('#vice-key-phone').hidden","phone Gallery renders bird and ordinary photo thumbnails");
 await check("[...document.querySelectorAll('.phone-gallery-tile strong')].some(n=>n.textContent==='Photo')","ordinary snapshots have a gallery label");
 await evaluate("document.querySelector('.phone-gallery-tile').click()");
 await check("!document.querySelector('.phone-gallery-detail').hidden&&document.querySelector('.phone-gallery-detail img').complete","tap opens full image");
 await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await evaluate("document.body.classList.add('touch-device');document.body.style.cssText='--touch-top:6px;--touch-bottom:6px;--touch-left:6px;--touch-right:6px'");
 if(process.env.GALLERY_REVIEW_OUT){const r=await call("Page.captureScreenshot",{format:"png"});await Bun.write(process.env.GALLERY_REVIEW_OUT,Buffer.from(r.data,"base64"));}
 await check("document.querySelector('.dockside-top').getBoundingClientRect().height<=60&&document.querySelector('.dockside-tabs').hidden", "mobile app header stays compact");
 await evaluate("document.querySelector('.phone-gallery-storage summary').click()");
 await check("document.querySelector('.phone-gallery-storage').open&&document.querySelector('.phone-gallery-storage p').textContent.includes('Clearing browser data')", "storage details expand on demand");
 await evaluate("document.querySelector('.phone-gallery-storage summary').click();document.querySelector('.dockside-apps-back').click();window.dispatchEvent(new CustomEvent('turbo-language-change',{detail:{language:'es'}}))");
 await check("[...document.querySelectorAll('.dockside-tabs button:not([hidden])')].every(b=>b.getBoundingClientRect().right<=390&&b.scrollWidth<=b.clientWidth)", "Spanish launcher labels fit portrait tiles");
 if(process.env.PHONE_LAUNCHER_REVIEW_OUT){const r=await call("Page.captureScreenshot",{format:"png"});await Bun.write(process.env.PHONE_LAUNCHER_REVIEW_OUT,Buffer.from(r.data,"base64"));}
 await evaluate("[...document.querySelectorAll('.dockside-tabs button')].find(b=>b.textContent==='Galería').click()");
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('.phone-gallery-tile')"))break;await Bun.sleep(50);}
 if(process.env.PHONE_HEADER_REVIEW_OUT){const r=await call("Page.captureScreenshot",{format:"png"});await Bun.write(process.env.PHONE_HEADER_REVIEW_OUT,Buffer.from(r.data,"base64"));}
 await evaluate("document.querySelector('.phone-gallery-tile').click()");
 await check("document.querySelector('.phone-gallery-detail img').getBoundingClientRect().right<=390","portrait gallery image fits phone");
 await evaluate("window.dispatchEvent(new CustomEvent('turbo-language-change',{detail:{language:'pt'}}))");
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('.phone-gallery-tile')"))break;await Bun.sleep(50);}
 await check("document.querySelector('#vice-key-phone h2').textContent==='Galeria'","gallery follows phone language changes");
 await call("Emulation.setDeviceMetricsOverride",{width:844,height:390,deviceScaleFactor:1,mobile:true});
 await check("document.querySelector('.phone-gallery-grid').getBoundingClientRect().right<=844","landscape gallery fits phone");
 await evaluate("phone.close();phone.show()");
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('.phone-gallery-tile')"))break;await Bun.sleep(50);}
 await check("document.querySelector('#vice-key-phone').dataset.app==='gallery'","closing and reopening restores Gallery");
 // Exercise public camera entry/capture across actual gameplay states.
 const unrestrictedModes=[
  {name:"indoors",interior:true},
  {name:"driving",isInVehicle:true,mode:"vehicle"},
  {name:"swimming",isSwimming:true,mode:"swimming"},
  {name:"indoor vehicle",interior:true,isInVehicle:true,mode:"vehicle"},
  {name:"airborne",mode:"airborne"},
 ];
 let savedCount=await evaluate("store.list().then(p=>p.length)");
 for(const state of unrestrictedModes){
  await evaluate(`view.closeCamera();Object.assign(testPlayer,{isInVehicle:false,isSwimming:false,mode:'foot'},${JSON.stringify(state)});view.update({worldTime:.5,interior:${Boolean(state.interior)}})`);
  await check("view.openCamera()&&(view.update({interior:"+Boolean(state.interior)+"}),view.cameraOpen)&&view.capturePhoto()", "camera opens, stays open and captures while "+state.name);
  await waitPhotos(++savedCount);
 }
 await check("sent.length===2","restricted museum conditions do not send generic camera shots to the server");
 await evaluate("view.closeCamera();window.dispatchEvent(new CustomEvent('turbo-language-change',{detail:{language:'en'}}));phone.close();phone.show();[...document.querySelectorAll('.dockside-tabs button')].find(b=>b.textContent==='Camera').click()");
 await check("view.cameraOpen&&!phone.isOpen","phone Camera opens in the current movement state");
 await evaluate("Object.assign(testPlayer,{isInVehicle:true,isSwimming:false,mode:'vehicle'});view.update({interior:true});renderer.render()");
 await check("view.cameraOpen&&!shadowPlayerVisible","changing location/movement keeps camera open and player hidden");
 await evaluate("view.closeCamera();Object.assign(testPlayer,{isInVehicle:false,isSwimming:false,mode:'foot'});view.update({interior:false})");
 await evaluate(`(async()=>{
  const prior=await store.list();
  const added=await Promise.all(Array.from({length:65},(_,i)=>store.save({blob:photo.blob,itemId,takenAt:1000+i})));
  window.expectedIds=[...prior,...added].sort((a,b)=>b.takenAt-a.takenAt||b.id.localeCompare(a.id)).slice(0,mod.GALLERY_LIMIT).map(p=>p.id);
 })()`);
 await check("store.list().then(p=>p.length===mod.GALLERY_LIMIT&&p.every((photo,i)=>photo.id===expectedIds[i]))","concurrent writes retain latest 60 images");
 await check(`(async()=>{
  const parent=document.createElement('div');document.body.append(parent);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;n.textContent=text||'';return n;};
  const gallery=mod.createPhotoGallery({store:{list:()=>Promise.reject(Error('Blocked'))},el,button:(c,t)=>el('button',c,t),ui:t=>t,itemName:t=>t});
  await gallery.mount(parent);const ok=parent.textContent.includes('unavailable');gallery.unmount();parent.remove();return ok;
 })()`,"blocked local storage shows a useful error");
 await call("Page.reload");
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('#gameCanvas')&&typeof window.store==='undefined'"))break;await Bun.sleep(50);}
 await check("import('/game3d/photo-gallery.js').then(m=>m.createPhotoStore('gallery-qa').list()).then(p=>p.length===60)","images persist across page reload");
 if(writes)throw Error("Unexpected upload requests: "+writes);
 console.log("PASS no uploads or remote database");
}finally{ws?.close();chrome.kill();server.stop(true);await Bun.sleep(300);await rm(profile,{recursive:true,force:true});}
