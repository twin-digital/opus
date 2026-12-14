# @thrashplay/wishem-change-check

## 0.1.2

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-art-judge@0.1.1

## 0.1.1

### Patch Changes

- 403d88b: `wishem-driver state` prints `tasks: working` or `tasks: idle`, and `wishem-change-trial done` counts no try while a task works.

## 0.1.0

### Minor Changes

- 7465c76: New package: the checker of change requests. It checks that a change of art landed and that no other pixel changed.
- 0b37922: Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.
- bfe0ba3: `wishem-change-trial start` takes `requests.json` of the nearest folder above the run folder when `--requests` is not given, and accepts `designer-guard.log` in the run folder.

### Patch Changes

- 29a8a62: The rule clear-area gives the sentence key clear-area-gone or clear-area-outline, or both, for the failure that applies (#2259).
- eabcf67: The field `ink` of the rule `clear-area` accepts one color or a list of colors.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 15de105: Count each wish one time in the wishes left of the change trial, and start a trial in a run folder that holds only `run.json` and `dispatch.md`.
- Updated dependencies [21665a1]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [10db05b]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [6f5c3d3]
- Updated dependencies [6f5c3d3]
- Updated dependencies [cbd14b7]
- Updated dependencies [fd58b3e]
- Updated dependencies [446ab31]
- Updated dependencies [cb8cf61]
- Updated dependencies [92ee6c7]
- Updated dependencies [53538e1]
- Updated dependencies [07aaafb]
  - @thrashplay/wishem-art-judge@0.1.0
