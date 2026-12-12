# @thrashplay/wishem-browser-server

The browser server and the page server that the Wishem packages with a browser test share. The package is private. It runs in Node.js.

`pixi-page`, `three-renderers`, and `workbench-app` use it in their scripts. Each package keeps a short `scripts/browser-server.ts` that calls `runBrowserServer`.

## Exports

Each export is a subpath. Example: `@thrashplay/wishem-browser-server/browser-server`.

- `browser-server`: `runBrowserServer({ packageDir, container?, idleLimitSeconds?, labels?, prepare?, afterStart? })`. It starts the pinned Playwright browser image in Docker, and it runs the command of `process.argv` with `WISHEM_BROWSER_WS_ENDPOINT` set. `container` names the browser container; the default comes from the host name and `packageDir`. It removes the container on each exit path. With `idleLimitSeconds`, the container stops itself and is removed after that time with no client connection. `labels` are the Docker labels of the container. `prepare` runs before the container starts. `afterStart` runs after the browser server listens.
- `run-ports`: `runPorts(names)`. It gives one free port for each name. Runs at the same time get different ports. The child processes of a run read the same ports from `WISHEM_E2E_PORTS`.
- `link-page`: `startLinkPage(settings, options)` serves a page with a Vite development server (no HMR) and passes the WebSocket at `/link` and each HTTP request at `/bytes/<hash>` to a construct. `runLinkPage(settings)` is the command with `--port` and `--hub-port`. `StartError` marks a start that failed after the reason was logged. With `WISHEM_TEST_HOLD_START=1`, the start waits for SIGINT or SIGTERM (only the tests set it).
- `visual-runs`: `visualRunOptions(env)`. With `CI` set, it gives `{}`. With no `CI`, it gives `{ ignoreSnapshots: true, grepInvert: /: screenshot$/ }`. Both `playwright.config.ts` files spread the result at the top level of the config.
- `proxy-errors`: `quietLinkErrors(linkUrl, log)` makes the `configure` hook of the Vite proxy of the link. It prints one short line for a refused link and nothing for a reset by the page.

## Environment

- `WISHEM_BROWSER_HOST`: the host that publishes the port of the browser server. The default comes from `DOCKER_HOST` or the Docker context.
