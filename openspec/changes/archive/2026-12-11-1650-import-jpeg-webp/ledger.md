# Ledger

Plan of #1650. Base: `origin/main` at `96b9316de`.

## Decisions of the planner

- Ruling: the type `Image` of a new project keeps `image/*` (D6). Cost if wrong: one line of `new-project.ts` and one scenario of `wishem/distribution/project`.
- Ruling: criterion 1 "an entity that uses it shows the picture on the stage" uses a copy of the sample product, because a new project has no view and no type that uses an asset. The new-project part checks the thumbnail.
- Ruling: the button text `Import images`. Only the text changes.
- Ruling: `renderer-react` gets no test. It reads no media type; the stage test of Task 4 draws the JPEG through a React view.
- Ruling: one change with 5 tasks (design-record.md, "The outline").

## Open bugs on the same files

- #1691: the same bytes share one asset file. Not fixed by this change. The test guide uses `gold-2.jpg` for `x.png` because of it.
- #1689: the closed asset select cuts the short ID. Not fixed by this change. Step 3.2 selects the asset in that select.
- #1693: `asset-list.guide.spec.ts`, in the same tests folder and the same assets section. Not fixed by this change.

## Apply

Worktree `.claude/worktrees/1650-apply`, branch `1650-apply`, base `d044b712d`. Sublead run 1.

| Task | State                   | Commit      | Notes                   |
| ---- | ----------------------- | ----------- | ----------------------- |
| 1    | done, review 0 findings | see git log |                         |
| 2    |                         |             |                         |
| 3    |                         |             | UI run: not run: UI run |
| 4    |                         |             | UI run: not run: UI run |
| 5    |                         |             |                         |
