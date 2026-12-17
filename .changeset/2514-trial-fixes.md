---
'@thrashplay/wishem-image-pipeline': minor
'@thrashplay/wishem-image-trial': minor
'@thrashplay/wishem': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-designer-driver': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
---

The leak check of the judge rewrites only the leaking part of a note and passes the notes on, and it never refuses a note for a leak. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
