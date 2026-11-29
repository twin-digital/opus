# SDD ledger — plan: openspec/changes/895-assets-collection/tasks.md

Spec: openspec/changes/895-assets-collection/ (design.md, specs/). Plan 6b55ab61 (planner b1879e94, opus review, opus revision). Draft PR #903.
Ruling: run the tasks in plan order, one at a time — the tasks share core and the store — cost if wrong: none (the order is the plan's).
Ruling: #895 runs while #843 is in apply; the reconcile lists of design.md ("What to reconcile") apply at the merge of whichever change merges second — cost if wrong: one merge with conflicts in core.
Task 1: dispatched (implementer: sonnet), base 6b55ab61
Task 1: implementer DONE_WITH_CONCERNS, commits 2c8e2639, 9c5accb2, 4b9d17ce, 4d71f5f8 (finish-check ok; test:godot 163; tests and typecheck of each Wishem package). Concerns: enabled tests for assets passed first (enabledComponents already generic); godot.ui edit callbacks keep assets: model.assets; glossary ID entry (Agreed) lists a_ (agrees with #894 Agreed a_<UUID>; recorded in the change). Review dispatched (sonnet).
Task 1: review (sonnet): spec ✅, Approved. Important 1 (core README said state.json holds assets; true only after Task 5): fixed by the lead agent, 4a7390e8 (sentence removed; Task 5 writes it). 3 Minor deferred (glossary Asset entry names later features; sameDefinitions counts assets; ID entry lists c_).
Task 1: complete (commits 6b55ab6..4a7390e). Pushed.
Ruling: Task 5 adds the sentence on state.json and assets to the core README.
Task 2: dispatched (implementer: sonnet), base 4a7390e8
Task 2: implementer DONE_WITH_CONCERNS, commits 9421b9a5, eb918abd (core 465; finish-check ok). Concerns: acceptsMediaType needs a normalized lowercase type/subtype (#896/#900 must normalize); non-string requires/accept items print without quotes; concepts Assets section labels from #894. Review dispatched (sonnet).
Task 2: review (sonnet): spec ✅, Approved, 4 Minor deferred (glossary order; acceptsMediaType doc comment + test of normalization — the duty noted on #896 and #900; Agreed label of the store-refusal sentences in concepts.md; non-string problem text).
Task 2: complete (commits 4a7390e..eb918ab). Pushed.
Task 3: dispatched (implementer: sonnet), base eb918abd
Task 3: implementer DONE_WITH_CONCERNS, commits 6c3b915e, 771f4932, 5ebd17fd (core 514; finish-check ok). Concerns: hub/link tests of 3.3 passed at once; remove-asset problem path after removal (as remove-entity); add-entity refuses a component ID of an asset with a new text; createStore test 9 -> 12 input types. Review dispatched (sonnet).
Task 3: review (sonnet): spec ✅, Approved, 3 Minor deferred to the final fix wave (M1 test that add-entity refuses a component ID of an asset; M2 test of the delta scenario 'A clear of a hash'; M3 README row of remove-asset). Break test of store.ts: each of 10 breaks fails a suite.
Task 3: complete (commits eb918ab..5ebd17f). Pushed.
Task 4: dispatched (implementer: sonnet), base 5ebd17fd
Task 4: implementer DONE_WITH_CONCERNS, commits 3790ea0c..8523e7d5 (finish-check ok). Concerns: update.test.ts was failing from Task 3 (stale input list), fixed here (note on #521); generated-types test cannot fail first (view-types.test.ts has the red run); one break test of the panel; no Playwright run (no component or baseline changed). Ruling: each later task review of #895 runs test with the filter ...@thrashplay/wishem-core. Review dispatched (sonnet).
Task 4: review (sonnet): spec ✅, Approved, 4 Minor deferred (M1 mixed-case bytes commit test; M2 view-types mix test name; M3 generated-types test cannot fail; M4 one set-field in the missing-asset test). test ...core 36/36.
Task 4: complete (commits 5ebd17f..8523e7d). Pushed.
Task 5: dispatched (implementer: sonnet), base 8523e7d5
Task 5: implementer DONE_WITH_CONCERNS, commits f14f5cb9..25d8aa68 (finish-check ok; test ...host-nodejs 30/30). Concerns: several tests passed at once (hold of an asset input, read-only definitions, hand edit that removes an asset in use, start-construct asset test, withSource); read-only test skipped for uid 0; cli.signal.test.ts mock got assets: []; one line crossing in the entity diagram (checked in Docker). Review dispatched (sonnet).
Task 5: review (sonnet): spec ✅, Approved, 4 Minor deferred (M1 hand-edit test does not reach the asset code; M2 order and enabled of several assets through a write and a read; M3 command README sentence; M4 no label on Component-Asset line).
Task 5: complete (commits 8523e7d..25d8aa6). Pushed.
Task 6: dispatched (implementer: sonnet), base 25d8aa68
Task 6: implementer DONE, commit f8bde652 (breaks fail both renderer tests; finish-check ok). Notes: pixi asset-field test model needs an asset and accept; test:godot runs the whole suite (165); ObjectDB leak warnings at exit not compared with the base. Review dispatched (sonnet).
Task 6: review (sonnet): spec ✅, Approved, 2 Minor deferred (DATA_FIELD in the pixi test; tests check the prop map only). Godot leak warnings are the same on the base.
Task 6: complete (commits 25d8aa6..f8bde65). Pushed.
Task 7: dispatched (implementer: sonnet), base f8bde652
Task 7: implementer DONE_WITH_CONCERNS, commits cf10623c, 341d0b0d (construct-manager 418; finish-check ok). Concerns: 7.2 tests passed at once (a break of productChanges fails 2 of 5); an entity value that names a removed asset gets no clear-field (entities removed first); a helper filters the Counter to tell two sources apart. Review dispatched (sonnet).
Task 7: review (sonnet): spec ✅, Approved, 2 Minor deferred (M1 a case where a removed entity and a removed asset name each other; M2 filter the sent() helper by asset component IDs). 16 removal cases sent through a real store: no refusal, same model.
Task 7: complete (commits f8bde65..341d0b0). Pushed.
Task 8: dispatched (implementer: sonnet), base 341d0b0d
Task 8: implementer DONE, commits 6a1313e1, eb35345f (start of play 854 ms on the base; break of the assets write fails step 5; manual guide run corrected 3 results in design.md; finish-check ok). Review dispatched (sonnet).
Task 8: review (sonnet): spec ✅, Needs fixes: Important 1 the test timeout 120 s < 12 waits of 15 s; fixed by the lead agent, 2baa653b (200 s; design.md and tasks.md). Manual guide run by the reviewer: each step gave its result. 3 Minor deferred.
Task 8: complete (commits 341d0b0..2baa653). Pushed.
Ruling: Task 9 moves to the follow-up issue #906 (milestone [WSH] Assets, blocked by #874, board Blocked), by the rule of design.md 'The task that needs #874': #874 is not on main. The 4 requirements, changesets 16-18, the asset payload, and the README text leave the plan of #895 (text fix, sonnet).
Ruling: the 'Workflow follow-up' break-test before the final review is not done; the flow runs the break-tests once at the completion of the milestone (#805).
Plan text fix (sonnet) dispatched.
Plan text fix (sonnet): d3df5df7 (4 requirements, changesets 16-18, the asset payload removed; Task 9 points to #906). Pushed. Apply complete (Tasks 1-8; Task 9 moved). Final review (opus) dispatched.
Final review (opus): Ready to merge. 0 Critical, 0 Important, 8 new Minor (M1-M8). Dependents of core: build typecheck test pass (17 packages, --force); test:godot 165; test:ui of 6 packages pass; test guide steps 1-11 by hand give their result; render --check; Task 9 requirements absent. Ruling: the final fix wave fixes M1-M8 and the deferred T2-M1..M3, T3-M1, T3-M3, T4-M1, T4-M2, T4-M4, T5-M1..M3, T6-M1, T7-M1, T7-M2, T8-M1, T8-M2 (each in a touched file, under ~15 min, #704); T4-M3 (generated-types.test.ts cannot fail) goes to a follow-up issue (finisher). Fix wave dispatched (sonnet).
Fix wave (sonnet): 854867ca, 782def76, b6bab612 (all listed findings fixed except T4-M3 by ruling; 7 packages lint/typecheck/test pass; finish-check ok). Re-review dispatched (sonnet).
Fix wave re-review (sonnet): Clean. Finisher (sonnet) dispatched.
