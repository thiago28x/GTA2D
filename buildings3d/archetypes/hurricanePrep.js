import * as THREE from "three";
import { HURRICANE_PREP } from "../../shared/hurricane-prep.js";
import { createGableRoof, createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const matte = color => new THREE.MeshLambertMaterial({color,flatShading:true});
const ink = color => new THREE.MeshBasicMaterial({color,toneMapped:false});

export function buildHurricanePrep() {
  const {lotWidth:w,lotDepth:d,facade:[bx,bz,bw,bd],waterStack,table,chairs}=HURRICANE_PREP;
  const g=new THREE.Group();
  g.userData.supportSize=[w,d,0,0];
  g.userData.fitFoundation=true;
  const concrete=matte("#afaaa1"),stain=matte("#8f9893"),crack=matte("#8d9088"),
    stucco=matte("#c7ca9d"),lime=matte("#8f9b7f"),trim=matte("#f1e7cc"),
    slate=matte("#586862"),tar=matte("#455a54"),copper=matte("#b87052"),
    ply=matte("#b78b58"),thinPly=matte("#c89c63"),grain=matte("#946c45"),
    dark=matte("#514738"),card=matte("#b29b70"),silver=matte("#7d857a"),
    plastic=matte("#e6dfc8"),plasticDark=matte("#b1ac96"),tape=matte("#ddd1a4"),
    aqua=matte("#75c6d3"),aquaShade=matte("#579fb0"),cap=matte("#275e98"),
    wrap=matte("#9ee2dc"),waterLabel=matte("#dcebd1"),rope=matte("#e8a642"),
    ropeShadow=matte("#ba7136");
  function add(mesh,x,y,z,name="",parent=g) {
    mesh.position.set(x,y,z); mesh.name=name; mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);return mesh;
  }
  const box=(x,y,z,a,b,c,m,n,p)=>add(createWorldBox(a,b,c,m),x,y,z,n,p);
  const cyl=(x,y,z,r1,r2,h,m,n,p,segments=7)=>add(new THREE.Mesh(
    new THREE.CylinderGeometry(r1,r2,h,segments),m),x,y,z,n,p);
  function sign(text,x,y,z,sw,sh,bg,color,parent=g) {
    const s=createSignPanel(text,sw,sh,{bgColor:bg,textColor:color,depth:.029,compact:true});
    return add(s,x,y,z,text,parent);
  }
  function cord(points,m,r=.027,parent=g) {
    const path=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)),false,"centripetal");
    return add(new THREE.Mesh(new THREE.TubeGeometry(path,Math.max(8,points.length*3),r,4,false),m),
      0,0,0,"Tied hurricane rope",parent);
  }
  const pad=add(createGroundPad(w,.074,d,concrete,.65),0,-.027,0,"Flush porch slab");
  pad.userData.keepPad=true;
  const lawn=matte("#8c9d67");
  box(-4.60,.007,1.84,.37,.029,2.61,lawn,"Strip of unkempt lawn").castShadow=false;
  box(4.59,.007,1.25,.37,.024,3.44,lawn,"Strip of unkempt lawn").castShadow=false;
  for(const x of [-3.08,-1.05,1.02,3.09]) box(x,.013,1.21,.024,.004,4.21,crack,"Concrete seam").castShadow=false;
  box(0,.015,2.82,8.98,.004,.022,crack,"Concrete seam").castShadow=false;
  box(-2.7,.013,.02,2.71,.003,1.73,stain,"Mottled old porch finish").castShadow=false;
  box(.03,.017,2.98,1.26,.003,.35,matte("#c1b298"),"Walkway strip").castShadow=false;

  const f=bz+bd/2;
  box(bx,1.35,bz,bw,2.70,bd,stucco,"One-storey Florida porch wall");
  box(bx,.17,f+.018,bw,.27,.085,lime,"Weathered stucco plinth");
  box(bx,.30,f+.035,bw,.035,.065,trim,"Painted stucco cap");
  const roof=createGableRoof({width:bw,depth:bd,ridgeHeight:.58,overhangX:.16,overhangZ:.28,
    thickness:.12,roofMaterial:slate,trimMaterial:tar,gableWallMaterial:stucco});
  add(roof,bx,2.71,bz,"Low Florida roof");
  const porch=box(-.12,2.48,-.67,8.62,.11,.95,tar,"Shallow shaded porch");porch.rotation.x=.080;
  box(-.12,2.41,-.18,8.63,.14,.072,trim,"Porch fascia");
  box(-.12,2.29,-.145,8.60,.095,.07,copper,"Gutter");
  box(4.06,1.25,-.149,.072,2.12,.074,copper,"Gutter downspout");
  box(4.05,.16,-.10,.075,.091,.22,copper);

  const doorX=-.02;
  box(doorX,1.015,f+.034,1.28,2.03,.08,trim,"Front door trim");
  box(doorX,.993,f+.083,1.04,1.91,.037,matte("#657b70"),"Front door");
  box(doorX,1.392,f+.109,.81,.55,.02,matte("#405e5b"),"Front door glass");
  box(doorX,.617,f+.113,.81,.493,.026,lime);
  box(doorX+.43,.935,f+.127,.072,.045,.055,silver,"Door handle");
  box(doorX,.028,f+.145,1.33,.037,.21,silver,"Flush threshold");
  box(doorX,.042,f+.380,.97,.009,.35,matte("#55605a"),"Door mat").castShadow=false;
  sign("30",.012,2.160,f+.079,.47,.17,"#486662","#fff3d0");

  // Hand-cut plywood sheets, visible battens, screw heads and scribbled marks.
  for(const [x,h,lean] of [[-2.36,1.48,-.042],[2.43,1.51,.039]]) {
    box(x,1.448,f+.031,2.43,1.66,.082,trim,"Original window frame");
    const board=new THREE.Group();add(board,x,1.436,f+.123,"Plywood storm shutter");board.rotation.z=lean;
    box(0,0,0,2.25,h,.105,ply,"Plywood panel",board);
    box(.568,0,.058,1.108,h-.026,.013,thinPly,"Second sheet",board);
    box(.019,0,.073,.024,h,.016,grain,"Plywood seam",board);
    for(const [i,dx] of [-.97,-.80,-.55,-.29,.27,.47,.75,.97].entries()) {
      const streak=box(dx,-.037+(i%3)*.087,.071,.013,h*.78,.008,i%3===0?grain:ply,"Woodgrain",board);streak.rotation.z=(i%2?-.022:.015);
    }
    for(const y of [-.56,.56]) {
      box(0,y,.106,2.36,.115,.075,grain,"Shutter batten",board);
      for(const dx of [-1.015,-.425,.425,1.015])box(dx,y,.151,.04,.041,.011,silver,"Screw head",board);
    }
    for(const s of [-1,1]){
      const stroke=box(x<0?-.43:.68,-.19,.082,.073,.33,.009,ink("#794e41"),"Plywood scrawl",board);
      stroke.rotation.z=s*.70;
    }
    sign(x<0?"STORM READY":"PROBABLY",0,.080,.105,1.91,.36,"#c99c67","#231b16",board);
  }

  // Bottled-water mountain: stacked wrapped cases, exposed caps, and a
  // partially opened box on the porch side. No visitor inventory.
  const [wx,wz]=waterStack;
  function bottle(x,y,z,scale=1,index=0) {
    const m=index%4===0?aquaShade:aqua;
    cyl(x,y+.17*scale,z,.105*scale,.116*scale,.29*scale,m,"Water bottle");
    cyl(x,y+.218*scale,z,.109*scale,.113*scale,.083*scale,waterLabel,"Bottle paper label");
    cyl(x,y+.342*scale,z,.048*scale,.105*scale,.062*scale,m,"Bottle shoulder");
    cyl(x,y+.390*scale,z,.048*scale,.048*scale,.044*scale,cap,"Blue bottle cap");
  }
  function pack(x,y,z,a,b,opened=false) {
    box(x,y+.053,z,a,.09,b,card,"Water case tray");
    box(x,y+.116,z+b/2,.96*a,.21,.036,opened?card:wrap,"Water packaging lip");
    box(x,y+.121,z-b/2,.966*a,.211,.036,opened?card:wrap);
    for(const dx of [-a/2,a/2])box(x+dx,y+.145,z,.036,.26,b,opened?card:wrap);
    if(!opened){
      box(x,y+.269,z,a-.022,.103,b-.025,aquaShade,"Wrapped water case");
      sign("WATER",x,y+.153,z+b/2+.022,a*.58,.125,"#529eac","#f0f6d9");
      for(const dx of [-.34,.34])box(x+dx*a,y+.275,z,.036,.103,b,waterLabel,"Shrink wrap stripe");
    }else{
      for(let j=0;j<2;j++)for(let i=0;i<4;i++)bottle(x+(i-1.5)*a*.21,y+.087,z+(j-.5)*b*.49,.82,i+j);
    }
  }
  box(wx,.043,wz,2.25,.07,1.29,dark,"Water stockpile pallet");
  for(const x of [wx-.84,wx,wx+.84])box(x,.073,wz,.12,.035,1.29,grain,"Pallet plank ends");
  pack(wx-.55,.086,wz-.06,1.03,1.125);
  pack(wx+.56,.086,wz-.05,1.04,1.12);
  pack(wx-.57,.414,wz-.08,1.02,1.02);
  pack(wx+.55,.413,wz+.015,1.00,.98,true);
  pack(wx-.61,.739,wz-.15,.986,.96);
  pack(wx-.53,1.063,wz-.13,.97,.81,true);
  for(const [dx,dz,i] of [[.10,.53,2],[.36,.57,3],[-.06,.54,4]])bottle(wx+dx,.014,wz+dz,.75,i);
  const packingSlip=box(wx-.94,.286,wz+.511,.28,.117,.009,tape,"Handwritten packing slip");packingSlip.rotation.z=.13;

  // Two lightweight plastic lawn chairs lashed to the same wobbly table.
  const [tx,tz,tw,td]=table;
  box(tx,.830,tz,tw,.076,td,plastic,"Plastic patio table");
  box(tx,.790,tz,tw-.078,.062,td-.071,plasticDark,"Table apron");
  const tableFeet=[];
  for(const i of [-1,1])for(const j of [-1,1]){
    const a=tx+i*(tw/2-.154), b=tz+j*(td/2-.133);
    const leg=box(a,.413,b,.099,.764,.098,plastic,"Patio table leg");leg.rotation.z=-i*.065;leg.rotation.x=j*.07;
    tableFeet.push([a,.177,b]);
  }
  box(tx-.36,.881,tz-.14,.275,.036,.184,matte("#b76250"),"Emergency clipboard");
  box(tx-.36,.904,tz-.14,.228,.011,.152,trim);
  cyl(tx+.41,.915,tz+.17,.075,.08,.14,ropeShadow,"Spare cord coil");

  function chair([x,z,ww,dd,rot],ix) {
    const frame=new THREE.Group();add(frame,x,0,z,"Lawn chair #"+(ix+1));frame.rotation.y=rot;
    const c=ix===0?plastic:matte("#cbd7b0");
    const b=(x,y,z,w,h,d,m,n)=>box(x,y,z,w,h,d,m,n,frame);
    b(0,.462,.018,.53,.080,.53,c,"Molded plastic seat");
    for(const dx of [-.217,.217])for(const dz of [-.213,.213]){
      const leg=b(dx,.245,dz,.071,.421,.083,c,"Chair leg"); leg.rotation.z=dx>0?-.15:.15;leg.rotation.x=dz>0?.11:-.11;
    }
    for(const dx of [-.258,.258]){
      const side=b(dx,.729,-.241,.064,.55,.068,c,"Chair back side");side.rotation.x=-.19;
      b(dx,.635,.062,.095,.041,.414,c,"Chair arm");
      b(dx,.544,.233,.059,.21,.064,c,"Chair arm support");
    }
    const bar=b(0,.966,-.293,.535,.079,.071,c,"Chair back top");bar.rotation.x=-.19;
    for(const dx of [-.15,-.05,.05,.15]){
      const slat=b(dx,.734,-.242,.065,.432,.041,c,"Chair back slat");slat.rotation.x=-.19;
    }
    frame.updateMatrixWorld(true);
    return frame.localToWorld(new THREE.Vector3(ix===0?.242:-.243,.177,ix===0?-.22:.20));
  }
  for(const [i,info] of chairs.entries()){
    const end=chair(info,i);
    const [x,y,z]=tableFeet[i===0?1:2];
    cord([[x,y,z],[x+.065,y+.015,z+.018],[x+.047,y-.029,z-.062],[x-.032,y-.044,z-.045],
      [x-.044,y-.070,z+.048],[(x+end.x)/2,.093,(z+end.z)/2],[end.x,end.y,end.z],
      [end.x+.07,end.y+.018,end.z-.012],[end.x+.03,end.y+.047,end.z+.063],
      [end.x-.046,end.y+.052,end.z+.031],[end.x-.039,end.y+.018,end.z-.031],
      [end.x+.015,end.y+.015,end.z],[end.x+.115,.084,end.z+.083]],i===0?rope:ropeShadow);
  }
  return g;
}
