---
issue: https://github.com/twin-digital/opus/issues/2140
milestone: https://github.com/twin-digital/opus/milestone/10
---

# Proposal

## Why

No code of Wishem plays a sound. After #1448, a designer can import an audio file as an asset, but nothing plays it. In the hands-on test #1382, the agent made sound effects with an oscillator in a view, and nobody heard them. The milestone "Sound and music" needs a sound output that plays what the state says, on the stage and in a build. A person must be able to set it up by hand in the workbench, and the agent must be able to set up the same thing from a wish.

## What Changes

- A component type can have the mark `sound` with the value `music` or `effect`. The sound output finds a sound component by this mark, and never by a label.
- A music component holds the track of the game: an asset. A sound effect component holds an asset and a request counter. A script asks for a sound effect when it increases the counter.
- A new project has two more starter types: `Music` and `Sound effect`, next to `Image` and `Sound` of #1448. A person can play music with no script and no view.
- A new private package `@thrashplay/wishem-sound-web` holds the sound output. It reads the joined state through a port, plays through the Web Audio API of the browser, and writes nothing.
- The stage of the workbench and the page of a build attach the sound output. The rules for `Pause`, `Stop`, a step back, a rewind, a replay, and the gesture of the player are in the specification.
- The workbench shows a problem when a sound component names an asset that holds no audio file.
- The agent tool `addComponentType` takes the optional mark `sound`.
- The designer guide, the concepts, the glossary, and a new test guide of the milestone describe the sound output and the two ways to set it up.

## Capabilities

### New Capabilities

- `wishem/sound/sound-output`: the sound output subsystem: which components it reads, the rules of the music and of the sound effects, the time controls, the gesture of the player, the problems, and the rule that it writes nothing.

### Modified Capabilities

- `wishem/core/model`: a component type can have the mark `sound`, and the validation checks its value and its fields.
- `wishem/agent/tool-server`: `addComponentType` takes the optional mark `sound`.
- `wishem/distribution/project`: a new project has the starter types `Music` and `Sound effect`.
- `wishem/workbench/stage`: the stage plays the sound of the product construct.
- `wishem/distribution/product-page`: the page of a build plays the sound of the construct.

## Impact

- Packages: `core`, `agent`, `host-nodejs` (a test only), `workbench-archive`, `sample-product` (a fixture), `workbench-app`, `product-build`, and the new package `sound-web`.
- The package dependency view gets the new package and its edges.
- No change to the hub, the link, or the record. No new process or store.
- The change needs the merged work of #1448 (the type `Sound` and the audio media types).
