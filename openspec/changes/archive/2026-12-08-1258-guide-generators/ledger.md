# Ledger of 1258-guide-generators

Ruling: R1 The topic list of `call-tools.guide.test.ts` and of each other test that lists the topic names changes in Task 1.1, not in Task 2.1. The Task 1.3 command keeps `--filter ...@thrashplay/wishem-agent`.
Ruling: task1-R1 T1-I1 is a plan fault in design D4, fixed by the ruling: D4 and the `tsx` block use a stable `bytesUrl` from `useCallback` with the dependency `[wishem.bytesUrl]`, and D4 lists the import `useCallback` of `react`.
Ruling: task1-R2 Fix T1-I2, T1-M1, T1-M2, T1-M3, T1-M4, and T1-M6 in the same round. For T1-M5, add one line of clarification to the guide only; the glossary entries Generator and Prop map do not change.
Ruling: 974-R3 (finding I4 of the plan review of #974) Test guide step 5 adds a line `the script Generator set ... of <component of P> in the product` with no label text (#1588). Step 7 expects no new line `added the asset ... in the product`. The automated test checks these lines only by prefix.
Ruling: 1258-final-R1 The test checks the full push line, with its label, because #1625 fixed #1588.

## State

- Second sublead: merged `origin/main` (3c2b4397e).
- Task 1: done. Implemented 538fd9895, fixed 2fff0ed54, re-review approved with 2 Minor (T1-M7, T1-M8), given to the Task 2 implementer. Node.js 24: see the Node.js 24.23.0 line below.
- Task 2: done. Implemented a98a74308 (and 8a56a6630 for T1-M7, T1-M8), fixed 0c3fc7ffa, re-review approved.
- Task 3: done. Implemented ca6aa01db, fixed 29cca2eae, re-review approved. Steps 1 to 10 of the test guide gave their results. Step 5 also prints three `set` lines of the generator component that the guide does not list.
- Node.js 24.23.0 is installed (nvm). `start.generators.guide.test.ts` passed on it. No other test of this change ran on it.
- `main` has 4536d71d5 (#1624) and c795ff837 (#1625, the fix of #1588). The branch merged them in 339df625b.
- Final review: APPROVE, 0 Critical, 0 Important, 3 Minor. Rulings in rulings-final.txt.
- Final fix wave: `start.generators.guide.test.ts` and `topic-calls.test.ts` passed on Node.js 26.13.1 (16 tests). `render.mjs --check`: each file is current.
- Next: all tasks are done. The lead agent does the gate, the final review, and the archive.
