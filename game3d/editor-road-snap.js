import {sampleRoadCurve,closestPointOnSegment2D} from "../shared/road-network.js";
const SNAP_RADIUS=4.2;
const round2=n=>Math.round(n*100)/100;

// Editor maps mutate in place. A weak cache is keyed by the road object and
// every coordinate/smooth setting is checked by value, including -0. The
// authored segment order and exact nearest-point calculation are unchanged.
export class EditorRoadSnap{
  constructor(){this.cache=new WeakMap();}
  sampled(road){
    const old=this.cache.get(road);
    if(old&&Object.is(old.smooth,road.smooth)&&old.points.length===road.points.length&&
      old.points.every(([x,z],i)=>Object.is(x,road.points[i][0])&&Object.is(z,road.points[i][1])))return old;
    const points=road.points.map(([x,z])=>[x,z]);
    const samples=sampleRoadCurve(points,road.smooth,4);
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(const [x,z] of samples){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
    const entry={points,smooth:road.smooth,samples,minX,maxX,minZ,maxZ};
    this.cache.set(road,entry);return entry;
  }
  snap(roads,x,z,{ignoreRoadId=null,ignoreNodeIndex=-1,gridSnap=.5}={}){
    let bestNode=null,bestNodeDist=SNAP_RADIUS;
    for(const road of roads)for(let i=0;i<road.points.length;i++){
      if(road.id===ignoreRoadId&&i===ignoreNodeIndex)continue;
      const [px,pz]=road.points[i],d=Math.hypot(x-px,z-pz);
      if(d<bestNodeDist){bestNodeDist=d;bestNode={x:px,z:pz,kind:"node",roadId:road.id,nodeIndex:i};}
    }
    if(bestNode)return bestNode;
    let bestCurve=null,bestCurveDist=SNAP_RADIUS*.9;
    for(const road of roads){
      if(road.id===ignoreRoadId)continue;
      const {samples,minX,maxX,minZ,maxZ}=this.sampled(road);
      // Conservative bounds contain the sampled spline, not just control
      // points (curves can overshoot). Padding protects rounding at the edge.
      const margin=bestCurveDist+1e-9*(1+Math.abs(x)+Math.abs(z)+Math.abs(minX)+Math.abs(maxX)+Math.abs(minZ)+Math.abs(maxZ));
      if(x<minX-margin||x>maxX+margin||z<minZ-margin||z>maxZ+margin)continue;
      for(let i=0;i<samples.length-1;i++){
        const cp=closestPointOnSegment2D(x,z,...samples[i],...samples[i+1]);
        if(cp.dist<bestCurveDist){bestCurveDist=cp.dist;bestCurve={x:round2(cp.x),z:round2(cp.z),kind:"road",roadId:road.id};}
      }
    }
    if(bestCurve)return bestCurve;
    return {x:round2(gridSnap>0?Math.round(x/gridSnap)*gridSnap:x),z:round2(gridSnap>0?Math.round(z/gridSnap)*gridSnap:z),kind:"grid"};
  }
}
