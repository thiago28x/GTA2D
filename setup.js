import * as THREE from "three";
import { API_URL, getToken, redirectToLanding, requireAuth } from "./game3d/auth.js";
import { createSetupGesture, setupPreviewFrame } from "./shared/setup-preview-state.js";
import { buildNpc } from "./npcs3d/builders.js";
import { NPC_PRESETS_BY_ID } from "./npcs3d/presets.js";
import { PLAYER_MESH_IDS, isValidMesh } from "./data/player-meshes.js";
import { COLLECTING_ITEMS } from "./shared/collecting-items.js";
import {
  SKIN_TONES, HAIR_COLORS, TOP_COLORS, BOTTOM_COLORS, HAIR_STYLES, TOP_STYLES, BOTTOM_STYLES,
  decodePlayerLook, encodePlayerLook, resolveLookConfig, collectionOutfit, defaultTopColor,
} from "./shared/player-look.js";

import { entryLanguage, entryTranslator, entryUrl, translateEntryPage } from "./shared/entry-i18n.js";
import { createStandaloneUiClickPlayer, installUiClickSounds } from "./game3d/ui-sfx.js";

// Every setup button and menu clicks, same sounds as in game.
installUiClickSounds(createStandaloneUiClickPlayer());

const language = entryLanguage();
const t = entryTranslator("setup", language);
const authText=entryTranslator("auth",language);
translateEntryPage(t, language);
// In an in-game wardrobe, the parent provides only the current look.
// Do not authenticate again, edit the username, or navigate away from play.
const wardrobeMode = window.parent!==window && new URLSearchParams(location.search).get("wardrobe")==="1";
const wardrobeChannel="tv-wardrobe-setup";
const postWardrobe=(type,extra={})=>window.parent.postMessage({channel:wardrobeChannel,type,...extra},location.origin);
function awaitWardrobeLook(){
  return new Promise(resolve=>{
    const receive=event=>{
      if(event.source!==window.parent||event.origin!==location.origin||event.data?.channel!==wardrobeChannel||event.data?.type!=="init"||!isValidMesh(event.data.playerMesh))return;
      window.removeEventListener("message",receive);
      resolve({playerMesh:event.data.playerMesh,ownedClothes:Array.isArray(event.data.ownedClothes)?event.data.ownedClothes.filter(id=>collectionOutfit(id)):[],onboarded:true});
    };
    window.addEventListener("message",receive);
    postWardrobe("ready");
  });
}
if(wardrobeMode)document.body.classList.add("wardrobe-setup");
const { token, user } = wardrobeMode
  ? {token:null,user:await awaitWardrobeLook()}
  : await requireAuth({ allowNotOnboarded: true });
const returnToLanding = new URLSearchParams(location.search).get("return") === "landing";

const allPresets = PLAYER_MESH_IDS.map((id) => NPC_PRESETS_BY_ID[id]).filter(Boolean);
const presetGender = (preset) => preset.id === "beach_aunt" || preset.body === "woman" || preset.body === "glam" ? "female" : "male";
const savedLook = decodePlayerLook(user.playerMesh);
const savedPreset = allPresets.find((p) => p.id === savedLook?.presetId);
const genderControls = document.querySelector(".gender-controls");
const genderButtons = [...genderControls.querySelectorAll("[data-gender]")];
let selectedGender = user.onboarded && savedPreset ? presetGender(savedPreset) : "male";
genderControls.setAttribute("aria-label", t("gender"));
function updateGenderButtons() {
  for (const button of genderButtons) {
    const active = button.dataset.gender === selectedGender;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", t(button.dataset.gender));
  }
}
updateGenderButtons();
let presets = allPresets.filter((p) => presetGender(p) === selectedGender);
let selectedIdx = Math.max(0, presets.findIndex((p) => p.id === savedLook?.presetId));
// Customization overrides; kept when cycling bodies, null = preset default.
const overrides = {
  skin: savedLook?.skin ?? null,
  hairColor: savedLook?.hairColor ?? null,
  topColor: savedLook?.topColor ?? null,
  bottomColor: savedLook?.bottomColor ?? null,
  hair: savedLook?.hair ?? null,
  topStyle: savedLook?.topStyle ?? null,
  bottomStyle: savedLook?.bottomStyle ?? null,
  outfitId: savedLook?.outfitId ?? null,
};
const ownedOutfitIds=new Set(user.ownedClothes??[]);
if(savedLook?.outfitId)ownedOutfitIds.add(savedLook.outfitId);

const usernameInput = document.getElementById("usernameInput");
const lookCounter = document.getElementById("lookCounter");
const setupMsg = document.getElementById("setupMsg");
const saveBtn = document.getElementById("saveBtn");
const previewStatus=document.getElementById("previewStatus");
let saving=false,leaving=false,activeSave=null;
usernameInput.value = user.username || "";
if(wardrobeMode){usernameInput.parentElement.hidden=true;usernameInput.disabled=true;document.querySelector(".preview-col > div:first-child").hidden=true;}
const saveLabel = user.onboarded ? "save" : "enter";
if (user.onboarded) document.querySelector(".preview-col h1").textContent = t("change");
saveBtn.textContent = t(saveLabel);

// Three.js 3D preview. Best-effort: if WebGL is unavailable the
// controls below must still work, so a renderer failure never blocks selection.
const canvas = document.getElementById("previewCanvas");
let renderer = null;
let scene = null;
let camera=null,pedestal=null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
  camera.position.set(0, 1.35, 3.1);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dir = new THREE.DirectionalLight(0xfff4dd, 1.1);
  dir.position.set(2.5, 4, 3);
  scene.add(dir);

  pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.85, 0.14, 24),
    new THREE.MeshLambertMaterial({ color: 0xd8c49a })
  );
  pedestal.position.y = -0.07;
  scene.add(pedestal);
}catch{
  renderer?.dispose();pedestal?.geometry.dispose();pedestal?.material.dispose();
  renderer=null;scene=null;camera=null;pedestal=null;
  previewStatus.textContent=t("previewUnavailable");previewStatus.hidden=false;
}

let npcBuilt=null,npcGroup=null,lastLookKey=null;
const gesture=createSetupGesture();
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
let lastInteract=performance.now(),lastPaint=-Infinity,raf=null,idleTimer=null,dirty=true,contextLost=false,previewVisible=true;
let renderWidth=0,renderHeight=0,renderDpr=0;
function previewCanRender(){return !!renderer&&!contextLost&&!document.hidden&&previewVisible&&!leaving;}
function cancelPreviewFrame(){
  if(raf!==null){cancelAnimationFrame(raf);raf=null;}
  if(idleTimer!==null){clearTimeout(idleTimer);idleTimer=null;}
}
function schedulePreviewFrame(){
  if(!previewCanRender()||raf!==null)return;
  if(idleTimer!==null){clearTimeout(idleTimer);idleTimer=null;}
  raf=requestAnimationFrame(tick);
}
function markPreviewDirty(){dirty=true;schedulePreviewFrame();}
function markInteraction(){lastInteract=performance.now();markPreviewDirty();}
function previewFailed(){
  cancelPreviewFrame();
  npcBuilt?.dispose?.();npcBuilt=null;npcGroup=null;lastLookKey=null;
  pedestal?.geometry.dispose();pedestal?.material.dispose();pedestal=null;
  renderer?.dispose();renderer=null;scene=null;camera=null;
  previewStatus.textContent=t("previewUnavailable");previewStatus.hidden=false;
}
function tick(now){
  raf=null;
  const next=setupPreviewFrame({now,lastPaint,lastInteract,pointerActive:gesture.active,hasModel:!!npcGroup,
    dirty,visible:previewCanRender(),reducedMotion:reducedMotion.matches});
  if(next.paint){
    if(next.deltaSec&&npcGroup)npcGroup.rotation.y+=next.deltaSec*0.6;
    try{renderer.render(scene,camera);}catch{previewFailed();return;}
    lastPaint=now;dirty=false;
  }
  if(next.spin)schedulePreviewFrame();
  else if(next.idleWait!==null&&previewCanRender()){
    idleTimer=setTimeout(()=>{idleTimer=null;schedulePreviewFrame();},next.idleWait);
  }
}
function resize(){
  if(!renderer||contextLost)return;
  const w=canvas.clientWidth||300,h=canvas.clientHeight||300,dpr=Math.min(window.devicePixelRatio||1,2);
  if(w===renderWidth&&h===renderHeight&&dpr===renderDpr)return;
  renderWidth=w;renderHeight=h;renderDpr=dpr;
  renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  markPreviewDirty();
}
resize();
window.addEventListener("resize",resize);
canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();contextLost=true;cancelPreviewFrame();previewStatus.textContent=t("previewUnavailable");previewStatus.hidden=false;});
canvas.addEventListener("webglcontextrestored",()=>{
  if(!renderer)return;
  contextLost=false;renderWidth=renderHeight=0;lastPaint=-Infinity;
  previewStatus.hidden=true;resize();markPreviewDirty();
});
const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
  const visible=entries.some(entry=>entry.target===canvas&&entry.isIntersecting);
  if(visible===previewVisible)return;
  previewVisible=visible;
  if(visible){lastPaint=-Infinity;markPreviewDirty();}else cancelPreviewFrame();
}):null;
observer?.observe(canvas);
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){gesture.reset();cancelPreviewFrame();}
  else{lastPaint=-Infinity;markPreviewDirty();}
});
reducedMotion.addEventListener?.("change",()=>{cancelPreviewFrame();markPreviewDirty();});
window.addEventListener("pagehide",event=>{
  leaving=true;gesture.reset();cancelPreviewFrame();activeSave?.controller.abort();
  if(!event.persisted){observer?.disconnect();npcBuilt?.dispose?.();pedestal?.geometry.dispose();pedestal?.material.dispose();renderer?.dispose();}
});
window.addEventListener("pageshow",event=>{
  if(!event.persisted)return;
  leaving=false;
  if(activeSave){const {controls}=activeSave;activeSave=null;saving=false;toggleSaveControls(false,controls);saveBtn.textContent=t(saveLabel);}
  if(!currentSession())return;
  lastPaint=-Infinity;markPreviewDirty();
});

function presetValue(field) {
  const preset = presets[selectedIdx];
  return field === "topColor" && preset ? defaultTopColor(preset, overrides.topStyle) : preset?.[field];
}

function effective(field) {
  const outfit=collectionOutfit(overrides.outfitId);
  return outfit?.[field] ?? overrides[field] ?? presetValue(field);
}

function refreshControls() {
  for (const el of document.querySelectorAll("[data-swatch-field]")) {
    const active=effective(el.dataset.swatchField)===el.dataset.swatchValue;
    el.classList.toggle("active",active);el.setAttribute("aria-pressed",String(active));
  }
  for (const el of document.querySelectorAll("[data-owned-outfit]")) {
    const active=el.dataset.ownedOutfit===overrides.outfitId;el.classList.toggle("active",active);el.setAttribute("aria-pressed",String(active));
  }
  for (const el of document.querySelectorAll("[data-step-value]")) {
    const field = el.dataset.stepValue;
    const options = field === "hair" ? HAIR_STYLES : field === "bottomStyle" ? BOTTOM_STYLES : TOP_STYLES;
    const id = effective(field);
    el.textContent = t(id) ?? options.find(([optionId]) => optionId === id)?.[1] ?? id;
  }
}

function select(idx){
  if(saving||!presets.length)return;
  selectedIdx=(idx+presets.length)%presets.length;
  const p=presets[selectedIdx],key=encodePlayerLook(p.id,overrides);
  lookCounter.textContent=`${selectedIdx+1} / ${presets.length}`;
  refreshControls();
  if(!scene||key===lastLookKey)return;
  const angle=npcGroup?.rotation.y??0;
  let next;
  try{
    next=buildNpc(resolveLookConfig(key,NPC_PRESETS_BY_ID));
    next.setPose?.("idle",0);
  }catch{next?.dispose?.();previewFailed();return;}
  if(npcGroup)scene.remove(npcGroup);
  npcBuilt?.dispose?.();npcBuilt=next;npcGroup=next.group;
  npcGroup.rotation.y=angle;scene.add(npcGroup);lastLookKey=key;
  markInteraction();
}

// --- Customization controls (mobile-first: big swatches + steppers) ---
const customizeEl = document.getElementById("customize");
const tabBar = document.createElement("div");
tabBar.className = "tabs";
const panels = {};
for (const [id, label] of [["hair", t("skinHair")], ["outfit", t("outfitColors")]]) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  btn.dataset.tab = id;
  btn.addEventListener("click", () => showPanel(id));
  tabBar.appendChild(btn);
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.hidden = true;
  panels[id] = panel;
}
const resetBtn = document.createElement("button");
resetBtn.type = "button";
resetBtn.textContent = t("reset");
resetBtn.addEventListener("click", () => {
  for (const field of Object.keys(overrides)) overrides[field] = null;
  select(selectedIdx);
});
tabBar.appendChild(resetBtn);
customizeEl.append(tabBar, panels.hair, panels.outfit);
function showPanel(id) {
  for (const [pid, panel] of Object.entries(panels)) panel.hidden = pid !== id;
  for (const btn of tabBar.querySelectorAll("[data-tab]")) {
    const active=btn.dataset.tab===id;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));
  }
}
showPanel(wardrobeMode?"outfit":"hair");

function swatchRow(parent, label, field, colors) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.className = "opt-label";
  lab.textContent = label;
  const row = document.createElement("div");
  row.className = "swatches";
  for (const color of colors) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch";
    btn.style.background = color;
    btn.dataset.swatchField = field;
    btn.dataset.swatchValue = color;
    btn.setAttribute("aria-label", `${label} ${color}`);
    btn.addEventListener("click", () => {
      if(field==="topColor"||field==="bottomColor")overrides.outfitId=null;
      overrides[field] = color === presetValue(field) ? null : color;
      select(selectedIdx);
    });
    row.appendChild(btn);
  }
  wrap.append(lab, row);
  parent.appendChild(wrap);
}
function stepperRow(parent, label, field, options) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.className = "opt-label";
  lab.textContent = label;
  const row = document.createElement("div");
  row.className = "stepper";
  const value = document.createElement("div");
  value.className = "step-value";
  value.dataset.stepValue = field;
  const step = (dir) => {
    const ids = options.map(([id]) => id);
    const cur = ids.indexOf(effective(field));
    const next=ids[cur<0?(dir<0?ids.length-1:0):(cur+dir+ids.length)%ids.length];
    if(field==="topStyle"||field==="bottomStyle")overrides.outfitId=null;
    overrides[field] = next === presetValue(field) ? null : next;
    select(selectedIdx);
  };
  const prev = document.createElement("button");
  prev.type = "button"; prev.textContent = "\u25C0"; prev.setAttribute("aria-label", t("previous", { label }));
  prev.addEventListener("click", () => step(-1));
  const next = document.createElement("button");
  next.type = "button"; next.textContent = "\u25B6"; next.setAttribute("aria-label", t("next", { label }));
  next.addEventListener("click", () => step(1));
  row.append(prev, value, next);
  wrap.append(lab, row);
  parent.appendChild(wrap);
}
if(wardrobeMode&&ownedOutfitIds.size){
  const container=document.createElement("div"), label=document.createElement("label"), buttons=document.createElement("div");
  const text={en:"Purchased outfits",pt:"Roupas adquiridas",es:"Ropa adquirida",it:"Abiti acquistati"};
  label.className="opt-label";label.textContent=text[language]??text.en;
  buttons.className="owned-outfit-options";
  buttons.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:6px;margin-bottom:6px";
  for(const id of ownedOutfitIds){
    const item=COLLECTING_ITEMS[id];if(!item||!collectionOutfit(id))continue;
    const btn=document.createElement("button");btn.type="button";btn.dataset.ownedOutfit=id;
    btn.textContent=item.labels?.[language==="pt"?"pt-BR":language]??item.label;
    btn.style.cssText="padding:7px 5px;line-height:1.2;font-size:12px;min-height:34px;border-left:5px solid "+item.outfit.topColor;
    btn.onclick=()=>{overrides.outfitId=id;select(selectedIdx);};buttons.append(btn);
  }
  if(buttons.children.length){container.append(label,buttons);panels.outfit.append(container);}
}
// Setup offers only the first four tones; the shared SKIN_TONES list stays
// intact so existing looks/NPCs using the last two still decode and render.
const SETUP_SKIN_TONES = SKIN_TONES.slice(0, 4);
swatchRow(panels.hair, t("skin"), "skin", SETUP_SKIN_TONES);
swatchRow(panels.hair, t("hairColor"), "hairColor", HAIR_COLORS);
stepperRow(panels.hair, t("hairStyle"), "hair", HAIR_STYLES);
// Group the prints in the picker without reordering saved look indexes.
const shirtOptions = TOP_STYLES.filter(([id]) => id !== "hibiscus" && id !== "sunsetPalm");
shirtOptions.splice(shirtOptions.findIndex(([id]) => id === "hawaiian") + 1, 0,
  ...TOP_STYLES.filter(([id]) => id === "hibiscus" || id === "sunsetPalm"));
stepperRow(panels.outfit, t("outfit"), "topStyle", shirtOptions);
stepperRow(panels.outfit, t("bottomStyle"), "bottomStyle", BOTTOM_STYLES);
swatchRow(panels.outfit, t("topColor"), "topColor", TOP_COLORS);
swatchRow(panels.outfit, t("bottomColor"), "bottomColor", BOTTOM_COLORS);

select(selectedIdx);
if(!presets.length){saveBtn.disabled=true;setupMsg.textContent=t("invalid_mesh");}

for (const button of genderButtons) button.addEventListener("click", () => {
  if (selectedGender === button.dataset.gender) return;
  selectedGender = button.dataset.gender;
  updateGenderButtons();
  presets = allPresets.filter((p) => presetGender(p) === selectedGender);
  select(0);
});
document.getElementById("prevBtn").addEventListener("click", () => select(selectedIdx - 1));
document.getElementById("nextBtn").addEventListener("click", () => select(selectedIdx + 1));
document.getElementById("randBtn").addEventListener("click", () => {
  select(Math.floor(Math.random() * presets.length));
});
window.addEventListener("keydown",e=>{
  if(saving||e.isComposing||e.target?.matches?.("input,textarea,select,[contenteditable=true]"))return;
  if(wardrobeMode&&e.key==="Escape"){e.preventDefault();postWardrobe("cancel");return;}
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();select(selectedIdx+(e.key==="ArrowLeft"?-1:1));}
});
usernameInput.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();saveBtn.click();}});

const PART_FIELDS = {
  hair: ["hairColor", HAIR_COLORS, "hair"],
  skin: ["skin", SETUP_SKIN_TONES, "hair"],
  top: ["topColor", TOP_COLORS, "outfit"],
  bottom: ["bottomColor", BOTTOM_COLORS, "outfit"],
};
function cyclePartColor(part) {
  const spec = PART_FIELDS[part];
  if (!spec) return;
  const [field, colors, panel] = spec;
  const next = colors[(colors.indexOf(effective(field)) + 1) % colors.length];
  if(field==="topColor"||field==="bottomColor")overrides.outfitId=null;
  overrides[field] = next === presetValue(field) ? null : next;
  showPanel(panel);
  select(selectedIdx);
}
const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
canvas.addEventListener("pointerdown",e=>{
  if(saving||!npcGroup||!e.isPrimary||e.button!==0||!gesture.start(e.pointerId,e.clientX,e.clientY))return;
  try{canvas.setPointerCapture(e.pointerId);}catch{}
  markInteraction();
});
canvas.addEventListener("pointermove",e=>{
  const move=gesture.move(e.pointerId,e.clientX,e.clientY);
  if(!move||!npcGroup)return;
  if(move.deltaX)npcGroup.rotation.y+=move.deltaX*0.012;
  markInteraction();
});
function cancelPointer(e){if(gesture.cancel(e.pointerId))markInteraction();}
canvas.addEventListener("pointercancel",cancelPointer);
canvas.addEventListener("lostpointercapture",cancelPointer);
canvas.addEventListener("pointerup",e=>{
  const result=gesture.end(e.pointerId,e.clientX,e.clientY);
  if(!result)return;
  if(result.deltaX&&npcGroup)npcGroup.rotation.y+=result.deltaX*0.012;
  markInteraction();
  if(!result.tap||saving||!scene||!camera||!npcGroup)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height||e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)return;
  ndc.set(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);
  raycaster.setFromCamera(ndc,camera);
  for(const hit of raycaster.intersectObject(npcGroup,true)){
    let node=hit.object;
    while(node&&!node.userData.part)node=node.parent;
    if(node?.userData.part){cyclePartColor(node.userData.part);return;}
  }
});
function currentSession(){
  if(wardrobeMode||getToken()===token)return true;
  leaving=true;cancelPreviewFrame();redirectToLanding(authText("login"),false);return false;
}
window.addEventListener("storage",event=>{if(!wardrobeMode&&event.key==="vk_token"&&event.newValue!==token)currentSession();});
function toggleSaveControls(disabled,previous){
  if(disabled){
    const fields=new Map([...document.querySelectorAll("button,input,select")].map(field=>[field,field.disabled]));
    for(const field of fields.keys())field.disabled=true;
    return fields;
  }
  for(const [field,wasDisabled] of previous)field.disabled=wasDisabled;
}

saveBtn.addEventListener("click",async()=>{
  if(saving||leaving||!currentSession())return;
  setupMsg.textContent="";
  const username=usernameInput.value.trim();
  if(!wardrobeMode&&!/^[A-Za-z0-9_]{3,20}$/.test(username)){setupMsg.textContent=t("invalid_username");return;}
  if(!presets[selectedIdx]){setupMsg.textContent=t("invalid_mesh");return;}
  const playerMesh=encodePlayerLook(presets[selectedIdx].id,overrides);
  saving=true;gesture.reset();
  const controls=toggleSaveControls(true),controller=new AbortController(),request={controls,controller};
  activeSave=request;saveBtn.textContent=t(user.onboarded?"saving":"spawning");
  if(wardrobeMode){postWardrobe("save",{playerMesh});return;}
  try{
    const res=await fetch(API_URL+"/me/setup",{
      method:"POST",cache:"no-store",signal:AbortSignal.any([AbortSignal.timeout(12000),controller.signal]),
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({playerMesh,username}),
    });
    if(activeSave!==request||leaving||!currentSession())return;
    if(res.status===401||res.status===403){
      leaving=true;cancelPreviewFrame();redirectToLanding(authText("expired"),getToken()===token);return;
    }
    const body=await res.json().catch(error=>{if(res.ok)throw error;return{};});
    if(activeSave!==request||leaving||!currentSession())return;
    if(!res.ok){setupMsg.textContent=t(body.error)||(language==="en"&&body.message)||t("saveFailed");return;}
    if(!body.user||body.user.id!==user.id||body.user.onboarded!==true){setupMsg.textContent=t("saveFailed");return;}
    leaving=true;cancelPreviewFrame();
    location.replace(entryUrl(returnToLanding?"landing.html":"lobby.html",language));
  }catch{
    if(!leaving&&activeSave===request)setupMsg.textContent=t("offline");
  }finally{
    if(activeSave===request&&!leaving){activeSave=null;saving=false;toggleSaveControls(false,controls);saveBtn.textContent=t(saveLabel);}
  }
});


// In-game confirmation and failure responses come only from our same-origin
// parent. A successful save closes the frame; a failed one unlocks controls.
if(wardrobeMode)window.addEventListener("message",event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.channel!==wardrobeChannel)return;
  if(event.data.type==="confirm"){saveBtn.click();return;}
  if(event.data.type==="result"&&activeSave&&!event.data.ok){
    const {controls}=activeSave;
    activeSave=null;saving=false;
    toggleSaveControls(false,controls);saveBtn.textContent=t(saveLabel);
    setupMsg.textContent=event.data.message||t("saveFailed");
  }
});
