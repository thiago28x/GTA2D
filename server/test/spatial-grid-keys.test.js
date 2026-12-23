import {expect,test} from "bun:test";
import {SpatialGrid} from "../../shared/spatial-grid.js";

class StringGrid extends SpatialGrid {
  _cellKey(cx,cz){return `${cx},${cz}`;}
}
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);

test("packed and fallback spatial grid keys retain ordered radius and mutation behavior",()=>{
  for(const cellSize of [1,32,48]){
    const a=new StringGrid(cellSize),b=new SpatialGrid(cellSize),random=rng(cellSize);
    // Cross all four packed-domain limits and signed-zero without aliasing.
    for(const cx of [-16385,-16384,-16383,-1,-0,0,1,16382,16383,16384,16385]){
      for(const cz of [-16385,-16384,-1,0,1,16383,16384,16385]){
        const id=cx+":"+cz,x=cx*cellSize,z=cz*cellSize;
        for(const m of [a,b])m.upsert(id,x,z);
      }
    }
    for(const cx of [-16385,-16384,-1,0,1,16383,16384,16385]){
      for(const cz of [-16385,-16384,-1,0,1,16383,16384,16385]){
        expect(b.queryRadius(cx*cellSize,cz*cellSize,cellSize*2))
          .toEqual(a.queryRadius(cx*cellSize,cz*cellSize,cellSize*2));
      }
    }
    for(let i=0;i<8000;i++){
      const id="entity-"+Math.floor(random()*200),
        x=(random()-.5)*60*cellSize,z=(random()-.5)*60*cellSize,r=random()*10*cellSize;
      if(random()<.2)expect(b.remove(id)).toBe(a.remove(id));
      else for(const m of [a,b])m.upsert(id,x,z);
      expect(a.size).toBe(b.size);
      expect(a.queryRadius(x,z,r)).toEqual(b.queryRadius(x,z,r));
    }
    for(const point of [[Infinity,1],[NaN,0],[-Infinity,-0]]){
      for(const grid of [a,b])grid.upsert("invalid",...point);
      expect(a.size).toBe(b.size);
      expect(b.remove("invalid")).toBe(a.remove("invalid"));
    }
    for(const m of [a,b])m.clear();
    expect(b.size).toBe(a.size);
    expect(b.queryRadius(0,0,1)).toEqual(a.queryRadius(0,0,1));
  }
});

test("packed domain has an exact separate key space from string fallback",()=>{
  const grid=new SpatialGrid(1),keys=new Set();
  for(const cx of [-16384,-1,-0,1,16383,16384,-16385,NaN,Infinity,.5]){
    for(const cz of [-16384,-1,-0,1,16383,16384,-16385,NaN,Infinity,.5]){
      keys.add(grid._cellKey(cx,cz));
    }
  }
  expect(keys.size).toBe(100);
  expect(grid._cellKey(-0,0)).toBe(grid._cellKey(0,-0));
  expect(typeof grid._cellKey(16383,16383)).toBe("number");
  expect(typeof grid._cellKey(16384,16383)).toBe("string");
});
