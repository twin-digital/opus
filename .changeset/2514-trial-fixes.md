---
'@thrashplay/wishem-image-pipeline': minor
'@thrashplay/wishem-image-trial': minor
'@thrashplay/wishem': patch
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-designer-driver': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
---

The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.

A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.

The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.

The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.

`init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.

With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
