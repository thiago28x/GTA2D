import { expect, test } from "bun:test";
import { storyBuildingIssue, storyBuildingIssues } from "../../game3d/editor-story-issues.js";
const SAFEHOUSE = "vicekey.owned_trailer", DOCK = "dockside.drop";
const trailer = { id: "vk-lot-15", assetType: "house:detailed_trailer_gulfstream", pos: [-111.29, 0, 7.66] };
const shop = { id: "vk-lot-198", assetType: "house:baitShop", pos: [-75.35, 0, 5.53] };
const make = (objects, storyAnchors) => ({ regionId: "vice-key-1", objects, storyAnchors });
test("safehouse pin does not hide a wrong or deleted authored building", () => {
  const lot = { ...trailer, assetType: "house:randomAny" };
  const saved = { [SAFEHOUSE]: { x: -67.92, z: 6.16 } };
  const wrong = storyBuildingIssue(make([lot], saved), SAFEHOUSE, () => "Random Any");
  expect(wrong).toMatchObject({ kind: "wrong-building", lot, assetType: trailer.assetType, blocking: true });
  expect(wrong.message).toContain("Random Any");
  expect(storyBuildingIssue(make([{ ...lot, deleted: true }], saved), SAFEHOUSE)).toMatchObject({ kind: "missing-building", blocking: true });
  expect(storyBuildingIssue(make([trailer], saved), SAFEHOUSE)).toMatchObject({ kind: "distant-pin", blocking: false });
  expect(storyBuildingIssue(make([trailer], { [SAFEHOUSE]: { x: -108, z: 6.16 } }), SAFEHOUSE)).toBeNull();
});
test("Dockside permits a saved pin, but ordinary shop IDs do not replace the canonical landmark", () => {
  const copy = { ...shop, id: "added-shop" };
  const missing = storyBuildingIssue(make([copy]), DOCK);
  expect(missing).toMatchObject({ kind: "missing-building", blocking: true, buildingId: shop.id, assetType: shop.assetType });
  expect(storyBuildingIssue(make([copy], { [DOCK]: { x: 20, z: 56.31 } }), DOCK)).toMatchObject({ kind: "missing-building", blocking: false });
  expect(storyBuildingIssues(make([trailer, shop]))).toEqual([]);
  expect(storyBuildingIssues({ ...make([]), regionId: "mangrove-bay-2" })).toEqual([]);
});

test("an indoor venue cannot be replaced by an outdoor pin or a missing door", () => {
  const venue = "vicekey.venue_bait";
  const saved = { [venue]: { x: 10, z: 20 } };
  const wrong = { ...shop, assetType: "house:randomAny" };
  expect(storyBuildingIssue(make([wrong], saved), venue, undefined, {}))
    .toMatchObject({ kind: "venue-door", blocking: true, lot: wrong });
  expect(storyBuildingIssue(make([], saved), venue, undefined, {}))
    .toMatchObject({ kind: "missing-building", blocking: true });
  expect(storyBuildingIssue(make([shop]), venue, undefined, {
    [venue]: { x: 10, z: 20, venue: { doorId: "door:" + shop.id, type: "sundialBait" } },
  })).toBeNull();
});
