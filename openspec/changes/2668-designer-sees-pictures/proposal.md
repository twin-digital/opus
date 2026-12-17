---
issue: https://github.com/twin-digital/opus/issues/2668
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

The designer agent of an image trial must look at its own pictures and screenshots. In the dry runs of image trial 1, the permission settings refused the designer a Read of its screenshot (`shot1.png` in a scratchpad folder), and the operator corrected the settings by hand. Nothing in the harness made one folder for these files, wrote the settings, or proved before a run that a Read of a picture passes with the real settings and the real permission mode.

## What Changes

- `init` makes the work folder `<run>/work/`, outside `private/`. It writes the permission settings of the designer agent to `private/designer-settings.json` from the facts of the run: Read is allowed on the copy and on the work folder, the permission mode is `dontAsk`, and the private places are refused. `init` refuses a run folder or a copy inside a private place.
- `wishem-driver open --work <folder>` records a work folder in the session. `shot` with a relative path then writes the screenshot in the work folder.
- New command `wishem-image-trial pictures <run>`: it copies the current picture of each slot of the run, and each output picture of the stages of its pipeline, as PNG files to `<work>/pictures/`.
- New command `wishem-image-trial designer <run>`: it starts the designer agent with the settings of the run, the permission mode, the copy and the work folder as working folders, and a prompt that is the brief plus a fixed section "Your files". It writes the transcript to `private/designer.jsonl`. It is the run monitor: in the first 5 minutes, a refused Read of a picture ends the run with `read-denied` and stops the designer agent.
- New command `wishem-image-trial preflight <run>`: it starts the designer agent with the same settings, mode, and start code, and a fixed probe prompt. It proves that a Read of a screenshot, of a picture copy, of a slot file, and of a probe picture passes, and that a Read of `private/` is refused and seen as refused. `designer` starts only after a passing preflight of the same settings.
- A run can end with `read-denied`. `status` prints it, and `submit` refuses.
- The report of `evaluate` gives the preflight result.
- The procedure of a trial uses the new commands. `designer-settings.example.json` shows the shape that `init` writes.
- The architecture document shows the new relationships and the record `Preflight`.

## Capabilities

### New Capabilities

- `wishem/asset-trial/designer-session`: the work folder of a run, the picture copies, the start of the designer agent with its settings and its prompt, the run monitor, and the preflight.

### Modified Capabilities

- `wishem/asset-trial/image-trial-run`: `init` makes the work folder and the designer settings, and refuses a run folder or a copy inside a private place.
- `wishem/asset-trial/designer-driver`: `open` takes `--work`, and `shot` writes a relative path in the work folder.
- `wishem/asset-trial/image-trial-submit`: the end `read-denied`.
- `wishem/asset-trial/image-trial-measures`: the report gives the preflight result.
- `wishem/asset-trial/image-trial-procedure`: the steps use `preflight` and `designer`, and the designer agent reads its files in the work folder.
- `wishem/architecture/diagrams`: the container diagram shows the new relationships, and the entity diagram of the run folder shows `Preflight`.

## Impact

- `@thrashplay/wishem-image-trial` (private): `init`, the commands `pictures`, `designer`, and `preflight`, the end `read-denied`, the report, the README, and `designer-settings.example.json`.
- `@thrashplay/wishem-designer-driver` (private): `open --work` and `shot`.
- `nodejs/wishem/docs/architecture/`: the container table, the container diagram, and the entity diagram of the run folder.
- Each paid call stays with the image service. The preflight makes one model call of the designer model with the login of the owner. It is not a model call of the run.
