# Smooth motion: the tick time and the frame time

This report holds the measurements of `@thrashplay/wishem-bench` for the model of the full size, at the steps 50 ms, 33 ms, and 16 ms. The script `bench:report` writes this file. Do not edit it by hand.

## The computer and the versions

- Processor: AMD Ryzen 9 3950X 16-Core Processor
- Cores that the bench process can use: 24
- Node.js: v26.13.1
- Browser: Chromium 159.0.8154.6
- Date: 2026-12-08
- Commit: dd11bd2da

The browser runs in a Docker container. The Docker host can be a different computer. The processor, the number of cores, and the load average describe the computer of the bench process. The report does not name the processor or the load of the computer that drew the frames when that is a different computer. The browser has no window and no GPU. A frame time in the browser of a player can be lower. The numbers depend on the computers and their load.

Each row holds the numbers of one run. For a case with more than one run, the row holds the run with the median 95th percentile, and `Runs` gives the number of runs. `Load average` holds the values for 1, 5, and 15 minutes at the start of that run. Each time is in milliseconds.

## Tick time

The tick time is the time of one `time/advance` in a product construct.

| Step  | One client: median | p95   | Max   | No client: median | p95   | Max   | Link part (p95) | Samples | Load average     | Runs |
| ----- | ------------------ | ----- | ----- | ----------------- | ----- | ----- | --------------- | ------- | ---------------- | ---- |
| 50 ms | 10.07              | 10.38 | 21.77 | 9.87              | 10.27 | 21.74 | 0.11            | 1000    | 5.37, 4.42, 5.43 | 1    |
| 33 ms | 10.20              | 10.84 | 27.12 | 10.01             | 10.73 | 29.31 | 0.11            | 1000    | 4.03, 4.29, 5.29 | 1    |
| 16 ms | 10.39              | 10.91 | 27.19 | 9.98              | 10.29 | 24.21 | 0.63            | 1000    | 5.69, 4.65, 5.38 | 1    |

The link part of a tick is the 95th percentile with one link client minus the 95th percentile with no client. It is the difference of two separate constructs, measured one after the other, so it is not a stable number.

## Frame time

The frame time is the time from the arrival of a tick to the end of the React commit that draws it.

- The arrival of a tick is the dispatch of the `message` event. The time that the main thread is busy before the dispatch is not in the sample.
- The sample ends at the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit.
- Only a valid tick has a sample. `Not valid` is the sum of all runs of the case.

| Step  | Page        | Median | p95   | Max   | Samples | Not valid | Load average     | Runs |
| ----- | ----------- | ------ | ----- | ----- | ------- | --------- | ---------------- | ---- |
| 50 ms | production  | 0.70   | 1.00  | 1.80  | 1000    | 0         | 5.55, 4.55, 5.44 | 1    |
| 50 ms | development | 10.70  | 14.80 | 20.30 | 1000    | 0         | 8.12, 5.75, 5.70 | 1    |
| 33 ms | production  | 0.80   | 1.10  | 2.40  | 1000    | 0         | 5.79, 6.18, 5.90 | 1    |
| 33 ms | development | 5.35   | 15.20 | 20.40 | 1000    | 0         | 7.10, 5.89, 5.75 | 1    |
| 16 ms | production  | 0.80   | 1.10  | 1.90  | 1000    | 0         | 7.08, 5.36, 5.57 | 1    |
| 16 ms | development | 4.50   | 13.30 | 21.40 | 1000    | 0         | 8.89, 6.47, 5.95 | 1    |

## Limits

The limit 1 uses the construct with one link client. The limit 2 uses the production page.

- Limit 1 (tick below 4 ms): fail (10.91 ms at 16 ms)
- Limit 2 (frame below 8 ms): pass (1.10 ms at 16 ms)
  - The development page (the stage) is not below 8 ms at 50 ms (14.80 ms), 33 ms (15.20 ms), and 16 ms (13.30 ms), and the production page is.
- Limit 3 (motion of 2 logical pixels or less): fail (no step passes the limits 1 and 2)

## Held work

- The batch write of a tick (#676): needed (the limit 1 fails).
- The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).
- The React renderer draws between two ticks: needed (the limit 3 fails).

## Run the bench again

The frame cases need Docker. Run these commands from the root of the repository:

```sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench
pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
```

When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, with `--out .results/run-2` and `--out .results/run-3`. Delete the folder `.results` before a new measurement.
