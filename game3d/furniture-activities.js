import {homePropSpec} from "../shared/home-prop-catalog.js";
import {canPlayerMoveTo} from "../shared/player-physics.js";
import {dateRoute} from "../shared/date-venues.js";

export const activityGap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const activityHeading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export const turnToward=(from,to,weight)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*weight;

// Opt-in rules are keyed by furniture type. No separate marker list or editor
// change is needed: each position follows the authored size and orientation.
export function furnitureActivities(plan,rules){
  const props=plan.props.map(homePropSpec), deck=plan.mezzanine, radius=.20;
  const floors=new Map();
  const floorOf=p=>p.level==="mezzanine"?deck?.y??0:0;
  function floor(y){
    if(floors.has(y))return floors.get(y);
    const bounds=y?deck:{x:0,z:0,w:plan.width,d:plan.depth};
    const options={interior:true,elevY:y};
    const stand=p=>{
      // Connected floor patches meet the main floor without a nav seam.
      // Wall colliders, not an inset box, establish clearance at their edges.
      const extensions=y?null:plan.floorExtensions,inset=extensions?0:.27;
      const inMain=Math.abs(p.x-bounds.x)<bounds.w/2-inset&&Math.abs(p.z-bounds.z)<bounds.d/2-inset;
      if(!inMain&&!extensions?.some(r=>p.x>=r.minX&&p.x<=r.maxX&&p.z>=r.minZ&&p.z<=r.maxZ))return false;
      const s=deck?.stairs;
      // Guests stay on their own floor, leaving the actual stair for the player.
      if(s&&Math.abs(p.x-s.x)<s.w/2+.27&&Math.abs(p.z-s.z)<s.d/2+.32)return false;
      return canPlayerMoveTo(p.x,p.z,plan.colliders,[],radius,0,options);
    };
    const result={stand,route:(a,b)=>dateRoute(null,a,b,radius,stand)};
    floors.set(y,result);
    return result;
  }
  const spots=props.flatMap((p,i)=>{
    if(!p||!Object.hasOwn(rules,p.type))return [];
    const y=floorOf(p), a=p.heading??0, c=Math.cos(a), s=Math.sin(a);
    const local=(x,z)=>({x:p.x+x*c+z*s,z:p.z+z*c-x*s});
    return rules[p.type](p,local,props.filter(q=>q&&q!==p&&floorOf(q)===y))
      .filter(mark=>floor(y).stand(mark.approach))
      .map((mark,j)=>({...mark,id:i+":"+j,fixture:i,elevY:y}));
  });
  return {spots,floor};
}
