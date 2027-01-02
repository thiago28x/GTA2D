import * as THREE from "three";
import {Batch} from "./home-interior.js";
import {buildHomeFurniture} from "./home-furniture.js";
import {buildHomeUtilityProp} from "./home-utility-props.js";
import {buildJakeProp} from "./jake-stilt-props.js";
import {buildServiceFurniture} from "./service-furniture.js";
import {homePropSpec} from "../shared/home-prop-catalog.js";
import {createSignPanel} from "../buildings3d/world-sign.js";
import {bakeCasinoLightPools,casinoLighting} from "./casino-lighting.js";
import {casinoFixtureVisuals} from "./casino-fixture-visuals.js";
import {buildNightlifeFurniture,buildNightlifeMotion} from "./landmark-nightlife-furniture.js";
import {buildEntertainmentFurniture,buildEntertainmentMotion} from "./landmark-entertainment-furniture.js";
import {buildAquariumChapelFurniture,buildAquariumChapelMotion} from "./landmark-aquarium-chapel-furniture.js";
import {buildChapelFurniture,buildChapelMotion} from "./landmark-chapel-furniture.js";
import {landmarkTheme,landmarkWallTrim} from "./landmark-wall-theme.js";
import {buildAquariumJungleFurniture,buildAquariumBasaltWall} from "./aquarium-jungle-furniture.js";
import {aquariumJungleFloor,buildAquariumJungleMotion,isJungleAquarium} from "./aquarium-jungle-atmosphere.js";
import {LANDMARK_COPY} from "../shared/landmark-copy.js";
import {currentLanguage,makeUiTranslator} from "../shared/ui-locale.js";
import {translationText} from "../shared/translation-overrides.js";
import {cinemaRoomLayer,makeCinemaPrivacy} from "./cinema-privacy.js";
import {auditoriumBank,interiorFloorHeight} from "../shared/interior-floor-profile.js";
import {auditoriumFloorMesh,buildAuditoriumSkirting} from "./auditorium-floor.js";
import {makeRoomFocus,roomFocusLayer} from "./interior-room-focus.js";
import {buildInteriorSwingDoor} from "./interior-swing-door.js";
import {closestFocusWall,roomFocusCeilings} from "./interior-focus-mesh.js";
import {buildBadInfluenceLook} from "./bad-influence-look.js";
import {FLOOR_RASTER_TILE,floorRasterBuckets} from "./floor-raster-buckets.js";

const landmarkDefaults=makeUiTranslator(LANDMARK_COPY);
export const landmarkText=(source,locale=currentLanguage())=>{
  const base=landmarkDefaults(source,locale);
  return source==="EXIT"?base:translationText("game",source,locale,base);
};
export function landmarkAtmosphere(plan){
  const theme=landmarkTheme(plan);
  return {...theme,background:new THREE.Color(theme.background)};
}

export const SERVICE_ATMOSPHERE=Object.freeze({
  background:new THREE.Color("#20252d"),sunColor:0xffe8c5,
  sunIntensity:.16,hemiIntensity:.72,
});
export const CASINO_ATMOSPHERE=Object.freeze({
  background:new THREE.Color("#140e21"),sunColor:0xe4c9ff,
  sunIntensity:.025,hemiIntensity:.15,
});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const noise=(x,z)=>((Math.imul(x+173,1597334677)^Math.imul(z+127,2246822519))>>>0)/4294967296;
const channels=c=>{const a=new THREE.Color(c);a.convertLinearToSRGB();return [a.r*255,a.g*255,a.b*255];};
const tint=(c,n)=>{
  const v=new THREE.Color(c);v.convertLinearToSRGB();
  const f=x=>clamp(Math.round(x*255+n),0,255);
  return (f(v.r)<<16)|(f(v.g)<<8)|f(v.b);
};
const inside=(x,z,p)=>Math.abs(x-p.x)<p.w/2&&Math.abs(z-p.z)<p.d/2;
export const serviceFurniturePalette=p=>({wall:"#8d9694",trim:"#485957",accent:"#5c7c78",floor:"#7d817c",
  textile:"#858c80",wood:"#987652",...p});

// A single room-local floor print, including contact shadows and localized
// cool/warm pools. No individual floor tiles or extra light pass.
function floorTexture(plan,p,props,lamps,{x:cx=0,z:cz=0,walls=[],baseFinish="concrete"}={}){
  const px=Math.min(576,Math.ceil(plan.width*23)),pz=Math.min(576,Math.ceil(plan.depth*23));
  const data=new Uint8Array(px*pz*4), hw=plan.width/2,hd=plan.depth/2;
  const zones=[{x:cx,z:cz,w:plan.width,d:plan.depth,finish:baseFinish,color:p.floor},...plan.zones]
    .map(z=>({...z,rgb:channels(z.color??p.floor)}));
  const obstacles=props.filter(p=>p.solid).map(p=>({...p,c:Math.cos(p.heading||0),s:Math.sin(p.heading||0)}));
  const casino=plan.style==="casino", landmark=plan.style==="landmark", usePools=casino||landmark;
  // Lucky Tide's dense room footprints justify a broad phase. Small venues
  // keep the ordinary scan: building and probing a grid can cost more there.
  const xs=casino?Array.from({length:px},(_,i)=>cx+(i+.5)*plan.width/px-hw):null;
  const zs=casino?Array.from({length:pz},(_,j)=>cz+(pz-j-.5)*plan.depth/pz-hd):null;
  const bounds=(x,z,w,d)=>[x-w,z-d,x+w,z+d];
  const zoneTiles=casino?floorRasterBuckets(xs,zs,zones.slice(1),q=>bounds(q.x,q.z,q.w/2,q.d/2)):null;
  const obstacleTiles=casino?floorRasterBuckets(xs,zs,obstacles,o=>{
    const c=Math.abs(o.c),s=Math.abs(o.s),w=o.w/2+.11,d=o.d/2+.11;
    return bounds(o.x,o.z,c*w+s*d,s*w+c*d);
  }):null;
  const lampColors=usePools?[]:lamps.map(l=>({...l,colors:channels(l.tintCss)}));
  const jungle=isJungleAquarium(plan)?aquariumJungleFloor(plan):null;
  const themeFloor=landmark?landmarkTheme(plan).floor:1;
  const mod=(v,m)=>((v%m)+m)%m;
  for(let j=0;j<pz;j++)for(let i=0;i<px;i++){
    const x=xs?xs[i]:cx+(i+.5)*plan.width/px-hw,z=zs?zs[j]:cz+(pz-j-.5)*plan.depth/pz-hd;
    let zone=zones[0],nearbyObstacles=obstacles;
    if(zoneTiles){
      const ti=(i/FLOOR_RASTER_TILE)|0,tj=(j/FLOOR_RASTER_TILE)|0;
      for(const candidate of zoneTiles[tj][ti])if(inside(x,z,candidate))zone=candidate;
      nearbyObstacles=obstacleTiles[tj][ti];
    }else for(let k=1;k<zones.length;k++)if(inside(x,z,zones[k]))zone=zones[k];
    const natural=jungle&&(zone.finish==="rainstone"||zone.finish==="grotto"||zone.finish==="sharkbed");
    const n=noise(i,j), grain=noise(Math.floor(i/4),Math.floor(j/6)),fx=x-cx+hw,fz=z-cz+hd;
    let shade=.91+(n-.5)*.095+grain*.06;
    if(natural)shade=.99;
    else if(zone.finish==="tile"){
      const cell=plan.style==="hotel"?.56:.42;
      if(mod(fx,cell)<.022||mod(fz,cell)<.022)shade*=.72;
      else if((Math.floor(fx/cell)+Math.floor(fz/cell))&1)shade*=.94;
      if(plan.style==="hotel"&&n>.965)shade*=n>.988?.79:1.09;
    }else if(zone.finish==="wood"){
      const row=Math.floor(fz/.24);
      if(mod(fz,.24)<.019||mod(fx+row*.57,1.28)<.016)shade*=.66;
      else shade*=.92+noise(row,Math.floor(fx/1.2))*.17;
    }else if(zone.finish==="terrazzo"){
      const chip=noise(i*5,j*7);
      shade*=chip>.979?1.22:chip<.034?.78:1.02;
      if(mod(fx,.89)<.020||mod(fz,.89)<.020)shade*=.82;
    }else if(zone.finish==="dance"){
      const cell=.54,gap=Math.min(mod(fx,cell),mod(fz,cell));
      shade*=gap<.021?.57:((Math.floor(fx/cell)+Math.floor(fz/cell))%2?.96:1.18);
    }else if(zone.finish==="carpet"){
      shade*=n>.84?1.04:.98;
      if(usePools){
        const diamond=Math.abs(mod(fx,.74)-.37)+Math.abs(mod(fz,.74)-.37);
        if(Math.abs(diamond-.245)<.022)shade*=1.25;
        if(diamond<.086)shade*=1.36;
        if(Math.abs(diamond-.33)<.016)shade*=.84;
      }else if(mod(fx,.19)<.012&&mod(fz,.19)<.012)shade*=.70;
    }else{
      if(mod(fx,2.4)<.025||mod(fz,2.10)<.023)shade*=.66;
      const stain=noise(Math.floor(fx*3.7),Math.floor(fz*4.2));
      if(stain>.78)shade*=.83+n*.13;
      if(n>.976)shade*=.68;
    }
    if(plan.floorProfile&&auditoriumBank(plan.floorProfile,x)>.82){
      const f=plan.floorProfile;
      // Dark vertical riser and a subtle contrasting tread nose, in the
      // actual carpet print instead of floating strips between seats.
      if(f.edges.some(z0=>Math.abs(z-z0)<f.nose))shade*=.66;
      else if(f.edges.some(z0=>z>z0+f.nose&&z<z0+f.nose+.042))shade*=1.19;
    }
    const edge=Math.min(hw-Math.abs(x-cx),hd-Math.abs(z-cz));
    if(edge<.12)shade*=.75;
    for(const o of nearbyObstacles){
      const dx=x-o.x,dz=z-o.z,u=o.c*dx-o.s*dz,v=o.s*dx+o.c*dz;
      if(Math.abs(u)<o.w/2+.11&&Math.abs(v)<o.d/2+.11){shade*=.75;break;}
    }
    if(casino)shade*=.28;
    else if(landmark)shade*=themeFloor;
    const paint=natural?jungle(x,z,i,j,zone.finish,zone.rgb):null;
    const r0=paint==null?zone.rgb[0]:(paint>>16)&255;
    const g0=paint==null?zone.rgb[1]:(paint>>8)&255;
    const b0=paint==null?zone.rgb[2]:paint&255;
    let r=r0*shade,g=g0*shade,b=b0*shade;
    for(const l of lampColors){
      const a=Math.max(0,1-((x-l.x)**2+(z-l.z)**2)/(l.radius*l.radius))**2*l.strength*.19;
      r+=l.colors[0]*a;g+=l.colors[1]*a;b+=l.colors[2]*a;
    }
    const k=(j*px+i)*4;
    data[k]=clamp(r,0,255);data[k+1]=clamp(g,0,255);data[k+2]=clamp(b,0,255);data[k+3]=255;
  }
  if(usePools)bakeCasinoLightPools(data,px,pz,{width:plan.width,depth:plan.depth,x:cx,z:cz},lamps,walls);
  const tex=new THREE.DataTexture(data,px,pz);tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.NearestFilter;tex.minFilter=THREE.NearestFilter;
  tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
const sideNormals={rear:[0,-1],left:[-1,0],right:[1,0],front:[0,1]};
function wallOrigin(w,plan){
  const dx=w.x2-w.x1,dz=w.z2-w.z1,x=(w.x1+w.x2)/2,z=(w.z1+w.z2)/2;
  const len=Math.hypot(dx,dz);
  let heading=Math.atan2(-dz,dx);
  const n=sideNormals[w.side];
  // Local +Z always faces the room for exterior walls.
  if(n&&(Math.sin(heading)*n[0]+Math.cos(heading)*n[1])>0)heading+=Math.PI;
  return {x,z,heading,length:len};
}

// Real partitions use the same endpoints as collision. The upper pieces
// follow the mezzanine when the ground floor is cut away.
function partitionMesh(w,plan,p,batch,cut=0,plinth=null){
  const origin=wallOrigin(w,plan),{length:l}=origin;
  const upper=w.level==="mezzanine",h=w.height??.78;
  const floorY=upper?plan.mezzanine.y:interiorFloorHeight(plan.floorProfile,origin.x,origin.z);
  const b=batch.api({...origin,y:floorY+(w.elevation??0)});
  const stall=w.finish==="stall", bath=w.finish==="bath", poker=w.finish==="poker", staff=w.finish==="service";
  if(plan.aeroWave&&w.finish==="aero"){
    // Trim the visual endpoints into the mall's single rounded junction
    // jambs instead of drawing intersecting boxes at identical elevations.
    // Collision still uses the full original wall endpoints.
    const span=Math.max(.04,l-.22),dado=.865,rail=.066;
    b.box(span,dado,.16,0,dado/2,0,p.trim,{sampleVertices:true});
    b.box(span,rail,.174,0,dado+rail/2,0,"#d2eded");
    b.box(span,h-dado-rail,.15,0,(h+dado+rail)/2,0,p.wall,{sampleVertices:true});
    return;
  }
  if(w.finish==="coldRoom"){
    b.box(l,h-cut,.16,0,(h+cut)/2,0,"#91a3a8",{sampleVertices:true});
    if(h>.75){
      const shoe=plinth?.api(origin)??b;
      shoe.box(l,.27,.164,0,.135,0,"#536670");
      b.box(l,.052,.174,0,.38,0,"#677d85");
      const panels=Math.ceil(l/.84);
      for(let i=1;i<panels;i++)
        b.box(.028,h-.46,.171,-l/2+i*l/panels,(h+.40)/2,0,"#6f838c");
    }else b.box(l,.055,.196,0,.048,0,"#596e78");
    return;
  }
  if(w.finish==="basalt"){
    b.box(l,h,.16,0,h/2,0,"#28383b",{sampleVertices:true});
    buildAquariumBasaltWall(b,l,h,true);
    return;
  }
  const panel=stall?"#54777d":bath?"#81b5b6":poker?"#648d91":staff?"#657880":p.wall,
    lower=stall?"#4f636b":bath?"#5e9299":poker?"#4c596e":staff?"#4c5d63":p.trim;
  const base=Math.min(h*.54,.91);
  b.box(l,h-cut,.16,0,(h+cut)/2,0,panel,{sampleVertices:true});
  const shoe=plinth?.api({...origin,y:upper?plan.mezzanine.y:0})??b;
  if(cut>0)shoe.box(l,cut,.164,0,cut/2,0,lower);
  shoe.box(l,.087,.188,0,.044,0,p.trim);
  b.box(l,base-.10-cut,.179,0,(base+cut)/2+.035,0,lower);
  b.box(l,.045,.19,0,base,0,poker?"#cc9e71":bath?"#bed1c7":"#a3a295");
  b.box(l,.036,.183,0,h-.019,0,poker?"#c48e73":p.trim);
  if(stall)for(const x of [-l/2+.035,l/2-.035])
    b.box(.049,h-cut,.183,x,(h+cut)/2,0,"#bfd6cc");
  if(bath)for(let i=1;i<Math.ceil(l/.43);i++)
    b.box(.016,base-.13,.182,-l/2+i*l/Math.ceil(l/.43),base/2+.025,0,"#7ba4a6");
}

function wallMesh(w,plan,p,lights,group,uppers,lowBatch,ambient=1){
  const origin=wallOrigin(w,plan),{length:l}=origin;
  const low=lowBatch.api(origin), h=w.renderHeight??plan.wallHeight,
    isPart=w.side==="partition", isHotel=plan.style==="hotel", corrugated=plan.style==="corrugated";
  const base=isPart?.78:.52, upperH=h-base;
  low.box(l+.008,base,.16,0,base/2,0,tint(p.wall,-13));
  low.box(l,.07,.19,0,.065,.013,p.trim);
  low.box(l,.045,.185,0,base-.025,.012,p.accent);
  if(isPart)return;
  if(w.side==="front")return;
  const batch=new Batch(lights,plan.walls,ambient),b=batch.api(origin);
  b.box(l,upperH,.16,0,base+upperH/2,0,p.wall,{sampleVertices:true});
  b.box(l+.018,.10,.20,0,h-.05,0,p.trim);
  if(isHotel){
    b.box(l,.42,.045,0,.77,.093,p.accent);
    b.box(l,.055,.08,0,1.0,.105,p.trim);
    b.box(l,.055,.09,0,h-.24,.10,p.accent);
    for(let j=1;j<Math.ceil(l/2.0);j++){
      const x=-l/2+j*l/Math.ceil(l/2.0);
      b.box(.105,h-1.07,.055,x,(h+1.02)/2,.108,tint(p.wall,17));
      b.box(.035,h-1.15,.068,x,(h+1.02)/2,.124,p.trim);
    }
  }else if(plan.style==="casino"){
    b.box(l,.42,.051,0,.72,.101,p.accent);
    b.box(l,.140,.083,0,.995,.113,p.trim);
    b.box(l,.036,.09,0,1.08,.12,"#d5a66e");
    for(const [y,color] of [[2.30,"#f5aaad"],[2.37,"#b9868c"],[4.87,"#abefcb"],[4.97,"#d9ab79"]])
      if(y<h-.09)b.box(l,.038,.079,0,y,.111,color,{glow:.69});
    for(let j=1;j<Math.ceil(l/2.41);j++){
      const x=-l/2+j*l/Math.ceil(l/2.41);
      b.box(.24,h-1.20,.058,x,(h+1.04)/2,.112,tint(p.wall,22));
      b.box(.034,h-1.34,.073,x,(h+1.04)/2,.139,"#c69878");
      b.box(.31,.10,.099,x,1.18,.118,"#c69878");
    }
  }else if(plan.style==="landmark"){
    landmarkWallTrim(b,l,h,plan,p);
  }else if(plan.style==="gallery" || plan.style==="retail"){
    // Public venues get painted paneling, a clean dado, and fine crown trim.
    b.box(l,.48,.045,0,.80,.096,tint(p.accent,24));
    b.box(l,.07,.09,0,1.05,.115,p.trim);
    b.box(l,.07,.085,0,h-.26,.102,p.accent);
    for(let j=1;j<Math.ceil(l/2.15);j++){
      const x=-l/2+j*l/Math.ceil(l/2.15);
      b.box(.105,h-1.33,.042,x,(h+1.06)/2-.06,.098,tint(p.wall,18));
    }
  }else if(corrugated){
    for(let j=0;j<Math.floor(l/.20);j++){
      const x=-l/2+.095+j*.20;
      b.box(.045,upperH-.10,.047,x,base+upperH/2,.094,tint(p.wall,-19));
      if(j%7===1)b.box(.016,.49,.014,x+.057,base+.26,.120,tint(p.wall,-27));
    }
    b.box(l,.105,.065,0,h-.31,.105,p.accent);
  }else {
    // Cinderblock seams, subtly stained patches, horizontal conduit rails.
    const rowH=.35;
    for(let row=0;row<Math.floor(upperH/rowH);row++){
      const y=base+.08+row*rowH;
      b.box(l-.025,.020,.021,0,y,.092,tint(p.wall,-31));
      for(let j=0;j<Math.ceil(l/.65);j++){
        const x=-l/2+.20+j*.65+(row%2?.32:0);
        if(x>-l/2&&x<l/2-.040)b.box(.014,.34,.021,x,y+.174,.095,tint(p.wall,-27));
        if(j%4===0&&x<l/2-.14&&y<h-.55)b.box(.075,.12,.014,x+.035,y+.16,.101,tint(p.wall,-16));
      }
    }
    for(const y of [h-.34,h-.51])b.box(l-.065,.044,.063,0,y,.11,p.trim);
    for(let j=1;j<Math.ceil(l/1.6);j++){
      const x=-l/2+j*l/Math.ceil(l/1.6);
      b.box(.08,.32,.072,x,h-.43,.134,tint(p.trim,25));
    }
  }
  const mesh=batch.addTo(group,"Service wall · "+w.side);
  if(mesh)uppers.push({mesh,side:w.side,
    focusWall:w.focusBoundary?{...w,bottom:base,top:h}:null});
}

function mountedSide(p,plan){
  if((p.y??0)<.8)return null;
  const hw=plan.width/2,hd=plan.depth/2;
  const candidates=[["rear",Math.abs(p.z+hd)],["left",Math.abs(p.x+hw)],["right",Math.abs(p.x-hw)],["front",Math.abs(p.z-hd)]].sort((a,b)=>a[1]-b[1]);
  return candidates[0][1]<.36?candidates[0][0]:null;
}

export function buildServicePropMesh(b,p){
  if(p.type==="landmarkActivity")return;
  if(!buildAquariumJungleFurniture(p.type,b,p)&&!buildNightlifeFurniture(p.type,b,p)&&!buildEntertainmentFurniture(p.type,b,p)&&!buildAquariumChapelFurniture(p.type,b,p)&&!buildChapelFurniture(p.type,b,p)&&
      !buildServiceFurniture(p.type,b,p)&&!buildHomeFurniture(p.type,b,p)&&!buildHomeUtilityProp(p.type,b,p)&&!buildJakeProp(p.type,b,p))
    throw Error("No renderer for "+p.type);
}

export function buildServiceInterior(plan,parent,{motion=true,propMesh=buildServicePropMesh,editMeshes=null}={}){
  const group=new THREE.Group();group.name=plan.label+" · service interior";parent.add(group);
  const p=serviceFurniturePalette(plan.palette);
  const badInfluence=plan.exterior?.presetKey==="badInfluence";
  const hasClubRig=badInfluence&&plan.props.some(o=>o.type==="nightDanceTiles");
  const props=plan.props.map(o=>{
    const spec={...homePropSpec(o),palette:p,...(badInfluence?{badInfluence:true}:{})};
    if(hasClubRig&&motion&&spec.type==="nightLedWall")spec.reactiveLedWall=true;
    if(plan.floorProfile)spec.y=(spec.y??0)+interiorFloorHeight(plan.floorProfile,spec.x,spec.z);
    return spec;
  });
  const casino=plan.style==="casino",landmark=plan.style==="landmark",usePools=casino||landmark;
  const lights=props.flatMap(o=>{
    if(!o.light)return [];
    const l=o.light, offset=usePools?(l.forward??0):0, heading=o.heading??0;
    const tintCss=o.color??l.color,color=new THREE.Color(tintCss);
    return [{...l,x:o.x+Math.sin(heading)*offset,z:o.z+Math.cos(heading)*offset,
      y:(o.y??0)+l.y,tint:color.toArray(),tintCss,color,level:o.level,
      side:o.cutawayGroup?null:mountedSide(o,plan),cutawayGroup:o.cutawayGroup,
      cinemaLayer:cinemaRoomLayer(plan.cinemaPrivacy,o)??roomFocusLayer(plan.roomFocus,o)}];
  });
  const cutawayLevel=plan.mezzanine?.floorCutaway?plan.mezzanine:null;
  const ambient=casino?.18:landmark?landmarkTheme(plan).mesh:1, uppers=[],upperPieces=[];
  const groundLights=lights.filter(l=>l.level!=="mezzanine"),upperLights=lights.filter(l=>l.level==="mezzanine");
  const groundWalls=plan.walls.filter(w=>w.level!=="mezzanine");
  const upperWalls=plan.walls.filter(w=>w.level==="mezzanine"||w.side!=="partition");
  const base=new Batch(groundLights,groundWalls,ambient);
  const upperFurniture=new Batch(upperLights,upperWalls,ambient);
  const cinema=makeCinemaPrivacy(plan,group,groundLights,groundWalls,ambient);
  const focus=makeRoomFocus(plan),focusParts=[],focusMeshes=[];
  const ceilings=roomFocusCeilings(plan.roomFocus,group);
  const upperPlinth=new Batch(upperLights,upperWalls,ambient);
  const focusBatches=new Map(),cutawayGroups=new Map();
  const cutawayGroup=id=>{
    if(!cutawayGroups.has(id))cutawayGroups.set(id,{walls:[],meshes:[],cut:false});
    return cutawayGroups.get(id);
  };
  if(cinema&&plan.floorProfile)buildAuditoriumSkirting(cinema.houseFurn,plan);
  for(const w of plan.walls){
    if(focus){
      if(w.side==="partition"||w.annexWall){
        const up=w.level==="mezzanine",y=(up?plan.mezzanine.y:0)+(w.elevation??0);
        const part=new Batch(up?upperLights:groundLights,up?upperWalls:groundWalls,ambient);
        const cut=w.elevation?0:.27;
        partitionMesh(w,plan,p,part,cut,cut?(up?upperPlinth:base):null);
        const mesh=part.addTo(group,"Room cutaway - "+w.finish);
        if(mesh)focusParts.push({mesh,wall:{...w,bottom:y+cut,top:y+w.height}});
      }else wallMesh(w,plan,p,lights,group,uppers,base,ambient);
      continue;
    }
    if(cinema?.addWall(w,base))continue;
    const inHouse=cinema&&Math.max(w.z1,w.z2)<plan.cinemaPrivacy.divider;
    if(w.side==="partition"&&w.height)partitionMesh(w,plan,p,inHouse?cinema.houseFurn:w.level==="mezzanine"?upperFurniture:base);
    else if(cinema&&(w.side==="left"||w.side==="right")&&
      w.z1<plan.cinemaPrivacy.divider&&w.z2>plan.cinemaPrivacy.divider){
      // Treat the lobby and auditorium perimeter as two render pieces.
      // The wall colliders and the floor still span the full depth.
      const z=plan.cinemaPrivacy.divider;
      wallMesh({...w,z2:z},plan,p,lights,cinema.house,uppers,base,ambient);
      wallMesh({...w,z1:z},plan,p,lights,group,uppers,base,ambient);
    }else wallMesh(w,plan,p,lights,inHouse?cinema.house:group,uppers,base,ambient);
  }
  const focusMounts=focus?[...focusParts,...uppers.filter(o=>o.focusWall).map(o=>({wall:o.focusWall,mesh:o.mesh}))]:[];
  for(const {wall,mesh} of focusMounts)if(wall.cutawayGroup){
    const section=cutawayGroup(wall.cutawayGroup);
    section.walls.push(wall);section.meshes.push(mesh);
    if(sideNormals[wall.side])section.normal=sideNormals[wall.side];
  }
  for(const w of plan.roomFocus?.portalCuts??[])cutawayGroup(w.cutawayGroup).walls.push(w);
  // Door lintels are cut away to show furniture; the bait counter's
  // suspended signage has a real header across the timber partition.
  if(plan.label==="Citrus Fish Packing Warehouse"){
    const b=base.api({x:-plan.width/2+.16,z:1.06,heading:Math.PI/2});
    // Weathered painted loading lane: a low floor accent, not an obstacle.
    for(let i=0;i<7;i++)b.box(.11,.012,.28,-.75+i*.24,.013,.72,i%2?"#a58a53":"#51565b");
  }
  if(plan.label==="Sundial Bait & Ice"){
    const b=base.api({x:0,z:-.44});
    b.box(plan.width,.28,.16,0,2.18,0,p.trim);
    for(const x of [-.75,.75])b.box(.10,1.52,.17,x,1.34,0,p.trim);
  }
  base.addTo(group,"Low cutaway partitions");
  const balconyToe=upperPlinth.addTo(group,"Private-room floor trim");
  if(balconyToe)upperPieces.push(balconyToe);
  const swingDoors=plan.swingDoors?.map(door=>{
    const built=buildInteriorSwingDoor(group,door,interiorFloorHeight(plan.floorProfile,door.x,door.z));
    if(focus&&door.cutawayGroup)cutawayGroup(door.cutawayGroup).meshes.push(built.root);
    return built;
  });
  const updateSwingDoors=motion&&swingDoors?.length?(dt,player)=>{
    for(const door of swingDoors)door.update(dt,player);
  }:undefined;
  const textures=[];
  const texturedFloor=(w,d,x,y,z,texture)=>{
    textures.push(texture);
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);group.add(mesh);return mesh;
  };
  // Movable pieces would leave a baked shadow behind while dragging.
  // Closing the tool rebuilds the regular floor at the final positions.
  const groundProps=props.filter(o=>o.level!=="mezzanine"&&!(editMeshes&&o.editId));
  const groundTexture=floorTexture(plan,p,groundProps,groundLights,
    {walls:groundWalls,baseFinish:landmark?landmarkTheme(plan).finish:"concrete"});
  if(plan.floorProfile){
    textures.push(groundTexture);
    group.add(auditoriumFloorMesh(plan,new THREE.MeshBasicMaterial({map:groundTexture,toneMapped:false})));
  }else if(plan.floorOutline){
    // The mall uses its actual curved floor boundary.
    const shape=new THREE.Shape(plan.floorOutline.map(p=>new THREE.Vector2(p.x,-p.z)));
    const g=new THREE.ShapeGeometry(shape);g.rotateX(-Math.PI/2);
    const pos=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/plan.width+.5,.5-pos.getZ(i)/plan.depth);
    uv.needsUpdate=true;textures.push(groundTexture);
    const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:groundTexture,toneMapped:false}));
    mesh.position.y=.003;group.add(mesh);
  }else texturedFloor(plan.width,plan.depth,0,.003,0,groundTexture);
  for(const f of plan.floorExtensions??[]){
    const wx=(f.minX+f.maxX)*.5,wz=(f.minZ+f.maxZ)*.5;
    const patch={...plan,width:f.maxX-f.minX,depth:f.maxZ-f.minZ};
    texturedFloor(patch.width,patch.depth,wx,.003,wz,
      floorTexture(patch,p,groundProps,groundLights,{x:wx,z:wz,walls:groundWalls,baseFinish:f.baseFinish}));
  }
  const wing=plan.cinemaPrivacy?.wing;
  if(wing){
    const wx=(wing.x1+wing.x2)*.5,wz=(wing.z1+wing.z2)*.5;
    const patch={...plan,width:wing.x2-wing.x1,depth:wing.z2-wing.z1};
    texturedFloor(patch.width,patch.depth,wx,.003,wz,
      floorTexture(patch,p,props.filter(o=>o.sideWing),groundLights,{x:wx,z:wz,walls:groundWalls,baseFinish:"terrazzo"}));
  }
  if(casino&&cutawayLevel){
    const {x,z,w,d,y,floorColor,floorZones}=cutawayLevel;
    const tex=floorTexture({width:w,depth:d,style:"casino",zones:floorZones??[]},
      {...p,floor:floorColor??p.floor},props.filter(o=>o.level==="mezzanine"),upperLights,
      {x,z,walls:upperWalls,baseFinish:"carpet"});
    upperPieces.push(texturedFloor(w-.08,d-.08,x,y+.0035,z,tex));
  }
  const localLights=usePools?casinoLighting(group,lights,groundWalls,upperWalls):null;
  const clubLook=hasClubRig?buildBadInfluenceLook(group,props,motion):null;
  const casinoVisuals=casino&&motion?casinoFixtureVisuals(group,props,focus?.layer):null;
  const venueMotion=landmark&&motion?[buildNightlifeMotion(group,plan,props),
    buildEntertainmentMotion(cinema?.house??group,plan,props,wing?group:null),buildAquariumChapelMotion(group,plan,props),
    buildAquariumJungleMotion(group,plan,props),buildChapelMotion(group,plan,props),clubLook].filter(Boolean):[];
  const landmarkVisuals=venueMotion.length?{
    arcadeScreens:venueMotion.find(m=>m.arcadeScreens)?.arcadeScreens??null,
    update:time=>venueMotion.forEach(m=>m.update?.(time)),
    trigger:(kind,index,time,actorId,spot)=>venueMotion.forEach(m=>m.trigger?m.trigger(kind,index,time,actorId,spot):m.activate?.(index,kind,time,actorId,spot)),
    dispose:()=>venueMotion.forEach(m=>m.dispose?.()),
  }:null;
  const furniture=new Batch(cutawayLevel?groundLights:lights,groundWalls,ambient), mounts=new Map(),overhangs=[];
  for(const o of props){
    // Only Model Editor splits movable fixtures out of the normal batches.
    if(editMeshes&&o.editId){
      const piece=new Batch(groundLights,groundWalls,ambient);
      propMesh(piece.api(o),o);
      const mesh=piece.addTo(group,o.label);
      if(mesh)editMeshes.set(o.editId,mesh);
      continue;
    }
    const layer=cinema?.layer(o);
    if(layer){
      const batch=layer==="house"?cinema.houseFurn:cinema.facade;
      propMesh(batch.api(o),motion?{...o,liveLandmark:true}:o);
      continue;
    }
    if(o.type==="aqCanopy"){
      const own=new Batch(groundLights,groundWalls,ambient);
      propMesh(own.api(o),o);
      const mesh=own.addTo(group,"Hanging aquarium canopy");
      if(mesh)overhangs.push({mesh,x:o.x,z:o.z,w:o.w,d:o.d});
      continue;
    }
    if(focus&&o.cutawayGroup){
      const section=cutawayGroup(o.cutawayGroup);
      section.batch??=new Batch(groundLights,groundWalls,ambient);
      propMesh(section.batch.api(o),o);
      continue;
    }
    const side=mountedSide(o,plan), upstairs=Boolean(cutawayLevel&&o.level==="mezzanine");
    const roomWall=focus&&(side||o.type==="noticeBoard"||o.type==="wallSconce")&&closestFocusWall(o,focusMounts);
    if(roomWall){
      const b=new Batch(upstairs?upperLights:groundLights,upstairs?upperWalls:groundWalls,ambient);
      propMesh(b.api(o),o);
      b.addTo(roomWall,"Fixtures attached to a room cutaway");
      continue;
    }
    if(focus&&!side){
      const key=focus.layer(o);
      if(!focusBatches.has(key))focusBatches.set(key,new Batch(upstairs?upperLights:groundLights,
        upstairs?upperWalls:groundWalls,ambient));
      propMesh(focusBatches.get(key).api(o),motion?{...o,liveCasino:true}:o);
      continue;
    }
    const key=side?side+":"+upstairs:null;
    if(side&&!mounts.has(key))mounts.set(key,{side,upstairs,
      batch:new Batch(upstairs?upperLights:cutawayLevel?groundLights:lights,upstairs?upperWalls:groundWalls,ambient)});
    const batch=side?mounts.get(key).batch:upstairs?upperFurniture:furniture;
    propMesh(batch.api(o),casino&&motion?{...o,liveCasino:true}:landmark&&motion?{...o,liveLandmark:true}:o);
  }
  furniture.addTo(group,"Shared furniture catalog");
  for(const [key,b] of focusBatches){
    const mesh=b.addTo(group,"Room layer - "+key);
    if(mesh)focusMeshes.push({mesh,key});
  }
  for(const [key,section] of cutawayGroups){
    const mesh=section.batch?.addTo(group,"Mounted to "+key);
    if(mesh)section.meshes.push(mesh);
  }
  cinema?.finish();
  const upperMesh=upperFurniture.addTo(group,"Mezzanine furniture and deck");
  if(upperMesh)upperPieces.push(upperMesh);
  for(const {side,upstairs,batch} of mounts.values()){
    const mesh=batch.addTo(group,"Wall fixtures - "+side);
    if(mesh)uppers.push({mesh,side,upstairs});
  }
  for(const s of plan.signs){
    const panel=createSignPanel(landmark?landmarkText(s.text):s.text,s.w,s.h,{
      bgColor:s.bgColor??(plan.style==="hotel"?"#284e4c":landmark?p.trim:"#2b393d"),
      textColor:s.color??"#f4e5c3",depth:.045,compact:true,face:s.face,
    });
    const heading=s.heading||0,baseY=interiorFloorHeight(plan.floorProfile,s.x,s.z);
    panel.position.set(s.x+Math.sin(heading)*.096,s.y+baseY,s.z+Math.cos(heading)*.096);panel.rotation.y=heading;
    if(focus&&s.cutawayGroup){
      group.add(panel);cutawayGroup(s.cutawayGroup).meshes.push(panel);
      continue;
    }
    const layer=cinema?.layer(s);
    const attached=focus?closestFocusWall(s,focusMounts):null;
    if(attached){attached.add(panel);continue;}
    (layer?cinema[layer]:group).add(panel);
    if(layer)continue;
    const side=mountedSide(s,plan), upstairs=Boolean(cutawayLevel&&s.level==="mezzanine");
    if(side)uppers.push({mesh:panel,side,upstairs});
    else if(upstairs)upperPieces.push(panel);
  }
  const updateCutaway=(angle=0,player=null,camera=null)=>{
    const x=Math.sin(angle),z=Math.cos(angle);
    // Keep the full showroom model on arrival. When exploring underneath,
    // lift the deck cutaway so the actual lower-floor tables stay visible.
    focus?.update(player,camera,x,z);
    const hideUpper=focus?focus.deckCut:Boolean(cutawayLevel&&player&&(player.elevY??0)<.42&&
      Math.abs(player.x-cutawayLevel.x)<cutawayLevel.w/2+.22&&
      Math.abs(player.z-cutawayLevel.z)<cutawayLevel.d/2+.18);
    for(const [id,section] of cutawayGroups){
      const n=section.normal;
      section.cut=player?focus.cutGroup(id,section.walls):Boolean(n&&n[0]*x+n[1]*z>=.28);
      for(const mesh of section.meshes)mesh.visible=!section.cut;
    }
    for(const {mesh,side,upstairs,focusWall} of uppers)if(!focusWall?.cutawayGroup)
      mesh.visible=(!upstairs||!hideUpper)&&side!=="front"&&
        (focusWall&&player?!focus.cutWall(focusWall):sideNormals[side]?.[0]*x+sideNormals[side]?.[1]*z<.28);
    for(const {mesh,wall} of focusParts)if(!wall.cutawayGroup)
      mesh.visible=(!hideUpper||wall.level!=="mezzanine")&&!focus.cutWall(wall);
    for(const {mesh,key} of focusMeshes)mesh.visible=focus.allows(key);
    for(const {mesh,room} of ceilings)if(mesh)mesh.visible=focus.showCeiling(room);
    for(const mesh of upperPieces)mesh.visible=!hideUpper;
    // Don't let a branch hide the avatar while looking down the path.
    for(const p of overhangs){
      const dx=player?p.x-player.x:0,dz=player?p.z-player.z:0;
      const forward=dx*x+dz*z,side=dx*z-dz*x;
      p.mesh.visible=!(player&&forward>-.27&&forward<1.74&&Math.abs(side)<Math.min(1.45,(p.w+p.d)*.30));
    }
    for(const layer of venueMotion)layer.cutaway?.(x,z);
    cinema?.update(x,z,player,camera);
    localLights?.update(x,z,hideUpper,player,focus?.allows??cinema?.allowsHalo,
      id=>!cutawayGroups.get(id)?.cut);
    casinoVisuals?.update(hideUpper,focus?.allows);
    return hideUpper;
  };
  updateCutaway();
  return {group,updateCutaway,updateSwingDoors,casinoVisuals,landmarkVisuals,
    updateActorLighting:clubLook?.updateActors??localLights?.updateActors,
    bindActorLighting:clubLook?.bindActor,clearPlayerLighting:clubLook?.clearPlayer,
    setClubMusicPulse:clubLook?.setMusicPulse,
    updateActorVisibility:focus?.actorVisibility??cinema?.actorVisibility,dispose(){
    casinoVisuals?.dispose();landmarkVisuals?.dispose();if(!motion)clubLook?.dispose();localLights?.dispose();textures.forEach(tex=>tex.dispose());
    group.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});group.removeFromParent();
  }};
}
