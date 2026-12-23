# Map Editor responsiveness

This editor-only branch starts from the broader reliability review, but is not a deployment. The editing contract is unchanged: full-accuracy picked/selected objects, gizmos, parking spots, authored positions, paint strokes, undo and Save File. Simplifications affect what the editor draws or when optional previews run, not what it saves or how gameplay renders. Tests here are deterministic/local CPU checks, not device FPS.

## 1. Only run frames that have editor work

The editor previously queued another animation frame unconditionally. It skipped some draws, but still entered the frame function while stationary, polling preview state, overlays, camera and the FPS meter. It now has one demand-driven scheduler. Pointer/keyboard/editor invalidations get at most one queued frame; brushes explicitly wake their shared queue. Only held camera/rotation keys, active traffic/people previews or pending work keep it running. A settle timer restores the preview when motion ends, and a single idle timer updates the meter. Hiding the tab stops frame timers, and returning or resizing wakes a fresh frame without a simulation-time jump.

- Verification: 100 invalidations → one pending frame; advancing a further 240 simulated refresh intervals while idle schedules no work. Background suspension, timed settle/cancellation, continuous held keys/animation and resize/resume are covered (3 scheduler tests, plus 6 existing map-session tests; 17 expect-style assertions and independent Node assertions).
- Next measurable hotspots: real object/parking/model-scale drag previously stayed in full-detail mode, the original detail toggle scanned the object registry on every draw, raw pointer updates can trigger a pad-inspector rebuild, and undo stores whole repeated JSON snapshots.

## 2. Coalesced object tools

An absolute object, transform handle, marquee, prop, placement ghost, or global-scale gesture now keeps only its latest pointer sample per frame. A matching pointer-up applies its coordinates before committing even if no frame ran; stale samples cannot touch another pointer or edited map. Relative orbit/pan and multi-point brush input retain their separate semantics. Cancel/escape/blur/map change/undo restore in-progress object/prop transforms instead of saving them accidentally. Active pointer transforms cannot be picked up by autosave.

Live object movement still updates actual pads, axes and selection coordinates, but no longer recreates the unsupported-ground warning and pad form during every sample. Camera redraws don't rebuild unchanged parking markers. An exact round trip to the original pose is not a reason to delete surrounding foliage. Deterministic fixture: 240 absolute samples before one frame yield one update, with separate checks for modifier changes, release coordinates, wrong-pointer events, cancellation and new gesture identity. This is an input-work count, not device FPS.
