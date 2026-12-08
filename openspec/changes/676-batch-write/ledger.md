# Ledger

Ruling: R1. A problem path that starts with `payload` gets the prefix `payload`, `writes`, the index of the write, `payload`.

Ruling: R2. N4 not applied (ruling R2).

## Tasks

- T1: complete (commits e46d9f329..5bd47540a; review 0 C, 0 I, 3 M, all fixed, re-review 0 findings).
- Ruling: an empty `writes` list does no check of the byte index — the scenario "An empty list" and D2 say that the part stays — one early return if wrong.
