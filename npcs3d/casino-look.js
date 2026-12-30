import * as THREE from "three";
import {buildHolidayDress} from "./holiday-dresses.js";
import {normalizeNpcConfig} from "./presets.js";
import {CASINO_DRESS_STYLES,casinoDressConfig} from "../shared/casino-wardrobe.js";

// Fitted atelier geometry on the shared game rig; the clutch follows the hand.
export function buildCasinoGown(configOrId,options={}){
  const base=normalizeNpcConfig(configOrId),choice=options.casinoWardrobe;
  const look=base.atelierDress&&choice&&casinoDressConfig(choice.style,choice.color);
  const c=look?{...base,...look}:base;
  if(options.debugPlaceholder||!c.atelierDress||c.topStyle!=="dress"||c.bottomStyle!=="skirt"||
      (c.body!=="woman"&&c.body!=="glam"))return null;
  const [silkR,silkM,napR,napM]=CASINO_DRESS_STYLES.find(s=>s.atelierDress===c.atelierDress)?.fabric??[.62,.10,.67,.09];
  const fitted=buildHolidayDress(c.atelierDress,{
    ...options,wearer:c,shoes:c.shoesColor,
    paletteOverrides:{silk:[c.topColor,silkR,silkM],nap:[c.bottomColor,napR,napM],...c.atelierPalette},
  });
  if(!fitted)return null;
  fitted.group.name=c.name;
  fitted.meta.name=c.name;
  if(c.clutchColor){
    const clutch=new THREE.Group();clutch.name="Evening clutch";
    const suede=new THREE.MeshLambertMaterial({color:c.clutchColor});
    const edge=new THREE.MeshLambertMaterial({color:new THREE.Color(c.clutchColor).lerp(new THREE.Color("#f7ddc4"),.26)});
    const brass=new THREE.MeshLambertMaterial({color:c.atelierPalette?.gold?.[0]??"#e6bd72"});
    const piece=(w,h,d,x,y,z,m)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
      mesh.position.set(x,y,z);mesh.castShadow=true;clutch.add(mesh);
    };
    piece(.168,.104,.055,0,0,0,suede);
    piece(.166,.043,.017,0,.029,.030,edge);
    piece(.042,.026,.016,0,.007,.044,brass);
    clutch.rotation.x=-Math.PI/2;
    clutch.position.set(.027,0,.072);
    fitted.parts.leftHandMount.add(clutch);
    const dispose=fitted.dispose;
    let disposed=false;
    fitted.dispose=()=>{
      if(disposed)return;disposed=true;
      dispose();suede.dispose();edge.dispose();brass.dispose();
    };
  }
  return fitted;
}
