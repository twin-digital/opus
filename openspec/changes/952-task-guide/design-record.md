# Design record

No implementer needs this file. It holds the proof of the cause, the alternatives, and the split.

## The probe on main

The earlier planner of #952 ran the real check (`startCheck` of `agent/src/check/check-program.ts`) on `main` at 1dc95f4d with task scripts. The files are in `/workspace/.agent/wishem/reports/952/plan/` (`zz-probe-952.test.ts.txt`, `probe-check.txt`, `probe.log`). Results:

- Each script with `import { task } from '@thrashplay/wishem-scripts'` gave `Import only types of "@thrashplay/wishem-scripts": use import type.` at 1:22.
- `fetch` gave `TS2304 Cannot find name 'fetch'.` `Buffer` gave `TS2591`.
- `task<Props>(...)` for the custom event `generate` in `Handlers<'generate'>` gave TS2322: `E` defaults to `ScriptEvent`, so `ScriptContext<CustomEvent<'generate'>>` does not fit.
- `generate: task(async ({ service }, { signal, bytes, progress, event }) => ...)` with no type argument, in `satisfies Handlers<'generate'>`, with a local declaration of `fetch`, gave only the import problem. With `"secrets": ["fake-image"]` in the sidecar, the result was the same.
- A wrong prop in the result (`{ nope: 1 }`) gave TS2322, so the check still checks the writes of a task.

## Alternatives

- **Permit each value of `@thrashplay/wishem-scripts`.** Rejected: the root entry also holds `isTask`, `taskOptions`, and the loader helpers. A script needs only `task`. One name keeps the rule small and the text clear.
- **A subpath `@thrashplay/wishem-scripts/task`.** Rejected: the import hook, the product build, and each test fixture use the root specifier.
- **Declare the globals only for a file with a task.** Rejected by the lead (ruling of 2026-12-07): one ambient file for each script; the guide states the rule.
- **`lib.dom.d.ts` or `@types/node` for a script.** Rejected: both declare much more than a task process has (`document`, `process`, `Buffer`, `require`), and the check would accept code that fails in a task process.
- **`setTimeout` for a poll.** Not declared: the PixelLab call of `guide/pixellab.md` gives the image at once, not a job. A later change can add it when a service needs a poll.
- **Ask the designer to add the key in `Settings`.** The lead ruling says "in Settings". `main` has no add form in `Settings` (only `Replace` and `Remove`; its empty text says that a component type panel asks for each secret). So the prompt names the field `Key of <name>` of the panel of the component type, and says that `Settings` replaces or removes a key. This is in the report as a decision that a user sees.
- **A Playwright test of the badge in this change.** Not added: the badge comes from the sidecar and the route, which the real-process test checks, and `secrets.guide.spec.ts` of #950 checks the badge for such data. The page flow from the wish box is #1358, with its own port.
- **A test service of its own.** Not added: the fake image service logs each request with `auth`, so a request with no key proves the fetch of a task without a key in code.

## The split

The outline (`/workspace/.agent/wishem/reports/952/plan/952-outline.txt`) had an independent part. The lead accepted the split on 2026-12-07 and created #1358 for Part B. This plan holds Part A.
