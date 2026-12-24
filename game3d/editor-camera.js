export const EDITOR_CAMERA_MIN_HALF_H = 1;
export const EDITOR_CAMERA_MAX_HALF_H = 600;
export const DEFAULT_EDITOR_CAMERA = Object.freeze({
  x:0,y:0,z:2,azimuth:.08,elevation:.72,halfH:76,
});

export function editorCameraPose(cam) {
  const {target:{x,y,z},azimuth,elevation,halfH}=cam;
  return {x,y,z,azimuth,elevation,halfH};
}

function validatedPose(value, fallback = DEFAULT_EDITOR_CAMERA) {
  const number = key => Number.isFinite(value?.[key]) ? value[key] : fallback[key];
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
  return {
    x:number("x"),y:number("y"),z:number("z"),azimuth:number("azimuth"),
    elevation:clamp(number("elevation"),.25,1.45),
    halfH:clamp(number("halfH"),EDITOR_CAMERA_MIN_HALF_H,EDITOR_CAMERA_MAX_HALF_H),
  };
}

export function applyEditorCameraPose(cam, pose) {
  cam.target.set(pose.x,pose.y,pose.z);
  cam.azimuth=pose.azimuth;
  cam.elevation=pose.elevation;
  cam.halfH=pose.halfH;
}

const PRESETS = {
  overview: DEFAULT_EDITOR_CAMERA,
  iso: {azimuth:Math.PI/4,elevation:.72,halfH:22},
  top: {azimuth:0,elevation:1.45,halfH:42},
};

export function setEditorCameraView(cam, name) {
  if (!Object.hasOwn(PRESETS,name)) return;
  applyEditorCameraPose(cam,{...editorCameraPose(cam),...PRESETS[name]});
}

export function projectEditorCamera(camera, cam, width, height) {
  const aspect = width / Math.max(1,height);
  camera.left=-cam.halfH*aspect; camera.right=cam.halfH*aspect;
  camera.top=cam.halfH; camera.bottom=-cam.halfH;
  camera.updateProjectionMatrix();
  const dist = 260;
  camera.position.set(
    cam.target.x+dist*Math.cos(cam.elevation)*Math.sin(cam.azimuth),
    cam.target.y+dist*Math.sin(cam.elevation),
    cam.target.z+dist*Math.cos(cam.elevation)*Math.cos(cam.azimuth),
  );
  camera.lookAt(cam.target);
  // Screen-space editor overlays read this before the color pass.
  camera.updateMatrixWorld();
}

export class EditorCameraMemory {
  #saved = new Map();
  #pending = null;
  #timer = null;

  constructor({ key, storage=()=>globalThis.localStorage, setTimer=(callback,ms)=>setTimeout(callback,ms), clearTimer=id=>clearTimeout(id), delay=500 }) {
    Object.assign(this,{key,storage,setTimer,clearTimer,delay});
  }

  #cancel() {
    if (this.#timer!==null) this.clearTimer(this.#timer);
    this.#timer=null;
    const pending=this.#pending;
    this.#pending=null;
    return pending;
  }

  #write(mapId, json) {
    if (!mapId || this.#saved.get(mapId)===json) return false;
    try {
      const storage=this.storage();
      if (!storage) return false;
      storage.setItem(this.key(mapId),json);
      this.#saved.set(mapId,json);
      return true;
    } catch { return false; }
  }

  schedule(mapId, pose) {
    if (!mapId) return;
    const owed=this.#cancel();
    if (owed && owed.mapId!==mapId) this.#write(owed.mapId,owed.json);
    const pending=this.#pending={mapId,json:JSON.stringify(validatedPose(pose))};
    this.#timer=this.setTimer(()=>{
      if (pending!==this.#pending) return;
      this.#cancel();
      this.#write(pending.mapId,pending.json);
    },this.delay);
  }

  flush(mapId, pose) {
    const pending=this.#cancel();
    if (pending && (!mapId || pending.mapId!==mapId || !pose)) this.#write(pending.mapId,pending.json);
    if (mapId && pose) this.#write(mapId,JSON.stringify(validatedPose(pose)));
  }

  restore(mapId) {
    this.flush();
    try {
      const raw=this.storage()?.getItem(this.key(mapId));
      const pose=validatedPose(raw ? JSON.parse(raw) : null);
      if (raw===JSON.stringify(pose)) this.#saved.set(mapId,raw);
      else this.#saved.delete(mapId);
      return pose;
    } catch {
      this.#saved.delete(mapId);
      return {...DEFAULT_EDITOR_CAMERA};
    }
  }
}
