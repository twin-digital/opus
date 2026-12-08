# Ports and containers of tests

Read this file before you add or move a port of a test server, and before you write a test that checks Docker containers.

- A test server on the computer of the test runner gets its port at each run, so that two runs can run at the same time (two worktrees, or two packages in CI). Use `runPorts` of `@thrashplay/wishem-browser-server/run-ports` in `playwright.config.ts`, or port 0. Do not write a fixed port. Reason: two faults of 2026-11-28 and the false failures of #1427 came from a shared port.
- `runPorts` gives ports from 20000 to 29999. Do not use these ports for a different server.
- The table below holds the fixed ports: default ports, ports of unit tests, and ports in a container.
- Do not use a port on the "bad ports" list of the WHATWG Fetch standard. The `WebSocket` of Node.js refuses such a port. Example: 4190.
- A change that adds or moves a port updates the table below in the same change. Find the ports in use with `git grep -n -E '\b4[0-9]{3}\b' -- nodejs/wishem`.

| Port | Package                                          | Use                                        |
| ---- | ------------------------------------------------ | ------------------------------------------ |
| 4173 | `workbench-app`                                  | static server in the browser container     |
| 4747 | `host-nodejs`                                    | default port of a construct                |
| 4748 | `host-nodejs`                                    | example port of a hub in the documentation |
| 4749 | `renderer-godot`                                 | link of the unit tests of the Godot code   |
| 4750 | `pixi-page`, `three-renderers`, `renderer-godot` | default port of the sample construct       |
| 4751 | `pixi-page`                                      | `--hub-port` of a unit test                |
| 4760 | `renderer-godot`                                 | `hubPort` of a unit test                   |
| 4770 | `product-build`                                  | default port of the product process        |
| 5173 | `workbench-app`                                  | default port of the page                   |
| 5174 | `pixi-page`                                      | default port of the page                   |
| 5175 | `three-renderers`                                | default port of the page                   |

- A test of two or more packages that run at the same time on one Docker daemon checks only the containers and the processes of its own run. Select them by a label or by a name that is unique to the run (see `godotLabel` in `renderer-godot`). A check of all containers with a label of the package finds the containers of a different package, or of a different run, and removes or reports them wrongly (#542, #767).
