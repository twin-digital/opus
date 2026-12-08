# @twin-digital/credential-shelf

## 0.2.6

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.

## 0.2.5

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- dc1fdb5: Build the Docker image on a Node.js 26 base image. The images that use pnpm install corepack with npm.

## 0.2.4

### Patch Changes

- c9726b3: chore: mark bin entrypoints executable

## 0.2.3

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- b3c1047: Extensible, DRY tsdown bundle config. The shared base config + the
  per-package-override composition now live in a new `@twin-digital/tsdown-config`
  package (`base` + `defineBundleConfig`), and the repo-kit `bundle` feature emits
  a tiny `tsdown.config.ts` that just calls it. Packages diverge from the defaults
  by dropping a `tsdown.config.d/*.ts` partial (shallow-merged over the base),
  mirroring the `eslint.config.d/` / `vite.config.d/` pattern — no more inlined
  merge logic duplicated into every package.

## 0.2.2

### Patch Changes

- f9ce791: Fix Docker image builds broken by pnpm 11: global bins now install into `$PNPM_HOME/bin` (pnpm
  10 used `$PNPM_HOME` directly), so `pnpm add -g turbo` failed with "global bin directory is not
  in PATH" and every image build in the publish pipeline aborted. The images' PATH now includes
  both locations, and the redundant silenced `pnpm setup` call is gone.

## 0.2.1

### Patch Changes

- b6172b9: Fix the refresh-listener failing to bind with `EACCES` on a fresh deployment. Pre-create and chown `/run/credential-shelf` (the listener's default socket dir) to the vendor uid in the image, so a fresh `trigger-sock` named volume mounted there inherits uid-1000 ownership instead of defaulting to root — otherwise the uid-1000 listener can't create its Unix socket and the fronting trigger gets connection failures (502s).

## 0.2.0

### Minor Changes

- 69796c9: Add an optional remote-refresh listener. When `REFRESH_LISTENER_SOCKET` is set, `start` binds a Unix-socket primitive (`POST /refresh`, `GET /status`) that lets a network-facing peer initiate the device-code SSO login remotely — single-flight, no request arguments, and only ever _initiates_ the login (AWS Identity Center stays the minter). Front it with `credential-shelf-trigger`.

### Patch Changes

- fa03cde: Ship `import-app-private-key` in the credential-shelf image — the one-time tool that imports a GitHub App's RSA key into KMS as a non-extractable signing key (adds `jq`; on PATH as `import-app-private-key`). Salvaged from the retiring `skleinjung/devcontainers` toolkit.

## 0.1.1

### Patch Changes

- 855c711: fix(credential-shelf): drop the base image's `node` user so `credential-vendor` can own uid/gid 1000. `node:24-bookworm-slim` ships a `node` user/group at 1000, so `groupadd -g 1000` collided (exit 4) and the image build failed. Also re-tags `workspace` to rebuild it after a transient `mcr.microsoft.com` base-pull failure (no image change).

## 0.1.0

### Minor Changes

- e4369a0: Add `@twin-digital/credential-shelf`: a consolidated credential vendor sidecar (one image, N vend loops) that reads a unified `vend.yaml` of `aws-sso` / `github-app` providers and vends short-lived, scoped AWS role creds and GitHub App installation tokens onto a read-only `/creds` shelf. Node + AWS CLI (shells to `aws-cli` for STS export and KMS signing; no AWS SDK), published as `ghcr.io/twin-digital/credential-shelf`.

  Also fixes `opus-scripts`' `artifact` to build with the monorepo root as the Docker context (was the package directory), so a package Dockerfile's `turbo prune` can see the full workspace — required by any monorepo turbo-prune image build.
