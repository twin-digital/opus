---
issue: https://github.com/twin-digital/opus/issues/2235
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

In runs 1 and 2 of the asset designer trial (#2065, #2200), the person named a file of the project in a wish (`asset-slots.json`, the sizes of the art slots). The in-app agent cannot open a file that is not in the model. So it guessed the sizes from the images, or the person copied the content into the wish.

## What Changes

- New agent tool `listProjectFiles`: it lists the files and the folders of the project folder, or of one folder in it.
- New agent tool `readProjectFile`: it gives the text of one text file of the project folder. It reads the disk at each call, so it gives the last hand edit of the person.
- Both tools are read-only. No tool of this change writes a project file.
- Both tools refuse a path outside the project folder, a link that leads outside it, a file that can hold a secret, and a file that git ignores. The list does not show these entries.
- The workbench gives the project folder and the file of the secret store to the tool server. A workbench with no project folder gives an error for both tools.
- The system prompt and the guide topic `workbench-and-product` tell the agent to read a file that the person names, and not to guess its content.

Work by hand: the person keeps a data file in an editor of their choice. The agent reads the current text at each wish, and changes nothing in it. A list of the project files for the person in the workbench is #1661, and is not in this change.

## Capabilities

### New Capabilities

- `wishem/agent/project-files`: the read-only tools of the project folder, and the paths that they refuse.

### Modified Capabilities

- `wishem/agent/guide`: the system prompt and a guide topic tell the agent to read a file that the person names.

## Impact

- `@thrashplay/wishem-agent` (private): new tools, a new tool server option `project`, a new dependency `ignore` (catalog).
- `@thrashplay/wishem-workbench-app` (private): `start.ts` gives the option `project`.
- `pnpm-workspace.yaml` (catalog entry `ignore`) and `pnpm-lock.yaml`.
- Related: #2147 also adds read tools to `mcp.ts`, `schemas.ts`, and the tool list test. #2235 can merge before PR 2193 (#2147). The branch that merges second keeps both sets of tools in `mcp.ts`, `schemas.ts`, `system.md`, the READMEs, and the tool list test.
