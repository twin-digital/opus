# Ledger

Sublead 1. Resume point. One line per step.

- start: head b60c7f67, plan fixed (R1-R12). No break-test (A1).
- T1 done: impl 0839648b, review, fix 77587490, M3 fixed by sublead. A5 breaks in .superpowers/t1-review.txt
- T2 done: impl e80e3fe5, review T2-M1 only, fixed by sublead. Surviving mutant (answer in wishKey) judged equivalent. A5 in .superpowers/t2-review.txt
- T3 implemented 59d62353 (not reviewed). STOP: design fault, dock max height (--dock-max-height 288px) too small for header + open undo check + 2-line prompt box (about 77 px left; check buttons clipped; narrow specimen clips prompt box). Lead decides: higher token, less padding, minLines 1, or dock scroll. Then review T3 and resume at T4. Details in .superpowers/t3-implementer.txt
- T3 done: impl 59d62353, A7 fix 0cf0793e, fix2 3705c449/2808c148, fix3 92d48f99, re-review 0 new. #970 merged (983b2c75), tests ok. T3-M1 deferred to Task 4. Next: Task 4.
- T4 done: impl d4206c49/a27b8960/83fdc601, review T4-M1 only, fixed by sublead. T3-M1 closed (useNarrowDock, minLines 1 at 480 px). Lead note: spec scenario "A long conversation at 1280 by 720" (dock at most 360 px with 30-item check) has no browser test in Task 4 or 5; add to Task 5 guide spec. Breaks in .superpowers/t4-review.txt.
- T5 done: impl 6979d2ee/3f97d40c, fix dd7b2b8e, re-review 0 new. Long-conversation (30 items, 360 px) and tab order are in the guide spec. Next: Task 6.
- T6 done: impl 2087eddf, review T6-M1 fixed by sublead, T6-M2 deferred. Tasks 4-6 done. Next: final review by the lead.
