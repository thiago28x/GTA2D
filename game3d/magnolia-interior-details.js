// The fireplace and garden sashes use the residential color batches. Even
// the coals and flowers are static, with a single baked pool for the hearth.
const ivory="#fff0d3", brass="#d4a35b", pine="#295048", ink="#26232c";

export function buildMagnoliaHearth(b) {
  const box=b.box;
  box(2.36,.09,.65,0,.05,0,"#5b5453");
  box(2.19,.04,.62,0,.11,0,ivory);
  box(2.02,1.04,.39,0,.61,-.12,"#aca090");
  box(1.39,.87,.085,0,.54,.1,ink);
  box(1.14,.62,.043,0,.46,.16,"#61322d");
  for(const s of [-1,1]){
    box(.27,1.02,.48,s*.86,.64,-.06,ivory);
    box(.35,.15,.51,s*.86,.2,-.05,"#e4c596");
    for(let j=-1;j<=1;j++)box(.026,.68,.03,s*.86+j*.07,.63,.19,"#ccaf81");
    box(.36,.11,.52,s*.86,1.04,-.05,ivory);
    box(.055,.62,.06,s*.62,.48,.18,brass);
  }
  box(2.13,.14,.5,0,1.12,-.05,ivory);
  box(2.19,.043,.54,0,1.21,-.05,brass);
  box(2.32,.075,.6,0,1.26,-.02,ivory);
  for(let i=-4;i<=4;i++){
    const x=i*.109,h=.16+.17*Math.cos(i*1.94)**2;
    b.cyl(.006,.083,h,x,.27+h/2,.214,"#f37536",{glow:.86,rotZ:.22*Math.sin(i)});
    b.cyl(.005,.053,h*.62,x,.26+h*.31,.249,"#ffdb76",{glow:1});
    box(.027,.22,.029,x,.25,.292,ink);
  }
  box(1.14,.056,.053,0,.3,.29,ink);
  // Brass bracket clock between two porcelain vases of magnolias.
  box(.49,.09,.23,0,1.35,0,pine);
  b.cyl(.206,.206,.16,0,1.54,0,brass,{rotX:Math.PI/2});
  b.cyl(.17,.17,.025,0,1.54,.09,ivory,{rotX:Math.PI/2});
  box(.022,.13,.02,0,1.6,.108,ink);
  box(.093,.022,.02,.044,1.54,.11,ink);
  for(const s of [-1,1]){
    const x=s*.8;
    b.cyl(.102,.066,.19,x,1.4,0,pine);
    b.cyl(.061,.105,.09,x,1.54,0,"#74a195");
    for(let i=-1;i<=1;i++){
      const u=x+i*.105,y=1.66-.054*Math.abs(i);
      b.sphere(.131,.036,.067,u,1.58,.01,pine,{rotZ:i*.37});
      for(let j=0;j<5;j++){
        const a=j*Math.PI*.4;
        b.sphere(.042,.033,.059,u+.052*Math.sin(a),y,.045+.052*Math.cos(a),ivory,{rotY:a});
      }
      b.sphere(.034,.044,.034,u,y+.03,.055,brass);
    }
  }
}

export function magnoliaMarble(x,z) {
  // Dark stone border, brass stringing and an eight-petal compass on axis.
  const edge=Math.min(1.8-Math.abs(x),5.8-Math.abs(z));
  if(edge<.15)return .32;
  if(edge<.21)return .74;
  if(edge<.26)return .38;
  const r=Math.hypot(x,z-1.7);
  if(r<1.28){
    if(r>1.18||r<.15)return .28;
    if(r>1.11||r<.23)return .70;
    const petal=Math.cos(8*Math.atan2(z-1.7,x));
    return r<.66+.39*petal ? .37 : 1;
  }
  const u=(x+z)*1.45,v=(x-z)*1.45;
  return Math.abs(u-Math.round(u))+Math.abs(v-Math.round(v))<.21?.36:1;
}

export function magnoliaEntry(b,gap,head,thickness,inward) {
  const pane=(x,y,w,h)=>{
    const face=inward*thickness/2;
    b.box(w+.10,h+.10,.046,x,y,face+inward*.018,ivory);
    b.box(w,h,.024,x,y,face+inward*.046,"#52757a");
    for(const s of [-1,1]){
      const vertical=w>h;
      b.box(vertical?.035:w,vertical?h:.035,.025,
        x+(vertical?s*w/6:0),y+(vertical?0:s*h/6),face+inward*.06,ivory);
    }
  };
  for(const side of [-1,1])pane(side*(gap/2+.32),head-.68,.29,1.13);
  pane(0,head+.25,gap+.94,.23);
}

export function magnoliaSash(b,x,width,face,inward,fanlight) {
  const at=(w,h,x0,y,depth,color)=>b.box(w,h,.045,x+x0,y,face+inward*depth,color);
  at(width+.18,1.74,0,1.62,.01,ivory);
  at(width,1.57,0,1.62,.045,"#51767b");
  at(width,.67,0,2.04,.062,"#a1c4bc");
  for(const s of [-1,1])at(.041,1.57,s*width/6,1.62,.09,ivory);
  for(const y of [1.23,1.62,2.01])at(width,y===1.62?.069:.035,0,y,.1,ivory);
  b.box(width+.3,.085,.19,x,.75,face+inward*.09,ivory);
  if(fanlight){
    // A brass sunburst over the keys, all on the wall's cutaway batch.
    const radius=.63, y=2.07;
    at(1.69,1.91,0,1.73,.14,pine);
    at(1.48,1.18,0,1.47,.18,"#7da5a0");
    for(let j=-1;j<=1;j++)at(.041,1.2,j*.38,1.47,.21,ivory);
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/12;
      const ray=(r,w,h,tone,d)=>b.box(w,h,.04,x+r*Math.cos(a),y+r*Math.sin(a),
        face+inward*d,tone,{rotZ:a-Math.PI/2});
      ray(radius*.48,.034,radius,brass,.22);
      ray(radius-.035,.175,.055,ivory,.23);
    }
    at(1.58,.07,0,y,.25,brass);
    return;
  }
  at(width+.39,.049,0,2.54,.1,brass);
  for(const s of [-1,1])for(let i=0;i<3;i++){
    at(.072,1.76-i*.08,s*(width/2+.108-i*.051),1.61+i*.04,.13+i*.016,i===1?"#5b8979":pine);
  }
}
