import * as THREE from "three";

// Static painted detail is emitted into one opaque vertex-colored mesh. The
// loggia openings are real negative space, not dark arches painted on stucco.
export function detail(root, {p}) {
  const pos=[], normal=[], color=[], index=[], tints=new Map(), generated=[];
  const boxGeo=new THREE.BoxGeometry(1,1,1), planeGeo=new THREE.PlaneGeometry(1,1);
  const glowPositions=[],glowNormals=[],glowColors=[],glowIndices=[];
  const columnGeo=new THREE.CylinderGeometry(1,1,1,8);
  const bushGeo=new THREE.IcosahedronGeometry(1,0);
  const m=new THREE.Matrix4(),nm=new THREE.Matrix3(),v=new THREE.Vector3(),n=new THREE.Vector3();
  const quat=new THREE.Quaternion(),rot=new THREE.Euler(),scale=new THREE.Vector3(),xyz=new THREE.Vector3();
  const ink="#464447", pane="#537b81", wood="#765943", tile=p.accent;
  const cache=new Map();
  function cached(key,create){ if(!cache.has(key)){const g=create();cache.set(key,g);generated.push(g);}return cache.get(key); }
  function add(g,x,y,z,w,h,d,shade,a=0,glow=false) {
    const ps=glow?glowPositions:pos, ns=glow?glowNormals:normal;
    const cs=glow?glowColors:color, ix=glow?glowIndices:index;
    let c=tints.get(shade);
    if(!c){c=new THREE.Color(shade); tints.set(shade,c);}
    m.compose(xyz.set(x,y,z),quat.setFromEuler(rot.set(0,a,0)),scale.set(w,h,d));nm.getNormalMatrix(m);
    const vertices=g.attributes.position,normals=g.attributes.normal,base=ps.length/3;
    for(let i=0;i<vertices.count;i++){
      v.fromBufferAttribute(vertices,i).applyMatrix4(m);n.fromBufferAttribute(normals,i).applyMatrix3(nm).normalize();
      ps.push(v.x,v.y,v.z);ns.push(n.x,n.y,n.z);cs.push(c.r,c.g,c.b);
    }
    if(g.index)for(let i=0;i<g.index.count;i++)ix.push(base+g.index.getX(i));
    else for(let i=0;i<vertices.count;i++)ix.push(base+i);
  }
  const box=(x,y,z,w,h,d,c,a=0)=>add(boxGeo,x,y,z,w,h,d,c,a);
  const column=(x,y,z,r,h,c)=>add(columnGeo,x,y,z,r,h,r,c);
  const top=(x,y,z,w,h,d,c)=>add(bushGeo,x,y,z,w,h,d,c);
  // At local (u,z) offsets on an arbitrary facade, positive depth faces out.
  function facade(x,z,a){
    const co=Math.cos(a),si=Math.sin(a);
    return (u,y,depth,w,h,d,c)=>box(x+co*u+si*depth,y,z-si*u+co*depth,w,h,d,c,a);
  }
  function sash(x,z,a,y,w,h,shutters=false){
    const b=facade(x,z,a);
    b(0,y,.034,w+.17,h+.19,.08,p.trim);
    // A few rooms are occupied after dark. Flush panes and muntins need
    // one quad each, not six invisible sides on every nested rectangle.
    const co=Math.cos(a),si=Math.sin(a);
    const rect=(cy,pr,rw,rh,t,glow=false)=>
      add(planeGeo,x+si*pr,cy,z+co*pr,rw,rh,1,t,a,glow);
    rect(y,.092,w,h,ink);
    const lit=(shutters && x<0) || (a===Math.PI && x>0 && y>3);
    rect(y,.124,w-.13,h-.13,pane,lit);
    rect(y,.147,.072,h-.05,p.trim);
    rect(y+h*.18,.149,w-.05,.065,p.trim);
    b(0,y-h*.5-.07,.112,w+.32,.10,.24,p.trim);
    if(shutters)for(const sign of [-1,1]){
      const u=sign*(w*.5+.24);
      b(u,y,.071,.28,h,.09,tile);
      for(const dy of [-.28,.28])b(u,y+dy*h,.126,.28,.068,.05,p.door);
    }
  }
  function archGeo(span,spring,height,depth,kind){
    return cached([span,spring,height,depth,kind].join(':'),()=>{
      const radius=span/2, s=new THREE.Shape();
      if(kind==="bay"){ // Outer rectangle with a curved bite through its base.
        const side=radius+.215;
        s.moveTo(-side,0);s.lineTo(-radius,0);s.lineTo(-radius,spring);
        s.absarc(0,spring,radius,Math.PI,0,true);s.lineTo(radius,0);
        s.lineTo(side,0);s.lineTo(side,height);s.lineTo(-side,height);s.closePath();
      } else if(kind==="rim"){
        const R=radius+.115;
        s.moveTo(-R,spring);s.absarc(0,spring,R,Math.PI,0,true);
        s.lineTo(radius,spring);s.absarc(0,spring,radius,0,Math.PI,false);s.closePath();
      } else {
        s.moveTo(-radius,0);s.lineTo(radius,0);s.lineTo(radius,spring);
        s.absarc(0,spring,radius,0,Math.PI,false);s.lineTo(-radius,0);s.closePath();
      }
      return new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:6,steps:1});
    });
  }
  function arch(x,y,z,span,spring,h,depth,kind,c,a=0){
    add(archGeo(span,spring,h,depth,kind),x,y,z,1,1,1,c,a);
  }
  // Three broad voussoir arches support an upstairs terrace; deep side arches
  // leave the arcade permeable to afternoon light at the street angle.
  const porchX=-2.09, pitch=2.71, span=pitch-.43;
  for(const off of [-pitch,0,pitch]){
    arch(porchX+off,.12,2.69,span,1.39,2.79,.26,"bay",p.wing);
    arch(porchX+off,.12,2.955,span,1.39,2.79,.060,"rim",p.trim);
    box(porchX+off,2.70,3.01,.18,.22,.11,p.trim);
  }
  for(const side of [-1,1]){
    arch(porchX+side*4, .12,1.45,2.42,1.39,2.79,.15,"bay",p.wing,side*Math.PI/2);
    arch(porchX+side*4.15,.12,1.45,2.42,1.39,2.79,.055,"rim",p.trim,side*Math.PI/2);
  }
  for(const off of [-1.5,-.5,.5,1.5]){
    const x=porchX+off*pitch;
    box(x,.36,2.83,.51,.48,.43,p.trim);
    box(x,1.48,2.83,.52,.12,.45,p.trim);
    // Upstairs masonry posts and thin iron rails, not a second row of columns.
    box(x,3.51,2.88,.39,.85,.36,p.wing);box(x,3.96,2.88,.51,.12,.47,p.trim);
  }
  for(const y of [3.43,3.79])box(porchX,y,2.87,8.10,.075,.09,p.door);
  for(const side of [-1,1])for(const y of [3.43,3.79])box(porchX+side*4.04,y,1.48,.09,.075,2.78,p.door);
  // Recessed public entry. Upper French windows overlook the terrace.
  arch(porchX,.13,.02,1.54,1.44,2.3,.08,"panel",p.door);
  arch(porchX,.13,.107,1.54,1.44,2.3,.045,"rim",p.trim);
  box(porchX,.98,.127,.055,1.72,.042,wood);
  for(const x of [porchX-2.70,porchX+2.70])sash(x,.011,0,1.40,1.23,1.42);
  for(const x of [-4.82,-2.10,.64])sash(x,.011,0,4.45,1.28,1.79,true);

  // The belvedere, with paired round-headed ochre-edged bifora on all four
  // sides, is the unmistakable skyline marking this estate.
  for(const [x,z,a] of [[-6.10,-1.54,0],[-4.35,-3.46,Math.PI/2],[-6.10,-5.38,Math.PI],[-7.85,-3.46,-Math.PI/2]]){
    for(const u of [-.49,.49]){
      const sx=x+Math.cos(a)*u,sz=z-Math.sin(a)*u;
      arch(sx,6.42,sz,.73,.72,1.4,.068,"panel",ink,a);
      arch(sx+Math.sin(a)*.072,6.42,sz+Math.cos(a)*.072,.73,.72,1.4,.045,"rim",p.trim,a);
    }
    facade(x,z,a)(0,6.37,.072,2.58,.11,.15,p.trim);
  }
  for (const [x,z,w,d] of [[-6.10,-3.46,3.68,4.02],[-1.65,-3.50,11.16,7.16]]){
    const h=w<4?7.9:5.58;
    box(x,h,z,w,.105,d,p.trim);
  }
  // The orchard wing has a wide composition of shutters and a glazed door.
  sash(-8.57,1.95,0,1.62,1.94,1.50,true);
  for(const z of [-2.76,.23])sash(-10.43,z,-Math.PI/2,1.65,1.22,1.33);
  for(const x of [-4.80,-1.65,1.56])for(const y of [1.61,4.31]){
    if(x===-1.65 && y<2)continue;
    sash(x,-7.014,Math.PI,y,1.39,1.39);
  }
  // Kitchen garden elevation: a narrow trellised pergola shades a proper
  // service door. The localized silhouette keeps the formal loggia unique.
  const back=facade(-1.65,-7.01,Math.PI);
  back(0,1.16,.055,1.58,2.31,.10,p.trim);
  back(0,1.10,.123,1.36,2.17,.07,p.door);
  back(0,1.65,.171,1.04,.64,.055,pane);
  back(0,1.65,.205,.07,.68,.045,p.trim);
  back(-.45,.98,.201,.11,.11,.07,p.trim);
  back(0,.088,.48,2.70,.16,.98,p.trim);
  for(const side of [-1,1])back(side*1.18,1.36,1.04,.16,2.69,.17,tile);
  back(0,2.60,1.04,2.94,.20,.19,tile);
  for(const u of [-1.34,-.81,-.27,.27,.81,1.34])back(u,2.77,.54,.12,.16,1.46,wood);

  for(const z of [-5.38,-2.37])sash(3.86,z,Math.PI/2,4.37,1.24,1.30);
  sash(7.38,-5.67,Math.PI,1.66,2.01,.90);
  sash(10.99,-2.99,Math.PI/2,1.68,1.39,.90);
  // Wide travertine stairs step down between the sunken citrus garden and
  // central axis; a blue tiled water stair parallels only the left-hand wing.
  for(const [i,z] of [3.21,3.59,3.97].entries())box(porchX,.095-i*.024,z,7.94+i*.24,.22-i*.054,.44,p.trim);
  box(porchX,.029,6.39,1.76,.061,4.48,"#c6ac8b");
  box(.55,.025,8.46,6.62,.055,1.27,"#c6ac8b");
  for(const [i,z] of [2.94,4.32,5.70].entries()){
    const height=1.08-i*.29;
    box(-8.54,height*.48,z,1.44,height,.99,"#b89a7b");
    box(-8.54,height+.002,z,1.16,.05,1.03,tile);
    box(-8.54,height-.075,z+.54,.93,.18,.11,"#67abb1");
    for(const side of [-1,1])box(-8.54+.78*side,height*.5+.075,z,.16,height+.14,1.52,p.trim);
  }
  // Octagonal collecting basin, two understated orchard specimens and no
  // perimeter gate trapping a car on its straight twin-bay apron.
  column(-8.54,.19,7.16,1.72,.38,"#bb9c7f");column(-8.54,.405,7.16,1.83,.10,p.trim);
  column(-8.54,.466,7.16,1.57,.032,"#5eaaa5");
  function citrus(x,z,h){
    column(x,.30,z,.72,.60,"#b66e52"); column(x,.63,z,.80,.12,"#d9956c");
    column(x,1.0,z,.11,.88,wood);
    top(x,h,z,.90,.88,.86,"#507351");top(x-.41,h-.18,z+.09,.52,.50,.52,"#678550");
    for(const [dx,dy,dz] of [[-.43,.17,.53],[.32,-.19,.66],[.68,.1,-.15]])
      top(x+dx,h+dy,z+dz,.13,.13,.13,"#eeb95b");
  }
  citrus(-10.82,4.09,1.85);citrus(-6.41,5.38,1.99);
  function emit(name, pos, normal, color, index, material){
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normal,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
  geo.setIndex(index);geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,material);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  }
  emit("Maravilla • belvedere, orchard loggia and tiled water stair",pos,normal,color,index,
    new THREE.MeshLambertMaterial({vertexColors:true}));
  const glassMat=new THREE.MeshLambertMaterial({vertexColors:true,emissive:0xffc58b,emissiveIntensity:0});
  glassMat.userData.nightWindowGlow=true;
  emit("Maravilla • evening terrace windows",glowPositions,glowNormals,glowColors,glowIndices,glassMat);
  for(const g of [boxGeo,planeGeo,columnGeo,bushGeo,...generated])g.dispose();
}
