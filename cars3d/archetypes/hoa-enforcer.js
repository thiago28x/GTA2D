import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const HOA_ENFORCER = Object.freeze({
  id: "hoaEnforcer", name: "HOA Enforcer", label: "HOA Enforcer",
  length: 2.38, width: 1.27, height: 1.80, color: "#d8bd89",
});

const FONT = {
  H: ["101","101","111","101","101"], O:["111","101","101","101","111"],
  A:["010","101","111","101","101"], "0":["111","101","101","101","111"],
  "1":["010","110","010","010","111"], "-":["000","000","111","000","000"],
};

export function buildHoaEnforcer(body, ctx, carWheels) {
  const paint = ctx.color ?? HOA_ENFORCER.color;
  const hood = shadeHex(paint, .12), shadow = shadeHex(paint,-.15);
  const trim="#524c40", coal="#302f2b", bone="#efe2ba", piping="#aa8458", cloth="#b59b73";
  const green="#365653", warmWhite="#fff1bd", orange="#e99523", lightAmber="#ffe296";
  const batch = new Map();
  function add(c,g) {
    const data=g.index?g.toNonIndexed():g;
    if(!batch.has(c))batch.set(c,{p:[],n:[]});
    const {p,n}=batch.get(c);
    p.push(...data.attributes.position.array);n.push(...data.attributes.normal.array);
    if(data!==g)data.dispose();
    g.dispose();
  }
  function box(c,w,h,d,x,y,z,rz=0) {
    const g=new THREE.BoxGeometry(w,h,d);g.rotateZ(rz);g.translate(x,y,z);add(c,g);
  }
  function pixel(c,w,h,x,y,z,{face="front",side=1,tilt=0}={}) {
    const g=new THREE.PlaneGeometry(w,h);
    if(face==="front")g.rotateY(Math.PI/2);
    else if(face==="back")g.rotateY(-Math.PI/2);
    else if(side<0)g.rotateY(Math.PI);
    if(tilt)g.rotateZ(tilt);
    g.translate(x,y,z);add(c,g);
  }
  function cyl(c,a,b,h,x,y,z,segments=9,axis="y") {
    const g=new THREE.CylinderGeometry(a,b,h,segments);
    if(axis==="x")g.rotateZ(Math.PI/2);
    g.translate(x,y,z);add(c,g);
  }
  function tube(c,a,b,r=.022) {
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b), delta=end.clone().sub(start);
    const g=new THREE.CylinderGeometry(r,r,delta.length(),6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
    g.translate(...start.add(end).multiplyScalar(.5));add(c,g);
  }
  function shape(c,outline,d) {
    const s=new THREE.Shape();s.moveTo(...outline[0]);
    for(const pt of outline.slice(1))s.lineTo(...pt);s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});g.translate(0,0,-d/2);add(c,g);
  }
  // The independent cowl, flat step-through footwell, and rounded rear pods still
  // read as a golf cart in silhouette. Wheel openings are empty, not painted.
  shape(paint,[[.315,.293],[.32,.71],[.59,.736],[.901,.667],[1.046,.556],[1.056,.365],
    [.946,.334],[.92,.409],[.838,.464],[.723,.487],[.612,.461],[.534,.406],[.499,.30]],1.078);
  shape(paint,[[-1.061,.324],[-1.089,.554],[-.996,.662],[-.456,.662],[-.334,.548],[-.348,.306],
    [-.477,.304],[-.512,.418],[-.597,.477],[-.723,.492],[-.842,.455],[-.928,.369],[-.935,.317]],1.107);
  shape(hood,[[.318,.697],[.594,.744],[.906,.679],[.982,.623],[.652,.658],[.326,.657]],1.041);
  box(shadow,.962,.103,.949,-.099,.341,0);
  box(coal,.91,.027,1.067,-.076,.393,0);
  for(const z of [-.436,-.29,.29,.436])box(trim,.638,.009,.018,-.031,.411,z);
  box(trim,.24,.139,.966,.335,.681,0);
  box(coal,.128,.037,.237,.293,.760,.183);
  box("#849086",.097,.014,.157,.285,.781,.184);
  box("#e64b2e",.023,.012,.024,.269,.794,.244);
  tube(coal,[.287,.707,.24],[.098,.907,.24],.021);
  const steering=new THREE.TorusGeometry(.112,.015,5,11);
  steering.rotateY(.55);steering.rotateX(.22);steering.translate(.084,.927,.24);add(coal,steering);
  tube(trim,[.066,.85,.24],[.103,1.005,.24],.013);

  // Low canopy, tubular frame and back-to-back cream upholstery with stitched ridges.
  for(const s of [-1,1]) {
    tube(trim,[.424,.655,s*.49],[.317,1.528,s*.499],.026);
    tube(trim,[-.750,.591,s*.512],[-.78,1.519,s*.51],.025);
    tube("#9e8b69",[-.77,.951,s*.522],[-.383,.898,s*.522],.022);
    tube("#9e8b69",[-.385,.898,s*.522],[-.385,.778,s*.522],.016);
    box(shadow,.328,.033,.029,.821,.364,s*.539);
  }
  shape(bone,[[-.95,1.516],[-.896,1.589],[.394,1.591],[.487,1.536],[.443,1.496],[-.921,1.493]],1.157);
  box(cloth,1.385,.035,1.088,-.218,1.489,0);
  box(piping,1.17,.008,.041,-.237,1.596,-.46);
  box(piping,1.17,.008,.041,-.237,1.596,.46);
  box(bone,.47,.105,1.007,-.470,.670,0);
  box(cloth,.355,.026,.945,-.463,.73,0);
  box(bone,.089,.331,1.012,-.688,.865,0,.20);
  for(const z of [-.29,0,.29]) {
    box(piping,.318,.009,.012,-.461,.748,z);
    box(piping,.012,.247,.010,-.630,.852,z,.20);
  }
  box(cloth,.118,.045,1.012,-.714,1.027,0);
  tube(trim,[-.84,1.095,-.505],[-.84,1.095,.505],.022);

  // Roof strobe (constant amber styling, no actual lighting), micro push bar, lights.
  box(coal,.202,.029,.182,-.099,1.604,0);
  cyl(piping,.091,.099,.030,-.10,1.629,0);
  cyl(orange,.069,.084,.087,-.10,1.688,0);
  cyl(lightAmber,.052,.07,.042,-.10,1.745,0);
  for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    const x=-.10+.073*Math.cos(a),z=.073*Math.sin(a);
    tube(lightAmber,[x,1.668,z],[x,1.714,z],.006);
  }
  box(coal,.139,.065,1.02,1.007,.332,0);
  box(piping,.028,.028,.89,1.081,.338,0);
  for(const z of [-.204,.204]){
    tube(trim,[1.06,.348,z],[1.153,.39,z],.027);
    tube(coal,[1.153,.39,z],[1.143,.524,z],.024);
  }
  tube(coal,[1.143,.517,-.204],[1.143,.517,.204],.025);
  tube(trim,[1.161,.452,-.204],[1.161,.452,.204],.016);
  box(piping,.013,.026,.029,1.178,.451,0);
  for(const s of [-1,1]) {
    box(coal,.076,.114,.233,1.029,.522,.374*s);
    box(warmWhite,.022,.067,.156,1.077,.537,.366*s);
    box(orange,.023,.041,.045,1.078,.513,.450*s);
    box(coal,.034,.078,.147,-1.072,.433,.437*s);
    box("#b44b34",.013,.05,.112,-1.095,.435,.437*s);
  }
  box("#ddd9b5",.018,.083,.237,-1.095,.39,0);
  box(green,.017,.021,.145,-1.105,.391,0);

  // Front department badge, with actual low-poly bitmap letterforms.
  box(green,.025,.115,.325,1.047,.584,0);
  box(bone,.013,.089,.292,1.063,.584,0);
  function frontText(str,px,y) {
    for(let i=0;i<str.length;i++) {
      const glyph=FONT[str[i]];
      for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyph[row][col]==="1")
        pixel(green,px*.89,px*.89,1.073,y+(2-row)*px,(i*4+col-(str.length*4-2)/2)*px);
    }
  }
  frontText("HOA",.013,.584);
  for(const s of [-1,1]) {
    box(green,.337,.092,.013,-.617,.577,s*.554);
    box(piping,.337,.010,.018,-.617,.531,s*.558);
    for(let i=0;i<3;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)
      if(FONT["HOA"[i]][row][col]==="1")
        pixel(bone,.011,.011,-.617+s*(i*4+col-5)*.016,.579+(2-row)*.013,s*.565,{face:"side",side:s});
  }

  // Rack behind bench, three oversized wooden clipboards and a slotted pen cubby.
  box(trim,.204,.089,.968,-.958,.722,0);
  box(cloth,.212,.038,.895,-.961,.777,0);
  tube(trim,[-1.067,.808,-.477],[-1.067,.808,.477],.018);
  for(const s of [-1,1]) {
    tube(trim,[-1.037,.742,s*.478],[-1.032,.864,s*.478],.018);
    tube(trim,[-1.032,.862,s*.478],[-.805,.862,s*.478],.015);
  }
  for(const [j,z] of [-.294,-.001,.285].entries()){
    const ang=(j-1)*.13-.20;
    const x=-.995+(j%2)*.051,y=.942+(j%2)*.039;
    const paper=["#fff0cb","#e7d4a6","#fff5da"][j];
    box("#925f3d",.027,.29,.204,x,y,z,ang);
    box(paper,.011,.227,.169,x-.019,y-.007,z,ang);
    box("#6c7467",.015,.038,.085,x+.011,y+.119,z,ang);
    for(let i=0;i<3;i++) {
      pixel("#7c6b4a",.098,.007,x-.021+i*.007,y+.047-i*.035,z+.014,{face:"back",tilt:ang});
      pixel("#a97c44",.01,.011,x-.022+i*.007,y+.047-i*.035,z-.058,{face:"back",tilt:ang});
    }
  }
  box(green,.132,.12,.12,-.853,.856,.422);
  tube(orange,[-.861,.862,.428],[-.85,1.013,.454],.008);

  for(const [c,{p,n}] of batch) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    geometry.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
    const mesh=new THREE.Mesh(geometry,createPixelMaterial(c));
    mesh.castShadow=mesh.receiveShadow=true;body.add(mesh);
  }
  // Frame and lightly tinted, non-occluding windshield; sides remain open.
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(.944,.819),
    new THREE.MeshLambertMaterial({color:"#809b98",transparent:true,opacity:.27,side:THREE.DoubleSide,depthWrite:false}));
  glass.rotation.set(0,Math.PI*.5,-.13);
  glass.position.set(.364,1.116,0);body.add(glass);
  const screenFoot=new THREE.Mesh(new THREE.BoxGeometry(.028,.026,.984),createPixelMaterial(trim));
  screenFoot.position.set(.415,.718,0);body.add(screenFoot);
  carWheels(body,ctx.wheels,ctx.textures,{frontX:.724,rearX:-.718,z:.534,r:.220,width:.177,rim:"#d3ba8b"});
}
