# SDD ledger — plan: openspec/changes/925-component-field/tasks.md

Apply started 2026-11-29 (plan a3efd5c0, draft PR #928). Base a3efd5c0.

- Task 1: dispatched (implementer: sonnet), base a3efd5c0
- Task 1: implementer DONE, commit b80f2f8f (finish-check ok; typecheck of six packages passes, no source change outside core). Concerns: three existing tests changed their expected text (seven field types, requires message); prettier on the glossary row. Review dispatched (sonnet).
- Task 1: review (sonnet) spec ✅, Approved, 0 C / 0 I / 2 M (M1: a cast in place of the typeof narrowing of requires survives the tests, same behavior; M2: README paragraph on bytes, asset, component is one long block). Minors go to the final review. Task 1 complete.
- Task 2: implementer DONE, commit 4160fb72. Concerns: broke check in store.ts in place of toInputProblems (toInputProblems is read only on a failed validation); targets get the store name ''; label Names crosses only its own line. Review dispatched (sonnet).
- Task 2: review (sonnet) spec ✅, Approved, 0 C / 0 I / 4 M (M1 test title C1 vs CA in store.hub.test.ts; M2 validate-model repeats requirementOf; M3 docs say workbench validation reads the product model before Task 3 passes targets; M4 glossary Component reference last sentence unclear). Minors go to the final review (M3 is closed by Task 3). Task 2 complete.
- Task 3: dispatched (implementer: sonnet), base ec49dc6e
- Task 3: implementer DONE, commit 6da57188. Concerns: no test of a later read of the product folder with no targets; hand-edit test is in start-construct.test.ts; tests yield with setImmediate after applied; boxes not ticked (finisher). Review dispatched (sonnet).
- Task 3: review (sonnet) spec ✅, Needs fixes, 0 C / 1 I / 2 M. I1: no test checks that the product storage gets no targets (a mutant with targets passes 171 tests). Minors: hand-edit test location (accepted); setImmediate yield is safe (microtasks), add a comment. Fix round 1 dispatched (sonnet), base 6da57188.
- Task 3: fix round 1 DONE, commit 5a7e15b0 (test: product storage gets no targets; fails with the break; setImmediate comments). Scoped re-review dispatched (sonnet).
- Task 3: scoped re-review (sonnet) Clean, 0 C / 0 I / 0 M. Task 3 complete.
- Task 4: dispatched (implementer: sonnet), base b248d8c7
- Task 4: implementer DONE_WITH_CONCERNS, commit f8cfddba (test:godot 166 pass). Concerns: first hold test used a component ID and passed with the break (changed to an entity ID); set-field test of 4.4 passes with namedBy broken (added a test for an added entity with a component value); prettier on two test files. Review dispatched (sonnet).
- Task 4: review (sonnet) spec ✅, Approved, 0 C / 0 I / 3 M (set-field test does not say it is not the namedBy guard; as never cast in update.test.ts; Renderer.test.tsx relies on hold.test.ts for no hold). Minors go to the final review. Task 4 complete.
- Task 5: dispatched (implementer: sonnet), base 4ef88ad1
- Task 5: implementer DONE, commit d9ce63ed. Concerns: query picks reference warnings by path (entities or assets; no warning code); definitions.ts needed no change (toField copies requires; break made tests fail); FIELD_TYPES assertion already existed. Review dispatched (sonnet).
- Task 5: review (sonnet) spec ✅, Approved, 0 C / 0 I / 3 M (no test of a bad reference inside an asset: removing assets from the path filter survives; referenceWarnings picks by path[0] with casts, fragile for a later warning; no tool test of a bad requires item). Minors go to the final review. Task 5 complete.
