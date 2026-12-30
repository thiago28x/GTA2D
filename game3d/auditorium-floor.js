import * as THREE from "three";
import {interiorFloorHeight} from "../shared/interior-floor-profile.js";

const unique=v=>[...new Set(v)].sort((a,b)=>a-b);

export function auditoriumFloorMesh(plan,material){
  const f=plan.floorProfile,hw=plan.width/2,hd=plan.depth/2;
  const bank=[f.innerRamp,(f.innerRamp+f.innerDeck)/2,f.innerDeck,f.outerDeck,
    (f.outerDeck+f.outerRamp)/2,f.outerRamp];
  const xs=unique([-hw,0,hw,...bank.flatMap(x=>[-x,x])]);
  const zs=unique([plan.cinemaPrivacy?.screenWall??-hd,f.front,f.back,hd,...f.edges.flatMap(z=>[z-f.nose,z,z+f.nose])]);
  const pos=[],uv=[];
  const add=(x,z)=>{
    pos.push(x,interiorFloorHeight(f,x,z)+.003,z);
    uv.push((x+hw)/plan.width,(hd-z)/plan.depth);
  };
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const a=xs[i-1],b=xs[i],c=zs[j-1],d=zs[j];
    add(a,c);add(a,d);add(b,d);add(a,c);add(b,d);add(b,c);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);
  mesh.name="Stepped row decks with sloped aisle carpets";
  return mesh;
}

export function buildAuditoriumSkirting(batch,plan){
  const f=plan.floorProfile,hw=plan.width*.5,hd=plan.depth*.5;
  const b=batch.api({x:0,z:0});
  const shade="#554052",inlay="#a47765";
  const back=plan.cinemaPrivacy?.screenWall??-hd,y0=interiorFloorHeight(f,0,back);
  b.box(plan.width,-y0+.095,.17,0,y0*.5-.038,back,shade);
  b.box(plan.width,.07,.035,0,y0+.105,back+.085,inlay);
  for(const s of [-1,1]){
    const x=s*(hw-.006);
    const pos=[];
    const cuts=[back,f.front,f.back];
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],d=cuts[i],ya=interiorFloorHeight(f,x,a),yd=interiorFloorHeight(f,x,d);
      const verts=[[x,ya-.025,a],[x,yd-.025,d],[x,.092,d],[x,.092,a]];
      const order=s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
      for(const index of order)pos.push(...verts[index]);
      const len=Math.hypot(d-a,yd-ya);
      b.box(.038,.062,len,x-s*.075,(ya+yd)*.5+.112,(a+d)*.5,inlay,
        {rotX:-Math.atan2(yd-ya,d-a)});
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
    b.meshShape(g,shade);g.dispose();
  }
}

