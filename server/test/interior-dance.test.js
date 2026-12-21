import { expect, test } from "bun:test";
import { applyDancePose, dancerTiming } from "../../game3d/interior-dance.js";

function vector(y = 0) {
  return { x:0, y, z:0, set(x,y,z) { Object.assign(this,{x,y,z}); } };
}
const joint = () => ({rotation:vector()});
function rig() {
  return {hipY:1, bodyPivot:{position:vector(1),rotation:vector()}, headPivot:joint(),
    leftArmPivot:joint(),rightArmPivot:joint(),leftElbow:joint(),rightElbow:joint(),
    leftLegPivot:joint(),rightLegPivot:joint(),leftKnee:joint(),rightKnee:joint()};
}

test("dance phase is stable per resident but mixed between adjacent cast slots", () => {
  const cast = [0,1,2].map(i => ({id:"tikiBar/dancer/"+i,dance:"two-step"}));
  expect(dancerTiming(cast[0])).toEqual(dancerTiming({...cast[0]}));
  const phases = cast.map(a => dancerTiming(a).phase);
  for (let i=0;i<phases.length;i++) for (let j=0;j<i;j++) {
    const d = Math.abs(phases[i]-phases[j]);
    expect(Math.min(d,Math.PI*2-d)).toBeGreaterThan(.25);
  }
});

test("four loop silhouettes move different joints, loop, and pause cleanly for conversation", () => {
  const styles = ["two-step","hands-up","shoulder-roll","shuffle"];
  const silhouettes = styles.map(style => {
    const d = {style,phase:0,tempo:1};
    const a = rig(), b = rig(), end = rig();
    applyDancePose(a,d,.13);
    applyDancePose(b,d,.63);
    applyDancePose(end,d,1.13);
    for (const key of ["leftArmPivot","rightArmPivot","bodyPivot","leftKnee","rightKnee"]) {
      for (const axis of ["x","y","z"]) expect(end[key].rotation[axis]).toBeCloseTo(a[key].rotation[axis],7);
    }
    expect(a.leftKnee.rotation.x).toBeGreaterThan(a.rightKnee.rotation.x);
    expect(b.rightKnee.rotation.x).toBeGreaterThan(b.leftKnee.rotation.x);
    const pose = [a.leftArmPivot.rotation.x,a.leftArmPivot.rotation.z,a.bodyPivot.rotation.y,a.leftKnee.rotation.x];
    b.headPivot.rotation.y = .64;
    applyDancePose(b,d,.63,0,true);
    expect(b.bodyPivot.position.y).toBe(1);
    expect(b.leftElbow.rotation.x === 0 && b.rightKnee.rotation.x === 0).toBe(true);
    expect(b.headPivot.rotation.y).toBe(.64);
    return pose.join(",");
  });
  expect(new Set(silhouettes).size).toBe(styles.length);
});
