import * as THREE from "three";

const COPY={
  en:["FOR SALE","View listing"], pt:["À VENDA","Ver anúncio"],
  es:["EN VENTA","Ver anuncio"], it:["IN VENDITA","Vedi annuncio"],
};
const copy=lang=>COPY[lang]??COPY.en;
export function propertySalePrompt(site,lang) {
  return copy(lang)[1]+" · "+site.name;
}

export function createPropertySaleSignWorld(parent,sites,getY,getLanguage) {
  const group=new THREE.Group();
  group.name="Property sale signs";
  parent.add(group);
  const entries=[];
  const canShow=new Set();
  let owned=new Set();
  const available=id=>canShow.has(id)&&!owned.has(id);
  const resources=[];
  let language=null, ctx=null, tex=null;
  if(sites.length){
    const canvas=document.createElement("canvas");
    canvas.width=128;canvas.height=64;ctx=canvas.getContext("2d");
    tex=new THREE.CanvasTexture(canvas);
    tex.magFilter=tex.minFilter=THREE.NearestFilter;
    tex.generateMipmaps=false;tex.colorSpace=THREE.SRGBColorSpace;
    const post=new THREE.BoxGeometry(.082,1.12,.085);
    const arm=new THREE.BoxGeometry(.86,.072,.095);
    const board=new THREE.BoxGeometry(.64,.34,.052);
    const postMat=new THREE.MeshLambertMaterial({color:0xffe2b8});
    const edge=new THREE.MeshLambertMaterial({color:0x8d322b});
    const face=new THREE.MeshLambertMaterial({map:tex});
    resources.push(tex,post,arm,board,postMat,edge,face);
    const mats=[edge,edge,edge,edge,face,face];
    for(const site of sites){
      const root=new THREE.Group();
      const p=new THREE.Mesh(post,postMat), a=new THREE.Mesh(arm,postMat), b=new THREE.Mesh(board,mats);
      p.position.set(-.35,.56,0);a.position.set(0,1.08,0);b.position.set(.048,.86,0);
      root.add(p,a,b);
      root.position.set(site.x,getY(site.x,site.z),site.z);
      root.rotation.y=site.heading;
      root.visible=false;
      group.add(root);entries.push({site,root});
    }
  }
  function update(player,outdoors) {
    group.visible=outdoors;
    if(!outdoors || !entries.length)return;
    const lang=getLanguage();
    if(ctx && lang!==language){
      language=lang;
      ctx.fillStyle="#f8e8c6";ctx.fillRect(0,0,128,64);
      ctx.fillStyle="#ad382f";ctx.fillRect(5,5,118,54);
      ctx.fillStyle="#ffecc8";ctx.fillRect(11,13,106,1);ctx.fillRect(11,49,106,1);
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="900 23px monospace";
      ctx.fillText(copy(lang)[0],64,32,108);
      tex.needsUpdate=true;
    }
    for(const {site,root} of entries)root.visible=available(site.id) && (site.x-player.x)**2+(site.z-player.z)**2<46**2;
  }
  return {
    update,
    setAvailable(ids) {canShow.clear(); for(const id of ids)canShow.add(id);},
    setOwned(ids) {owned=ids;},
    nearest(player) {
      let best=null,d=2.05**2;
      for(const {site,root} of entries){
        if(!available(site.id) || Math.abs(root.position.y-player.group.position.y)>1.35)continue;
        const distance=(site.x-player.x)**2+(site.z-player.z)**2;
        if(distance<d){d=distance;best=site;}
      }
      return best;
    },
    dispose(){group.removeFromParent();for(const res of resources)res.dispose();},
  };
}
