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
