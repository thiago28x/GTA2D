export const COLLECTION_MUSEUM=Object.freeze({width:12,depth:9,lotW:13.6,lotD:11.5,wallHeight:3.4,offsetZ:-.45});
export function collectionMuseumBody(scale=1){const {width,depth,offsetZ}=COLLECTION_MUSEUM;return {x:0,z:offsetZ*scale,heading:0,halfW:width*scale/2,halfD:depth*scale/2};}
