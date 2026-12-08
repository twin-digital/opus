# @twin-digital/bookify

## 0.4.7

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @twin-digital/logger-lib@0.0.4

## 0.4.6

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @twin-digital/logger-lib@0.0.3

## 0.4.5

### Patch Changes

- d3fc1f7: chore(deps): update dependency execa to v10
  - @twin-digital/logger-lib@0.0.2

## 0.4.4

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- Updated dependencies [da1e483]
  - @twin-digital/logger-lib@0.0.2

## 0.4.3

### Patch Changes

- bb752c0: fix(deps): update dependency chokidar to v5
  - @twin-digital/logger-lib@0.0.1

## 0.4.2

### Patch Changes

- 6a71063: chore: satisfy new `eslint:recommended` rules introduced in ESLint v10. The pandoc/WeasyPrint "not installed" errors now attach the underlying spawn failure as `cause` (`preserve-caught-error`), and a redundant `let isDir = false` initializer in the workspace walker was dropped (`no-useless-assignment`).
- 16681f3: fix(bookify): check fetch `response.ok` in the EuroPDF renderer and throw an error with the HTTP status and response body (without leaking the API key) on failure
  - @twin-digital/logger-lib@0.0.1

## 0.4.1

### Patch Changes

- 68e432d: Single-source previously-drifting shared dependencies through the pnpm catalog. `dotenv`, `chalk`, `ts-node`, `tsdown`, `execa`, `yaml`, and the `@aws-sdk/*` clients (`client-s3` and `client-bedrock-runtime`, kept in lockstep with the existing DynamoDB clients at `^3.958.0`) are now defined once in the workspace catalog, and `@types/aws-lambda` now resolves via the catalog in the packages that had pinned it directly. No API changes.
  - @twin-digital/logger-lib@0.0.1

## 0.4.0

### Minor Changes

- 1b55066: add support for pdf rendering with weasyprint

## 0.3.0

### Minor Changes

- c697c86: remove 'Logger' intgerface and APIs

  These have moved to the @twin-digital/logger-lib package.

### Patch Changes

- Updated dependencies [c697c86]
  - @twin-digital/logger-lib@0.0.1

## 0.2.1

### Patch Changes

- 3ea389f: replace esbuild with postcss

## 0.2.0

### Minor Changes

- 1a694f5: significant improvements to watch behavior
  - switched from native watcher to chokidar
  - added glob support for all inputs
  - correctly rebuild when implicit dependencies change (css @imports, url(...) references, etc.)

## 0.1.1

### Patch Changes

- f8705dc: resolve paths relative to a project file if using one

## 0.1.0

### Minor Changes

- 8401a71: bookify: replace loose render functions with a unified engine
  - operates on a project model
  - handles 'watch' functionality internally
  - normalizes configuration of options for renderers via env variables
  - update CLI to use new API

  BREAKING: all previous commands removed from CLI, and replaced with 'html' and 'pdf'

- 8401a71: introduce configuration model

### Patch Changes

- 8401a71: add support for reusing CSS published as 'style pack' packages to npm

## 0.0.2

### Patch Changes

- 644c2fb: make package publishable

## 0.0.1

### Patch Changes

- a163e66: initial creation of project
