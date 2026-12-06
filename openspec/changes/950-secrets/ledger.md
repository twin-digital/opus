# Ledger (#950, sublead run 2)

Branch 950-secrets. Run 2 merged origin/main (no conflict).

| Task | State                                                                                      |
| ---- | ------------------------------------------------------------------------------------------ |
| 1    | reviewed, 0 C/I, 1 M rejected                                                              |
| 2    | implemented, reviewed; T2-I1 and T2-M1 fixed (NOT re-reviewed); T2-I2 escalated (stop)      |
| 3    | not started                                                                                |

Stop: T2-I2. The spec requires `value` on the Secret entity card. `docs/diagrams.md` line 64 says an entity card shows keys only. The lead decides which one changes (the card, the spec, or the rule). Then: fix render.mjs, SVGs and README, re-review T2, then T3.
