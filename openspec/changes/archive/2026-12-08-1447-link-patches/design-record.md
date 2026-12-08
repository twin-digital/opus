# Design record

## The probe of the plan

The planner measured on `main` (commit `a4727105`, 2026-12-07) with a model of the full size and a link of `serveLink` on a channel pair. The model: 19 rooms (one of 40 × 20, 11 of 20 × 10, 7 of 30 × 17: 6,570 tiles, one text field for each room), 9 movers with a script that changes `x` and `y` at each tick, 67 other things with 4 fields. The numbers are characters of the JSON text, which are bytes for this model.

| Message                                            | Version 1                                               | Prototype of the patch   |
| -------------------------------------------------- | ------------------------------------------------------- | ------------------------ |
| `welcome`                                          | 51.6 KB                                                 | the same                 |
| A tick that moves 9 movers (18 fields), step 50 ms | 54.7 KB (`store` 47.5 KB, `update` 7.0 KB, `time` 40 B) | 2.6 KB, largest 4.9 KB   |
| The same, step 16 ms                               | 55.2 KB                                                 | 3.1 KB, largest 4.9 KB   |
| A tick that changes 3 fields of one mover          | 52.2 KB                                                 | 0.58 KB, largest 0.96 KB |

The largest value is the first tick: its list `writes` of the part `update` is new, so the message holds each write whole. The prototype used a list of paths. The patch of D2 is a tree, which holds each path one time, so it is smaller. The compare of the parts took 0.1 ms for each tick. Task 4 measures the real numbers and writes them in `bench/README.md`.

## The plan set

The planner of #1380 planned #1447, #1441, and #1446 at one time. These decisions are the same in the three changes.

- **Order.** #1447 is first. #1441 starts after #1447 is merged: it uses the package `bench` of D8, and its frame time includes the read of a link message, which this change makes smaller. #1446 does not depend on the two others and can run at the same time.
- **One model.** Only `bench/src/full-size.ts` defines the model of the full size. #1441 does not make a second one.
- **The link and the custom event.** #1446 adds `values` to the payload of `update/send`. An input goes through the link as it is in version 1 and in version 2. The two changes share no source file. Both change `docs/concepts.md` in different sections.
- **An early number.** In the probe of this plan, a tick with 9 movers took about 12 ms in one process (2.8 ms with one mover) on a computer under load. The tick limit of #1441 is 4 ms, so #1441 will probably propose #676.
