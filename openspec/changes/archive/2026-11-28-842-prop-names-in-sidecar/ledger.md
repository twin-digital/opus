# SDD ledger — plan: openspec/changes/842-prop-names-in-sidecar/tasks.md

Spec: openspec/changes/842-prop-names-in-sidecar/ (design.md, specs/).
Plan: b5e1e429 (opus planner). Base main 4a00c9f7 (no merge needed yet).

Preflight (pairs that share a file or an interface):
| Tasks | Shared | Produces / consumes | Found |
| 1-2 | parseSidecar, isPropName, newPropMap, mappedProps | 1 produces, 2 consumes | agree (design Interfaces) |
| 1-3 | the form of the map and the warning kinds | 1 defines, 3 mirrors in PixiJS | agree (Decisions 2, 6) |
| 1-4 | the form of the map | 1 defines, 4 mirrors in GDScript | agree |
| 1/3/4-5 | the three renderers | 1, 3, 4 produce; 5 consumes in the end-to-end test | agree |
| 2-5 | the generate script and the architecture document | 2 changes the script; 5 the doc | agree |
Each task: its tests and its code agree with its own text.
Cross-change: #841 (planned in parallel) changes renderer-react Renderer.tsx, view-tools.ts, hold.ts, renderer-pixi renderer.ts, renderer-godot renderer.gd and views.gd, the three-renderers guide test, the workbench-app fixtures, and the requirement "setField sends a set-field input for the component of the view" of wishem/renderer-html/views.
Ruling: #842 applies first, because it is planned and has no blocker; #841 merges main after #842 and copies the requirement of renderer-html/views again from main before its archive — cost if wrong: one merge with conflicts in #841.
Task 1: dispatched (implementer: sonnet), base b5e1e429
Task 1: implementer DONE_WITH_CONCERNS, commit 78a0b0ea (renderer-react 287, sample-product 60, three-renderers 73, product-build 104, workbench-app 872, docs-check 32). Concerns: generator not touched (Task 2); collectViews ignores a bad map of another kind; one cycle warning for two names; four sidecars recreated from Decision 10; fresh worktree needs all wishem builds. Review dispatched (sonnet).
Task 1: review (sonnet): spec ❌, Needs fixes. Important: the sample-product test "The sidecars of the sample product have prop maps" (brief 1.3) is missing. 6 Minor (task-1-review.txt). Cannot-verify items checked by the lead agent: the three tests read the repository sidecars. The reviewer could not write its file (it ran pinned to the 544 worktree: the lead agent had moved with cd, not EnterWorktree); the lead agent wrote task-1-review.txt from its result.
Ruling: fix round 1 takes the Important only; the 6 Minors are deferred to the final review, where #704 lets the fix wave take Minors in touched files — cost if wrong: Minors stay until the final review.
Fix round 1 (Task 1) dispatched (sonnet, fresh).
Fix round 1 (Task 1): 680bc03c (sample-product prop-map test, 2 scenarios; red with Count.view.json broken, then 62 pass; finish-check ok). Re-review dispatched (sonnet).
Fix round 1 (Task 1) re-review (sonnet): FIXED, no new breakage.
Task 1: complete (commits b5e1e42..680bc03, review clean after 1 round; 6 Minor deferred)
Task 2: dispatched (implementer: sonnet), base 680bc03c
Task 2: implementer DONE_WITH_CONCERNS, commit eb42a6cd (renderer-react 318, workbench-app 878 incl. start 77; finish-check ok). Concerns: 2.3 tests written after code, break shown (5 fail); result lists sidecars with a map as current, generate.ts counts only .view.gen.ts; beforeSidecarWrite test hook; renderViewTypes optional propMap; warning order from guide step 6; reserved names an error only for react; names-and-types.mjs Bad sidecar given a map; start.test two-label wait for the hub. Review dispatched (sonnet).
Task 2: review (sonnet): spec ✅, Needs fixes. Important: the break-the-code evidence for 2.3 is one mutation (types from labels) with no failing run in the report; it does not reach the map-write, pixi, sample-product, --check, one-line start, and rewind tests. 6 Minor (task-2-review.txt), deferred to the final review. Fix round 1 dispatched (sonnet, fresh): break the map write, show the failing runs, restore.
Fix round 1 (Task 2): no commit; 5 mutations, each 2.3 test failed under at least one (fix2-break-1..5.txt); code restored, dist rebuilt; workbench-app 878 pass; finish-check ok. Re-review dispatched (sonnet).
Fix round 1 (Task 2) re-review (sonnet): FIXED, no new breakage.
Task 2: complete (commits 680bc03..eb42a6c, review clean after 1 round; 6 Minor deferred)
Task 3: dispatched (implementer: sonnet), base eb42a6cd
Task 3: implementer DONE_WITH_CONCERNS, commit 99b55750 (39 red then renderer-pixi 127, pixi-page 86; lint, typecheck, build ok). Concerns: mappedProps in sidecar.ts; finish-check warning: .changeset/842-pixi-prop-map.md names renderer-pixi and pixi-page (design changeset 3 is renderer-pixi only; pixi-page is in changeset 6). Review dispatched (sonnet).
Task 3: review (sonnet): spec ✅, quality Approved. 3 Minor (task-3-review.txt); one: .changeset/842-pixi-prop-map.md lists pixi-page patch, which belongs in design changeset 6.
Ruling: Task 5 writes changeset 6 and removes pixi-page from 842-pixi-prop-map.md (the Task 5 dispatch carries this) — cost if wrong: one changeset line for the final review.
Task 3: complete (commits eb42a6c..99b5575, review clean)
Task 4: dispatched (implementer: sonnet), base 99b55750
Task 4: implementer DONE_WITH_CONCERNS, commit 622cc761 (9 red + script errors, then test:godot 152, godot.ui 2, pack.ui 1; lint, typecheck ok; finish-check ok except the Task 3 changeset warning). Concerns: godot.ui warning test rewritten in 4 phases; warnings sort by name. Review dispatched (sonnet).
Task 4: review (sonnet): spec ✅, quality Approved. 3 Minor (task-4-review.txt): brief says map order but code sorts by name (Decision 6 is the authority: sort by name); phase 2 of godot.ui.test.ts does not spread ...model.
Task 4: complete (commits 99b5575..622cc76, review clean)
Task 5: dispatched (implementer: sonnet), base 622cc761
Task 5: implementer DONE_WITH_CONCERNS, commits b16ac15b, 0592fa6a, be2c151c (step 17 red on the scratch revert of the PixiJS map, scratch commit gone; test:ui 4/4; no Godot container left; three-renderers lint, typecheck, test ok; docs-check ok; render --check ok). Concerns: finish-check WARN, changeset 6 lists 5 packages; guide step 2 expects one sidecar with no props, 5 Godot test fixtures have none; milestone notes at a3 section 8 and a5 section 11.
Ruling: accept the changeset 6 WARN — design changeset 6 is one change (the sidecars hold their maps) across five packages, as ~/.claude/rules/changesets.md permits for one change — cost if wrong: split one changeset file.
Review dispatched (sonnet).
Task 5: review (sonnet): spec ✅, quality Approved. 4 Minor (task-5-review.txt): arch README:171 Renderer row still says one prop for each field; design guide step 2 (and lines 142, 399) expects one sidecar with no props, but 4 more fixtures lack props by intent (the guide text is wrong, not the fixtures); step 17 comment two lines.
Task 5: complete (commits 622cc76..be2c151, review clean)
Final review: dispatched (opus), base 4a00c9f7, head be2c151c.
Final review (opus): With fixes. 1 Important (I-1: main's designer-guide.md from #846 tells a designer to write .view.json by hand; after this change such a sidecar needs props: fix in the merge of main, widen the Follow-up issue to wishem start of a project, list the Agreed items: glossary Sidecar and the three #839 Prop names items), 4 Minors to fix (M-A guide step 2 five lines and counts 20/14; M-B arch README:171; M-C spawnSync with no timeout in generate.test.ts; M-D workbench-app README:126), 18 other Minors deferred. Ruling: the fix wave merges main first, then takes I-1, M-A to M-D, and the 1000 ms vi.waitFor default in start.test.ts (a touched file, #704); the other Minors go to one R1 Tech Debt issue — cost if wrong: Minors stay open. Fix wave dispatched (sonnet, fresh).
Fix wave: merge 8e9d532d (no conflict), fixes 90e8f7ff (I-1, M-A..M-D, waitFor limits; M-C hang shown failing). workbench-app 882, workbench-archive 31 + test:ui 10, render --check ok; finish-check ok (changeset WARN accepted). Agreed items touched: glossary Sidecar and three #839 Prop names items (no blueprint item changed). Scoped re-review dispatched (sonnet).
Fix wave re-review (sonnet): all six items FIXED, no new breakage. 1 Minor outside the fixes (design.md:321 'no product outside the repository'). Finisher dispatched (sonnet; brief .superpowers/finisher-brief.md).
