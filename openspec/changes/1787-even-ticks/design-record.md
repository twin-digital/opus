# Design record

The alternatives of the decisions in design.md. No implementer needs this text.

## D1: One tick in each call, on a fixed schedule

Alternatives:

- Keep `setInterval` and send one tick in each call. Rejected: the calls drift slower than the step, and the count of ticks falls behind the real time.
- A timer at a fraction of the step (for example `stepMs / 4`) that sends a tick when it is due. Rejected: the time of a tick moves by up to one interval, and the timer makes more calls.
- A delay of 0 when the clock is behind. Rejected: it gives the same burst at the page.

## D2: The timer starts again at each call

Alternative: a one-shot timer interface (`schedule(callback, delayMs)`). Rejected: it changes 12 test files in 2 other packages, for the same behavior.
