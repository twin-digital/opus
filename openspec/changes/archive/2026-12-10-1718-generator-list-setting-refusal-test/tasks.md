# Tasks

Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Report each finding outside the task and do not correct it.

## Task 1: The step of a list setting that is not valid

Read: design.md "Context", D1, D2, D3, D4, "Rules of the tests", "Package Impact"; spec `wishem/agent/guide` requirement "The example of the topic generators runs in the workbench"

Files: `nodejs/wishem/workbench-app/src/start.generators.guide.test.ts`; `.changeset/1718-generator-list-setting-refusal-test.md` (one patch changeset for the four packages of design.md "Package Impact")

- [x] 1.1 Add step 12b of D1 and D2, the constant `LIST_NOT_VALID`, and the bound of D3 to `start.generators.guide.test.ts`. Update the header comment of D4. Verify that the test passes.
- [x] 1.2 Show the failing run of "Rules of the tests": remove the list check from the script of `nodejs/wishem/agent/guide/generators.md`, run the test, and record the failure. Put the check back, and verify that `git diff nodejs/wishem/agent` is empty.
- [x] 1.3 Add the changeset `.changeset/1718-generator-list-setting-refusal-test.md` with a patch for the four packages of design.md "Package Impact". Run typecheck and lint of `@thrashplay/wishem-workbench-app`. Run the test 5 times (3 plain, 2 under load) and report the 5 result lines.
