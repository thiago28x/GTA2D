// Tidal Wave water is shaded in linear color. All layers share the room clock,
// depth-test against the animals and architecture, and leave the depth buffer alone.
import * as THREE from "three";
import { homePropSpec } from "../shared/home-prop-catalog.js";
import { addAeroTowers } from "./aquarium-aero-towers.js";

const optics=`
  vec3 viewDir(vec3 wp){
    return isOrthographic ? vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)
                          : normalize(cameraPosition-wp);
  }
  // Bend the whole wave field, then move individual focal points inside it.
  // The gap between the two closest wavefronts makes the bright filaments.
  float caustics(vec2 p,float time){
    vec2 q=p+vec2(.08,-.051)*time;
    q+=.18*sin(q.yx*2.9+vec2(.65,-.58)*time+sin(q*1.8));
    q+=.052*cos(q.yx*6.4+q*3.3+vec2(-1.,.83)*time);
    vec2 cell=floor(q), f=fract(q);
    float first=8.,second=8.;
    for(int j=-1;j<=1;j++){
      for(int i=-1;i<=1;i++){
        vec2 o=vec2(float(i),float(j));
        vec3 s=fract((o+cell).xyx*vec3(.1031,.11369,.13787));
        s+=dot(s,s.yzx+19.19);
        vec2 phase=fract((s.xx+s.yz)*s.zy)*6.2831853;
        vec2 delta=o+.5+.32*sin(phase+vec2(.64,-.49)*time)-f;
        float d=dot(delta,delta);
        second=min(second,max(first,d));
        first=min(first,d);
      }
    }
    float gap=sqrt(second)-sqrt(first);
    float foot=length(fwidth(q));
    float width=.045+.032*(.5+.5*sin(q.x*3.8+q.y*3.1+time));
    float core=1.-smoothstep(.0,width+.65*foot,gap);
    float halo=1.-smoothstep(.0,.22+foot,gap);
    float focus=.82+.18*sin(q.x*2.7-q.y*4.3+time*.91);
    return (.77*core*width/(width+.36*foot)+.23*halo)*focus*(1.-smoothstep(.26,.93,foot));
  }
`;

const waterVertex=`
  varying vec3 wp,wn,localPos;
  varying vec2 st;
  void main(){
    wp=(modelMatrix*vec4(position,1.)).xyz;
    wn=mat3(modelMatrix)*normal;
    localPos=position;
    st=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const waterHeader=`
  uniform float t;
  varying vec3 wp,wn,localPos;
  varying vec2 st;
  ${optics}
`;

// A colored penumbra under each bright network keeps it readable on
// white sunlit tiles. The falloff follows the actual rounded footprint.
const spillFragment=waterHeader+`
  uniform vec2 halfSize;
  uniform float radius,reach,frontOnly;
  uniform vec3 tint;
  void main(){
    vec2 q=localPos.xz;
    vec2 corner=abs(q)-halfSize+radius;
    float d=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-radius;
    float sway=sin(wp.x*2.7+wp.z*1.8+t*.59)+.5*sin(wp.z*4.1-wp.x+t*.73);
    // Fade from the glass instead of holding a bright band near the base.
    // Keep the drifting gradient pinned to zero at the edge of the mesh.
    float u=clamp(d/reach,0.,1.);
    u+=.10*sway*u*(1.-u);
    float fade=(1.-u)*(1.-u)*(1.+u)*smoothstep(-.05,.09,d);
    fade*=mix(1.,smoothstep(-.42,.51,q.y),frontOnly);
    vec2 uv=wp.xz*vec2(1.59,1.36);
    float light=caustics(uv,t);
    float glint=smoothstep(.48,.87,light);
    vec3 c=mix(tint,vec3(.54,1.,.94),smoothstep(.045,.51,light));
    c=mix(c,vec3(1.,1.,.9),glint);
    float strength=.34+.018*sway;
    gl_FragColor=vec4(c,fade*mix(strength,.70,smoothstep(.06,.74,light)));
    #include <colorspace_fragment>
  }
`;

// Continuous glass normals around the bends keep the canopy reflections
// moving across panel joints. Only the rear wall gets deep absorption.
const glassFragment=waterHeader+`
  uniform float rear;
  uniform vec3 lagoon,deep;
  void main(){
    vec3 n=normalize(wn),eye=viewDir(wp);
    float h=clamp(st.y,0.,1.);
    float facing=clamp(abs(dot(eye,n)),0.,1.);
    float rim=pow(1.-facing,3.);
    vec2 plane=vec2(wp.x*.89+wp.z*.76,wp.y);
    vec3 through=refract(-eye,faceforward(n,-eye,n),.752);
    vec2 bent=plane+.36*through.xz;
    float wave=sin(plane.x*3.7+t*1.1)+.48*sin(plane.x*7.3-t*.92);
    float line=1.-smoothstep(.0,.027+fwidth(h),abs(1.-h-.016-.005*wave));
    float under=exp(-9.*(1.-h));
    float lace=caustics((bent+vec2(.29,-.14)*wp.y)*vec2(1.18,1.85),t);
    float stripes=bent.x-.35*wp.y+.135*sin(bent.x*2.+t*.49);
    float fan=pow(.5+.5*cos(stripes*3.8+t*.38),5.)*
              (.46+.54*pow(.5+.5*cos(stripes*9.3-t*.65),2.));
    vec3 back=mix(deep,lagoon,pow(h,1.48));
    back=mix(back,vec3(.24,.98,.88),clamp((.15+.49*h)*fan+under*.35+lace*(.12+.34*under),0.,.82));
    vec3 reflected=reflect(-eye,n);
    float sky=plane.x*.18+wp.y*.074+dot(reflected,vec3(.76,.18,.48))+.066*sin(plane.x*.78);
    float band=abs(fract(sky+.009*wave*under)-.5);
    float shine=(1.-smoothstep(.012,.056,band))*.31+
                (1.-smoothstep(.003,.012,abs(band-.076)))*.48;
    shine*=.48+.52*smoothstep(.25,1.,h);
    vec3 front=mix(deep,lagoon,.39+.61*h);
    float spark=clamp(shine+rim*.56+line*.92+under*(.18+lace*.6)+lace*.12,0.,1.);
    front=mix(front,vec3(.78,1.,.98),spark);
    float opacity=.16+.14*(1.-h)+.52*spark+.09*rim;
    gl_FragColor=vec4(mix(front,back,rear),mix(min(opacity,.87),.89-.12*h,rear));
    #include <colorspace_fragment>
  }
`;

// Use the reflected direction of a moving normal to pick out the skylight.
// The top stays clear between glints for overhead and Studio views.
const surfaceFragment=waterHeader+`
  uniform vec3 lagoon;
  void main(){
    vec2 q=wp.xz;
    vec2 swell=sin(q*vec2(2.9,4.1)+q.yx*1.8+vec2(.81,-.92)*t);
    vec2 slope=.115*swell+.062*sin(q*8.1+q.yx*4.3+swell*1.7+t*1.24)
                          +.025*cos(q.yx*17.+swell*2.1-t*1.63);
    vec3 n=normalize(vec3(slope.x,1.,slope.y)),v=viewDir(wp);
    vec3 r=reflect(-v,n);
    float fres=pow(1.-clamp(abs(dot(n,v)),0.,1.),3.);
    float sun=clamp(dot(r,normalize(vec3(-.46,.8,.38))),0.,1.);
    float bright=pow(sun,120.)+.30*pow(sun,14.);
    float skim=1.-smoothstep(.012,.067,abs(r.z+.31*r.x+.24));
    float lace=caustics(q*1.32+slope*.33,t);
    float glint=clamp(bright+.31*skim+lace*.59+.38*fres,0.,1.);
    vec3 water=mix(lagoon,vec3(.05,.86,.78),.33+.16*(swell.x+swell.y));
    gl_FragColor=vec4(mix(water,vec3(.94,1.,.96),glint),.26+.63*glint+.10*fres);
    #include <colorspace_fragment>
  }
`;

const bedFragment=waterHeader+`
  void main(){
    vec2 uv=wp.xz*1.16;
    float light=caustics(uv,t);
    float fleck=caustics(uv.yx*1.73+vec2(3.,5.),t*.78);
    float focus=smoothstep(.08,.8,light+.29*fleck);
    vec3 c=mix(vec3(.012,.32,.45),vec3(.4,.99,.88),smoothstep(.01,.46,light+.28*fleck));
    gl_FragColor=vec4(mix(c,vec3(1.,1.,.84),focus),.38+.51*focus);
    #include <colorspace_fragment>
  }
`;

// Integrate a bundle of sunbeams along the view ray inside a sheared
// cylinder. Clipping both caps keeps the light out of the air and the tiles.
const beamVertex=`
  varying vec3 entry,ray;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);
    entry=position;
    ray=inverse(mat3(modelViewMatrix))*(isOrthographic?vec3(0.,0.,-1.):mv.xyz);
    gl_Position=projectionMatrix*mv;
  }
`;
const beamFragment=`
  uniform float t,phase;
  varying vec3 entry,ray;
  void main(){
    vec3 dir=normalize(ray);
    // Positive root of the intersection with the unit cylinder.
    float b=dot(entry.xz,dir.xz);
    float a=max(.00001,dot(dir.xz,dir.xz));
    float side=(sqrt(max(0.,b*b+a*(1.-dot(entry.xz,entry.xz))))-b)/a;
    float cap=(.5-sign(dir.y)*entry.y)/max(.00001,abs(dir.y));
    float span=min(side,cap);
    float tau=t*.61+phase;
    vec2 drift=.11*vec2(sin(tau),cos(tau*1.31));
    float glow=0.;
    for(int i=0;i<5;i++){
      vec3 p=entry+dir*(span*(float(i)+.5)*.2);
      float depth=clamp(.5-p.y,0.,1.);
      vec2 offset=p.xz-drift;
      vec2 q=offset/(.32+.55*depth);
      float wide=exp(-dot(q,q)*3.7);
      vec2 line=q-vec2(.28,-.06);
      float core=exp(-dot(line,line)*24.);
      float silk=.5+.5*cos(18.*q.x+5.*q.y+tau*.7);
      glow+=(wide*(.68+.32*silk)+.48*core)*(1.-.7*depth);
    }
    float strength=glow*.2*span*(.62+.12*sin(tau*1.67));
    gl_FragColor=vec4(.58,1.,.89,min(.48,strength));
    #include <colorspace_fragment>
  }
`;

// Match the rounded bases and curved display cases. Analytic normals avoid
// a seam at the junction of each long planar face and its rounded corners.
function enclosure(w,d,r,bottom,top){
  const outline=[],positions=[],normals=[],uv=[],indices=[];
  const x=w/2-r,z=d/2-r;
  for(const [cx,cz,start] of [[x,-z,-1],[x,z,0],[-x,z,1],[-x,-z,2]]){
    for(let i=0;i<=10;i++){
      if(x===0&&z===0&&i===10)continue;
      const a=(start+i/10)*Math.PI/2,nx=Math.cos(a),nz=Math.sin(a);
      const px=cx+r*nx,pz=cz+r*nz,k=outline.length*2;
      outline.push(new THREE.Vector2(px,-pz));
      positions.push(px,bottom,pz,px,top,pz);
      normals.push(nx,0,nz,nx,0,nz);
      uv.push(0,0,0,1);
      if(k)indices.push(k-2,k-1,k,k-1,k+1,k);
    }
  }
  const k=positions.length/3;
  indices.push(k-2,k-1,0,k-1,1,0);
  const wall=new THREE.BufferGeometry();
  wall.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  wall.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  wall.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  wall.setIndex(indices);
  const cap=new THREE.ShapeGeometry(new THREE.Shape(outline));
  cap.rotateX(-Math.PI/2);
  return {wall,cap};
}

const habitats=new Set(["aqSharkTank","aqGreatReefTank","aqDeepRayTank",
  "aqTropicalTank","aqJellyTower","aqTouchPool","aqBasaltSpire"]);

// Project the same moving light onto the animals themselves. These materials
// are created per visit. Sharing the clock keeps the pattern anchored to the
// water as bodies, fins and tails turn independently.
function lightSwimmers(room,timeUniform,panorama){
  const wildlife=room.children.find(child=>child.userData.aeroWildlife);
  if(!wildlife||!panorama)return;
  const materials=new Set();
  wildlife.traverse(o=>{
    if(o.isMesh&&o.material.isMeshBasicMaterial&&!o.material.transparent)materials.add(o.material);
  });
  for(const material of materials){
    material.onBeforeCompile=shader=>{
      shader.uniforms.aeroTime=timeUniform;
      shader.uniforms.tankMatrix={value:panorama.tank.matrixWorld};
      shader.uniforms.tankHalf={value:panorama.half};
      shader.uniforms.tankCentreY={value:panorama.centreY};
      shader.vertexShader=`
        uniform mat4 tankMatrix;
        uniform vec3 tankHalf;
        uniform float tankCentreY;
        varying vec3 aeroWorld;
        varying float waterPath;
      `+shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        aeroWorld=(modelMatrix*vec4(transformed,1.)).xyz;
        // Approximate the panorama by its box. Measure to the first pane
        // (or surface) towards the eye, never all the way to the camera.
        mat4 intoTank=inverse(tankMatrix);
        vec3 pos=(intoTank*vec4(aeroWorld,1.)).xyz-vec3(0.,tankCentreY,0.);
        waterPath=0.;
        if(all(lessThan(abs(pos),tankHalf))){
          vec3 eye=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):cameraPosition-aeroWorld;
          vec3 dir=normalize(mat3(intoTank)*eye);
          vec3 path=(tankHalf-sign(dir)*pos)/max(abs(dir),vec3(.0001));
          waterPath=min(min(path.x,path.y),path.z);
        }
      `);
      shader.fragmentShader=`varying vec3 aeroWorld;
        varying float waterPath;
        uniform float aeroTime;
        ${optics}
      `+shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec2 focusUV=(aeroWorld.xz+vec2(.32,-.14)*(aeroWorld.y-.477))*1.16;
        float sunPatch=caustics(focusUV,aeroTime);
        vec3 face=cross(dFdx(aeroWorld),dFdy(aeroWorld));
        float up=max(0.,face.y/max(length(face),.00000001));
        float scatter=(.13+.41*up)*sunPatch;
        outgoingLight+=scatter*vec3(.52,.91,.86)*sqrt(max(outgoingLight,vec3(0.)));
        vec3 transmission=exp(-vec3(.102,.055,.036)*waterPath);
        outgoingLight=mix(vec3(.007,.32,.53),outgoingLight,transmission);
        #include <opaque_fragment>
      `);
    };
  }
}

export function addAeroWater({group,plan,g,m,mesh,timeUniform}){
  const props=plan.props.filter(p=>habitats.has(p.type)).map(homePropSpec);
  const columns=props.filter(p=>p.type==="aqBasaltSpire");
  const addDiffuser=addAeroTowers({group,columns,g,m,mesh,timeUniform,optics});
  let panorama;
  const shader=(fragmentShader,values={},side=THREE.FrontSide,vertexShader=waterVertex)=>{
    const uniforms={t:timeUniform};
    for(const [key,value] of Object.entries(values))uniforms[key]={value};
    return m(new THREE.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,side,transparent:true,depthWrite:false,toneMapped:false,
    }));
  };
  const bed=shader(bedFragment);
  const beamGeo=g(new THREE.CylinderGeometry(1,1,1,24));
  for(const p of props){
    const tower=p.type==="aqBasaltSpire",jelly=p.type==="aqJellyTower";
    const shark=p.type==="aqSharkTank",pool=p.type==="aqTouchPool";
    const reef=p.type==="aqGreatReefTank",rays=p.type==="aqDeepRayTank";
    const tank=new THREE.Group();
    tank.name="Tidal Wave / "+p.type+" water";
    tank.position.set(p.x,p.y??0,p.z);
    tank.rotation.y=p.heading??0;
    group.add(tank);

    const size=tower?Math.min(p.w,p.d)*.43:jelly?p.w*.46:0;
    const corner=shark?Math.min(p.d*.282,p.w*.113):pool ? .52 : Math.min(p.d*.37,p.w*.16);
    const halfSize=size?new THREE.Vector2(size,size):new THREE.Vector2(p.w/2,p.d/2);
    const reach=tower?2.12:shark?2.24:pool?1.32:1.56;
    const frontOnly=tower||shark||pool?0:1;
    const orchid=jelly&&p.variant==="pink";
    const tint=new THREE.Color(jelly?(orchid?"#583194":"#224799"):reef?"#00b6a6":"#009eca");
    const spill=shader(spillFragment,{halfSize,radius:size||corner,reach,frontOnly,tint});
    const footprint=g(new THREE.PlaneGeometry(2*(halfSize.x+reach),2*(halfSize.y+reach)));
    footprint.rotateX(-Math.PI/2);
    // Moon Jelly has a shaded tile surface above the courtyard cloud layer.
    // Its light pools must also draw behind the transparent animals.
    mesh(tank,footprint,spill,0,jelly ? .025 : .015,0).renderOrder=jelly ? -.9 : 1.6;
    if(tower)continue;

    const bottom=shark ? .477 : jelly ? .41 : pool ? .465 : rays ? .476 : .546;
    const top=p.h-(jelly ? .184 : pool ? .128 : shark ? .225 : .24);
    const inset=pool ? .45 : .10;
    const w=jelly?p.w*.87:p.w-inset,d=jelly?w:p.d-inset;
    const radius=jelly?w/2:pool ? .41 : corner-.05;
    if(shark)panorama={tank,half:new THREE.Vector3(w/2,(top-bottom)/2,d/2),centreY:(top+bottom)/2};
    const {wall,cap}=enclosure(w,d,radius,bottom,top);
    g(wall);g(cap);
    const lagoon=new THREE.Color(jelly?p.light.color:reef||pool?"#13dcb8":"#08cdeb");
    const deep=new THREE.Color(jelly?(orchid?"#39106f":"#121c68"):reef?"#005164":"#003766");
    if(!pool){
      const rear=shader(glassFragment,{lagoon,deep,rear:1},THREE.BackSide);
      const front=shader(glassFragment,{lagoon,deep,rear:0});
      // Jellyfish are themselves translucent and render at order zero.
      mesh(tank,wall,rear).renderOrder=jelly?-.5:1.85;
      mesh(tank,wall,front).renderOrder=4.3;
      if(rays||p.type==="aqTropicalTank"){
        // This case has an opaque blue backing inset from the real glass.
        const background=g(new THREE.PlaneGeometry(w-radius*1.1,top-bottom));
        background.rotateY(Math.PI);
        mesh(tank,background,rear,0,(bottom+top)*.5,-d/2+.145).renderOrder=1.86;
      }
    }
    mesh(tank,cap,bed,0,bottom,0).renderOrder=jelly ? -.8 : 1.75;
    mesh(tank,cap,shader(surfaceFragment,{lagoon}),0,top,0).renderOrder=3.65;
    if(pool||jelly)continue;

    const height=top-bottom;
    const outlets=shark?[-.375,-.17,.12,.37]:reef||rays?[-.32,.28]:[-.29];
    for(const x of outlets){
      addDiffuser(tank,x*w,bottom+.07,-d*.245,Math.min(.37,.16*d),height-.07);
    }
    const count=shark?9:reef||rays?3:1;
    for(let i=0;i<count;i++){
      const phase=i*2.4+p.x*.43+p.z*.67;
      const spread=shark?1.1+.39*Math.sin(phase):d*.28;
      const x=((i+.5)/count-.5)*w*.91;
      const z=shark?Math.sin(phase)*d*.24:Math.sin(phase)*d*.063;
      const beam=mesh(tank,beamGeo,shader(beamFragment,{phase},THREE.FrontSide,beamVertex),x,bottom+height/2,z);
      // Keep the slant consistent with the mall sun across rotated bays.
      const a=tank.rotation.y,c=Math.cos(a),s=Math.sin(a);
      beam.matrixAutoUpdate=false;
      beam.matrix.set(spread,(-.32*c-.14*s)*height,0,x,
                      0,height,0,beam.position.y,
                      0,(.14*c-.32*s)*height,spread,z,
                      0,0,0,1);
      beam.matrixWorldNeedsUpdate=true;
      beam.renderOrder=3.1;
    }
  }
  lightSwimmers(group.parent,timeUniform,panorama);
}
