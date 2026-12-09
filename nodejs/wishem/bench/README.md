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

The rooms hold 6,570 tiles. The first room has 40 × 20 tiles and is the only room with `shown` `true`. The first mover is the hero, and the other 8 are creatures. The fields `x` and `y` of `Mover` have `smooth: true`, so a renderer draws them between two ticks. No other field has the key `smooth`.

`oneMoverModel()` gives the same model with only the first mover active.

`moverScript()` gives the loaded script `Mover`. At each `time/advance`, it sets `x` and `y` of each active mover. The position is a function of `now`, `speed`, `phaseX`, and `phaseY`, in a room of 640 × 320 logical pixels. With `moverScript({ frame: true })`, it also sets `frame` (from 0 to 3). The field `frame` jumps at each tick. The handler `ping` writes no prop.

`fullSizeIds` holds the IDs of the component types (`types`), of the fields (`fields`), and of the 9 mover components (`movers`).

## The bench

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 16
```

The script `bench` measures the tick commit, the frame commit, and the motion, opens no window, and writes one result file for each case. With no option, it runs 9 cases: the tick time at the steps 50, 33, and 16 ms, and then the frame case (frame commit and motion) at each step in the two modes. The frame cases need Docker.

| Option      | Value                                                       | Default    |
| ----------- | ----------------------------------------------------------- | ---------- |
| `--kind`    | `tick` or `frame`                                           | each kind  |
| `--step`    | `50`, `33`, or `16`                                         | each step  |
| `--mode`    | `production` or `development`. It selects frame cases only. | each mode  |
| `--out`     | The folder of the result files                              | `.results` |
| `--ticks`   | The number of measured ticks                                | 1,000      |
| `--discard` | The number of ticks before the measured ones                | 100        |

A relative `--out` starts at the folder of the package. An option or a value that is not known gives exit code 2.

### The tick case

The tick time is the time from the send of one `time/advance` to its result. The case starts the product construct of `@thrashplay/wishem-construct-manager` in the process of the bench (`startBenchConstruct`, `src/construct.ts`), with the model of the full size, the script `Mover`, and a stopped clock. It measures two constructs, one after the other: one with one client of the link, then one with no client. The client reads the message of each tick before the next tick starts.

For each construct, the script prints the median, the 95th percentile, and the maximum (`stats`). The 95th percentile is the sample at the position `ceil(0.95 × n)` of the sorted samples.

### The frame case

```sh
pnpm --filter @thrashplay/wishem-bench bench --kind frame --step 50 --mode production
```

The frame case measures three things. It does not hold the style, the layout, and the paint of the browser after a commit.

- The tick commit: the time from the dispatch of the `message` event of a tick to the end of the React commit that draws that tick.
- The frame commit: the time from the start of a frame callback of the renderer to the end of the React commit that it causes.
- The motion: the distance in logical pixels between the drawn positions (`data-x` and `data-y`) of the first mover at two frames of the page in a sequence.

The frame case starts the construct with `moverScript({ frame: true })`. Each of the three measures keeps the entries from the arrival of the first measured tick to the arrival of the last measured tick.

The case (`runFrameCase`, `src/frame-case.ts`) runs the construct and the page server in the process of the bench, and draws the page in the pinned browser of `@thrashplay/wishem-browser-server`. The browser runs on the Docker host, which can be a different computer, and has no GPU. The page (`index.html`, `src/page/`) draws the 800 tiles of the shown room and the 9 movers with the views in `src/views/`. The clock of the construct starts after the page draws them.

| Mode          | The page                                     |
| ------------- | -------------------------------------------- |
| `production`  | A build of Vite, served with `preview`       |
| `development` | The development server of Vite, as the stage |

The page checks that each commit draws its tick: the commit changes `data-frame` of the first mover to the `frame` of that tick. A tick with no commit of its own, or with a commit that fails the check, is not valid and has no sample. A tick of the construct that does not reach the page, between the first and the last measured tick, is also not valid.

The line of a frame case gives the median, the 95th percentile, and the maximum of the tick commit, of the frame commit, and of the motion. It also gives two causes: `lost` (the ticks that did not reach the page) and `drawn before the probe` (the changes of `data-frame` in a commit that the probe did not see, in the whole run).

The start of a case (the construct, the page server, the browser, and the page) has a limit of 60 seconds. Each later wait and each close has its own limit. A close that fails does not stop the other closes.

Without `WISHEM_BROWSER_WS_ENDPOINT`, the script `bench` starts the browser server (`scripts/browser-server.ts`) and runs the frame cases under it.

```sh
pnpm --filter @thrashplay/wishem-bench test:ui
```

The script `test:ui` runs a short frame case in each mode. It checks that the frame commits and the motion have samples, and that the first mover took more distinct `x` values than the number of measured ticks. Build the package first.

### The result file

The name is `<kind>-<mode>-<step>.json`, for example `tick-node-50.json`. The type is `ResultFile` (`src/results.ts`). The file holds:

- `counts`: the entities, the tiles, and the moved components
- `samples`: the milliseconds. For a tick case, `main` is the tick time of the construct with one link client, and `second` is the tick time of the construct with no client. For a frame case, `main` holds the tick commit of each valid tick, and `second` holds the frame commits.
- `motion`: the logical pixels between two frames. It is empty for a tick case.
- `notValid`: the number of measured ticks that are not valid. It is 0 for a tick case.
- `environment`: the processor, the number of cores that the bench can use, and the version of Node.js, each of the computer that runs the bench. A frame case also gives the version of the browser.
- `loadAverage`: `os.loadavg()` at the start of the case
- `commit` and `date`

The numbers depend on the computer and its load.

### The report

```sh
pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
```

The script `bench:report` reads the 9 result files of `--in` and writes the Markdown file of `--out`. The two options are necessary. A relative path starts at the folder of the package. The report holds the computer and the versions, a table of the tick time, a table of the frame time (the tick commit, the frame commit, and the motion of each page), three limit lines, and two lines of the held work (`src/report.ts`). The current report is [smooth-motion-measurement.md](../docs/milestones/smooth-motion-measurement.md).

| Limit     | It passes when                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1, tick   | The 95th percentile with one link client is below 4 ms at each step                                                                   |
| 2, frame  | The 95th percentile of the tick commit plus the 95th percentile of the frame commit of the production page is below 8 ms at each step |
| 3, motion | The larger 95th percentile of the motion of the production page and of the development page is 2 logical pixels or less at each step  |

The line of the limit 2 gives the worst step with its two parts. A sub-line gives the same values for the development page (the stage). The sub-line decides no limit. The limit 3 does not depend on the limits 1 and 2.

A tick of a production case that is not valid gives the limit 2 `not valid` in place of `pass`. A case of either page with no motion sample gives the limit 3 `not decided (no motion at <step> ms)`. Each of these two results gives exit code 1.

A case can have more runs. Put each one in a folder `run-<n>` of the folder of the results, for example with `--out .results/run-2`. The report keeps the run with the median value of the limit 2 (the 95th percentile of the tick time for a tick case) and gives the number of runs. Run a case two more times when a value is from 75 % to 125 % of its limit, also for the motion.

| Exit code | Meaning                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------- |
| 0         | The report is written                                                                                 |
| 1         | A case is missing and no report is written, or the report is written with a limit that is not decided |
| 2         | An option is wrong or missing                                                                         |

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
