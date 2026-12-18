---
issue: https://github.com/twin-digital/opus/issues/2667
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

In image trial 1, the vision of the art was hidden. The designer got only the brief, the judge scored against criteria that the designer did not see, and the leak check scrubbed the judge notes. The baseline arm got only two sections of the brief and made each picture with one plain request. Image trial 2 has an open vision: the designer and the baseline arm get the same full vision, and the leak check is off. Trial 2 also has four-frame animations and a tiled floor (#2664). A plain request for each frame or tile is not the best that the image service can do, so the baseline arm must use the animate and the tileset endpoints of the image service, and plain generation for the other slots.

## What Changes

- `init` takes the optional `--vision <file>`. A run with a vision has an open vision: `init` copies the file to `private/vision.md` and records `visionSha256` in `run.json`. The vision file is a private place, as the brief and the criteria are. `init` refuses an open vision when `leakCheck` is not `off`.
- `designer` puts the section `## The vision` with the full vision text in the prompt of the designer agent, between the brief and `## Your files`.
- The baseline arm of a run with an open vision uses the full vision text in place of the art direction of the brief. A run with no vision keeps the art direction of the brief.
- The baseline arm makes each animation of the manifest with the animate endpoint (`animate-with-text-v3`): a plain picture of the first frame, then 4 frames from that picture. It makes the floor of the manifest with the tileset endpoint (`create-tileset`): one tileset of the base floor and the patch floor gives the 12 floor tiles. Each other slot gets plain generation (`create-image-pixen`), as before.
- The baseline arm makes 8 options for each animation, for the floor, and for each other slot. The judge picks one option for each animation and for the floor, by the mean picture score of its slots, so that the frames of one animation and the tiles of the floor come from one request.
- The record of the baseline arm names the endpoint of each request. The report names the endpoint of each slot that the plain endpoint did not make.
- The fake image service answers the animate endpoint, the tileset endpoint, and the read of a tileset as background jobs.
- The report of `evaluate` has the line `- Vision: open` or `- Vision: hidden`. `compare` names `vision` when the vision of two runs differs.
- `run-config.example.json` has `leakCheck` `off` and `baseline` `true`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/image-trial-run`: `init` takes `--vision`, writes `private/vision.md` and `visionSha256`, and refuses an open vision with the leak check on.
- `wishem/asset-trial/designer-session`: the prompt of the designer agent holds the vision.
- `wishem/asset-trial/image-trial-measures`: the baseline arm uses the vision, the animate endpoint, and the tileset endpoint, and picks one option for each animation and for the floor; the report gives the vision; `compare` names a different vision.
- `wishem/asset-trial/image-trial-procedure`: the designer agent also sees the vision; the example configuration has the leak check off and the baseline arm on.

## Impact

- `@thrashplay/wishem-image-trial` (private): `src/run.ts`, `src/cli.ts`, `src/designer.ts`, `src/baseline.ts`, `src/evaluate.ts`, `src/compare.ts`, their tests, `run-config.example.json`, `src/examples.test.ts`, and `README.md`.
- `@thrashplay/wishem-fake-image-service` (private): the new paths, their tests, and `README.md`.
- The change needs the manifest keys `animations` and `floor` of #2664. The apply of Task 3 and Task 4 starts after the change of #2664 merges.
- The baseline arm calls two more endpoints of the image service, which is an external system that the arm already calls. No change at the C4 context or container level, no new store, and no new package or dependency.
- No text of the vision, of the brief, or of the criteria goes into the repository.
