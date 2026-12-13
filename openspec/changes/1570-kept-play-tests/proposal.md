---
issue: https://github.com/twin-digital/opus/issues/1570
milestone: https://github.com/twin-digital/opus/milestone/36
---

# Proposal

## Why

The milestone Play-test says: "The designer keeps a play-test, and a command runs each kept play-test." Today `playTest` gives its result to the agent, and then the steps are gone. A later wish can break an earlier rule, and nobody sees it. A game with many rules needs a check that runs again after each change.

## What Changes

- A kept play-test is one JSON file of the product: `product/tests/<name>.playtest.json`. It holds `rule` (a short text that says which rule it checks), `steps` (the steps of `playTest`: `set`, `send` with `values`, `advance`), and `expect` (items that name an `advance` step, a component ID, a field ID, and the value).
- A new package `@thrashplay/wishem-play-test` holds the run of the steps (moved from `agent`, with no change of behavior), the format of the file, the check of the expected values, and the reads and writes of the folder. `agent` and `command` use it.
- The agent gets five tools: `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, and `runPlayTests`. `keepPlayTest` writes the file only when a run of its steps gives each expected value.
- The installed command gets the subcommand `wishem test [<folder>]`. It runs each kept play-test of the project in a new product construct with no clock. It needs no browser, no workbench, and no agent. It prints one line for each play-test. The exit code is `0` when each play-test passes (or the project has none), `1` when one does not, and `2` for a usage error.
- A fault of a script, a refused step, a run that ends early, and a file that is not valid make a play-test fail. A task does not run, as in `playTest`.
- The workbench gives the folder `product/tests` to the tool server (`wishem workbench`, and the option `--product-tests` of the `start` script and of `call-tools.ts`).
- A product build does not hold the kept play-tests. An undo of a wish does not remove a kept play-test.
- The usage text, the README of a new project, the designer guide, the system prompt, the test guide of the milestone, and the architecture document show the kept play-test and the command.
- No **BREAKING** change. Each changed package is private.

## Capabilities

### New Capabilities

- `wishem/agent/kept-play-test`: the file of a kept play-test, the pass rule, and the five tools of the agent.
- `wishem/distribution/test-command`: the subcommand `wishem test`: its run, its output, its exit codes, and what it does not change.

### Modified Capabilities

- `wishem/agent/tool-server`: the list of the tools names the five new tools.
- `wishem/distribution/workbench-archive`: the installed command has five subcommands.
- `wishem/distribution/project`: `wishem workbench` gives the folder `product/tests` to the workbench.
- `wishem/workbench/start`: the option `--product-tests` of the `start` script and of `call-tools.ts`.
- `wishem/architecture/diagrams`: the kept play-tests folder in the container diagram and the component diagram, its entity diagram, and the new package.

## Impact

- New package `nodejs/wishem/play-test` (`@thrashplay/wishem-play-test`).
- `@thrashplay/wishem-agent`: `src/tools/play-test.ts` uses the new package; new `src/tools/kept-play-tests.ts`; `schemas.ts`, `types.ts`, `mcp.ts`, `prompt/system.md`, `README.md`.
- `@thrashplay/wishem-command`: new module `src/kept-tests.ts`.
- `@thrashplay/wishem` (`workbench-archive`): the subcommand `test`, the usage, the dependency on the new package, the README of a new project.
- `@thrashplay/wishem-workbench-app`: the option `--product-tests` of `scripts/start.ts` and `scripts/call-tools.ts`.
- `@thrashplay/wishem-construct-manager`: no change. `childProcessLauncher` with `playTest` is the launcher with no clock.
- Docs: `nodejs/wishem/docs/architecture/`, `docs/designer-guide.md`, `docs/glossary.md`, `docs/milestones/play-test.md`.
- Depends on #1569 (the item `input` of `call-tools.ts`, `tools/values.ts`, and the tool `readGame`).
