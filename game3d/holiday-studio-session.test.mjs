import { describe, expect, test } from "bun:test";
import { createHolidayStudioSession } from "./holiday-studio-session.js";

const asset=id=>({id,name:id});
function fixture() {
  const jobs = new Map(), built = [], committed = [], released = [], failed = [], restored = [];
  const session = createHolidayStudioSession({
    build(id) { built.push(id); return new Promise((resolve,reject)=>jobs.set(id,{resolve,reject})); },
    validate(model) { if(!model.valid)throw Error("bad geometry"); return {count:42}; },
    commit(next) { committed.push(next.asset.id); },
    release(model) { released.push(model.id); },
    onError(next) { failed.push(next.id); },
    onRestored(next) { restored.push(next.asset.id); },
  });
  return { session, jobs, built, committed, released, failed, restored,
    resolve(id,valid=true) { jobs.get(id).resolve({id,valid}); },
  };
}

describe("holiday art studio candidate lifecycle",()=>{
  test("late lazy build is released without stealing newer selection",async()=>{
    const f=fixture(),a=f.session.select(asset("A")),b=f.session.select(asset("B"));
    f.resolve("B");
    expect(await b).toBe(true);
    f.resolve("A");
    expect(await a).toBe(false);
    expect(f.committed).toEqual(["B"]);
    expect(f.released).toEqual(["A"]);
    expect(f.session.current.asset.id).toBe("B");
  });
  test("invalid candidate never replaces or disposes last valid model",async()=>{
    const f=fixture(),a=f.session.select(asset("A"));
    f.resolve("A");await a;
    const b=f.session.select(asset("B"));f.resolve("B",false);
    expect(await b).toBe(false);
    expect(f.session.current.asset.id).toBe("A");
    expect(f.committed).toEqual(["A"]);
    expect(f.released).toEqual(["B"]);
    expect(f.failed).toEqual(["B"]);
    const c=f.session.select(asset("C"));f.resolve("C");
    expect(await c).toBe(true);
    expect(f.released).toEqual(["B","A"]);
  });
  test("clicking already selected asset cancels pending different selection without rebuild",async()=>{
    const f=fixture(),a=f.session.select(asset("A"));
    expect(await f.session.select(asset("A"))).toBe(false);
    f.resolve("A");await a;
    const b=f.session.select(asset("B"));
    expect(await f.session.select(asset("A"))).toBe(true);
    f.resolve("B");expect(await b).toBe(false);
    expect(f.built).toEqual(["A","B"]);
    expect(f.restored).toEqual(["A"]);
    expect(f.released).toEqual(["B"]);
  });
  test("page disposal releases visible and late resolved candidate exactly once",async()=>{
    const f=fixture(),a=f.session.select(asset("A"));
    f.resolve("A");await a;
    const b=f.session.select(asset("B"));
    f.session.dispose();f.session.dispose();
    f.resolve("B");expect(await b).toBe(false);
    expect(f.released).toEqual(["A","B"]);
    expect(f.committed).toEqual(["A"]);
    expect(await f.session.select(asset("C"))).toBe(false);
    expect(f.session.current).toBeNull();
  });
  test("failed import permits retry, no stale loading state",async()=>{
    const f=fixture(),a=f.session.select(asset("A"));
    f.jobs.get("A").reject(Error("import failed"));
    expect(await a).toBe(false);
    expect(f.failed).toEqual(["A"]);
    expect(f.session.pending).toBeNull();
    const retry=f.session.select(asset("A"));f.resolve("A");expect(await retry).toBe(true);
    expect(f.session.current.asset.id).toBe("A");
  });
});
