# Ledger: 1917-filter-entity-asset-lists

Branch `1917-plan` from `origin/main` `0c8473de8`. Issue #1917, milestone `[WSH] Manual game creation R1` (marker #1634). Split from #1668 (rulings R1 to R3 of 2026-12-10). Blocked by #713.

## Outline (written before the design)

Parts and seams:

- S1 `list-filter.ts` (new, pure): `matchesFilter` and the terms of an entity and of an asset.
- S2 `ListFilter` (new): the search box, `Clear filter`, Escape, and the status region.
- S3 `EntityList` and `AssetList` hold the filter text, and show the count and the message for no match. `ProductPanel` gives the terms and handles Ctrl+F.

Tasks:

1. The match function (S1).
2. The filter box, with its style guide specimens (S2).
3. The filter of the entity list, with its specimens (S3).
4. The filter of the asset list, with its specimens (S3).
5. Ctrl+F goes to the entity filter.
6. The test guide and its browser test.

Dependencies: 1 and 2 before 3 and 4; 3 before 5; 3, 4, and 5 before 6. Task 3 after #713 merges.

Decomposition: 6 tasks, and no part that can merge alone and gives the person a full result (Tasks 3 and 4 share Tasks 1 and 2). One change. The specimens of task 6 of the outline of #1668 are in Tasks 2, 3, and 4, because `openspec/config.yaml` puts the style guide work in the task of the component.

## Apply

Branch `1917-apply` from `origin/main` `2910ae054`. Sublead run 2 (2026-12-12). #713 is merged; main merged into the branch (59a2953e1, README conflict resolved). UI runs: not run: UI run (a gate runner runs them).

| Task | State                                                   | Notes                                                                                                               |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1    | done (review: 0 C, 0 I, 2 M)                            | list-filter.ts and its test; reports in .superpowers/T1-*.txt                                                       |
| 2    | done (review: 0 C, 0 I, 2 M)                            | ListFilter and specimens; CI ui-part style-guide failed on baselines, see T2                                        |
| 3    | done (review: 0 C, 0 I, 0 M)                            | e0391bb5a; 3.2 baselines: not run: UI run                                                                           |
| 4    | done (review: 0 C, 1 I fixed, 0 M)                      | 710100b24, 6dca19539; 4.2 and 4.3 baselines: not run: UI run                                                        |
| 5    | done (review: 0 C, 0 I, 0 M)                            | 3f63a6945; package lint ok                                                                                          |
| 6    | done, not run: UI run (review: 0 C, 1 I escalated, 1 M) | 6a2c8b2dc; the break run and 5 runs of list-filter.guide.spec.ts and all baselines (T2 to T4) go to the gate runner |
