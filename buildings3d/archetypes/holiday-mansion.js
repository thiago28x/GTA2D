// Holly Palms • Vice Key, December 2026. An original winter estate in the
// Palm Beach Mediterranean tradition. Faceted copper belvedere, open loggia,
// citrus-water parterre and a separate carriage apron, not a seasonal skin.
import * as THREE from "three";
import { createPixelMaterial } from "../textures.js";

export function buildHolidayMansion() {
  const group = new THREE.Group();
  group.name = "Holly Palms Estate";
  group.userData.supportSize = [9.4, 7.6, -5.2, -2.1];
  const wall="#e8c594", wing="#e5b990", stone="#f7dfb1", mocha="#947765";
  const red="#8f4d3d", clay="#a95c44", roofLight="#b56c50", port="#733d3c";
  const copper="#4e9481", patina="#356c67", olive="#335b4f", pine="#285e4e";
  const ink="#324740", glass="#527779", gold="#cda260", pale="#ffe4a7", wood="#765242";
  // All opaque detail, including several hundred little lampholders and
  // ornaments, shares one vertex-colour batch. Lamps use one unlit batch;
  // no point lights, animated materials, textures or per-bulb draw calls.
  const buffers = [0,1].map(()=>({pos:[],color:[],ix:[]}));
  const colors = new Map();
  function face(points, tint, lit=false) {
    const b=buffers[+lit], start=b.pos.length/3;
    let rgb=colors.get(tint);
    if(!rgb){rgb=new THREE.Color(tint).toArray();colors.set(tint,rgb);}
    for(const p of points){b.pos.push(...p);b.color.push(...rgb);}
    for(let j=1;j+1<points.length;j++)b.ix.push(start,start+j,start+j+1);
  }
  const I=(x,y,z)=>[x,y,z], tau=Math.PI*2, lerp=(a,b,t)=>a+(b-a)*t;
  const facade=(x,z,a)=>(u,y,v)=>[x+u*Math.cos(a)+v*Math.sin(a),y,z-u*Math.sin(a)+v*Math.cos(a)];
  function box(x,y,z,w,h,d,t,tr=I,lit=false) {
    const l=x-w/2,r=x+w/2,bt=y-h/2,tp=y+h/2,b=z-d/2,f=z+d/2;
    const a=tr(l,bt,f),c=tr(r,bt,f),e=tr(r,tp,f),g=tr(l,tp,f);
    const A=tr(l,bt,b),C=tr(r,bt,b),E=tr(r,tp,b),G=tr(l,tp,b);
    for(const q of [[a,c,e,g],[C,A,G,E],[c,C,E,e],[A,a,g,G],[g,e,E,G],[A,C,c,a]])face(q,t,lit);
  }
  function drum(x,z,y0,y1,r0,r1,t,n=10,phase=Math.PI/n,lit=false) {
    const ring=(r,y)=>Array.from({length:n},(_,i)=>[x+r*Math.sin(phase+i*tau/n),y,z+r*Math.cos(phase+i*tau/n)]);
    const a=ring(r0,y0),b=ring(r1,y1);
    for(let i=0;i<n;i++){const j=(i+1)%n;face([a[i],a[j],b[j],b[i]],t,lit);}
    if(r1>.0001)face(b,t,lit);
  }
  function rod(a,b,r,t,sides=5,lit=false) {
    const v=new THREE.Vector3().fromArray(a), d=new THREE.Vector3().fromArray(b).sub(v).normalize();
    const u=new THREE.Vector3(0,1,0);if(Math.abs(d.y)>.94)u.set(0,0,1);
    u.cross(d).normalize();const n=d.clone().cross(u);
    const ring=(pt)=>Array.from({length:sides},(_,i)=>pt.map((s,k)=>s+r*(u.getComponent(k)*Math.cos(i*tau/sides)+n.getComponent(k)*Math.sin(i*tau/sides))));
    const A=ring(a),B=ring(b);
    for(let i=0;i<sides;i++){const j=(i+1)%sides;face([A[i],A[j],B[j],B[i]],t,lit);}
  }
  function jewel(x,y,z,rx,ry,rz,t,lit=false){
    const ring=[[x,y,z+rz],[x+rx,y,z],[x,y,z-rz],[x-rx,y,z]];
    for(let i=0;i<4;i++){const j=(i+1)%4;face([ring[i],ring[j],[x,y+ry,z]],t,lit);face([ring[j],ring[i],[x,y-ry,z]],t,lit);}
  }
  function hip(x,z,w,d,e,rise) {
    const hw=w/2+.34,hd=d/2+.34,rx=Math.max(hw-hd,.025),rz=Math.max(hd-hw,.025);
    const ring=(t)=>[[x-lerp(hw,rx,t),e+rise*t,z+lerp(hd,rz,t)],[x+lerp(hw,rx,t),e+rise*t,z+lerp(hd,rz,t)],
      [x+lerp(hw,rx,t),e+rise*t,z-lerp(hd,rz,t)],[x-lerp(hw,rx,t),e+rise*t,z-lerp(hd,rz,t)]];
    box(x,e-.07,z,hw*2,.14,hd*2,stone);
    // Each clay course is a solid overlap. A rod laid in the roof plane
    // produces shimmering black pinholes under the game's pixel filter.
    const rows=5;
    for(let y=0;y<rows;y++) {
      const a=ring(y/rows),b=ring((y+1)/rows);
      for(let s=0;s<4;s++) {
        const j=(s+1)%4, top=p=>[p[0],p[1]+.065,p[2]];
        face([top(a[s]),top(a[j]),b[j],b[s]],[clay,red,roofLight,red][s]);
        face([a[s],a[j],top(a[j]),top(a[s])],[red,clay,red,clay][s]);
      }
    }
    const low=ring(0),hi=ring(1);
    for(let s=0;s<4;s++)rod(low[s],hi[s],.068,roofLight,6);
    if(rx>.05)rod(hi[0],hi[1],.09,roofLight,6);
    if(rz>.05)rod(hi[0],hi[3],.09,roofLight,6);
  }
  function shell(x,z,w,d,h,shade,rise){
    box(x,h/2,z,w,h,d,shade);box(x,.18,z,w+.13,.36,d+.13,mocha);
    box(x,h-.22,z,w+.16,.17,d+.16,stone);hip(x,z,w,d,h+.03,rise);
  }
  // A round-headed opening is a real void through the portal thickness.
  function arch(tr,u,y,w,spring,rise,h,depth,outer=wall){
    const n=10,curve=(j,extra,zz)=>tr(u-(w/2+extra)*Math.cos(Math.PI*j/n),y+spring+(rise+extra)*Math.sin(Math.PI*j/n),zz);
    for(let i=0;i<n;i++){
      const a=curve(i,0,0),b=curve(i+1,0,0),A=curve(i,0,-depth),B=curve(i+1,0,-depth);
      const Hi=pt=>[pt[0],y+h,pt[2]];
      face([a,b,Hi(b),Hi(a)],outer);face([B,A,Hi(A),Hi(B)],wing);face([A,B,b,a],mocha);
      face([curve(i,0,.02),curve(i+1,0,.02),curve(i+1,.115,.02),curve(i,.115,.02)],i===4||i===5?"#fcdeb0":stone);
    }
    for(const side of [-1,1]){
      const x=u+side*(w/2+.106);
      box(x,y+h/2,-depth/2,.21,h,depth,outer,tr);
      box(x,y+spring-.05,-depth/2,.31,.12,depth+.13,stone,tr);
      box(x,y+.13,-depth/2,.34,.26,depth+.14,mocha,tr);
    }
  }
  function pane(tr,u,y,w,h,shutters=false,lit=false){
    const b=(x,cy,v,a,k,d,c)=>box(x,cy,v,a,k,d,c,tr);
    b(u,y,.045,w+.22,h+.22,.12,stone);b(u,y,.12,w,h,.047,ink);
    b(u,y,.155,w-.15,h-.15,.035,lit?"#dca66a":glass);
    b(u,y,.18,.065,h-.12,.045,ink);b(u,y+h*.16,.181,w-.15,.063,.045,ink);
    b(u,y-h/2-.115,.126,w+.34,.12,.23,stone);
    if(shutters)for(const side of [-1,1]){
      const at=u+side*(w/2+.30);b(at,y,.10,.35,h+.06,.10,patina);
      for(const frac of [-.31,0,.31])b(at,y+frac*h,.165,.30,.055,.045,copper);
    }
  }
  function bulbs(tr,u0,u1,y,z,sag,count){
    const point=(t)=>tr(lerp(u0,u1,t),y-4*sag*t*(1-t),z);
    for(let j=0;j<6;j++)rod(point(j/6),point((j+1)/6),.023,ink,4);
    for(let i=0;i<count;i++){
      const [x,h,q]=point((i+.5)/count);
      box(x,h-.037,q,.054,.078,.055,gold);
      jewel(x,h-.128,q,.065,.088,.065,i%3?pale:"#ffc87e",true);
    }
  }
  function star(x,y,z,outer,inner,shade,tr=I){
    for(let i=0;i<10;i++){
      const pt=j=>{const a=j*Math.PI/5,r=j%2?inner:outer;return tr(x+r*Math.sin(a),y+r*Math.cos(a),z);};
      face([tr(x,y,z+.09),pt(i+1),pt(i)],i%2?shade:pale,true);
    }
  }
  // A thin lawn plinth, stone pavement edge and an inlaid entry walk.
  box(0,-.045,.15,24.7,.09,18.6,"#77936e");
  box(0,.008,9.16,24.7,.041,.58,"#c9b99b");
  box(-.27,.035,5.84,3.20,.08,6.15,"#bc9874");
  box(6.67,.033,5.88,7.48,.074,6.05,"#beac91");
  for(const x of [3.09,10.25])box(x,.08,5.88,.11,.023,6.05,stone);
  for(const x of [-1.67,1.13])box(x,.085,5.84,.12,.035,6.12,stone);
  for(let z=3.48;z<9;z+=.84){
    const diamond=[[0,.09,z+.30],[.30,.09,z],[0,.09,z-.30],[-.30,.09,z]];
    face(diamond,patina);
  }
  // Two staggered residential wings and a lower two-bay remise.
  shell(-5.3,-2.14,9.16,7.56,5.55,wall,1.08);
  shell(4.18,-4.74,8.12,5.74,4.65,wing,.99);
  shell(6.76,-.17,7.44,5.88,3.28,wall,.89);
  const F=facade(-5.30,1.64,0), R=facade(-5.30,-5.92,Math.PI),L=facade(-9.88,-2.14,-Math.PI/2);
  for(const u of [-3.03,-.13,2.69]){pane(F,u,4.27,1.22,1.46,true,u===-.13);pane(F,u,1.50,1.32,1.90);}
  for(const y of [1.52,4.27])for(const u of [-2.7,.1,2.9])pane(R,u,y,1.17,1.39,y>4);
  for(const y of [1.48,4.31])for(const u of [-2,1.23])pane(L,u,y,1.2,1.38,y>4);
  const rearWing=facade(4.18,-7.61,Math.PI);
  for(const u of [-2.51,0,2.43])for(const y of [1.34,3.57])
    if(!(u===2.43&&y<2))pane(rearWing,u,y,1.16,1.32,false,u===0&&y>3);
  box(2.43,1.16,.05,1.33,2.32,.12,stone,rearWing);
  box(2.43,1.14,.13,1.13,2.15,.08,wood,rearWing);
  box(2.43,1.5,.18,.91,.96,.045,glass,rearWing);
  box(2.43,1.5,.21,.05,.96,.04,wood,rearWing);
  pane(facade(8.24,-4.74,Math.PI/2),-.68,3.65,1.04,1.21,true);
  const rem=facade(6.76,2.77,0);
  for(const u of [-1.77,1.77]){
    box(u,1.30,.052,3.08,2.49,.13,stone,rem);
    box(u,1.28,.145,2.83,2.33,.09,"#584c42",rem);
    for(const s of [-1,1]){
      box(u+s*.684,1.29,.214,1.31,2.21,.076,wood,rem);
      for(const off of [-.33,.33])box(u+s*.684+off,1.96,.267,.53,.43,.05,glass,rem);
      for(const y of [.63,1.39])box(u+s*.684,y,.266,1.08,.57,.03,"#8a644e",rem);
    }
    box(u,1.26,.286,.06,2.22,.042,mocha,rem);
  }
  for(const u of [-3.53,0,3.53]){
    box(u,2.00,.17,.22,.43,.27,ink,rem);
    box(u,2.01,.32,.14,.28,.085,"#f3c88d",rem,true);
  }
  for(const u of [-1.57,1.29])pane(facade(10.48,-.17,Math.PI/2),u,1.72,1.31,.94);
  bulbs(rem,-3.65,3.65,3.13,.20,.12,17);

  // Covered garden loggia: triple true arches with a recessed gallery and
  // alternating stone/turquoise pier tiles. Above, an iron terrace rail.
  box(-5.32,.19,2.76,8.80,.37,2.61,stone);
  box(-5.32,3.00,2.76,8.95,.22,2.79,stone);
  const arcade=facade(-5.32,4.09,0);
  for(const u of [-2.82,0,2.82]){
    arch(arcade,u,.38,2.41,1.38,.81,2.55,.36);
    const x=-5.32+u;
    box(x,3.13,4.105,2.82,.08,.23,patina);
    for(const h of [3.33,3.78])box(x,h,4.05,2.86,.065,.07,olive);
    for(const i of [-2,-1,0,1,2])box(x+i*.48,3.54,4.05,.055,.47,.065,olive);
    bulbs(arcade,u-1.26,u+1.26,2.91,.07,.15,7);
  }
  for(const s of [-1,1]){
    const a=facade(-5.32+s*4.36,2.78,s*Math.PI/2);
    arch(a,0,.38,2.21,1.38,.82,2.55,.31);
    for(const h of [3.33,3.78])box(0,h,0,2.59,.07,.075,olive,a);
  }
  for(const u of [-4.23,-1.41,1.41,4.23]){
    box(u,3.47,-.068,.31,.72,.31,wing,arcade);box(u,3.87,-.068,.42,.10,.41,stone,arcade);
  }

  // Octagonal, patinated lantern: sliced dome reads as copper metal even
  // in silhouette. The green drum has four tall louvered lantern faces.
  const tx=.04,tz=.17, rad=2.56;
  drum(tx,tz,0,5.04,rad,rad,wall,8);
  drum(tx,tz,4.91,5.12,rad+.08,rad+.23,stone,8);
  drum(tx,tz,5.12,6.26,rad+.05,rad+.05,wing,8);
  drum(tx,tz,6.26,6.44,rad+.2,rad+.26,stone,8);
  drum(tx,tz,6.44,7.15,rad+.20,1.99,copper,8);
  drum(tx,tz,7.15,7.43,1.99,1.60,patina,8);
  drum(tx,tz,7.43,7.54,1.63,1.49,gold,8);
  drum(tx,tz,7.54,8.29,1.40,1.40,olive,8);
  drum(tx,tz,8.29,8.45,1.52,1.46,gold,8);
  drum(tx,tz,8.45,9.12,1.48,.42,copper,8);
  drum(tx,tz,9.12,9.27,.42,.18,gold,8);
  rod([tx,9.19,tz],[tx,9.70,tz],.047,gold);
  star(tx,9.73,tz,.36,.14,gold);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,offset=rad*Math.cos(Math.PI/8);
    const h=facade(tx+Math.sin(a)*(offset+.075),tz+Math.cos(a)*(offset+.075),a);
    for(const side of [-1,1]){
      box(side*.49,5.66,.035,.75,.73,.07,stone,h);
      box(side*.49,5.66,.085,.61,.59,.045,i%3===0?"#e6b773":glass,h);
      box(side*.49,5.66,.132,.06,.58,.045,olive,h);
    }
    const k=facade(tx+Math.sin(a)*1.32,tz+Math.cos(a)*1.32,a);
    box(0,7.90,0,.68,.51,.045,"#f9cb80",k,true);
    box(0,7.90,.031,.055,.53,.048,ink,k);
    const angle=a+Math.PI/8,P=(r,y)=>[tx+r*Math.sin(angle),y,tz+r*Math.cos(angle)];
    rod(P(rad+.20,6.46),P(2.0,7.16),.032,gold);
    rod(P(2.0,7.16),P(1.61,7.43),.032,gold);
    rod(P(1.48,8.46),P(.42,9.12),.037,gold);
  }
  // Tall arched entry, actually recessed beneath a projecting, vaulted
  // hood. Visible off-axis: deep jambs, pendant, wreath and oak door leaves.
  const entry=facade(tx,3.48,0);
  arch(entry,0,.16,2.10,2.02,.96,3.26,.93,wing);
  box(0,3.49,-.48,2.68,.17,1.10,stone,entry);
  box(0,3.60,-.48,2.42,.10,1.05,copper,entry);
  const front=tz+rad*Math.cos(Math.PI/8);
  box(tx,1.28,front+.02,1.98,2.38,.07,ink);
  for(const s of [-1,1]){
    box(tx+s*.457,1.24,front+.09,.85,2.14,.086,wood);
    for(const y of [.71,1.62])box(tx+s*.457,y,front+.15,.65,.67,.041,"#93674b");
    box(tx+s*.13,1.16,front+.189,.078,.28,.07,gold);
  }
  for(let i=0;i<3;i++)box(tx,.075+i*.075,3.66-i*.25,2.88-i*.11,.15+i*.15,.64,stone);
  const wreathY=4.35,wreathZ=front+.22;
  for(let i=0;i<24;i++){
    const a=tau*i/24,x=tx+.68*Math.cos(a),y=wreathY+.68*Math.sin(a);
    jewel(x,y,wreathZ,.22,.23,.18,i%2?pine:"#407951");
    if(i%3===1)jewel(x,y,wreathZ+.18,.083,.083,.064,i%2?"#aa3d42":gold);
  }
  for(const s of [-1,1]){
    face([[tx,wreathY-.66,wreathZ+.21],[tx+s*.35,wreathY-.46,wreathZ+.22],[tx+s*.34,wreathY-.84,wreathZ+.21]],"#b43942");
    face([[tx,wreathY-.67,wreathZ+.20],[tx+s*.15,wreathY-1.09,wreathZ+.20],[tx+s*.28,wreathY-1.0,wreathZ+.21]],"#913444");
  }
  jewel(tx,wreathY-.66,wreathZ+.24,.113,.10,.06,gold);

  // Front garden: an octagonal reflecting basin, an inlaid compass star,
  // clipped borders and three decorated, feather-leafed queen palms.
  const px=-5.50,pz=6.46;
  drum(px,pz,.03,.23,1.76,1.84,mocha,12);
  drum(px,pz,.23,.35,1.84,1.90,stone,12);
  drum(px,pz,.35,.385,1.69,1.69,"#45978e",12);
  drum(px,pz,.385,.74,.29,.16,stone,8);
  drum(px,pz,.74,.95,.16,.64,copper,10);
  drum(px,pz,.95,.97,.55,.55,"#78b8ab",10);
  jewel(px,1.12,pz,.095,.19,.095,gold);
  function hedge(x,z,w,d,h) {
    box(x,.16,z,w+.16,.27,d+.16,mocha);box(x,.305,z,w+.23,.065,d+.23,stone);
    box(x,.32+h/2,z,w,h,d,olive);box(x,.32+h-.018,z,w-.12,.09,d-.1,"#54805c");
  }
  hedge(-8.98,6.72,.79,2.65,.54);hedge(-3.04,6.75,.70,2.44,.49);
  hedge(2.28,7.02,.79,2.36,.53);
  function palm(x,z,height,scale,lean){
    drum(x,z,.012,.23,.71,.81,mocha,10);drum(x,z,.23,.35,.82,.86,stone,10);
    drum(x,z,.35,.40,.73,.73,olive,10);
    const path=t=>[x+lean*t*t,.38+t*height,z+scale*.32*Math.sin(t*1.7)];
    for(let i=0;i<5;i++) {
      const a=path(i/5),b=path((i+1)/5);
      rod(a,b,(.21-.055*i/5)*scale,i%2?"#95795b":"#876e55",7);
    }
    // Spiralling lights hug the actual trunk. Joined to one geometry, no
    // per-bulb Three objects or lighting cost.
    let prev;
    for(let i=0;i<=44;i++){
      const t=.035+.91*i/44,a=i*tau*3.65/44,P=path(t);
      P[0]+=Math.cos(a)*.22*scale;P[2]+=Math.sin(a)*.22*scale;
      if(prev)rod(prev,P,.021,"#626349",4);
      if(i%2===0)jewel(...P,.061,.074,.061,"#ffd380",true);
      prev=P;
    }
    const [cx,cy,cz]=path(1);
    for(let j=0;j<11;j++){
      const a=j*tau/11+.23, dx=Math.cos(a),dz=Math.sin(a),sx=-dz,sz=dx;
      const len=scale*(2.19+.31*Math.sin(j*4.3)),arch=scale*(.71+.25*Math.sin(j*1.72));
      const pt=t=>[cx+dx*len*t,cy+arch*Math.sin(Math.PI*t)-.78*scale*t*t,cz+dz*len*t];
      let q=pt(0);
      for(let k=1;k<=4;k++){const e=pt(k/4);rod(q,e,.037*scale,"#66835a",4);q=e;}
      for(let k=1;k<=7;k++){
        const t=.09+.109*k, start=pt(t),mid=pt(t+.07);
        const wide=scale*(.47*Math.sin(t*Math.PI)**.6+.08);
        for(const sign of [-1,1]){
          const tip=[start[0]+dx*.38*scale+sign*sx*wide,start[1]-.31*scale,start[2]+dz*.38*scale+sign*sz*wide];
          const knuckle=[mid[0]+sign*sx*wide*.47,mid[1]-.065*scale,mid[2]+sign*sz*wide*.47];
          face([start,knuckle,tip],["#33664c","#497855","#59885c"][(j+k)%3]);
          face([knuckle,mid,tip],["#467854","#578862","#699359"][(j+k)%3]);
        }
      }
    }
  }
  palm(-10.60,4.45,5.65,.96,-.38);
  palm(11.12,3.87,5.10,.85,.44);
  palm(-10.82,-6.12,6.06,1.01,-.62);
  // Private herb court behind the two wings: a raised herringbone bench,
  // an open timber pergola, and a slender, columnar pair of Italian cypress.
  // They give the rear elevation a purpose without cluttering the facade.
  box(1.75,.055,-8.25,3.30,.11,1.71,"#bf9b79");
  const courtX=1.75,courtZ=-8.25;
  for(const sx of [-1,1])for(const sz of [-1,1]){
    box(courtX+sx*1.23,1.43,courtZ+sz*.72,.17,2.86,.17,wood);
    box(courtX+sx*1.23,.19,courtZ+sz*.72,.30,.38,.30,stone);
  }
  for(const sx of [-1,1])box(courtX+sx*1.23,2.83,courtZ,.18,.22,1.91,wood);
  for(let n=-3;n<=3;n++)box(courtX,2.98,courtZ+n*.275,2.88,.16,.12,patina);
  box(courtX-1.05,.47,courtZ,.48,.18,1.15,stone);
  for(const sz of [-1,1])box(courtX-1.05,.25,courtZ+sz*.37,.43,.47,.18,mocha);
  for(const [cx,cz,cy] of [[-8.88,-6.72,2.35],[-2.40,-6.75,2.06]]){
    drum(cx,cz,0,.37,.42,.55,clay,8);drum(cx,cz,.37,.56,.55,.55,roofLight,8);
    drum(cx,cz,.56,.96,.11,.11,wood,6);
    drum(cx,cz,.86,1.38,.23,.49,olive,8);drum(cx,cz,1.38,cy,.49,.37,pine,8);
    drum(cx,cz,cy,cy+.70,.37,.055,"#537858",8);
  }
  // Potted Christmas citrus flanking the vestibule rather than snow or
  // evergreens. The oranges and periwinkle tile pots echo the lantern.
  for(const s of [-1,1]){
    const x=tx+s*2.04,z=3.67;
    drum(x,z,.045,.56,.36,.52,patina,8);drum(x,z,.51,.61,.54,.54,gold,8);
    drum(x,z,.6,1.12,.07,.07,wood,6);jewel(x,1.38,z,.63,.68,.59,"#477454");
    for(const [dx,dy,dz] of [[-.28,.02,.31],[.24,-.11,.35],[.02,.26,.29]])jewel(x+dx,1.38+dy,z+dz,.092,.096,.093,"#e5a356");
  }
  for(let k=0;k<2;k++){
    const b=buffers[k],g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(b.pos,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(b.color,3));g.setIndex(b.ix);
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    const mat=k?new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}):
      createPixelMaterial("#ffffff",{vertexColors:true,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(g,mat);
    mesh.name=k?"Holly Palms • warm C7 bulbs, star and lantern":"Holly Palms • tiled wings, belvedere and parterre";
    mesh.castShadow=mesh.receiveShadow=!k;group.add(mesh);
  }
  let disposed=false;
  return {group,dispose(){
    if(disposed)return;disposed=true;group.removeFromParent();
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
