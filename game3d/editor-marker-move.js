// Keep the actual live marker (never rebuild it on pointerdown) and separate
// its render pose from the final authored edit.
export class EditorMarkerMove {
  constructor(placePreview) { this.placePreview=placePreview; this.gesture=null; }

  begin(pointerId, scope, marker, ground, pointer) {
    if (this.gesture || !marker || !ground || scope == null) return false;
    this.gesture={
      pointerId,scope,marker,startX:marker.x,startZ:marker.z,fromX:ground.x,fromZ:ground.z,
      clientX:pointer?.clientX,clientY:pointer?.clientY,
      x:marker.x,z:marker.z,
    };
    return true;
  }

  update(pointerId,scope,ground,pointer) {
    const d=this.gesture;
    if (!d || d.pointerId!==pointerId || d.scope!==scope || !ground) return false;
    if (d.x===d.startX && d.z===d.startZ &&
        Math.hypot(pointer?.clientX-d.clientX,pointer?.clientY-d.clientY)<3) return false;
    const dx=ground.x-d.fromX, dz=ground.z-d.fromZ;
    const zero=Math.hypot(dx,dz)<.01;
    const x=zero ? d.startX : Math.round((d.startX+dx)*100)/100;
    const z=zero ? d.startZ : Math.round((d.startZ+dz)*100)/100;
    if (x===d.x && z===d.z) return false;
    d.x=x;d.z=z;
    this.placePreview(d.marker,x,z);
    return true;
  }

  finish(pointerId,scope) {
    const d=this.gesture;
    if (!d || d.pointerId!==pointerId) return null;
    if (d.scope!==scope) { this.cancel(pointerId);return null; }
    this.gesture=null;
    return d.x!==d.startX || d.z!==d.startZ ? d : null;
  }

  cancel(pointerId) {
    const d=this.gesture;
    if (!d || pointerId!=null && d.pointerId!==pointerId) return false;
    this.gesture=null;
    if (d.x!==d.startX || d.z!==d.startZ) this.placePreview(d.marker,d.startX,d.startZ);
    return true;
  }
}
