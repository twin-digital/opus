---
issue: https://github.com/twin-digital/opus/issues/2506
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Each run of an image trial has limits: the cost of the image service for the run and for each slot, the time of the run, and a safety stop of the model calls of the judge. A limit must hold at the request, before the money is spent, also when the designer changes the settings of a stage. The real keys must stay out of the project and out of the sight of the designer. Each run needs a folder and a configuration that the measures and the compare tool can read.

## What Changes

- New private package `@thrashplay/wishem-image-trial` with the command `wishem-image-trial`.
- `init <run>`: makes the run folder from a configuration file, a designer brief, and a criteria file that are outside the repository. It writes the run configuration, a secret store of the run that holds gateway tokens and the criteria marker `{{criteria}}` (no criteria and no real key), and the criteria in a private file that only the gateway reads.
- `start <run>`: starts the time of the run, just before the designer agent starts.
- `gateway <run>`: a local HTTP service. It forwards the requests of the stage `Generate` to the image service and the requests of the judge to the model service, with the real keys from the secret store of the user. Before a request goes on, it refuses the request when it would pass a limit. It puts the criteria in place of the marker in a fixed system text of the judge, and refuses a marker in any other place. It records each call.
- The stage type `Generate` sends the header `x-wishem-asset` with the ID of the asset of its pipeline, so that the gateway can count the cost of a slot.
- The architecture document shows the gateway, the image trial command, the run folder, and the new package.

## Capabilities

### New Capabilities

- `wishem/asset-trial/image-trial-run`: the run folder, the run configuration, `init`, and `start`.
- `wishem/asset-trial/trial-gateway`: the gateway, the limits, the criteria, and the record of the calls.

### Modified Capabilities

- `wishem/image-pipeline/generate-stage`: the type `Services` gives the service of a project, and each request names the asset.
- `wishem/architecture/diagrams`: the diagrams show the gateway and the run folder.

## Impact

- New `nodejs/wishem/image-trial`; `nodejs/wishem/image-pipeline/stages/Generate.ts`; `nodejs/wishem/docs/architecture/`; `.repo-kit.yml` and the README package list (through `pnpm sync` and `pnpm update-readme`).
- #2508 and #2509 add commands to the package.
- Blocked by #2504: the type `Services` goes into `builtInDefinitions`, whose requirement #2504 changes to a list with no fixed count.
