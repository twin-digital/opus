# Design

## Context

See proposal.md, "Why". The image pipeline of milestone 60 is merged. A stage type of Wishem is a definition in `builtInDefinitions` (`src/definitions.ts`, IDs in `src/ids.ts`), a script made with `stage()` of `@thrashplay/wishem-scripts`, and a sidecar in `stages/`. A stage script imports only relative helper files of `stages/` (for example `Generate.ts` imports `generate-requests.ts`). A stage can drop an input picture with a reason (`dropped`), work on each picture alone (`each`), and read named pictures of a reference setting (`stage.references`). A stage whose script declares no secret runs when it is out of date. `loadGeneratePrice()` of `./node` shows how a Node.js process loads a helper file of `stages/` with the version hook.

The workbench model of the repository holds one definition file for each type of Wishem (`nodejs/wishem/workbench/model/definitions/`). A test of the package fails when a file is not equal to `builtInDefinitions`.

## Goals / Non-Goals

Goals: the checks of the image trial as functions and as stage types of Wishem; one source of the check code for the stages and for the submit step (#2508).

Non-goals: a view of a stage type (the panel shows the settings, `problem`, and the pictures; `readPipeline` of the agent gives the notes and `result`); a "made in Wishem" check (it reads the project, so it is in #2508); a palette as a Wishem feature (milestone 61).

## Decisions

### D1: One helper file for all checks

`stages/image-checks.ts` holds the eight check functions and their types. It imports nothing. The stage scripts import it. `loadChecks()` of `src/node.ts` loads it the same way as `loadGeneratePrice()`. The test "The same functions in a stage and in Node.js" holds this.

Alternative: the checks in `src/` and a copy in `stages/`. Rejected: two copies can differ.

### D2: The rules of the measures

- A colour is the RGB value of a pixel with the alpha 255. A pixel with the alpha 0 has no colour. The `alpha` check is the only check that reads a pixel with a different alpha; each other check counts such a pixel as opaque (its RGB is its colour), so that a failed `alpha` check does not hide a different fault.
- Percent values have two decimals (`Math.round(x * 100) / 100`) in `measures` and in each reason. A limit compares the unrounded value.
- `body` uses 8-connectivity with an explicit stack, not recursion (a picture can have 1024 x 1024 pixels).
- `pair` counts a pixel as different when one of R, G, B, A differs.
- `series` reports the first fault in this order: size, a new pixel of picture 2, a new pixel of picture 3, the keep of picture 2, the keep of picture 3. The reason names the picture by its name.

### D3: The picture check stage types

Each of the five types has `each: true`, `action: "Check"`, `state: ["result"]`, and no `secrets`. The script decodes each input picture with `png.decode`, runs its check, and gives `{ pictures, dropped }`. A passed picture keeps its hash (the `image` of a `MadePicture` can be the hash of an input picture) and gets the note `check` with the value `pass`. A dropped picture has the reason of the verdict. With `each: true`, a run with `add` checks only the new pictures; `result` then counts the pictures of the whole output.

Settings (all `number` unless named): `Size check` `width`, `height`; `Alpha check` `opaque` (`boolean`); `Palette check` `colours`; `Margin check` `margin`, `min`, `max`; `Body check` `share`. An empty setting uses the default of the requirement "The picture checks"; `Size check` has no default.

Decision for the owner (questions.md, Q6): `pair` asks for equal colour sets. The plan uses this reading of "the same palette".

### D4: The set check stage types

Each of the three types has `references: ["set"]`, `action: "Check"`, `state: ["result"]`, and no `secrets`. The script reads `settings.set` (the named items, each with `notes.name`), decodes each with `bytes.get` and `png.decode`, runs its check, and gives its `input` as `pictures` (each by its hash). It writes `result` and, on a fail, `problem`. A reference that follows a pipeline puts the stage out of date when that pipeline gets a new result (existing reconciler rule), so a set check runs again by itself.

The designer can put a set check in any pipeline, for example in a pipeline of a sheet asset. The set check does not change the picture of that pipeline.

## Interfaces

Owner: `@thrashplay/wishem-image-pipeline`.

```ts
// stages/image-checks.ts
export interface Rgba {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array
}
export interface Verdict {
  readonly pass: boolean
  readonly reason: string
  readonly measures: Readonly<Record<string, number>>
}
export interface NamedPicture {
  readonly name: string
  readonly picture: Rgba
}
export interface Checks {
  size(p: Rgba, s: { width: number; height: number }): Verdict
  alpha(p: Rgba, s?: { opaque?: boolean }): Verdict
  palette(p: Rgba, s?: { colours?: number }): Verdict
  margin(p: Rgba, s?: { margin?: number; min?: number; max?: number }): Verdict
  body(p: Rgba, s?: { share?: number }): Verdict
  setPalette(set: readonly NamedPicture[], s?: { colours?: number }): Verdict
  pair(set: readonly NamedPicture[], s?: { differ?: number }): Verdict
  series(
    set: readonly NamedPicture[],
    s?: { keep2Min?: number; keep2Max?: number; keep3Min?: number; keep3Max?: number },
  ): Verdict
  /** The opaque RGB colours of a picture as `#rrggbb`, sorted. */
  coloursOf(p: Rgba): readonly string[]
}
export const checks: Checks

// src/node.ts
export const loadChecks: () => Promise<Checks>
// src/ids.ts: one TYPE and one FIELDS constant for each of the eight types
```

## Examples

`readPipeline` of the agent after a filter run (after the change):

```
Size check (current) result "1 of 4 pictures pass."
  Generate 1.2  check=pass
  dropped: Generate 1.1 "The picture is 48 x 48 pixels, not 64 x 64."
```

## Failure Modes

No network and no multi-step write. A picture that `png.decode` refuses is dropped (picture checks) or fails the run (set checks, `The picture <name> is not a PNG file.`). A run is idempotent: the same input and settings give the same output.

## Package Impact

| Package                             | Published | Bump  | Why                                                |
| ----------------------------------- | --------- | ----- | -------------------------------------------------- |
| `@thrashplay/wishem-image-pipeline` | private   | minor | Eight stage types, `loadChecks`.                   |
| `@thrashplay/wishem-agent`          | private   | patch | Guide topic `image-pipeline`.                      |
| `@thrashplay/wishem-workbench`      | private   | patch | Eight new definition files of the workbench model. |

Each package that depends on `image-pipeline` and has a changed behavior is named by `pnpm exec changeset` at the gate.

## Rules of the tests

- Each check gets synthetic pictures that the test builds in code, so the expected measure is exact.
- The stage tests use the stage test helpers of the package (`src/test/`), as the tests of `Asset` and `File` do.
- No test calls a network.

## The test guide

The results are the results after the change.

1. `pnpm --filter @thrashplay/wishem-image-pipeline test` passes, with the new files `image-checks.test.ts` and `check-stages.test.ts`.
2. Make a new project and start its workbench (`wishem new <dir>`, `wishem workbench <dir>`). Add an image asset with the source file and a PNG of 48 x 48 pixels. Add the stage `Size check` with 64 and 64. Result: the stage output is empty, and `readPipeline` gives the dropped picture with `The picture is 48 x 48 pixels, not 64 x 64.` Set the size to 48 and 48. Result: the stage runs with no click, and `result` is `1 of 1 pictures pass.`
3. Stop and start the workbench. Result: the check is current and does not run again.
4. Add a second image asset `b`. In a pipeline, add a `Pair check` with `set` = the two assets. Result: `result` is `fail: ...` with a reason. Change the picture of `b` by a new file. Result: the pair check runs again by itself.

Step 1 is automated. Steps 2 to 4 are also in `check-stages.test.ts` with a hub in the test process.

## Risks / Trade-offs

- [The defaults equal the numbers of image trial 1] → They are public numbers of the brief. The submit step reads its own numbers from the run configuration.
- [A set check in a pipeline gives an output that is its input] → A designer can put it last in a sheet pipeline; the guide says so.

## Migration Plan

None. A start adds the new definitions to an existing project.
