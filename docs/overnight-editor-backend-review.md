# Local editor backend performance

## Healthy local autosaves: defer unused gameplay reconstruction

Local `PUT /__save-map/:region` previously wrote an atomic validated map, then synchronously rebuilt an empty pinned gameplay room on every save. That room's construction includes a full world layout, road/traffic network and NPC simulation initialization, though the editor does not use it.

Normal healthy-source autosaves now defer **only** healthy empty pinned room reconstruction; non-pinned stale rooms are retired as before, and corrupt source or rescue-room repairs still rebuild immediately to restore editor diagnostics/health. Canonical validation, persistent deed placement checks, atomic file/fsync/rename, cache invalidation and strict map-revision inspection remain unchanged. Every incoming lobby/direct JOIN already calls strict room-map refresh before admission; a ticket for an earlier revision is rejected rather than joining the stale layout. Occupied/pending-ticket rooms retain existing protections.

Actual local HTTP benchmark, **disposable copies** of authored Vice Key (~764KB), 10 measured PUTs after warm-up with changed fixture-only map name, combined review baseline `904726c` versus this change:

| Operation | Baseline median | Deferred pinned rebuild |
| --- | ---: | ---: |
| Full local HTTP save | 300.05 ms | 125.69 ms |
| Gameplay room reconstruction within save | 195.65 ms | 0 ms |
| Explicit source inspection calls | 6.52 ms | 7.64 ms |

~58% shorter request time; validation/disk durability still paid, and the required new-room construction occurs only on the next actual admission. This is measured local server time, not a browser FPS claim. Repeat manually with `bun scripts/benchmark-local-editor-server.mjs` from repository root; the harness creates/removes only temporary copies. The same harness logs empty-server process CPU for the separate quiescent-idle optimization.

Five targeted tests / 80 assertions: healthy multiple edits preserve old pinned room until admission, valid next join sees latest authored map, stale ticket rejected, existing malformed-source strict startup and local repair health/diagnostic recovery stay correct. No browser and no real map writes.
