# Design

## Context

- The model, the actions, and `readPipeline` are in `2332-image-pipeline-core`. This change reads a pipeline with `readPipeline` and changes it only with the plans of the actions.
- The tab `Game` holds the product panel: the entity list, the assets section, and the inspector. The inspector of an asset shows the header (`AssetHeader`: the picture at 128 pixels, `Media type`, `Size`, `Uses`), the enlarged picture (`PixelView`), the check box `Asset enabled`, and one group for each component.
- The page draws a view of the workbench with the React renderer and gives it `ViewTools`. The views that come with Wishem are collected by `workbench-app/src/views.ts`. An entity with a view of a built-in type draws in the app bar line, and each other entity with a view is a tool with a tab.
- The toolkit has `Button`, `Menu`, `Field`, `TextInput`, `Checkbox`, `Badge`, `Callout`, `Spinner`, `TaskStatus`, `Thumbnail`, `ZeroState`, and `Panel`. The lists of the page show their last 8 items with `Show all <count>` (`list-limit.ts`).
- The page has both models, the part `tasks`, and the part `code` with the text of each sidecar.

## Goals / Non-Goals

**Goals:**

- A designer does actions 1 to 4 and 13 to 16 of #2330 in the page.
- The page sends the same inputs as the agent tools: each control runs a plan of an action.
- A stage type of a wish shows in the asset view with no code of the page for it.

**Non-Goals:**

- The view of `Generate` and the action `Generate image...` (`2335`).
- The earlier states, the removal of a result, the garbage collect, the totals (`2335`, `2336`).
- A drag of a stage. A step moves with two buttons.

## Decisions

### D1. The asset view is in the inspector (option A)

The asset view is a section of the inspector of the asset, below the header and the enlarged picture, and above the check box `Asset enabled`. See "UI" for the options.

### D2. The page reads the pipeline with one hook

`usePipeline(asset)` gives `readPipeline` of the state of the page: the two models, the part `tasks`, and the stage types. The stage types come from the sidecars of the part `code` of the workbench and from the sidecars of the package. The hook computes again only when one of these values changes.

### D3. Each control runs a plan

A control calls an action of `@thrashplay/wishem-image-pipeline` and gives the plan to `runPlan`. The `PipelineHost` of the page sends inputs with the input port and copies bytes with `POST /@wishem/pipeline-bytes`. A refused plan shows its problem at the control, in the danger role, as a field row shows `Not saved`.

### D4. The route of the copy

`POST /@wishem/pipeline-bytes?hash=<hash>` reads the bytes of the hash from the byte storage of the product and puts them into the byte storage of the workbench. It is a Vite plugin next to the secret routes, with the same origin check. A hash that the workbench storage holds gives `200` with no write.

### D5. The panel of a stage

The panel has four parts, in this order:

1. The head: the name of the stage (a text field that renames it), the label of its type, and the badge of its state.
2. The run line: `TaskStatus` with `Stop` while the task works; the run button when the type is manual, or when the last run failed, with the label `action` of the stage type or `Run again`; the problem of the stage in a warning callout.
3. The body: the view of the stage type, when the view table has one. Else one field row for each setting. Else the zero state `This stage has no settings.`
4. The pictures: the pictures of `runs`, newest first, each with its label and a check box `In the output`. The first 8 show, with `Show all <count>`.

A stage of a virtual pipeline has no component, so its body shows only the text `This picture comes from its asset file.` and the button `Edit this pipeline`, which runs the plan of `materialize`. `Add step`, the size, and the other controls of the list also make the entity.

The body of a view gets the `ViewTools` of the stage component, so `setField` and `send` of the view work as in a tool tab. A setting row is the field row of the inspector for the store `store`.

### D6. The views of File and Result

The two views are in `image-pipeline/stages/views/`. Each uses only React, `@thrashplay/wishem-ui`, and the types of `@thrashplay/wishem-renderer-react`, so that `2334` can copy a view into a project.

- `File`: the picture of `file` and the button `Choose a file...`. The button opens the file dialog, sends the file to the import route for the workbench byte storage, and sets `file`.
- `Result`: one thumbnail for each input with its label. The picked input has the text `Result`. Each other input has the button `Use`. With no input, the text `No input. The result is a blank picture.`

The view of `File` needs the bytes in the workbench byte storage. The import route gets the query `store=workbench`, which keeps the bytes in each byte storage and makes no asset.

### D7. The menu Add image

The button `Import images` becomes the menu button `Add image`. `Add image from file...` opens the file dialog of the import. An imported asset has no pipeline entity and reads as a pipeline with a file stage (D10 of the core design), so the import does not change. `New image asset...` opens a dialog with `Name` (optional) and `Size` (optional width and height), and `Create` runs the plan of `newImageAsset` with the source `empty` and selects the new asset. A drop of files works as before.

This is the recommendation for question Q7 of the report (the place of the menu).

### D8. A pipeline entity is not a tool

`workbenchTabs` leaves out each entity that has an enabled `Result` component. It goes neither into the tools nor into the app bar line.

### D9. A picture that changed outside the pipeline

When `mismatch` is `true`, the asset view shows a warning callout `The picture of this asset is not the result of its pipeline.` with the buttons `Use the result of the pipeline` (`useResult`) and `Use this picture as the file` (`useAssetPicture`).

## Interfaces

`workbench-app`:

```ts
// src/tools/use-pipeline.ts
export const usePipeline: (asset: Id | undefined) => PipelineView | undefined
export const useStageTypes: () => readonly StageType[]

// src/tools/pipeline-host.ts
export const pagePipelineHost: (input: InputPort | undefined, fetch?: typeof globalThis.fetch) => PipelineHost

// scripts/pipeline-bytes-routes.ts
export const PIPELINE_BYTES_PATH = '/@wishem/pipeline-bytes'
export const pipelineBytesPlugin: (
  bytes: { product: () => StoredBytes | undefined; store: () => StoredBytes | undefined },
  options: { pageOrigin: () => string },
) => Plugin

// src/components/AssetView.tsx
export interface AssetViewProps {
  pipeline: PipelineView
  stageTypes: readonly StageType[]
  /** The component ID or the type ID (virtual) of the selected stage. */
  selected: string | undefined
  onSelect: (stage: string) => void
  /** Runs the plan and gives the problem of a refusal. */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  bytesUrl: (hash: string) => string
  /** Draws the view of a stage component, or gives no value when the type has no view. */
  renderView: (component: Id) => ReactNode | undefined
  renderSetting: (component: Id, field: Id) => ReactNode
}
```

`StageList`, `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AssetSize`, `MismatchCallout`, `AddImageMenu`, and `NewImageDialog` are components of `workbench-app/src/components/`. Each gets plain props and holds no state of the hub.

## Main flow

```mermaid
sequenceDiagram
  participant Person
  participant Page
  participant Route as pipeline-bytes route
  participant Hub
  participant Rec as Reconciler

  Person->>Page: Add step > Flip (the asset has a virtual pipeline)
  Page->>Page: actions.addStage gives a plan: copy H1, 2 inputs
  Page->>Route: POST /@wishem/pipeline-bytes?hash=H1
  Route-->>Page: 200
  Page->>Hub: store/add-entity (File, Result)
  Page->>Hub: store/add-component (Flip)
  Hub-->>Rec: applied
  Rec->>Hub: feed and run (Flip, then Result)
  Hub-->>Page: the model and the part tasks
  Page-->>Person: Flip works, then the new active picture
  alt the hub refuses an input
    Hub-->>Page: refused, with the problem
    Page-->>Person: the problem at the control
  end
```

## Failure Modes

| Failure                                        | Behavior                                                                      | Recovery                             |
| ---------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------ |
| The copy route answers an error                | No input is sent. The control shows `The picture could not be copied.`        | The person tries again.              |
| The hub refuses an input of a plan             | The control shows the problem. Earlier inputs of the plan stay.               | `Undo last change`, or a new action. |
| The view of a stage type throws                | The body shows the view error. The head, the run line, and the pictures work. | A wish corrects the view.            |
| A stage type has a missing standard field      | The asset view shows the problem of `readPipeline` in an error callout.       | A wish or a person adds the field.   |
| No input port                                  | Each control is disabled.                                                     | Start the workbench.                 |
| The file of `Choose a file...` is not an image | The view shows the result text of the import route.                           | The person chooses a different file. |

A copy of bytes is idempotent. A plan is not sent two times: a control is disabled while its plan runs.

## Examples

```http
POST /@wishem/pipeline-bytes?hash=sha256-41ae… HTTP/1.1
Origin: http://127.0.0.1:5173

HTTP/1.1 200 OK
Cache-Control: no-store

{"hash":"sha256-41ae…"}
```

```http
POST /@wishem/pipeline-bytes?hash=sha256-ffff… HTTP/1.1

HTTP/1.1 404 Not Found
Cache-Control: no-store

{"error":"The product has no bytes with that hash."}
```

## Package Impact

| Package                             | Published or private | Bump  | Why                                                               |
| ----------------------------------- | -------------------- | ----- | ----------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`  | private              | minor | The asset view, the menu, the dialog, the route, the style guide. |
| `@thrashplay/wishem-image-pipeline` | private              | minor | The views of `File` and `Result`.                                 |
| `@thrashplay/wishem`                | private              | patch | The archive holds the views of the package.                       |

No published package changes. `workbench-app` already depends on `image-pipeline` (the start of `2332`). The views make `image-pipeline` depend on `@thrashplay/wishem-ui` and `@thrashplay/wishem-renderer-react`, so the package dependency view gets two arrows, and Task 4 runs `render.mjs`. `@thrashplay/wishem-docs-check` gets a patch bump.

## UI

### Options

- **A. A section of the inspector (chosen).** The asset view is below the header of the asset. The list of the stages is above the panel of the selected stage. The picture, the stages, and the panel are in one column, next to the stage of the game. It reuses the inspector, its field rows, and its scroll. The column has the width that the person sets (`page-layout`, "The width of the panels").
- **B. A tab for each open image asset.** The asset view takes the full left column, with the list of the stages at the left and the panel at the right. Rejected for now: a tab for each asset fills the tab list, and the selection of `Game` and the tab can disagree.
- **C. The asset view in the place of the stage of the game.** The largest panel. Rejected for now: the designer cannot see the game while the picture changes.

The owner asked for "a larger panel". In option A the panel takes the width of the column and has no height limit. Question Q6 of the report asks the owner to confirm.

### Wireframe

```
┌ Inspector ───────────────────────────────────────────────┐
│ ship                                                     │
│ a_3f9c21d0                                               │
│ ┌────────┐  MEDIA TYPE  image/png                        │
│ │ (128px)│  SIZE        32 × 32 px                       │
│ └────────┘  USES        2 uses                           │
│ [ enlarged picture ]                                     │
│ SIZE OF THE ASSET  [ 32 ] × [ 32 ] px                    │
│ ⚠ The picture of this asset is not the result of its     │
│   pipeline. [Use the result] [Use this picture]          │
│ STAGES                                     [Add step ▾]  │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ ● File      File            1 picture     [x] ↑ ↓ ✕ │ │
│ │ ▸ Flip      Flip   OUT OF DATE  1 picture [x] ↑ ↓ ✕ │ │
│ │   Result    Result          1 picture               │ │
│ └──────────────────────────────────────────────────────┘ │
│ ┌ Flip ────────────────────────────────────────────────┐ │
│ │ Name [ Flip        ]   Flip · runs by itself         │ │
│ │ Working: 1 of 1                            [Stop]    │ │
│ │ ── the view of the stage type, or setting rows ──    │ │
│ │ PICTURES                                             │ │
│ │ ┌──┐ Flip 2.1 [x] In the output                      │ │
│ │ ┌──┐ Flip 1.1 [ ] In the output                      │ │
│ └──────────────────────────────────────────────────────┘ │
│ [x] Asset enabled                                        │
└──────────────────────────────────────────────────────────┘
```

### Components and tokens

- New in `workbench-app/src/components/`: `AssetView`, `AssetSize`, `StageList`, `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `MismatchCallout`, `AddImageMenu`, `NewImageDialog`.
- They use `Menu`, `Button`, `Checkbox`, `Badge`, `Callout`, `Field`, `TextInput`, `TaskStatus`, `Thumbnail`, `ZeroState`, and `Panel` of the toolkit. The section labels use the label style of the header (`font-mono text-label text-fg-muted uppercase`). No new token and no raw colour.
- The badge of a state uses the roles of `Badge`: `Out of date` (warning), `Failed` (danger), `Working` (accent, with `Spinner`), `Off` (muted).

### States

| Component        | States                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `AssetView`      | virtual pipeline; pipeline with three stages; mismatch; problem of the pipeline (error callout); disabled (no port)    |
| `StageRow`       | idle; selected; working; out of date; failed; off; result stage (no controls); first and last (one move disabled)      |
| `StagePanel`     | with a view; setting rows; zero state; working with progress; out of date and manual; failed; problem; view error      |
| `StagePictures`  | empty (`No pictures yet.`); 1 picture; 12 pictures (8 shown); all in the output; none in the output; saving; not saved |
| `AddStepMenu`    | closed; open with two stage types of the project; only the types of Wishem; disabled                                   |
| `AssetSize`      | empty; a size; one value not valid (`From 1 to 1024`); saving; not saved; disabled                                     |
| `NewImageDialog` | empty; with values; a size that is not valid; creating; failed                                                         |
| `AddImageMenu`   | closed; open; disabled                                                                                                 |

Each state is in the style guide in light and dark.

### Narrow viewport

At 320 pixels, a stage row wraps: the name and the state in the first line, the count and the controls in the second. The pictures stay in one column. The dialog takes the full width.

### Keyboard and focus

- The list of the stages is a `listbox` with the name `Stages`. Arrow up and arrow down move the selection. The controls of a row are buttons with the names `Move <name> up`, `Move <name> down`, `Remove <name>`, and the check box `<name> on`.
- After a removal, the focus goes to the row that takes its place, or to `Add step`. After a move, the focus stays on the same button of the moved row, or on the other move button when it is disabled.
- `Add step` and `Add image` are menu buttons of the toolkit: Enter opens, the arrows move, Enter selects, Escape closes and gives the focus back.
- The dialog holds the focus, Escape closes it, and the focus goes back to `Add image`.
- A new state of a stage (`Working`, `Failed`, `Out of date`) is said by a `status` region one time.

## Risks / Trade-offs

- The inspector gets long. The panel of a stage is below the list, so a person scrolls for a tall view. Option A keeps the game in view, which the owner did not ask for. Q6 can change it.
- A stage view of a wish runs in the inspector, not in a tool tab. A view that uses `position: fixed` covers the inspector. The inspector is the containing block, as a tool panel is.
- `1907-asset-row-actions` (in review) adds `Replace image` to an asset row. For an asset with a pipeline entity, that action must set `file` of the file stage. Task 6 does it when `1907` is on `main`, and else records it in the report for the lead.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A component test uses Testing Library in the form of `AssetHeader.test.tsx`, with plain props. A test of a control checks the plan that `run` gets.
- A test of `ProductTool` checks the type and the payload that `sendInput` gets, and the request of the copy route with a fake `fetch`.
- A test of the route uses a real HTTP server and a fake `StoredBytes`, in the form of `secret-routes.test.ts`.
- Each new style guide specimen gets an entry in the axe test of its specimen file. Only CI compares screenshots. The task takes new baselines from the CI run of its pull request (`ci-baselines.mjs`).
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- The browser test starts its own server with the port name `asset-view` in `tests/e2e-urls.ts` and the project `asset-view` in `playwright.config.ts`. Each limit is at least 3 times the expected time, and no process stays after a pass or a failure.

## The test guide

Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot. The UI steps run only at the gate.

1. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/AssetView.test.tsx src/components/StagePanel.test.tsx src/components/StagePictures.test.tsx src/pipeline-bytes-routes.test.ts src/tools/ProductTool.pipeline.test.tsx`. Result: each test passes.
2. Make a new project, start the workbench, and open the page. Open `Add image` and select `New image asset...`. Type the name `block` and press `Create`. Result: the assets section shows `block`, the inspector shows a magenta picture of 32 by 32 pixels, and the list `Stages` has the one row `Result` with no control to remove it.
3. Open `Add image`, select `Add image from file...`, and choose `nodejs/wishem/workbench-app/tests/fixtures/import/drop/hero.png`. Select `hero`. Result: the list `Stages` shows `File` and `Result`, and no entity is new in `workbench/model/state.json`.
4. Type `8` and `8` in `Size of the asset`. Result: `state.json` of the workbench has one new entity, the row `Result` shows `Working` and then no badge, and the header shows `8 × 8 px`.
5. Select the row `File` and press `Choose a file...`, and choose `Gold Ring.png` of the same folder. Result: the picture of the header is the ring, cropped or padded to 8 by 8.
6. Select the row `File`, and clear its check box `File on`. Result: the picture is magenta, 8 by 8. Set the check box again. Result: the ring shows again.
7. Save a different PNG file over the asset file of `hero` in `product/model/assets/`. Result: the callout of the mismatch shows. Press `Use the result of the pipeline`. Result: the callout goes away, and the asset file holds the ring again.
8. Press Tab to the list `Stages` and use the arrows. Result: the selection moves, and the panel follows.

Steps 2 to 8 are the browser test `tests/asset-view.guide.spec.ts`.
