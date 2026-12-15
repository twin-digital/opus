# @twin-digital/opus-scripts

## 0.5.4

### Patch Changes

- 3454bf4: A local lint run uses an ESLint cache in `node_modules/.cache/eslint`. A run with `CI` set lints every file.

## 0.5.3

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.5.2

### Patch Changes

- 67582c3: chore(deps): update dependency chalk to v6

## 0.5.1

### Patch Changes

- d3fc1f7: chore(deps): update dependency execa to v10

## 0.5.0

### Minor Changes

- 98cac7b: Add `release-asset-packages` and `upload-release-assets`, the detection and upload halves of the publish workflow's release-assets job as runnable scripts.

## 0.4.0

### Minor Changes

- 4d674ac: Import the music project (Launchpad Mini Mk3 music-learning games) as `nodejs/music`:
  `@thrashplay/music` (MIDI device layer, Launchpad driver, program engine, and game programs) and
  `@thrashplay/launchpad-sim` (browser-based hardware simulator). `@thrashplay/music` is published
  with a `music` bin, so the studio machine runs it via `npx @thrashplay/music@latest` instead of
  checking out the monorepo. opus-scripts gains a vite builder: `build` dispatches to `vite build`
  for packages with a `vite.config.*`, ahead of the tsc fallback.

### Patch Changes

- bb752c0: fix(deps): update dependency chokidar to v5
- bb752c0: fix(deps): update dependency globby to v16

## 0.3.3

### Patch Changes

- e4369a0: Add `@twin-digital/credential-shelf`: a consolidated credential vendor sidecar (one image, N vend loops) that reads a unified `vend.yaml` of `aws-sso` / `github-app` providers and vends short-lived, scoped AWS role creds and GitHub App installation tokens onto a read-only `/creds` shelf. Node + AWS CLI (shells to `aws-cli` for STS export and KMS signing; no AWS SDK), published as `ghcr.io/twin-digital/credential-shelf`.

  Also fixes `opus-scripts`' `artifact` to build with the monorepo root as the Docker context (was the package directory), so a package Dockerfile's `turbo prune` can see the full workspace — required by any monorepo turbo-prune image build.

## 0.3.2

### Patch Changes

- 4ab24c0: `artifact` and `docker-dev` now fail fast with a pointer to #164 when no Docker daemon is reachable (the workspace devcontainer no longer mounts the host Docker socket).

## 0.3.1

### Patch Changes

- 68e432d: Single-source previously-drifting shared dependencies through the pnpm catalog. `dotenv`, `chalk`, `ts-node`, `tsdown`, `execa`, `yaml`, and the `@aws-sdk/*` clients (`client-s3` and `client-bedrock-runtime`, kept in lockstep with the existing DynamoDB clients at `^3.958.0`) are now defined once in the workspace catalog, and `@types/aws-lambda` now resolves via the catalog in the packages that had pinned it directly. No API changes.

## 0.3.0

### Minor Changes

- c6c2536: add 'docker-dev' script for iterating on docker containers with 'compose watch'

### Patch Changes

- 9d06270: opus-scripts: update docker-dev to allow reading Compose file from stdin

## 0.2.0

### Minor Changes

- a163e66: add "watch" script for dependency-aware watch

## 0.1.0

### Minor Changes

- 22f58e3: update tsconfig to include everything for linting & specific build override
- 22f58e3: update to nodejs v24.x and Typescript 5.9

### Patch Changes

- 22f58e3: update squash script to push before+after squashing

## 0.0.1

### Patch Changes

- 965c25d: fix error publishing docker images
