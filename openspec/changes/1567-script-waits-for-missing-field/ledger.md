# Ledger: 1567-script-waits-for-missing-field

Briefs and reports: `.superpowers/sdd/tasks/` (ignored). Reviews: `.superpowers/T<n>-review.txt`.

- Setup: `main` merged (893e9ac2b) and pushed. Preflight: no conflict between tasks found.
- Task 1: complete (commits 893e9ac2b..b71cc3abd, re-review clean).
  - Ruling: `onWait` was added to two `ScriptsPort` literals outside the file list (b2c376518), because the type check needs it. Cost if wrong: small.
  - Ruling: the code keeps the name `AttachScriptsOptions` (the design says `ScriptsPortOptions`). Cost if wrong: a rename.
  - For Task 2: pass the option `onWait` to the scripts port. The method `onWait` misses a wait of `update/start`.
- Task 2: in work, base is the ledger commit after Task 1.
