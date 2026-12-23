# Manual map-editor performance capture

The editor's ordinary FPS meter stays as it is. The optional diagnostics
panel records actual browser animation-frame timestamps, CPU update/draw
durations, and the Three renderer's reported draw calls/triangles. It is
local to the editor, off by default, and never sends telemetry. The panel
has bounded rolling and manual capture buffers.

## Reproduce a Fast vs Detail comparison

1. Open the **local editor** with `?editorPerf=1` added to its URL:
   `http://localhost:5173/map-editor.html?editorPerf=1`. If the URL already
   has query parameters, append `&editorPerf=1` instead. Disable map
   autosave for the test; no changes need to be saved.
2. Use the same island, browser window size, camera angle/zoom and starting
   position. Start on Vice Key and repeat on Rust Harbor. In Objects mode
   (`1`), choose View / File → Overview (`4`) or the same Iso (`5`)
   for both captures. Stop Traffic, Pedestrians and Flow unless one of
   those previews is what you want to measure. The JSON reports their
   actual effective states.
3. Choose **Detail** in the editor performance settings. Click **Start
   capture** and continuously pan the camera around the same area for
   5–10 seconds with the middle mouse button. Stop moving, click **Stop capture**, then **Copy JSON**.
   Keep that report. Avoid pausing in the middle of the pan.
4. Restore the same starting view, choose **Fast**, and repeat the same
   camera pan. Start a fresh capture and copy its report.
5. If testing road-node or coastline dragging instead, use the same node,
   movement distance and zoom. Use Roads → Select/Edit (`V`) or Terrain
   → Coastline (`C`); press Escape to cancel the live drag
   before releasing and do not save. If a release committed the edit, undo
   it locally before the next run. Run pan and drag tests separately.

For a typical pass, compare the **p95** rAF interval and CPU total/draw
duration first, then actual draw-call/triangle counts. A smaller interval
or p95 is better. The measured active rAF callback rate is derived from
real timestamps, not an invented FPS estimate. Draw interval is derived
from consecutive actual active scene draws (an overlay-only callback has
no renderer counters). The JSON includes sample counts, p50/p95/max,
actual effective systems, region, mode, preset and gesture label; if it
reports a mixed configuration, reset and repeat a single gesture/preset.

The reported CPU draw duration covers the editor render preparation and
Three/WebGL command submission, **not GPU execution or display
presentation**. Three's draw-call/triangle totals are whatever its
renderer info reports for the accumulated color/normal/post/sign passes
actually rendered in that frame (including any other work Three reports).
When the optional renderer pass observer is wired, the JSON also lists
per-pass deltas from those accumulated counters; missing or reset counter
values stay unknown, not estimated.
This is not a GPU timer, monitor FPS counter, or proof of frame
presentation; the manual rendered A/B is the meaningful user observation.

An input-driven editor can be idle with no scheduled draw. Idle/hidden or
configuration-change intervals are never interpreted as slow active FPS.
Active callbacks from a continuous gesture can still include actual gaps
in input/rAF scheduling; keep moving throughout a comparable test. The
panel preserves the last measured active capture while idle. The capture
stops automatically at its bounded limit, so long tests cannot accumulate
unlimited data. No browser tests are needed to use this diagnostic tool;
the user manually checks the game/editor.

Remove `editorPerf=1` and reload to disable the panel entirely.

The optional panel's on-demand idle check also follows overlay-only brush
callbacks, even when no scene draw occurs. A continuous requested callback
that stalls remains a measured long interval; only actual inactive/on-demand
gaps or hidden/loading boundaries reset continuity.
