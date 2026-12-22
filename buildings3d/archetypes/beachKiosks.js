import * as THREE from "three";

function kiosk(recipe, textures) {
  const root = new THREE.Group();
  const { width, depth } = recipe.beachKiosk;
  root.userData.supportSize = [width, depth, 0, 0];
  const mats = new Map();
  const mat = (color, glow = 0) => {
    const key = color + "/" + glow;
    if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({
      color, flatShading: true, emissive: glow ? color : 0, emissiveIntensity: glow,
    }));
    return mats.get(key);
  };
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = root, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, typeof material === "string" ? mat(material) : material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  const box = (w,h,d,x,y,z,color,parent) => put(new THREE.BoxGeometry(w,h,d),color,x,y,z,parent);
  const cyl = (rt,rb,h,n,x,y,z,color,parent) =>
    put(new THREE.CylinderGeometry(rt,rb,h,n),color,x,y,z,parent);
  const ball = (rx,ry,rz,x,y,z,color,parent) => {
    const mesh = put(new THREE.SphereGeometry(1,12,7),color,x,y,z,parent);
    mesh.scale.set(rx,ry,rz);
    return mesh;
  };
  const beam = (a,b,w,d,color,parent=root) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const axis = to.clone().sub(from);
    const mesh = box(w,axis.length(),d,0,0,0,color,parent);
    mesh.position.copy(from.addScaledVector(axis,.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    return mesh;
  };
  const poly = (points, depth, x,y,z, color, parent) => {
    const shape = new THREE.Shape(points.map(([u,v])=>new THREE.Vector2(u,v)));
    return put(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),color,x,y,z,parent);
  };
  const pad = (w,d,color) => box(w,.09,d,0,.044,0,color);
  const panel = (w,h,x,y,z,fill,parent) => {
    // Printed graphics are on a single low-poly board, not geometry per glyph.
    let material = mat("#ede2b3");
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = 384; c.height = Math.round(384*h/w);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.scale(c.width/384,c.height/(384*h/w));
        fill(ctx,384,384*h/w);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        textures.push(tex);
        material = new THREE.MeshLambertMaterial({map:tex,emissive:"#ffffff",emissiveMap:tex,emissiveIntensity:.27});
      }
    }
    return put(new THREE.PlaneGeometry(w,h),material,x,y,z,parent,false);
  };
  return { root,mat,put,box,cyl,ball,beam,poly,pad,panel };
}

function ink(ctx,text,x,y,maxWidth,size,color,weight=900) {
  ctx.fillStyle=color;
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font=weight+" "+size+"px 'Arial Black', sans-serif";
  ctx.fillText(text,x,y,maxWidth);
}

function skin(k, vertices, triangles, colors) {
  const geometry = new THREE.BufferGeometry();
  const coords=[], shades=[];
  for (const [a,b,c,shade] of triangles) {
    const color = new THREE.Color(colors[shade%colors.length]);
    for (const i of [a,b,c]) {
      coords.push(...vertices[i]);
      shades.push(color.r,color.g,color.b);
    }
  }
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(shades,3));
  geometry.computeVertexNormals();
  return k.put(geometry,new THREE.MeshLambertMaterial({
    vertexColors:true, flatShading:true, side:THREE.DoubleSide,
  }));
}

export function buildBadCoconut(recipe,textures=[]) {
  const k=kiosk(recipe,textures);
  const {root,box,cyl,ball,beam,poly,pad,panel,mat}=k;
  pad(3.32,2.79,"#b8a690");
  box(2.70,.032,2.21,-.15,.096,-.05,"#998778");
  const wood="#574034", counter="#a96142", cream="#e9ca98", shade="#302223";
  // Curved, faceted husk with a genuine missing band at the front for the hatch.
  const rings=[[.105,.78,.71,-.07],[.36,1.14,.94,-.07],[.96,1.28,1.03,-.03],
    [1.53,1.32,1.06,.02],[2.08,1.23,1.00,.064],[2.43,.91,.76,.095],[2.62,.49,.43,.16],[2.72,.09,.13,.18]];
  const sides=20, vertices=[], triangles=[];
  rings.forEach(([y,rx,rz,cx],j)=>{
    for(let i=0;i<sides;i++){
      const a=i*Math.PI*2/sides;
      const ripple=1+Math.sin(i*5.318+j*3.02)*.029;
      vertices.push([cx+Math.sin(a)*rx*ripple,y,Math.cos(a)*rz*ripple-.06]);
    }
  });
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<sides;i++){
    if((j===2||j===3) && (i<3||i>=sides-3)) continue;
    const a=j*sides+i,b=j*sides+(i+1)%sides,c=a+sides,d=b+sides;
    const f=(i*7+j*5+i*j*3)%7;
    triangles.push([a,b,d,f],[a,d,c,(f+1)%7]);
  }
  vertices.push([.18,2.72,-.06]);
  for(let i=0;i<sides;i++)triangles.push([140+i,140+(i+1)%sides,160,i%7]);
  skin(k,vertices,triangles,["#65412d","#704a32","#7e5638","#8a5c3b","#905e3e","#9c6a44","#785035"]);
  // Interior sits behind the torn shell, bounded by pale jagged flesh and neon.
  box(1.94,1.16,.07,0,1.53,.26,shade);
  box(.12,1.13,.44,-.98,1.53,.47,wood);
  box(.12,1.13,.44,.98,1.53,.47,wood);
  box(1.75,.085,.87,0,.97,.75,counter);
  box(1.71,.022,.81,0,1.023,.75,"#cf9570");
  const left=[[-.87,1.01,.74],[-.94,1.28,.62],[-.77,1.43,.78],[-.93,1.70,.69],[-.68,1.92,.87],[-.54,2.05,.96]];
  const right=[[.86,1.01,.73],[.98,1.18,.65],[.80,1.35,.81],[.97,1.63,.70],[.79,1.87,.83],[.53,2.05,.96]];
  const crown=[left.at(-1),[-.21,1.92,1.07],[.06,2.12,.96],[.27,1.965,1.05],right.at(-1)];
  for(const edge of [left,right,crown]) for(let i=1;i<edge.length;i++){
    beam(edge[i-1],edge[i],.16,.18,cream);
    const led=v=>[v[0]*.98,v[1]-.005,v[2]+.112];
    beam(led(edge[i-1]),led(edge[i]),.037,.034,mat("#ff54a8",.96));
  }
  box(1.62,.30,.063,0,2.29,.965,"#301d24").rotation.z=-.075;
  panel(1.56,.28,0,2.29,1.001,(c,w,h)=>{
    c.fillStyle="#351d2a";c.fillRect(0,0,w,h);
    c.strokeStyle="#a74a6d";c.lineWidth=3;c.strokeRect(7,6,w-14,h-12);
    ink(c,"FRESH CRACK",w/2,h*.53,w*.89,49,"#fff2d4");
  }).rotation.z=-.075;
  // The shell eyes and sparse fibers keep it reading as a coconut at street distance.
  for(const [x,y,z,r] of [[.81,2.26,.60,.073],[.95,2.16,.562,.055],[.70,2.15,.72,.054]]) {
    ball(r,r*.78,.03,x,y,z,"#402d22");
  }
  for(const [x,y,z,a] of [[-1.10,.56,.48,.5],[-.91,.49,.73,.4],[-.48,.39,.90,.28],[.57,.62,.86,-.45],
    [.97,.63,.59,-.46],[-1.01,1.96,.49,-.28],[-.67,2.31,.58,-.41],[.51,2.48,.49,.41]]) {
    box(.023,.24,.018,x,y,z,"#af794e").rotation.z=a;
  }
  box(.61,.39,.31,-.46,1.23,.42,"#446355");
  box(.65,.035,.34,-.46,1.445,.42,"#8da28b");
  box(.31,.085,.26,.43,1.08,.81,"#322525");
  box(.25,.085,.19,.46,1.16,.75,"#879087").rotation.x=.24;
  for(const x of [-.34,-.14,.055]) {
    cyl(.061,.044,.128,7,x,1.085,.91,"#f2d5a5");
    box(.013,.159,.014,x+.018,1.205,.90,mat("#df637f",.30)).rotation.z=.17;
  }
  cyl(.25,.27,.46,10,1.34,.315,.96,wood);
  cyl(.248,.248,.026,10,1.34,.552,.96,"#d7af73");
  // A permanently lodged, non-interactive kitchen-prop silhouette.
  const blade = new THREE.Group();
  blade.position.set(1.33,.55,.97);blade.rotation.y=-.18;blade.rotation.z=-.51;root.add(blade);
  poly([[-.031,0],[.043,0],[.069,.29],[.009,.314],[-.039,.25]],.015,0,0,0,"#a2b9b3",blade);
  box(.061,.128,.042,.022,.369,.009,"#382b2a",blade);
  return root;
}

export function buildBurnNotice(recipe,textures=[]) {
  const k=kiosk(recipe,textures);
  const {root,put,box,cyl,beam,pad,panel}=k;
  pad(3.69,2.34,"#aeada1");
  for(const x of [-1.05,.70]) {
    box(.35,.275,1.35,x,.23,-.08,"#573d30");
    box(.40,.07,1.53,x,.125,-.08,"#af885c");
  }
  // Axial section from the base at left to the screw cap at right.
  // Open the front belt between two constant-diameter rings for the counter.
  const rings=[[-1.73,.68],[-1.61,.94],[-1.48,1],[-1.29,1],[.59,1],[.83,.97],[1.23,.58],[1.38,.45],[1.46,.43]];
  const points=[], faces=[];
  const perimeter=[[.81,.44],[.93,.29],[.96,-.21],[.83,-.50],[.56,-.72],[-.45,-.72],[-.76,-.49],[-.93,-.22],[-.93,.21],[-.79,.53],[-.47,.75],[.04,.82],[.58,.72]];
  const centerY=1.075, z0=-.12,N=perimeter.length;
  for(const [x,f] of rings)for(const [z,y] of perimeter)points.push([x,centerY+y*f,z0+z*f]);
  for(let s=0;s<rings.length-1;s++)for(let j=0;j<N;j++){
    if(s===3&&j===1)continue;
    const a=s*N+j,b=s*N+(j+1)%N,c=a+N,d=b+N;
    const shade=(j===0||j===12)?2:j===1?4:(j+2+s)%6;
    faces.push([a,c,b,shade],[b,c,d,shade]);
  }
  points.push([rings[0][0],centerY,z0]);
  for(let i=0;i<N;i++)faces.push([i,(i+1)%N,rings.length*N,3]);
  skin(k,points,faces,["#d85819","#e2661b","#ec7224","#c44a14","#ef8235","#d95b25"]);
  const neck=cyl(.398,.382,.16,14,1.455,centerY,z0,"#e67827");neck.rotation.z=Math.PI/2;
  const cap=cyl(.431,.458,.40,14,1.61,centerY,z0,"#f4d67e");cap.rotation.z=Math.PI/2;
  const end=cyl(.378,.397,.034,14,1.825,centerY,z0,"#f8e4a1");end.rotation.z=Math.PI/2;
  for(let i=0;i<14;i++){
    const a=i*Math.PI*2/14;
    const rib=box(.29,.058,.046,1.61,centerY+Math.sin(a)*.433,z0+Math.cos(a)*.433,"#cfad63");
    rib.rotation.x=-a;
  }
  box(1.82,.49,.09,-.35,1.10,.42,"#4a2a27");
  box(.08,.39,.40,-1.23,1.13,.62,"#762f25");
  box(.08,.39,.40,.52,1.13,.62,"#762f25");
  box(1.94,.084,.47,-.35,.938,.75,"#465a64");
  box(1.89,.018,.41,-.35,.983,.755,"#a6bab6");
  box(.31,.104,.21,.25,1.04,.77,"#4b5352");
  box(.26,.083,.17,.25,1.126,.734,"#9fada5");
  for(let i=0;i<4;i++){
    const prop=box(.068,.142,.063,-.92+i*.135,1.064,.77,["#f9eec6","#e68742","#f4cc64","#fae9ab"][i]);
    prop.rotation.z=-.10+i*.056;
    box(.048,.041,.052,-.92+i*.135,1.156,.77,"#f8e4a6");
  }
  // Glossy orange at one end; the print fades toward the cap, but remains legible.
  const label=(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    g.addColorStop(0,"#f9cb66");g.addColorStop(.47,"#ffe183");g.addColorStop(.55,"#f7e0a3");g.addColorStop(1,"#fff1c9");
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle="#594338";c.fillRect(0,0,w,5);c.fillRect(0,h-5,w,5);
    ink(c,"BURN NOTICE",w*.50,h*.19,w*.83,29,"#322e38");
    ink(c,"SPF 100",w*.50,h*.51,w*.82,70,"#213c64");
    ink(c,"IN THEORY",w*.50,h*.82,w*.72,33,"#78594d");
    c.fillStyle="#fff2ce";c.globalAlpha=.29;
    for(const [x,y,dx] of [[211,24,25],[230,75,41],[278,87,69],[291,17,72],[322,104,31]])c.fillRect(x,y,dx,2);
    c.globalAlpha=1;
  };
  // Surface-mount the tall label to the sloping upper face without blocking the hatch.
  panel(1.79,.71,-.36,1.67,.653,label).rotation.x=-.78;
  // A short front fascia repeats the brand at shallow play-camera angles.
  box(1.90,.147,.061,-.35,1.37,.812,"#ebb45e");
  panel(1.82,.128,-.35,1.37,.847,(c,w,h)=>{
    c.fillStyle="#f2bf71";c.fillRect(0,0,w,h);
    ink(c,"SUNSCREEN / REFILLS",w/2,h/2,w*.89,h*.85,"#3d3441");
  });
  box(1.66,.047,.025,-.34,.56,.769,"#ffd489");
  for(const x of [-1.53,1.34])beam([x,.115,-.672],[x,.115,.64],.039,.035,"#897965");
  return root;
}

export function buildLastResort(recipe,textures=[]) {
  const k=kiosk(recipe,textures);
  const {root,box,cyl,ball,beam,panel}=k;
  const sea="#2b6569", pale="#a8b4a0", wood="#765c4a", warm="#aa856a";
  const weathered=["#79958b","#487e7b","#a3a48a","#68887d","#b3ab91","#7b8775"];
  for(const x of [-1,1])for(const z of [-1,1]) {
    beam([x*1.01,.032,z*.81],[x*.87,.60,z*.71],.137,.135,wood);
    box(.23,.036,.222,x*1.01,.018,z*.81,"#8c7860");
  }
  for (const x of [-.885,.885])beam([x,.55,-.74],[x,.10,.75],.082,.070,wood);
  beam([-.91,.56,-.72],[.93,.081,-.72],.087,.072,warm);
  for(let i=0;i<9;i++) {
    const plank=box(2.17,.077,.196,0,.514,i*.216-.79,i%3===1?"#8c7760":"#a3876c");
    plank.rotation.y=i%3===0?.006:0;
  }
  box(2.19,.12,.09,0,.445,.968,sea);
  for(const x of [-.955,.955]) {
    box(.096,.159,1.72,x,.477,-.01,wood);
    for(const z of [-.70,.55])box(.102,1.64,.105,x,1.345,z,pale);
  }
  for(let j=0;j<10;j++) {
    const y=.617+j*.152;
    box(1.83,.143,.069,0,y,-.696,weathered[(j+2)%6]);
    box(.069,.145,1.24,-.947,y,-.076,weathered[(j+4)%6]);
    box(.072,.143,1.24,.950,y,-.076,weathered[(j+1)%6]);
    if(j<3||j>7)box(1.823,.143,.083,0,y,.579,weathered[j%6]);
  }
  box(.60,.736,.06,.603,1.447,.554,"#3e6765");
  for(let j=0;j<6;j++)box(.62,.026,.019,.603,1.17+j*.114,.591,weathered[(j+2)%6]);
  box(1.83,.102,.429,-.012,1.083,.674,"#795746");
  box(1.78,.018,.388,-.012,1.139,.671,"#c8a582");
  box(.64,.32,.28,-.37,1.315,-.425,"#294646");
  for(const x of [-.64,-.48,-.32])box(.073,.13,.08,x,1.215,.688,"#a1bd9a");
  // Staggered, patched galvanized roofing.
  const roof=[[-1.13,2.25,-.94],[-1.19,2.25,.834],[1.15,2.06,-.94],[1.14,2.10,.94]];
  skin(k,roof,[[0,1,2,0],[2,1,3,1]],["#a96455","#b57968"]);
  for(let i=0;i<9;i++){
    const x=-1.10+i*.277;
    const y=2.26-(x+1.13)*.077;
    beam([x,y,-.93],[x-.014,y+.020,.889+(i%3)*.018],.029,.034,i===6?"#dbc4a6":"#92594d");
  }
  box(.524,.033,.56,.59,2.167,-.37,"#d1b099").rotation.z=-.075;
  beam([-1.19,2.247,.904],[1.15,2.102,.947],.09,.082,"#662f2c");
  for(let i=0;i<4;i++){
    const h=.113+i*.113;
    box(.65,.106,.245,.49,h-.053,1.755-i*.22, i%2===0?"#a39176":warm);
  }
  for(const x of [.16,.815])beam([x,.04,1.84],[x,.512,.98],.054,.07,wood);
  for(const x of [-.92,.91]) {
    beam([x,.53,.98],[x,.885,.98],.052,.053,"#d4c7a8");
    beam([x,.885,.91],[x,.885,.55],.052,.053,"#d4c7a8");
  }
  const frame=box(1.74,.318,.054,-.02,1.912,.678,"#593f37");
  frame.rotation.z=-.033;
  panel(1.68,.288,-.02,1.912,.708,(c,w,h)=>{
    c.fillStyle="#dfd8b2";c.fillRect(0,0,w,h);
    c.fillStyle="#974b43";c.fillRect(0,h*.51,w,h*.49);
    ink(c,"LIFEGUARD OFF DUTY.",w*.50,h*.262,w*.94,h*.34,"#713c38");
    ink(c,"RENTALS OPEN.",w*.50,h*.755,w*.91,h*.37,"#fff1ce");
  }).rotation.z=-.033;
  const float=ball(.116,.31,.070,.81,1.442,.814,"#d44b41");
  float.rotation.z=.32;
  beam([.90,1.183,.831],[.73,1.701,.831],.023,.023,"#a03536");
  for (const y of [1.32,1.46,1.59])box(.098,.025,.024,.81-(y-1.442)*.33,y,.881,"#ffd08f").rotation.z=.32;
  // A board and faded fins lean within the tower footprint.
  const board=ball(.15,.545,.070,-.77,1.087,.80,"#ead398");
  board.rotation.z=.19;
  box(.064,.817,.016,-.77,1.089,.871,"#d87361").rotation.z=.19;
  box(.158,.065,.173,-.61,.58,.85,"#427572").rotation.y=.24;
  cyl(.056,.049,.016,8,.812,1.143,.81,"#c17b59");
  return root;
}
