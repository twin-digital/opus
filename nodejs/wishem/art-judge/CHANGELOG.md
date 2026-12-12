# @thrashplay/wishem-art-judge

## 0.1.0

### Minor Changes

- b77cdd4: New package: the art judge, which reads a set of PNG files, a slot manifest, and a brief.
- b77cdd4: The command `wishem-art-judge measure` writes `result.json` and a contact sheet `sheet.png` for a set of PNG files, and prints the floors, the Part H total, and the judge version.
- b77cdd4: The command `wishem-art-judge judge` scores each sprite and the set against the rubric with the Claude command, and a fake Claude command serves the tests.
- b77cdd4: The command `wishem-art-judge anchors` generates the anchor ladder, and `judge` rates the set against it.
- b77cdd4: The commands `wishem-art-judge health` and `wishem-art-judge compare` measure the repeat spread of the judge and report a change of a total only above the noise.
- cbd14b7: Record the pin of a trial run in the result of the art judge.

### Patch Changes

- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 6f5c3d3: The example manifest has the 3 times larger slot sizes of the trial game.
- 6f5c3d3: The contact sheet uses one factor for all sprites of a set.
- Updated dependencies [21665a1]
- Updated dependencies [21665a1]
- Updated dependencies [85b12a8]
- Updated dependencies [269a6d7]
- Updated dependencies [f51b7eb]
- Updated dependencies [42e177d]
- Updated dependencies [4e85341]
- Updated dependencies [3cf4751]
- Updated dependencies [6f5c3d3]
- Updated dependencies [6f5c3d3]
- Updated dependencies [7c61090]
- Updated dependencies [cbd14b7]
- Updated dependencies [c8cc722]
  - @thrashplay/wishem-trial-game@0.1.0
