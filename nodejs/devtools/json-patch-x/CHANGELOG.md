# @twin-digital/json-patch-x

## 0.3.3

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.

## 0.3.2

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.3.1

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.

## 0.3.0

### Minor Changes

- 4858d9f: Add a `setMatching` extended operation: select array element(s) by a value predicate (`contains`/`equals` against a field pointer) and set a child pointer within each match. This addresses array elements by value rather than by index — the gap left by RFC 6901 JSON Pointers — so selection is stable across reordering. Also exports `tryGetValueByPointer` from the package entry point, and bootstraps the package's first vitest test suite.

## 0.2.0

### Minor Changes

- c6c2536: add 'reorderMapKeys' operation

  This allows the keys of a JSON map to be explicitly ordered.

## 0.1.0

### Minor Changes

- 22f58e3: update to nodejs v24.x and Typescript 5.9

## 0.0.1

### Patch Changes

- f361b78: initial version of package
- f830568: add "appendIfMissing" extended operation
