---
issue: https://github.com/twin-digital/opus/issues/2049
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The store input `remove-asset` accepts `clear: true` since #1904. With `clear: true`, the store clears each use of the asset and removes the asset in one input. The agent tool `removeAsset` cannot send `clear`. To remove a used asset, the agent must find and clear each use with separate calls. The final review of #1904 (finding M4, listed in #1977) found this gap.

## What Changes

- The tool `removeAsset` of `@thrashplay/wishem-agent` accepts the optional boolean argument `clear`.
- With `clear: true`, the tool sends `remove-asset` with `clear: true`. The store clears each use of the asset and removes the asset.
- With no `clear`, the tool sends the same input as before: `{ asset }`, with no key `clear`.
- The description of the tool, the README table of the tools, the guide topic `assets`, and the system prompt name `clear`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/tool-server`: the tool `removeAsset` takes `clear` and sends it in `remove-asset`.
- `wishem/agent/guide`: the topic `assets` and the system prompt tell the agent how to remove a used asset with `clear: true`.

## Impact

- `nodejs/wishem/agent`: `src/tools/schemas.ts`, `src/tools/assets.ts`, `src/mcp.ts`, `README.md`, `guide/assets.md`, `prompt/system.md`, and their tests.
- No change in `@thrashplay/wishem-core`. The store input and `storeInputs(...).removeAsset(asset, options)` exist.
- No change of the record format. A record from before the change replays to the same part.
