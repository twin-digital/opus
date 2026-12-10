# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout. A test leaves no file in the temporary folder of the run and no process behind, on a pass and on a failure. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; a run on Node.js 24 is reported as "not run: not installed". No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. Docs use ASD-STE100 (`~/.claude/rules/documentation.md`).

Task 2 needs Task 1: the test of Task 1 reads each `tsx` block that imports the toolkit, and the block of `generators` passes it only after Task 2. Task 1 lists that block as the one known failure of its new test, and Task 2 removes the exception.

## Task 1: The topic view-api and the system prompt give the toolkit of a workbench view

Read: "Context", D1, D2, D4, "Other work and open bugs"; spec wishem/agent/guide "The topic view-api gives the toolkit of a workbench view", "Each workbench view example of the guide follows the rules of the toolkit", "The system prompt points to the toolkit of a workbench view".

Files: `nodejs/wishem/agent/guide/view-api.md`, `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/src/guide-toolkit.test.ts` (new), `nodejs/wishem/agent/src/system-prompt.test.ts`, `.changeset/1842-01-toolkit-of-a-workbench-view.md`
Interfaces: produces the section `## The toolkit of a workbench view` of `view-api.md` and an exported or local function in `guide-toolkit.test.ts` that gives the rule failures of one `tsx` block (Task 2 removes the exception of the `generators` block).

- [ ] 1.1 Write failing tests: `guide-toolkit.test.ts` (D4: the list against the exports of `@thrashplay/wishem-ui`, the AST rules for each `tsx` block that imports the toolkit, the `setField` rule of `view-api`, and the three broken copies that must fail), with the `tsx` block of `generators.md` as the one named exception; and the new case of `system-prompt.test.ts`. Verify that they fail for the missing section, for `TitleBadge`, for `EditableTitle`, and for the system prompt.
- [ ] 1.2 Add the section of D1 to `view-api.md`, after "What a view imports". Change `TitleBadge`, `EditableTitle`, and the text before `Status` (and `Status`, if it is a workbench view) as D2 says. Add one line to the rules of `prompt/system.md`: write each view of the target `workbench` with the components of `@thrashplay/wishem-ui`, and follow the section "The toolkit of a workbench view" of the topic `view-api`. Verify that the tests of 1.1, `guide-examples.test.ts`, `guide-check.test.ts`, `guide-topics.test.ts`, `guide.test.ts`, and `system-prompt.test.ts` pass.
- [ ] 1.3 Add changeset `1842-01` (`@thrashplay/wishem-agent` minor). Run Prettier on the changed files. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.

## Task 2: The view example of the topic generators uses the toolkit

Read: "Context", D3, D4, "UI", "The test guide"; spec wishem/agent/guide "The view of the topic generators uses the toolkit", "Each workbench view example of the guide follows the rules of the toolkit".

Files: `nodejs/wishem/agent/guide/generators.md`, `nodejs/wishem/agent/src/guide-toolkit.test.ts`, `nodejs/wishem/workbench-app/src/generators-view.guide.test.tsx` (new), `nodejs/wishem/workbench-app/.gitignore`, `.changeset/1842-02-generator-view-example.md`
Interfaces: consumes the rule function of `guide-toolkit.test.ts` of Task 1; consumes `readGuideTopic` of `@thrashplay/wishem-agent`.

- [ ] 2.1 Write failing tests: remove the exception of the `generators` block in `guide-toolkit.test.ts`; write `generators-view.guide.test.tsx` (D4) with each scenario of "The view of the topic generators uses the toolkit". Verify that they fail on the current block (a `div` root, no `Field`, no batch size).
- [ ] 2.2 Replace the `tsx` block of the section "The view" of `generators.md` with the block of D3, and change the text before it. Verify that the tests of 2.1, `guide-check.test.ts`, `guide-examples.test.ts`, `guide-generators.test.ts`, and `src/start.generators.guide.test.ts` of `workbench-app` pass. Run `generators-view.guide.test.tsx` 3 times; each run passes.
- [ ] 2.3 Add changeset `1842-02` (`@thrashplay/wishem-agent` patch, `@thrashplay/wishem-workbench-app` patch). Run Prettier on the changed files. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` and the same command with `--filter @thrashplay/wishem-workbench-app` pass.

## Workflow follow-up

- Run the steps of "The test guide" before the final review.
- The final proof runs one real agent wish and records the generator view that the agent writes ("The test guide", the check of the issue).
- Archive the change and sync the delta spec into `openspec/specs/wishem/agent/guide/spec.md`.
