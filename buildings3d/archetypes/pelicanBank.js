import * as THREE from "three";
import { PELICAN_BANK } from "../../shared/pelican-bank.js";
import { createWorldBox, createGroundPad } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignLettering } from "../world-sign.js";

// 1950s Florida Art Deco, with a restrained sea-glass and brass palette.
export function buildPelicanBank(recipe) {
  const {width:w,depth:d,offsetZ:z,lotW,lotD,wallHeight:h}=PELICAN_BANK;
  const front=z+d/2, back=z-d/2, g=new THREE.Group();
  g.userData.supportSize=[w,d,0,z];g.userData.fitFoundation=true;
  const color = c=>createPixelMaterial(c);
  const cream=color("#e8dfc7"), light=color("#fff2d7"), shadow=color("#b6ad98");
  const teal=color("#285d61"), sea=color("#79a59c"), bronze=color("#b29560"), dark=color("#293d40");
  const glass=createPixelMaterial("#436b70",{emissive:"#1a404b",emissiveIntensity:.22});
  const glow=createPixelMaterial("#ffdfaa",{emissive:"#ffcd85",emissiveIntensity:.7});
  const box=(w,h,d,x,y,z,m,name)=>{
    const b=createWorldBox(w,h,d,m);b.position.set(x,y,z);b.name=name||"";g.add(b);return b;
  };
  const pad=createGroundPad(lotW,.06,lotD,color("#b9b7aa"));pad.position.y=.01;g.add(pad);
  box(w+.12,.16,d+.12,0,.08,z,shadow);
  box(w,h,d,0,.16+h/2,z,cream,"Limestone branch");
  box(w+.18,.19,d+.18,0,.22,z,teal);
  box(w+.31,.17,d+.28,0,3.69,z,light);
  box(w+.40,.09,d+.38,0,3.82,z,teal);
  const roof=color("#c2b9a7");
  box(w-.28,.17,d-.28,0,3.91,z,roof);
  // Raised limestone parapet with sea-green coping, distinct from roof surface.
  for(const e of [-1,1]){
    box(w+.18,.35,.19,0,4.07,z+e*(d/2-.02),cream);
    box(w+.30,.075,.28,0,4.28,z+e*(d/2-.02),teal);
    box(.19,.35,d-.18,e*(w/2-.02),4.07,z,cream);
    box(.28,.075,d+.12,e*(w/2-.02),4.28,z,teal);
  }
  // Recessed stepped entrance tower, bold cream letters on a deep enamel panel.
  box(6.7,1.26,1.10,0,4.09,front-.27,cream);
  box(5.82,.26,.93,0,4.84,front-.25,light);
  box(5.92,.085,1.02,0,5.01,front-.25,teal);
  box(2.20,.57,.89,0,5.12,front-.27,cream);
  box(2.32,.10,1.01,0,5.46,front-.27,teal);
  // A small geometric sun-and-pelican emblem crowns the stepped silhouette.
  const emblem=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.055,16),bronze);
  emblem.rotation.x=Math.PI/2;emblem.position.set(0,5.14,front+.21);g.add(emblem);
  const bird=new THREE.Shape();bird.moveTo(-.15,.02);bird.lineTo(-.02,-.11);bird.lineTo(.18,.02);bird.lineTo(.025,-.025);bird.lineTo(-.13,.09);bird.closePath();
  const mark=new THREE.Mesh(new THREE.ShapeGeometry(bird),light);mark.position.set(0,5.14,front+.25);g.add(mark);
  for(const side of [-1,1]){
    box(.20,1.07,.28,side*3.14,4.10,front+.26,light);
    box(.057,1.00,.04,side*3.14,4.10,front+.424,bronze);
  }
  box(3.04,2.88,.31,0,1.61,front+.10,teal,"Central entrance surround");
  box(2.62,2.51,.09,0,1.43,front+.28,bronze);
  box(2.12,2.25,.10,0,1.285,front+.34,dark);
  for(const s of [-1,1]){
    box(.99,2.13,.055,s*.52,1.31,front+.40,glass);
    box(.10,.27,.12,s*.22,1.13,front+.46,bronze);
    box(.99,.058,.045,s*.52,1.83,front+.439,sea);
    box(.20,2.85,.34,s*1.37,1.68,front+.20,light);
  }
  box(3.56,.19,1.03,0,2.93,front+.49,teal);
  box(3.64,.075,.128,0,2.91,front+1.0,bronze);
  for(const x of [-1.12,1.12])box(.21,.065,.27,x,2.80,front+.67,glow);
  box(3.28,.09,1.35,0,.08,front+.67,shadow);
  const label=createSignLettering("PELICAN FEDERAL",5.95,.47,{color:"#fff1ca",depth:.025});
  box(6.12,.68,.14,0,4.25,front+.36,teal);label.position.set(0,4.26,front+.445);g.add(label);
  const bank=createSignLettering("BANK",2.34,.53,{color:"#fff4d8",depth:.018});
  box(2.85,.68,.10,0,3.43,front+.315,teal);bank.position.set(0,3.43,front+.38);g.add(bank);
  // Tall fluted pilasters, bronze mullions and single broad glass highlights.
  for(const side of [-1,1]){
    const x=side*4.47;
    box(4.35,2.06,.12,x,1.68,front+.07,teal);
    for(const dx of [-1.39,0,1.39]){
      box(1.24,1.86,.04,x+dx,1.68,front+.15,glass);
      box(1.24,.065,.04,x+dx,2.11,front+.18,bronze);
      box(.50,.04,.025,x+dx-.17,2.37,front+.20,sea);
      box(1.24,.27,.035,x+dx,.89,front+.18,dark);
    }
    box(4.51,.14,.25,x,.62,front+.14,shadow);
    for(const px of [2.15,6.76]){
      box(.37,3.24,.34,side*px,1.83,front+.13,light);
      for(const dx of [-.10,.10])box(.025,2.84,.06,side*px+dx,1.84,front+.33,shadow);
      box(.49,.17,.44,side*px,3.44,front+.16,bronze);
    }
    box(.08,.09,d-.1,side*(w/2+.03),3.10,z,bronze);
    box(.08,.12,d-.1,side*(w/2+.03),2.91,z,light);
    for(const wz of [z+2.3,z-2.35]){
      box(.13,1.69,2.19,side*(w/2+.025),1.78,wz,teal);
      box(.045,1.50,1.98,side*(w/2+.10),1.78,wz,glass);
      box(.06,1.56,.07,side*(w/2+.13),1.78,wz,bronze);
      box(.22,.12,2.37,side*(w/2+.07),.87,wz,shadow);
    }
    // Entry pilaster sconces and a low tiled planter, built into facade width.
    box(.24,.63,.20,side*1.91,2.11,front+.27,bronze);
    box(.15,.41,.11,side*1.91,2.11,front+.40,glow);
  }
  for(const x of [-4.4,4.4]){
    box(2.6,.31,.55,x,.16,front+.36,teal);
    box(2.48,.055,.47,x,.34,front+.36,dark);
    for(let i=0;i<5;i++){
      const plant=new THREE.Mesh(new THREE.DodecahedronGeometry(.28,0),color(i%2?"#64835d":"#7d9d61"));
      plant.position.set(x-1+i*.5,.50,front+.36);g.add(plant);
    }
  }
  // Roof equipment and back windows keep the aerial and rear views deliberate.
  box(2.1,.19,1.5,-3.3,4.09,z-2.35,shadow);
  box(1.98,.47,1.36,-3.3,4.47,z-2.35,sea);
  for(let i=0;i<6;i++)box(.083,.28,.055,-4.0+i*.28,4.47,z-3.04,dark);
  box(2.5,.17,.64,2.4,4.08,z-2.0,shadow);
  for(const x of [1.8,2.4,3])box(.42,.29,.52,x,4.30,z-2.0,sea);
  for(const x of [-4.4,-1.55]){
    box(1.62,1.27,.11,x,1.99,back-.04,teal);
    box(1.45,1.10,.035,x,1.99,back-.12,glass);
  }
  return g;
}
