---
issue: https://github.com/twin-digital/opus/issues/1904
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The asset row of the workbench needs two store inputs that do not exist: one input that gives an asset a name, and one input that removes an asset and clears its uses. Today a name needs a component type with a `Name` field, a component, and a field value, in three inputs. A removal is refused while a field names the asset. The change of the asset row (split of #1666) needs both inputs, and each must be one input, so that one undo removes it (#1591).

## What Changes

- `core`: the store gets the input `set-asset-name` with `{ asset, name, ids? }`. It writes the name field of the asset. When the asset has no `Name` field, the same input adds the component type `Name` (one `string` field with the label `Name`) when the definitions have no such type, and adds a `Name` component to the asset. The caller gives the new IDs in `ids` `{ componentType, field, component }`; the issue gives the payload `{ asset, name }`, and the change D sends `ids` too. When the type `Name` exists and has no `Name` field, the input is refused. An empty name clears each `Name` value of the asset.
- `core`: the input `remove-asset` accepts `clear: true`. Then the same input clears each `asset` value, removes each `asset-list` item, and removes each `image-list` candidate that names the asset. Without `clear`, the behavior does not change.
- `core`: the name rule (`nameOf`, `isNameField`, `nameFieldOf`) moves from `workbench-app` to `core`. `workbench-app` uses the rule of `core`. The label order of an asset does not change: the name, the file stem, the type labels, `Asset`.
- `agent`: each asset in the result of the tool `query` has `name` when it has a name.
- `design-record.md` records the rejected `Asset.name` and the rejected rename of the asset file by the host.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the input `set-asset-name`, the name field of an asset, and `remove-asset` with `clear: true`.
- `wishem/agent/tool-server`: the tool `query` gives the name of each asset.

## Impact

- Packages: `core` (the input, the option, the name rule), `agent` (the tool `query`), `workbench-app` (the import of the name rule, no change of behavior), `command` (a guide test). The dependents of `core` get patch changesets.
- No new package, process, store, or dependency between packages. No change of a file format: the type `Name` is a normal definition file, and the `Name` component is a normal component in `state.json`.
- No change of the UI. The asset row that uses the inputs is a later change.
