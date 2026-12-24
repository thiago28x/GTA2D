// Room-local low-poly display fixtures. Everything joins the existing service
// geometry batch; the museum doesn't incur separate draw calls per exhibit.
export function buildCollectionFurniture(type,b,p){
  const {w,d,h,palette={}}=p, color=p.color??palette.accent??'#58827d', wood=palette.wood??'#946c4e';
  const box=(x,y,z,W,H,D,c,o)=>b.box(W,H,D,x,y,z,c,o), ball=(x,y,z,W,H,D,c,o)=>b.sphere(W,H,D,x,y,z,c,o), cyl=(x,y,z,a,c,H,k,o)=>b.cyl(a,c,H,x,y,z,k,o);
  const cream='#eee2c6',gold='#b9a05f',dark='#3c4141',steel='#91aaa8',glass='#bad6ce',fabric=['#e6b6b4','#587e9c','#e5cf8f','#9d648b','#7fa993','#d6d6cb'];
  function fish(x,y,z,len,col){ball(x,y,z,len*.32,len*.10,len*.13,col);box(x-len*.33,y,z,len*.15,len*.19,.045,col,{rotZ:.5});box(x+len*.16,y+.045,z+len*.07,.033,.033,.025,dark);}
  if(type==='collectionDisplay'){
    const top=h*.67;
    box(0,top*.47,0,w,top*.90,d,wood);box(0,.07,0,w*.98,.14,d*.95,dark);
    box(0,top-.025,0,w,.10,d,color);box(0,top+.034,0,w*.94,.035,d*.92,p.variant==='fish'?'#d0e1d8':cream);
    // Clear glazed case implied by a slender metal cage, with unobstructed top.
    const edge=.026,base=top+.05,high=h-.035;
    for(const a of [-1,1])for(const e of [-1,1])box(a*w*.46,(base+high)/2,e*d*.43,edge,high-base,edge,steel);
    for(const a of [-1,1]){box(0,high,a*d*.43,w*.94,edge,edge,glass);box(a*w*.46,high,0,edge,edge,d*.88,glass);}
    box(0,high,-d*.40,w*.90,.07,.07,'#d0dbd1',{glow:.3});
    for(let i=0;i<4;i++){
      const x=(i-1.5)*w*.22,y=base+.065, c=[cream,'#eb9365','#7dacc8','#d2b0a4'][i];
      if(p.variant==='fish'){fish(x,y+.025,0,w*.19,['#91a9a5','#c69264','#738d95','#a4aaa0'][i]);}
      else if(p.variant==='shells'){ball(x,y,0,.09,.07,.11,c,{rotY:i*.45});for(let j=0;j<4;j++)cyl(x+(j-1.5)*.023,y+.03,0,.043-j*.007,.036-j*.006,.033,c,{rotZ:pi*0.08});}
      else if(p.variant==='research') {box(x,y,0,w*.16,.09,d*.37,i%2?color:'#648c79');box(x,y+.053,0,w*.12,.012,d*.27,cream);fish(x,y+.075,0,w*.13,'#8aa39b');}
      else {cyl(x,y,.02,.071,.071,.025,gold);cyl(x+.045,y+.024,-.07,.048,.048,.023,'#d8c581');ball(x-.045,y+.038,.09,.038,.035,.032,i%2?'#92b9a9':'#d3b06e');}
      box(x,base+.024,d*.29,w*.12,.021,.085,cream);
    }
    if(p.variant==='fish')box(0,base+.014,0,w*.88,.018,d*.76,'#d6e1de');
    return true;
  }
  if(type==='collectionPanel'){
    box(0,h/2,0,w,h,d,dark);box(0,h/2,d*.56,w*.94,h*.92,.020,cream);
    const ink=p.variant==='wildlife'?color:'#997f62';
    for(let i=0;i<3;i++){
      const x=(i-1)*w*.285;box(x,h*.59,d*.72,w*.24,h*.50,.022,i%2?'#97b8bd':'#a6bc9c');
      if(p.variant==='wildlife') {ball(x,h*.64,d*.75,w*.065,h*.085,.020,ink);box(x+w*.05,h*.66,d*.78,w*.06,h*.04,.026,'#d3ab66');box(x-w*.044,h*.60,d*.78,w*.085,h*.12,.025,ink,{rotZ:.42});}
      else {cyl(x,h*.62,d*.75,w*.055,w*.055,.023,gold,{rotX:Math.PI/2});box(x,h*.36,d*.76,w*.16,h*.055,.020,ink);}
      for(let j=0;j<3;j++)box(x,h*(.19+j*.055),d*.75,w*.19,h*.018,.019,'#897f6b');
    }return true;
  }
  if(type==='clothesRack'){
    box(0,.045,0,w,.09,d,color);for(const side of [-1,1])box(side*w*.46,h*.49,0,.055,h*.96,.055,gold);
    box(0,h*.95,0,w,.047,.048,gold);box(0,h*.16,0,w*.94,.05,d*.9,wood);
    const count=7;for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*w*.123,col=fabric[(i+(p.variant==='dress'?2:0))%fabric.length],skirt=p.variant==='dress';
      box(x,h*.89,0,.028,.17,.027,gold);box(x,h*.827,0,.032,.033,d*.72,wood);
      box(x,h*.68,0,.10,h*.30,d*.59,col);box(x,h*.74,d*.31,.072,.17,.13,col);box(x,h*.74,-d*.31,.072,.17,.13,col);
      if(skirt){box(x,h*.42,0,.12,h*.27,d*.53,col);box(x,h*.29,0,.14,.035,d*.69,col);}
      else {box(x,h*.39,0,.12,.14,d*.46,col);box(x,.17,0,.19,.095,d*.63,fabric[(i+2)%fabric.length]);}
    }return true;
  }
  if(type==='clothesMannequin'){
    cyl(0,.035,0,w*.42,w*.47,.07,color);cyl(0,h*.29,0,.045,.045,h*.48,gold);
    ball(0,h*.91,0,w*.145,h*.083,d*.145,cream);box(0,h*.83,0,w*.10,h*.12,d*.12,cream);
    ball(0,h*.67,0,w*.31,h*.13,d*.33,color);cyl(0,h*.40,0,w*.18,w*.45,h*.42,color);box(0,h*.54,0,w*.44,.035,d*.40,gold);
    return true;
  }
  if(type==='collectionMirror'){
    box(0,h/2,0,w,h,d,wood);box(0,h/2,d*.51,w*.90,h*.92,.015,'#94b9c1');box(-w*.21,h*.64,d*.65,w*.075,h*.34,.01,'#c8dedc',{rotZ:-.4});return true;
  }
  return false;
}
const pi=Math.PI;
