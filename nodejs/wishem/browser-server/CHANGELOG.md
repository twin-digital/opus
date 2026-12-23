# @thrashplay/wishem-browser-server

## 0.3.1

### Patch Changes

- 27d3024: Use short limits in the tests of the idle watcher and of the trial pin runner.

## 0.3.0

### Minor Changes

- c66e2a6: Add the subpath `visual-runs` with `visualRunOptions(env)`, the options of a Playwright config for a run with no `CI` variable.
- 58547a9: Add the option `container` to `runBrowserServer`. It sets the name that `docker run` and `docker rm -f` get.
- 58547a9: Add the option `idleLimitSeconds` to `runBrowserServer`. A container with a limit stops and removes itself after that many seconds with no client connection.
- 58547a9: Add the option `labels` to `runBrowserServer`. It sets the labels of the browser container.

## 0.2.0

### Minor Changes

- 4c46330: `runPorts` of the subpath `run-ports` gives each test run its own ports.

### Patch Changes

- 4daa3f2: End each process of a browser test run when the run ends, also after a time limit or a signal, so that no server stays on its port.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.

## 0.1.0

### Minor Changes

- 277a081: A page server passes `/bytes/<hash>` to its construct, as it passes the link.

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.0.1

### Patch Changes

- 178ea42: New private package: the browser server and the page server that `pixi-page`, `three-renderers`, and `workbench-app` share.
