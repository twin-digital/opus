---
issue: https://github.com/twin-digital/opus/issues/1014
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The agent can read the scripts and the views of a project, and it cannot know if new code is correct. The brief #870 gives the tools `checkScript` and `checkView`: a type check of code against the generated types of the props, with no write. The write tools (#1015) use the same check before each write.

## What Changes

- **Two tools.** `checkScript` and `checkView` take code as text and give its problems. They write no file, send no input, and run no code of the designer.
- **The check knows the props.** It makes the types of the props in memory from the sidecar and the definitions of the target. So code can use a field that the agent added a moment ago, and a project needs no generated file and no `node_modules`.
- **The check knows the loader.** It gives the problems that a load of the script or a draw of the view finds later: an import that does not load, syntax that Node.js cannot strip, a default export of the wrong form, a custom name of the wrong form, and a second script or view of one component type.
- **A process of its own, with limits.** The check runs in a worker thread of a child process with no write permission, no network, and an empty environment. Limits of time, memory, size, and queue end it, and a limit leaves no file and no process. The workbench continues after each limit.
- **The interface for the write tools.** `checkCode(kind, name, code, sidecar, definitions, files)` is an export of `@thrashplay/wishem-agent`. #1015 uses it.
- **The workbench scripts.** The tool server gets the scripts folder of the workbench. `checkScript`, `readScript`, and `query` then work for the scripts of the workbench.
- **The installed workbench.** TypeScript and the types of React become run-time dependencies of the workbench archive.
- **Documents.** The guide, the system prompt, the READMEs, the glossary, and the architecture diagrams.

Not in this change: a tool that writes code (#1015), code in the state (#1013), a check of PixiJS and Godot views, a lint of code, and an editor.

## Capabilities

### New Capabilities

- `wishem/agent/code-check`: The check of a script or a view: what it checks, its result, its limits, and what its process can reach.

### Modified Capabilities

- `wishem/agent/tool-server`: The list of the tools has `checkScript` and `checkView`. The tools read the scripts of the workbench.
- `wishem/agent/guide`: The guide and the system prompt give the check.
- `wishem/workbench/start`: The start script gives the scripts folder of the workbench to the tool server.
- `wishem/distribution/workbench-archive`: The installed workbench can check code.
- `wishem/architecture/diagrams`: The diagrams show the code check process.

## Impact

- `agent`: new `src/check/`, two tools, new run-time dependencies `typescript` and `@thrashplay/wishem-renderer-react`. `workbench-archive` adds `@types/react` and `@types/react-dom` to the archive. An install of the workbench gets about 26 MB more (Apache-2.0 and MIT). The archive file gets no third-party code.
- `scripts` and `renderer-react`: each exports a function that gives the types of one sidecar in memory.
- `workbench-app`: `scripts/start.ts`. `workbench-archive`: tests.
- `.repo-kit.yml` and `turbo.json`: an entry for `agent`.
- A product build does not change. It does not hold `agent` or TypeScript, and it runs on Node.js 24 as before.
