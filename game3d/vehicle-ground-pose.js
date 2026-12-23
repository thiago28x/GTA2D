import { surfaceHeight } from "../shared/island-math.js";

// A one-pose memo for immutable gameplay terrain only. Exact coordinates
// and heading, never quantized or interpolated; moving vehicles miss the
// cache and use the original surface and four grade samples.
export class StaticVehicleGroundPose {
  constructor(heightAt=surfaceHeight) {
    this.heightAt=heightAt;
    this.valid=false;
    this.pose={groundY:0,pitch:0,roll:0};
  }

  resolve(map,x,z,heading,baseY,graded) {
    const headingKey=graded?heading:0;
    if (this.valid && this.map===map && this.terrain===map.terrain && this.roads===map.roads &&
        this.objects===map.objects && this.objectCount===map.objects?.length &&
        this.edits===map.terrain?.heightEdits && this.polygon===map.terrain?.polygon &&
        this.elevation===map.terrain?.elevationZones && this.flatten===map.terrain?.flattenZones &&
        Object.is(this.x,x) && Object.is(this.z,z) && Object.is(this.heading,headingKey) &&
        Object.is(this.baseY,baseY) && this.graded===graded) return this.pose;

    const h=this.heightAt;
    const pose=this.pose;
    pose.groundY=baseY+h(x,z,map);
    pose.pitch=pose.roll=0;
    if (graded) {
      const f=Math.sin(heading),g=Math.cos(heading);
      pose.pitch=-Math.atan2(h(x+f*1.65,z+g*1.65,map)-h(x+(-f*1.65),z+(-g*1.65),map),3.3);
      pose.roll=Math.atan2(h(x+g*.84,z+(-f*.84),map)-h(x+(-g*.84),z+f*.84,map),1.68);
    }
    this.map=map;this.terrain=map.terrain;this.roads=map.roads;
    this.objects=map.objects;this.objectCount=map.objects?.length;
    this.edits=map.terrain?.heightEdits;this.polygon=map.terrain?.polygon;
    this.elevation=map.terrain?.elevationZones;this.flatten=map.terrain?.flattenZones;
    this.x=x;this.z=z;this.heading=headingKey;this.baseY=baseY;this.graded=graded;
    this.valid=true;
    return pose;
  }
}
