import * as THREE from "three";

// Low-resolution sprites match the Salty Parrot's soft halo without relying on
// full-screen bloom. The room owns one mask; each tint reuses a material.
function glowMask(){
  const size=32,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot((x+.5)*2/size-1,(y+.5)*2/size-1);
    const i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=255;
    data[i+3]=Math.round(255*Math.max(0,1-r*r)**3.3);
  }
  const map=new THREE.DataTexture(data,size,size);
  map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}

const wallBlocks=(x,z,l,wall)=>{
  const ux=l.x-x,uz=l.z-z,vx=wall.x2-wall.x1,vz=wall.z2-wall.z1;
  const det=ux*vz-uz*vx;
  if(Math.abs(det)<1e-6)return false;
  const dx=wall.x1-x,dz=wall.z1-z;
  const t=(dx*vz-dz*vx)/det,u=(dx*uz-dz*ux)/det;
  return t>.035&&t<.98&&u>=0&&u<=1;
};
const nearbyWalls=(walls,l,r)=>walls.filter(w=>!w.elevation&&(w.side==="partition"||w.annexWall||w.focusBoundary)&&
  Math.min(w.x1,w.x2)<=l.x+r&&Math.max(w.x1,w.x2)>=l.x-r&&
  Math.min(w.z1,w.z2)<=l.z+r&&Math.max(w.z1,w.z2)>=l.z-r);

// Each source paints only its local texture rectangle. Each floor has its own
// bake and partition list; bright tables never light rooms through walls.
export function bakeCasinoLightPools(data,px,pz,{width,depth,x=0,z=0},lamps,walls){
  const stepX=width/px,stepZ=depth/pz,left=x-width/2,far=z+depth/2;
  for(const l of lamps){
    const r=l.floorRadius??l.radius, nearby=nearbyWalls(walls,l,r);
    const imin=Math.max(0,Math.floor((l.x-r-left)/stepX)), imax=Math.min(px-1,Math.ceil((l.x+r-left)/stepX));
    const jmin=Math.max(0,Math.floor((far-l.z-r)/stepZ)), jmax=Math.min(pz-1,Math.ceil((far-l.z+r)/stepZ));
    const tint=new THREE.Color(l.tintCss).convertLinearToSRGB(), strength=l.strength*(l.floorPower??.38)*255;
    for(let j=jmin;j<=jmax;j++)for(let i=imin;i<=imax;i++){
      const fx=left+(i+.5)*stepX,fz=far-(j+.5)*stepZ;
      const q=1-((fx-l.x)**2+(fz-l.z)**2)/(r*r);
      if(q<=0||nearby.some(w=>wallBlocks(fx,fz,l,w)))continue;
      const k=(j*px+i)*4,amount=strength*q*q;
      data[k]=Math.min(255,data[k]+amount*tint.r);
      data[k+1]=Math.min(255,data[k+1]+amount*tint.g);
      data[k+2]=Math.min(255,data[k+2]+amount*tint.b);
    }
  }
}

export function casinoLighting(group,lamps,groundWalls,upperWalls){
  const map=glowMask(),materials=new Map(),halos=[];
  for(const l of lamps){
    const [size,opacity]=l.halo??[.62,.29];
    const key=l.tintCss+":"+opacity;
    let mat=materials.get(key);
    if(!mat){
      mat=new THREE.SpriteMaterial({map,color:l.tintCss,transparent:true,opacity,
        blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
      materials.set(key,mat);
    }
    const sprite=new THREE.Sprite(mat);
    sprite.position.set(l.x,l.y,l.z);
    sprite.scale.set(size,size,1);
    sprite.layers.set(1);
    group.add(sprite);halos.push({sprite,side:l.side,layer:l.cinemaLayer,upstairs:l.level==="mezzanine",cutawayGroup:l.cutawayGroup});
  }
  // Light dynamic actors with only the two strongest fixtures at their
  // position. All static surfaces are already baked; there are no shadow maps.
  const lights=Array.from({length:2},()=>{
    const lamp=new THREE.PointLight(0xffcca0,0,3.4,1.65);
    group.add(lamp);
    return lamp;
  });
  const sources=lamps.map(l=>({...l,blockers:nearbyWalls(l.level==="mezzanine"?upperWalls:groundWalls,l,l.radius)}));
  // Static furniture uses baked lighting; dynamic guests need their own
  // local bounce, independent of the two player-following scene lights.
  // Diffuse color includes the actual atlas, fabric and vertex colors.
  // One uniform per actor keeps this cheap, with no extra point lights.
  const actorLights=new Map();
  function bindActor(entry){
    const {built}=entry, root=built.group;
    const bounce={value:new THREE.Color(.18,.17,.21)}, copies=new Map(), changed=[];
    const materialFor=original=>{
      if(!original?.emissive||(!original.isMeshLambertMaterial&&!original.isMeshStandardMaterial&&!original.isMeshPhongMaterial))return original;
      if(copies.has(original))return copies.get(original);
      const material=original.clone();
      material.onBeforeCompile=shader=>{
        shader.uniforms.casinoActorBounce=bounce;
        shader.fragmentShader="uniform vec3 casinoActorBounce;\n"+shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * casinoActorBounce;"
        );
      };
      material.customProgramCacheKey=()=>"casinoActorBounce-v1";
      copies.set(original,material);
      return material;
    };
    root.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.material)return;
      const original=mesh.material;
      const replacement=Array.isArray(original)?original.map(materialFor):materialFor(original);
      if(Array.isArray(original)?replacement.some((m,i)=>m!==original[i]):replacement!==original){
        changed.push({mesh,original});mesh.material=replacement;
      }
    });
    const state={bounce,release(){
      if(!actorLights.has(root))return;
      actorLights.delete(root);
      for(const {mesh,original} of changed)mesh.material=original;
      copies.forEach(m=>m.dispose());
    }};
    actorLights.set(root,state);
    const oldDispose=built.dispose;
    built.dispose=()=>{state.release();oldDispose();};
    return state;
  }
  function updateActors(entries){
    for(const entry of entries??[]){
      const {actor,built}=entry, root=built.group;
      if(!root.visible)continue;
      const state=actorLights.get(root)??bindActor(entry);
      const {x,y,z}=root.position, upstairs=(actor.elevY??0)>1.5;
      // Preserve a faint readable silhouette in shadow, add actual tinted
      // nearby lamp bounce, and do not leak light through private-room walls.
      let r=.22,g=.20,b=.25;
      for(const l of sources){
        if((l.level==="mezzanine")!==upstairs)continue;
        const q=1-((x-l.x)**2+(z-l.z)**2+(y+.86-l.y)**2*.45)/(l.radius*l.radius);
        if(q<=0||l.blockers.some(w=>wallBlocks(x,z,l,w)))continue;
        const amount=q*q*l.strength*1.18;
        r+=l.color.r*amount;g+=l.color.g*amount;b+=l.color.b*amount;
      }
      state.bounce.value.setRGB(Math.min(.95,r),Math.min(.95,g),Math.min(.95,b));
    }
  }
  const cutVectors={rear:[0,-1],left:[-1,0],right:[1,0],front:[0,1]};
  return {
    updateActors,
    update(viewX,viewZ,hideUpper,player,allowsHalo=null,allowsMountedHalo=null){
      for(const {sprite,side,upstairs,layer,cutawayGroup} of halos){
        const n=cutVectors[side];
        sprite.visible=(!cutawayGroup||!allowsMountedHalo||allowsMountedHalo(cutawayGroup))&&
          (!layer||!allowsHalo||allowsHalo(layer))&&(!upstairs||!hideUpper)&&(!n||(side!=="front"&&n[0]*viewX+n[1]*viewZ<.28));
      }
      const a=[null,null], scores=[0,0];
      if(player){
        const py=(player.elevY??0)+.88, up=py>2.92&&!hideUpper;
        for(const l of sources){
          if((l.level==="mezzanine")!==up)continue;
          const q=1-((player.x-l.x)**2+(player.z-l.z)**2+(py-l.y)**2*.7)/(l.radius*l.radius);
          const weight=Math.max(0,q)**2*l.strength;
          if(weight<=scores[1]||l.blockers.some(w=>wallBlocks(player.x,player.z,l,w)))continue;
          if(weight>scores[0]){a[1]=a[0];scores[1]=scores[0];a[0]=l;scores[0]=weight;}
          else{a[1]=l;scores[1]=weight;}
        }
      }
      lights.forEach((p,i)=>{
        const l=a[i];
        p.intensity=l?Math.min(2.6,l.strength*2.6)*Math.min(1,scores[i]*4):0;
        if(l){p.color.copy(l.color);p.position.set(l.x,l.y,l.z);p.distance=l.radius+.30;}
      });
    },
    dispose(){
      for(const state of actorLights.values())state.release();
      map.dispose();materials.forEach(mat=>mat.dispose());
      for(const {sprite} of halos)sprite.removeFromParent();
      for(const l of lights){l.removeFromParent();l.dispose();}
    },
  };
}
