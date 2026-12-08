---
issue: https://github.com/twin-digital/opus/issues/1441
milestone: https://github.com/twin-digital/opus/milestone/37
---

# Proposal

## Why

The time of a tick and the frame time of a large room are not known. `docs/concepts.md` says that the cost of a tick is not measured. The milestone `[WSH] Smooth motion` (#1440) holds three items of work until these two numbers are known: the batch write of a tick (#676), the draw between two ticks, and a PixiJS stage (#832, #945).

## What Changes

- The private package `@thrashplay/wishem-bench` (made by #1447) gets a bench of the tick time and of the frame time, for the model of the full size, at the steps 50 ms, 33 ms, and 16 ms.
- The tick bench measures a product construct in a Node.js process. The frame bench measures a React page in the pinned browser of `browser-server`.
- The package gets a React view of the shown room (800 tiles) and a React view of a mover.
- A report in `docs/milestones/` holds the numbers, a pass or a fail for each of the three limits of the issue, and one line for each held item of work: `needed` or `not needed`.
- `docs/concepts.md` names the report in the place where it says that the cost of a tick is not measured.
- This change changes no source file of another package. It creates no issue and no milestone.

## Capabilities

### New Capabilities

- `wishem/bench/tick-frame-bench`: the bench of the tick time and the frame time, its limits, and its report.

### Modified Capabilities

None.

## Impact

- `bench`: new source files, scripts, views, a page, new dependencies (`construct-manager`, `renderer-react`, `browser-server`, React, Vite, Playwright), and the package dependency view of the architecture document.
- `docs/milestones/smooth-motion-measurement.md` (new) and `docs/concepts.md`.
- The owner decides each held item of work from the report. The lead agent creates the Review issue for it.
