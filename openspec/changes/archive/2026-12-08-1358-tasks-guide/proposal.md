---
issue: https://github.com/twin-digital/opus/issues/1358
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

The guide topic `tasks` of #952 gives only what `main` had before #1272, #951, and #1264 merged. It does not say how a task reads a secret, how a view shows the status of a task, or what a chain of tasks does. Its short chain text has three wording faults (re-review of #952). The topic `pixellab` still says that no script can call PixelLab. No test shows that the agent can make a working task component from the wish box.

## What Changes

- The topic `tasks` gives `context.secrets`, the `Secrets` type of the generated `Handlers`, the secret guard (the refusal text, the mask `[secret <name>]`, the refused put and get), the errors of a missing secret and of a store, and the store of each place (workbench, `wishem start`, a product build).
- The topic `tasks` gives the status of a task in a view (`wishem.task`, `wishem.stopTask()`, `wishem.taskOf()`, `TaskStatus`) and "out of date", with a link to the topic `view-api`.
- The topic `tasks` gives the full text of a chain of tasks: `changed` from a task result, the path, the cycle, the pending marks, two paths to one component, and the validation warning. The text replaces the short chain text of #952 and corrects its three faults.
- The `ts` example of the topic `tasks` declares the secret `pixellab`, sends the key with the `fetch` of the context (#1365), and decodes the PNG of a PixelLab response. The test guide fixture uses the same code, and a test compares them.
- The topic `pixellab` says that a task calls PixelLab, with the declared secret `pixellab`, and points to the example of the topic `tasks`.
- The system prompt drops the rule "say that the use of a key is not documented yet".
- The test guide of this change: from the wish box, a scripted agent makes the workbench component `Picture` whose task calls the fake image service with a fake key. A real-process test and a Playwright spec (new e2e mode `--task-wish`) do the steps. One step for the owner uses the real model.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/guide`: the topic `tasks` (secrets, status, out of date, chains, the example), the topic `pixellab` (where the call runs), the system prompt (the rule of a key), and a new requirement that the example of `tasks` runs in the workbench.

## Impact

- `@thrashplay/wishem-agent`: `guide/tasks.md`, `guide/pixellab.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/guide-check.test.ts`, `src/system-prompt.test.ts`, `src/guide-pixellab.test.ts`.
- `@thrashplay/wishem-workbench-app`: `tests/fixtures/task-wish/`, `src/start.task-wish.guide.test.ts`, `scripts/e2e-server.ts` (mode `--task-wish`), `tests/task-wish.guide.spec.ts`, `src/e2e-server.modes.test.ts`, `tests/tasks-support.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `.gitignore`, `README.md`.
- No new package, process, relationship, or dependency. The architecture document does not change.
- Needs on `main` before the apply: #952 (PR #1416), #1272, #951, and #1365.
