---
issue: https://github.com/twin-digital/opus/issues/2004
milestone: https://github.com/twin-digital/opus/milestone/50
---

# Proposal

## Why

The asset designer trial measures friction: the number of actions that a designer needs to get the art of a brief. The workbench keeps the record of the hub, but the record has no time, has a limit, and does not say which input is an action of the designer. The page also shows errors that no record holds. A trial cannot count the actions of a session.

## What Changes

- The workbench writes a session log: one JSONL file for each run of `wishem workbench`, in `<project>/.wishem/sessions/`. Each line is one action of the designer with its time.
- The workbench gets the actions from the `applied` events of the hub. The kinds are `wish`, `generation`, `regeneration` (each with the count of images), `import`, `asset-change`, `select`, `undo`, and `error`. The record of the hub does not change and gets no time.
- The page reports each error that it shows to a new route `POST /@wishem/session/errors`. The workbench writes an `error` action for each report.
- The toolkit marks a `danger` callout, a `failed` task status, and the error text of a field as a shown error. Some workbench sites that show an error text also get the mark.
- A new command `wishem actions [<folder>] [--session <id>] [--json]` prints the summary of a session: the count of each kind, the images, the time from the first to the last action, and the errors.
- The designer guide and the architecture document describe the session log, the route, and the command.

## Capabilities

### New Capabilities

- `wishem/workbench/session-actions`: the session log of the workbench, the kinds of action, the shown-error route, and the summary command.

### Modified Capabilities

- `wishem/architecture/diagrams`: the container diagram, the component diagrams of the page and of the workbench process show the session log, and a new entity diagram of the session log.

## Impact

- `host-nodejs`: a new subpath `session-log` (the line format, the writer, the reader, and the summary).
- `workbench-app`: the start script (option `--sessions`), the classifier and the attach of the log in `scripts/session/`, the route, the page observer of shown errors, and the `data-shown-error` mark at error sites.
- `ui`: `Callout` (variant `danger`), `TaskStatus` (status `failed`), and the error text of `Field` set `data-shown-error`. No visual change.
- `workbench-archive`: the launcher command `wishem actions`, and `workbenchOptions` gives the start the option `sessions` (`<project>/.wishem/sessions`).
- The READMEs of `host-nodejs`, `workbench-app`, `workbench-archive`, and `ui`.
- `docs/designer-guide.md` and `docs/architecture/` (README, `render.mjs`, the SVG files).
- No new package and no new dependency between packages.
