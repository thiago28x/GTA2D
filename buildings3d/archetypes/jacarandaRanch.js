import * as THREE from "three";

// All static accents (including the flowering tree) share a single painted mesh.
// A canted picture window, Roman-brick plinth and broad hearth are the identifying
// shapes, not a collection of trim stuck to a rectangular box.
export function detail(root, { p, layout }) {
  const positions=[], normals=[], colors=[], indices=[], tints=new Map();
  const tint=(color)=>{
    if (!tints.has(color)) tints.set(color,new THREE.Color(color).toArray());
    return tints.get(color);
  };
  function face(pts,hex) {
    const [a,b,c]=pts, u=b.map((v,i)=>v-a[i]), v=c.map((n,i)=>n-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...n);
    if(length<1e-7) return;
    const base=positions.length/3, color=tint(hex);
    for(const xyz of pts){
      positions.push(...xyz); normals.push(n[0]/length,n[1]/length,n[2]/length); colors.push(...color);
    }
    for(let i=1;i+1<pts.length;i++) indices.push(base,base+i,base+i+1);
  }
  // Counterclockwise plan in X/Z coordinates.
  function solid(plan,lo,hi,color){
    const a=plan.map(([x,z])=>[x,lo,z]), b=plan.map(([x,z])=>[x,hi,z]);
    face(b.slice().reverse(),color); face(a,color);
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length; face([a[i],b[i],b[j],a[j]],color);}
  }
  function box(x,y,z,w,h,d,color){
    solid([[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],y-h/2,y+h/2,color);
  }
  const brick="#a36350", brickDeep="#834e40", brickPale="#bf8065", mortar="#d2aa88";
  const frame="#374852", glass="#597c83";
  const left=layout.parts[1].x, front=layout.parts[1].z+layout.parts[1].d/2;

  // The faceted bay has a real footprint, three glazed faces and a deep eave.
  const bay=(width,nose,reach,back)=>[
    [left-width/2,front+back],[left+width/2,front+back],
    [left+nose/2,front+reach],[left-nose/2,front+reach],
  ];
  solid(bay(4.30,2.87,.53,-.04),.15,.82,brick);
  for(const y of [.28,.48,.68]) solid(bay(4.31,2.88,.544,-.04),y,y+.022,mortar);
  solid(bay(4.47,2.95,.63,-.05),.77,.86,p.trim);
  solid(bay(4.09,2.77,.48,-.035),.86,2.40,frame);
  solid(bay(4.44,2.98,.63,-.06),2.40,2.49,p.trim);
  solid(bay(4.48,2.99,.65,-.07),2.49,2.58,p.roof);
  const paneZ=front+.494;
  // One broad center pane and two shorter casements. Mullions stay bold at 2px.
  for (const [x,w] of [[-1.07,.50],[0,1.48],[1.07,.50]]) box(left+x,1.64,paneZ,w,1.34,.015,glass);
  box(left,1.97,paneZ+.012,2.68,.055,.018,p.trim);
  const fx=1.385,bx=2.045, near=front+.487, far=front-.027;
  for(const side of [-1,1]){
    const a=[left+side*fx,near],b=[left+side*bx,far];
    const pt=(t,y)=>[a[0]+(b[0]-a[0])*t+side*.010,y,a[1]+(b[1]-a[1])*t+.012];
    const q=[pt(.10,.96),pt(.90,.96),pt(.90,2.31),pt(.10,2.31)];
    face(side>0?q:q.reverse(),glass);
  }
  // Vertical tongue-and-groove panelling ends precisely at the cross-gable rake.
  for(let i=-5;i<=5;i++){
    const x=i*.31, h=(1-Math.abs(x)/2.375)*1.20-.16;
    box(left+x,2.95+h/2,front+.014,.115,h,.047,p.door);
  }
  box(left,2.89,front+.03,4.64,.12,.09,p.trim);

  // A broad tapering chimney: courses and a few offset stretchers, not a brick grid.
  const cx=-6.62,cz=.60;
  box(cx,2.18,cz,.64,4.10,1.13,brick);
  box(cx,4.15,cz,.54,.44,1.04,brickDeep);
  box(cx,4.41,cz,.75,.13,1.23,p.trim);
  box(cx,4.53,cz,.36,.16,.64,p.roof);
  for(const y of [3.07,3.39,3.71,4.01])
    box(cx,y,cz,.65,.028,1.14,mortar);
  for(const [y,z] of [[3.23,-.19],[3.56,.21],[3.87,-.21]])
    box(cx-.326,y,cz+z,.025,.15,.29,brickPale);

  function windowFace(x,y,z,width,height,angle,divided=true) {
    // Local +Z points away from the wall.
    const cs=Math.cos(angle),sn=Math.sin(angle);
    const rect=(w,h,u,v,pr,color)=>{
      const q=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([xx,yy])=>
        [x+(u+xx)*cs+pr*sn,y+v+yy,z-(u+xx)*sn+pr*cs]);
      face(q,color);
    };
    rect(width+.13,height+.13,0,0,.018,p.trim);
    rect(width,height,0,0,.030,frame);
    rect(width-.13,height-.13,0,0,.042,glass);
    if(divided) rect(.07,height,0,0,.050,p.trim);
  }
  // Bedroom and laundry elevations stay domestic on lots facing either way.
  windowFace(-6.955,1.52,-2.96,2.38,1.03,-Math.PI/2);
  windowFace(-4.72,1.48,-5.36,2.00,1.09,Math.PI);
  windowFace(-1.72,1.66,-5.36,1.38,.82,Math.PI);
  windowFace(.31,1.66,-5.36,1.38,.82,Math.PI);
  windowFace(8.095,1.77,-2.18,1.12,.67,Math.PI/2);
  // Side service door and masonry water table on the garage.
  box(8.107,1.14,-3.90,.035,2.00,.98,p.trim);
  box(8.137,1.13,-3.90,.043,1.86,.85,p.door);
  box(8.16,1.68,-3.90,.022,.47,.60,glass);
  box(8.11,.38,-1.0,.07,.47,3.50,brick);
  box(8.12,.63,-1.0,.10,.065,3.51,p.trim);
  // L-shaped planter alongside the living room, outside the entry walk.
  box(-6.99,.32,1.53,.46,.51,1.16,brickDeep);
  box(-7.00,.35,1.03,.84,.57,.22,brick);
  for (const [x,z,h,s] of [[-7.03,1.32,.51,-.18],[-6.99,1.59,.69,.12],[-6.94,1.81,.43,.24]]) {
    face([[x-.12,.55,z+.05],[x+.12,.55,z+.07],[x+s,.55+h,z]],"#527562");
    face([[x+s,.55+h,z],[x+.12,.55,z+.07],[x-.12,.55,z+.05]],"#456858");
  }

  // One young jacaranda: a forked trunk under a loose, asymmetric bloom canopy.
  // It sits beside the house rather than screening the double garage or the bay.
  const tx=-7.86,tz=3.93,trunk="#6e5145";
  function branch(a,b,r1,r2) {
    const rings=[a,b].map(([x,y,z],j)=>Array.from({length:6},(_,i)=>{
      const phi=i*Math.PI/3, r=j?r2:r1;return [x+r*Math.cos(phi),y,z+r*Math.sin(phi)];
    }));
    for(let i=0;i<6;i++){let j=(i+1)%6;face([rings[0][i],rings[1][i],rings[1][j],rings[0][j]],trunk);}
  }
  branch([tx,0,tz],[tx+.04,1.56,tz-.04],.14,.09);
  for(const [x,y,z] of [[-.56,2.12,-.12],[.55,2.39,-.12],[.06,2.53,.33]]) {
    branch([tx+.04,1.33,tz-.04],[tx+x,y,tz+z],.10,.055);
  }
  function crown(x,y,z,rx,ry,rz,phase,tone,light){
    const ring=(s,h,d)=>Array.from({length:7},(_,i)=>{
      const a=(i+d)*Math.PI*2/7+phase;return [x+Math.cos(a)*rx*s,y+h*ry,z+Math.sin(a)*rz*s];});
    const low=ring(.69,-.47,0), mid=ring(1,.09,.16),top=[x+.13*rx,y+.91*ry,z-.12*rz];
    for(let i=0;i<7;i++){const j=(i+1)%7;
      face([low[i],mid[i],mid[j],low[j]],tone);
      face([mid[i],top,mid[j]],(i%4===1||i%4===2)?light:tone);
    }
    face(low,tone);
  }
  crown(tx-.52,2.11,tz-.14,.93,.72,.82,.14,"#80749b","#aa8eb7");
  crown(tx+.50,2.37,tz-.19,.86,.70,.77,.51,"#947ca8","#b797c1");
  crown(tx+.01,2.45,tz+.40,.89,.64,.75,.33,"#a18bb2","#c4a3c8");

  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const finish=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}));
  finish.name="Jacaranda • brick hearth, canted bay and flowering tree";
  finish.castShadow=finish.receiveShadow=true;
  root.add(finish);
}
