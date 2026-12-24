import { COLLECTING_ITEMS } from "./collecting-items.js";
import { beachCrabMotion } from "./beach-crab-motion.js";

// Deterministic pose shared by render and pickup. All locomotion stays on
// the server-vetted paths; the y arc is presentation only.
export function worldFindMotion(item, now) {
  const model = COLLECTING_ITEMS[item.itemId]?.model;
  if (model === "crab") return beachCrabMotion(item, now);
  const path = item.path;
  if (!path || path.length < 2) return {x:item.x,z:item.z,heading:item.heading,gait:0,phase:0,hop:0,crouch:0};
  const length = path.at(-1).d;
  const frog = model === "frog";
  const steps = frog ? Math.max(1, Math.ceil(length/.65)) : 2;
  const move = frog ? .46 : length/((item.speed??.85)*2.8)/steps;
  const pause = frog ? .38 : .19;
  const unit = move+pause, travel = steps*unit;
  const half = travel+(item.idle??1.4), cycle = 2*half;
  const t = (((now/1000+item.phase)%cycle)+cycle)%cycle;
  const direction = t<half?1:-1;
  const local = t%half;
  const step = Math.min(steps-1,Math.floor(local/unit));
  const stepTime = Math.min(unit,local-step*unit);
  const active = local<travel && stepTime<move;
  const u = Math.min(1,stepTime/move);
  const progress = (step+u)/steps;
  const distance = length*(direction>0?progress:1-progress);
  let i=1;
  while(i<path.length-1&&path[i].d<distance)i++;
  const a=path[i-1], b=path[i], alpha=(distance-a.d)/(b.d-a.d);
  return {
    x:a.x+(b.x-a.x)*alpha,z:a.z+(b.z-a.z)*alpha,
    heading:Math.atan2(direction*(b.x-a.x),direction*(b.z-a.z)),
    gait:active?Math.min(1,u*8,(1-u)*8):0,
    phase:local*(frog?9:14)*Math.PI*2,
    hop:frog&&active?Math.sin(Math.PI*u):0,
    crouch:frog&&!active&&stepTime>move?Math.sin(Math.PI*Math.min(1,(stepTime-move)/pause))*.75:0,
  };
}