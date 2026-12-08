# @thrashplay/launchpad-sim

## 0.2.25

### Patch Changes

- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @thrashplay/music@0.10.3

## 0.2.24

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
- Updated dependencies [85a1178]
  - @thrashplay/music@0.10.2

## 0.2.23

### Patch Changes

- Updated dependencies [899343e]
  - @thrashplay/music@0.10.1

## 0.2.22

### Patch Changes

- Updated dependencies [648c569]
- Updated dependencies [46e2005]
  - @thrashplay/music@0.10.0

## 0.2.21

### Patch Changes

- Updated dependencies [d0fc487]
- Updated dependencies [9e448b4]
  - @thrashplay/music@0.9.0

## 0.2.20

### Patch Changes

- Updated dependencies [de70b58]
- Updated dependencies [ccf3cc1]
  - @thrashplay/music@0.8.4

## 0.2.19

### Patch Changes

- Updated dependencies [994d883]
  - @thrashplay/music@0.8.3

## 0.2.18

### Patch Changes

- Updated dependencies [dcb18d4]
  - @thrashplay/music@0.8.2

## 0.2.17

### Patch Changes

- Updated dependencies [8ec8269]
  - @thrashplay/music@0.8.1

## 0.2.16

### Patch Changes

- Updated dependencies [fb2c619]
  - @thrashplay/music@0.8.0

## 0.2.15

### Patch Changes

- Updated dependencies [d0c3e59]
  - @thrashplay/music@0.7.0

## 0.2.14

### Patch Changes

- Updated dependencies [1524da7]
- Updated dependencies [0d5b32d]
  - @thrashplay/music@0.6.0

## 0.2.13

### Patch Changes

- Updated dependencies [3c19696]
- Updated dependencies [550ff5d]
  - @thrashplay/music@0.5.1

## 0.2.12

### Patch Changes

- Updated dependencies [9b413e9]
  - @thrashplay/music@0.5.0

## 0.2.11

### Patch Changes

- Updated dependencies [c16c3e3]
  - @thrashplay/music@0.4.3

## 0.2.10

### Patch Changes

- Updated dependencies [4a44349]
  - @thrashplay/music@0.4.2

## 0.2.9

### Patch Changes

- da1e483: Regenerate the managed eslint and vite config files to call the shared config packages' compose helpers (`defineProjectConfig` / `defineAppConfig`) instead of inlining the composition. No behavior change.
- Updated dependencies [da1e483]
  - @thrashplay/music@0.4.1

## 0.2.8

### Patch Changes

- Updated dependencies [1e276e0]
- Updated dependencies [f7cac66]
- Updated dependencies [c7ae5ba]
- Updated dependencies [dd23976]
  - @thrashplay/music@0.4.0

## 0.2.7

### Patch Changes

- Updated dependencies [0d55816]
  - @thrashplay/music@0.3.5

## 0.2.6

### Patch Changes

- Updated dependencies [06767d5]
- Updated dependencies [727edd4]
- Updated dependencies [a175a95]
  - @thrashplay/music@0.3.4

## 0.2.5

### Patch Changes

- Updated dependencies [c09552d]
  - @thrashplay/music@0.3.3

## 0.2.4

### Patch Changes

- Updated dependencies [7750fd0]
  - @thrashplay/music@0.3.2

## 0.2.3

### Patch Changes

- Updated dependencies [805edda]
  - @thrashplay/music@0.3.1

## 0.2.2

### Patch Changes

- Updated dependencies [5074278]
- Updated dependencies [2d84e2f]
  - @thrashplay/music@0.3.0

## 0.2.1

### Patch Changes

- Updated dependencies [5cc2f92]
  - @thrashplay/music@0.2.1

## 0.2.0

### Minor Changes

- 4d674ac: Import the music project (Launchpad Mini Mk3 music-learning games) as `nodejs/music`:
  `@thrashplay/music` (MIDI device layer, Launchpad driver, program engine, and game programs) and
  `@thrashplay/launchpad-sim` (browser-based hardware simulator). `@thrashplay/music` is published
  with a `music` bin, so the studio machine runs it via `npx @thrashplay/music@latest` instead of
  checking out the monorepo. opus-scripts gains a vite builder: `build` dispatches to `vite build`
  for packages with a `vite.config.*`, ahead of the tsc fallback.

### Patch Changes

- 4d674ac: Add first-class Vite support to the shared config. `@twin-digital/tsconfig` gains
  `tsconfig.vite.json` (browser/bundler-mode: module preserve, bundler resolution, DOM libs,
  vite/client types), and the repo-kit `vite` feature — keyed on the `vite` dependency — generates a
  tsconfig extending it, the `dev`/`preview` scripts, and a `vite.config.ts` fragment loader:
  per-app settings live in `vite.config.d/*.js` (the same override pattern as `eslint.config.d`),
  with the source-first `resolve.conditions` baked into the base. launchpad-sim migrates onto the
  generated config.
- Updated dependencies [ffbc886]
- Updated dependencies [82e3db5]
- Updated dependencies [4d674ac]
- Updated dependencies [f3c5767]
  - @thrashplay/music@0.2.0
