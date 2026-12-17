---
issue: https://github.com/twin-digital/opus/issues/2650
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The start tests of `workbench-app` start the full workbench for cases that a lower layer can check. `src/start.test.ts` starts `scripts/start.ts` as a child process in about 60 of its 110 tests. Each child start costs 0.3 to 2.7 s. The source issue #2208 and the study of #2427 name these files as the largest cost of the unit tests of `workbench-app`. This change is part A of the split of #2427.

## What Changes

- `scripts/start.ts` exports two small option functions. `optionsFromArgs(args)` turns the command-line arguments into the options of `startWorkbench`, and `main` uses it. `claudeAdapterOptions(options, env)` gives the options of the Claude adapter, and `startWorkbench` uses it. The behavior of the script does not change.
- The option cases of `start.test.ts` (a relative folder against `INIT_CWD`, an empty folder, a port that is not a number, a removed option) and the case `WISHEM_AGENT_MODEL` of `start.agent.guide.test.ts` move to unit tests of these functions.
- The child-process cases of `start.test.ts` that check the link, the store, the product, the construct manager, the scripts, the generated files, the product views, and the prop maps move to two new test files. These files start the workbench in the test process with `startWorkbench` and a real page server.
- A small set of real child starts stays in `start.test.ts`: the printed lines, the HTML page, each signal, the exit codes of `main`, the default start with no option, and the check of the product scripts in another process.
- `scripts/e2e-server.ts` gets its refusals of the tasks modes and its copy of the tasks fixture from a new module `scripts/e2e-server-tasks.ts`. Two copy cases and the refusal cases of `e2e-server.modes.test.ts` move to unit tests of that module. One real start stays for each mode.
- Each test of the files of this part is sorted: it needs a real start, or a lower layer checks it (design.md "The sort of the tests").
- A comment on #2650 gives the time of the files of this part before and after.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The change has `skip_specs: true`: no product behavior changes. The changes are test files, test helpers, and two refactors of scripts that keep their behavior. Each check of each moved test stays, at the new layer.

## Impact

- `nodejs/wishem/workbench-app`: `scripts/start.ts`, `scripts/e2e-server.ts`, the new `scripts/e2e-server-tasks.ts`, `src/start.test.ts`, `src/start.agent.guide.test.ts`, `src/e2e-server.modes.test.ts`, and new test files and one test helper.
- No other package changes. The dependents of `workbench-app` (`docs-check`, `three-renderers`, `workbench-archive`) get a patch bump for the gate.
- The guide start tests and the files `start.project-views.test.ts` and `start.view-packages.test.ts` are sorted, but their tests stay at their layer (design.md D6, D7).
