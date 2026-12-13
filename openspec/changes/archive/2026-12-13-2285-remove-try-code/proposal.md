---
issue: https://github.com/twin-digital/opus/issues/2285
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

In run c02 of the asset designer trial, the in-app agent wrote a temporary compare test as a view of the workbench during a repair wish, and did not remove it. The agent has no tool that removes a script or a view, so each file that it writes for a try stays in the project after the wish.

## What Changes

- New agent tool `removeScript`: it removes the code file and the sidecar of a script of the workbench or of the product as one input of the wish.
- New agent tool `removeView`: it does the same for a view.
- Both tools take the refusals of `writeScript` and `writeView` (a view of the installed workbench, a name that differs only in case, a file that is not state, a helper file), and refuse a name that the state does not have.
- Both tools refuse when a file of the same folder imports the code file. The result names each such file.
- A hand edit of a file of the removal, before the input, stops the removal.
- The undo of the wish brings the removed files back.
- For the check of the tool `reply`, a script or a view that the wish added and then removed is no change of its target. So a try file needs no tag in the reply.
- The system prompt and the guide name the two tools. A new rule tells the agent to try code with `checkScript`, `checkView`, and `playTest`, and to remove each script or view that it wrote only for a try before it calls `reply`.

The workbench gets no list of scratch files. The agent removes the files itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/code-write`: `removeScript` and `removeView` remove a code file as one input of the wish.
- `wishem/agent/guide`: the guide and the system prompt name `removeScript` and `removeView`, and give the rule for code that the agent writes only for a try.
- `wishem/agent/tool-server`: the list of the tools has `removeScript` and `removeView`, and the check of `reply` does not count a try file as a change.

## Impact

- `@thrashplay/wishem-agent`: a new module for the two tools, `src/tools/change.ts`, `src/tools/reply.ts`, `src/sessions.ts`, `src/tools/types.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `prompt/system.md`, the guide topics `script-api`, `view-api`, and `workbench-and-product`, and `README.md`.
- `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem` (workbench archive): they serve the tool server of the agent, so they serve the new tools.
- `nodejs/wishem/docs/architecture/README.md`: the tools that send a `set-files` input name the two tools.
- No new package, no new dependency between packages, and no change of a persisted data schema.
