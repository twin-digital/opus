# Design

## Context

See proposal.md "Why". The game is a project with the layout of `wishem new`: the model, the scripts, the React views, an input map, and the kept play-tests. The README of the package gives the rules and the art slots.

## Decisions

- Each piece of the game is one entity with one component. Each piece draws its art through one component `Picture`, so a new PNG file of a slot is the only change that new art needs.
- `fresh-copy` copies each file of `project/`, and no file that a run of the workbench leaves (`.wishem/`, `node_modules/`, `build/`).
- The package is private and is not in the archive of the installed workbench.

## The test guide

The users of this change are the agents of the trial. Each step is run in a browser with a fresh copy of the project.

1. Run `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy <folder>`. Expected: the command prints the absolute path of the folder, and the workbench starts on the copy and shows 47 entities.
2. Press `Run`, select the stage, and hold the arrow keys. Expected: the player moves left and right, and stops at the left edge.
3. Press Space. Expected: one shot appears above the player and rises.
4. Press `Stop` and `Run`, and wait with no key. Expected: the stage shows `GAME OVER`, and then no key moves the player. The kept play-test `next-wave` checks the next wave.
