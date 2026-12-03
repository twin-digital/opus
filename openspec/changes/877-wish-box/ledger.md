# Ledger

Sublead 1. Resume point. One line per step.

- start: head b60c7f67, plan fixed (R1-R12). No break-test (A1).
- T1 done: impl 0839648b, review, fix 77587490, M3 fixed by sublead. A5 breaks in .superpowers/t1-review.txt
- T2 done: impl e80e3fe5, review T2-M1 only, fixed by sublead. Surviving mutant (answer in wishKey) judged equivalent. A5 in .superpowers/t2-review.txt
- T3 implemented 59d62353 (not reviewed). STOP: design fault, dock max height (--dock-max-height 288px) too small for header + open undo check + 2-line prompt box (about 77 px left; check buttons clipped; narrow specimen clips prompt box). Lead decides: higher token, less padding, minLines 1, or dock scroll. Then review T3 and resume at T4. Details in .superpowers/t3-implementer.txt
- T3 done: impl 59d62353, A7 fix 0cf0793e, fix2 3705c449/2808c148, fix3 92d48f99, re-review 0 new. #970 merged (983b2c75), tests ok. T3-M1 deferred to Task 4. Next: Task 4.
