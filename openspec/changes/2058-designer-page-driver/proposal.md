---
issue: https://github.com/twin-digital/opus/issues/2058
milestone: https://github.com/twin-digital/opus/milestone/51
---

# Proposal

## Why

In the asset designer trial, a designer agent makes art only through the workbench page. It sends wishes to the in-app agent and presses the buttons of the views. The repository has no supported tool for this. `nodejs/wishem/docs/milestones/a4-workbench/page-driver.mjs` has no wish step and no generic click, and it closes the page after one run. The scripts of the hands-on test #1382 can send a wish, but they are copies in a report folder with fixed paths that no longer exist.

## What Changes

- A new private package `@thrashplay/wishem-designer-driver` (`nodejs/wishem/designer-driver`) with the command `wishem-driver`.
- `wishem-driver open <project>` starts the workbench of the project and opens its page in the pinned browser. The session stays open between commands.
- The commands `wish`, `wait-reply`, `click`, `key`, `shot`, and `state` each do one action on the open page. `close` stops the workbench and the browser.
- Each path is an argument or comes from the project folder. The session files are in `<project>/.wishem/driver/`.
- The driver starts the workbench of the checkout by default, or an installed workbench with `--wishem <command>`.
- `@thrashplay/wishem-browser-server`: `runBrowserServer` gets an optional container name, so that two sessions do not remove the browser of each other.
- The package README is the tool guide, with one example session.

## Capabilities

### New Capabilities

- `wishem/asset-trial/designer-driver`: the page driver of a designer agent. It covers the session, the commands, their output and exit codes, the session files, and the tool guide.

### Modified Capabilities

- None. `browser-server` has no spec. Its new option is in the design.

## Impact

- New package `nodejs/wishem/designer-driver`. Dependencies: `@thrashplay/wishem-browser-server`, `@playwright/test` (catalog). Development dependencies: `@thrashplay/wishem` (the launcher of the checkout), `@thrashplay/wishem-trial-game` (the test project).
- `nodejs/wishem/browser-server`: one optional field of `BrowserServerOptions`. The default container name does not change.
- Registration of the new package: `.repo-kit.yml`, the root `README.md` list, `docs/architecture` (the layer "Checks and releases", the package table, the SVG files), the container diagram (the containers `Designer driver` and `Driver browser`, the store `Driver session files`, and their relationships), `docs-check` (the tools that `@thrashplay/wishem` does not depend on), and `nodejs/wishem/CLAUDE.md`.
- No change to the workbench, the agent, or the trial game.
- Separate changes: #2057 (the trial game at 3x scale) and #2059 (pin a trial to one commit). This change uses the trial game only through `freshCopy`.
