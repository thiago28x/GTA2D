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

## Room quiescence and accepted transaction lifecycle

Before pausing an editor's unused simulation, the room must actually be quiescent. Existing disconnect persistence waited for mission/collectible/fine/challenge work but did not track asynchronous outdoor shop, interior, companion order and Pay 'n Spray requests. A disconnect/reconnect could load money before that accepted debit finished, and a delayed respray could repaint a different driver's car or update the replaced actor's balance; its lifetime counter could also miss final flush.

The room now registers each returned async action synchronously in both the actor and room's pending sets, unregisters on either resolution or rejection, refuses new operations on the departing actor, and waits already accepted work before finishing departure/stat/level persistence. Ordinary synchronous NPC menu actions retain their existing return shape. A transaction accepted while the original player was valid still settles its original receipt; no new/repeated charge or automatic monetary reversal is introduced. Late respray world effects require the original connected actor and compatible driver; owned paint receipt and wallet remain durable, active quote references are removed on leave. The exact existing receipt is still replayable without modifying a different car. Failed sibling work cannot skip the remaining accounting.

Unified `hasPendingWork`/registry `hasRoomWork` guards both stale-map replacement and ordinary empty-room retirement: room actions, departing checkpoint work, periodic checkpoint, actual challenge settlement, players, live tickets and pending joins. This also restores the challenge-pending reaper guard lost in an earlier branch integration. Standalone account operations that don't drive room simulation remain independent. A genuinely unresolved storage operation intentionally keeps the room alive rather than guessing that it finished.

Targeted Memory and disposable PostgreSQL regression: hold legitimate shop/interior/respray transactions through disconnect, genuine committed PostgreSQL debit awaiting response, reconnect wallet balance, late repaint cannot touch another driver, exactly-one receipt and stat, unexpected companion action rejection still drains final stats, pending challenge/ticket/join prevents reaping, existing takeover and respray regressions. **13 tests / 132 assertions.** No real game account, provider, or browser.
