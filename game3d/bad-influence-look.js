import * as THREE from "three";
import { forEachNightLedStrip } from "./landmark-nightlife-furniture.js";

// Bad Influence's lighting rig is decorative and entirely room-local. No
// extra light objects, scene renders, reflection buffers, or shadow passes.
const ACTOR_LIGHT = /* glsl */ `
  vec3 clubN = inverseTransformDirection(normal, viewMatrix);
  vec3 clubView = normalize(vViewPosition);
  float clubEdge = 1.0 - max(dot(normal, clubView), 0.0);
  float clubDance = 1.0 - smoothstep(4.3, 9.1, abs(vClubWorld.x));
  float clubVIP = (1.0 - smoothstep(-11.0, -7.5, vClubWorld.x))
    * smoothstep(-6.4, -4.1, vClubWorld.z) * (1.0 - smoothstep(3.5, 5.8, vClubWorld.z));
  float clubDJ = clubDance * (1.0 - smoothstep(-6.8, -4.1, vClubWorld.z));
  float clubFill = .27 + .24 * max(dot(clubN, vec3(-.25,.50,.83)), 0.0);
  float clubPink = max(dot(clubN, vec3(-.86,.31,-.40)), 0.0);
  float clubCyan = max(dot(clubN, vec3(.87,.28,-.39)), 0.0);
  float clubRim = .23 + .95 * clubEdge * clubEdge;
  vec3 clubBase = diffuseColor.rgb;
  vec3 clubTint = mix(vec3(.87,.57,.46), vec3(1.0,.64,.28), clubVIP);
  totalEmissiveRadiance += clubBase * (clubTint * clubFill * (.65 + .35 * clubDance)
    + vec3(.29,.075,.23) * clubDJ + vec3(.11,.045,.009) * clubVIP);
  totalEmissiveRadiance += (clubBase + .024) * clubRim * (.3 + .7 * clubDance)
    * (vec3(.63,.10,.36) * clubPink + vec3(.06,.48,.58) * clubCyan);
`;

function actorMaterials() {
  const owners = new Map(), copies = new Map();
  function bind(built) {
    if (!built?.group || owners.has(built)) return;
    const changed = [], used = new Set();
    const replace = original => {
      if (!original?.emissive || !(original.isMeshLambertMaterial || original.isMeshStandardMaterial ||
          original.isMeshPhongMaterial)) return original;
      let record = copies.get(original);
      if (!record) {
        const material = original.clone();
        const priorKey = original.customProgramCacheKey();
        material.onBeforeCompile = (shader, renderer) => {
          original.onBeforeCompile(shader, renderer);
          shader.vertexShader = "varying vec3 vClubWorld;\n" + shader.vertexShader.replace(
            "#include <worldpos_vertex>", "#include <worldpos_vertex>\n vClubWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
          shader.fragmentShader = "varying vec3 vClubWorld;\n" + shader.fragmentShader.replace(
            "#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + ACTOR_LIGHT);
        };
        material.customProgramCacheKey = () => priorKey + "|bad-influence-actor-v1";
        copies.set(original, record = {material, count:0});
      }
      if (!used.has(original)) { used.add(original); record.count++; }
      return record.material;
    };
    built.group.traverse(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.material) return;
      const original = mesh.material;
      const material = Array.isArray(original) ? original.map(replace) : replace(original);
      if (Array.isArray(original) ? material.some((m,i) => m !== original[i]) : material !== original) {
        changed.push({mesh, original});
        mesh.material = material;
      }
    });
    const dispose = built.dispose;
    const release = () => {
      if (!owners.delete(built)) return;
      if (built.dispose === wrappedDispose) built.dispose = dispose;
      for (const {mesh, original} of changed) mesh.material = original;
      for (const original of used) {
        const record = copies.get(original);
        if (--record.count === 0) { record.material.dispose(); copies.delete(original); }
      }
    };
    const wrappedDispose = () => { release(); dispose.call(built); };
    built.dispose = wrappedDispose;
    owners.set(built, release);
  }
  return { bind, release: built => owners.get(built)?.(),
    each: fn => owners.forEach((release, built) => fn(built.group)),
    dispose: () => { for (const release of owners.values()) release(); } };
}

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vBeamN;
  varying vec3 vBeamEye;
  varying vec2 vBeamUV;
  void main() {
    vBeamUV = uv;
    vBeamN = normalize(normalMatrix * normal);
    vec4 p = modelViewMatrix * vec4(position,1.0);
    vBeamEye = normalize(-p.xyz);
    gl_Position = projectionMatrix * p;
  }`;
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 tint;
  varying vec3 vBeamN;
  varying vec3 vBeamEye;
  varying vec2 vBeamUV;
  void main() {
    float axial = smoothstep(.02,.16,vBeamUV.y) * (1.0 - smoothstep(.68,1.0,vBeamUV.y));
    float facing = abs(dot(normalize(vBeamN),normalize(vBeamEye)));
    gl_FragColor = vec4(tint, .17 * axial * facing * facing);
  }`;
const STRIP_VERTEX = /* glsl */ `
  uniform vec4 eqLow;
  uniform vec4 eqHigh;
  attribute float stripBand;
  attribute float stripSegments;
  varying float vCool;
  varying float vLevel;
  varying float vSegments;
  varying vec2 vStripUV;
  float bandValue(vec4 levels,float i) {
    if (i<.5) return levels.x;
    if (i<1.5) return levels.y;
    if (i<2.5) return levels.z;
    return levels.w;
  }
  void main() {
    vCool = 1.0 - step(3.5,stripBand);
    vLevel = vCool>.5 ? bandValue(eqLow,stripBand) : bandValue(eqHigh,stripBand-4.0);
    vSegments = stripSegments;
    vStripUV = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const STRIP_FRAGMENT = /* glsl */ `
  varying float vCool;
  varying float vLevel;
  varying float vSegments;
  varying vec2 vStripUV;
  void main() {
    float x = abs(vStripUV.x-.5);
    float slot = min(vStripUV.y * vSegments,vSegments-.001);
    float segment = floor(slot);
    float y = fract(slot);
    float grid = smoothstep(.10,.16,y) * (1.0-smoothstep(.81,.88,y));
    // Meter height is bottom-up. Fade only the leading cell so fast
    // transients don't strobe the whole wall or blur the segment breaks.
    float lit = smoothstep(segment+.12,segment+.52,vLevel*vSegments);
    float body = (1.0-smoothstep(.185,.23,x))*grid;
    float halo = (1.0-smoothstep(.12,.49,x))*grid*lit;
    vec3 tint = mix(vec3(1.0,.125,.52),vec3(.075,.58,1.0),vCool);
    vec3 lamp = mix(tint,vec3(1.0),lit*.21) * (.073+.93*lit);
    gl_FragColor = vec4(lamp,max(body,halo*.56));
    #include <colorspace_fragment>
  }`;

function buildReactiveWall(visual, props, keep, eqLow, eqHigh) {
  const strips=[];
  for(const p of props) {
    if(!p.reactiveLedWall) continue;
    const n=Math.max(5,Math.round(p.w/.42));
    // Pair the two frequency banks across the wall, mirrored around the DJ,
    // so both colors are visible without identical adjacent meter heights.
    const bandOrder=[0,4,1,5,2,6,3,7];
    forEachNightLedStrip(p,(i,x,height,step)=>{
      const band=bandOrder[Math.min(i,n-1-i)%bandOrder.length];
      strips.push({p,x,height,step,band,segments:Math.max(4,Math.round(height/.175))});
    });
  }
  if(!strips.length) return null;
  const geometry=keep(new THREE.PlaneGeometry(1,1));
  geometry.setAttribute("stripBand",new THREE.InstancedBufferAttribute(Float32Array.from(strips,s=>s.band),1));
  geometry.setAttribute("stripSegments",new THREE.InstancedBufferAttribute(Float32Array.from(strips,s=>s.segments),1));
  const material=keep(new THREE.ShaderMaterial({
    uniforms:{eqLow,eqHigh}, vertexShader:STRIP_VERTEX, fragmentShader:STRIP_FRAGMENT,
    transparent:true, depthWrite:false,
  }));
  const mesh=new THREE.InstancedMesh(geometry,material,strips.length);
  mesh.name="Bad Influence · music-reactive wall strips";
  mesh.layers.set(1);
  const m=new THREE.Object3D();
  strips.forEach(({p,x,height,step},i)=>{
    const heading=p.heading??0, c=Math.cos(heading), s=Math.sin(heading);
    m.position.set(p.x+x*c+.113*s,(p.y??0)+.14+height/2,p.z-x*s+.113*c);
    m.rotation.y=heading;
    m.scale.set(step*.72,height,1);
    m.updateMatrix();
    mesh.setMatrixAt(i,m.matrix);
  });
  mesh.computeBoundingSphere();
  visual.add(mesh);
  return mesh;
}

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vClubFloor;
  void main() {
    vClubFloor = (modelMatrix * vec4(position,1.0)).xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
  }`;
const FLOOR_FRAGMENT = /* glsl */ `
  uniform vec4 area;
  uniform vec2 spotA;
  uniform vec2 spotB;
  uniform vec2 tileCount;
  uniform vec2 musicPulse;
  varying vec2 vClubFloor;
  float pool(vec2 delta) {
    float d = max(0.0, 1.0 - dot(delta, delta));
    return d*d;
  }
  void main() {
    vec2 p = vClubFloor;
    vec2 uv = (p - area.xy) / area.zw + .5;
    float fade = smoothstep(0.0,.045,min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y)));
    vec2 tiles = fract(uv * tileCount);
    float grout = smoothstep(.015,.055,min(min(tiles.x,tiles.y),min(1.-tiles.x,1.-tiles.y)));
    float fresnel = 1.0 - abs(normalize(cameraPosition - vec3(p.x,.02,p.y)).y);
    float depth = (1.0-uv.y) * (1.0-uv.y);
    // Broken, vertically stretched reflections of the LED bars. Tile seams
    // interrupt the highlights, so the floor reads as gloss instead of glass.
    float column = uv.x * 24.0 + uv.y * (uv.x - .5) * 2.4;
    float strip = (1.0-smoothstep(.025,.29,abs(fract(column)-.5))) * depth * fresnel;
    vec3 neon = mix(vec3(1.0,.17,.62),vec3(.12,.77,1.0),step(.5,fract(floor(column)*.37)));
    vec3 reflected = neon * strip * (.20 + .23 * max(musicPulse.x,musicPulse.y));
    reflected += vec3(1.0,.23,.67) * pool((p-spotA)/vec2(1.22,1.66)) * .24;
    reflected += vec3(.12,.82,1.0) * pool((p-spotB)/vec2(1.22,1.66)) * .27;
    gl_FragColor = vec4(reflected,fade*grout);
  }`;
const GHOST_VERTEX = /* glsl */ `
  varying vec2 vClubUV;
  varying vec2 vClubXZ;
  void main() {
    vClubUV=uv;
    vec4 p = modelMatrix * instanceMatrix * vec4(position,1.);
    vClubXZ=p.xz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;
const GHOST_FRAGMENT = /* glsl */ `
  uniform vec4 area;
  varying vec2 vClubUV;
  varying vec2 vClubXZ;
  void main() {
    vec2 uv=(vClubXZ-area.xy)/area.zw+.5;
    float edge=smoothstep(0.,.065,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    // Feet at one end, diffuse body and head fading into the tile.
    float x=abs(vClubUV.x-.5);
    float y=vClubUV.y;
    float w=.11+.23*smoothstep(.22,.57,y)-.11*smoothstep(.69,.80,y);
    float body=(1.-smoothstep(w*.52,w,x))*(1.-smoothstep(.60,.94,y));
    float feet=1.-smoothstep(.07,.13,abs(x-.095));
    body*=mix(feet,1.,smoothstep(.18,.33,y))*smoothstep(.015,.11,y);
    gl_FragColor=vec4(mix(vec3(.37,.19,.49),vec3(.15,.38,.50),uv.x),body*edge*.11);
  }`;

export function buildBadInfluenceLook(group, props, motion) {
  const actors = actorMaterials();
  let localNpc = null;
  const resources = [];
  const keep = object => (resources.push(object), object);
  const visual = new THREE.Group();
  visual.name = "Bad Influence · dance floor light rig";
  group.add(visual);
  const musicPulse = {value:new THREE.Vector2()};
  const eqLow = {value:new THREE.Vector4(0,0,0,0)}, eqHigh = {value:new THREE.Vector4(0,0,0,0)};
  const wall=buildReactiveWall(visual,props,keep,eqLow,eqHigh);
  const dance = props.find(p => p.type === "nightDanceTiles");
  const area = {value:new THREE.Vector4(dance.x,dance.z,dance.w,dance.d)};
  const spots = [{value:new THREE.Vector2(-2,-2)}, {value:new THREE.Vector2(2,-2)}];
  const plane = keep(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2));
  const floor = new THREE.Mesh(plane,keep(new THREE.ShaderMaterial({
    uniforms:{area,musicPulse,spotA:spots[0],spotB:spots[1],
      tileCount:{value:new THREE.Vector2(Math.max(4,Math.round(dance.w/.68)),Math.max(4,Math.round(dance.d/.68)))}},
    vertexShader:FLOOR_VERTEX,
    fragmentShader:FLOOR_FRAGMENT,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,
  })));
  floor.position.set(dance.x,.030,dance.z);
  floor.scale.set(dance.w,1,dance.d);
  floor.layers.set(1); floor.renderOrder=2; visual.add(floor);
  const ghost = motion ? new THREE.InstancedMesh(plane,keep(new THREE.ShaderMaterial({
    uniforms:{area},vertexShader:GHOST_VERTEX,fragmentShader:GHOST_FRAGMENT,transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending,
  })),32) : null;
  if (ghost) {
    ghost.count=0; ghost.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ghost.frustumCulled=false; ghost.layers.set(1); ghost.renderOrder=3; visual.add(ghost);
  }
  const cone = keep(new THREE.CylinderGeometry(.035,1,1,12,1,true).translate(0,-.5,0));
  const beams=props.filter(p=>p.type==="nightLightRig" && p.z < -5).slice(0,2).map((rig,i)=>{
    const beam = new THREE.Mesh(cone,keep(new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(i ? "#63f1ff" : "#ff62bd")}},
      vertexShader:BEAM_VERTEX,fragmentShader:BEAM_FRAGMENT,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    })));
    beam.layers.set(1);
    beam.position.set(rig.x,rig.y,rig.z);
    visual.add(beam);
    return beam;
  });
  const up = new THREE.Vector3(0,1,0), ray = new THREE.Vector3(), pos = new THREE.Vector3();
  const matrix = new THREE.Object3D();
  function update(time) {
    beams.forEach((beam,i)=>{
      const x = (i ? -1 : 1) * 1.6 + Math.sin(time*.45+i*2.3)*1.94;
      const z = -1.3 + Math.cos(time*.36+i*1.7)*1.84;
      spots[i].value.set(x,z);
      ray.set(beam.position.x-x,beam.position.y-.04,beam.position.z-z);
      const len=ray.length();
      beam.quaternion.setFromUnitVectors(up,ray.multiplyScalar(1/len));
      beam.scale.set(.84,len,.84);
    });
  }
  update(0);
  return { update,
    setMusicPulse(pulse) {
      musicPulse.value.set(pulse?.bass??0,pulse?.accent??0);
      if (pulse?.bands) {
        eqLow.value.fromArray(pulse.bands);
        eqHigh.value.fromArray(pulse.bands,4);
      } else {
        eqLow.value.set(0,0,0,0);
        eqHigh.value.set(0,0,0,0);
      }
    },
    bindActor:actors.bind,
    clearPlayer(){ actors.release(localNpc);localNpc=null; },
    updateActors(entries,player,camera) {
      const next = player?.npc ?? null;
      if (localNpc!==next) { actors.release(localNpc); localNpc=next; }
      if (localNpc) actors.bind(localNpc);
      for (const {built} of entries??[]) if (built.group.visible) actors.bind(built);
      if (!camera || !ghost) return;
      let count=0;
      actors.each(root=>{
        if(count>=32 || !root.visible || !root.parent?.visible) return;
        root.getWorldPosition(pos);
        if(Math.abs(pos.x-dance.x)>dance.w/2 || Math.abs(pos.z-dance.z)>dance.d/2) return;
        const angle=Math.atan2(camera.x-pos.x,camera.z-pos.z);
        matrix.rotation.y=angle+Math.PI;
        matrix.position.set(pos.x+Math.sin(angle)*.43,.034,pos.z+Math.cos(angle)*.43);
        matrix.scale.set(.78,1,1.06);
        matrix.updateMatrix();
        ghost.setMatrixAt(count++,matrix.matrix);
      });
      ghost.count=count;
      if(count) ghost.instanceMatrix.needsUpdate=true;
    },
    dispose() {
      actors.dispose();
      visual.removeFromParent();
      ghost?.dispose();wall?.dispose();
      for (const resource of resources) resource.dispose();
    },
  };
}
