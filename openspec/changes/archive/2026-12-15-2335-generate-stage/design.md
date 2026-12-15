# Design

## Context

- `2332-image-pipeline-core` gives `stage()`, the standard fields, the reconciler, and the actions. A pipeline is a pipeline component with the ordered list `stages`. The pipeline component gives the result and holds the size, and its `output` has the shape of the output of a stage. A stage costs money when its script has a secret, and the money gate of `2332` (D15) lets only an action of a person start its run. `2333-image-asset-view` gives the panel of a stage, with the run button of a stage that costs money (the label is `action` of the sidecar) and the list of the pictures with the output control.
- A task has `fetch`, `secrets`, `progress`, and `signal`. A stop and the time limit end a task with no writes (`wishem/update/tasks`). A view cannot use the network.
- The topic `pixellab` gives one endpoint, `create-image-pixen`. The visual proof test of the owner used `generate-image-v2` (with `reference_images` and `style_image`) and `edit-images-v2`, and answers that hold `image` or `images`, a `data:` URL or plain base64 with `format`, and a background job (`background_job_id`, then `GET background-jobs/<id>`).
- #2318 reports that the topic gives the wrong form of `image.base64`. The owner decided on 2026-12-13 that #2318 is done first, as its own fix. This change is built after it and extends the corrected topic.
- #1931 (open) reports that the example generator of the topic `generators` does not follow two rules of the topic `pixellab`: it does not show `detail` of a refused request, and it does not check the size before the request. `Generate` follows the two rules (D2), each with a test. Task 7 removes the topic `generators` with its example generator, so this change closes #1931.
- The fake image service answers `create-image-pixen` with known PNG files and logs each request.
- The agent asks the designer a question in `addPackage`, and waits for the answer.

## Goals / Non-Goals

**Goals:**

- Actions 5 to 10 of #2330: size, prompt, number of results, named references, price, progress, stop, all results with their origin, the output selection, and refine.
- A reference works for each stage type, with one form for the script.
- No paid picture is lost by a stop, a time limit, or one failed request.

**Non-Goals:**

- A second image service. Image kinds and palettes (release 2). Animation.
- A price for a stage type of a wish. A stage type that costs money shows its own price in its view.
- A limit of the money that a project spends.

## Decisions

### D1. The stage type Generate

`Generate` has a fixed ID. Its sidecar has `"stage": { "action": "Generate", "references": ["references"] }` and `"secrets": ["pixellab"]`. The secret makes it a stage that costs money: the reconciler never runs it, and the money gate refuses each start that is not an action of a person. The sidecar has no `cost`, because the price depends on the settings (D7).

| Setting           | Type         | Default and rule                                                                                                                    |
| ----------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `prompt`          | `string`     | Required for a run that is not a refine.                                                                                            |
| `width`, `height` | `number`     | Empty: 64 by 64. Each from 32 to 400 and a multiple of 4, with an area of at most 65,536 pixels (the rule of the topic `pixellab`). |
| `count`           | `number`     | An integer from 1 to 8. Default 1.                                                                                                  |
| `references`      | `image-list` | At most 4 items. See D4.                                                                                                            |
| `transparent`     | `boolean`    | Default `true`.                                                                                                                     |
| `service`         | `string`     | The base address of the service. Default `https://api.pixellab.ai/v2`.                                                              |

A run takes the values `refine` (labels of pictures of this stage, with commas) and `instructions` from the event `run`.

### D2. The requests

| Run                     | Endpoint             | What the request holds                                                                                                                                                        |
| ----------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No reference, no refine | `create-image-pixen` | `description`, `image_size`, `no_background`                                                                                                                                  |
| With references         | `generate-image-v2`  | The same, and `reference_images`: the picture, its size, and its name as `usage_description`                                                                                  |
| Refine                  | `edit-images-v2`     | The selected pictures as `edit_images`, `instructions` as the description, and the method `edit_with_text`. No reference: `edit-images-v2` takes none (the topic `pixellab`). |

- The stage sends one request for each picture that is still missing, and takes the pictures of an answer (`image`, `images`, or `last_response.images` of a completed job), at most the number still missing, and drops the rest. One answer of `generate-image-v2` can hold up to 64 pictures (the topic `pixellab`). It stops when it has `count` pictures.
- An answer with `background_job_id` is a background job: the stage reads `background-jobs/<id>` each 5 seconds until the status is `completed` or `failed`.
- A picture of an answer is a `data:` URL or plain base64. The stage accepts the two forms.
- A refused request gives the error `The service answered <status>: <detail>`. `detail` of the answer is the text, or its JSON text when it is not a string. With no `detail`, the error is `The service answered <status>.`
- The stage calls `progress` before each request and at each read of a job: `Picture 2 of 4, 37 s`.
- The time limit of the task is 900 seconds.

Task 6 recorded one real answer of each endpoint in the topic `pixellab` on 2026-12-15. The two requests are valid. The completed job holds its pictures in `last_response.images`, as plain base64 with no `format`. The topic gives the rest.

### D3. A run keeps what it has

- A request that fails after at least one picture ends the run with the pictures and `problem`: `2 of 4 pictures were made: The service answered 500.`
- A request that fails with no picture fails the task.
- The task of a stage has the option `partial`. After a stop or the time limit, the signal aborts, and the handler has 10 seconds to return. `Generate` reads the signal between two requests and returns the pictures that it has, with `problem` `2 of 4 pictures were made: The task was stopped.` With no picture, the run ends as a stop does today.

`stage()` sets `partial` for each stage. A task with no `partial` is not changed.

The owner confirmed the option `partial` on 2026-12-13.

### D4. A reference picture

A reference setting is an `image-list` setting that `stage.references` names. Each item has the note `name` (1 to 32 characters, unique in the setting) and one of two kinds:

- **A component that the item follows.** The note `follows` holds the ID of a pipeline component or of a stage component of the workbench. The `image` is the first picture of the `output` of that component. A reference to a different image asset follows the pipeline component of that asset, so its picture is the current result of the asset. The owner decided on 2026-12-13 that a reference names a pipeline or a stage in one form.
- **A picture inside this asset.** The note `source` holds the label of a picture of a stage of this pipeline at the time of the choice, for example `Generate 2.1`. The `image` is fixed.

A stage script gets each reference as a `StagePicture` with `image` and `notes.name`. It reads the bytes with `bytes.get`. It does not read `asset` or `source`.

The action `setReferences` writes the setting. An argument names the followed component by its asset: `asset` alone is the pipeline component of that image asset, and `asset` with `stage` is that stage of its pipeline. The picture of a followed component is an output of a run, so the workbench byte storage holds it, and the plan names no copy.

The argument is the whole list. An item that the caller does not change has `keep` with its current name: the action copies the item and does not resolve it again, so an item whose component is gone (D5) or whose picture no stage holds now stays. The panel and the agent tool send `keep` for each item that they do not add. A rename sends `keep` with the old name and `name` with the new name.

A followed stage can have more than one picture in its output. The item takes the first. The owner decided this on 2026-12-14. The page offers `An image asset...` and `A picture of this asset...`, as before. The form with `stage` is for the agent tool.

### D5. A reference that follows a component

The owner confirmed on 2026-12-13 that a picture of an earlier run is fixed, that a reference to a different asset follows that asset, and that a loop is refused.

The reconciler gets a third rule:

- **R3, the references.** The `image` of each item with the note `follows` is the first picture of the `output` of that component. With no picture in that output, the item keeps its picture. The reconciler sends one `store/write-fields` for each pipeline with each item that is wrong.

The write changes a setting, so the source hash changes: a stage that costs money is out of date and waits, and each other stage runs. So the source hash holds the value of each reference that the stage follows (D4 of the core design). An item whose component is gone keeps its picture, and `readPipeline` gives the problem `The reference <name> names an asset that is gone.`

### D6. A loop of references

A component depends on the component before it in its list (the feed), a pipeline component depends on its last stage, and a stage depends on each component that a reference of it follows. `setReferences` refuses a reference that closes a loop of these, with `The reference to <file> makes a loop: <file A> → <file B> → <file A>.` An asset cannot refer to its own result. For a loop from a hand edit, the reconciler does not apply R3 to the items of the loop, and `readPipeline` gives the problem of the loop.

### D7. The price

- **Before a run.** `generatePrice(settings, values)` of `stages/generate-price.ts` gives the estimate from a table of the endpoint and the size. The table gives the price of a request. The estimate is that price times the number of requests: `count` divided by the pictures of one answer (the topic `pixellab`), rounded up. The view shows `About $0.03 for 4 pictures`, or `The price is not known.` for a size with no row. The topic `pixellab` holds the table with its sources.
- **After a run.** The price of an answer is `usage.usd`. Each picture of the answer gets the note `price` (the price of the answer divided by the pictures that the run keeps from the answer). The run gives the sum as `spent`.
- **Totals.** `pipelineCost(view)` is the sum of `spent` of the stages. `projectCost(state)` is the sum over each pipeline, also a pipeline whose asset is gone. A removal of a picture does not change `spent`.

### D8. The view of Generate, and what the panel shows

The view (`stages/views/Generate.tsx`) has the fields `Prompt`, `Width`, `Height`, `Number of pictures`, and `Transparent background`, the price line, and the refine part: the pictures of `runs` with a check box `Refine from <label>`, the field `Instructions`, and the button `Refine`, which sends the event `run` with `refine` and `instructions`. A missing key shows the callout `Generate needs the key pixellab. Add it in Settings.` in the panel.

The panel of `2333` gets three general parts, for each stage type:

- For each reference setting, the control `ReferenceList`: each reference with its thumbnail, its name, its kind, and `Remove`, and the menu `Add a reference` with `An image asset...` and `A picture of this asset...`.
- Below the view, one field row for each setting that the view sidecar does not map in `props`, for example `service`. A reference setting gets no field row.
- Each picture of the list of the pictures shows what made it, from its notes: `prompt`, `references`, `from`, and `price`.

So a stage type of a wish with a reference setting gets the same control, and its results show their origin.

### D9. Generate image...

`newImageAsset` gets the source `generate`: a pipeline with one `Generate` stage. The menu item makes it and selects the row `Generate`. No dialog: the designer sets the values in the panel.

### D10. The agent and money

`runStage` of a stage that costs money asks the designer before it sends the event (`2332`, D15). This change gives the question the estimate of `Generate`: `Run <stage> of <file of the asset>? This stage costs money. The price is about $0.03.` The estimate comes from `generatePrice` for a `Generate` stage, and from `cost` of the sidecar for each other stage type. A refusal gives the error result `The designer did not approve the run.` and no input. Each run asks.

The owner decided this for the first version on 2026-12-13: the agent asks before each paid run, with the price.

### D12. Generate more, and "generate until"

The view has the button `Generate more` next to `Generate` when the output holds a picture. It sends the event `run` with `add: true` (D14 of the core design): the new batch is added to the output, and each stage with `each` after it works only on the new pictures. `Generate` with no `add` replaces the output, as before.

The mode "keep going until N pictures reach stage X, with at most M tries or a cost limit" is not in this change. It is planned for the milestone `[WSH] Image stages and image kinds`, with the filter stage types (measure, palette) that give it a use. Its marker issue is #2342. The direction: one click starts the run, the button shows the largest possible price, the reconciler sends each next round as `run` with `add: true` while the output of stage X holds fewer than N pictures and no limit is reached, and it keeps the run in memory only. The money gate of `2332` refuses a send of the reconciler to a `Generate` stage, so #2342 also adds the grant of one click to the gate: a ceiling of tries and of cost, in memory only, which a restart clears (owner, 2026-12-13). This change proves the model that the mode needs: a test runs three rounds of `Generate more` through a filter stage and checks that the pictures that pass collect.

### D13. The stage type Asset

`Asset` comes with Wishem. It does not cost money. Its one setting `asset` is a reference setting with at most one item, which follows a component. Its output is the picture of that item, or no picture. It does not use its input.

- The rule R3 keeps the item at the picture of the followed component, so the stage is out of date and runs again when the result of that asset changes.
- `setReferences` refuses a loop (D6), also for this stage type.
- `Add step` offers it. The menu actions do not change.

### D11. The guide, #2318, and the old topics

- The topic `pixellab` gets the two endpoints, the background job, the price table, and one recorded real answer of each endpoint, each with its source and its date. #2318 corrects the form of `image.base64` before this change.
- The owner decided on 2026-12-13 that this milestone removes the guide topics that the pipeline supersedes. Task 7 removes the topics `generators` and `image-filters`, their tests of the guide text, the system prompt rules that name them, and the option `--topic` of `call-tools.ts`, which only the topic `generators` used.
- `eachImage` and its cache stay in the platform. Their text moves into the topic `tasks`.
- The tests that prove platform behavior with the code of the two topics (the generator against the fake image service, and the chain of three steps with `fast-png`) keep their coverage: the code blocks become fixture files of the tests.
- The chain of targets stays in the platform (a write through a reference, `image-list`, `newAssets`). Only the guide no longer teaches it.

## Interfaces

`@thrashplay/wishem-scripts` (`src/task.ts`):

```ts
export interface TaskOptions {
  readonly timeLimit?: number
  /** After a stop or the time limit, the handler has 10 seconds to return a result, which applies. */
  readonly partial?: boolean
}
```

`@thrashplay/wishem-image-pipeline`:

```ts
export const GENERATE_TYPE: Id

/**
 * Exactly one of `asset`, `picture`, and `keep`. `stage` only with `asset`. `keep` is the name of an item of the setting
 * now: the item stays as it is (its picture, and its note `follows` or `source`) with the name `name`.
 */
export interface ReferenceArg {
  readonly name: string
  /** With no `stage`: the item follows the pipeline component of this image asset. */
  readonly asset?: Id
  /** With `asset`: the item follows this stage of the pipeline of that asset. */
  readonly stage?: string
  readonly picture?: string
  readonly keep?: string
}

// actions
setReferences(state: PipelineState, args: { asset: Id; stage: string; setting?: string; references: readonly ReferenceArg[] }, newId: NewId): Plan
newImageAsset(state: PipelineState, args: { source: 'empty' | 'file' | 'generate'; file?: string; name?: string }, newId: NewId): Plan

export const pipelineCost: (pipeline: PipelineView) => number
export const projectCost: (state: PipelineState) => number
/** The loop that a reference of the component `from` to the component `to` would close, as the IDs of the assets of their pipelines, or no value. */
export const referenceLoop: (state: PipelineState, from: Id, to: Id) => readonly Id[] | undefined


// stages/generate-price.ts (a helper file of the stage and of its view)
export const generatePrice: (
  settings: { width?: number; height?: number; count?: number; references?: readonly unknown[] },
  refine: boolean,
) => number | undefined
```

`workbench-app` (`scripts/pipeline-bytes-routes.ts`): `POST /@wishem/pipeline-bytes?hash=<hash>` copies the bytes of a hash from the product byte storage into the workbench byte storage, for each plan of the page that names a copy. `pagePipelineHost` gets `copyBytes` on this route.

`StageView` gets `references: readonly { setting: string; items: readonly StagePicture[] }[]`, and `PipelineView` gets `cost: number`.

## Main flow

```mermaid
sequenceDiagram
  participant Person
  participant Page
  participant Hub
  participant Run as Task process
  participant Lab as PixelLab

  Person->>Page: Generate (4 pictures, 1 reference)
  Page->>Hub: update/send run
  Hub->>Run: task run of Generate
  loop until 4 pictures
    Run->>Hub: tasks/progress "Picture 2 of 4, 37 s"
    Run->>Lab: POST generate-image-v2
    alt the answer is a background job
      Lab-->>Run: 202 background_job_id
      Run->>Lab: GET background-jobs/id (each 5 s)
    end
    Lab-->>Run: images, usage.usd
  end
  alt a request fails after 2 pictures
    Run-->>Hub: tasks/result 2 pictures, problem
  else the person presses Stop
    Page->>Hub: tasks/stop
    Run-->>Hub: tasks/result the pictures so far, problem (in 10 s)
  else
    Run-->>Hub: tasks/result 4 pictures, spent
  end
  Hub-->>Page: runs, output, spent
```

## Failure Modes

| Failure                                                         | Behavior                                                                                            | Recovery                                               |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| The key `pixellab` is not in the secret store                   | The task fails before a request. The panel shows the callout of the key.                            | The designer adds the key in `Settings`.               |
| A request fails with no picture                                 | The task is `failed` with `The service answered <status>.`                                          | `Generate` again.                                      |
| A request fails after a picture                                 | The run ends with the pictures and `problem`.                                                       | `Generate` again for the other pictures.               |
| A stop, or the time limit                                       | The run ends with the pictures that it has and `problem`.                                           | None needed.                                           |
| The handler does not return in 10 s after a stop                | The task ends as a stop today: `failed`, no writes. The paid pictures of that run are lost.         | The bytes are in the hidden store. No tool reads them. |
| A background job has the status `failed`                        | As a failed request.                                                                                | `Generate` again.                                      |
| An answer holds no picture in a known form                      | As a failed request, with `The answer of the service holds no picture.`                             | Correct `generate-requests.ts`.                        |
| A restart of the workbench during a run                         | The task is `interrupted`. The pictures of the run are lost, and the service still charges the job. | `Generate` again.                                      |
| The output of a followed component has no picture               | R3 writes nothing for that item. The item keeps its picture.                                        | None needed. The next output gives the picture.        |
| A start of a `Generate` task from a source that is not a person | The hub refuses the input (the money gate of `2332`). No request goes to the service.               | None needed.                                           |
| Two runs of one stage                                           | Not possible: one task for each component.                                                          | None.                                                  |

A run is not idempotent: each run asks the service for new pictures and costs money. The reconciler never starts it. `setReferences` and R3 are idempotent.

## Examples

```json
{ "tool": "setReferences", "arguments": { "asset": "a_3f9c21d0-…", "stage": "Generate",
    "references": [{ "name": "hero", "asset": "a_77ab0e12-…" }, { "name": "first try", "picture": "Generate 1.2" }] } }
→ { "ok": true, "seq": 512 }

{ "tool": "setReferences", "arguments": { "asset": "a_77ab0e12-…", "stage": "Generate",
    "references": [{ "name": "ship", "asset": "a_3f9c21d0-…" }] } }
→ error: "references.0.asset: The reference to assets/ship.png makes a loop: assets/hero.png → assets/ship.png → assets/hero.png."

{ "tool": "runStage", "arguments": { "asset": "a_3f9c21d0-…", "stage": "Generate",
    "values": { "refine": "Generate 1.2", "instructions": "make the wings longer" } } }
→ (the designer sees: Run Generate of assets/ship.png? This stage costs money. The price is about $0.08.)
→ { "ok": true, "pipeline": { "cost": 0.4, "settled": true, "stages": [ { "name": "Generate", "spent": 0.4, "output": [
    { "label": "Generate 2.1", "image": "sha256-…", "notes": { "price": 0.08, "from": "Generate 1.2", "prompt": "make the wings longer" } } ] }, … ] } }
```

The request of a reference picture (the form of the proof test, **Unverified** for the product):

```http
POST /v2/generate-image-v2 HTTP/1.1
Authorization: Bearer <key>
Content-Type: application/json

{"description":"a small red ship, side view","image_size":{"width":64,"height":64},"no_background":true,
 "reference_images":[{"image":{"type":"base64","base64":"iVBORw0…","format":"png"},"size":{"width":64,"height":64},"usage_description":"hero"}]}

HTTP/1.1 500 Internal Server Error
→ the task: The service answered 500.
```

## Package Impact

| Package                                 | Published or private | Bump  | Why                                                                                                          |
| --------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-image-pipeline`     | private              | minor | `Generate`, `Asset`, the references, R3, the costs.                                                          |
| `@thrashplay/wishem-update`             | private              | minor | The option `partial`.                                                                                        |
| `@thrashplay/wishem-scripts`            | private              | minor | `TaskOptions.partial`; `stage()` sets it.                                                                    |
| `@thrashplay/wishem-agent`              | private              | minor | `setReferences`, the question of `runStage`, the costs, the guide.                                           |
| `@thrashplay/wishem-workbench-app`      | private              | minor | The reference control, the origin of a picture, the totals, the menu item.                                   |
| `@thrashplay/wishem-fake-image-service` | private              | minor | The new endpoints and modes.                                                                                 |
| Dependents (one changeset, patch)       | private              | patch | `@thrashplay/wishem`, `-construct-manager`, `-command`, `-product-build`, `-three-renderers`, `-trial-game`. |

No published package changes. No package and no dependency is new.

## UI

The look follows the image tab of `2333-image-asset-view`. This change adds parts to the panel of a stage and to the head of the tab.

```
┌ Generate ───────────────────────────────────────────────┐
│ Name [ Generate ]   Generate · costs money               │
│ Picture 2 of 4, 37 s                           [Stop]   │
│ ⚠ 2 of 4 pictures were made: The task was stopped.      │
│ REFERENCES                          [Add a reference ▾] │
│ ┌──┐ [ hero      ]  assets/hero.png            [Remove] │
│ ┌──┐ [ first try ]  Generate 1.2 (fixed)       [Remove] │
│ Prompt  [ a small red ship, side view, like hero      ] │
│ Width [ 64 ] Height [ 64 ]  Number of pictures [ 4 ]    │
│ [x] Transparent background                              │
│ About $0.32 for 4 pictures                              │
│ REFINE                                                  │
│ ┌──┐[x] ┌──┐[ ] ┌──┐[ ]   Instructions [ longer wings ] │
│ About $0.08 for 1 picture                    [Refine]   │
│ PICTURES                                                │
│ ┌──┐ Generate 2.1 [x] In the output                     │
│      "longer wings" · from Generate 1.2 · $0.08         │
│ ┌──┐ Generate 1.2 [ ] In the output                     │
│      "a small red ship…" · references hero · $0.08      │
└─────────────────────────────────────────────────────────┘
 head of the image tab: COST  $0.40
 assets section:        Cost of all images: $1.92
```

- New components in `workbench-app/src/components/`: `ReferenceList`, `ReferencePicker` (a dialog with the image assets, or with the pictures of this pipeline by stage), `PictureOrigin`, `CostLine`. They use `Menu`, `Button`, `TextInput`, `Thumbnail`, `Callout`, and the label style of the header. No new token.
- The view `Generate` uses only the toolkit, as each view of the package.

| Component         | States                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReferenceList`   | empty (`No reference pictures.`); two references of the two kinds; a name that is not unique; an asset that is gone; four references (`Add a reference` disabled); saving; not saved; disabled |
| `ReferencePicker` | the image assets; the pictures of this pipeline; no other asset; an asset that would make a loop (disabled, with the reason)                                                                   |
| `PictureOrigin`   | prompt only; prompt, references, from, and price; no note                                                                                                                                      |
| `CostLine`        | `$0.00`; a value; not shown with no pipeline that costs money                                                                                                                                  |
| View `Generate`   | empty prompt (the price line shows `Write a prompt.`); ready with a price; price not known; no key; working; refine with a selection; refine with no selection (disabled)                      |

- Narrow viewport: at 320 pixels each reference is two lines, and the fields of the size wrap.
- Keyboard and focus: `Add a reference` is a menu button. The picker is a dialog that holds the focus; Enter on a picture adds it and gives the focus to the name field of the new reference; Escape closes it. After `Remove`, the focus goes to the next reference or to `Add a reference`. The price line is a `status` region.

## Risks / Trade-offs

- The request forms of two endpoints rest on the proof test and not on a recorded answer. Task 6 closes this before the stage ships.
- The estimate is a table in a file. The price of the service can change. The real price of each run comes from the answer.
- The option `partial` changes a rule of each task that sets it. Only `stage()` sets it. A handler that does not read the signal behaves as before.
- A long run is lost at a restart of the workbench, and the service charges it (#2344).
- A run of `Generate` with an empty size makes pictures of 64 by 64 pixels, also when the pipeline has a different size. The pipeline component then crops or pads. The designer sets the size of the stage.
- The agent asks before each paid run. A wish with many runs asks many times. A spend limit, and a run that survives a restart of the workbench, are in the draft issue #2344 and not in this design.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- No automatic test calls PixelLab. Each test of `Generate` uses the fake image service on a port that it gets from the system (not 4771 to 4773, and not a port of `docs/flow/ports.md`).
- A test of the option `partial` uses the fake runner and real timers with a limit of at least 3 times the expected time, and a hold point in the handler, never a fixed wait.
- A test of R3 uses the real hub of the reconciler tests and waits on `idle()`.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- Each new specimen of the style guide is in the axe test of its file. Only CI compares screenshots.
- The real answers of the service are recorded in Task 6, one call for each endpoint at the smallest size (the owner permitted the two calls), with the key `pixellab` of the secret store of the machine. The task never prints or stores the key. No key and no picture of the call goes into the repository. Only the keys of the JSON answer, the status, and the date go into the topic.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot. The UI steps run only at the gate.

1. Run `pnpm --filter @thrashplay/wishem-update exec vitest run src/tasks.partial.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run src/generate.test.ts src/references.test.ts src/cost.test.ts`. Result: each test passes.
3. Start the fake image service with the option `--sequence` on a free port, and set the secret `pixellab` to a test value of 8 characters in a temporary secret store (`WISHEM_SECRETS_FILE`). Make a new project and start the workbench.
4. Open `Add image` and select `Generate image...`. Result: the image tab of a new asset opens, with the stages `Generate` and `Result`, and a magenta picture.
5. In the panel of `Generate`, set `service` to the address of the fake service (the setting row below the view), type the prompt `a red ship`, set `Number of pictures` to 4, and press `Generate`. Result: the progress shows, then four pictures with the labels `Generate 1.1` to `Generate 1.4`, each in the output. The picture of the asset is the first. The head of the tab shows a cost.
6. Clear three check boxes `In the output`. Select the row `Result`. Result: one input, and the picture of the asset is that picture.
7. Import `hero.png`. In `Generate`, add the reference `An image asset...` > `hero` with the name `hero`. Press `Generate`. Result: the log of the fake service shows one request to `generate-image-v2` with one reference with `usage_description` `hero`.
8. Replace the picture of the asset `hero` (drop a different file on its file stage). Result: the row `Generate` shows `Out of date`, and the reference shows the new picture.
9. Select one picture in `Refine`, type `longer wings`, and press `Refine`. Result: the request goes to `edit-images-v2`, and the new picture shows `from Generate 2.1`.
10. Start a run of 4 pictures with the fake service in the mode `hold`, and press `Stop` after the second picture. Result: two new pictures, and the problem `2 of 4 pictures were made: The task was stopped.`

Steps 4 to 10 are the browser test `tests/generate.guide.spec.ts`.
