import { expect,test } from "bun:test";
import { EditorMarkerMove } from "../../game3d/editor-marker-move.js";

test("pole clicks ignore screen jitter without dropping the final drag sample",()=>{
  const island={},marker={x:3,z:4},pointer={clientX:10,clientY:12};
  const edit=new EditorMarkerMove(()=>{});
  edit.begin(1,island,marker,marker,pointer);
  edit.update(1,island,{x:5,z:4},{...pointer,clientX:12});
  expect(edit.finish(1,island)).toBe(null);
  edit.begin(1,island,marker,marker,pointer);
  edit.update(1,island,{x:9,z:4},{...pointer,clientX:16});
  edit.update(1,island,{x:4,z:4},{...pointer,clientX:11});
  expect(edit.finish(1,island)).toMatchObject({x:4,z:4});
});

test("drag keeps the same visible marker, preserves grab offset, and commits the last exact pose",()=>{
  const island={}, marker={x:5.125,z:7.125}, poses=[];
  const edit=new EditorMarkerMove((object,x,z)=>poses.push({object,x,z}));
  expect(edit.begin(3,island,marker,{x:5.4,z:7})).toBe(true);
  expect(edit.update(3,island,{x:5.4,z:7})).toBe(false); // click does not snap authored coordinates
  expect(edit.update(9,island,{x:8,z:9})).toBe(false);
  expect(edit.update(3,island,{x:7.4,z:6})).toBe(true);
  expect(poses).toEqual([{object:marker,x:7.13,z:6.13}]);
  expect(edit.finish(9,island)).toBe(null);
  expect(edit.finish(3,island)).toMatchObject({marker,x:7.13,z:6.13});
  expect(edit.finish(3,island)).toBe(null);
});

test("scope switch and lost pointer restore exact original marker; no-op click leaves no authoring edit",()=>{
  const a={},b={},m={x:2.125,z:3.125}, moves=[];
  const edit=new EditorMarkerMove((marker,x,z)=>moves.push({marker,x,z}));
  edit.begin(1,a,m,{x:4,z:6});
  expect(edit.finish(1,a)).toBe(null);
  edit.begin(1,a,m,{x:4,z:6});
  edit.update(1,a,{x:7,z:4});
  expect(edit.update(1,b,{x:99,z:99})).toBe(false);
  expect(edit.finish(1,b)).toBe(null);
  expect(moves.at(-1)).toEqual({marker:m,x:2.125,z:3.125});
  edit.begin(1,a,m,{x:4,z:6});
  edit.update(1,a,{x:4,z:9});
  expect(edit.cancel(7)).toBe(false);
  expect(edit.cancel(1)).toBe(true);
  expect(moves.at(-1)).toEqual({marker:m,x:2.125,z:3.125});
});
