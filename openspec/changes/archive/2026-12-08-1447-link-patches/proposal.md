---
issue: https://github.com/twin-digital/opus/issues/1447
milestone: https://github.com/twin-digital/opus/milestone/37
---

# Proposal

## Why

The link sends each changed part whole. A tick that moves one creature sends the whole part `store` and the whole part `update`. A probe on `main` (2026-12-07) with a model of the full size (95 entities, 19 room texts, 9 components that move) measured 54.7 KB for the `applied` message of one tick: 47.5 KB for `store`, 7.0 KB for `update`, and 40 bytes for `time`. At 20 ticks each second this is about 1.1 MB each second. The limit of the milestone `[WSH] Smooth motion` (#1440) for a link message is 8 KB.

## What Changes

- **BREAKING**: the link protocol gets version 2. The hub side accepts only version 2. A `hello` with version 1 gets `refused` with the reason `version`, the list `[2]`, and a text that names the two versions.
- An `applied` message of version 2 holds, for each changed part, the whole part (`parts`) or a patch (`patches`). A patch holds only the values that changed in the part.
- The remote port of `@thrashplay/wishem-hub` applies a patch and gives the same immutable parts as today. A value that a message did not change stays the same object. No renderer changes.
- The remote port of the Godot renderer (GDScript) uses version 2 and applies a patch.
- `hub/LINK.md` describes version 2, with examples that the tests use.
- A new private package `@thrashplay/wishem-bench` holds the model of the full size. Its tests measure the `applied` message of a tick. #1441 uses the same model for the tick time and the frame time.
- The raw clients of the test guides and of the tests send `hello` with version 2.

## Capabilities

### New Capabilities

- `wishem/bench/full-size-model`: the model of the full size of the first game (95 entities, 19 rooms, 9 components that move), and the size of the link message of a tick of that model.

### Modified Capabilities

- `wishem/hub/link`: version 2, the patch of a part in `applied`, the refusal of version 1, the behavior of the remote port for a patch, and the document.
- `wishem/renderer-godot/remote-port`: version 2 and the patch.
- `wishem/core/store`: the `applied` message of a link holds the whole part `store` or a patch of it.

## Impact

- `hub`: `src/link/messages.ts`, `serve-link.ts`, `open-link.ts`, `examples.ts`, a new `src/link/patch.ts`, `LINK.md`, `README.md`.
- `renderer-godot`: `godot/wishem/link_messages.gd`, `link_client.gd`, a new `link_patch.gd`, and their tests.
- `bench` (new): the model of the full size and the size tests.
- Tests and test helpers that send a raw `hello`: `workbench-app`, `command`.
- Documents: `docs/concepts.md`, `docs/architecture/README.md` (text and the package dependency view), `docs/milestones/a1-construct/raw-link.mjs`, and the milestone guides that show a raw `hello`.
- Each package that depends on `@thrashplay/wishem-hub` gets the new protocol with no change of its code. A build of a product holds the page and the construct of one version, so an old build still runs.
- This change does not change the `welcome` message, the inputs, the renderers, or the update subsystem.
