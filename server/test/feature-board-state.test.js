import { describe, expect, test } from "bun:test";
import { FeatureBoardState } from "../../shared/feature-board-state.js";
import { ENTRY_COPY } from "../../shared/entry-copy.js";

const item = (id, status = "Request") => ({ id, status });
const page = (items, hasMore = true) => ({ items, hasMore, canModerate: false });

describe("feature board state", () => {
  test("superseded filters cannot replace the newer list", () => {
    const state = new FeatureBoardState("A");
    const older = state.beginRead();
    state.resetView();
    const newer = state.beginRead();
    expect(older.controller.signal.aborted).toBe(true);
    expect(state.completeRead(newer, page([item("new")]))).toBe(true);
    expect(state.completeRead(older, page([item("old")]))).toBe(false);
    expect(state.rows).toEqual([item("new")]);
    expect(state.failRead(older)).toBe(false);
  });

  test("page boundaries consume raw rows, deduplicate overlaps, and preserve prior cards", () => {
    const state = new FeatureBoardState();
    state.completeRead(state.beginRead(), page([item("a"), item("b")]));
    const next = state.beginRead(true);
    expect(next.offset).toBe(2);
    state.completeRead(next, page([item("b", "Finished"), item("c")]));
    expect(state.rows).toEqual([item("a"), item("b", "Finished"), item("c")]);
    expect(state.offset).toBe(4);
    state.completeRead(state.beginRead(true), page([]));
    expect(state.hasMore).toBe(false);
  });

  test("old account responses and drafts never leak into a new session", () => {
    const state = new FeatureBoardState("A");
    const read = state.beginRead();
    const write = state.beginWrite("a");
    state.rowView("a").draft = "private draft";
    expect(state.setAccount("B")).toBe(true);
    expect(state.setAccount("B")).toBe(false);
    expect(state.completeRead(read, page([item("a")]))).toBe(false);
    expect(state.finishWrite(write)).toBe(false);
    expect(state.rowView("a").draft).toBe("");
    expect(state.beginWrite("a").token).toBe("B");
  });

  test("writes serialize per feature while independent cards remain usable", () => {
    const state = new FeatureBoardState("A");
    const first = state.beginWrite("a");
    expect(state.beginWrite("a")).toBeNull();
    const second = state.beginWrite("b");
    expect(second).not.toBeNull();
    expect(state.finishWrite(first)).toBe(true);
    expect(state.finishWrite(first)).toBe(false);
    expect(state.beginWrite("a")).not.toBeNull();
    expect(state.isCurrentWrite(second)).toBe(true);
  });

  test("list refresh newer than mutation is detectable; drafts persist across filter changes", () => {
    const state = new FeatureBoardState();
    state.completeRead(state.beginRead(), page([item("a")]));
    const write = state.beginWrite("a");
    const view = state.rowView("a");
    view.draft = "unsent";
    view.expanded = true;
    expect(state.sameList(write)).toBe(true);
    state.completeRead(state.beginRead(), page([item("a", "Finished")]));
    expect(state.sameList(write)).toBe(false);
    state.removeRow("a", false);
    state.resetView();
    expect(state.rowView("a")).toBe(view);
    expect(state.rowView("a").draft).toBe("unsent");
    state.removeRow("a");
    expect(state.rowView("a").draft).toBe("");
  });

  test("legacy responses remain visible and bad responses preserve the retry path", () => {
    const state = new FeatureBoardState();
    state.completeRead(state.beginRead(), [item("a")]);
    expect(state.hasMore).toBe(false);
    const read = state.beginRead();
    expect(() => state.completeRead(read, {})).toThrow();
    expect(state.failRead(read)).toBe(true);
    expect(state.rows).toEqual([item("a")]);
  });

  test("all new controls and session states have four locale copies", () => {
    for (const key of ["loadMore", "retry", "sessionChecking", "sessionUnavailable", "moderationVerify"]) {
      expect(ENTRY_COPY.features[key]).toHaveLength(4);
      expect(ENTRY_COPY.features[key].every(Boolean)).toBe(true);
    }
  });
});
