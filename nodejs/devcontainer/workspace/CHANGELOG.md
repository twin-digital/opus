# @twin-digital/workspace

## 0.1.3

### Patch Changes

- 2d8ecae: Update the tools of the workspace image: GitHub CLI 2.107.0, nvm 0.42.0, yq 4.55.1, corepack 0.37.0, and Terraform 1.17.3.
- 370ac03: The image sets `GH_TELEMETRY=false`. This value turns off the telemetry of GitHub CLI.

## 0.1.2

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- dc1fdb5: Build the Docker image on a Node.js 26 base image. The images that use pnpm install corepack with npm.

## 0.1.1

### Patch Changes

- 855c711: fix(credential-shelf): drop the base image's `node` user so `credential-vendor` can own uid/gid 1000. `node:24-bookworm-slim` ships a `node` user/group at 1000, so `groupadd -g 1000` collided (exit 4) and the image build failed. Also re-tags `workspace` to rebuild it after a transient `mcr.microsoft.com` base-pull failure (no image change).

## 0.1.0

### Minor Changes

- e4369a0: Add `@twin-digital/workspace`: the dev container image, folding the former `base` + `default` split into one image — security hardening (no sudo, the VS Code host-reaching-channel scrub, the `devcred`/git/gh credential shims, AWS pointed at the shelf) plus common tooling (`gnupg2`, `yq`). A Dockerfile-only package published as `ghcr.io/twin-digital/workspace` via the monorepo publish workflow.
