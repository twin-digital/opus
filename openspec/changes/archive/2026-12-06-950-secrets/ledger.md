# Ledger (#950, sublead run 5)

Branch 950-secrets. Merged origin/main (067484d0) in f548d3b8: mechanical conflicts in `e2e-server.ts` (modes `--secrets` 4206 and `--image-list` 4205 both kept), `ports.md`, `architecture/README.md`. No requirement changed by the merge.

| Task | State                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------- |
| 1    | reviewed, 0 C/I, 1 M rejected                                                                  |
| 2    | reviewed and re-reviewed; 0 open                                                               |
| 3    | D6 to D8 applied; fixed in 3 rounds, re-reviewed twice; 0 open (T3-I4 text-only, no re-review) |

Checks of run 5: tsc, lint, vitest of core, agent, docs-check, host-nodejs, scripts and workbench-app (Node 26; host-nodejs and workbench-app also Node 24); `render.mjs --check`; Playwright projects of `workbench-app` (secrets, type-panel, style-guide in groups, workbench, product, run) in the re-reviews. Known flake: `src/main.test.tsx` on Node 24 under load (passes alone).

Notes for the lead: `tasks.md` 3.5 no longer asks for a built-game text (D7; #1272 adds it). `design.md:65`, `design-record.md` and `proposal.md` still plan the built-game error for #1272. The `Findings:` line of `apply4/T3-review.txt` says 8 for 9 IDs; `.superpowers/T3-review.txt` is the corrected copy.

Next: final review (not started).
