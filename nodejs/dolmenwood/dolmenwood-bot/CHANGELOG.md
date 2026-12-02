# @twin-digital/dolmenwood-bot

## 0.1.4

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @twin-digital/bedrock@0.1.3
  - @twin-digital/genai-core@0.1.2

## 0.1.3

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- Updated dependencies [da1e483]
  - @twin-digital/bedrock@0.1.2
  - @twin-digital/genai-core@0.1.1

## 0.1.2

### Patch Changes

- c831827: fix(deps): update dependency pdfjs-dist to v6
  - @twin-digital/bedrock@0.1.1
  - @twin-digital/genai-core@0.1.0

## 0.1.1

### Patch Changes

- 68e432d: Single-source previously-drifting shared dependencies through the pnpm catalog. `dotenv`, `chalk`, `ts-node`, `tsdown`, `execa`, `yaml`, and the `@aws-sdk/*` clients (`client-s3` and `client-bedrock-runtime`, kept in lockstep with the existing DynamoDB clients at `^3.958.0`) are now defined once in the workspace catalog, and `@types/aws-lambda` now resolves via the catalog in the packages that had pinned it directly. No API changes.
- Updated dependencies [68e432d]
  - @twin-digital/bedrock@0.1.1
  - @twin-digital/genai-core@0.1.0

## 0.1.0

### Minor Changes

- 22f58e3: update to nodejs v24.x and Typescript 5.9

### Patch Changes

- Updated dependencies [22f58e3]
  - @twin-digital/genai-core@0.1.0
  - @twin-digital/bedrock@0.1.0

## 0.0.1

### Patch Changes

- b5fa9b9: initial creation of project
- Updated dependencies [b5fa9b9]
- Updated dependencies [b5fa9b9]
- Updated dependencies [b5fa9b9]
  - @twin-digital/bedrock@0.0.1
  - @twin-digital/genai-core@0.0.1
