# Design record

## D1: The construct of the bench

Rejected: a product build made by `wishem build` and run with `node run.mjs`. It adds a second process and a build to each case, and a tick in it cannot be measured with no change of `product-build`.

## D3: The measurement of a frame

Rejected: the `Profiler` of React: its `commitTime` is the start of the commit, and a production build needs the profiling build of React. Rejected: a layout effect in a view: a view is a pure function of its props.
