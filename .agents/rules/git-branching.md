# Git Branching & Integration

* **`main` = production / known-good baseline.** Only verified, tested features land here. When you deploy or share a stable build, it comes from `main`.
* **`dev` = integration / localhost testing.** Multiple feature branches (`feat/...`) merge into `dev` first so you can run the app locally, see how agents' changes behave together, and catch regressions before touching `main`.

### Keeping It Simple Without Over-Complicating Git

You do not need a heavy enterprise Git workflow. Just keep three rules tight:

* **Cut new agent branches from `dev` (or `main` when starting clean):** If `dev` already has accepted features you want the next agent to build on, branch from `dev`. If `dev` has experimental clutter you do not want in a feature yet, branch from `main`.
* **Test integrated features on `dev` locally:** Run your local build and smoke test on `dev` after merging feature branches there.
* **Promote `dev` to `main` only when stable:** Once `dev` feels solid on `localhost` and passes your checks, merge `dev` into `main`—and reset/recreate `dev` from `main` if `dev` ever gets messy or experimental.

One small catch with `localhost`: you can test **any** branch on `localhost` by checking it out locally. `dev` just gives you a shared place where combined agent work lives before becoming your release baseline on `main`.

---

## Pro-Tips: Bringing Cloud-Agent Work Into `dev` (Learned The Hard Way)

Core rule: **`dev` always wins.** Agent work is added *on top of* the latest `dev`; `dev` is never replaced or dragged backwards by an agent branch.

### Rules for the agent (before starting work)

* Run `git fetch origin` first, then cut your branch from the **latest `dev`** (or `main` only if the user explicitly says "start clean from main"). Never branch from an old/stale base — a stale base drags unrelated old commits into every later merge.
* One task = one branch = ideally **one commit**. Small changes only, nothing unrelated bundled in.
* Do **not** commit directly to `dev` or `main` unless the user explicitly tells you to. Prefer a feature branch / pull request for the user to integrate.
* Write commit messages in English, Conventional Commits format (see `regular-commits.md`).

### Rules for integrating agent work locally (for the user)

* Start clean: run `git status` first and stash/commit any unrelated dirty files before merging, pulling, or cherry-picking.
* **Safest default — fast-forward only:** if you have *no local commits of your own* on `dev`, use `git pull --ff-only` (or `git merge --ff-only <branch>`). This takes the agent's newest commit(s) exactly, with no merge commit and no surprises.
* **Normal `git merge` brings the whole branch**, not just the newest commit: every commit not already on `dev` since the branches split. Do not use it blindly on a branch cut from an old base (e.g. old `main`) — it will drag in unrelated old commits and conflict in files the task never touched.
* **Cherry-pick = copy one commit.** When only the newest agent commit is wanted, put it on top of current `dev` with `git switch dev` then `git cherry-pick <commit-hash>`. The copy gets a new hash; afterwards delete the old branch and never merge it later, or the same change lands twice and conflicts.
* **Squash and merge (GitHub PRs):** if the agent opened a PR, use GitHub's "Squash and merge" button. It turns all of the agent's commits into one neat commit on `dev`. Delete the branch afterwards.
* **If `dev` and `origin/dev` have diverged** (both ahead and behind, usually because both sides contain a version of the same feature): do not hand-mix conflict markers in files both sides rewrote. Instead: `git merge --abort` if a merge is stuck → back up local work first with `git branch backup-<name> HEAD` → if the remote version is the newer/complete one, `git reset --hard origin/dev` → verify with `git log --oneline -3`.
* After integrating, always verify: `git status` is clean, `git log --oneline -3` shows the expected history, and run the relevant tests (e.g. `bun test server/test/vehicle-catalog.test.js`, or `bun run test` for the full suite).
* Delete merged feature branches (and old backup branches once verified unneeded) so stale copies can't be merged by accident later.
