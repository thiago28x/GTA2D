import { describe, expect, mock, test } from "bun:test";
import { createMapParkingMove, mapToParkingOffset, movedEnough } from "../../game3d/editor-parking-move.js";
import { localOffsetToWorldSpot } from "../../shared/parking-spots.js";

const transform = { pos: [12, 0, -40], rotY: Math.PI * .73, scale: 1.6 };
const owner = { id: "pier" };
const spot = { id: "berth", offset: [3, 4], headingOffset: 0.23, allowedModels: ["goose"] };
const pointer = (x, y) => ({ clientX: x, clientY: y, pointerId: 7 });
const fixture = () => {
  const original = localOffsetToWorldSpot(transform, spot);
  const commit = mock(() => {}), paint = mock(() => {}), showPicker = mock(() => {}), setStatus = mock(() => {});
  const gesture = createMapParkingMove({
    startContext: () => ({ transform }),
    pointAt: e => ({ x: e.clientX, z: e.clientY }),
    evaluate: (owner, spot, x, z, ctx) => ({
      spot: { ...spot, offset: mapToParkingOffset(ctx.transform, x, z) },
      valid: x > 0, reason: "Not open water.",
    }),
    paint, clearPaint: () => {}, showPicker, commit, setStatus,
  });
  return { gesture, original, commit, paint, showPicker, setStatus };
};

describe("on-map parking drag", () => {
  test("round-trips local offsets through a rotated and scaled pier", () => {
    const pose = localOffsetToWorldSpot(transform, spot);
    expect(mapToParkingOffset(transform, pose.x, pose.z)).toEqual(spot.offset);
    expect(movedEnough({ x: 0, y: 0 }, { x: 3, y: 3 })).toBe(false);
    expect(movedEnough({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(true);
  });

  test("small click opens the picker, not a history entry", () => {
    const { gesture, original, commit, showPicker } = fixture();
    expect(gesture.begin(owner, spot, transform, pointer(original.x, original.z))).toBe(true);
    expect(gesture.finish(pointer(original.x + 1, original.z + 1))).toBe(true);
    expect(showPicker).toHaveBeenCalledTimes(1);
    expect(commit).not.toHaveBeenCalled();
  });

  test("invalid direct drop keeps old data; valid direct drop commits once", () => {
    const { gesture, original, commit, setStatus } = fixture();
    gesture.begin(owner, spot, transform, pointer(original.x, original.z));
    gesture.finish(pointer(-15, original.z));
    expect(commit).not.toHaveBeenCalled();
    expect(setStatus).toHaveBeenCalledWith("Not open water. Original spot kept.");
    gesture.begin(owner, spot, transform, pointer(original.x, original.z));
    gesture.finish(pointer(original.x + 10, original.z));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][1].allowedModels).toEqual(["goose"]);
    expect(commit.mock.calls[0][1].offset).not.toEqual(spot.offset);
  });

  test("pending model survives a rejected drop and cancels or commits with its new location", () => {
    const { gesture, original, commit, paint } = fixture();
    gesture.carry(owner, spot);
    expect(gesture.isCarrying).toBe(true);
    expect(paint).toHaveBeenCalledTimes(1);
    gesture.takePointer(pointer(-20, original.z));
    gesture.finish(pointer(-20, original.z));
    expect(gesture.isCarrying).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    expect(gesture.cancel()).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    gesture.carry(owner, spot);
    gesture.takePointer(pointer(original.x + 10, original.z));
    gesture.finish(pointer(original.x + 10, original.z));
    expect(gesture.isCarrying).toBe(false);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][2]).toBe(true);
  });
});
