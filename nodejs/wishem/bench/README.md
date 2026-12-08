# @thrashplay/wishem-bench

The model of the full size of Wishem, and the measurements that use it. The package is private and is not part of the release. The root entry uses no Node.js API.

## The model of the full size

```ts
import { fullSizeIds, fullSizeModel, moverScript, oneMoverModel } from '@thrashplay/wishem-bench'

const store = createStore({ model: fullSizeModel() })
const subsystems = [createTime(), ...createUpdate({ store, scripts: [moverScript()] })]
```

`fullSizeModel()` gives a new model with the same content and the same IDs at each call. It has 95 entities with one component each, in this order:

| Components | Type    | Fields                                                               |
| ---------- | ------- | -------------------------------------------------------------------- |
| 19         | `Room`  | `name`, `tiles`, `shown`                                             |
| 9          | `Mover` | `name`, `x`, `y`, `speed`, `active`, `frame`, `phaseX`, and `phaseY` |
| 67         | `Thing` | `name`, `text`, `x`, `y`                                             |

The rooms hold 6,570 tiles. The first room has 40 × 20 tiles and is the only room with `shown` `true`. The first mover is the hero, and the other 8 are creatures.

`oneMoverModel()` gives the same model with only the first mover active.

`moverScript()` gives the loaded script `Mover`. At each `time/advance`, it sets `x` and `y` of each active mover. The position is a function of `now`, `speed`, `phaseX`, and `phaseY`, in a room of 640 × 320 logical pixels. With `moverScript({ frame: true })`, it also sets `frame` (from 0 to 3). The handler `ping` writes no prop.

`fullSizeIds` holds the IDs of the component types (`types`), of the fields (`fields`), and of the 9 mover components (`movers`).

## The bench

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 16
```

The script `bench` measures the tick time, opens no window, and writes one result file for each case. With no option, it runs the cases of the steps 50, 33, and 16 ms.

| Option      | Value                                        | Default    |
| ----------- | -------------------------------------------- | ---------- |
| `--kind`    | `tick`                                       | `tick`     |
| `--step`    | `50`, `33`, or `16`                          | each step  |
| `--out`     | The folder of the result files               | `.results` |
| `--ticks`   | The number of measured ticks                 | 1,000      |
| `--discard` | The number of ticks before the measured ones | 100        |

A relative `--out` starts at the folder of the package. An option or a value that is not known gives exit code 2.

### The tick case

The tick time is the time from the send of one `time/advance` to its result. The case starts the product construct of `@thrashplay/wishem-construct-manager` in the process of the bench (`startBenchConstruct`, `src/construct.ts`), with the model of the full size, the script `Mover`, and a stopped clock. It measures two constructs, one after the other: one with one client of the link, then one with no client. The client reads the message of each tick before the next tick starts.

For each construct, the script prints the median, the 95th percentile, and the maximum (`stats`). The 95th percentile is the sample at the position `ceil(0.95 × n)` of the sorted samples.

### The result file

The name is `<kind>-<mode>-<step>.json`, for example `tick-node-50.json`. The type is `ResultFile` (`src/results.ts`). The file holds:

- `counts`: the entities, the tiles, and the moved components
- `samples`: the milliseconds of each measured tick. For a tick case, `main` is the construct with one link client, and `second` is the construct with no client.
- `notValid`: 0 for a tick case
- `environment`: the processor, the number of cores that the bench can use, and the version of Node.js
- `loadAverage`: `os.loadavg()` at the start of the case
- `commit` and `date`

The numbers depend on the computer and its load.

## The size of a link message

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench link-size
```

The script prints the largest `applied` message of a tick for each of the 6 cases. It ends with exit code 1 when a case is not below its limit. Each case measures 101 ticks after `update/start`, and one tick after an `update/send` with the name `ping`.

### Results

Version 1 of the link, which sends each changed part whole (commit `a4727105`, 2026-12-07):

| Message                                            | Version 1                                               |
| -------------------------------------------------- | ------------------------------------------------------- |
| `welcome`                                          | 51.6 KB                                                 |
| A tick that moves 9 movers (18 fields), step 50 ms | 54.7 KB (`store` 47.5 KB, `update` 7.0 KB, `time` 40 B) |
| The same, step 16 ms                               | 55.2 KB                                                 |
| A tick that changes 3 fields of one mover          | 52.2 KB                                                 |

Version 2 of the link, in bytes of UTF-8 (2026-12-08):

| Case                | Median tick | First tick | Tick after `update/send` | Largest | Limit |
| ------------------- | ----------- | ---------- | ------------------------ | ------- | ----- |
| Nine movers, 50 ms  | 2,459       | 4,772      | 4,702                    | 4,772   | 8,000 |
| Nine movers, 33 ms  | 2,498       | 4,808      | 4,810                    | 4,810   | 8,000 |
| Nine movers, 16 ms  | 2,499       | 4,808      | 4,812                    | 4,812   | 8,000 |
| Three fields, 50 ms | 551         | 940        | 940                      | 940     | 1,000 |
| Three fields, 33 ms | 560         | 944        | 952                      | 952     | 1,000 |
| Three fields, 16 ms | 557         | 944        | 952                      | 952     | 1,000 |

The first tick and the tick after `update/send` are the largest, because the list `writes` of the part `update` is new and the message holds each write whole.
