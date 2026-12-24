// Read live authored data on every query: no persistent index or stale terrain cache.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function editorBeachPoint(x,z,terrain) {
  const strokes=terrain.beachStrokes;
  if (strokes?.length) {
    let beach;
    for (const stroke of strokes) {
      // Original lawn tints sit under sand. The Land brush also clears the sand above them.
      if (!stroke.blend && stroke.surface?.startsWith("turf-")) continue;
      let inside = false;
      if (stroke.shape === "polygon") {
        const pts = stroke.points || [];
        if (pts.length >= 6) {
          inside=flatPolygonContains(x,z,pts);
        }
      } else {
        inside = radiusAtFast(x,z,stroke,stroke.points??[]);
      }
      if (!inside) continue;
      beach = !stroke.erase && (!stroke.surface || stroke.surface === "sand" || stroke.surface === "wet-sand");
    }
    if (beach !== undefined) return beach;
  }
  const poly = terrain.polygon;
  if (poly?.length >= 3 && terrain.beachWidths?.length === poly.length) {
    let best = Infinity, width = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      const t = len2 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / len2, 0, 1) : 0;
      const distance = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
      if (distance < best) { best = distance; width = terrain.beachWidths[i] + t * (terrain.beachWidths[(i + 1) % poly.length] - terrain.beachWidths[i]); }
    }
    if (best <= width) return true;
  }
  return false;
}

// Same even-odd expression, directly on the editor's flat point list.
// No per-query allocation of coordinate pairs.
function flatPolygonContains(x,z,pts){
  let inside=false;
  for(let i=0,j=Math.ceil(pts.length/2)*2-2;i<pts.length;j=i,i+=2){
    const xi=pts[i],zi=pts[i+1],xj=pts[j],zj=pts[j+1];
    if(zi>z!==zj>z&&x<((xj-xi)*(z-zi))/(zj-zi+1e-12)+xi)inside=!inside;
  }
  return inside;
}
function radiusAtFast(px,pz,stroke,points){
  if(!points.length)return false;
  const flat=typeof points[0]==="number",count=flat?Math.floor(points.length/2):points.length;
  const radius=stroke.radius,validQuery=Number.isFinite(px)&&Number.isFinite(pz)&&Math.abs(px)<=1e6&&Math.abs(pz)<=1e6&&Number.isFinite(radius)&&radius>=0&&radius<=1e6;
  const pad=radius+1e-6;
  let distance=Infinity;
  for(let i=0;i<count;i++){
    const k=Math.min(i+1,count-1),ax=flat?points[2*i]:points[i][0],az=flat?points[2*i+1]:points[i][1],
      bx=flat?points[2*k]:points[k][0],bz=flat?points[2*k+1]:points[k][1];
    // The line segment cannot contain any point within the brush radius
    // outside these bounds. Non-finite/oversize data keeps original math.
    if(validQuery&&typeof ax==="number"&&typeof az==="number"&&typeof bx==="number"&&typeof bz==="number"&&
      Math.abs(ax)<=1e6&&Math.abs(az)<=1e6&&Math.abs(bx)<=1e6&&Math.abs(bz)<=1e6&&
      ((px<ax-pad&&px<bx-pad)||(px>ax+pad&&px>bx+pad)||(pz<az-pad&&pz<bz-pad)||(pz>az+pad&&pz>bz+pad)))continue;
    const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
    const t=len2?clamp(((px-ax)*dx+(pz-az)*dz)/len2,0,1):0;
    distance=Math.min(distance,Math.hypot(px-(ax+dx*t),pz-(az+dz*t)));
  }
  return distance<=radius;
}
