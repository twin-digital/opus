---
issue: https://github.com/twin-digital/opus/issues/1775
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The loader gives the text `Play starts again to load <name> ...` for each refused read of a new package in `<root>/product/scripts`. A play-test launch loads the same folder, but a play-test never starts again. So the text tells the agent something that does not occur.

## What Changes

- The loader of `@thrashplay/wishem-scripts` gets the option `playTest`. With this option, a refused read of a new package of the product gives a second text: `The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`
- `loadScriptSet` passes the option to the loader.
- The product construct process of `@thrashplay/wishem-construct-manager` sets the option for the load of a play-test launch. A launch of `play` keeps the text `Play starts again ...`.
- The README of `@thrashplay/wishem-scripts` shows the two texts of the product side.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/project-packages`: the requirement "A package that an install adds after the start of a script process does not load in it" gets a scenario for a play-test.

## Impact

- `nodejs/wishem/scripts`: `src/read-sources.ts`, `src/node.ts`, `README.md`, tests.
- `nodejs/wishem/construct-manager`: `src/product-construct-process.ts`, `src/launchers.ts` (in-process launcher), tests.
- No change to the text of `play` or of the workbench scripts.
