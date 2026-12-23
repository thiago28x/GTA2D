import {registerStaticCoastline} from "../shared/coastline-index.js";

// Only register copied coast/grade inputs for this synchronous preview.
// The actual editor's in-place sculpt/road arrays remain unregistered/live.
export function editorPreviewSampleMap(map) {
  if (!map?.terrain) return map;
  const terrain={...map.terrain};
  for(const key of ["polygon","holes","islets","heightEdits","elevationZones","flattenZones"]){
    if(terrain[key]!=null)terrain[key]=structuredClone(terrain[key]);
  }
  registerStaticCoastline(terrain,{sculptDistanceIndex:true});
  return {...map,terrain};
}

const HEIGHT_INPUTS=[
  "polygon","holes","islets","heightEdits","elevationZones","flattenZones",
  "halfLen","halfWidth","bridgeExtent","tipHalfWidth","taperPow","curveAmp","curveCosAmp","curveTilt","northFactor","southFactor",
];
function samePlainData(a,b){
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  const x=Object.keys(a),y=Object.keys(b);
  return x.length===y.length&&x.every((key,i)=>key===y[i]&&samePlainData(a[key],b[key]));
}

// Reuse only a copied terrain's exact inputs, never the mutable editor
// object. Even same-reference in-place terrain changes are detected.
export function sameEditorPreviewTerrain(actual,snapshot) {
  if(!actual||!snapshot)return actual===snapshot;
  return HEIGHT_INPUTS.every(key=>samePlainData(actual[key],snapshot[key]));
}
