import {expect,test} from "bun:test";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {INTERIOR_FURNITURE_PREFIX,canPlaceInteriorFurniture} from "../../shared/interior-furniture-layout.js";
import {SERVICE_INTERIORS} from "../../shared/service-interiors.js";
import {readInteriorFurniture,saveInteriorFurniture} from "../interior-furniture-store.js";

test("conditional furniture saves survive retries and rebuild the room, service point and collision together",()=>{
  const dir=mkdtempSync(join(tmpdir(),"interior-furniture-"));
  const path=join(dir,"layout.js");
  try{
    writeFileSync(path,INTERIOR_FURNITURE_PREFIX+"{};\n");
    const rooms=Object.values(SERVICE_INTERIORS).filter(plan=>plan.furnitureLayoutId);
    expect(rooms.length).toBeGreaterThan(0);
    for(const plan of rooms){
      const layout=plan.furnitureLayoutId;
      const base=plan.withFurnitureOffsets({});
      const prop=base.props.find(p=>p.editId&&p.editAnchors?.length);
      const id=prop.editId;
      const region=base.regions.find(r=>r.editId===id);
      const offset=[[.05,0],[-.05,0],[0,.05],[0,-.05]].find(d=>canPlaceInteriorFurniture(plan,id,d,{}));
      expect(offset,layout).toBeDefined();
      const move={layout,id,offset,expected:[0,0]};
      expect(saveInteriorFurniture(path,move).status).toBe(200);
      expect(saveInteriorFurniture(path,move).status).toBe(200);
      expect(saveInteriorFurniture(path,{...move,offset:[0,0]}).status).toBe(409);
      expect(saveInteriorFurniture(path,{...move,expected:offset,offset:[32,32]}).status).toBe(422);
      const data=readInteriorFurniture(path);
      const room=plan.withFurnitureOffsets(data[layout]);
      const shifted=source=>({x:source.x+offset[0],z:source.z+offset[1]});
      expect(room.props.find(p=>p.editId===id)).toMatchObject(shifted(prop));
      expect(room.regions.find(r=>r.editId===id)).toMatchObject(shifted(region));
      expect(room.colliders).toContainEqual(expect.objectContaining(shifted(prop)));
      expect(saveInteriorFurniture(path,{...move,expected:offset,offset:[0,0]}).status).toBe(200);
      expect(readInteriorFurniture(path)[layout]).toBeUndefined();
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});
