// A local animation layer for articulated interior NPCs. Root positions stay
// fixed at their authored spots so the small steps don't move collision or talk zones.
const TAU = Math.PI * 2;
const tempos = Object.freeze({"two-step":1.2,"hands-up":1.16,"shoulder-roll":1.08,shuffle:1.36});

export function dancerTiming(actor) {
  let seed = 2166136261;
  for (const ch of actor.id) seed = Math.imul(seed ^ ch.charCodeAt(0),16777619);
  // Mix the last bytes so consecutive cast IDs don't start on the same beat.
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  const roll = ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
  const style = Object.hasOwn(tempos,actor.dance) ? actor.dance : "two-step";
  return {style,phase:roll*TAU,tempo:tempos[style]*(.93+.14*roll)};
}

export function applyDancePose(p, dance, time, amount = 1, responding = false) {
  const t = time*dance.tempo*TAU+dance.phase;
  const s = Math.sin(t), c = Math.cos(t), beat = s*s;
  const L = p.leftArmPivot.rotation, R = p.rightArmPivot.rotation;
  const LB = p.leftLegPivot.rotation, RB = p.rightLegPivot.rotation;
  const body = p.bodyPivot;
  // Lateral weight transfer, a grounded support knee, and a lifting toe
  // on the free foot. Each loop adds its own upper-body silhouette.
  let step = .09, spread = .08, lift = .22, yaw = -.10*s, lean = .075*s;
  let leftElbow = -.72, rightElbow = -.72;
  let ax = -.56 + .3*c, az = .26+.11*s, bx = -.56-.3*c, bz = -.26+.11*s;
  switch (dance.style) {
    case "hands-up": {
      const reach = .5+.5*s;
      ax = -1.28-1.28*reach; az = .51+.22*c;
      bx = -2.56+1.28*reach; bz = -.51+.22*c;
      leftElbow = -.86+.6*reach; rightElbow = -.26-.6*reach;
      spread = .11; lift = .16;
      break;
    }
    case "shoulder-roll":
      ax = -.28-.35*beat; bx = -.35-.23*(1-beat);
      az = .52+.3*c; bz = -.52+.3*c;
      leftElbow = -.46-.75*beat; rightElbow = -1.21+.75*beat;
      step = .045; lift = .14; yaw = .23*c; lean = .13*s;
      break;
    case "shuffle":
      ax = -.85-.5*s; bx = -.85+.5*s;
      az = .30-.12*c; bz = -.30-.12*c;
      leftElbow = -.86-.23*c; rightElbow = -.86+.23*c;
      spread = .045; lift = .46; step = .08; yaw = .16*s;
      break;
    default: // Two-step: alternate outside taps with heel drops on the beat.
      yaw = .24*s;
      break;
  }

  const left = Math.max(0,s), right = Math.max(0,-s);
  body.position.x = step*s*amount;
  body.position.y = p.hipY-(.015+.028*(1-beat))*amount;
  body.rotation.set(.052*(.35+beat)*amount,yaw*amount,-lean*amount);
  L.set(ax*amount,.12*c*amount,az*amount+.06*(1-amount));
  R.set(bx*amount,.12*c*amount,bz*amount-.06*(1-amount));
  p.leftElbow.rotation.x = leftElbow*amount;
  p.rightElbow.rotation.x = rightElbow*amount;
  LB.set((-.10-lift*left)*amount,0,(spread+.07*left)*amount);
  RB.set((-.10-lift*right)*amount,0,-(spread+.07*right)*amount);
  p.leftKnee.rotation.x = (.13+lift*1.7*left)*amount;
  p.rightKnee.rotation.x = (.13+lift*1.7*right)*amount;
  if (!responding) {
    p.headPivot.rotation.x += (.057+.09*Math.cos(2*t))*amount;
    p.headPivot.rotation.y += (-.15*s-yaw*.47)*amount;
    p.headPivot.rotation.z = lean*.42*amount;
  }
}
