# Ledger

Change of #1689 (with #1749). Branch `1689-apply`, pull request #2171.

## Final review

- The final review found 1 Important finding (I-1: step 4 of the test guide had no observed result) and 5 Minor findings (M1 to M5).
- Fixed: I-1 (the import spec reads each option text of the native select and checks the focus after Escape; step 4 is `pass`), M1 (words of the delta spec), M5 (the README of the asset select).
- In the minor log, not fixed: M2 (no test of the select of 100 pixels), M3 (no check that a short label is not cut), M4 (the mouse calls of the drag have no own limit).
- The baselines `components-product-light.png` and `components-product-dark.png` come from the CI run 48982134144. Each image shows `Portrait of the old kin...`, `A_5F0E1D2C`, and the arrow.
- The gate `review-gate.mjs` passed for the head of the change after the archive.
