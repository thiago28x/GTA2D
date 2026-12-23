import { expect, test } from "bun:test";
import { RouteFrontier } from "../../game3d/route-frontier.js";
import { findMissionRoadRoute } from "../../game3d/mission-road-route.js";
import { referenceMissionRoadRoute, routeFixture, traceRoute } from "../../scripts/benchmark-mission-frontier.mjs";
import { REGIONS } from "../../shared/regions.js";

test("priority decreases and reopening preserve exact insertion-order ties", () => {
  const frontier = new RouteFrontier(100);
  const reference = new Map();
  let seed=7711;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  const extract = () => {
    let best, estimate=Infinity;
    for (const [id, score] of reference) {
      if (score < estimate) { best=id;estimate=score; }
    }
    expect(frontier.bestEstimate).toBe(estimate);
    expect(frontier.pop()).toBe(best);
    reference.delete(best);
    expect(frontier.size).toBe(reference.size);
  };
  for (let i=0;i<1800;i++) {
    if (next()<.41) { extract();continue; }
    const id=Math.floor(next()*100), score=Math.floor(next()*22);
    if (reference.has(id) && score>=reference.get(id)) continue;
    reference.set(id,score);
    frontier.offer(id,score);
  }
  while (reference.size) extract();
  extract();
});

test("authored roads keep exact route points and first-road cues on all ten maps", () => {
  for (const { id } of REGIONS) {
    const { graph, cases } = routeFixture(id, 105);
    for (const sample of cases) {
      expect(traceRoute(findMissionRoadRoute,graph,sample)).toEqual(traceRoute(referenceMissionRoadRoute,graph,sample));
    }
  }
}, 15000);
