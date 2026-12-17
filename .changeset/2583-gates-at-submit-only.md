---
'@thrashplay/wishem-image-pipeline': minor
'@thrashplay/wishem-image-trial': minor
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-workbench': patch
'@thrashplay/wishem': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-workbench-app': patch
---

Remove the trial gates (size, alpha, palette, margin, body, set palette, pair, series) from the stage types of Wishem, so the in-app agent cannot offer or add them. The final check at submit runs the gates, and a failed gate gives its name, its slot, and its measured values. Remove the margin and fill gate and its setting `margin` from the final check. Add the measure of stock steps against written steps, and the four models of the run to the report.
