# SDD ledger — plan: openspec/changes/544-distribute-workbench/tasks.md

Spec: openspec/changes/544-distribute-workbench/ (design.md, specs/).
Plan: a91f0215 (opus planner). Merged main at 0a8a20c4 before Task 1.

Preflight (pairs that share a file or an interface):
| Tasks | Shared | Produces / consumes | Found |
| 1-4 | runWorkbench, cacheDir, serveFolders | 1 produces, 4 consumes | agree (design.md Interfaces) |
| 2-3 | writeNotices with notice | 2 produces, 3 consumes | agree (D8) |
| 2-5 | the rule that skips Wishem packages | 2 produces, 5 consumes | agree |
| 3-4 | src/launcher/cli.ts, README, designer-guide.md, install.guide.test.ts, arch doc | 3 creates, 4 extends | sequential; agree |
| 3-5 | install.guide.test.ts, turbo.json test:ui, designer-guide.md, README | 3 creates, 5 extends | sequential; agree |
| 4-5 | the project of wishem new | 4 produces, 5 consumes | agree |
Each task: its tests and its code agree with its own text; Task 3.2 checks npm behavior first and stops when it fails (a stop point of the plan, not a conflict).
Ruling: Task 3.2 failing is a plan defect: stop the apply and replan with an opus planner — cost if wrong: one task of rework.
Ruling: the copy of @twin-digital/vite-config in the archive changes no file outside nodejs/wishem/ — permitted — cost if wrong: the owner asks for a different source.
Task 1: dispatched (implementer: sonnet), base 0a8a20c4
Task 1: implementer DONE_WITH_CONCERNS, commit 762032df (workbench-app 875; finish-check ok). Concerns: vite and vite-config in both dependencies and devDependencies (repo-kit vite rule re-adds them); noisy expected Vite line in a test. Review dispatched (sonnet).
Task 1: review (sonnet): spec ❌ 1.3 in part, Needs fixes. Important: vite and vite-config in both dependencies and devDependencies; the reviewer's fix splits the shared repo-kit rule 'Add vite scripts and dependencies'.
Ruling: do not change the shared repo-kit rule — the flow file permits only the Wishem entries of .repo-kit.yml; keep the two entries in both lists (the archive reads only dependencies, so it is correct) and ask the owner in Question #838 (option 1: split the rule in a separate PR) — cost if wrong: one duplicate entry until the owner answers.
Task 1: minor (deferred): the serveFolders test prints the expected Vite refusal line; Task 3 must read the resolved versions of the caret ranges (@tailwindcss/vite, @vitejs/plugin-react, tailwindcss), not the ranges.
Task 1: complete (commits 0a8a20c..762032d, 1 Important ruled: #838)
Task 2: implementer DONE, commit 39f3ea39 (product-build 107). Review dispatched (sonnet).
Task 2: review (sonnet): spec ✅, quality Approved (Minors in task-2-review.txt).
Task 2: complete (commits 762032d..39f3ea3, review clean)
Task 3: dispatched (implementer: sonnet), base 39f3ea39
Task 3: implementer DONE_WITH_CONCERNS, commit 81a0418f (D1 passes: npm install of the archive outside the repo, 8.4 s cold; 22 turbo tasks; docs-check 32). Concerns: new/workbench are stubs (Task 4); docs-check architecture.test.ts changed (outside list); docs/README.md does not name designer-guide.md; context diagram 1130 px; extra writer option root; launcher at dist/launcher/cli.js. Review dispatched (sonnet).
Task 3: review (sonnet): spec ✅ (⚠ scripts/start.js only checked for existence → Task 4 runs it; ⚠ docs/README.md lacks designer-guide.md → Task 5 updates docs/README.md), quality Approved.
Task 3: minor (deferred): no test reads the archive package.json (exact versions, bundleDependencies); install test does not clear env or check resolution under prefix; TEST_FILE misses compiled dist tests (product-build/dist/build/_.test.js ships); turbo test:ui inputs miss workbench-app/vite.config.d/\**; root option public; fixture uses dist/cli.js; D7 says dist/cli.js; context diagram 1130 px; no check that vite-config is in the archive.
Task 3: complete (commits 39f3ea3..81a0418, review clean)
Task 4: dispatched (implementer: sonnet), base 81a0418f
Task 4: implementer DONE_WITH_CONCERNS, commit 2cd2cb86 (unit 25, test:ui 6, workbench-app 875). Concerns: configLoader 'runner' added to workbench-app start.ts (Vite wrote node_modules/.vite-temp in the install); spec/design line 'wishem: product: 0 component types, 0 entities' is not printed by start.ts; Tailwind needs no @source; a project view that imports a package at run time is untested. Review dispatched (sonnet).
Task 4: review (sonnet): spec ❌, Needs fixes. Important: no code prints the spec line 'wishem: product: 0 component types, 0 entities' (project/spec.md:30; design.md:454-455, 587 also show 'wishem: 1 component type, 1 entity'). configLoader 'runner' does not change a checkout; one manual pnpm start of a checkout is advised. Ruling: the spec is the authority, and the line tells the designer that the product loaded: the start script prints the product line when it mounts a product; the line of the workbench model follows what the code really prints, and design.md follows the code where the spec says nothing — cost if wrong: one line of output. Fix round 1 dispatched (sonnet, fresh).
Fix round 1 (Task 4): 7c295ec0 (product count line in start.ts; tests red then green; start.guide index shift; design.md example follows the code; manual pnpm start: 200). Re-review dispatched (sonnet).
Fix round 1 (Task 4) re-review (sonnet): FIXED, no new breakage.
Task 4: complete (commits 81a0418..7c295ec, review clean after 1 round)
Task 5: dispatched (implementer: sonnet), base 7c295ec0
Task 5: implementer DONE, commit 3037b6aa (test:ui 10 pass incl. Godot 13.5 s; break runs shown). Guide: step 2 one line; step 10 six lines. Steps 5-9 partly by hand. Concerns: turbo passThroughEnv the DOCKER and SSH variables for workbench-archive#test:ui; dist test files still ship. Review dispatched (sonnet).
Task 5: review (sonnet): spec ✅, Needs fixes. Important: godot.ui.test.ts skips with exit 0 when docker info fails, so CI can pass with no Godot test; it must fail when CI is set. Minor (deferred): new concepts.md Distribution lines lack the Proposed label. Fix round 1 dispatched (sonnet, fresh).
Fix round 1 (Task 5): ab9cb136 (Godot test fails when CI is set and Docker is missing; skip with reason locally; Proposed labels). Re-review dispatched (sonnet).
Fix round 1 (Task 5) re-review (sonnet): both FIXED, no new breakage.
Task 5: complete (commits 7c295ec..ab9cb13, review clean after 1 round)
Final review: dispatched (opus), base 4a00c9f7, head ab9cb136.
Final review (opus): With fixes. 1 Important (I1 compiled test files of product-build dist ship in the archive; the listing check misses them), 12 Minor; all 15 guide steps gave their results. Ruling: the fix wave takes I1, M1 (the product line in designer-guide, the README of workbench-archive, and the A4 and W1 milestone guides), M2 (keep private and license in the copied package.json), M3 (loadStart fallback hides the real missing-module error), M5 (unquoted cd in README.txt) under #704; M7 (the 120 s Godot limit against a cold image build in CI) is left: it needs a CI run. Fix wave dispatched (sonnet, fresh).
Fix wave: 3ce54500 (I1, M1, M2, M3 fixed with failing tests first; M5 test written after the fix, break shown; M7 left). Unit 31, build.guide 3, project.guide 5, install.guide 1, godot.ui 1. Scoped re-review dispatched (sonnet).
Fix wave re-review (sonnet): I1, M1, M2, M3, M5 FIXED; no new breakage (2 Minor notes in fix-wave-rereview.txt). Finisher dispatched (sonnet).
