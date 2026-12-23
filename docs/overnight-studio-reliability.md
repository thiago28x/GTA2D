# Developer preview and studio review

## Vehicle paint preview ownership

Recoloring a Vehicle Lots studio model previously removed its model root before reattaching detached damage hood/doors, leaving scene-root loose parts behind; the base builder also did not own all texture maps allocated by its attached detailed show model. Bike light rigs accumulated in a global array pointing at disposed meshes, ordinary non-mounted/non-truck cars lost their night-light group after recolor, and detailed model lighting did not preserve explicitly selected day/night state.

Reclaim detached parts through the existing studio deformation reset **before** removing the old group, detach the independently owned detailed build and call its own disposal (maps/materials/geometry), then dispose the base and optional low-poly clone; clear old deformation/light references and unregister old bike rig. Use one light attachment path for initial build and recolor, a bike rig map keyed by exact model, preserve current bike and detailed day/night lighting state, and skip redundant same-paint rebuild. Keep all car geometry, paint values, fleet catalog and driving/physics untouched; new wheel pivots reuse existing builder output.

Two focused lifecycle fixtures verify detached ownership restored before disposal, independent detail and clone resources, exact registry deletion and optional base-only cases. Static viewer module build and syntax/diff checks passed. No live browser or real gameplay. Manual QA: select a bike, change colors and toggle lights/night; recolor a regular/HD car after damaging detached hood/door; verify no orphaned pieces or disappearing lights, and repeat palette choice.
