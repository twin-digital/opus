---
issue: https://github.com/twin-digital/opus/issues/874
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The milestone `[WSH] Agent in the workbench` (#870) lets the designer change the product with a wish. The owner agreed that the agent changes and reads the project only through the tools of a tool server (MCP) of the workbench, and that each change is an input whose source is the wish. The workbench has no tool server now. The store has no input that adds a component type, a field, or a component, and the storage subsystem does not write a definition file (#577). Thus a change of a definition through the hub is not stored. This change gives the tool server, its tools, the guide, and the system prompt, so that the agent subsystem of #876 can start the agent with them.

## What Changes

- New private package `@thrashplay/wishem-agent`. It holds the tool server, the guide folder `guide/` with one Markdown file for each topic, and the system prompt file `prompt/system.md`. #876 adds the agent subsystem and the adapters to this package.
- The tool server uses MCP over Streamable HTTP. It listens only on `127.0.0.1`, on a port that the system selects. It accepts a request only with the bearer token of an open wish session, with a `Host` header of the loopback address, and with no `Origin` header. Each wish session has its own token and its own input port of the hub. The ID of that port is the ID of the wish, so the record gives the wish as the source of each change.
- The read tools: `guide` (the list of topics, or one topic), `query` (the component types with their fields, scripts, and views, and the entities with their components, for the workbench or for the product), `readScript`, and `readView`. `query` gives no asset; #901 adds the tools for the assets.
- The change tools: `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, and `setEnabled`. Each call sends at most one input. The store checks it, and the tool gives each problem to the agent. `addComponentType` and `addField` take the seven field types of #895, with `accept` and `requires`.
- The store gets six inputs: `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, `add-component`, and `remove-component`. The inputs `add-component` and `remove-component` are the inputs of #713. The controls of the product panel stay in #713. The four inputs that add or remove a component, a field, or a component type act on the entities; #906 adds the asset support.
- The storage subsystem writes the definition files when the definitions of the store change, and then `state.json` (#577). The order of the definitions in a model folder is the order of the names of the files, so the storage subsystem compares the definitions with no order.
- The six first guide topics: the model contract, the script API with the event table, the view API, sidecars and the map of prop names, the renderers, and workbench and product. A test checks that each TypeScript code example of the guide passes the type check.
- The `start` script of the workbench serves the tool server and prints its address. The dev script `call-tools.ts` of `workbench-app` starts the workbench, opens one wish session, and sends a list of tool calls through the tool server. The test guide uses it.
- The workbench archive holds the guide and the system prompt.

## Capabilities

### New Capabilities

- `wishem/agent/tool-server`: the transport and the address of the tool server, who can connect, the wish sessions, the source of each change, and each read tool and change tool with its results and problems.
- `wishem/agent/guide`: the guide folder, the topics, the tool `guide`, the system prompt file, and the type check of the code examples.

### Modified Capabilities

- `wishem/core/store`: the inputs that add and remove a component type, a field, and a component.
- `wishem/host-nodejs/model-folder`: the storage subsystem writes the definition files, compares the definitions with no order, and holds `state.json` only when a write of a definition file fails.
- `wishem/workbench/start`: the `start` script serves the tool server.
- `wishem/distribution/workbench-archive`: the archive holds the guide and the system prompt.
- `wishem/architecture/diagrams`: the container diagram and the component diagram of the workbench process show the tool server.

## Impact

- New package `agent`. Changed packages: `core`, `host-nodejs`, `workbench-app`, `workbench-archive`, `docs-check`.
- New third-party dependencies in the catalog: `@modelcontextprotocol/server` 2.4.0, `@modelcontextprotocol/node` 2.1.2, and `@modelcontextprotocol/client` 2.4.0 (tests only). `agent` uses `zod` of the catalog.
- No new process and no new store. The workbench process gets one more part, the tool server, on its own port.
- The change builds on #843 (scripts in the product construct) and #895 (the assets), which are on `main`. See `design.md`, "What this change takes from #843" and "What this change takes from #895". #896 (the byte storage) changes the same write job; see "What this change shares with #896".
