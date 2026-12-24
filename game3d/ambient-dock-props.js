import * as THREE from "three";

const grabPoint=new THREE.Vector3(), wristQ=new THREE.Quaternion(), rigQ=new THREE.Quaternion();
const matte=color=>new THREE.MeshStandardMaterial({color,roughness:.84});
const box=(w,h,d,color)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matte(color));

export function createDockRoutineProp(id,built){
  const root=new THREE.Group();
  root.name=id==="baitcheck"?"Cosmetic bait tin":"Cosmetic hanging net";
  built.parts.leftHandMount.add(root);
  if(id==="baitcheck"){
    const tub=new THREE.Mesh(new THREE.CylinderGeometry(.104,.086,.137,7),matte("#a46e4b"));
    tub.position.set(0,-.069,.085);
    root.add(tub);
    const band=new THREE.Mesh(new THREE.CylinderGeometry(.107,.100,.023,7),matte("#eacb88"));
    band.position.set(0,-.006,.085);root.add(band);
    const hinge=new THREE.Group(), lid=box(.221,.020,.206,"#c7c7b2");
    hinge.position.set(0,.010,-.003);lid.position.z=.085;hinge.add(lid);root.add(hinge);
    const latch=box(.058,.030,.027,"#565b53");latch.position.set(0,.019,.171);hinge.add(latch);
    const filling=box(.130,.011,.107,"#635845");filling.position.set(0,.011,.085);root.add(filling);
    root.userData.hinge=hinge;
    return root;
  }
  const points=[];
  const rows=[[-.113,.113],[-.140,.137],[-.095,.098],[-.072,.073]];
  for(let row=0;row<rows.length;row++){
    const [l,r]=rows[row],y=-.12-.106*row,z=.047+.027*row;
    for(let col=0;col<=3;col++){
      const x=l+(r-l)*col/3;
      if(col<3)points.push(x,y,z,l+(r-l)*(col+1)/3,y,z);
      if(row<rows.length-1){
        const [ll,rr]=rows[row+1];
        points.push(x,y,z,ll+(rr-ll)*col/3,y-.106,z+.027);
      }
    }
  }
  const net=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  root.add(new THREE.LineSegments(net,new THREE.LineBasicMaterial({color:"#c6c593"})));
  for(const x of [-.11,.11]){
    const float=box(.055,.048,.044,"#da8858");float.position.set(x,-.123,.047);root.add(float);
  }
  const tether=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute([-.09,-.12,.047,0,0,0],3));
  const line=new THREE.Line(tether,new THREE.LineBasicMaterial({color:"#e1d9a6",transparent:true,opacity:.85}));
  line.frustumCulled=false;root.add(line);
  root.userData.pull=line;
  return root;
}

export function updateDockRoutineProp(id,prop,built,work){
  if(!prop?.visible)return;
  // Ropes hang and the bait stays in its tub when the arm rotates.
  built.parts.leftHandMount.getWorldQuaternion(wristQ);
  built.group.getWorldQuaternion(rigQ);
  prop.quaternion.copy(wristQ.invert().multiply(rigQ));
  if(id==="baitcheck"){
    prop.userData.hinge.rotation.x=-1.21*work;
  }else{
    const line=prop.userData.pull;
    line.visible=work>.19;
    if(!line.visible)return;
    built.parts.rightHandMount.localToWorld(grabPoint.set(0,-.013,.06));
    prop.worldToLocal(grabPoint);
    const points=line.geometry.attributes.position;
    points.setXYZ(1,grabPoint.x,grabPoint.y,grabPoint.z);
    points.needsUpdate=true;
  }
}
