# Design record

No implementer needs this file. The plan review and the final review read it.

## Item 2 of #941 on `main`

Item 2 (a refused `update/reload` replaces a good last load) is fixed on `main` by #1070, the fix of #1061. The scripts port (`update/src/scripts-port.ts`) keeps the accepted load (`accepted`) apart from the last load (`loaded`). After a rewind, it sends the accepted load first.

- `update/src/scripts-port.refused-load.test.ts` passes on `main` at b3266374 (5 tests).
- With `restore` changed to send only `loaded`, 4 of these 5 tests fail.
- The retry of a refused load after a rewind is specified: requirement "The scripts port sends the current code after a rewind" of `wishem/update/update-subsystem`, scenario "A rewind that removes the cause of a refused reload".

The pull request closes #941 and names #1070 and that test file.

## Other work on the same files

- #1304 (`Bug`): a flaky test in `host-rewind-code.test.ts`. That file is in the same folder. This change does not change it, and does not fix #1304.
- No open OpenSpec change is on `main`. #961 does not change `proxy.ts` or `host-rewind.test.ts`.
- Open pull request #1393 (`mergeable_state` `dirty`) changes `proxy.ts`, `proxy.test.ts`, `host-rewind.test.ts`, `host-down.test.ts`, and `attach-test-support.ts` (multi-line doc comments). It also adds the lint rules `multiline-doc-comment`, `one-line-comment`, `no-fixed-wait`, and `limits-fit-timeout` to `construct-manager`. The branch that merges second rebases and resolves.

## Alternatives to D1

Rejected: give the fault part for the failed replay call, and keep the answer of the first run. The state at the target then depends on whether the process failed during the replay, and R3 needs the same result for the same inputs. Also, the kept answer of the next replayed input replaces that fault part, so the fault shows only when the failed input is the target.

Rejected: keep only the first answer of each input (`keep` never replaces). It changes the path of a good replay, which has no fault.
