# Git Workflow — Simple Mode (Thiago, 2026-12-13)

Everyone commits straight to `dev`: Thiago, Rumi, Codex, Gemini.
No task branches, no worktrees. We work on different features, so
clashes should be rare.

## Rules

* **Shared handoff:** read and maintain root `TODO-SYNC.md` for active claims, blockers and concise test evidence.

* **Pull before you start, pull before you push.**
  `git pull --rebase origin dev` — if someone pushed meanwhile,
  your commits replay on top.
* **Commit small and push often.** A pushed commit is the visible
  claim on those files. Check `git log origin/dev -5` before
  starting so two agents don't grab the same feature.
* **Conflicts:** resolve semantically, keep both intents. Never
  force-push, never reset `dev`, never drop Thiago's work to make
  a push pass. If two changes truly can't coexist, ask Thiago.
* **Attribution:** each agent commits under its own author identity
  (`Rumi (Muse)`, Codex, Gemini) so `git log` shows who did what.
  Commit messages: English, Conventional Commits, with trailers:

  ```
  feat(missions): add Dockside Drop contract

  What changed and why, in 1-3 lines.

  Agent: Rumi (Muse)
  Tests: bun test server/test — 112 pass, 8 pre-existing fail; screenshot verified
  ```

* **`main` = production / known-good.** Promote `dev` -> `main`
  only when Thiago says so.
* No scratch files, screenshots or preview pages in commits.
