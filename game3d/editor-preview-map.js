import {registerStaticCoastline} from "../shared/coastline-index.js";

// Only register copied coast/grade inputs for this synchronous preview.
// The actual editor's in-place sculpt/road arrays remain unregistered/live.
export function editorPreviewSampleMap(map) {
  if (!map?.terrain) return map;
  const terrain={...map.terrain};
  for(const key of ["polygon","holes","islets","heightEdits","elevationZones","flattenZones"]){
    if(terrain[key]!=null)terrain[key]=structuredClone(terrain[key]);
  }
  registerStaticCoastline(terrain);
  return {...map,terrain};
}
