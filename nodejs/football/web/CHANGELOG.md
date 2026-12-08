# @twin-digital/football-web

## 0.2.2

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @twin-digital/football-compute@0.2.2
  - @twin-digital/football-data@0.2.2

## 0.2.1

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @twin-digital/football-compute@0.2.1
  - @twin-digital/football-data@0.2.1

## 0.2.0

### Minor Changes

- 7bd11fd: Fantasy football draft companion PoC: data layer (multi-source ingest, id mapping, SQLite store), compute layer (consensus projections, league-exact rescoring, VOR, tier breaks, make-it-back odds), and live draft board web UI.

### Patch Changes

- Updated dependencies [7bd11fd]
  - @twin-digital/football-compute@0.2.0
  - @twin-digital/football-data@0.2.0
