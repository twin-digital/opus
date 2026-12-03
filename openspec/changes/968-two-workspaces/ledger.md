# Ledger #968

Branch 968-two-workspaces. Plan head 1c27808a. Draft PR #1195. Main (with #1015) merged at c71efc69.

| Task | State | Notes |
| ---- | ----- | ----- |
| 1 | done, reviewed (2 Minor, fixed or deferred) | commits ec724167..d2263936 |
| 2 | implemented, STOPPED | two fix rounds done (190ae2f2, 0f3c5715); T2-I4 open (Important) |
| 3 | open | needs T2 done; #1015 is merged |
| 4 | open | |

## Stop: T2-I4

`outsideLinks` walks real folders. It does not walk below `<side>/node_modules` or `node_modules/.pnpm` when that folder is itself a link to a folder inside the project. A link in that folder to `product/model` stays unseen (probes `.superpowers/probe2.mjs`, `probe2b.mjs`). pnpm makes no such top-level link; the owner makes it. Needs a lead decision: follow such a link (the target is below the root) or treat any link at that level as outside.

Cost fact: `outsideLinks` takes about 1 s on a tree of 1671 slots, 3 to 4 calls for each start.
Deferred (follow-up #1175): T1-M1, T2-M1, T2-M3, T2-M5.
