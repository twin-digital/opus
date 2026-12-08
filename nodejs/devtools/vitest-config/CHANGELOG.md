# @twin-digital/vitest-config

## 0.1.4

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d36492d: Give the packages in `nodejs/wishem/` a test limit of 20 s and a hook limit of 30 s, so a loaded CI runner does not time out a test that has the Vitest default limit of 5 s.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.

## 0.1.3

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.1.2

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.

## 0.1.1

### Patch Changes

- c6c2536: add support for 'source' export condition
- c6c2536: add additional path excludes, including for 'dist' directory

## 0.1.0

### Minor Changes

- 22f58e3: update to nodejs v24.x and Typescript 5.9

### Patch Changes

- 22f58e3: created project
