import * as THREE from "three";

// One flat-shaded vertex-painted mesh for the joinery, glass and cut stone.
// The front oriel projects from the raised half-storey; its two cheek panes
// face different streets. No transparent panes or interior geometry required.
export function detail(root,{layout,p,mat}) {
  const pos=[], normals=[], rgb=[], indices=[];
  const colorCache=new Map();
  function face(pts,color){
    let c=colorCache.get(color);
    if(!c){c=new THREE.Color(color);colorCache.set(color,c);}
    const [a,b,d]=pts, ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const len=Math.hypot(nx,ny,nz);if(!len)return;
    nx/=len;ny/=len;nz/=len;
    const n=pos.length/3;
    for(const v of pts){pos.push(...v);normals.push(nx,ny,nz);rgb.push(c.r,c.g,c.b);}
    for(let i=1;i<pts.length-1;i++)indices.push(n,n+i,n+i+1);
  }
  // Section rings in clockwise order when viewed from underneath.
  function sections(rings,tints){
    const N=rings[0].length;
    for(let j=0;j<rings.length-1;j++)
      for(let i=0;i<N;i++){
        const k=(i+1)%N;
        face([rings[j][i],rings[j+1][i],rings[j+1][k],rings[j][k]],tints[j]);
      }
    face([...rings.at(-1)].reverse(),tints.at(-1));
    face(rings[0],tints[0]);
  }
  function rect(x,z,w,d,y){
    return [[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
  }
  function box(x,y,z,w,h,d,color){ sections([rect(x,z,w,d,y-h/2),rect(x,z,w,d,y+h/2)],[color]); }
  const main=layout.parts[0], left=main.x-main.w/2,right=main.x+main.w/2,front=main.z+main.d/2,rear=main.z-main.d/2;
  const wood="#95684b", dark="#404d4c", glass="#63888c", glassHi="#8eaba3", stone="#947f68", lightStone="#b09a7c", deepStone="#806f60";
  // Two low rec-room sashes entirely below the oriel sill. The change of
  // cladding here explains the split even before the half-height foyer is seen.
  const toe=1.49;
  box(main.x,toe/2+.14,front+.03,main.w-.04,toe,.10,stone);
  box(right+.023,toe/2+.14,main.z,.085,toe,main.d,stone);
  box(main.x,1.63,front+.075,main.w+.09,.115,.19,p.trim);
  box(right+.06,1.63,main.z,.15,.115,main.d,p.trim);
  function frontWindow(x,y,z,w,h){
    box(x,y,z+.030,w+.12,h+.12,.075,dark);
    box(x,y,z+.069,w,h,.032,glass);
    box(x-.13*w,y,z+.097,.07,h,.030,p.trim);
    box(x,y-h/2-.055,z+.095,w+.20,.08,.16,p.trim);
  }
  for(const x of [left+1.12,left+2.98])frontWindow(x,.93,front+.10,1.16,.46);

  // The bowed picture window is a shallow pentagonal projection in plan.
  const bx=left+2.19;
  const outline=[[-1.98,0],[1.98,0],[1.98,.17],[1.60,.59],[-1.60,.59],[-1.98,.17]];
  function orielSection(y,s=1){return outline.map(([u,v])=>[bx+u*s,y,front+v*s]);}
  sections([orielSection(1.82,.91),orielSection(2.12),orielSection(3.70)],[wood,dark]);
  sections([orielSection(2.10,1.03),orielSection(2.23,1.03)],[p.trim]);
  sections([orielSection(3.68,1.065),orielSection(3.83,1.065)],[p.wing]);
  function lite(a,b,tone,gap=.045) {
    const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
    // Moving slightly out from its backing ensures the colour survives depth precision.
    const ox=dz/L*.015,oz=-dx/L*.015;
    const pt=(t,y)=>[bx+a[0]+t*dx+ox,y,front+a[1]+t*dz+oz];
    face([pt(gap/L,2.27),pt(gap/L,3.61),pt(1-gap/L,3.61),pt(1-gap/L,2.27)],tone);
  }
  lite(outline[2],outline[3],glassHi);lite(outline[3],[.91,.59],glassHi);
  lite([.91,.59],[-.96,.59],glass);lite([-.96,.59],outline[4],glassHi);
  lite(outline[4],outline[5],glass);
  box(bx,3.37,front+.61,3.25,.068,.055,p.trim);

  // Battered fieldstone chimney at the far end, shouldering inward above the
  // eave. The quoin faces wrap the outer edge so the masonry reads in profile.
  const cx=right-.59,cz=front+.17;
  const stages=[
    [.11,1.34,.79],[3.75,1.34,.79],[4.54,.72,.68],[5.37,.72,.68],
  ];
  sections(stages.map(([y,w,d])=>rect(cx,cz,w,d,y)),[stone,stone,deepStone]);
  const stones=[
    [-.31,.48,.54,.21], [.28,.77,.57,.22], [-.45,1.30,.34,.23],
    [.21,1.48,.66,.25], [-.23,2.04,.74,.24], [.41,2.31,.34,.22],
    [-.36,2.76,.43,.26], [.19,3.06,.65,.21], [-.25,3.47,.59,.23],
  ];
  stones.forEach(([dx,y,w,h],i)=>{
    box(cx+dx,y,cz+.401,w,h,.039,i%3===0?deepStone:lightStone);
    if(i%3===1)box(cx+.678,y+.06,cz-.04,.03,h,.40,lightStone);
  });
  box(cx,5.39,cz,.91,.14,.84,p.trim);
  box(cx,5.62,cz,.49,.32,.42,wood);
  box(cx,5.79,cz,.59,.07,.53,dark);
  // Slatted triangular attic ventilator set high in the street-facing gable.
  for(let i=0;i<4;i++)box(main.x,4.48+i*.13,front+.025,.89-i*.17,.077,.061,dark);

  // Bedrooms on the cool side of the house; the lower sash line ties around
  // the corner rather than leaving the exposed side a bare slab.
  for(const z of [main.z-1.56,main.z+.65]){
    box(right+.03,2.96,z,.085,1.31,1.36,dark);
    box(right+.08,2.96,z,.035,1.16,1.18,glassHi);
    box(right+.11,2.96,z+.17,.026,1.15,.072,p.trim);
    box(right+.10,2.29,z,.19,.10,1.48,p.trim);
  }
  box(right+.04,.91,main.z-.51,.09,.52,1.65,dark);
  box(right+.094,.91,main.z-.51,.031,.40,1.50,glassHi);
  box(right+.12,.91,main.z-.51,.037,.42,.075,p.trim);
  for(const x of [main.x-1.35,main.x+1.22]){
    box(x,2.95,rear-.03,1.49,1.20,.08,dark);
    box(x,2.95,rear-.084,1.34,1.04,.038,glass);
    box(x-.24,2.95,rear-.11,.074,1.06,.034,p.trim);
  }
  // The part-basement gets its own low sill at the back, too.
  box(main.x,.96,rear-.038,2.06,.59,.082,dark);
  box(main.x,.96,rear-.097,1.89,.44,.037,glassHi);
  box(main.x,.96,rear-.125,.066,.45,.035,p.trim);
  // Modest brick-edged planting bed hugs the sunny side of the picture
  // window. Just three graphic bromeliad fans, not an expensive foliage cloud.
  const bedx=left+2.27, bedz=front+.90;
  box(bedx,.115,bedz,3.55,.195,.57,wood);
  box(bedx,.216,bedz,3.39,.035,.40,deepStone);
  for(const [off,s,k] of [[-1.13,.74,.2],[-.16,.94,.7],[1.10,.81,.9]]){
    const x=bedx+off;
    for(let j=0;j<6;j++){
      const a=k+j*2.39996, r=(j%2?.34:.48)*s,h=(j%2?.57:.37)*s;
      const ex=x+Math.cos(a)*r, ez=bedz+Math.sin(a)*r;
      const v=[[x,.22,bedz],[x+Math.cos(a)*r*.53+Math.sin(a)*.12*s,.22+h*.65,bedz+Math.sin(a)*r*.53-Math.cos(a)*.12*s],[ex,.22+h,ez],[x+Math.cos(a)*r*.49-Math.sin(a)*.12*s,.22+h*.48,bedz+Math.sin(a)*r*.49+Math.cos(a)*.12*s]];
      for(const leaf of [[v[0],v[1],v[2]],[v[0],v[2],v[3]]]){
        const clr=j===2&&s>.8?"#ce7853":j%2?"#587b5a":"#849660";
        face(leaf,clr);face([...leaf].reverse(),clr);
      }
    }
  }
  // Plain workshop end: a high two-pane utility window on the narrow side,
  // and an actual service door opening onto the back yard.
  const garage=layout.parts.find(part=>part.role==="garage");
  const back=garage.z-garage.d/2, side=garage.x-garage.w/2, service=garage.x-.9;
  box(service,1.15,back-.035,1.04,2.06,.09,p.trim);
  box(service,1.13,back-.091,.85,1.91,.041,p.door);
  box(service,1.64,back-.122,.53,.54,.034,glassHi);
  box(service+.28,1.04,back-.145,.09,.07,.055,dark);
  box(service,.10,back-.27,1.28,.15,.53,stone);
  box(side-.025,1.81,garage.z-.82,.065,.59,1.70,dark);
  box(side-.066,1.81,garage.z-.82,.032,.47,1.54,glass);
  box(side-.087,1.81,garage.z-.82,.024,.49,.073,p.trim);

  // A timber bench just wide enough to put down groceries at the door.
  // Sits along the wall of the raised wing, out of the driveway and walk.
  box(left-.22,.48,1.70,.41,.13,.96,wood);
  for(const z of [1.35,2.02])box(left-.23,.24,z,.29,.44,.11,dark);

  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  geo.setIndex(indices);geo.computeBoundingSphere();
  const color=mat("#ffffff").clone();color.vertexColors=true;
  const mesh=new THREE.Mesh(geo,color);mesh.name="Kingfisher: oriel, split sashes and fieldstone stack";
  mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
}
