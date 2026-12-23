// A studio recolor replaces a complete model. Detached damage parts may have
// been reparented directly to the scene, and high-detail overlays own their own
// texture maps; restore ownership before disposing either model.
export function releaseStudioCarModel(entry,scene,bikeLightRigs){
  entry.deformation?.reset?.();
  bikeLightRigs.delete(entry.carId);
  if(entry.detailed){
    entry.detailed.group.removeFromParent();
    entry.detailed.dispose();
  }
  scene.remove(entry.group);
  entry.dispose?.();
  if(entry.lowPolyClone){
    scene.remove(entry.lowPolyClone.group);
    entry.lowPolyClone.dispose?.();
  }
  entry.deformation=null;entry.detailed=null;entry.lowPolyClone=null;
  entry.nightLights=null;entry.mountedLights=null;
}
