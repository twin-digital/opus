# SDD ledger — plan: openspec/changes/2333-image-asset-view/tasks.md

Branch flow/2333-apply, stacked on 2332-apply (6bc144be2). Local commits only (GitHub credentials stalled).

## Pre-flight

- The plan fits the code of the branch, with two differences.
- Ruling: Task 1 also changes `workbench-app/scripts/start.ts` (the wiring of `importPlugin`) — the list of files does not name it, and the route cannot reach each byte storage without it — small rework if wrong.
- Ruling: the request with `store=workbench` also needs `name` — the spec says that each check of the route applies; the example of design.md omits `name` — Task 4 changes the view if wrong.

## Tasks

Task 1: complete (commits 6bc144be2..f2abcd63f, review approved; T1-I1 escalated)

- `copyBytes` of the page host rejects with `The page cannot copy bytes.`. No plan of this change copies bytes.
- The package tests ran in 4 shards. One unsharded run ended with exit code 124.
- For Task 4: the `File` view sends `name` with `store=workbench`. `paidSend` throws synchronously.
- Not pushed: the GitHub credentials are stalled.

## Stop

T1-I1 (design choice): `navigator.userActivation.isActive` is true for some seconds after any click. A view that sends in an effect after the click that shows it can start a run that costs money. The correction changes design D10, an owner decision. It needs a ruling before Task 4 connects `paidSend`. Tasks 2 and 3 do not use `paidSend`.

Next: Task 2.
