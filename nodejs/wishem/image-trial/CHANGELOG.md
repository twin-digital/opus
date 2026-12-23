# @thrashplay/wishem-image-trial

## 1.0.0

### Major Changes

- 37af4e2: The final check runs the gates of trial 2: `frames`, `growth`, `series`, `seams`, and `contrast`. It refuses a gate set with `pair` or with another unknown check.
- ef0308e: The thresholds `animation` and `screenshot` are required. The final check judges each animation and the screenshot.

### Minor Changes

- 683d7f7: Add the package `@thrashplay/wishem-image-trial` with the commands `init` and `start` of the run folder of an image asset trial (#2506).
- 683d7f7: Add the command `gateway` of `@thrashplay/wishem-image-trial`: the local gateway of the image service with the limits and the record of the image calls (#2506).
- 683d7f7: Add the model command `wishem-image-trial-model` of `@thrashplay/wishem-image-trial`: the limits and the record of the model calls of a run (#2506).
- 669ef2f: Add `madeInWishem`, the check that tells whether each file of a run slot is the result of a pipeline.
- 669ef2f: Add the command `submit` to `wishem-image-trial`. It freezes the set and runs the final check.
- 669ef2f: Add the command `status` to `wishem-image-trial`.
- 669ef2f: Add `finalCheck` and `scanScripts`, the final check of a frozen set and the scan of the scripts of a copy.
- f6c2cf7: Add the operator token of the model command.
- f6c2cf7: Add the command `measures`.
- f6c2cf7: Add the command `evaluate`, the report, and the sheets.
- f6c2cf7: Add the command `compare`.
- f6c2cf7: Add the command `calibrate`.
- 3a9e6e0: Add the command `scan` and `scanTranscript`, which count the lines of a designer transcript that name a private path.
- 3a9e6e0: The report of `evaluate` has the line `scan: <n> tries` or `scan: not run`.
- 3a9e6e0: Add the example files `run-config.example.json` and `designer-settings.example.json`.
- 3a9e6e0: Add the section "The procedure of a trial" and the size gap of the image service to the README.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
- 482a2b8: Add the command `baseline` to `wishem-image-trial`: the baseline arm of an image trial run (8 options for each slot from a plain prompt, straight from the image service, judged like a submit, with its own cost). Add `compare <run> --baseline`.
- 69d50e6: Remove the trial gates (size, alpha, palette, margin, body, set palette, pair, series) from the stage types of Wishem, so the in-app agent cannot offer or add them. The final check at submit runs the gates, and a failed gate gives its name, its slot, and its measured values. Remove the margin and fill gate and its setting `margin` from the final check. Add the measure of stock steps against written steps, and the four models of the run to the report.
  
  The in-app agent runs with the model of the run config (`agentModel`, default `claude-opus-5-5`). The Claude adapter gives it to `claude` with `--model`, and `run.json` records it with the other three models.
- 37af4e2: `calibrate` proposes the gate settings: it runs the gates of the final check on the pictures of each label, writes `gates` to `calibration.json`, and prints one `gate` line for each setting.
- ef0308e: Write the contact sheets as pictures of the animations and of the screenshot, and calibrate the two new thresholds.
- 23caeb9: `init --vision` gives a run an open vision. The designer prompt and the art text of the baseline arm include the vision, and `evaluate` and `compare` report it.
- 23caeb9: The baseline arm animates each animation with the animate endpoint and makes the floor as one tileset.
- bd67a2d: Make a work folder and the settings file of the designer agent in `init`.
- bd67a2d: Add the command `pictures`, which copies the pictures of a run into its work folder.
- bd67a2d: Add the command `designer`, which starts the designer agent and ends the run when it reads a refused file.
- bd67a2d: Add the command `preflight`, which proves a Read of a picture with the real settings, and the line `preflight` in the report.
- cd7b265: The run configuration accepts `limits.modelCalls` `null` for no safety stop of the model calls.
- cd7b265: The gateway of a run holds an image limit for each slot group of `limits.groups`.
- 0b055ca: The measure `product type changes` counts the added, changed, and removed types of a run.
- 43d6d03: The final check of an image trial has the gate `artifacts.lines`. It fails a sprite picture and an animation frame that hold thin line artifacts.

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b0682e1: Bump for the dependency changes of #1641.
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- b679c4d: Bump for the dependency changes of #1673.
- a26da2c: Bump the version of each package that depends on a changed Wishem package.
- 1095875: Update the dependencies on the packages of the judge stages.
- 86358c2: These packages depend on the fixture game and the art judge. They use the new fixture slot sizes.
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 3a2deb3: Raise the length limit of a judge note from 200 to 500 characters, so the leak check does not refuse each bundle of notes that only describe the pictures.
- 700f5e5: Set `judge.samples` of the example run configuration to 5, so the final check at submit judges each picture and the set with 5 samples.
- 700f5e5: Give the slot name and the size of a picture to the picture judge, in the in-app Judge stage and in the final check at submit.
- 2c371ed: Show the lift of each slot in the evaluation of an image trial run: the final score, the raw score of the best raw generator picture, and final minus raw. Both pictures get the same judge settings.
- 27d3024: Bump for the dependency changes of #2651.
- afe83c1: The example groups of image trial 2 are the groups of the fixture game: the animation frames and the floor tiles.
- bd67a2d: Deny only the shell commands that name a private place, not a path that starts with the same text.
- cd7b265: The example run configuration holds the limits of image trial 2.
- f416c6a: preflight records the absolute path of `wishem-driver` and evaluate uses it for the quiet state
- 268b760: The frame-difference gate of the image trial takes 15 to 55 percent of the pixels for `enemy-a`, `enemy-b`, and `enemy-c`. The explosion takes 15 to 60 percent for the first two steps and 15 to 100 percent for the last step (`explosionDifferMaxLast`). The new gate `sizeSteady` runs on each animation but the explosion: the opaque pixel count varies by at most 1.30 times, and the height of the opaque box varies by at most 10 percent. The gate set of a run must have the check `sizeSteady`.
- fa7b89d: The judge of the image trial runs its calls at the same time (`judge.concurrency`, default 4, with a fall-back on a rate limit error), and `submit` keeps each picture result in the folder of the run, so a next submit judges only the pictures that changed.
- 2ed65be: The baseline arm refuses a first frame of `enemy-a`, `enemy-b`, or `enemy-c` that has more than one separate shape, records the refusal (`one-shape`), and uses the next option. The fake image service takes a list of PNG files for its mode `sequence` (`files`).
- 873bc5b: The baseline floor asks the image service for a tileset of the mode `standard`. A status 403 stops the arm, and the record keeps the first 300 characters of the text of an error answer.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- d2a4c78: The `growth` check needs growth from frame 1 to frame 3 and a smaller last frame. The `frames` check has the setting `silhouette`, and the final check gives the explosion its own range with `explosionDifferMin` and `explosionDifferMax` (15 to 40). The defaults are 8 to 25 for `frames` and 13.5 for `contrast.lightness`.
- 49f1842: The baseline arm reads the job of an animate answer of status 200, and takes the 4 new frames. It reads the prompt of each slot group from the file that `baselinePrompts` of the run config names, and sends no text of the vision.
- 24aeadd: The designer settings allow `ls` in `work/`, `ls <work>`, and `ls <work>/<path>`, with no flag. The run ends with `designer-exit` when the designer process ends before a pass or a limit. The preflight runs `wishem-driver --help` and `ls <work folder>` with the designer settings.
- 3a45bbb: `Replace image` of an image asset sets `file` of the first stage of its pipeline when that stage is a `File` stage. The new picture is no longer lost when the pipeline has more stages.
- Updated dependencies [b660b44]
- Updated dependencies [b660b44]
- Updated dependencies [b8275d8]
- Updated dependencies [34b4dab]
- Updated dependencies [b0682e1]
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [b679c4d]
- Updated dependencies [bbbbea3]
- Updated dependencies [80efb42]
- Updated dependencies [a26da2c]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [3759c46]
- Updated dependencies [3759c46]
- Updated dependencies [3759c46]
- Updated dependencies [3759c46]
- Updated dependencies [a63cedd]
- Updated dependencies [cdd308b]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [683d7f7]
- Updated dependencies [683d7f7]
- Updated dependencies [683d7f7]
- Updated dependencies [86358c2]
- Updated dependencies [86358c2]
- Updated dependencies [669ef2f]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [53e6843]
- Updated dependencies [24283a6]
- Updated dependencies [3a2deb3]
- Updated dependencies [700f5e5]
- Updated dependencies [69d50e6]
- Updated dependencies [27d3024]
- Updated dependencies [27d3024]
- Updated dependencies [27d3024]
- Updated dependencies [afe83c1]
- Updated dependencies [afe83c1]
- Updated dependencies [afe83c1]
- Updated dependencies [afe83c1]
- Updated dependencies [37af4e2]
- Updated dependencies [37af4e2]
- Updated dependencies [ef0308e]
- Updated dependencies [ef0308e]
- Updated dependencies [ef0308e]
- Updated dependencies [23caeb9]
- Updated dependencies [0b055ca]
- Updated dependencies [0b055ca]
- Updated dependencies [268b760]
- Updated dependencies [fa7b89d]
- Updated dependencies [68f01fd]
- Updated dependencies [d2a4c78]
- Updated dependencies [43d6d03]
- Updated dependencies [a63dcad]
- Updated dependencies [3ee8699]
- Updated dependencies [0199be9]
- Updated dependencies [054cf13]
- Updated dependencies [b4f9a9d]
- Updated dependencies [c37b362]
- Updated dependencies [3a45bbb]
- Updated dependencies [a4ecc04]
- Updated dependencies [52a7eca]
- Updated dependencies [7c30c5b]
  - @thrashplay/wishem-construct-manager@0.7.0
  - @thrashplay/wishem-art-judge@0.1.2
  - @thrashplay/wishem-change-check@0.2.0
  - @thrashplay/wishem-image-pipeline@1.0.0
  - @thrashplay/wishem-trial-game@1.0.0
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-host-nodejs@0.6.0
