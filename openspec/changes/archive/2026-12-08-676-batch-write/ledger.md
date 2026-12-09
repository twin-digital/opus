# Ledger

Ruling: R1. A problem path that starts with `payload` gets the prefix `payload`, `writes`, the index of the write, `payload`.

Ruling: R2. N4 not applied (ruling R2).

## Tasks

- T1: complete (commits e46d9f329..5bd47540a; review 0 C, 0 I, 3 M, all fixed, re-review 0 findings).
- Ruling: an empty `writes` list does no check of the byte index — the scenario "An empty list" and D2 say that the part stays — one early return if wrong.
- T2: implemented, not reviewed (commit 9a9528a14; report .superpowers/T2-impl.txt). Boxes 2.1 to 2.3 stay unchecked.
- Stop (plan fault): D3 and the requirement of `wishem/update/update-subsystem` put each item of `writes` in one `write-fields` input, but `writes` can hold `add-asset` items (#1557), and `write-fields` refuses that type. Commit 9a9528a14 applies each `add-asset` as one input and batches the field writes between them. This needs a ruling.
- Open: `update/src/update.test.ts` "wraps a store with the ID product" fails (1 of 839). Its list of input types has no `product/write-fields` (Task 1). The task says no change of another test.
- Ruling: R1 (Task 2) — each `add-asset` item of `writes` is its own input, and each run of field writes between them is one `write-fields` input; D3 and the spec change to match 9a9528a14 — `write-fields` takes field writes only, and a later write can name the new asset.
- Ruling: R2 (Task 2) — add `'product/write-fields',` to the list in the test "wraps a store with the ID product" — the list follows from D2, and the line changes no behavior.
- T2: complete (commits 9a9528a14, 491457dd4, faed24436; review 0 C, 1 I, 2 M, all fixed, re-review 0 findings; update test 841 of 841). The stop and the open test above are closed by the rulings.
- T3: complete (commits a1c9c91c6, c0687f19b, 9c5d8ccc2; review 0 C, 0 I, 1 M, fixed, re-review 0 findings). The three limits of the measurement pass. All tasks are done.
- Ruling: R1 (final review) — `design.md` "Risks / Trade-offs" says that each path of the store that makes a part runs the check, and that the caller checks the part of `record.start` — the old sentence was not exact — text only.
- Ruling: R2 (final review) — the scenario and its test have the title "An add-asset write before field writes", with the same steps — the steps are add-asset, field, field — title only.
- Ruling: R3 (final review) — no change in #676 for the held-work line of `docs/milestones/smooth-motion-measurement.md`; a comment on PR #1595 records it — the plan of #1595 removes the line — the lead agent posted the comment.
- Ruling: R4 (final review) — `design.md` "Interfaces" says that `StoreWrite` is a `FieldWrite` or an `add-asset` write — the text agrees with `update/src/part.ts` — text only.
