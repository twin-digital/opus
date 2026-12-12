# Ledger of 2101-lead-handover

- T1 done: drain-lib.mjs, drain start and drain cancel. Review and re-review clean after one fix.
- T2 done: handover mail (outgoing sender, handover kind). Review clean.
- T3 done: current sessions, drain status, drain end. Review clean.
- T8 done: sheet lock. One Important (evidence only) fixed, no code change, no re-review. Next: Tasks 4, 5, 6, 7, then 9. Task 7 must run the 5-run check of drain-guard.test.mjs with sheet.test.mjs (8.1).
- T4 done: dispatch rules of a drain in flow-hook.mjs. Review clean. Task 6 must switch the card path in flow-hook.mjs to DRAIN_CARD_FILE.
- T5 done: counts of the outgoing lead in dispatchCheck. Review clean.
- T6 done: drain card, Stop hook, resume text. Review clean.
- T7 done: drain-guard.mjs. One Important fixed, re-review clean. 5 runs of drain-guard and sheet tests all pass. Next: Task 9.
- T9 done: flow documents. One Important fixed (text only). T8 re-review clean. Plan fault: design.md test guide step 1 needs a full limits.json (caps, stops, pace).
- Flow review of PR 2111: I-1 fixed (`done` also from `emptySince`, set by `drain status`), I-2 fixed (hooks keep refusing the outgoing session of drain-done while its process lives), I-3 fixed (test sets WISHEM_PROJECTS_DIR). M-1 to M-6 left (logged).
