# Git Branching & Integration

* **`main` = production / known-good baseline.** Only verified, tested features land here. When you deploy or share a stable build, it comes from `main`.
* **`dev` = integration / localhost testing.** Multiple feature branches (`feat/...`) merge into `dev` first so you can run the app locally, see how agents' changes behave together, and catch regressions before touching `main`.

### Keeping It Simple Without Over-Complicating Git

You do not need a heavy enterprise Git workflow. Just keep three rules tight:

* **Cut new agent branches from `dev` (or `main` when starting clean):** If `dev` already has accepted features you want the next agent to build on, branch from `dev`. If `dev` has experimental clutter you do not want in a feature yet, branch from `main`.
* **Test integrated features on `dev` locally:** Run your local build and smoke test on `dev` after merging feature branches there.
* **Promote `dev` to `main` only when stable:** Once `dev` feels solid on `localhost` and passes your checks, merge `dev` into `main`—and reset/recreate `dev` from `main` if `dev` ever gets messy or experimental.

One small catch with `localhost`: you can test **any** branch on `localhost` by checking it out locally. `dev` just gives you a shared place where combined agent work lives before becoming your release baseline on `main`.
