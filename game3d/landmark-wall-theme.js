// Local color, trim and bounce character for the seven walk-in landmarks.
// Wall parts into the normal cutaway batch; only nearby fixtures emit light.
const profiles=Object.freeze({
  badInfluence:{background:"#120e21",sunColor:0xac82dd,sunIntensity:.063,hemiIntensity:.28,mesh:.37,floor:.51,finish:"carpet"},
  velvetHour:{background:"#211220",sunColor:0xffcba7,sunIntensity:.087,hemiIntensity:.32,mesh:.49,floor:.57,finish:"wood"},
  matineeVice:{background:"#191325",sunColor:0xf4c0af,sunIntensity:.063,hemiIntensity:.30,mesh:.44,floor:.54,finish:"carpet"},
  deepEndAquarium:{background:"#0c202e",sunColor:0xa0dbe5,sunIntensity:.11,hemiIntensity:.36,mesh:.53,floor:.64,finish:"tile"},
  clubMarea:{background:"#24201e",sunColor:0xffd69b,sunIntensity:.17,hemiIntensity:.45,mesh:.70,floor:.74,finish:"tile"},
  splitDecisionLanes:{background:"#11222a",sunColor:0xa7e9dd,sunIntensity:.16,hemiIntensity:.43,mesh:.62,floor:.71,finish:"wood"},
  santaPalomaChapel:{background:"#25222c",sunColor:0xffd897,sunIntensity:.18,hemiIntensity:.46,mesh:.70,floor:.77,finish:"tile"},
});
export const landmarkTheme=plan=>profiles[plan.exterior?.presetKey]??profiles.velvetHour;
const localWidths=(l,span)=>
  Array.from({length:Math.max(0,Math.floor(l/span)-1)},(_,i)=>(i+1)*l/Math.floor(l/span)-l/2);
const line=(b,l,y,t,c,glow=0)=>b.box(l,t,.067,0,y,.112,c,{glow});
export function landmarkWallTrim(b,l,h,plan,p){
  const type=plan.exterior?.presetKey;
  b.box(l,.57,.054,0,.818,.086,p.accent);
  b.box(l,.104,.097,0,1.131,.089,p.trim);
  line(b,l,h-.194,.055,p.accent);
  switch(type){
    case "badInfluence":
      line(b,l,1.210,.025,"#e554a7",.56);
      line(b,l,h-.284,.041,"#64d9d2",.55);
      for(const x of localWidths(l,1.41)){
        b.box(.21,h-1.45,.064,x,(h+1.17)*.5,.102,"#402749");
        b.box(.037,h-1.62,.038,x,(h+1.19)*.5,.147,Math.round((x+l/2)*3)%3===1?"#ab66d3":"#b14a88",{glow:.26});
      }
      break;
    case "velvetHour":
      line(b,l,1.212,.038,"#bd9567");
      line(b,l,h-.294,.034,"#c99e74");
      for(const x of localWidths(l,2.35)){
        b.box(.18,h-1.49,.059,x,(h+1.19)*.5,.102,"#744355");
        for(const d of [-.074,0,.074])b.box(.027,h-1.57,.043,x+d,(h+1.19)*.5,.145,"#c29668");
        b.box(.31,.107,.094,x,1.252,.143,"#af835a");
      }
      break;
    case "matineeVice":
      line(b,l,1.209,.043,"#ce965e");
      line(b,l,h-.321,.055,"#9d5a67");
      line(b,l,h-.404,.025,"#d29882");
      for(const x of localWidths(l,2.4)){
        b.box(.21,h-1.60,.052,x,(h+1.14)*.5,.103,"#834857");
        for(const d of [-.061,.061])b.box(.032,h-1.77,.039,x+d,(h+1.14)*.5,.138,"#ba8d68");
      }
      break;
    case "deepEndAquarium":
      line(b,l,1.19,.059,"#5eafb2");
      line(b,l,h-.299,.045,"#72b9af");
      for(const x of localWidths(l,.97))
        b.box(.021,.51,.038,x,.828,.120,"#609995");
      for(const x of localWidths(l,3.21))b.box(.074,h-1.60,.049,x,(h+1.19)*.5,.112,"#73a4ad");
      break;
    case "clubMarea":
      line(b,l,1.190,.066,"#d69d60");
      line(b,l,h-.324,.041,"#9b7757");
      for(const x of localWidths(l,.327)){
        const tile=Math.round((x+l/2)*3.06);
        b.box(.225,.244,.030,x,.868,.130,tile%2?"#acd0a9":"#efb777");
        b.box(.094,.097,.035,x,.864,.151,tile%2?"#448d7a":"#a56150",{rotZ:Math.PI/4});
      }
      break;
    case "splitDecisionLanes":
      line(b,l,1.216,.060,"#d48273");
      line(b,l,1.301,.036,"#b5c48e");
      line(b,l,h-.265,.055,"#69a7a2");
      for(const x of localWidths(l,2.52)){
        b.box(.097,h-1.69,.039,x,(h+1.22)*.5,.111,"#497987");
        b.box(.24,.24,.025,x,1.65,.133,"#78a6a0",{rotZ:Math.PI/4});
      }
      break;
    case "santaPalomaChapel":
      line(b,l,1.233,.062,"#d5bd98");
      line(b,l,h-.321,.05,"#b49b7a");
      for(const x of localWidths(l,2.94)){
        b.box(.196,h-1.47,.070,x,(h+1.11)*.5,.116,"#c4ae8a");
        b.box(.246,.091,.102,x,1.25,.144,"#d9c3a0");
        b.box(.242,.090,.099,x,h-.22,.130,"#d9c3a0");
      }
      break;
  }
}
