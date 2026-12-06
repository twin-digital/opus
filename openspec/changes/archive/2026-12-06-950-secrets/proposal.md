---
issue: https://github.com/twin-digital/opus/issues/950
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

A task of the milestone `[WSH] Tasks` (#948) calls a service that needs a key. The key must not go into the model, the record, the joined state, or the files of a project. Wishem has no place for such a key, and a script cannot say which keys it needs. This change adds the secret store, the declared secrets of a script, and the panels that show and ask for a key.

## What Changes

- The sidecar of a script can declare its secrets: `"secrets": ["retro-diffusion"]`. The load checks each name. The generator writes the type `Secrets` of the declared names.
- The **secret store** is one JSON file of the user, outside each project: `$WISHEM_SECRETS_FILE`, else `$XDG_CONFIG_HOME/wishem/secrets.json`, else `~/.config/wishem/secrets.json` (on Windows `%APPDATA%\wishem\secrets.json`). The folder has the mode 0700, and the file has the mode 0600. Each write is atomic. A value has 8 to 4096 characters.
- The workbench process serves the routes `GET`, `PUT`, and `DELETE` of `/@wishem/secrets`. No route, log line, error text, record, or UI element gives a value.
- The component type panel shows the badge `Needs a key` when the script of the type declares a secret that the store does not hold, and asks for it with a password field and the button `Save key`.
- The new panel `Settings` of the workbench has the group `Secrets`. It shows the names of the secrets, and it can replace and remove a secret. It never shows a value.
- The design records question 2 of #948 (a task of a distributed product needs a secret) and the place of the secret guard.
- The architecture document shows the secret store as a container and has an entity diagram of the store.

## The split with #1272

The lead split #950 at the outline (rulings O1 to O6, 2026-12-06). This change holds Tasks 1 to 3. The new issue #1272 ("Secrets in tasks and the secret guard") holds the items of #950 that need the task runner of #949. #1272 is blocked by #949 and by #950, and it blocks #1268. No item of #950 is dropped.

These items of #950 move to #1272:

- The context of a task gives exactly the declared secrets, and the generated `Handlers` type gives them to the context of a task.
- The secret guard: a task result whose writes hold the value of a declared secret is refused.
- A test checks the record and the files of the project after a task that uses a secret.

#1272 needs these items:

- `TaskMark.secrets` (the declared names, from `LoadedScript.secrets` of this change). #1264 also adds `path` to `TaskMark`.
- `secrets: Readonly<Record<S, string>>` in `TaskContext`, with the generic `S` on `Script`, `Task`, `TaskHandler`, and `task`. The generated type `Secrets` of this change is `S`.
- The parent of each task process (script host, launcher, `run.mjs`) reads the store with `createSecretStore(...).get(names)` at each run, sends only the declared values in the message `run`, and is the guard (design D7 of this change). A missing secret fails the task with `The secret "<name>" is not in the secret store.` The refusal is `The task result holds the value of the secret "<name>". The result is refused.`
- A product build reads the store of the user who runs it (design D8). The container diagram gets the relationship from the product process of a build to the secret store.
- #1268 (steps 1 and 7 of #948) uses the text `Needs a key`, the field `Key of <name>` with `Save key`, the route `PUT /@wishem/secrets/<name>`, the variable `WISHEM_SECRETS_FILE`, and the refusal text above.

## Capabilities

### New Capabilities

- `wishem/host-nodejs/secret-store`: the file of the secrets, its place, its form, its modes, the atomic write, the rules of a value, and the errors that give no value.
- `wishem/workbench/settings-panel`: the routes of the secrets in the workbench process, and the panel `Settings` with the group `Secrets`.

### Modified Capabilities

- `wishem/scripts/script-contract`: the key `secrets` of a script sidecar, the rule of a secret name, and the generated type `Secrets`.
- `wishem/workbench/component-type-panel`: the row `Secrets`, the badge `Needs a key`, and the field that asks for a key.
- `wishem/design-system/component-catalog`: the style guide shows the components of the secrets.
- `wishem/architecture/diagrams`: the container "Secret store" and the entity diagram of the secret store.

## Impact

- `core` (`secretNameProblem`), `scripts` (the sidecar, `LoadedScript.secrets`, the generator), `host-nodejs` (the subpath `secret-store`), `workbench-app` (the routes, the start line, the panels, the style guide), `docs-check` (the architecture document), and `workbench-archive` (it ships the new panel).
- No new package, no new process, and no new dependency between packages. The secret store is a new store of persisted data, outside each project.
- The plan uses no interface of #949.
