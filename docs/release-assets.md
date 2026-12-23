# Optional: immutable game assets with two prior releases

The default deploy is unchanged. With no `GAME_RELEASE_ASSETS_DIR`, exact
`/game-ui/<commit>/…` URLs still revalidate and only the running commit is
served. Local dev and its editable ETags always stay on this path.

For a staged deployment, create an absolute asset directory **outside** the
live Git checkout on the same filesystem as its staging subdirectories. Run
the helper with the full numbered release commit *before* restarting or
enabling the opt-in:

```sh
bun deploy/stage-release-assets.js FULL_RELEASE_COMMIT /absolute/release-assets
```

The helper archives tracked public assets and the game shell from Git, not from
a dirty checkout. It rejects links/submodules and publishes each completed
snapshot by atomic rename. It prepares the current and up to two numbered
first-parent predecessors, including different commits with the same release
number. The app only trusts the current manifest's explicitly retained hashes.
Use the production service account or ensure it can read the resulting files.
Never edit, reuse, or rsync over a snapshot directory named for a commit.

Set `GAME_RELEASE_ASSETS_DIR=/absolute/release-assets` in the app's
deployment environment only after staging the currently running commit. Stage
every future target after fetching but before restart. A missing active
snapshot fails startup rather than advertising immutable, mismatched bytes.
Keep Nginx routing `/game-ui/` through Bun; don't alias the parent snapshot
directory publicly. Pages that contain runtime configuration remain no-store.
Old tabs may fetch retained commit-specific modules, maps, and the public
Customs frame, but this doesn't promise compatibility between old clients and
new protocol revisions.

After a healthy release, periodically remove **generated** snapshot directories
older than the current and retained commits (check the live `/version` and
its active manifest first); this helper does not delete historical releases.
A disposable cloud rehearsal staged three real snapshots in about 1.1 seconds
and used 181 MiB of disk. These are not production latency or disk benchmarks.
Rollback: unset the opt-in before restarting if you need the old checkout path.


The public lobby, character setup, feature board, showroom and payment receipt
pages also bind their HTML and declared entry assets to the active staged
snapshot. Their exact versioned JavaScript and stylesheet dependencies can be
loaded by an older retained tab; plain navigation URLs, authentication and
backend APIs do not change. Previously staged folders without these optional
pages use the matching unversioned page/assets instead of broken snapshot links.
This does not make every site image immutable, and does not change the
existing opt-in staging requirement.
