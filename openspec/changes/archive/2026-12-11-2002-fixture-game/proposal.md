---
issue: https://github.com/twin-digital/opus/issues/2002
milestone: https://github.com/twin-digital/opus/milestone/50
---

# Proposal

## Why

The asset designer trial needs one fixed game with placeholder art. Each trial run starts from a fresh copy of the game, so that each run starts from the same state.

## What Changes

- A new private package `nodejs/wishem/trial-game` holds a Wishem project of a fixed shooter. The art is a placeholder: one filled rectangle for each art slot.
- The manifest `asset-slots.json` lists the art slots with their names, sizes, and descriptions.
- Nine kept play-tests check the rules of the game.
- The script `fresh-copy` copies the project to a new folder for a trial run.
- The package `@thrashplay/wishem` does not depend on the new package.
