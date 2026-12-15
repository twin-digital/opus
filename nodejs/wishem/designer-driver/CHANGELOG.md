# @thrashplay/wishem-designer-driver

## 0.1.2

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.1.1

### Patch Changes

- 403d88b: `wishem-driver state` prints `tasks: working` or `tasks: idle`, and `wishem-change-trial done` counts no try while a task works.

## 0.1.0

### Minor Changes

- 58547a9: Add the package with the command `wishem-driver`: the command line, the session file, and the choice of free ports.
- 58547a9: Add the page commands `wish`, `wait-reply`, `click`, `key`, `shot`, and `state` to the designer driver. Each reply that `wait-reply` prints goes to the wish log `wishes.jsonl`.

### Patch Changes

- c07c6b8: Depend on `product-build`, `ui`, and `workbench-app`, which give the part `build`, the component `MenuButton`, and the build control of the app bar.
- 68565ac: Rebuild with the workbench app, whose tasks guide specs take their own free ports.
- 58547a9: The browser container of a driver session stops and removes itself after 600 seconds with no browser connection.
- 58547a9: `wishem-driver open` removes the driver containers of this host whose session process has ended.
- 446ab31: Add the art slots `enemy-a-2`, `shield-block-2`, and `shield-block-3` to the trial game. A shield block takes three hits. The enemies of the top row change their picture at each step of the formation. `fresh-copy` takes `--art <folder>`. The fixtures of the art judge hold the 13 slots (#2228).
- 0b37922: Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.
- ddc5f95: Show that Wishem waits while a package question is open: the prompt box, the tab `Wishes`, and the title of the browser tab. The wish log of the driver keeps the wait apart from the seconds of work.
- be5dc21: Take the tool server of the agent that keeps a `putImage` image of the workbench in the byte storage of the product too, and gives the held `fault` in its results (#2234).
- d32e49c: `wait-reply` of the designer driver returns at once with exit code 3 when a question waits for an answer, and prints the question and its buttons. A wish has one line in the wish log (#2271).
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 72d8156: Depend on `workbench-app`, which has a pixel view in the inspector of an asset.
- 78a5249: The tool server serves `removeScript` and `removeView`.
- 0074f2c: Take the changes of the command, the product build, and the workbench that the Windows export adds.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 5b2f321: Take the new version of `@thrashplay/wishem-agent`.
- 53538e1: Use the new versions of the packages of Wishem.
- b7f52d9: Add the commands `fill` and `controls` to the page driver. `fill` sets a text field, a text area, a number field, a select, a combobox, a slider, or a color field. `controls` lists the visible controls.
- 9c023a1: The command `fill` of `wishem-driver` waits for a value that the page applies late, so it exits with 0 when the choice is applied.
- 469887f: Update the version of the dependencies `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- e52213f: Take the change of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`: the agent reads the text files of the project folder (#2235).
- 15de105: Count each wish one time in the wishes left of the change trial, and start a trial in a run folder that holds only `run.json` and `dispatch.md`.
- ca2cadd: Let the page server read each enclosing node_modules folder of the workbench package, so the font files of a pinned install are served with status 200.
- Updated dependencies [c66e2a6]
- Updated dependencies [58547a9]
- Updated dependencies [58547a9]
- Updated dependencies [58547a9]
  - @thrashplay/wishem-browser-server@0.3.0
