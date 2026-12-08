# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773. Commit and push with `--no-verify`. PR #1393 is on main. Before Task 1, merge `main` into the branch and resolve the doc comments of `custom-event.ts`, `types.ts`, `send.ts`, `events.ts`, and `view-tools.ts` to the form of main. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Run lint of each changed package. Report each conflict ("Open work in the same files").

Order: Task 1, 2, 3, 4, 5.

## Task 1: The values and their check in scripts

Read: design.md "Context", "Goals / Non-Goals", D1, D2, "Examples", "Package Impact", "Tests and fixtures"; spec `wishem/scripts/script-contract` "A custom event carries values", "The values of a custom event have a fixed form"

Files: `scripts`: `src/custom-event.ts`, `src/custom-event.test.ts`, `src/types.ts`, the type test of the package, `src/index.ts`, `README.md` (section "The custom names"); each test of the repository that makes a `CustomEvent` by hand (add `values: {}`); `.changeset/1446-01-event-values.md`
Interfaces: produces `EventValue`, `EventValues`, `SendPayload.values`, `CustomEvent.values`, `EVENT_VALUE_LIMITS`, and `eventValuesProblem` (Task 2, 3, and 4 use them).

- [x] 1.1 Write the tests of `eventValuesProblem` first (each scenario of the requirement, each message of D2, the object with 10,000 getters with a count of the reads, the `Proxy` that throws, an object with a `null` prototype, an instance of a class) and the type test of `context.event.values.x`. Show the failing run.
- [x] 1.2 Write the types and the function (D1, D2), and export them from `src/index.ts`. The test `no-node` of the root entry still passes.
- [x] 1.3 Run the type check of each package that depends on `scripts` (`heavy.mjs pnpm exec turbo run typecheck --filter ...@thrashplay/wishem-scripts`, in parts that each end in less than 150 seconds) and correct each value of the type `CustomEvent` that has no `values`. Report the list.
- [x] 1.4 Update the README. Add the changeset (minor of `@thrashplay/wishem-scripts`). Run build, typecheck, lint, and test of `@thrashplay/wishem-scripts`.

## Task 2: update/send carries and checks the values

Read: design.md "Context", D1, D2, D3, "Examples", "Tests and fixtures", "Open work in the same files"; spec `wishem/update/update-subsystem` "update/send gives the values to the handler", "The update subsystem refuses values that are not correct"; spec `wishem/update/tasks` "The event of a task of a custom name holds the values"

Files: `update`: `src/send.ts`, `src/events.ts`, `src/update.ts` (`eventOf`), the tests of `update/send` and of the marks, `README.md` (section "update/send and update/resume"); `construct-manager`: `src/script-host/host.test.ts`, `src/script-host/host-test-support.ts` (a helper `send(name, values)`); `.changeset/1446-02-update-send-values.md`
Interfaces: consumes Task 1. Produces the event `{ type, values }` of a handler and of a mark.

- [x] 2.1 Write the tests first: each scenario of the two new requirements ("A handler sets a field from a value", "A replay with values" with three different values, "An input with no values", "A name of Object.prototype" as the test "values.toString is undefined", "A value that is an object", "Values that are a list", "Too many values"), and the two scenarios of the task requirement. Show the failing run.
- [x] 2.2 Change `send.ts`, `events.ts`, and `eventOf` (D3). Each existing test of `update/send` still passes with no change of its expected payload.
- [x] 2.3 Add the test of `host.test.ts`: an `update/send` with values reaches a handler of the workbench script process. It is a test with a real process: each wait has its own limit of at least 3 times the expected time, and no process is left. Run it 5 times (3 plain, 2 with `under-load.mjs`) and report the result lines.
- [x] 2.4 Update the README. Add the changeset (minor of `@thrashplay/wishem-update`, patch of `@thrashplay/wishem-construct-manager`). Run build, typecheck, lint, and test of the two packages.

## Task 3: wishem.send(name, values) and the stub

Read: design.md "Context", D2, D4, D5, "Examples", "Tests and fixtures"; spec `wishem/renderer-html/views` "A view gets the tools to send inputs", "send checks the values", "The stub of the prop wishem records send"; spec `wishem/distribution/product-page` "A view of a product build sends the values of a custom event"

Files: `renderer-react`: `src/view-tools.ts`, its test file, `README.md` (the line of `wishem.send`); `product-build`: `src/page/ProductPage.test.tsx`; `.changeset/1446-03-view-send-values.md`
Interfaces: consumes Task 1. Produces `ViewTools.send(name, values?)` and the call `{ kind: 'send', name, values? }` (Task 4 and Task 5 use them).

- [x] 3.1 Write the tests first: the scenarios "A direction" and "A value that is an object", a call with no values that sends the payload `{ component, name }` with no key `values`, the two scenarios of the stub, and "A direction in a build" (use the helpers of `ProductPage.test.tsx`, and no raw link message). Show the failing run.
- [x] 3.2 Change `createViewTools` and `stubViewTools` (D4).
- [x] 3.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-renderer-react`, patch of `@thrashplay/wishem-product-build`). Run build, typecheck, lint, and test of the two packages.

## Task 4: The guide, the system prompt, and the documents

Read: design.md D1, D2, D6, D7, "Examples", "Risks / Trade-offs"; spec `wishem/agent/guide` "The topic view-api gives the values of a custom event", "The topic script-api gives the values of a custom event", "The system prompt gives the values of a custom event"

Files: `agent`: `guide/view-api.md`, `guide/script-api.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/guide-check.test.ts` (only when a new example needs an entry); `docs/glossary.md`; `docs/concepts.md`; `docs/designer-guide.md`; `.changeset/1446-04-guide-event-values.md`
Interfaces: consumes `EVENT_VALUE_LIMITS` of Task 1 and the types of Task 1 and Task 3.

- [ ] 4.1 Write the tests of the four scenarios first (the two examples in the type check of the guide, the limits in `view-api`, the text of the system prompt). Show the failing run.
- [ ] 4.2 Change the two topics and the system prompt (D6). Follow `docs/brand.md` for each text that the agent says to the designer.
- [ ] 4.3 Change the glossary, `concepts.md`, and the designer guide (D7). Run Prettier on the files.
- [ ] 4.4 Add the changeset (patch of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent`.

## Task 5: The stage sends the values, and the test guide

Read: design.md "Context", D5, "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/stage` "A view on the stage sends the values of a custom event"

Files: `workbench-app`: `tests/fixtures/stage-send/views/Count.tsx` (the button `Add 5`), `tests/fixtures/stage-send/scripts/Count.ts` (the handler `add`), `tests/stage-send.guide.spec.ts` (one new test), `src/tools/stage-input.test.ts` (the two scenarios of the delta with a fake port), `README.md` (the stage and the project `stage-send`); `.changeset/1446-05-stage-values.md`
Interfaces: consumes Task 2 and Task 3.

- [ ] 5.1 Write the two unit tests of `stage-input.test.ts` (the values pass to `constructs/send`; a refusal of the product construct for values that are not correct gives `invalid`). They pass with no change of `stage-input.ts`: report that. If one fails, stop and report it.
- [ ] 5.2 Add the button and the handler to the fixture, and the test "a product view on the stage sends add with a value" ("Tests and fixtures"). Remove the handler `add` for a moment, show that the test fails, and restore it.
- [ ] 5.3 Run the project `stage-send` 5 times (3 plain, 2 with `under-load.mjs`): `WISHEM_E2E_SERVERS=stage-send node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-send`. Report the 5 result lines.
- [ ] 5.4 Update the README. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.
