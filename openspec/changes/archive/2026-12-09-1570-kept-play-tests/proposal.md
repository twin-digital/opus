---
issue: https://github.com/twin-digital/opus/issues/1570
milestone: https://github.com/twin-digital/opus/milestone/36
---

# Proposal

## Why

The tool `playTest` (#1439) gives its result to the agent, and then the steps are gone. A rule that worked yesterday has no check today, and a later wish can break an earlier rule. The goal of the milestone `[WSH] Play-test` (#1409) is: the designer keeps a play-test, and a command runs each kept play-test. The review #1562 found that this part is not built.

## What Changes

- A kept play-test is one JSON file of the product: `product/tests/<name>.playtest.json`. It holds the rule that it checks, the steps of `playTest` (`set`, `send` with `values`, `advance`), and the expected values. An expected value names an `advance` step, a component, a field, and the value.
- A kept play-test is a code file of the new role `tests` in the code part of the product. The agent writes it with one checked input of the wish, so one undo of the wish removes it. The code storage writes the folder `product/tests`.
- The run of the steps of `playTest` moves to `construct-manager`, so that the tool and the command use the same run. `playTest` keeps its behavior.
- The agent gets five tools: `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, and `runPlayTests`. `keepPlayTest` keeps a play-test only when a run of its steps gives its expected values.
- The command `wishem test` runs each kept play-test of a project in a new product construct with no clock. It needs no browser, no workbench, and no agent. It prints one line for each play-test. The exit code is `0` when each play-test passes, `1` when one does not, and `2` for a usage error.
- `wishem new` makes the folder `product/tests/`. `wishem workbench` gives the folder to the workbench. A product build holds no kept play-test.
- The usage texts, the designer guide, the glossary, and the test guide of the milestone give the kept play-test and the command.
- No **BREAKING** change. Each changed package is private.

## Capabilities

### New Capabilities

- `wishem/agent/kept-play-test`: the kept play-test file (its path, its name, its form, and its checks), the check of the expected values, and the agent tools that keep, list, read, remove, and run kept play-tests.

### Modified Capabilities

- `wishem/core/code`: the code part has the role `tests`, with the name rule `<name>.playtest.json`.
- `wishem/host-nodejs/code-storage`: the code storage of the product keeps the folder of the kept play-tests.
- `wishem/host-nodejs/cli`: the subcommand `test` of the `wishem` command.
- `wishem/agent/tool-server`: the list of the tools has the five new tools.
- `wishem/distribution/project`: a new project has `product/tests/`, and `wishem workbench` gives the folder to the workbench.
- `wishem/distribution/workbench-archive`: the installed `wishem` command has five subcommands.
- `wishem/distribution/product-build`: a product build holds no kept play-test.

## Impact

- `construct-manager`: the run of a play-test (`runPlayTest`) in the entry `node`; the form of a kept play-test (`parseKeptPlayTest`, `checkExpectations`) in the root entry; the dependency `zod` from the catalog.
- `core`: the code role `tests`.
- `host-nodejs`: the code folders and the code storage of the role `tests`.
- `agent`: `playTest` uses `runPlayTest`; the five new tools, their schemas, the system prompt, and the README. `construct-manager` becomes a dependency (it was a development dependency).
- `command`: the subcommand `test` and its usage line.
- `workbench-archive`: `wishem test [<folder>]`, the usage text, `wishem new`, and `wishem workbench`.
- `workbench-app`: the option `--product-tests` of `start` and `call-tools`, and the end-to-end test of a wish that keeps a play-test.
- `docs`: the designer guide, the glossary, the test guide `docs/milestones/play-test.md`, and the package dependency view.
