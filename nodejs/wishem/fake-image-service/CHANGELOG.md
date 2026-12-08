# @thrashplay/wishem-fake-image-service

## 0.1.0

### Minor Changes

- ead026d: Add the option `images` (bin `--sequence`) of the fake image service. In the mode `sequence` it gives the 8 PNG files of `FAKE_PNGS` in a fixed order. Export `FAKE_PNGS` and `FAKE_PNG_HASHES`.
- 78f705b: Add the fake image service: a local HTTP service that stands in for PixelLab in tests, with the known PNG, a log of each request, and the controls `hold`, `release`, and `failNext`. It has the bin `wishem-fake-image-service`.

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
