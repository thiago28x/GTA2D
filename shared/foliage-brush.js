export const FOLIAGE_BRUSH_TYPES=Object.freeze(["palm","leafy","poinciana","cluster","bush","grass"]);

// Uniform area sampling for a brush dab. Callers own the clearance policy.
export function sampleFoliageBrush(x,z,radius,{random=Math.random,snap=n=>n,palette=FOLIAGE_BRUSH_TYPES}={}){
 const angle=random()*Math.PI*2,distance=Math.sqrt(random())*radius;
 return {x:snap(x+Math.cos(angle)*distance),z:snap(z+Math.sin(angle)*distance),
   type:palette[Math.floor(random()*palette.length)],seed:1+Math.floor(random()*100000),rotY:random()*Math.PI*2};
}
