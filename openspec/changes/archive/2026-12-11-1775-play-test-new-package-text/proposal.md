---
issue: https://github.com/twin-digital/opus/issues/1775
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The loader gives the text `Play starts again to load <name> ...` for each refused read of a new package in `<root>/product/scripts`. A play-test launch and the check of the product scripts load the same folder, but they never start again. So the text tells the agent something that does not occur. The issue asks for the text of `play` only in a process that restarts.

## What Changes

- The loader of `@thrashplay/wishem-scripts` gets the option `productProcess` (`'play'`, `'play-test'`, or `'check'`, default `'play'`). Each value gives its own text for a refused read of a new package of the product:
  - `'play-test'`: `The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`
  - `'check'`: `The package <name> was installed after the start of the check. Check the scripts again to load <name>.`
- `loadScriptSet` and `loadScripts` pass the option to the loader.
- The product construct process of `@thrashplay/wishem-construct-manager` sets `'play-test'` for the load of a play-test launch and `'check'` for the check of the product scripts. A launch of `play` keeps the text `Play starts again ...`.
- The READMEs of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` show the texts.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project-packages`: the requirement "A package that an install adds after the start of a script process does not load in it" gets a scenario for a play-test and a scenario for the check of the product scripts.

## Impact

- `nodejs/wishem/scripts`: `src/read-sources.ts`, `src/node.ts`, `README.md`, tests.
- `nodejs/wishem/construct-manager`: `src/product-construct-process.ts`, `README.md`, tests.
- The dependents of the two packages get a patch changeset.
- No change to the text of `play` or of the workbench scripts.
- #1832 and #1877 (the restart base of a new package in the listen of `launchers.ts`): not changed by this change. No conflict: this change does not touch `launchers.ts`.
