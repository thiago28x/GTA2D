# GTA2D agent orientation

- Read [TODO-SYNC.md](TODO-SYNC.md) first for current work, blockers, and handoffs. Keep it short and current.
- Follow the repository rules in [.agents/rules/](.agents/rules/), especially [Git workflow](.agents/rules/git-branching.md), [commit conventions](.agents/rules/regular-commits.md), [economy](.agents/rules/economy.md), [UI/HUD](.agents/rules/ui-hud.md) and [naming](.agents/rules/no-gta-mentions.md).
- Work on `dev` only; preserve concurrent edits. Do not deploy to production without explicit approval.

## Testing during active development

- Protect stable contracts: transactions and authorization, persistence, protocol/room state, mission progression, editor save/undo, collision and movement. Add focused deterministic regression tests for bugs and run relevant tests before pushing. Do not silence genuine failures.
- **Current authored map design wins.** Maps, meshes, mission layouts and balancing are evolving: do not freeze exact object counts, fence ratios, art selections, coordinates, or arbitrary layout decisions in regression tests. Resolve saved IDs, semantic roles, transforms, authored anchors and current road/parking data dynamically; validate reachability, dry ground, collision clearance, round-trip and connectivity. For algorithm tests use self-contained synthetic fixtures, especially when a historical geometry arrangement is needed. Do not lock incidental implementation structure, exact source strings or unfinished feature design into tests; test the intended behavior through public entry points.
- Separate design diagnostics from stable behavioral guarantees. If a deliberate author edit changes an old assumption, update the test to the current contract; if a real route is blocked, fix it or document the concrete blocker. Pin clock/randomness for repeatability; don't change working art only to satisfy an obsolete snapshot. Use focused tests for everyday feature/art iteration; run the full regression at integration/release milestones: `DATABASE_URL="" bun test server/test --timeout 120000` in an isolated checkout (no live providers).
