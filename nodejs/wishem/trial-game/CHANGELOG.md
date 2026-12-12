# @thrashplay/wishem-trial-game

## 0.1.0

### Minor Changes

- 4e85341: Add the fixture game of the asset designer trial: a Wishem project of a fixed shooter with placeholder art, the manifest `asset-slots.json` of its art slots, kept play-tests, and the script `fresh-copy` that copies the project for a trial run.
- 6f5c3d3: The art slots of the trial game have 3 times the size. The manifest, the placeholder art, and the hashes of the product model use the new sizes.
- 7c61090: Add the script `trial-pin`, which pins an asset designer trial to one commit.

### Patch Changes

- 21665a1: Depend on `construct-manager`, whose task process shows each string of `util.inspect` in full.
- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 85b12a8: Take the change of `@thrashplay/wishem-update`: a task that these packages run clears a field with `undefined`.
- 269a6d7: Update the version of the dependency `@thrashplay/wishem-workbench-app`.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 3cf4751: Update the dependencies for the session log of the workbench.
- 6f5c3d3: The game runs at the new scale: the stage is 448 x 512, SCALE is 1, and the speeds, the formation, and the play-test numbers have new values.
- cbd14b7: Add the run report template with the pin fields to the guide of the trial game.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
