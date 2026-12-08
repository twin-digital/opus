# @twin-digital/village-guard

## 0.2.2

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.

## 0.2.1

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.2.0

### Minor Changes

- 8ecf39b: feat(minecraft): village-guard, a behavior pack that keeps villagers alive

  Every villager, wandering trader and iron golem is protected, in every dimension, with no opt-in
  and no configuration. Two world-wide `entityHurt` subscriptions split each hit three ways: an
  operator's deliberate removal lands, a player's hit is cancelled so it does nothing at all, and
  every other hit is written down to a token amount with the mob restored to full health in the same
  tick.
