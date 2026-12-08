# Design record

This file holds the text that no implementer needs: the outline, the rulings, and the alternatives.

## The outline and the rulings

The outline (`/workspace/.agent/wishem/reports/951/plan/951-outline.txt`) had two parts that can merge alone: the status in views (A) and out of date (B). The lead kept one change (ruling O1, rule 3 of "The size of a plan": B has two tasks, and a second change repeats a final review). The lead moved the Godot part to #1273, because the owner paused Godot work (O2). O3 accepted the decisions that a user sees. O4 gave port 4208. O6 sends the refusal of `tasks/result` from a client of the link to #949.

The plan review (`/workspace/.agent/wishem/reports/951/plan-review/951-plan-review.txt`) and the rulings of the lead (`951-plan-rulings.txt`, R1 to R10) changed the plan: the workbench views of a project come from #1275 (R1); one `made` for each component (R2); the link refuses `tasks/restore` (R3); the hash memo has two keys (R4); `made` follows the pending marks of #1264 (R5); the entry requirement is modified (R6); the PixiJS stub (R7); the specs of the Playwright test (R8); the minor findings (R9).

## Goals and non-goals

**Goals:** each item of #951 (the task members in the React and PixiJS renderers, out of date, the saved fact and its restore, the style guide of the states of a task). **Non-Goals:** the Godot renderer (#1273; D4 gives its names), the cycle views and the end-to-end run of #948 (#1268), secrets (#950), the guide topic `tasks` (#952), image generators, and the work of #1275.

## Alternatives

- **The view gets the raw entry of the part `tasks`.** Rejected: the entry holds `props`, `digest`, `version`, `pending`, and other fields that are internal to the runner. A view would depend on them. `TaskView` is a small contract that the three renderers can give.
- **`wishem.task` gives no value for a component with no entry.** Rejected: each view would need a test for no value. `IDLE_TASK` is the meaning of "a component with no entry is idle" of #949.
- **The `tasks` subsystem compares the props by name.** Rejected: it does not know the prop map of a script. The update subsystem knows it when the result applies, so it records field IDs, and the `tasks` subsystem compares field values of the store.
- **The hash covers each prop of the mark.** Rejected: a result that writes its own `image` would make the component out of date at once. The hash covers only the props that the result does not write.
- **SHA-256 for `propsHash`.** Rejected: `update` uses no Node.js API, and `crypto.subtle` is async. The hash only compares two states of one project; FNV-1a with 64 bits is enough.
- **A failed run clears out of date.** Rejected: #948 saves "the hash of the props of its last successful result", so the mark stays until a successful result.
- **The task storage in `host-nodejs`.** Rejected: `host-nodejs` would need the types and the input names of `update`, a new dependency between packages. `construct-manager` already depends on `update` and holds the script host that attaches the runner.
- **Only the source check of `tasks/restore` in the subsystem `tasks`.** Rejected: a client of the link selects its own subsystem IDs in `hello`, so it can attach the free ID `task-storage` (in `play`, in a product build, in a workbench with `--no-scripts`). The link refuses `tasks/restore` too (`refusedInputs`), and the subsystem keeps the source check as a second guard.
- **Two UI options that were not taken.** (The planner decided the look, as the brief gave no question to the owner.) (1) A `Callout` for each state, with the status as its title: too large for a view that shows a picture, and a callout for "Idle" is noise. (2) Only a text line with no badge: it does not match the status badges of the catalog (`ScriptStatusBadge`, `InstallStatus`), and a colour role helps to see a failure fast.
- **The stage refuses `tasks/stop`.** Rejected: a product view on the stage could not stop its task, and the product page of a build can. The stage passes only the two input types that a view needs.

## Probes

The planner ran no code. The facts of `main` come from a read of `renderer-react/src/view-tools.ts`, `Renderer.tsx`, `renderer-pixi/src/renderer.ts` and `types.ts`, `renderer-godot/godot/wishem/renderer.gd` and `main.gd`, `workbench-app/src/tools/stage-input.ts`, `scripts/start.ts`, `construct-manager/src/construct-list.ts`, `host-nodejs/src/start-construct.ts`, and `hub/src/types.ts` at `188e9f77`; the merge of `main` at `067484d0` changed none of these facts.

## The state of main

The state of `main` that shapes the design:

- `ViewTools` of `renderer-react` (`src/view-tools.ts`) has `setField`, `send`, `submit`, `assetComponent`, and `bytesUrl`. `assetComponent` of `core` is the shared read of the React tools and the PixiJS tools.
- `Renderer` reads only the part `store` with `useSyncExternalStore`. The `wishem` object is a `useMemo` of the component, the definition, the prop map, the input port, the assets, and `bytesUrl`.
- The PixiJS renderer gets no input port (`RendererOptions`). It calls `update` of each view only when the part `store` is a different object.
- The stage (`workbench-app/src/tools/stage-input.ts`) accepts only `update/send` and passes it to `play` with `constructs/send`. `constructs/send` passes each input type.
- The storage subsystems of `host-nodejs` write the model folder. `.wishem/` holds `blobs/` and `replaced/`. The `.gitignore` of a project of `wishem new` has the line `.wishem/`.

## Other work and open bugs

- #949 (`949-task-runner`, apply): this change merges after it. Shared files: `update/src/tasks.ts`, `task-result.ts`, `names.ts`, `index.ts`, `construct-manager/src/script-host/proxy.ts` and `protocol.ts`, `workbench-app/scripts/start.ts`, `tests/fixtures/tasks/` (this change copies it to `tasks-status/`), `src/start.tasks.guide.test.ts`, the update README.
- #1264 (`1264-task-chains`, plan final): shared `TaskEntry` (`event` can be `null`, `path`, `pending`, `cycle`) and `update/src/tasks.ts`. Either order: the second keeps one copy of the `event` change and adds the fields of the other to the restored entry of D6.
- #950 (planned now): shared `workbench-app/scripts/start.ts` (`onStart`), the panels of `workbench-app`, `docs/designer-guide.md`, `scripts/e2e-server.ts`, `playwright.config.ts`, `docs/flow/ports.md` (#950 uses port 4206), and the style guide screenshots. The second to merge rebases and takes the screenshots again.
- #952 (no plan): shared `agent/guide/view-api.md` and `renderers.md`. #952 writes the topic `tasks`; it links to the members that this change documents.
- #973 (`973-image-list-field`, merged and archived): this change adds its own requirement "The entity diagram of the task facts" and does not modify "The entity diagram of the model folder", so the two changes share no requirement. Shared: `scripts/e2e-server.ts` (port 4205), `playwright.config.ts`, `.gitignore`, `docs/flow/ports.md`, `docs/designer-guide.md`, the architecture README and `render.mjs`.
- #971 (`971-agent-package-tools`, merged and archived): shared `scripts/e2e-server.ts` (port 4204), `docs/flow/ports.md`, `render.mjs`, the README of `workbench-app`.
- #1275 (`1275-project-views`, plan): the page draws the views of `--views`, and it makes the package `@thrashplay/wishem-ui` (#1278). It blocks #951 and #1268. Steps 2 to 8 of the test guide need it. #1275 is not on `main` yet, so this change applies after it, and its delta of the requirement "The toolkit package" is a MODIFIED copy of the text of #1275. The archive of #1275 comes first.
- #949 and #1264 share `TaskEntry`, and both define the requirement "The part tasks holds the status of each task by its component". This change modifies it too. The second change to archive keeps the fields of both.
- #1268: steps 2 to 5 and 9 of #948 use the members of this change. #1273: the Godot part (D4).
- Open bugs: #1063 and #1039 (an e2e server left on its port after a cut or a timeout) apply to the server `--tasks`: the implementer stops it by its process group and reports each case. #1222 (the Vite cache in full runs of `workbench-app`) applies to the new Playwright test; the change does not fix it. #941 (the state of the update subsystem after a failure of the script process during a replay or a reload): `made` comes in the part `update` of the proxy, so it follows the same rules; the change does not fix #941. #1188 (a SIGTERM test of the workbench scripts): the restart test sends SIGTERM to the process group and waits for the exit with its own limit; it does not depend on the exit code.
- `host-nodejs/src/start-construct.ts` (`refusedInputs`) holds the refused inputs of the code and package storages on `main`; this change adds `tasks/restore` to the list.

## The decision of Question #1278

The owner decided on 2026-12-06 ([#1278](https://github.com/twin-digital/opus/issues/1278)): a project view imports toolkit components from `@thrashplay/wishem-ui`, a real package (`nodejs/wishem/ui`) with one barrel that exports the top-level components. #951 adds `TaskStatus` to it (design D9). The lead reads the decision as top-level components plus type-only exports of their props, as in the plan of #1275.

Choices of D9: `ui` depends on `core` for `TaskView`, and `TaskStatusProps.onStop` has a local result type, so `ui` does not depend on `renderer-react` (a package of the same layer, for one type). The test uses `useRender` of `ui`, so `ui` adds no Testing Library. The alternative, `InputOutcome` from `renderer-react`, was not taken because the PixiJS outcome and the React outcome then need one import of a renderer in the toolkit.

## What the merge of main changed

Merge of `origin/main` at `067484d0`. The line numbers in Task 3 (README, `view-api.md`, `system.md`, `guide-check.test.ts`, designer guide, `concepts.md`) moved and are updated. #971 and #973 are merged. The e2e ports 4204 and 4205 are in use (port 4208 is free). The fake image service, `hold()`, and `refusedInputs` of `start-construct.ts` are as the plan says. The requirements that this change modifies keep their names on `main`, except the requirements of #949 and #1275, which are not on `main`.
