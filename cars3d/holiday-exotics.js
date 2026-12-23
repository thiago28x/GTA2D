// Christmas in Vice '26: detachable, preview-only coachwork. The donors keep
// their actual silhouettes, lamp assemblies and articulated wheels. No changes
// to vehicle IDs, physics, dealership eligibility, or shared donor materials.
import * as THREE from "three";
import { buildShowCar } from "./show-models/coachwork.js";
import { PROFILES } from "./show-models/profiles.js";

const TAU = Math.PI * 2;
const C = {
  brass:"#be9450", champagne:"#e9cd93", ivory:"#fff0c8", rouge:"#831628",
  oxblood:"#4e1226", dark:"#192331", petrol:"#123449", navy:"#163a59",
  cobalt:"#246991", blue:"#4dadce", ice:"#a5e7ef", frost:"#e4fbff", silver:"#acbbca",
};
const styles = {
  "xmas-countash-noel": {
    model:"redWedgeSuper", name:"Countash Noël", plate:"NOEL 26", plateBg:"#551329", trim:C.champagne,
    paint:"#a5122c", accent:"#ba8d53", glass:"#222436", rim:"#cfac71", lens:"#ffe9b4",
    finish:{roughness:.36,metalness:.36,clearcoat:.72,clearcoatRoughness:.31}
  },
  "xmas-skyline-arctic": {
    model:"r34Skyline", name:"Skyline Arctic", plate:"ARCTIC", plateBg:"#133651", trim:"#b2e8ec",
    paint:"#9bd3df", accent:"#204c68", glass:"#21384c", rim:"#c7d6de", lens:"#dff9ff",
    finish:{roughness:.42,metalness:.25,clearcoat:.58,clearcoatRoughness:.28}
  }
};

// Single rigid vertex-colour batch for each assembly. Normals are intentionally
// flat on the pressed-metal edges and the cut-glass enamel facets.
class Coachwork {
  constructor(){this.positions=[];this.colors=[];this.palette=new Map();}
  face(a,b,c,hex){
    const col=this.palette.get(hex)||new THREE.Color(hex);this.palette.set(hex,col);
    for(const v of [a,b,c]){this.positions.push(...v);this.colors.push(col.r,col.g,col.b);}
  }
  quad(a,b,c,d,hex){this.face(a,b,c,hex);this.face(a,c,d,hex);}
  relief(outline,point,tone,edge,lift=.01){
    const poly=outline.map(([x,y])=>new THREE.Vector2(x,y));
    for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(poly,[]))
      this.face(point(...outline[i],lift),point(...outline[j],lift),point(...outline[k],lift),tone);
    if(lift<=0)return;
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      this.quad(point(...a,0),point(...b,0),point(...b,lift),point(...a,lift),edge);
    }
  }
  rod(a,b,radius,color,n=6,r2=radius){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),axis=end.clone().sub(start).normalize();
    const p=new THREE.Vector3(Math.abs(axis.y)>.85?1:0,Math.abs(axis.y)>.85?0:1,0).cross(axis).normalize();
    const q=axis.clone().cross(p);
    const ring=(o,r,i)=>o.clone().addScaledVector(p,r*Math.cos(TAU*i/n)).addScaledVector(q,r*Math.sin(TAU*i/n)).toArray();
    for(let i=0;i<n;i++){
      const a0=ring(start,radius,i),a1=ring(start,radius,i+1),b0=ring(end,r2,i),b1=ring(end,r2,i+1);
      this.quad(a0,a1,b1,b0,color);this.face(b,b0,b1,color);this.face(a,a1,a0,color);
    }
  }
  mount(parent,name){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,metalness:.29,roughness:.40}));
    m.name=name;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
}

function at(rows,x,i){
  const hi=rows.findIndex(row=>row[0]>=x);
  if(hi<0)return rows.at(-1)[i];if(!hi)return rows[0][i];
  const lo=rows[hi-1],h=rows[hi];return THREE.MathUtils.lerp(lo[i],h[i],(x-lo[0])/(h[0]-lo[0]));
}
function flank(profile,s,x,y,d){
  return [x,y,s*(at(profile.stations,x,1)+.009+d)];
}
function oval(cx,cy,rx,ry,n=20){return Array.from({length:n},(_,i)=>[cx+rx*Math.cos(i*TAU/n),cy+ry*Math.sin(i*TAU/n)]);}
function sparkle(cx,cy,r,ratio=.27){return Array.from({length:8},(_,i)=>[cx+Math.cos(i*Math.PI/4)*r*(i%2?ratio:1),cy+Math.sin(i*Math.PI/4)*r*(i%2?ratio:1)]);}
function strip(batch,path,a,b,tone){for(let i=0;i<path.length-1;i++)batch.quad(a(...path[i]),a(...path[i+1]),b(...path[i+1]),b(...path[i]),tone);}
function editionPlate(st){
  const c=document.createElement("canvas");c.width=256;c.height=96;const ctx=c.getContext("2d");
  ctx.fillStyle=st.plateBg;ctx.fillRect(0,0,256,96);ctx.strokeStyle=st.trim;ctx.lineWidth=3;ctx.strokeRect(5,5,246,86);
  ctx.fillStyle=st.trim;ctx.textAlign="center";ctx.font="bold 14px sans-serif";ctx.fillText("V I C E    K E Y",128,24);
  ctx.fillStyle="#fff5df";ctx.font="bold 55px monospace";ctx.fillText(st.plate,128,77);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function lacquer(ctx,edition,panel){
  // Long, aligned coachlines across the upper panels, with a small asymmetry on
  // the tourer. Side emblems below are real relief, not baked into this atlas.
  if(panel.name==="side")return;
  if(edition==="redWedgeSuper"){
    for(const u of [36,64]){ctx.fillStyle="#cea872";ctx.fillRect(u-.7,0,1.4,50);ctx.fillStyle="#632437";ctx.fillRect(u+1,0,.76,50);}
    if(panel.name==="roof"){ctx.fillStyle="#811426";ctx.fillRect(38,0,24,50);}
  }else{
    // Hood UVs are inverted in the donor; keep the ribbon on the same
    // physical side when it crosses the roof.
    const u=panel.name==="hood"?64:36;
    ctx.fillStyle="#244a6a";ctx.fillRect(u-5,0,10,50);
    ctx.fillStyle="#eafcff";ctx.fillRect(u-5,0,1,50);ctx.fillStyle="#4cafd0";ctx.fillRect(u+3.5,0,1.6,50);
    ctx.fillStyle="#f8ffff";ctx.fillRect(u+6.7,0,.8,50);
  }
}

function noel(profile,batch){
  // Profile-registered clasps for the two swept blades. The donor flattens
  // rigid geometry into material batches; never depend on child mesh names.
  const {lerp}=THREE.MathUtils;
  const ax=lerp(profile.stations[0][0],profile.cab[0][0],.37),half=at(profile.stations,ax,1)*1.016;
  const center=at(profile.stations,ax,3),edge=at(profile.stations,ax,2);
  const flare=profile.flare*Math.max(...profile.axles.map(([x])=>Math.exp(-Math.pow((ax-x)/.45,2))));
  const crest=Math.max(edge+.015,lerp(center,edge,.66)+.033)+flare;
  const bladeY=lerp(center+.006,lerp(center,crest,.68),(.52-.43)/(.68-.43))+.234;
  for(const s of [-1,1]){
    const rot=new THREE.Euler(0,s*.288,-.094);
    const cap=(x,z,d)=>new THREE.Vector3(x,.0196+d,s*(half*.549+z)).applyEuler(rot).add(new THREE.Vector3(ax+.025,bladeY,s*half*.503)).toArray();
    batch.relief([[-.119,-.084],[.119,-.084],[.119,0],[-.119,0]],cap,C.oxblood,C.brass,.0025);
    for(const z of [-.083,-.015])batch.relief([[-.119,z],[.119,z],[.119,z+.009],[-.119,z+.009]],(x,v,d)=>cap(x,v,.003+d),C.champagne,C.brass,.002);
  }
  for(const s of [-1,1]){
    const side=(x,y,d)=>flank(profile,s,x,y,d);
    // Tapered red enamel sill with champagne folded edge. The rear rises into
    // the wedge's native triangular intake; neither stripe crosses an arch.
    const rail=[[-.70,.296],[-.61,.337],[-.43,.339],[-.18,.298],[.36,.265],[.68,.295],[.62,.235],[.19,.228],[-.49,.257]];
    batch.relief(rail,side,C.oxblood,C.brass,.023);
    strip(batch,[[-.695,.298],[-.61,.337],[-.43,.339],[-.18,.298],[.36,.265],[.67,.295]],
      (x,y)=>side(x,y,.025),(x,y)=>side(x,y-.012,.026),C.champagne);
    for(let i=0;i<3;i++){const x=-.60+i*.105;batch.relief([[x,.306],[x+.037,.313],[x+.089,.276],[x+.049,.271]],
      (u,v,d)=>side(u,v,.024+d),C.brass,C.oxblood,.008);}
    // Guilloché door pins: two overlapping diamond leaves with a garnet cabochon.
    const mx=.34,my=.442;
    batch.relief([[mx-.147,my],[mx-.061,my+.058],[mx+.013,my],[mx-.054,my-.026]],side,C.champagne,C.brass,.009);
    batch.relief([[mx-.006,my],[mx+.045,my+.046],[mx+.123,my+.02],[mx+.068,my-.018]],
      (x,y,d)=>side(x,y,.011+d),C.ivory,C.brass,.01);
    // A pair of dark, inset-looking veins makes the badge legible as two
    // holly leaves at thumbnail size instead of a pair of gold dots.
    batch.relief([[mx-.120,my],[mx-.062,my+.027],[mx-.016,my],[mx-.067,my+.011]],(x,y,d)=>side(x,y,.010+d),C.brass,C.brass,.002);
    batch.relief([[mx+.018,my+.008],[mx+.059,my+.029],[mx+.099,my+.021],[mx+.057,my+.020]],(x,y,d)=>side(x,y,.022+d),C.brass,C.brass,.002);
    batch.relief(oval(mx,my,.025,.021,10),(x,y,d)=>side(x,y,.022+d),C.rouge,C.brass,.013);
    // Champagne caps along the intake fins pick up silhouettes at dusk.
    for(let j=0;j<5;j++){let x=-1.103+j*.096;
      batch.rod([x-.025,.748,s*.754],[x,.797,s*.754],.006,C.champagne,5);}
  }
  // Hand-finished bonnet jewel. Its base sits directly on the wedge nose,
  // forward of the cowl and between the retractable lamps.
  const top=(x,z,d)=>[x,at(profile.stations,x,3)+.012+d,z];
  const cx=1.516;
  batch.relief([[cx-.105,0],[cx-.007,-.061],[cx+.096,0],[cx-.007,.061]],top,C.brass,C.oxblood,.012);
  batch.relief(sparkle(cx,0,.064,.29),(x,z,d)=>top(x,z,d+.014),C.ivory,C.brass,.009);
  // Low split champagne blades skim the factory wedge valance. Only the
  // lip tips fold up: recognizable new geometry without a full racing kit.
  for(const s of [-1,1]){
    const p=(x,z,d)=>[x,.113+d,s*z];
    batch.relief([[1.56,.34],[1.77,.24],[1.786,.47],[1.68,.672],[1.52,.699],[1.54,.647]],p,C.brass,C.oxblood,.022);
    batch.relief([[1.548,.657],[1.686,.638],[1.673,.671],[1.526,.697]],(x,z,d)=>[x,.134+d+(z-.65)*.40,s*z],C.champagne,C.brass,.011);
  }
}
function arctic(p,batch){
  for(const s of [-1,1]){
    const side=(x,y,d)=>flank(p,s,x,y,d);
    // Geometric ice shelf with a serrated ridge. The leading "wind" shafts
    // converge near the front; physical relief casts a clean, fine edge.
    batch.relief([[-.75,.287],[-.618,.442],[-.435,.449],[-.32,.543],[-.13,.49],[.11,.562],[.26,.522],[.675,.562],[.432,.424],[.254,.419],[.01,.337],[-.44,.273]],side,C.navy,C.petrol,.012);
    batch.relief([[-.60,.329],[-.42,.406],[-.34,.40],[-.12,.478],[.03,.443],[.27,.495],[.53,.518],[.29,.444],[.19,.451],[-.01,.390],[-.12,.402],[-.34,.327]],(x,y,d)=>side(x,y,.014+d),C.blue,C.cobalt,.003);
    batch.relief([[-.25,.319],[-.068,.382],[.045,.367],[.256,.429],[.45,.442],[.252,.39],[.112,.384],[-.038,.337]],(x,y,d)=>side(x,y,.018+d),C.frost,C.ice,.003);
    // Flushed-in geometric snowflake on a cobalt hex racing roundel. Each
    // bar has two forked tips, not a generic round white spot.
    const cx=-.28,cy=.473,R=.134;
    const stamp=(x,y,d)=>side(x,y,.025+d);
    batch.relief(oval(cx,cy,R,R,6),stamp,C.cobalt,C.silver,.006);
    batch.relief(oval(cx,cy,R*.885,R*.885,6),(x,y,d)=>stamp(x,y,.007+d),C.navy,C.cobalt,.003);
    const radius=.091, line=(a,b,r)=>batch.rod(stamp(...a,.018),stamp(...b,.018),r,C.frost,4);
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3,co=Math.cos(a),si=Math.sin(a),atR=l=>[cx+co*l,cy+si*l];
      line(atR(0),atR(radius),.0067);
      for(const k of [-1,1])line(atR(.052),[cx+co*.074-si*k*.018,cy+si*.074+co*k*.018],.0058);
    }
    // Bevelled ice skates on the sills (new extrusion). The vertical
    // strike plate and blue runner can be seen even in a low overview.
    batch.relief([[-.731,.184],[-.679,.237],[-.47,.217],[.482,.214],[.70,.251],[.756,.209],[.676,.167],[-.53,.156]],(x,y,d)=>side(x,y,.006+d),C.navy,C.petrol,.048);
    strip(batch,[[-.67,.208],[-.47,.190],[.48,.190],[.681,.221]],(x,y)=>side(x,y,.056),(x,y)=>side(x,y-.012,.056),C.ice);
  }
  // A removable rally bar with four individually housed projector lamps.
  // These aren't point lights. They read lit by faceted pale lenses.
  batch.rod([1.843,.333,-.394],[1.843,.333,.394],.021,C.navy,8);
  for(const s of [-1,1]){
    batch.rod([1.80,.28,s*.32],[1.842,.33,s*.32],.014,C.silver,6);
    for(const [z,r] of [[.11,.074],[.281,.062]]){
      const y=.365+(r-.06)*.46;
      batch.rod([1.801,y,s*z],[1.862,y,s*z],r,C.navy,12);
      batch.rod([1.862,y,s*z],[1.879,y,s*z],r*1.015,C.silver,12,r*.91);
      batch.rod([1.879,y,s*z],[1.885,y,s*z],r*.78,C.ice,12,r*.70);
      batch.rod([1.885,y+.007,s*z],[1.89,y+.007,s*z],r*.44,C.frost,10);
      // Three etched bars cross each projector face to suggest a fluted
      // rally lens rather than a set of featureless pale discs.
      for(const k of [-1,0,1])batch.rod([1.892,y-r*.47,s*z+k*r*.30],[1.892,y+r*.47,s*z+k*r*.30],.0025,C.blue,3);
    }
  }
}
function wheelInlays(car,p,arctic){
  for(const wheel of car.wheels){
    const s=Math.sign(wheel.position.z),r=p.axles[wheel.position.x<0?0:1][1]*p.wheelFace;
    const batch=new Coachwork();
    const face=(x,y,h)=>[x,y,s*(.137+h)];
    // Sculpted aero inserts for Noël, a six-lobed center lock on Arctic.
    const n=arctic?6:5;
    if(!arctic)for(let i=0;i<n;i++){
      const a=TAU*i/n+.16;
      const xy=(rad,angle)=>[r*rad*Math.cos(a+angle),r*rad*Math.sin(a+angle)];
      batch.relief([xy(.31,-.14),xy(.83,-.17),xy(.82,.12),xy(.38,.29)],face,C.champagne,C.brass,.005);
    }
    batch.relief(oval(0,0,r*.27,r*.27,n), (x,y,h)=>face(x,y,.014+h),arctic?C.cobalt:C.oxblood,arctic?C.ice:C.brass,.008);
    batch.relief(sparkle(0,0,r*.17,.33),(x,y,h)=>face(x,y,.023+h),arctic?C.frost:C.champagne,arctic?C.ice:C.brass,.004);
    batch.mount(wheel,arctic?"Ice-blue center lock":"Champagne turbine inlay");
  }
}
export function buildHolidayExotic(id){
  const st=Object.hasOwn(styles,id)?styles[id]:null;if(!st)return null;
  const winter=st.model==="r34Skyline",p=PROFILES[st.model];
  const setup={number:"26",options:{accent:"stock",brakes:"sport",camber:"stock",diameter:"stock",hood:"stock",kit:"stock",rim:winter?"mesh":"disc",tires:"stock",vinyl:"stock",wing:"stock"}};
  const car=buildShowCar(st.model,setup,st,(ctx,_vinyl,_accent,_number,panel)=>lacquer(ctx,st.model,panel),editionPlate(st));
  const batch=new Coachwork();
  if(winter)arctic(p,batch);else noel(p,batch);
  batch.mount(car.bodyGroup,st.name+" · coachwork");
  wheelInlays(car,p,winter);
  car.group.name=st.name;car.group.userData.editionId=id;car.lights(true);
  return car;
}
