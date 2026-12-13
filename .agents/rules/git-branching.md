# Git Branching & Integration — Multi-Agent Workflow

Thiago edits `dev` directly from his machine, often several times an hour,
sometimes with Codex / Gemini alongside. Agents (Rumi, Codex, Gemini, ...)
work in parallel without ever making Thiago reconcile their work for them.

**Core principle: `dev` is a river, not a throne. Nobody "wins".**
The latest `dev` is the shared truth at any moment. Whoever integrates
last does the merging work — and that is always the agent, never Thiago.

## Branches

* **`main` = production / known-good baseline.** Only verified, tested
  features land here. Promote `dev` -> `main` when `dev` feels solid.
* **`dev` = integration.** Thiago commits here directly. Agents do not.
* **Agent task branches:** `feat/<agent>-<task>`
  (e.g. `feat/rumi-mission-ui`, `feat/codex-traffic-flow`,
  `feat/gemini-landing-hero`). One task = one branch = ideally one commit.
  - Cut from the **latest** `origin/dev` after `git fetch origin`.
    Never branch from a stale base.
  - Push the branch early, even as WIP: a pushed branch is the visible
    claim on those files. Before starting, check `git branch -r` and the
    recent `dev` log for another agent already touching the same files;
    if so, split the work or coordinate instead of colliding.
  - Short-lived: hours, not days. A branch older than a day gets rebased
    onto current `dev` or re-cut from scratch — never merged blindly.
  - Delete the branch after it is integrated.

## Attribution — who did what, when

Git already records author + timestamp on every commit; use it properly
instead of typing it into messages by hand.

* Each agent commits under its **own author identity**, set once:
  `git config user.name "Rumi (Muse)"` / a matching email.
  Codex and Gemini do the same on Thiago's machine (per-session
  `GIT_AUTHOR_NAME` / `GIT_AUTHOR_EMAIL` if they share his checkout).
  Thiago's own commits stay under his name. `git log` then answers
  "which agent did what, and when" with no extra bookkeeping.
* Commit messages (English, Conventional Commits) carry trailers:

  ```
  feat(missions): add Dockside Drop contract + minimap diamonds

  What changed and why, in 1-3 lines. Systems/files touched.

  Agent: Rumi (Muse)
  Base: dev@83f1f5d
  Tests: bun test server/test — 116 pass, 4 pre-existing fail; in-game screenshot verified
  ```

  `Base:` is the `dev` commit the branch was cut from, so anyone can see
  how far `dev` has moved since. `Tests:` is the proof, not a promise.

## Integration — the agent does the work

Before reporting a task ready, the agent MUST:

1. `git fetch origin`, then rebase the branch onto latest `origin/dev`.
2. Resolve conflicts **semantically**: keep both intents. Never blindly
   keep-mine / keep-theirs, never drop Thiago's newer work to make a
   rebase pass. If two changes genuinely cannot coexist, stop and ask
   Thiago — that is a product decision, not a merge decision.
3. Re-run the relevant tests and visual checks **after** the rebase.
4. Push the branch and report: branch name, diff stat, base `dev` SHA,
   test proof. Then Thiago either merges it himself (squash is fine) or
   says "merge" and the agent fast-forwards `dev` and pushes.

## Hard rules

* Agents never commit directly to `dev` or `main` unless Thiago
  explicitly says so for that task (e.g. "push it to dev").
* Never force-push `dev` / `main`. Never reset `dev` to an agent branch.
  History Thiago can see is history that stays.
* No unrelated changes bundled into a task branch. Scratch files,
  screenshots and preview pages stay out of commits.
* If `dev` and a branch have both rewritten the same feature, the newer
  intent is discussed with Thiago before either side is discarded —
  there is no automatic winner.
