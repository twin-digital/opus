# Smooth motion: the tick time and the frame time

This report holds the measurements of `@thrashplay/wishem-bench` for the model of the full size, at the steps 50 ms, 33 ms, and 16 ms. The script `bench:report` writes this file. Do not edit it by hand.

## The computer and the versions

- Processor: AMD Ryzen 9 3950X 16-Core Processor
- Cores that the bench process can use: 24
- Node.js: v26.14.0
- Browser: Chromium 159.0.8154.6
- Date: 2026-12-09
- Commit: 63ee11740, 9cdefe286

The browser runs in a Docker container. The Docker host can be a different computer. The processor, the number of cores, and the load average describe the computer of the bench process. The report does not name the processor or the load of the computer that drew the frames when that is a different computer. The browser has no window and no GPU. A frame time in the browser of a player can be lower. The numbers depend on the computers and their load.

Each row holds the numbers of one run. For a case with more than one run, the row holds the run with the median 95th percentile (for a frame case, the median sum of the 95th percentiles of the tick commit and of the frame commit), and `Runs` gives the number of runs. `Load average` holds the values for 1, 5, and 15 minutes at the start of that run. Each time is in milliseconds.

## Tick time

The tick time is the time of one `time/advance` in a product construct.

| Step  | One client: median | p95  | Max  | No client: median | p95  | Max  | Link part (p95) | Samples | Load average     | Runs |
| ----- | ------------------ | ---- | ---- | ----------------- | ---- | ---- | --------------- | ------- | ---------------- | ---- |
| 50 ms | 0.90               | 1.07 | 1.36 | 0.78              | 0.87 | 1.09 | 0.20            | 1000    | 2.49, 2.91, 3.09 | 1    |
| 33 ms | 0.91               | 1.10 | 1.56 | 0.78              | 1.09 | 1.20 | 0.01            | 1000    | 2.45, 2.90, 3.09 | 1    |
| 16 ms | 0.93               | 1.12 | 1.38 | 0.77              | 0.87 | 1.23 | 0.24            | 1000    | 2.45, 2.90, 3.09 | 1    |

The link part of a tick is the 95th percentile with one link client minus the 95th percentile with no client. It is the difference of two separate constructs, measured one after the other, so it is not a stable number.

## Frame time

The tick commit is the time from the arrival of a tick to the end of the React commit that draws it. The frame commit is the time from the start of a frame callback of the renderer to the end of the React commit that it causes. The motion is the distance in logical pixels that the first mover moves between two frames.

- The arrival of a tick is the dispatch of the `message` event. The time that the main thread is busy before the dispatch is not in the sample.
- A sample of a commit ends at the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit.
- Only a valid tick has a tick commit sample. `Not valid` is the sum of all runs of the case.

| Step  | Page        | Tick commit: median | p95  | Max  | Frame commit: median | p95  | Max  | Motion: median | p95  | Max  | Samples | Not valid | Load average     | Runs |
| ----- | ----------- | ------------------- | ---- | ---- | -------------------- | ---- | ---- | -------------- | ---- | ---- | ------- | --------- | ---------------- | ---- |
| 50 ms | production  | 0.60                | 0.70 | 1.10 | 0.10                 | 0.20 | 1.30 | 1.65           | 2.24 | 2.36 | 1000    | 0         | 4.18, 2.89, 2.97 | 1    |
| 50 ms | development | 1.60                | 1.80 | 2.50 | 0.40                 | 0.60 | 1.90 | 1.65           | 2.25 | 2.43 | 1000    | 0         | 3.04, 3.05, 3.03 | 1    |
| 33 ms | production  | 0.50                | 0.70 | 0.90 | 0.10                 | 0.20 | 1.20 | 1.65           | 2.15 | 3.30 | 1000    | 0         | 4.09, 3.17, 3.07 | 1    |
| 33 ms | development | 1.50                | 1.90 | 2.70 | 0.40                 | 0.60 | 2.10 | 1.65           | 2.47 | 3.33 | 1000    | 0         | 2.27, 2.84, 2.96 | 1    |
| 16 ms | production  | 0.50                | 0.70 | 1.00 | 0.10                 | 0.20 | 0.60 | 1.62           | 2.80 | 3.56 | 1000    | 0         | 3.10, 3.05, 3.04 | 1    |
| 16 ms | development | 1.60                | 1.80 | 2.60 | 0.40                 | 0.60 | 1.40 | 1.58           | 2.94 | 3.57 | 1000    | 0         | 1.43, 2.54, 2.86 | 1    |

## Limits

The limit 1 uses the construct with one link client. The limit 2 is the sum of the 95th percentile of the tick commit and of the frame commit of the production page. The limit 3 is the larger 95th percentile of the motion of the production page and of the development page.

- Limit 1 (tick below 4 ms): pass (1.12 ms at 16 ms)
- Limit 2 (frame below 8 ms): pass (0.90 ms at 16 ms: tick commit 0.70 ms, frame commit 0.20 ms)
  - The development page (the stage): 2.50 ms at 33 ms (tick commit 1.90 ms, frame commit 0.60 ms). It decides no limit.
- Limit 3 (motion of 2 logical pixels or less): fail (2.94 logical pixels at 16 ms)

## Held work

- The batch write of a tick (#676): not needed (the limit 1 passes).
- The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).

## Run the bench again

The frame cases need Docker. Run these commands from the root of the repository:

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench
pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
```

When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, with `--out .results/run-2` and `--out .results/run-3`. The rule of 75 % to 125 % also applies to the motion. Delete the folder `.results` before a new measurement.
