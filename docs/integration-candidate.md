# Integration candidate for manual review

**Start with `overnight/integration-candidate`** to try the complete set in one checkout. It combines the current development collecting prototype, the existing Waifu date-gameplay branch, and the reviewed editor/runtime work. No changes were published to the source branches or production.

## Exact source boundaries

| Source | Verified ref |
| --- | --- |
| Runtime, static assets and public entry/app reliability | `overnight/reliability-performance@84dd0875eb54e2ce5b2530a12346a65bd42d8ef6` |
| Complete editor and reviewed runtime | `overnight/editor-responsiveness@44e6995d040654a28f640d32b6efceef9204d1cd` |
| Current independent development | `dev@81a93b04793194a2dee6d282a12462f464bfc0b3` |
| Independent overnight dating functionality | `overnight/waifu-dates@41344ab415d7635ceda5f0cdba2c0e563aa9b4b9` |

The candidate starts from the exact editor ref (which already contains the exact runtime branch), then makes two real merges: first current `dev`, then the Waifu date branch. The runtime review includes the original frozen server and exact runtime-index histories. The editor also includes the original local vehicle-authoring revision parent. Individual reviewed UI/data commits are separately traceable in the runtime branch. The final candidate doc commit is documentation only.

## Resolutions worth knowing

- **Current dev:** kept its collecting/bag setup and update without reviving the obsolete mission bootstrap import or removing the existing interior-transition frame guard.
- **Broad/editor assembly:** retained both local vehicle-authoring endpoints and exact map read/write revision handling. Paid paint still checks actor, driver and vehicle ownership after a delayed receipt; a committed transaction is not counted twice. Disconnect waits accepted actions, fines and durable crime/mission settlement, then the analytics work newly scheduled by a successful level reward.
- **Waifu:** kept companion priority and exit/context behavior on the public menu and touch controllers. Retained real paired activities, contact journals, nearby locator, independent tables, waiters and NPC emotes alongside the renderer's resource lifecycle. Recovery on checkout replay uses the originally paid item and price, including if the display wallet is stale. Durable relationship writes complete before contacts become eligible; disposal and saves remain scoped to the original actor.

## Verification and the next manual step

Tested application tree: `eeb25eef986fd0138bff2d1f718589f928168131` (before this docs-only commit).

- **Candidate:** 18 targeted local checks, 507 assertions. Includes actual Solo and independent two-player visits, disposable PostgreSQL receipt/retry, map save conflict recovery through both local servers, reconnecting friend queue and retained release assets. Static browser-target game build: 542 modules. The source-only startup audit checked 513 runtime static modules and no import cycles; just four modules / 9,988 raw bytes still precede viewport selection.
- **Editor and runtime:** exact code independently checked for delayed accepted actions, late purchase receipts, room retirement and post-save analytics; 27 server tests/516 assertions plus an independent detach gate. Editor snapshot/CAS fixtures pass the explicit two-choice recovery scenarios. The editor build is 401 browser-target modules, with diagnostics separately loaded on demand.
- No authored maps changed. No live account, real billing/AI provider, production deployment or browser playtest. These checks do not claim physical-device FPS.

For a quick check, start the local branch, open `/map-editor.html?editorPerf=1`, and compare Fast and Detail at the same zoom on Rust Harbor. Then try one building drag, road node, coastline and foliage/district stroke with Auto-save off. For multiplayer/dating, try a real ride or diner visit separately. The [ranked issue ledger and measured changes](overnight-handoff.md) and [short capture guide](editor-performance-diagnostics.md) are available if you want specifics.
