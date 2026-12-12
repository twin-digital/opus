---
issue: https://github.com/twin-digital/opus/issues/2231
milestone: https://github.com/twin-digital/opus/milestone/50
---

# Proposal

## Why

In runs 1 and 2 of the asset designer trial, the session action record missed each select and each asset change that a script or a task of the workbench made. In run 1 it showed 0 of 45 generated images. A person cannot see from the record who made a picture: the in-app agent, a script, or a task.

## What Changes

- A new action `picture`: one line for each new hash in a field of the type `bytes` of an asset, in the workbench model and in the product model. The line has the source of the picture (`agent`, `script`, `task`, `page`, `storage`, or `unknown`), the wish for the source `agent`, and the candidate asset in `from` when a workbench asset has the same hash.
- A new action `image-call`: one line for each image that a tool of the in-app agent keeps (`putImage`), with the wish, the tool, and the hash.
- Each `asset-change` line has the source in `by`. A change of a product asset that a script or a task makes now gives an `asset-change` line.
- `wishem actions` shows the count of each new kind, the pictures for each source, and the image calls for each wish.

## Capabilities

### Modified Capabilities

- `wishem/workbench/session-actions`: the kinds of action, the change of an asset, the pictures with their source, the image calls of the agent, and the summary.

## Impact

- `@thrashplay/wishem-host-nodejs`: `src/session-log.ts` (the line types, the parser, the summary).
- `@thrashplay/wishem-workbench-app`: `scripts/session/classify.ts`, `scripts/start.ts`.
- `@thrashplay/wishem-agent`: the option `onImageCall` of the tool server, and `putImage`.
- `@thrashplay/wishem` (workbench-archive): the text of `wishem actions` comes from `host-nodejs`; its test changes.
