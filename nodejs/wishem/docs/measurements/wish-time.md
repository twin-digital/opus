# The time of a wish

This note records the numbers of the bench case of the time of a wish (#2136). The case times the tool calls of a wish and a hand save on a fixture game, with no real model.

## The run

- Date: 2026-12-12.
- Commit: `0c39e4e8f` (the parent of the commit that adds the bench case).
- Machine: 12 processors (`nproc`), 62 GB of memory, Node.js 26.13.1, Linux 6.8.
- Command: `pnpm --filter @thrashplay/wishem-workbench-app bench:wish --runs 3`.

## The numbers

| Tool          | Calls | Median duration | Maximum duration | Median check time |
| ------------- | ----- | --------------- | ---------------- | ----------------- |
| `readScript`  | 18    | 0 ms            | 0 ms             | 0 ms              |
| `readView`    | 18    | 0 ms            | 0 ms             | 0 ms              |
| `writeScript` | 42    | 31 ms           | 567 ms           | 30 ms             |
| `writeView`   | 24    | 39 ms           | 412 ms           | 38 ms             |

| Total of a wish (median of 3 runs) | Time  |
| ---------------------------------- | ----- |
| All tool calls                     | 1.6 s |
| Checks of the code                 | 1.6 s |
| Wall time of the replay            | 1.8 s |

| Hand save (15 saves, 0 timeouts)                           | Median | Maximum |
| ---------------------------------------------------------- | ------ | ------- |
| The save to the part `product-code`                        | 60 ms  | 62 ms   |
| The save to the first state of `play` with the new handler | 101 ms | 103 ms  |

The first write of a run is the slowest (536 to 567 ms). The first `writeView` of each run is the second slowest (366 to 412 ms, the 4th write of the replay). Each of the other 20 writes of a run takes 59 ms or less. The data of the result file does not show the cause of the first write of a view. The first write of a script is the start of the checker process.

## What the numbers say about the wish of 446 s

The wish of the hands-on test of #1432 took 446 s with 22 changes. The tool calls of the fixture take 1.6 s of the 1.8 s of the replay. The checks take 1.6 s of that. This is a lower bound from a fixture run: a warm checker, no package imports, a median check of 31 ms. The tools and the checks of the real game can take longer, so this run does not show how much of the 446 s they use. The bench case has no model, so it does not measure the turns between the tool calls.

The model time of a real wish comes from its time record (`.wishem/wish-times/<wish>.json`), not from this bench case. The bench case has no model.

## What the fixture is, and is not

- The fixture has the size of the game of #1382: 6 component types, 6 scripts of about 1,100 lines, and 6 views. It is not that game.
- The split of the 22 writes (14 script writes on 5 scripts and 8 view writes on 3 views), the 12 reads, and the order of the calls are assumptions of the plan. The text of #1432 gives only "5 scripts and 3 views (22 changes)".
- The checks run on a fast machine with a warm checker process. A slower machine, or a check of a script that imports a package, takes longer.
- The hand save changes one script of the fixture. A script with a heavier handler or more entities takes longer to reach `play`.
