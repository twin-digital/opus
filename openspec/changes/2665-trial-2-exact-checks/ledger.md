# Ledger

- T1 done: four checks in image-pipeline, review 0 C/I, 2 M deferred (T1-review.txt).
- T2 done: gates of trial 2 in the final check, review 0 C/I, 1 M deferred (T2-review.txt). Out of scope: judge-core names the 27th image with a bad char.
- T3 done: line of a failed set gate, review 0 C/I, 2 M deferred (T3-review.txt).
- T4 written: T4-I1 (Important) fixed (ruling R1). The good high value of frames.differMax is 20.31 and gives proposed 20.4; the test fails with Math.round. Changeset 2665-04 added.
- Final review: I-1 fixed (ruling R1): the checks body, series, frames, and seams compare the two-decimal measure with the limit; growthSteps rounds down. M-1 fixed (ruling R3). I-2 goes to #2667 (ruling R2).
