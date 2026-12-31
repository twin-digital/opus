# @thrashplay/wishem-fake-image-service

## 0.2.0

### Minor Changes

- 15c8c80: Answer `generate-image-v2`, `edit-images-v2`, and the read of a background job. Add the modes `plain`, `job`, `fail-at`, and `hold`.
- 1095875: Add the bin `wishem-fake-claude`, a fake of the Claude command for tests.
- 23caeb9: Answer the animate and tileset requests, and the read of a tileset, with the modes of the job.

### Patch Changes

- 15c8c80: A completed background job holds its pictures in `last_response.images`. The stage and the fake image service follow this form.
- 15c8c80: The fake image service has the option `pictures`.
- 2ed65be: The baseline arm refuses a first frame of `enemy-a`, `enemy-b`, or `enemy-c` that has more than one separate shape, records the refusal (`one-shape`), and uses the next option. The fake image service takes a list of PNG files for its mode `sequence` (`files`).

## 0.1.0

### Minor Changes

- ead026d: Add the option `images` (bin `--sequence`) of the fake image service. In the mode `sequence` it gives the 8 PNG files of `FAKE_PNGS` in a fixed order. Export `FAKE_PNGS` and `FAKE_PNG_HASHES`.
- 78f705b: Add the fake image service: a local HTTP service that stands in for PixelLab in tests, with the known PNG, a log of each request, and the controls `hold`, `release`, and `failNext`. It has the bin `wishem-fake-image-service`.

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
