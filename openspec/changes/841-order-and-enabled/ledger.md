# SDD ledger — plan: openspec/changes/841-order-and-enabled/tasks.md

Spec: openspec/changes/841-order-and-enabled/ (design.md, specs/).
Plan: 2a072bd1 (opus planner). Merged main e656df40 (de352157) and reconcile 1 (335bfbd7, #846); merged main 69d56697 with #842 (32774a07) and reconcile 2 (ff37331a, new D19). Draft PR #866.
Reconcile 2 review (opus): With fixes. Important: the requirement "A view gets the tools to send inputs" is not copied and conflicts with D13 (ViewHost useMemo deps; two components of one type). 5 Minor.
Ruling: one plan fix (sonnet) for the Important and the 5 Minors, then one scoped re-review (sonnet), then the preflight — cost if wrong: one more plan round.
Plan fix dispatched (sonnet).
Plan fix (sonnet): 9a846992 (Important and 5 Minors; new rule: holdWarnings gives one warning for each distinct sidecar, field, holder and entity). use-part.test.tsx path checked. Scoped re-review dispatched (sonnet).
Plan fix re-review (sonnet): Important and Minors 1-4 FIXED; Minor 5 PARTLY (no task changes view-warnings.ts; hold.test.ts expectation wrong). Lead agent fixed the text: Task 4 Files has view-warnings.ts; 4.1 tests one cycle edge per component in hold.test.ts and one warning per distinct sidecar, field, holder, entity in view-warnings.test.ts. Validate and prettier ok.
Plan head: 6d020ac2 (after two reconciles, review and fix). Push of the plan fixes waits for the first task push.

Preflight (pairs that share a file or an interface):
| Tasks | Shared | Produces / consumes | Found |
| 1-2 | enabledComponents | 1 produces, 2 consumes | agree (design Interfaces) |
| 1-3 | StoreInputs.setEntityEnabled, setComponentEnabled | 1 produces, 3 consumes | agree |
| 1-4 | Renderer.tsx, view-tools (ViewToolsTarget, memo deps), enabledComponents | 1.6 migrates mechanically, 4 draws in order | sequential; agree (D13, D19) |
| 1-5, 1-6 | the store part form over the link, propsOf / Views.props | 1 produces, 5 and 6 consume | agree (D19) |
| 1-7 | ProductPanel.tsx, EntityInspector.tsx, entity-name.ts | 1.8 migrates mechanically, 7 adds the flags | sequential; agree |
| 3-7 | ProductChange flag operations | 3 produces, 7 consumes | agree (design Interfaces) |
| 4/5/6/7-8 | the drawn order, data-wishem-component, the panel | 4-7 produce, 8 tests end to end | agree (test guide) |
Each task: its tests and its code agree with its own text.
Ruling: run the tasks in plan order, one at a time, because Task 1 migrates the files that Tasks 4 and 7 change — cost if wrong: none (the order is the plan's).
Task 1: dispatched (implementer: sonnet), base 6d020ac2
Task 1: implementer DONE_WITH_CONCERNS, 18 commits 3d6f8261..d8ae0d04 (every Wishem package: lint, typecheck, tests, test:ui pass; no screenshot baseline changed; finish-check ok). Concerns: a3 scripts view-inputs.mjs and render-from-port.mjs fail on main since #842 (Bug #871, R1); productChanges sends replace-model for a flag, component ID or order change until Task 3; a construct-manager test renamed to one problem; concepts.md Native behaviors left to Task 2; some milestone scripts not run. Review dispatched (sonnet).
Task 1: review (opus): spec ✅, Needs fixes. Important: (1) PixiJS and Godot key a drawn object by the component ID alone, so a component that keeps its ID and changes type reuses the old object (gap in D12); (2) productChanges sends add-entity before remove-entity, so an add that reuses the component IDs of a removed entity is refused; (3) the test of two joined problems (problemsOf, "; ") is lost. 5 Minor (task-1-review.txt), deferred.
Ruling: fix all three now, not item 2 in Task 3, because Task 1 made the regression and each later task builds on it — D12 gets the key of a drawn object (component ID and type); productChanges sends replace-model when an added entity reuses a component ID of a removed entity — cost if wrong: one more round.
Fix round 1 (Task 1) dispatched (sonnet, fresh).
Fix round 1 (Task 1): a1f6a26d (key <component id>:<type> in pixi and godot, a moved component keeps its object and the hit test reports the current entity; D12 names the key; replace-model when an added entity reuses a removed component ID; joined-problems test restored, mutation shown). pixi 129, godot vitest 43 + test:godot 154, construct-manager 376; finish-check ok. Re-review dispatched (sonnet).
Fix round 1 (Task 1) re-review (sonnet): all three FIXED, no new breakage.
Task 1: complete (commits 6d020ac..a1f6a26, review clean after 1 round; 5 Minor deferred)
Task 2: dispatched (implementer: sonnet), base 1e71b780
Task 2: implementer DONE_WITH_CONCERNS, commit 5720614f (update 44 with 9 red first, sample-product 65, construct-manager 376, three-renderers 73; finish-check ok). Concerns: the disabled-Counter test and the skip test had no red run (written after the code / passed before); the fault message form and path ['behaviors', id, entity, component, ...] chosen by the implementer; construct-manager.test.ts and product-construct.test.ts changed (outside the list) for the new path. Review dispatched (sonnet).
Task 2: review (sonnet): spec ✅, Needs fixes (report only). Important: no failing run for the disabled-Counter test of count-behavior.test.ts and for 'skips a disabled component'; the mutation is to ignore enabled (entity.components in place of enabledComponents). 5 Minor, deferred. Fix round 1 (Task 2) dispatched (sonnet, fresh): run the mutation, save the failing runs, restore.
Fix round 1 (Task 2): no commit; both tests fail under the mutation (enabledComponents -> current.components): update 'expected [1, 11] to deeply equal [1, 10]', count-behavior 'expected 3 to be 0'; restored, update 44, sample-product 65; finish-check ok. Re-review dispatched (sonnet).
Fix round 1 (Task 2) re-review (sonnet): FIXED, no new breakage.
Task 2: complete (commits 1e71b78..5720614, review clean after 1 round; 5 Minor deferred)
Task 3: dispatched (implementer: sonnet), base 5720614f
Task 3: implementer DONE, commit a19811f4 (construct-manager 383, command 71, workbench-app 882; finish-check ok). 3.1 red: 4 of 5 new tests failed; 3.2 red by reverting product-changes.ts. Review dispatched (sonnet).
Task 3: review (sonnet): spec ✅, quality Approved. 3 Minor (task-3-review.txt); one: no construct-manager test sends an entity flag change (the spec scenario "A hand edit of the flag of an entity" is covered at the productChanges unit level only) — deferred to the final review fix wave.
Task 3: complete (commits 5720614..a19811f, review clean)
Task 4: dispatched (implementer: sonnet), base a19811f4
Task 4: implementer DONE, commit 6a80f155 (15 red first; renderer-react 335, workbench-app 882, three-renderers 73, product-build 107, sample-product 65; ...renderer-react build 21, typecheck 25, test 27; render --check no SVG change; finish-check ok). Concerns: the holdWarnings dedupe test passed before the code (old hold.ts gave one cycle); the test 'held entity components in order' now expects the order of the components. Review dispatched (sonnet).
Task 4: review (sonnet): spec ✅, quality Approved. 4 Minor (task-4-review.txt), deferred to the final fix wave: no mutation run recorded for the holdWarnings dedupe test; that test does not separate cycles that differ in one of field, holder or entity; definitions and entities rebuilt each render; indirect key parsing in a test.
Task 4: complete (commits a19811f..6a80f15, review clean)
Task 5: dispatched (implementer: sonnet), base 6a80f155
Task 5: implementer DONE, commit 31b0b9af (6 red first; renderer-pixi 135; ...renderer-pixi build, typecheck, test ok; pixi-page test:ui 2; finish-check ok). Renamed test 'in the order of the definitions' to 'of the components'. Review dispatched (sonnet).
Task 5: review (sonnet): spec ✅, quality Approved. 3 Minor (task-5-review.txt), deferred.
Task 5: complete (commits 6a80f15..31b0b9a, review clean)
Task 6: dispatched (implementer: sonnet), base 31b0b9af
Task 6: implementer DONE_WITH_CONCERNS, commit 6a9b86df (test:godot 5 red then 161; vitest 43, test:ui 3; three-renderers test:ui 4; finish-check ok). Concerns: a missing enabled flag counts as disabled (as core enabledComponents); test 'nodes follow the entities and then the definitions' replaced by 'entities and then the components' (D10); old ObjectDB leak warnings. Review dispatched (sonnet).
Task 6: review (sonnet): spec ✅, quality Approved. 3 Minor (task-6-review.txt), deferred to the final fix wave: the test "...is freed" does not check that the node is freed; no test of a missing enabled flag (the store always holds a boolean, so the branch is defensive); one test depends on the order of update calls.
Task 6: complete (commits 31b0b9a..6a9b86d, review clean)
Task 7: dispatched (implementer: sonnet), base 6a9b86df
Task 7: implementer DONE, commit 35c52854 (26 red first; vitest 908; test:ui 156 + 43; docs-check 32; render --check current; finish-check ok). Baselines changed: components-light/dark, product-light/dark (looked at in both themes). Concerns: three Playwright tests written after the code, break shown; uncheck() fails on the controlled checkbox, click() used; EntityListItem.enabled required; no changeset (brief names none). Review dispatched (sonnet).
Task 7: review (sonnet): spec ✅, quality Approved. 7 Minor (task-7-review.txt), deferred; also for the final review: look at full-size crops of the five new specimens in components-light/dark.png, and check the margin of the new Playwright tests (default time limits). The workbench-app changeset is design item 13, written by the finisher.
Task 7: complete (commits 6a9b86d..35c5285, review clean)
Task 8: dispatched (implementer: sonnet), base 35c52854
Task 8: implementer DONE_WITH_CONCERNS, commit 30f0b2f7 (order project 5/5 two runs; React broken on purpose: 4 of 5 fail; workbench-app vitest 908; test:ui per project: style-guide 140, workbench 20, product 16, list 8, run 15, order 5; finish-check ok). Concerns: 8.2 not done (guide steps by hand; the ...core filter; test:ui of pixi-page, three-renderers, product-build, renderer-godot, workbench-archive); the test covers guide steps 2 and 4-10, not 1, 3, 11, 12; one full test:ui run went past 140 s and left four servers (killed).
Ruling: the final review does 8.2 (each guide step by hand, build/typecheck/test with the ...core filter, and test:ui of each dependent), as the flow gives it to the final reviewer; the Task 8 review checks 8.1 and whether steps 1, 3, 11, 12 can be automated — cost if wrong: one more task round.
Review dispatched (sonnet).
Task 8: review (sonnet): spec ✅ (8.1), Needs fixes. Important: the one break shown fails tests 2-5 at the first disabled-count assertion and never reaches the step 9 hand-edit, step 10 stop/start and post-rewind assertions; test 1 cannot fail under it. 4 Minor in the same files (README 'five projects'; test 2 reads before without a wait, test 1 '>= 0'; reset() waits 300 ms, openLink and submit with no limit; poll throws a bare 'timeout'). Ruling: fix round 1 takes the Important and the 4 Minors (same files, #704). Fix round 1 (Task 8) dispatched (sonnet, fresh).
Fix round 1 (Task 8): 05a113e6 (tests and README only; five breaks, each fails its target: renderer order and panel order fail test 1 (legend-order assertion added), hand edit ignored fails steps 8-9, flags lost on restart fails step 10, rewind not restored fails the rewind test; 4 Minors fixed; order 5/5 two runs; finish-check ok; no server or container left). Re-review dispatched (sonnet).
Fix round 1 (Task 8) re-review (sonnet): PARTLY FIXED. Open: the step 10 entity flag was never seen to fail alone; new Important: the reset() wait for state.json is true at once (it reads what it wrote) and hides a race (the host watcher at start-construct.ts:144 reads the restore asynchronously). Fix round 2 (Task 8) dispatched (sonnet, fresh).
Fix round 2 (Task 8): 36285d7b (test only; reset() waits for the product store of the hub to equal the original entities, 15 s; race shown: SETTLE_MS 1500 fails 2 with the old reset, 5 pass with the new; entity flag of step 10 fails alone at spec:287; order 5/5 two runs; finish-check ok). Re-review dispatched (sonnet).
Fix round 2 (Task 8) re-review (sonnet): both FIXED, no new breakage.
Task 8: complete (commits 35c5285..36285d7, review clean after 2 rounds; 8.2 goes to the final review by ruling)
Final review: dispatched (opus), base 69d56697, head 9be1b433.
Final review (opus): With fixes. 1 Important (I1: the merge of main breaks four product-build tests that use the old record form of components: product-process.test.ts:269 and :298-303, build-product.test.ts 'names the file of a problem of the model'; no text conflict), 3 Minors to fix (M1 product.spec.ts:264 second link client race and port.submit limit at :292; M2 product-changes.test.ts case 'keeps its ID and gets a new type'; M3 construct-manager test of an entity flag hand edit), 26 other Minors deferred (5 are update tests that #843 removes; guide step 3 says localhost, start prints 127.0.0.1). All 12 guide steps by hand OK; ...core build/typecheck/test OK; test:ui of each touched package OK; specimens checked at full size. Ruling: the fix wave merges main first, then takes I1, M1-M3 and the guide step 3 address — cost if wrong: one more round. Fix wave dispatched (sonnet, fresh).
Fix wave: merge 789fb9bd (no text conflict), b7f435b7 (I1: two product-build test files migrated; 4 failures reproduced, then 69/69), cdfdd6be (M1-M3, guide steps 3-4 address). construct-manager 385, workbench-app 910, product-build 222; merge-touched packages typecheck and test ok; product.spec.ts 16; finish-check ok; no Agreed item touched. Scoped re-review dispatched (sonnet).
Fix wave re-review (sonnet): I1, M1, M2, M3 and the guide address FIXED; no new breakage. The rewind submits at product.spec.ts:205 and :210 have no own limit (not in the fix; deferred). Finisher dispatched (sonnet).
