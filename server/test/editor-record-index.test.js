import { expect, test } from "bun:test";
import { EditorRecordIndex, screenRectProjector } from "../../game3d/editor-record-index.js";

const fixture = () => new EditorRecordIndex([
  ["a",{ id:"a",lotId:"a" }],
  ["b",{ id:"b",lotId:"b" }],
  ["carB",{ id:"carB",parentId:"b",lotId:"b" }],
  ["car2",{ id:"car2",parentId:"a",lotId:"a" }],
  ["grand",{ id:"grand",parentId:"car2" }],
  ["pad",{ id:"pad",lotId:"a" }],
  ["car1",{ id:"car1",parentId:"a",lotId:"a" }],
]);

const ids = rows => rows.map(row => row.id);

test("whole-lot and multi-object selection preserve original Map order, exact children, and deletions", () => {
  const records = fixture();
  expect(ids(records.selection(["a","b"]))).toEqual(["a","b","car2","car1","carB"]);
  expect(ids(records.selection(["b","car1","a"]))).toEqual(["b","car1","a","carB","car2"]);
  expect(ids(records.lotMembers("a"))).toEqual(["a","car2","pad","car1"]);
  records.get("car2").deleted = true;
  expect(ids(records.selection(["a","car2"]))).toEqual(["a","car1"]);
  expect(ids(records.lotMembers("a"))).toEqual(["a","pad","car1"]);
});

test("parent/lot edits, record reuse and map replacement invalidate the index without recursing into cycles", () => {
  const records = fixture();
  records.selection(["a"]);
  records.linkParent(records.get("car1"),"b");
  records.linkLot(records.get("pad"),"b");
  expect(ids(records.selection(["a","b"]))).toEqual(["a","b","car2","carB","car1"]);
  expect(ids(records.lotMembers("b"))).toEqual(["b","carB","pad"]);
  records.set("car2",{ id:"car2",parentId:"b" });
  records.delete("carB");
  expect(ids(records.selection(["b"]))).toEqual(["b","car2","car1"]);
  records.clear();
  records.set("new",{ id:"new",parentId:"new" });
  expect(ids(records.selection(["a","new","b"]))).toEqual(["new"]);
});

test("a large marquee uses one viewport read and retains inclusive clip and canvas boundaries", () => {
  let viewportReads = 0, widths = 0, heights = 0;
  const canvas = {
    getBoundingClientRect(){ viewportReads++; return { left: 100, top: 40 }; },
    get clientWidth(){ widths++; return 400; },
    get clientHeight(){ heights++; return 200; },
  };
  const contains = screenRectProjector(canvas);
  const rect = { left:100,top:40,right:500,bottom:240 };
  for(let i=0;i<2232;i++) expect(contains({x:i%2?1:-1,y:i%3?0:-1,z:i%2?1:-1},rect)).toBe(true);
  expect(contains({x:0,y:0,z:1.01},rect)).toBe(false);
  expect(contains({x:1.01,y:0,z:.5},rect)).toBe(false);
  expect([viewportReads,widths,heights]).toEqual([1,1,1]);
});
