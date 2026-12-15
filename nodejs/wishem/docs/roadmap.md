# Roadmap

> Blueprint, not a specification. See `README.md` for the status labels.

This file is the only part of the blueprint that describes future work. Each milestone has one or more changes. Each change is planned as an OpenSpec change, with its own brainstorm, from its GitHub issue.

## Milestones

The list of milestones is **Agreed**. The order after milestone 0 is **Open**.

| #   | Milestone                                                               | Result                                                                                                                                                              | Depends on |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 0   | **Blueprint**                                                           | This folder.                                                                                                                                                        | None       |
| 1   | [**Core model**](https://github.com/twin-digital/opus/issues/479)       | Entities and components with declared fields. Step, snapshot, restore, rewind, replay, bookmarks. A first renderer adapter.                                         | 0          |
| 2   | [**Agent access**](https://github.com/twin-digital/opus/issues/480)     | The tools an agent uses on a running product: query, edit, pause, step, replay, and write changes to authored state.                                                | 1          |
| 3   | [**Behavior prompts**](https://github.com/twin-digital/opus/issues/481) | Behaviors with prompt, code, and history. Code is replaced while the product runs.                                                                                  | 1, 2       |
| 4   | [**Asset prompts**](https://github.com/twin-digital/opus/issues/482)    | Room layouts and sprites from prompts. Provenance, reapply, and the hand-edit warning.                                                                              | 1, 2       |
| 5   | [**Expectations**](https://github.com/twin-digital/opus/issues/483)     | Expectations stored with rooms and other things. The agent checks changes against them and turns them into tests.                                                   | 1, 2       |
| 6   | [**Tools**](https://github.com/twin-digital/opus/issues/484)            | The designer's view: screen view, inspector, tables derived from declarations, overlays, click to select, drag.                                                     | 1, 2       |
| 7   | [**Other engines**](https://github.com/twin-digital/opus/issues/485)    | A renderer in another engine, on a link between processes. The architecture work builds the link and a Godot renderer with one view. Each other part is **Parked.** | 1          |

Each milestone has a GitHub issue and a GitHub milestone. The issue holds what is known about the milestone, its open questions, and its notes. The name of an OpenSpec change starts with the number of its GitHub issue.

Two topics have an issue and are not milestones of the roadmap: the in-game user interface ([#487](https://github.com/twin-digital/opus/issues/487)), and sound and music ([#488](https://github.com/twin-digital/opus/issues/488)).

The first work is the GitHub milestone "Bootstrap workbench UI". It is not a row of the roadmap. It builds thin parts of milestones 1, 2, and 6 for the first slices of the workbench: [#476](https://github.com/twin-digital/opus/issues/476), [#477](https://github.com/twin-digital/opus/issues/477), and [#478](https://github.com/twin-digital/opus/issues/478).

## Architecture work

The architecture work builds the base of a construct: the hub, the subsystems that each construct needs, the link between processes, and the renderers. It builds the base of milestones 1, 2, 6, and 7. The link of milestone 7 is part of this work and is not parked.

The nine results that this work gives are **Agreed**. See the [architecture brief](https://github.com/twin-digital/opus/issues/522). The division into these GitHub milestones is **Proposed**.

| GitHub milestone                 | Result                                                                                                                                                              | Issues                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[WSH] A1 Construct`             | A hub connects subsystems in one process and between processes. The store holds the definitions and the entities, and a storage subsystem keeps the authored state. | [#527](https://github.com/twin-digital/opus/issues/527), [#528](https://github.com/twin-digital/opus/issues/528), [#529](https://github.com/twin-digital/opus/issues/529), [#530](https://github.com/twin-digital/opus/issues/530), [#531](https://github.com/twin-digital/opus/issues/531) |
| `[WSH] A2 Time`                  | A clock advances a construct. A construct can pause, step, rewind, and replay.                                                                                      | [#532](https://github.com/twin-digital/opus/issues/532), [#533](https://github.com/twin-digital/opus/issues/533)                                                                                                                                                                            |
| `[WSH] A3 React views`           | The React renderer is a package with a complete minimum of the view system.                                                                                         | [#534](https://github.com/twin-digital/opus/issues/534), [#535](https://github.com/twin-digital/opus/issues/535)                                                                                                                                                                            |
| `[WSH] A4 Workbench and product` | The workbench mounts a product, changes its authored state, and starts, stops, and controls the constructs of the product.                                          | [#536](https://github.com/twin-digital/opus/issues/536), [#537](https://github.com/twin-digital/opus/issues/537), [#538](https://github.com/twin-digital/opus/issues/538), [#539](https://github.com/twin-digital/opus/issues/539)                                                          |
| `[WSH] A5 Renderers`             | A PixiJS page and a Godot application draw the state of the same hub, and the picture changes when the clock advances.                                              | [#540](https://github.com/twin-digital/opus/issues/540), [#541](https://github.com/twin-digital/opus/issues/541), [#542](https://github.com/twin-digital/opus/issues/542)                                                                                                                   |
| `[WSH] A6 Distribution`          | An end user can run a product. A designer can install the workbench.                                                                                                | [#543](https://github.com/twin-digital/opus/issues/543), [#544](https://github.com/twin-digital/opus/issues/544)                                                                                                                                                                            |

These GitHub milestones are not rows of the roadmap. `concepts.md` gives the design that this work builds.

## Image pipeline

The GitHub milestone `[WSH] Image pipeline` gives each image asset a pipeline: a list of stages with a source, steps, and an active picture (**Agreed**, the owner, 2026-12-13). It takes the place of the chain of targets of the milestone `[WSH] Static sprite pipeline`. The stage types and the stage type `Generate` take the place of the guide topics `generators` and `image-filters`.

| Issue                                                     | Result                                                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [#2330](https://github.com/twin-digital/opus/issues/2330) | The design and the plan of the milestone.                                                                             |
| [#2332](https://github.com/twin-digital/opus/issues/2332) | The model, the stage contract, the run rules, the stage type `File`, the type `Pipeline`, and the tools of the agent. |
| [#2333](https://github.com/twin-digital/opus/issues/2333) | The asset view of a pipeline and the menu of new image assets.                                                        |
| [#2334](https://github.com/twin-digital/opus/issues/2334) | A wish makes a stage type and a derived stage type.                                                                   |
| [#2335](https://github.com/twin-digital/opus/issues/2335) | The generate stage: references, refine, price, progress, and stop.                                                    |
| [#2336](https://github.com/twin-digital/opus/issues/2336) | Earlier states of an image, removal of results, garbage collect, and promote.                                         |

The issue #2336 replaces the picture versions of #2280 (**Agreed**, the owner). The earlier states of the pipeline hold the earlier pictures of an image, and a restore gives them back.

## Order

**Proposed:** do not finish one milestone before the next one starts. Let the first game pull a thin thread through milestones 1 to 4 early: one room, one hero, one behavior prompt, one generated sprite, one change made from a paused game. Then widen each milestone.

Reason: the milestones exist to serve one conversation between a designer and the agent. A thin thread proves that conversation before any one part is complete.

The owner did not confirm this order.

## The first game

- The first game is Sneak Quest. (**Agreed**)
- A top-down adventure in a 3/4 perspective and a 16-bit console style. (**Agreed**)
- The owner builds it with a young collaborator. (**Agreed**)
- The game is a consumer of Wishem and is separate from Wishem. Wishem is the thing that this blueprint describes. (**Agreed**)
- The game has its own repository. No file of the game is in this repository: no art, no music, no story text, and no screenshot. (**Agreed**)
- A test fixture of Wishem is a new file that has the same form as a file of the game. It is not a copy of a file of the game. (**Agreed**)
- The game is built from scratch on Wishem, by wishes. (**Agreed**)
- The game's world, characters, and art are original. It uses the mechanics of its genre only. (From the notes that started the brainstorm.)

The owner agreed to the items of this section that name Sneak Quest and its repository in the review [#1409](https://github.com/twin-digital/opus/issues/1409).

These GitHub milestones hold the first platform work that the game needs. They are not rows of the roadmap.

| GitHub milestone                                                                    | Result                                                                             |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `[WSH] Play-test` ([#1438](https://github.com/twin-digital/opus/issues/1438))       | The agent runs the game with no window, steps the time, and reads the live values. |
| `[WSH] Smooth motion` ([#1440](https://github.com/twin-digital/opus/issues/1440))   | A room with 8 creatures moves smoothly, and the cost of a tick is a known number.  |
| `[WSH] Player input` ([#1445](https://github.com/twin-digital/opus/issues/1445))    | The keys and the controller of the player are values that a script reads.          |
| `Wishem: Sound and music` ([#488](https://github.com/twin-digital/opus/issues/488)) | A game plays music and sound effects from files that the designer imports.         |

The GitHub milestone `[WSH] Sneak Quest` ([#1451](https://github.com/twin-digital/opus/issues/1451)) holds the slices of the game. Each slice is built by wishes in the repository of the game, and each problem that a slice finds becomes an issue of a platform milestone.

The order of the first platform issues is **Agreed**:

1. The agent runs a play-test of the product ([#1439](https://github.com/twin-digital/opus/issues/1439)).
2. The link sends only what changed in a part ([#1447](https://github.com/twin-digital/opus/issues/1447)).
3. Measure the tick time and the frame time ([#1441](https://github.com/twin-digital/opus/issues/1441)).
4. A custom event carries values ([#1446](https://github.com/twin-digital/opus/issues/1446)).
5. Import an audio file as an asset ([#1448](https://github.com/twin-digital/opus/issues/1448)).
6. The findings [#1428](https://github.com/twin-digital/opus/issues/1428), [#1429](https://github.com/twin-digital/opus/issues/1429), [#1430](https://github.com/twin-digital/opus/issues/1430), and [#1431](https://github.com/twin-digital/opus/issues/1431) of the hands-on test [#1382](https://github.com/twin-digital/opus/issues/1382).

### Relation to the prototype

Sneak Quest exists as a prototype that does not use Wishem. The prototype is the design of the game: the owner made it with the young collaborator. The work on the game continues in Wishem.

- Its design is the design of the first game: the rules, the rooms, and the creatures. (**Agreed**)
- Its art assets are likely to move to the first game. (**Agreed**)
- Its code and workflows do not move. (**Agreed**)
- Its tests give the acceptance tests of the game on Wishem.

Things in the prototype that agree with this blueprint, as evidence and not as a base to build on:

- game logic in `src/core/` with no renderer imports
- rooms as text files on a world grid, and creatures as data
- a wish for art recipes that store the tool, prompt, seed, and chosen variant with each asset

## Planning method

- Each change is planned as an OpenSpec change in this repository. (**Agreed**)
- Formal specifications live in `openspec/specs/wishem/<area>/<capability>/spec.md`. (**Agreed**, from the repository convention)
- The blueprint is the input to each change. When a change settles a **Proposed** or **Open** item, update the blueprint in the same change.
