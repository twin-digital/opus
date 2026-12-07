# Ports and containers of tests

Read this file before you add or move a port of a test server, and before you write a test that checks Docker containers.

- Each test server of a package uses a port that no other package uses. Reason: CI runs the `test:ui` tasks of the packages at the same time. Two faults of 2026-11-28 came from a shared port (4181, then 4182).
- Do not use a port on the "bad ports" list of the WHATWG Fetch standard. The `WebSocket` of Node.js refuses such a port. Example: 4190.
- A change that adds or moves a port updates the table below in the same change. Find the ports in use with `git grep -n -E '\b4[0-9]{3}\b' -- nodejs/wishem`.

| Port | Package                                          | Use                                                                |
| ---- | ------------------------------------------------ | ------------------------------------------------------------------ |
| 4173 | `workbench-app`                                  | static server of the browser tests                                 |
| 4180 | `workbench-app`                                  | end-to-end server without a product                                |
| 4181 | `pixi-page`                                      | page server of the Playwright tests                                |
| 4183 | `pixi-page`                                      | construct of the Playwright tests (`--hub-port`)                   |
| 4184 | `workbench-app`                                  | end-to-end server with a product                                   |
| 4186 | `workbench-app`                                  | end-to-end server with a run                                       |
| 4188 | `workbench-app`                                  | end-to-end server with a list product (`--list`)                   |
| 4189 | `workbench-app`                                  | end-to-end server with the scripts (`--scripts`)                   |
| 4191 | `workbench-app`                                  | end-to-end server with the stage send (`--stage-send`)             |
| 4192 | `workbench-app`                                  | end-to-end server with component fields (`--refs`)                 |
| 4193 | `workbench-app`                                  | end-to-end server with writes through a reference (`--refs-write`) |
| 4194 | `workbench-app`                                  | end-to-end server with the bytes of a product (`--bytes`)          |
| 4195 | `workbench-app`                                  | end-to-end server with the import of files (`--import`)            |
| 4196 | `workbench-app`                                  | end-to-end server with the agent ring (`--agent-ring`)             |
| 4197 | `workbench-app`                                  | end-to-end server with the write tools (`--write-tools`)           |
| 4198 | `workbench-app`                                  | end-to-end server with the wish box (`--wish-box`)                 |
| 4199 | `workbench-app`                                  | end-to-end server with the packages (`--packages`)                 |
| 4200 | `workbench-app`                                  | end-to-end server with the component type panel (`--type-panel`)   |
| 4201 | `workbench-app`                                  | end-to-end server with the stage fit (`--stage-fit`)               |
| 4202 | `workbench-app`                                  | end-to-end server with the asset list (`--asset-list`)             |
| 4204 | `workbench-app`                                  | end-to-end server with the agent packages (`--agent-packages`)     |
| 4205 | `workbench-app`                                  | end-to-end server with a list of images (`--image-list`)           |
| 4206 | `workbench-app`                                  | end-to-end server with the secrets (`--secrets`)                   |
| 4207 | `workbench-app`                                  | end-to-end server with the project views (`--project-views`)       |
| 4208 | `workbench-app`                                  | end-to-end server with the status of a task (`--tasks`)            |
| 4747 | `host-nodejs`                                    | default port of a construct                                        |
| 4748 | `host-nodejs`                                    | example port of a hub in the documentation                         |
| 4749 | `renderer-godot`                                 | link of the unit tests of the Godot code                           |
| 4750 | `pixi-page`, `three-renderers`, `renderer-godot` | default port of the sample construct                               |
| 4751 | `pixi-page`                                      | `--hub-port` of a unit test                                        |
| 4760 | `renderer-godot`                                 | `hubPort` of a unit test                                           |
| 4770 | `product-build`                                  | default port of the product process                                |
| 5173 | `workbench-app`                                  | default port of the page                                           |
| 5174 | `pixi-page`                                      | default port of the page                                           |
| 5175 | `three-renderers`                                | default port of the page                                           |

- A test of two or more packages that run at the same time on one Docker daemon checks only the containers and the processes of its own run. Select them by a label or by a name that is unique to the run (see `godotLabel` in `renderer-godot`). A check of all containers with a label of the package finds the containers of a different package, or of a different run, and removes or reports them wrongly (#542, #767).
