# Smooth motion: the tick time and the frame time

This report holds the measurements of `@thrashplay/wishem-bench` for the model of the full size, at the steps 50 ms, 33 ms, and 16 ms. The script `bench:report` writes this file. Do not edit it by hand.

## The computer and the versions

- Processor: AMD Ryzen 9 3950X 16-Core Processor
- Cores that the bench process can use: 24
- Node.js: v26.13.1
- Browser: Chromium 159.0.8154.6
- Date: 2026-12-08
- Commit: a1c9c91c6

The browser runs in a Docker container. The Docker host can be a different computer. The processor, the number of cores, and the load average describe the computer of the bench process. The report does not name the processor or the load of the computer that drew the frames when that is a different computer. The browser has no window and no GPU. A frame time in the browser of a player can be lower. The numbers depend on the computers and their load.

Each row holds the numbers of one run. For a case with more than one run, the row holds the run with the median 95th percentile, and `Runs` gives the number of runs. `Load average` holds the values for 1, 5, and 15 minutes at the start of that run. Each time is in milliseconds.

## Tick time

The tick time is the time of one `time/advance` in a product construct.

| Step  | One client: median | p95  | Max  | No client: median | p95  | Max  | Link part (p95) | Samples | Load average        | Runs |
| ----- | ------------------ | ---- | ---- | ----------------- | ---- | ---- | --------------- | ------- | ------------------- | ---- |
| 50 ms | 0.90               | 1.37 | 1.91 | 0.77              | 1.11 | 1.32 | 0.26            | 1000    | 25.77, 18.69, 14.85 | 1    |
| 33 ms | 0.90               | 1.20 | 1.67 | 0.76              | 1.01 | 1.25 | 0.20            | 1000    | 24.43, 18.53, 14.82 | 1    |
| 16 ms | 1.01               | 1.58 | 2.71 | 0.78              | 1.28 | 2.24 | 0.31            | 1000    | 20.49, 17.95, 14.68 | 1    |

The link part of a tick is the 95th percentile with one link client minus the 95th percentile with no client. It is the difference of two separate constructs, measured one after the other, so it is not a stable number.

## Frame time

The frame time is the time from the arrival of a tick to the end of the React commit that draws it.

- The arrival of a tick is the dispatch of the `message` event. The time that the main thread is busy before the dispatch is not in the sample.
- The sample ends at the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit.
- Only a valid tick has a sample. `Not valid` is the sum of all runs of the case.

| Step  | Page        | Median | p95   | Max   | Samples | Not valid | Load average        | Runs |
| ----- | ----------- | ------ | ----- | ----- | ------- | --------- | ------------------- | ---- |
| 50 ms | production  | 0.90   | 1.40  | 4.00  | 1000    | 0         | 18.54, 17.62, 14.61 | 1    |
| 50 ms | development | 12.00  | 19.40 | 24.80 | 1000    | 0         | 21.32, 18.10, 14.99 | 1    |
| 33 ms | production  | 1.10   | 1.50  | 3.90  | 1000    | 0         | 21.04, 18.45, 15.30 | 1    |
| 33 ms | development | 7.40   | 19.70 | 26.30 | 1000    | 0         | 21.56, 18.96, 15.62 | 1    |
| 16 ms | production  | 0.80   | 1.30  | 4.80  | 1000    | 0         | 25.79, 20.34, 16.23 | 1    |
| 16 ms | development | 5.50   | 16.90 | 27.80 | 1000    | 0         | 21.03, 19.63, 16.10 | 1    |

## Limits

The limit 1 uses the construct with one link client. The limit 2 uses the production page.

- Limit 1 (tick below 4 ms): pass (1.58 ms at 16 ms)
- Limit 2 (frame below 8 ms): pass (1.50 ms at 33 ms)
  - The development page (the stage) is not below 8 ms at 50 ms (19.40 ms), 33 ms (19.70 ms), and 16 ms (16.90 ms), and the production page is.
- Limit 3 (motion of 2 logical pixels or less): pass (a sprite at 70 logical pixels each second moves 1.12 logical pixels in a tick of 16 ms)

## Held work

- The batch write of a tick (#676): not needed (the limit 1 passes).
- The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).
- The React renderer draws between two ticks: not needed (the limit 3 passes).

## Run the bench again

The frame cases need Docker. Run these commands from the root of the repository:

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench
pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
```

When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, with `--out .results/run-2` and `--out .results/run-3`. Delete the folder `.results` before a new measurement.
