# @twin-digital/mc-pack-runtime

## 0.2.2

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.

## 0.2.1

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.2.0

### Minor Changes

- fa6362c: New package: the engine-side half of the Minecraft dev kit, bundled into a pack's own script
  bundle by `@twin-digital/mc-dev-kit`'s build. It exposes `packId` for spelling bare names into
  the pack's build-chosen namespace, `packNamespace`/`packFamily` for reading the injected values,
  checked `spawnEntity`/`getEntity`/`getEntities` that verify the pack's own type family on every
  entity they hand back, and `foreignNamespaceClaims` for reading rival namespace claims after
  world load.
