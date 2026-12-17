---
trigger: always_on
description: Schedule and create regular git commits in English after meaningful milestones.
---

# Regular Git Commits

- Always write all git commit messages, descriptions, and related notes in **English**.
- Create a git commit regularly after completing each meaningful unit of work (e.g., a new feature, visual milestone, substantial bug fix, or configuration update) instead of letting large uncommitted diffs accumulate.
- **Skip committing** for very small bug fixes, minor tweaks, or quick follow-up adjustments unless explicitly requested by the user.
- Use concise Conventional Commits format in English (e.g., `feat: add spline road network and coastal pier`, `chore: add live-reload dev server`, `docs: add building manifest and todo list`).
- Before committing, check `git status` and avoid staging temporary/raw scratch files or unintended artifacts.
- Never force-push or rewrite published history unless explicitly requested by the user.
- Agents commit under their own author identity (e.g. `Rumi (Muse)`) so `git log` shows which agent did what and when; see `git-branching.md`.
- Agent commits end with trailers: `Agent: <name>`, `Base: dev@<sha the branch was cut from>`, `Tests: <proof actually run>`.
