import * as THREE from "three";
import { buildPirateChest } from "./pirate-models.js";
import { createBoatClearance } from "../shared/boat-navigation.js";
import { dryPirateChest } from "../shared/pirate-placement.js";
import { EMPTY_PIRATE_MAP, PIRATE_HULLS, PIRATE_TREASURES, PIRATE_WEAPONS,
  PIRATE_LIMITS, normalizePirates, pirateGang } from "../shared/pirate-authoring.js";
import { surfaceHeight, OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { WEAPONS_BY_ID } from "../shared/weapons.js";
import { currentLanguage,makeUiTranslator,translateStaticUi } from "../shared/ui-locale.js";

const t=makeUiTranslator([
  ["Pirates","Piratas","Piratas","Pirati"],
  ["Pirate population","População pirata","Población pirata","Popolazione pirata"],
  ["Patrols enabled","Patrulhas ativas","Patrullas activas","Pattuglie attive"],
  ["Gang name","Nome da gangue","Nombre de banda","Nome della banda"],
  ["Gang color","Cor da gangue","Color de banda","Colore della banda"],
  ["Lead weapon","Arma do líder","Arma del líder","Arma del capo"],
  ["Add water zone","Adicionar zona aquática","Añadir zona de agua","Aggiungi zona in acqua"],
  ["Add hidden chest","Adicionar baú oculto","Añadir cofre oculto","Aggiungi forziere nascosto"],
  ["Select zone or chest","Selecionar zona ou baú","Seleccionar zona o cofre","Seleziona zona o forziere"],
  ["Move","Mover","Mover","Sposta"],
  ["Delete","Excluir","Eliminar","Elimina"],
  ["Active","Ativo","Activo","Attivo"],
  ["Radius (m)","Raio (m)","Radio (m)","Raggio (m)"],
  ["Chance per roll (%)","Chance por tentativa (%)","Probabilidad por intento (%)","Probabilità per tentativo (%)"],
  ["Boats","Barcos","Lanchas","Barche"],
  ["Cooldown (s)","Intervalo (s)","Intervalo (s)","Pausa (s)"],
  ["Hull","Casco","Casco","Scafo"],
  ["Gang default","Padrão da gangue","Predeterminado de la banda","Predefinito della banda"],
  ["Runabout","Lancha rápida","Lancha rápida","Motoscafo"],
  ["Rigid inflatable","Bote inflável rígido","Semirrígida","Gommone rigido"],
  ["Motor skiff","Bote com motor","Bote con motor","Barchino a motore"],
  ["Treasure","Tesouro","Tesoro","Tesoro"],
  ["Facing (°)","Direção (°)","Orientación (°)","Direzione (°)"],
  ["Water zones","Zonas aquáticas","Zonas de agua","Zone in acqua"],
  ["Hidden chests","Baús ocultos","Cofres ocultos","Forzieri nascosti"],
  ["Zone","Zona","Zona","Zona"],
  ["Chest","Baú","Cofre","Forziere"],
  ["Click navigable open water.","Clique em água aberta navegável.","Haz clic en agua abierta navegable.","Fai clic in acque aperte navigabili."],
  ["Click dry, clear ground to hide the chest.","Clique em solo seco e livre para esconder o baú.",
    "Haz clic en tierra seca y despejada para esconder el cofre.","Fai clic su terra asciutta e libera per nascondere il forziere."],
  ["Select a center marker on the map or use the list. Zones only trigger in navigable water.",
    "Selecione um marcador no mapa ou use a lista. As zonas só funcionam em água navegável.",
    "Selecciona un marcador en el mapa o usa la lista. Las zonas solo se activan en agua navegable.",
    "Seleziona un indicatore sulla mappa o usa l’elenco. Le zone si attivano solo in acqua navigabile."],
  ["This is not navigable open water.","Esta água não é navegável.","Esta agua no es navegable.","Quest’acqua non è navigabile."],
  ["Choose dry ground clear of buildings and props.","Escolha solo seco e livre de prédios e objetos.",
    "Elige tierra seca sin edificios ni objetos.","Scegli terra asciutta, libera da edifici e oggetti."],
  ["Pirate population updated.","População pirata atualizada.","Población pirata actualizada.","Popolazione pirata aggiornata."],
]);
const $=id=>document.getElementById(id);
const clamp=(n,a,b,f)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):f;
const languages={en:"en",pt:"pt-BR",es:"es",it:"it"};
const hullNames=["Runabout","Rigid inflatable","Motor skiff"];

export class EditorPirates {
  constructor(scene,{read,write,commit,heightMap,layout,redraw,status,setCursor}){
    Object.assign(this,{read,write,commit,heightMap,layout,redraw,status,setCursor});
    this.group=new THREE.Group();this.group.name="Pirate Population";scene.add(this.group);this.group.visible=false;
    const card=$("popPirateControls");
    card.innerHTML=`<h3>Pirate population</h3>
      <label><input id="piratesOn" type="checkbox"> Patrols enabled</label>
      <label>Gang name <input id="pirateGangName" type="text" maxlength="36"></label>
      <label>Gang color <input id="pirateGangColor" type="color"></label>
      <label>Lead weapon <select id="pirateGangWeapon"></select></label>
      <div class="pop-actions"><button id="pirateAddZone">Add water zone</button>
        <button id="pirateAddChest">Add hidden chest</button></div>
      <select id="pirateList" aria-label="Select zone or chest"></select>
      <div class="pop-actions"><button id="pirateMove">Move</button>
        <button class="danger" id="pirateDelete">Delete</button></div>
      <label id="pirateEnabledRow" hidden><input id="pirateEnabled" type="checkbox"> Active</label>
      <div id="pirateZoneFields" hidden>
        <label>Radius (m) <input id="pirateRadius" type="number" min="36" max="120" step="1"></label>
        <label>Chance per roll (%) <input id="pirateChance" type="number" min="0" max="60" step="1"></label>
        <label>Boats <select id="pirateCrew"><option>1</option><option>2</option></select></label>
        <label>Cooldown (s) <input id="pirateCooldown" type="number" min="80" max="600" step="5"></label>
        <label>Hull <select id="pirateHull"></select></label>
      </div>
      <div id="pirateChestFields" hidden>
        <label>Treasure <select id="pirateItem"></select></label>
        <label>Facing (°) <input id="pirateYaw" type="number" min="0" max="360" step="15"></label>
      </div>
      <p class="note" id="pirateHint"></p>`;
    this.action=null;this.selected=null;this.active=false;
    for(const weapon of PIRATE_WEAPONS)$("pirateGangWeapon").add(new Option(WEAPONS_BY_ID[weapon].name,weapon));
    $("pirateHull").add(new Option(t("Gang default"),""));
    for(const [i,hull] of PIRATE_HULLS.entries())$("pirateHull").add(new Option(t(hullNames[i]),hull));
    for(const id of PIRATE_TREASURES){
      const item=COLLECTING_ITEMS[id];
      $("pirateItem").add(new Option(item.labels?.[languages[currentLanguage()]]??item.label,id));
    }
    translateStaticUi(card,t);
    for(const b of document.querySelectorAll('[data-pop-tab="pirates"]'))b.textContent=t("Pirates");
    $("pirateAddZone").onclick=()=>this.plan("zones");
    $("pirateAddChest").onclick=()=>this.plan("chests");
    $("pirateMove").onclick=()=>{if(this.selected){this.action="move";this.refresh();}};
    $("pirateDelete").onclick=()=>this.delete();
    $("pirateList").onchange=()=>{this.selected=$("pirateList").value||null;this.action=null;this.refresh();};
    for(const id of ["piratesOn","pirateGangName","pirateGangColor","pirateGangWeapon"])
      $(id).onchange=()=>this.updateGang(id);
    for(const id of ["pirateEnabled","pirateRadius","pirateChance","pirateCrew","pirateCooldown","pirateHull","pirateItem","pirateYaw"])
      $(id).onchange=()=>this.updateRow();
  }
  data(){return this.read()??EMPTY_PIRATE_MAP;}
  all(data=this.data()){
    return [...data.zones.map(row=>({row,kind:"zones"})),...data.chests.map(row=>({row,kind:"chests"}))];
  }
  current(data){return this.all(data).find(v=>v.row.id===this.selected);}
  reset(){this.action=null;this.selected=null;if(this.active)this.refresh();}
  setActive(active){
    if(this.active===active)return;
    this.active=active;this.group.visible=active;
    if(active)this.refresh();else{this.setCursor?.("");this.clear();}
  }
  commitData(data){this.write(normalizePirates(data));this.commit();this.refresh();this.status(t("Pirate population updated."));}
  updateGang(id){
    const data=structuredClone(this.data());
    if(id==="piratesOn")data.enabled=$("piratesOn").checked;
    else{
      data.gang??={};
      if(id==="pirateGangName"){
        const v=$("pirateGangName").value.trim().replace(/[<>\x00-\x1f]/g,"");
        if(v)data.gang.name=v;else delete data.gang.name;
      }else if(id==="pirateGangColor")data.gang.color=$("pirateGangColor").value;
      else data.gang.weapon=$("pirateGangWeapon").value;
    }
    this.commitData(data);
  }
  updateRow(){
    const data=structuredClone(this.data()),current=this.current(data);
    if(!current)return;
    const {row,kind}=current;
    row.enabled=$("pirateEnabled").checked;
    if(kind==="zones"){
      row.radius=clamp($("pirateRadius").valueAsNumber,36,120,row.radius);
      row.chance=.01*clamp($("pirateChance").valueAsNumber,0,60,row.chance*100);
      row.crew=Number($("pirateCrew").value);
      row.cooldown=clamp($("pirateCooldown").valueAsNumber,80,600,row.cooldown);
      row.hull=$("pirateHull").value||undefined;
    }else{
      row.itemId=$("pirateItem").value;
      row.yaw=clamp($("pirateYaw").valueAsNumber,0,360,0)*Math.PI/180;
    }
    this.commitData(data);
  }
  plan(kind){this.action=kind;this.selected=null;this.refresh();}
  delete(){
    if(!this.active||!this.selected)return false;
    const data=structuredClone(this.data()),current=this.current(data);
    if(!current)return false;
    data[current.kind]=data[current.kind].filter(row=>row.id!==this.selected);
    this.selected=null;this.action=null;this.commitData(data);return true;
  }
  escape(){
    if(!this.active||(!this.action&&!this.selected))return false;
    this.action=null;this.selected=null;this.refresh();return true;
  }
  down(p){
    if(!p)return true;
    const current=this.current(),kind=this.action==="move"?current?.kind:this.action;
    if(kind){
      const {map,colliders,initialParkedVehicles}=this.layout();
      const valid=kind==="zones"?createBoatClearance(map,initialParkedVehicles,colliders)?.clear(p.x,p.z)
        :dryPirateChest(p,map)&&!colliders.some(c=>{
          const dx=p.x-c.x,dz=p.z-c.z,cos=Math.cos(c.heading||0),sin=Math.sin(c.heading||0);
          return Math.abs(dx*cos-dz*sin)<c.halfW+1.1&&Math.abs(dx*sin+dz*cos)<c.halfD+1.1;
        });
      if(!valid){this.status(t(kind==="zones"?"This is not navigable open water.":"Choose dry ground clear of buildings and props."));return true;}
      const data=structuredClone(this.data());
      if(this.action==="move")Object.assign(this.current(data).row,{x:p.x,z:p.z});
      else {
        if(data[kind].length>=PIRATE_LIMITS[kind])return true;
        const id=(kind==="zones"?"zone-":"chest-")+crypto.randomUUID().slice(0,12);
        data[kind].push({id,x:p.x,z:p.z,...(kind==="zones"?{radius:60,chance:.26,crew:1,cooldown:140}:{itemId:"doubloon",yaw:0})});
        this.selected=id;
      }
      this.action=null;this.commitData(data);
    }else{
      this.selected=this.all().map(e=>({...e,d:(e.row.x-p.x)**2+(e.row.z-p.z)**2})).sort((a,b)=>a.d-b.d)
        .find(e=>e.d<(e.kind==="zones"?7:3)**2)?.row.id??null;
      this.refresh();
    }
    return true;
  }
  move(){this.setCursor?.(this.action?"crosshair":"");return true;}
  refresh(){
    if(!this.active)return;
    const data=this.data(),gang=pirateGang(this.heightMap().regionId,data),current=this.current(data);
    $("popCounts").textContent=data.zones.length+" "+t("Water zones")+" · "+data.chests.length+" "+t("Hidden chests");
    $("piratesOn").checked=data.enabled!==false;
    $("pirateGangName").value=gang.name;
    $("pirateGangColor").value=gang.color;
    $("pirateGangWeapon").value=gang.weapon;
    $("pirateAddZone").classList.toggle("active",this.action==="zones");
    $("pirateAddChest").classList.toggle("active",this.action==="chests");
    $("pirateMove").classList.toggle("active",this.action==="move");
    $("pirateAddZone").disabled=data.zones.length>=PIRATE_LIMITS.zones;
    $("pirateAddChest").disabled=data.chests.length>=PIRATE_LIMITS.chests;
    $("pirateMove").disabled=!current;
    $("pirateDelete").disabled=!current;
    $("pirateEnabledRow").hidden=!current;
    const list=$("pirateList");
    list.replaceChildren(new Option(t("Select zone or chest"),""));
    for(const {row,kind} of this.all())
      list.add(new Option(`${row.enabled===false?"○ ":"● "}${t(kind==="zones"?"Zone":"Chest")} · ${row.x.toFixed(0)}, ${row.z.toFixed(0)}`,row.id));
    list.value=this.selected??"";
    $("pirateZoneFields").hidden=current?.kind!=="zones";
    $("pirateChestFields").hidden=current?.kind!=="chests";
    if(current){
      const {row,kind}=current;
      $("pirateEnabled").checked=row.enabled!==false;
      if(kind==="zones"){
        $("pirateRadius").value=row.radius;$("pirateChance").value=Math.round(row.chance*100);
        $("pirateCrew").value=row.crew;$("pirateCooldown").value=row.cooldown;$("pirateHull").value=row.hull??"";
      }else{
        $("pirateItem").value=row.itemId;$("pirateYaw").value=(360+Math.round(row.yaw*180/Math.PI))%360;
      }
    }
    const kind=this.action==="move"?current?.kind:this.action;
    $("pirateHint").textContent=t(kind==="zones"?"Click navigable open water.":kind==="chests"?
      "Click dry, clear ground to hide the chest.":"Select a center marker on the map or use the list. Zones only trigger in navigable water.");
    this.overlay(data,gang.color);
  }
  clear(){
    for(const child of [...this.group.children]){
      child.removeFromParent();child.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});
    }
  }
  overlay(data,gangColor){
    this.clear();
    const map=this.heightMap();
    for(const {row,kind} of this.all()){
      const color=row.id===this.selected?0xfff8cb:row.enabled===false?0x9aa4a5:gangColor;
      const zone=kind==="zones",y=zone?OCEAN_SURFACE_Y+.12:surfaceHeight(row.x,row.z,map)+.027;
      const r=zone?row.radius:1.65;
      const g=new THREE.RingGeometry(r-(zone?.65:.14),r,zone?52:16).rotateX(-Math.PI/2);
      const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.86,
        depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));
      m.position.set(row.x,y,row.z);this.group.add(m);
      if(zone){
        const pin=new THREE.Mesh(new THREE.CylinderGeometry(1.35,2.6,.86,8),new THREE.MeshBasicMaterial({color}));
        pin.position.set(row.x,y+.45,row.z);this.group.add(pin);
      }else{
        const chest=buildPirateChest();
        chest.group.position.set(row.x,y,row.z);chest.group.rotation.y=row.yaw;
        this.group.add(chest.group);
      }
    }
    this.redraw();
  }
}
