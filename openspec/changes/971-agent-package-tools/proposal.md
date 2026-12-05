---
issue: https://github.com/twin-digital/opus/issues/971
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The agent has no shell, so it cannot add a package to a project. #969 made the inputs `packages/add` and `packages/remove` and the Packages panel for a person. The brief #967 gives the agent the same path, with the approval of the designer for each package that the agent adds. Without this change, a wish that needs a package (for example the noise of the brief, or the PNG filter of the static sprite pipeline) fails.

## What Changes

- The tool server gets the tools `addPackage { name, range, side }` and `removePackage { name, side }`. Each one sends `packages/add` or `packages/remove` with the wish as its source, and waits for the end of the install.
- Before an add, the workbench reads the metadata of the package with the pinned pnpm (`pnpm view <name>@<range> --json`, question 3 of #967): the version, the unpacked size, the number of dependencies, the install script, and the publish time. A version that is younger than 24 hours is refused before the approval.
- An add needs the approval of the designer. The tool sends `agent/ask` with the metadata, and the wish pauses. The turn of the wish in the wish dock shows the name, the version, the side, the size, and the install script, with **Allow** and **Deny**. The page sends `agent/approve`. A denial, a request with no answer in 10 minutes, and a stop of the wish go back to the agent as the result of the tool, and send no `packages/add`.
- A package with an install script is shown with a warning. When the designer allows it, it is installed with no install script, and the request and the result of the tool say that it can fail.
- The result of `addPackage` gives the installed version, the entry points of the package, the file of the types of each entry point (found with the rules of `checkScript`), and the text of the main declaration file (at most 16384 characters).
- `removePackage` needs no approval. Its result names the scripts of the side that import the package.
- The time limit of a wish does not run while a request waits. One request waits at a time. A second request while one waits is refused.
- `agent/*` inputs are not changes of a wish. `packages/add` and `packages/remove` of a wish are changes of their side for the tags of `reply`.
- The Claude adapter gives the Claude command a tool time limit of 20 minutes (`MCP_TOOL_TIMEOUT`).
- The guide gets the topic `packages`: the two sides, the approval, and how to find the types. The system prompt names the two tools. A test checks the code examples of the topic with a fixture package.

## Capabilities

### New Capabilities

- `wishem/agent/package-tools`: the tools `addPackage` and `removePackage`, the package metadata before an add, the approval flow from the side of the tool, and the result of each tool.

### Modified Capabilities

- `wishem/agent/wish-list`: the package requests of a wish entry, `agent/ask`, `agent/approve`, and the rules of a stop and of a report for a waiting request.
- `wishem/agent/agent-subsystem`: the limit of a request, the time limit of a wish while a request waits, and the count of the changes of a wish.
- `wishem/agent/tool-server`: the tool `reply` counts the package changes of a wish.
- `wishem/agent/claude-adapter`: the tool time limit of the Claude command.
- `wishem/agent/guide`: the topic `packages` and the package tools in the system prompt.
- `wishem/workbench/wish-box`: the package request in the turn of a wish, with **Allow** and **Deny**.
- `wishem/design-system/component-catalog`: the package request component and its specimens.
- `wishem/architecture/diagrams`: the pnpm process reads the metadata of a package for the tool server, and the tool server reads the project packages.

## Impact

- `agent`: `wishes/wish-list.ts`, `runner/attach.ts`, `sessions.ts`, `tools/reply.ts`, new `tools/packages.ts`, `tools/schemas.ts`, `mcp.ts`, `tool-server.ts` (option `packages`), `check/checker.ts` and the check process (a resolve request), `adapters/claude.ts`, `guide/packages.md`, `prompt/system.md`.
- `workbench-archive`: `src/launcher/pnpm.ts` (`viewPackage`), `src/launcher/workbench.ts` (the option `view`), `tests/local-registry.ts` (`dist.unpackedSize`), a new guide test.
- `workbench-app`: `scripts/start.ts`, `components/PackageApproval.tsx`, `components/WishTurn.tsx`, `tools/WishTool.tsx`, the style guide, `scripts/e2e-server.ts`, a new Playwright test.
- No new package, and no new dependency between packages. The architecture document gets two relationships.
- Docs: `nodejs/wishem/CLAUDE.md`, `docs/designer-guide.md`, `docs/glossary.md`, the READMEs of `agent`, `workbench-app`, and `workbench-archive`.
