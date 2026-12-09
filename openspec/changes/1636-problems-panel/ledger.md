# Ledger

Plan of #1636.

## Decisions of the planner

- Ruling: the list is a part of the workbench hub (D1), and the problem list writes it again after each rewind (D3). Cost if wrong: a change of the transport in `core` and on the page.
- Ruling: one change for the process part and the panel (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the asset files and the byte files are not a source in this change (D11). The finisher creates the follow-up issue of "Follow-up".
- Ruling: R9 of the plan review of #1637: `wishem workbench` is in `@thrashplay/wishem`, not in `@thrashplay/wishem-command`. design.md "Package Impact", proposal.md "Impact", and task 4.5 name `@thrashplay/wishem`. No change of design, specification, or scope.
- Ruling: R4 of the plan review of #1638: the dependents of `@thrashplay/wishem-workbench-app` are `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` (all private). `@thrashplay/wishem-command` is not a dependent. This ruling replaces the Do of the M7 ruling (R9) of the plan review of #1636. design.md "Package Impact" and task 4.5 name the three packages. No change of design, specification, or scope.
- Ruling: R9 of the follow-up rulings of the plan review of #1638: proposal.md "Impact" names `@thrashplay/wishem-three-renderers` and `@thrashplay/wishem-docs-check`. Text only; no change of design or scope.
