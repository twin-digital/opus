# Design record

Text that no implementer needs. The design (design.md) gives the short form of each item.

## The state on main at the plan (2026-12-06)

See proposal.md for the reason and the split with #1272. The brief of the milestone is issue #948. Its items marked **Agreed** bind this design. The current state that shapes the design:

- A script sidecar (`<Name>.script.json`) holds `componentType`, `props`, and the optional `wish` and `wishCode`. `parseScriptSidecar` (`scripts/src/sidecar.ts`) ignores other keys. The generator (`scripts/src/script-types.ts`) writes `<Name>.script.gen.ts`. `writeScript` of the agent keeps the unknown keys of a sidecar (`agent/src/tools/write-code.ts`).
- The page reads the script sidecars from the code parts (`code`, `product-code`) and parses them in `workbench-app/src/components/script-status.ts`.
- The page reaches the workbench process through the link and through the Vite development server. `POST /import` and `/@wishem/product-views.json` are Vite middlewares of `scripts/start.ts`. `POST /import` refuses a missing or foreign `Origin` with `isAllowedOrigin` of `host-nodejs/link-server`.
- Each accepted input is in the record. A value that goes into an input, a part, or a file of the project breaks the rule of #948. So the page cannot get or set a secret through the link.
- `host-nodejs` exports each file of `src/` as a subpath (`./*`). `workbench-app`, `construct-manager`, and `product-build` already depend on it.

## D7. The place of the secret guard (record for #1272; ruling O2)

#948 says that the update subsystem applies the secret guard with the checks of a write. The guard is in the parent of the task process instead: the script host, the launcher, and `run.mjs`. The parent reads the values for the task, so it is the one place that has them outside the code of the designer. It checks each `done` (the result, its keys, and the error), each `progress`, and each `bytes-put`, and it replaces a value in each output line. A refused result goes to the hub as `tasks/result` with the error and no writes, so the task is `failed` and no write applies. Reason: when the update subsystem checks, the value is already in an input. It then goes through the hub to the update subsystem, which in the workbench runs in the workbench script process with the code of the designer. A refused input is not in the record, but the value has gone into two more processes. The rule "A task result whose writes contain the value of a secret is refused" stays true. The guard finds the exact text of a value. It does not find an encoded copy, for example in Base64.

## D8. Question 2 of #948: a task of a distributed product (record)

A product build has no secret store of its own. In this milestone, the product process of a build (`run.mjs`) reads the secret store of the user who runs it, at the same place as the workbench (#1272 builds it). On the computer of the designer, a built game thus finds the keys. On the computer of an end user, the store has no key, and each task that declares a secret fails with `The secret "<name>" is not in the secret store.` The build holds no value. A product that calls a paid service for an end user needs a later design, for example a service of the designer that holds the key. That is not in the milestone `[WSH] Tasks`.

## D4. Alternatives of the secret store

Alternatives: the keychain of the operating system (not in scope); one file in each project (rejected by #948: a secret is never in the files of the project); `replaceFile` of `host-nodejs` (rejected: it keeps a copy in `.wishem/replaced/`, which is a file of the project).

## Other work and open bugs (full)

- #949 (`949-task-runner`, apply in progress): Task 1 changes `scripts/src/types.ts`, `src/index.ts`, `README.md`, and maybe `src/script-types.ts`; Task 8 changes `workbench-app/scripts/start.ts`, `docs/architecture/render.mjs`, `README.md` and the SVG files, `docs/concepts.md`, `docs/glossary.md`, and `nodejs/wishem/CLAUDE.md`. Either order: the second change merges the text and runs `render.mjs` again.
- #1264 (`1264-task-chains`, plan final): adds `path` to `TaskMark`; it shares `docs/concepts.md` and `docs/glossary.md`. No source file is shared.
- #951 (planned now): the status of a task in views; it will likely change `ComponentTypePanel.tsx`, `ComponentTypeTool.tsx`, `ComponentTypePanelSpecimens.tsx`, and `scripts/README.md`. This change puts its specimens in a new file to keep the screenshots of the component type panel apart.
- #1221 (Bug, open: minor gaps of the component type panel): shares `ComponentTypePanel.tsx`, `ComponentTypeTool.tsx`, and `ComponentTypePanelSpecimens.tsx`. This change does not fix it, and keeps its ids unique.
- #971 (`971-agent-package-tools`, apply): changes `scripts/start.ts`, `scripts/e2e-server.ts`, `playwright.config.ts`, `src/e2e-server.modes.test.ts`, `tests/style-guide.spec.ts`, and `render.mjs`; it uses port 4204. Either order: merge the modes and the options.
- #973 (`973-image-list-field`, plan): changes `scripts/e2e-server.ts`, `playwright.config.ts`, `src/e2e-server.modes.test.ts`, `docs/flow/ports.md`, `.gitignore`, `docs/designer-guide.md`, `docs/architecture/README.md`, and `render.mjs`; it uses port 4205. This change uses port 4206.
- #1272 (new): builds on this change; see proposal.md.
- Open bugs on nearby code: #1222 (the Vite dependency cache in full test runs of `workbench-app`) and #1224 (a flaky wish box UI test) can affect the UI runs of Task 3; the change does not fix them. #1063 and #1039 (servers left after a cut test run): the new e2e mode uses the same server code and cleanup. #943 (a label in the container diagram): Task 2 keeps that label. No open bug touches the store or the sidecar.
