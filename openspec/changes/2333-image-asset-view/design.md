# Design

## Context

- The model, the actions, and `readPipeline` are in `2332-image-pipeline-core`. A pipeline is a pipeline component with the ordered list `stages`. The pipeline component gives the result, and holds the size, the color of the blank picture, and the pick. The pipeline has no result stage. A stage costs money when its script has a secret, and there is no automatic kind and no manual kind. This change reads a pipeline with `readPipeline` and changes it only with the plans of the actions.
- The tab `Game` holds the product panel: the entity list, the assets section, and the inspector. The inspector of an asset shows the header (`AssetHeader`: the picture at 128 pixels, `Media type`, `Size`, `Uses`), the enlarged picture (`PixelView`), the check box `Asset enabled`, and one group for each component.
- The page draws a view of the workbench with the React renderer and gives it `ViewTools`. The views that come with Wishem are collected by `workbench-app/src/views.ts`. An entity with a view of a built-in type draws in the app bar line, and each other entity with a view is a tool with a tab.
- The toolkit has `Button`, `Menu`, `Field`, `TextInput`, `Checkbox`, `Badge`, `Callout`, `Spinner`, `TaskStatus`, `Thumbnail`, `ZeroState`, and `Panel`. The lists of the page show their last 8 items with `Show all <count>` (`list-limit.ts`).
- The page has both models, the part `tasks`, and the part `code` with the text of each sidecar.

## Goals / Non-Goals

**Goals:**

- A designer does actions 1 to 4 and 13 to 16 of #2330 in the page, in the tab of the image.
- The page sends the same inputs as the agent tools: each control runs a plan of an action.
- A stage type of a wish shows in the image tab with no code of the page for it.

**Non-Goals:**

- The view of `Generate` and the action `Generate image...` (`2335`).
- The earlier states, the removal of a result, the garbage collect, the totals (`2335`, `2336`).
- A drag of a stage. A step moves with two buttons.

## Decisions

### D1. An image asset opens in its own tab (option B)

The owner selected option B on 2026-12-13: a tab for each open image asset, with the list of the stages at the left and the panel of the selected stage at the right. The list ends with the row `Result`, which is not a stage (D4).

- The inspector of an image asset in `Game` keeps its header and its groups, and gets the button `Edit image`. The button opens the image tab of the asset and selects it. A double click on an asset of the assets section does the same.
- The tab list of the left column shows the image tabs after the tool tabs and before `Packages` and `Settings`. The name of a tab is the label of the asset. Each image tab has a button `Close <name>`.
- The page keeps the open image tabs and the selected stage of each in the layout record, so a reload keeps them. A tab of an asset that leaves the model closes.
- The menu `More` of the tab list takes the image tabs that do not fit, as it takes the tool tabs.

See "UI" for the three options.

### D2. The page reads the pipeline with one hook

`usePipeline(asset)` gives `readPipeline` of the state of the page: the two models, the part `tasks`, and the stage types. The stage types come from `stageTypesOf` of `2332`, with the scripts of the part `code` of the workbench and with the text of each file of the stages folder of the package (a glob of raw files in `workbench-app/src/views.ts`). So the page has the code hash of each type, and its source hash is the hash of the run. The hook computes again only when one of these values changes.

### D3. Each control runs a plan

A control calls an action of `@thrashplay/wishem-image-pipeline` and gives the plan to `runPlan`. The `PipelineHost` of the page sends the inputs with the input port. No plan of this change needs a copy of bytes (`2335` adds the route for a copy). A refused plan shows its problem at the control, in the danger role, as a field row shows `Not saved`.

### D5. The panel of a stage

The panel has four parts, in this order:

1. The head: the name of the stage (a text field that renames it), the label of its type, the text `costs money` for a stage that costs money, and the badge of its state.
2. The run line: `TaskStatus` with `Stop` while the task works; the run button when the stage costs money, when the last run failed or was stopped or interrupted, or when the stage has a problem. The label is `action` of the stage type for a stage that costs money, else `Run again`, and it ends with the price when the stage type has `cost` (`Generate · about $0.02`). Then the problem of the stage in a warning callout, and `The stage type changed after the last run.` when only the code part of the source hash differs. The button `Keep the output` is after the run button when the stage costs money, is out of date, has a picture in `output`, and has no working task. It runs the plan of `keepOutput` of `2332`: the stage is then not out of date, and nothing runs. The owner decided this on 2026-12-14.
3. The body: the view of the stage type, when the view table has one. Else one field row for each setting. Else the zero state `This stage has no settings.`
4. The pictures: the pictures of `runs`, newest first, each with its label and a check box `In the output`. The first 8 show, with `Show all <count>`.

The body of a view gets the `ViewTools` of the stage component, so `setField` and `send` of the view work as in a tool tab. A setting row is the field row of the inspector for the store `store`.

### D4. The row Result and its panel

The owner decided on 2026-12-13 that the result is part of the pipeline, and that the pipeline view shows the pick, the size, and the color. The list of the stages ends with the fixed row `Result`. It has no control to remove, to move, or to turn off. Its panel (`ResultPanel`) shows:

- the run line of the pipeline component, as the panel of a stage shows it (`Run again` after a failed run);
- the fields `Width` and `Height` (`AssetSize`) and the field `Blank color`; a commit runs the plan of `setResult`;
- one thumbnail for each input with its label; the picked input has the text `Result`, and each other input has the button `Use`, which runs the plan of `setResult` with `pick`; with no input, the text `No input. The result is a blank picture.`;
- the pictures of the result, with no check box.

`ResultPanel` is a component of the page, not a view of the package: its controls run plans of actions, and no stage type derives from the type `Pipeline`. The owner accepted the row `Result` and the place of the size fields on 2026-12-14. The size, the color, and the pick are plain props of the pipeline component (D9 of the core design). The panel keeps its own fields and the plan of `setResult`, which checks the two size values as one size.

### D6. The view of File

The view is in `image-pipeline/stages/views/`. It uses only React, `@thrashplay/wishem-ui`, and the types of `@thrashplay/wishem-renderer-react`, so that `2334` can copy a view into a project.

- `File`: the picture of `file` and the button `Choose a file...`. The button opens the file dialog, sends the file to the import route for the workbench byte storage, and sets `file`.

The view of `File` needs the bytes in the workbench byte storage. The import route gets the query `store=workbench`, which keeps the bytes in each byte storage and makes no asset.

### D7. The menu Add image

The button `Import images` becomes the menu button `Add image`. `Add image from file...` opens the file dialog of the import. The import does not change: it adds the asset, and the reconciler gives it a pipeline entity with a file stage (D10 of the core design). `New image asset...` opens a dialog with `Name` (optional) and `Size` (optional width and height). `Create` runs the plan of `newImageAsset` with the source `empty` and the size, which the plan writes into the pipeline component, and opens the image tab of the new asset. A drop of files works as before.

The owner confirmed the place of the menu on 2026-12-13.

### D8. A pipeline entity is not a tool

`workbenchTabs` leaves out each entity that has an enabled component of the type `Pipeline`. It goes neither into the tools nor into the app bar line.

### D9. The size

The fields `Width` and `Height` of the panel of the result show the size of the pipeline component. A commit runs the plan of `setResult`, which writes the two props of the pipeline component (D9 of the core design). The run of the pipeline component then writes the size into the image component of the asset, so the field rows of the image component in the inspector of `Game` show the same values after the run. The head of the tab shows the size of the active picture as text.

### D10. A view starts a run that costs money only from a click

The money gate of the core design (D15) takes each `update/send` of a page as an action of a person. A view of a wish could send the event `run` with no click, for example in an effect. A view can also give the same input to `ViewTools.submit`. So the page sends an `update/send` input of `ViewTools.send` or of `ViewTools.submit` for a component whose script has a secret only while the page dispatches a trusted `click` event (`event.isTrusted`) whose target is inside the element that holds the view. For `submit`, the component is the component that the payload of the input names. Else the page sends nothing, and the view gets the error `A run that costs money starts only from a click.` The check is one function of the page (`paidSend`) with an injected read of the activation, so a test can set it. It wraps `send` and `submit` of the `ViewTools` of each view. The owner decided this on 2026-12-14. `navigator.userActivation.isActive` is document-wide and stays true for some seconds after any click, so a click on a stage row would let the effect of the view that it shows send. A handler of the view that sends after an `await` gets the error. The owner decision of 2026-12-14 (Q4, option A) keeps its purpose; this sentence records the mechanism (ruling T1-I1).

## Interfaces

`workbench-app`:

```ts
// src/tools/use-pipeline.ts
export const usePipeline: (asset: Id | undefined) => PipelineView | undefined
export const useStageTypes: () => readonly StageType[]

// src/tools/pipeline-host.ts
export const pagePipelineHost: (input: InputPort | undefined) => PipelineHost

// src/workbench-tabs.ts
export interface ImageTab {
  /** The ID of the asset. */
  id: Id
  label: string
}
export interface WorkbenchTabs {
  bar: readonly Id[]
  tools: readonly ToolTab[]
  images: readonly ImageTab[]
}

// src/layout-store.ts: the layout record gets
//   images: { asset: Id; stage?: Id }[]   the open image tabs, in their order, and the selected stage of each

// src/components/ImageTabPanel.tsx
export interface ImageTabPanelProps {
  /** With no value, the asset has no pipeline yet. */
  pipeline: PipelineView | undefined
  state: PipelineState | undefined
  stageTypes: readonly StageType[]
  /** The component ID of the selected stage. */
  selected: Id | undefined
  onSelect: (stage: Id) => void
  /** Runs the plan and gives the problem of a refusal. */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  bytesUrl: (hash: string) => string
  /** Draws the view of a stage component, or gives no value when the type has no view. */
  renderView: (component: Id) => ReactNode | undefined
  renderSetting: (component: Id, field: Id) => ReactNode
}
```

`ImageTabHead`, `ResultPanel`, `AssetSize`, `StageList`, `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AddImageMenu`, and `NewImageDialog` are components of `workbench-app/src/components/`. Each gets plain props and holds no state of the hub.

`@thrashplay/wishem-image-pipeline`: `newImageAsset` takes the optional `width` and `height` of the new asset (this change adds the two arguments to the action and to the tool `addImageAsset`).

## Main flow

```mermaid
sequenceDiagram
  participant Person
  participant Page
  participant Hub
  participant Rec as Reconciler

  Person->>Page: Add image > Add image from file... (hero.png)
  Page->>Hub: the import (product/add-asset)
  Hub-->>Rec: applied
  Rec->>Hub: store/add-entity (File, Pipeline) for hero (R5)
  Person->>Page: Edit image
  Page-->>Person: the tab hero, with the rows File and Result
  Person->>Page: Add step > Flip
  Page->>Page: actions.addStage gives a plan with two inputs
  Page->>Hub: store/add-component (Flip), store/write-fields (stages)
  Hub-->>Rec: applied
  Rec->>Hub: feed and run (Flip, then the pipeline component)
  Hub-->>Page: the model and the part tasks
  Page-->>Person: Flip works, then the new active picture
  alt the hub refuses an input
    Hub-->>Page: refused, with the problem
    Page-->>Person: the problem at the control
  end
```

## Failure Modes

| Failure                                        | Behavior                                                                               | Recovery                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| The hub refuses an input of a plan             | The control shows the problem. Earlier inputs of the plan stay.                        | `Undo last change`, or a new action.                      |
| The view of a stage type throws                | The body shows the view error. The head, the run line, and the pictures work.          | A wish corrects the view.                                 |
| A stage type has a missing standard field      | The image tab shows the problem of `readPipeline` in an error callout.                 | A wish or a person adds the field.                        |
| No input port                                  | Each control is disabled.                                                              | Start the workbench.                                      |
| The file of `Choose a file...` is not an image | The view shows the result text of the import route.                                    | The person chooses a different file.                      |
| An asset with an open tab leaves the model     | The tab closes. When it was selected, `Game` is selected.                              | An undo brings the asset back; the person opens it again. |
| The asset has no pipeline entity yet           | The tab shows a spinner with `Reading the image` until the reconciler made the entity. | None needed.                                              |

A plan is not sent two times: a control is disabled while its plan runs.

## Examples

The request of the view of `File` for a new file, and its answers:

```http
POST /@wishem/import?store=workbench HTTP/1.1
Origin: http://127.0.0.1:5173
Content-Type: image/png

<the bytes of ring.png>

HTTP/1.1 200 OK

{"hash":"sha256-41ae…","entry":{"mediaType":"image/png","size":790,"width":32,"height":32}}
```

```http
POST /@wishem/import?store=workbench HTTP/1.1
Content-Type: image/png

<bytes that are not an image>

HTTP/1.1 415 Unsupported Media Type
```

The view then shows the result text of the import for that answer, and `file` does not change.

## Package Impact

| Package                             | Published or private | Bump  | Why                                                                            |
| ----------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------ |
| `@thrashplay/wishem-workbench-app`  | private              | minor | The image tabs, the menu, the dialog, the import for a stage, the style guide. |
| `@thrashplay/wishem-image-pipeline` | private              | minor | The view of `File`; the size arguments of `newImageAsset`.                     |
| `@thrashplay/wishem-agent`          | private              | patch | The size arguments of the tool `addImageAsset`.                                |
| `@thrashplay/wishem`                | private              | patch | The archive holds the views of the package.                                    |
| `@thrashplay/wishem-docs-check`     | private              | patch | The package dependency view gets two arrows.                                   |

No published package changes. The views make `image-pipeline` depend on `@thrashplay/wishem-ui` and `@thrashplay/wishem-renderer-react`, so the package dependency view gets two arrows, and Task 4 runs `render.mjs`.

## UI

### Options

- **A. A section of the inspector.** The asset view below the header of the asset, with the list of the stages above the panel. Not selected.
- **B. A tab for each open image asset (selected by the owner, 2026-12-13).** The image takes the full left column: a head with the picture and the size, the list of the stages at the left, and the panel of the selected stage at the right.
- **C. The asset view in the place of the stage of the game.** Not selected.

### Wireframe

```
 Workbench:  [Game] [Mirror] [ship ×] [hero ×] [Packages] [Settings]
┌ ship ─────────────────────────────────────────────────────────────────────┐
│ ┌────────┐ ship  a_3f9c21d0                                               │
│ │ (96px) │ image/png · 32 × 32 px · 2 uses              [enlarged view ▾] │
│ └────────┘                                                                │
├───────────────────────────┬───────────────────────────────────────────────┤
│ STAGES       [Add step ▾] │ Flip                                          │
│ ● File      1 picture     │ Name [ Flip        ]   Flip                   │
│     [x] ↑ ↓ ✕             │ Working: 1 of 1                       [Stop]  │
│ ▸ Flip      OUT OF DATE   │ ── the view of the stage type, or setting ──  │
│     [x] ↑ ↓ ✕             │ ── rows, or the zero state               ──  │
│   Result    1 picture     │ PICTURES                                      │
│                           │ ┌──┐ Flip 2.1 [x] In the output               │
│                           │ ┌──┐ Flip 1.1 [ ] In the output               │
└───────────────────────────┴───────────────────────────────────────────────┘
 Game > inspector of the asset:  … header …  [Edit image]  … groups …

 the panel of the row Result:
┌───────────────────────────────────────────────┐
│ Result                                        │
│ Width [ 32 ] Height [ 32 ] px                 │
│ Blank color [ #ff00ff ]                       │
│ INPUT                                         │
│ ┌──┐ Flip 2.1   Result                        │
│ ┌──┐ Flip 2.2   [Use]                         │
│ PICTURES                                      │
│ ┌──┐ Result 3.1                               │
└───────────────────────────────────────────────┘
```

The list of the stages has a fixed width of 240 pixels. The panel takes the other width of the column and scrolls by itself. The head stays at the top.

### Components and tokens

- New in `workbench-app/src/components/`: `ImageTabPanel`, `ImageTabHead`, `ResultPanel`, `AssetSize`, `StageList`, `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AddImageMenu`, `NewImageDialog`. The tab list gets the close button of an image tab.
- They use `Menu`, `Button`, `Checkbox`, `Badge`, `Callout`, `Field`, `TextInput`, `TaskStatus`, `Thumbnail`, `ZeroState`, `Spinner`, and `Panel` of the toolkit, and `PixelView` for the enlarged picture. The section labels use the label style of the header (`font-mono text-label text-fg-muted uppercase`). No new token and no raw colour.
- The badge of a state uses the roles of `Badge`: `Out of date` (warning), `Failed` (danger), `Working` (accent, with `Spinner`), `Off` (muted).

### States

| Component        | States                                                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ImageTabPanel`  | reading (no pipeline entity yet); two stages; three stages; problem of the pipeline (error callout); disabled (no port)                                                                     |
| Image tab        | not selected; selected; with focus on `Close`; in the menu `More`                                                                                                                           |
| `StageRow`       | idle; selected; working; out of date; failed; off; the row `Result` (no controls); first and last (one move disabled)                                                                       |
| `StagePanel`     | with a view; setting rows; zero state; working with progress; costs money with its run button and a price; failed; stopped; problem; stage type changed, with `Keep the output`; view error |
| `ResultPanel`    | no input (blank); one input; three inputs with a pick; working; failed with `Run again`; a color that is not valid; disabled                                                                |
| `StagePictures`  | empty (`No pictures yet.`); 1 picture; 12 pictures (8 shown); all in the output; none in the output; saving; not saved                                                                      |
| `AddStepMenu`    | closed; open with two stage types of the project; only the types of Wishem; disabled                                                                                                        |
| `AssetSize`      | empty; a size; one value not valid (`From 1 to 1024`); saving; not saved; disabled                                                                                                          |
| `NewImageDialog` | empty; with values; a size that is not valid; creating; failed                                                                                                                              |
| `AddImageMenu`   | closed; open; disabled                                                                                                                                                                      |

Each state is in the style guide in light and dark.

### Narrow viewport

Below 720 pixels of width of the column, the list of the stages is above the panel, with its full width. At 320 pixels, a stage row wraps: the name and the state in the first line, the count and the controls in the second. The dialog takes the full width.

### Keyboard and focus

- An image tab is a tab of the tab list `Workbench`: the arrows move between the tabs. `Delete` on an image tab closes it, and its button `Close <name>` is the next stop of Tab. After a close, the focus goes to the tab at its place: the next image tab, or `Packages` after the last image tab.
- `Edit image` moves the focus to the new tab.
- The list of the stages is a `listbox` with the name `Stages`. The row `Result` is its last option. Arrow up and arrow down move the selection. The controls of a row are buttons with the names `Move <name> up`, `Move <name> down`, `Remove <name>`, and the check box `<name> on`. The controls of a row are not in the option: each enabled control is a stop of Tab after the list.
- After a removal, the focus goes to the row that takes its place, or to `Add step`. After a move, the focus stays on the same button of the moved row, or on the other move button when it is disabled.
- `Add step` and `Add image` are menu buttons of the toolkit. The dialog holds the focus, Escape closes it, and the focus goes back to `Add image`.
- A new state of a stage (`Working`, `Failed`, `Out of date`) is said by a `status` region one time.

## Risks / Trade-offs

- An image tab hides the product panel of `Game`, but not the stage of the game, which is in the right column.
- Many open image tabs fill the tab list. The menu `More` takes them, and each has `Close`.
- A stage view of a wish runs in the panel of the image tab. The panel is the containing block of its `fixed` elements, as a tool panel is.
- `1907-asset-row-actions` (in review) adds `Replace image` to an asset row. It sets the picture of the asset directly. For a plain image, the rule R7 of the core design then makes it the file of the file stage. For an image with a step, R7 writes the result again, so `Replace image` must set `file` of the file stage. Task 6 does it when `1907` is on `main`, and else records it in the report for the lead.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A component test uses Testing Library in the form of `AssetHeader.test.tsx`, with plain props. A test of a control checks the plan that `run` gets.
- A test of `ProductTool` checks the type and the payload that `sendInput` gets.
- A test of the import route uses a real HTTP server, in the form of the tests of the import.
- Each new style guide specimen gets an entry in the axe test of its specimen file. Only CI compares screenshots. The task takes new baselines from the CI run of its pull request (`ci-baselines.mjs`).
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- The browser test starts its own server with the port name `image-tab` in `tests/e2e-urls.ts` and runs in the project `tool-tabs` of `playwright.config.ts`, which a CI part already runs (R-003 does not permit a change of `.github/workflows/ci.yaml`). Each limit is at least 3 times the expected time, and no process stays after a pass or a failure.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot. The UI steps run only at the gate.

1. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/ImageTabPanel.test.tsx src/components/StagePanel.test.tsx src/components/StagePictures.test.tsx src/workbench-tabs.test.ts src/tools/ProductTool.pipeline.test.tsx`. Result: each test passes.
2. Make a new project, start the workbench, and open the page. Open `Add image` and select `New image asset...`. Type the name `block` and press `Create`. Result: the tab `block` is open and selected, its head shows a magenta picture of 32 by 32 pixels, and the list `Stages` has the one row `Result` with no control to remove it.
3. Select `Game`, open `Add image`, select `Add image from file...`, and choose `nodejs/wishem/workbench-app/tests/fixtures/import/drop/hero.png`. Select `hero` and press `Edit image`. Result: the tab `hero` is open, the list `Stages` shows `File` and `Result`, and `workbench/model/state.json` has one pipeline entity for `hero`.
4. Select the row `Result`, and type `8` and `8` in `Width` and `Height` of its panel. Result: the row `Result` shows `Working` and then no badge, the head shows `8 × 8 px`, the pipeline component of `hero` in `workbench/model/state.json` has `width` 8 and `height` 8, and the image component of `hero` in `product/model/state.json` has `width` 8 and `height` 8.
5. Select the row `File` and press `Choose a file...`, and choose `Gold Ring.png` of the same folder. Result: the picture of the head is the ring, cropped or padded to 8 by 8.
6. Clear the check box `File on`. Result: the picture is magenta, 8 by 8. Select the row `Result` and type `#00ff00` in `Blank color`. Result: the picture is green, 8 by 8. Set the check box `File on` again. Result: the ring shows again.
7. Select the row `File`, and reload the page. Result: the tabs `block` and `hero` are open, `hero` is selected, and the row `File` is selected.
8. Press `Close hero`. Result: the tab is gone, and the tab at its place has the focus.
9. Press Tab to the list `Stages` of `block` and use the arrows. Result: the selection stays on `Result`, the one row.

Steps 2 to 9 are the browser test `tests/image-tab.guide.spec.ts`.
