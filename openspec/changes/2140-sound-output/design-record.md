# Design record

This file holds text that no implementer needs. The plan review and the final review read it.

## Acceptance criteria and tasks

The criteria of issue #2140, as the planner read them from the issue on 2026-12-12 (before the stall of the credentials):

| #   | Criterion (short)                                                                                      | Tasks and tests                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 1   | By hand: import, music component, asset in the inspector, `Run`: the track loops; no script, no view   | Task 2 (starter types), Task 5 `sound-by-hand.guide.spec.ts`; test guide step 3                                       |
| 2   | By a wish: the agent sets the same components; the scripted adapter gives the calls of 1               | Task 1 (`addComponentType` mark), Task 7 `sound-by-wish.guide.spec.ts` (same expected log file as 1)                  |
| 3   | A handler changes the track: new starts, old stops; the same track does not start again                | Task 3 (rules), Task 4 (hub test), Task 5 and Task 6 (D9 R2: ticks 30 and 45)                                         |
| 4   | A handler asks for an effect at a tick: one play; the spec gives the rule for two requests in one tick | Task 3 ("Two requests of the same sound in one state"), Task 5 and Task 6 (D9 R2: tick 20 adds 2)                     |
| 5   | Step back, rewind, replay play no effect of the past; after a rewind the music of that state           | Task 3, Task 4 (`hub/rewind`, hub option `record`), Task 5 (D9 S1–S4)                                                 |
| 6   | `Stop` ends each sound; the spec gives the rule for `Pause`                                            | Task 4, Task 5 (D9 R3, S4), Task 6 (D9 R3)                                                                            |
| 7   | No sound before a gesture; no error before it; the sound starts at the first input                     | Task 4 (refused resume), Task 5 and Task 6 (R1 key press), Task 6 (no console error before `Start`)                   |
| 8   | The same record gives the same sound calls on the stage and on the page of a build                     | Task 5 and Task 6: D9 R1–R3 and one `expected-calls.json`                                                             |
| 9   | A track with no asset is silent with no error; a non-audio asset gives a problem that names it         | Task 3 (`soundProblems`, "A track with no value"), Task 5 (the problem row, the image case), Task 6 (console warning) |
| 10  | The fields of the model are the same when the sound output is removed                                  | Task 4 (two constructs, with and without the output, equal states)                                                    |
| 11  | The test guide of the milestone has a manual step: hear music and one effect, stage and build          | Task 7 (`docs/milestones/sound-and-music.md`, steps 3, 4, 5, 8)                                                       |
| 12  | The specs and the designer guide describe the sound output and the two ways                            | The spec deltas of this change; Task 7 (designer guide, concepts, glossary)                                           |

The issue has no **Agreed** item of its own. Its "What exists" cites the **Agreed** text of `concepts.md` that sound is an output subsystem with no state; D5 and the requirement "The sound output writes nothing" keep it. Each "Out of scope" item of the issue is a Non-Goal of this design.
