# Ledger

Apply of #1904. Branch `1904-apply`. Sublead: sonnet.

## Rules

- Heavy commands only through `heavy.mjs`. Vitest workers 4. One heavy command at a time.
- No UI test: each UI test is "not run: UI run" (the gate runner runs them).

## Tasks

- [x] Task 1: done, review 0C 0I 2M (deferred), commit 88a9f835c
- [x] Task 2: done, review 0 findings
- [x] Task 3: done, review 0 findings
- [x] Task 4: done, review 0C 0I 1M (deferred)

## Log

- UI tests: run by the gate runner with check-change.mjs run --ui, receipt 72216862-36768c327e3d.json: pass.
- Draft pull request: #1960.
