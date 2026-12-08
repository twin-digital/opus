# @twin-digital/lambda-test-lib

## 0.1.7

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @twin-digital/observability-lib@0.0.8

## 0.1.6

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @twin-digital/observability-lib@0.0.7

## 0.1.5

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- Updated dependencies [da1e483]
  - @twin-digital/observability-lib@0.0.6

## 0.1.4

### Patch Changes

- Updated dependencies [5a835b6]
  - @twin-digital/observability-lib@0.0.5

## 0.1.3

### Patch Changes

- Updated dependencies [d3f7b5f]
  - @twin-digital/observability-lib@0.0.4

## 0.1.2

### Patch Changes

- Updated dependencies [729a6a6]
  - @twin-digital/observability-lib@0.0.3

## 0.1.1

### Patch Changes

- Updated dependencies [68e432d]
  - @twin-digital/observability-lib@0.0.2

## 0.1.0

### Minor Changes

- c697c86: add EmfMetricsCapture helper for testing metrics in observability middleware

### Patch Changes

- c697c86: initial creation of project
- Updated dependencies [c697c86]
  - @twin-digital/observability-lib@0.0.1
