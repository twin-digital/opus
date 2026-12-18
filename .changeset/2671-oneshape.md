---
'@thrashplay/wishem-image-trial': patch
'@thrashplay/wishem-fake-image-service': patch
---

The baseline arm refuses a first frame of `enemy-a`, `enemy-b`, or `enemy-c` that has more than one separate shape, records the refusal (`one-shape`), and uses the next option. The fake image service takes a list of PNG files for its mode `sequence` (`files`).
