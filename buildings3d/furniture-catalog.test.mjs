import assert from "node:assert/strict";
import {test} from "node:test";
import {FURNITURE_CATALOG, FURNITURE_GROUPS, matchesFurniture} from "./furniture-catalog.js";
import {HOME_PROP_CATALOG} from "../shared/home-prop-catalog.js";
import {INTERIOR_TYPES, interiorRoom, isHomeInterior} from "../shared/interiors.js";
import {isServiceInterior} from "../shared/service-interiors.js";

test("the studio lists every shared furniture type once", () => {
  assert.deepEqual([...FURNITURE_CATALOG.keys()], Object.keys(HOME_PROP_CATALOG));
  const grouped = [...FURNITURE_GROUPS.values()].flat();
  assert.equal(grouped.length, FURNITURE_CATALOG.size);
  assert.equal(new Set(grouped.map(x => x.type)).size, grouped.length);
});

test("placements resolve to room variants with their authored dimensions and finishes", () => {
  const totals = new Map();
  for (const [id,{label}] of Object.entries(INTERIOR_TYPES)) {
    if (!isHomeInterior(id) && !isServiceInterior(id)) continue;
    for (const {type,...prop} of interiorRoom(id).props) {
      const def = HOME_PROP_CATALOG[type];
      assert.ok(def, `${id} uses an unknown catalog model: ${type}`);
      const entry = FURNITURE_CATALOG.get(type);
      assert.ok(entry.rooms.has(label));
      assert.ok(entry.variants.some(v => v.roomId === id
        && v.spec.w === (prop.w ?? def.w)
        && v.spec.d === (prop.d ?? def.d)
        && v.spec.h === (prop.h ?? def.h)
        && v.spec.color === (prop.color ?? def.color)
        && v.spec.variant === (prop.variant ?? def.variant)), `${id} · ${type}`);
      totals.set(type,(totals.get(type) ?? 0) + 1);
    }
  }
  for (const [type,item] of FURNITURE_CATALOG) {
    assert.equal(item.variants.reduce((sum,v)=>sum+v.instances,0),totals.get(type) ?? 0);
  }
});

test("search includes category, room, shared name and stable type", () => {
  assert.ok(matchesFurniture(FURNITURE_CATALOG.get("workbench"),"  bOB  WORKBENCH "));
  assert.ok(matchesFurniture(FURNITURE_CATALOG.get("coffeeTable"),"living coffeeTable"));
  assert.equal(matchesFurniture(FURNITURE_CATALOG.get("sofa"),"no such model"),false);
});
