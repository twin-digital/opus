# Ledger

Plan of #1650. Base: `origin/main` at `96b9316de`.

## Decisions of the planner

- Ruling: the type `Image` of a new project keeps `image/*` (D6). Cost if wrong: one line of `new-project.ts` and one scenario of `wishem/distribution/project`.
- Ruling: criterion 1 "an entity that uses it shows the picture on the stage" uses a copy of the sample product, because a new project has no view and no type that uses an asset. The new-project part checks the thumbnail.
- Ruling: the button text `Import images`. Only the text changes.
- Ruling: `renderer-react` gets no test. It reads no media type; the stage test of Task 4 draws the JPEG through a React view.
- Ruling: one change with 5 tasks (design-record.md, "The outline").
