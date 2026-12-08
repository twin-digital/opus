# @thrashplay/fw-worldgen

## 0.0.4

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @thrashplay/fw-core@0.0.4

## 0.0.3

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @thrashplay/fw-core@0.0.3

## 0.0.2

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- Updated dependencies [da1e483]
  - @thrashplay/fw-core@0.0.2

## 0.0.1

### Patch Changes

- 914e40a: initial creation of farwatch project
- Updated dependencies [914e40a]
  - @thrashplay/fw-core@0.0.1
