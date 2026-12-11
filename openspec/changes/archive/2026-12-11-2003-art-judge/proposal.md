---
issue: https://github.com/twin-digital/opus/issues/2003
milestone: https://github.com/twin-digital/opus/milestone/50
---

# Proposal

## Why

The asset designer trial needs a judge that scores an art set against a design brief. The score must be the same for the same input, so that a designer agent can aim at it and the trial can count how hard that was. The judge is a development tool of the repository. It does not ship to designers.

## What Changes

- A new private package `@thrashplay/wishem-art-judge` (`nodejs/wishem/art-judge`) with the command `wishem-art-judge`.
- Part H: a deterministic measure of a set of PNG files against the slot manifest and the brief. The measures are palette, pixel grid, size, scale, outline, contrast, silhouette, light, and set spread. Palette, pixel grid, and size are floors.
- The result: a JSON file (each measure, each floor, each rubric score with its spread, the judge version, the totals) and a contact sheet PNG of the set on its background.
- Part S: a vision model scores each image and the set against a fixed, versioned rubric. Each score is the mean of several samples, with the spread. The model runs through the Claude command (`claude -p`) with a pinned model ID. The repository holds no API key.
- Part S compares the set side by side against a fixed ladder of anchor sets. The tool generates the ladder from the brief and the manifest by known damage of a good set.
- A `health` command scores the generated reference sets several times. It reports the repeat spread, the rank stability, and the smallest difference that counts. A `compare` command reports a change below that difference as "no change".
- The package README is the tool guide.

## Capabilities

### New Capabilities

- `wishem/asset-trial/art-judge`: the inputs, the fixed measures and floors, the result and the contact sheet, the rubric judge, the anchor ladder, the health check, and the compare.

### Modified Capabilities

None.

## Impact

- New package `nodejs/wishem/art-judge` (private). It uses `fast-png` from the catalog.
- `nodejs/wishem/docs-check`: the new package is a development dependency, and the dependency test of the launcher names it as a tool.
- `nodejs/wishem/docs/architecture/README.md` and `render.mjs`: the package dependency view shows the new package in the layer "Checks and releases".
- The root `README.md` (the package list of `pnpm update-readme`) and `nodejs/wishem/CLAUDE.md` (the package list) name the new package.
- No change of a container of Wishem, of a store schema, or of the launcher `@thrashplay/wishem`.
- Task 8 (the run on the placeholder art) needs #2002, which makes the manifest `asset-slots.json` and the placeholder art.
