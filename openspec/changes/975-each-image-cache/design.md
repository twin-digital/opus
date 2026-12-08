## Context

A task (#948) runs in a task process, a child of the workbench process (or of the Wishem command process, or of the product process of a build). `runTask` of `@thrashplay/wishem-update` builds the context of the task. `serveTasks` of `@thrashplay/wishem-construct-manager` (`src/task-process-child.ts`) is the one caller of `runTask`. It keeps each loaded script set by its digest. A set from a scripts folder has one digest for each script (`ScriptSet.digests`): the digest of the script file, its sidecar, and the helper files of the folder. A set from a bundle (a product build) has no digests.

An `image-list` field (#973) holds items `{ image, candidate?, notes }`. A write through a reference replaces the whole list, and a list that is equal to the list of the target gives no write. A write `through` of a task result sends `changed` to its target, and a write that enters its own path fails the task (#1264). A rewind and a replay apply the recorded task results and run no task (#949).

`proposal.md` gives the change. `design-record.md` holds the alternatives.

## Goals / Non-Goals

Goals: each feature of #975 (see `proposal.md`).

Non-Goals: an image API of the platform; the batch size and the list setting of a generator (#974); the topic `generators` (#1258); a view of a chain; a persisted cache.

## Decisions

### D1. eachImage is a member of the context of a task

`eachImage(items, fn, options?)` is a member of `TaskContext`, as `bytes` and `fetch` are. The cache key needs the script, its digest, the props of the mark, and the byte services, and only the context has them. A script imports no new value: `task` stays the one value import of `@thrashplay/wishem-scripts`. A pure handler has no `eachImage`.

- `items`: the list of an `image-list` prop, or `undefined` (the same as `[]`).
- `fn(image)`: gets the bytes of one item. It can be `async`. It gives an `ImageResult`: `image` (new bytes), `notes` (notes to add), and `drop` (the reason to drop the item). `{}` keeps the item as it is.
- `options.mediaType`: the media type of each new image. Default `image/png`.
- The result is a new list in the order of `items`. Each item keeps `candidate`. Its `notes` are the input notes with the notes of the result over them (a note of the same name is replaced). With `drop`, the item keeps its image and gets the note `dropped` with the reason. With `image`, `eachImage` puts the bytes with `bytes.put` and the item gets the new hash.
- An input item that has the note `dropped` goes into the result as it is. `fn` is not called for it, and it is not counted.
- `eachImage` works on the items one at a time, in order. Before each item, when the signal of the task is aborted, it rejects with `The task was stopped.`
- `fn` gets only the bytes. It does not get the notes or the candidate of the item, so the cache key needs only the image hash.

`eachImage` rejects with a `TypeError`, and the task fails with its text, when a result of `fn` is not correct:

| Case                                                             | Text                                                                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| not an object                                                    | `The function of eachImage gave a value that is not an object.`                       |
| `image` that is not a `Uint8Array`                               | `The image of a result of eachImage is not a Uint8Array.`                             |
| `drop` that is not a string of at least one character            | `The drop of a result of eachImage is not a text.`                                    |
| both `image` and `drop`                                          | `A result of eachImage gives image or drop, not both.`                                |
| `notes` that is not a plain object                               | `The notes of a result of eachImage are not an object.`                               |
| a note named `dropped`                                           | `The note "dropped" is reserved. Give drop to drop an image.`                         |
| a note value that is not a string, a finite number, or a boolean | `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.` |

`eachImage` does not check the name of a note. The validation of the model refuses the write of a list that has a note with an empty name.

An item whose bytes `bytes.get` does not give makes `eachImage` reject with `The bytes of the image <hash> are not in the store.` An error that `fn` throws, or a rejection of `bytes.put`, rejects `eachImage` with that error. The failed item does not go into the cache.

### D2. The cache

One cache for each task process (D5). The key is the JSON text of this list: the script name, the digest of the script, the event type of the mark, the index of the call of `eachImage` in the run (0 for the first call), the media type, the hash of the input image, and the pairs of a prop name and its value in the mark, sorted by name, for each prop of the mark whose field type is not `image-list` and not `component`. The key is the exact text, not a hash, so two keys never collide. The event type and the call index separate two calls in one script.

- A value holds the result of `fn`: the new hash and its bytes, or no new image, the added notes, and the drop reason.
- **A hit** does not call `bytes.get` and does not call `fn`. With a new image, it calls `bytes.put` with the bytes of the value. The put makes sure that the byte index has the hash, also after a rewind removed its entry, and it decodes nothing. With no new image, it calls nothing.
- **A miss** runs `fn` and stores the value after the item is done.
- **Limits**: at most 4096 values and at most 64 MiB of bytes. A hit makes the value the most recent. When a limit is passed, the least recent values go. A value whose bytes are larger than 64 MiB is not kept.
- **No digest, no cache**: when the set of the script has no digest for its name (a bundle of a product build), `eachImage` runs `fn` for each item and keeps nothing.
- **Life**: the cache is in the memory of the task process. A new task process starts with an empty cache: after a restart of the workbench, after the process ended, and in each other process. A change of the installed version of a package needs a restart (the `restart` list of #970), and the restart empties the cache. The key does not hold package versions.
- **Replay**: a rewind and a replay run no task, so they never read or fill the cache.
- **The rule for `fn`**: the result of `fn` must depend only on the image and the option fields. `fn` must not read `ref`, the event values, a secret, the clock, or `Math.random`. The topic gives this rule. The cache cannot see such a value.

### D3. The counts in the line of a run

`runTask` counts the items of all `eachImage` calls of the run: `run` (calls of `fn`) and `cached` (hits). A successful outcome of a run that called `eachImage` holds `images: { run, cached }`. The task runner prints `the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)` in place of `... ended` for such a run. A run that did not call `eachImage`, and a failed run, print the line as before. The counts are not in the record and not in the part `tasks`. In a running workbench, only this line shows a hit or a stale value to a person or a test.

### D4. The empty list (question 1 of #492)

A measure step keeps each item in the list and marks the dropped ones. So each later panel shows each image, and a dropped image shows its reason in its notes. A select step looks only at the items with no note `dropped`. When it has no such item (also for `[]` or no value), it throws `No image to select: the list has no image that is not dropped.` The task of the select step is then `failed` with that text. A view of the step shows it with `TaskStatus` of #951. The step pushes nothing, so the asset of the product keeps its last image. No new mechanism is needed. The topic `image-filters` gives this rule.

### D5. The task process holds the cache

`serveTasks` makes one cache with `createImageCache()` at its start. For each run it gives `runTask` the service `images: { cache, version }`, where `version` is `set.digests[name]`, or no service when the set has no digest for the name. The `done` message carries `images` of the outcome. `guardedOutcome` (`task-process.ts`) is the one code change for the counts after `done`: it keeps `images` in a success outcome when it holds two non-negative integers `run` and `cached`, and drops it otherwise. The guard drops `images` when it holds the value of a secret. The relays of a task outcome post it as it is, so they do not change. The architecture document and the README of `construct-manager` give the cache of the task process.

### D6. The topic image-filters

The file `agent/guide/image-filters.md` has the title `# Image filters` and these sections, in order:

1. A summary paragraph: a step of a chain of images, its three forms, and `eachImage`.
2. `## A step`: the content of the scenario "A step and its items" of the guide spec. The agent writes each step from a wish. The platform does not define "the best".
3. `## The items`: the item part of the same scenario.
4. `## The push chain`: the generator of Image generation, and the scenarios "The push chain", "The runs of a chain", and "A cycle of targets" of the guide spec. See the topic `tasks`.
5. `## eachImage`: D1, D2, and D3 in the words of an agent: the signature, the result of `fn`, the note `dropped`, the errors, the cache key, a hit, the life of the cache, the replay, the rule for `fn`, and the line with the counts. The rule for `fn` names its difference from the topic `tasks`: a task can read the clock and `Math.random` because its result is recorded, but `fn` cannot, because a hit gives the stored result again.
6. `## PNG files`: add the package with `addPackage` (`name` `fast-png`, `range` `^8.0.0`, `side` `workbench`). `decode(bytes)` gives `width`, `height`, `channels`, `depth`, and `data`. `encode({ width, height, data, channels, depth })` gives the bytes. A step checks `channels === 4 && depth === 8` before it reads pixels. A script has no `Buffer`.
7. `## A repair step`: the example `Snap`, and the field list of its type.
8. `## A measure step`: the example `Fill`, and the field list of its type.
9. `## A select step`: the example `Best`, the field list of its type, and the empty list of D4.

Each example is one `ts` block whose first line is `// fixture package`, so `guide-examples.test.ts` skips it, and `guide-check.test.ts` checks it against the real `fast-png`. Each imports `task` and the types `ImageListItem` and `Script` from `@thrashplay/wishem-scripts`, has a `Props` interface and a `Refs` interface, uses `Script<Props, never, Refs>`, and has one task on `changed`:

- `Snap` (repair). Fields `images` (`image-list`), `palette` (`string`: colors `#rrggbb` split by spaces or commas), and `target` (`component`, requires `images` of the type `image-list`). For each pixel with alpha above 0, it takes the nearest palette color (the smallest sum of the squared channel differences; the first color wins a tie). It counts the pixels that change. It gives `{ notes: { snapped } }` when no pixel changes, and else `{ image: encode(...), notes: { snapped } }`. An image that is not RGBA with 8 bits, or an empty palette, gives `{}`.
- `Fill` (measure). Fields `images`, `minFill` (`number`, a share from 0 to 1, default 0.6), and `target`. `fill` is `Math.round(100 * share)`, where `share` is the share of the pixels with alpha above 0. `<m>` is `Math.round(100 * minFill)`. When `fill` is below `<m>`, it gives `{ drop: 'fill <fill> % is below <m> %', notes: { fill } }`, else `{ notes: { fill } }`. An image that is not RGBA with 8 bits gives `{}`: it passes unchanged, with no note and no drop.
- `Best` (select). Fields `images` and `target` (`component`, requires `image` of the type `bytes`). Among the items with no note `dropped`, it takes the item with the smallest number note `snapped`. An item with no such note counts as the largest, and the first item wins a tie. It returns `{ through: { target: { image: item.image } } }`. With no item, it throws the text of D4.

The topic `tasks` gets one item in its list of the context: `` `eachImage`: `eachImage(items, fn, options?)` runs `fn` on each image of a list, with a cache. See the topic `image-filters`. `` The system prompt gets one line after the line of the topic `tasks`: `- Read the topic \`image-filters\` before you write a step of a chain of images (a repair, a measure, or a select).`

### D7. The tests of the topic

- `guide-check.test.ts` gets a describe `the ts examples of guide/image-filters.md`. It makes a project with `makeProject`, and copies the real `fast-png` and its dependencies `fflate` and `iobuffer` (resolved from the agent package) into the pnpm layout of the project for the side `workbench`. It checks the three blocks, in order, with three fixtures (the fields of D6) and the folder `workbench/scripts`. A copy of `Snap` that writes a `string` into `images` of the target fails the check.
- `guide-topics.test.ts`: `TOPICS` gets `image-filters` after `assets`. A describe checks the sections of D6 in order, the names `eachImage`, `dropped`, `changed`, `fast-png`, `addPackage`, and the texts of D1, D3, and D4.
- Each test that lists the topic names (for example the text `The topics are: ...` of `guide-pixellab.test.ts`) gets `image-filters`.
- `system-prompt.test.ts` checks the line of D6.

### D8. The chain test with real processes

The fixture `workbench-app/tests/fixtures/image-filters/` is a project: `pnpm-workspace.yaml`, `workbench/package.json` (the dependency `fast-png` `^8.0.0`), `workbench/model/` with five entities, and `workbench/scripts/` and `workbench/views/`.

| Entity | Component ID                             | Fields                                                             |
| ------ | ---------------------------------------- | ------------------------------------------------------------------ |
| Source | `c_97500000-0000-4000-8000-000000000001` | `service` (empty), `count` 2, `images` (no value), `target` = Snap |
| Snap   | `c_97500000-0000-4000-8000-000000000002` | `images`, `palette` `#3b82f6 #ef4444`, `target` = Fill             |
| Fill   | `c_97500000-0000-4000-8000-000000000003` | `images`, `minFill` 0.2, `target` = Best                           |
| Best   | `c_97500000-0000-4000-8000-000000000004` | `images`, `target` = Sprite                                        |
| Sprite | `c_97500000-0000-4000-8000-000000000005` | `image` (`bytes`, accepts `image/png`)                             |

`Source` declares the secret `fake-image` and has a task `generate`. It asks the service `count` times, one request after the other, puts each PNG, writes its own `images` as the old list and the new items (the list setting **all**), and pushes the same list through `target`. Its view `Source.tsx` has a `Generate` button and `TaskStatus`. The fixture holds the sidecars and the generated `*.script.gen.ts` of `Snap`, `Fill`, and `Best`, and no code of them.

`src/start.image-filters.guide.test.ts` copies the fixture to a `mkdtemp` folder, writes the three `ts` blocks of `image-filters.md` (from `GUIDE_FOLDER` of `@thrashplay/wishem-agent`, with the first line removed) as `Snap.ts`, `Fill.ts`, and `Best.ts`, and copies the real `fast-png`, `fflate`, and `iobuffer` into the pnpm layout of the folder, so no link leaves the project. It writes the key into the secret store with `createSecretStore`, starts the fake service with `images: 'sequence'`, and starts `scripts/start.ts` in its own process group, as `start.tasks-milestone.guide.test.ts` does. It then does steps 3 to 9 of the test guide through the link, and checks each line, field, and request count of the steps. It kills each process group and removes the folder in `afterEach`, also after a failure.

## Interfaces

`@thrashplay/wishem-scripts` (`src/task.ts`, exported from `src/index.ts`):

```ts
export interface ImageListItem {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

export interface ImageResult {
  readonly image?: Uint8Array
  readonly notes?: Readonly<Record<string, string | number | boolean>>
  readonly drop?: string
}

export interface EachImageOptions {
  readonly mediaType?: string
}

export type EachImage = (
  items: readonly ImageListItem[] | undefined,
  fn: (image: Uint8Array) => ImageResult | Promise<ImageResult>,
  options?: EachImageOptions,
) => Promise<ImageListItem[]>

export interface TaskContext<E, R, S> {
  // ...the members of today
  readonly eachImage: EachImage
}
```

`@thrashplay/wishem-update` (`src/each-image.ts`, exported from `src/index.ts` and `run-task`):

```ts
export interface ImageCacheValue {
  readonly image?: { readonly hash: string; readonly bytes: Uint8Array }
  readonly notes: Readonly<Record<string, string | number | boolean>>
  readonly drop?: string
}

export interface ImageCache {
  get(key: string): ImageCacheValue | undefined
  set(key: string, value: ImageCacheValue): void
}

export const createImageCache: (limits?: { entries?: number; bytes?: number }) => ImageCache

export interface ImageCounts {
  readonly run: number
  readonly cached: number
}

// TaskServices gets one optional member:
//   images?: { cache: ImageCache; version: string }
// TaskOutcome becomes:
export type TaskOutcome = { result: Record<string, unknown> | undefined; images?: ImageCounts } | { error: string }
```

`@thrashplay/wishem-construct-manager`: `FromTaskProcess` `done` carries the outcome with `images`. No new export.

## Data Model

New types: `ImageResult`, `EachImageOptions`, `ImageCacheValue`, `ImageCounts`. `ImageListItem` is the script form of `ImageItem` of `core`. Modified: `TaskContext`, `TaskServices`, `TaskOutcome`.

```mermaid
classDiagram
  TaskContext : eachImage()
  ImageListItem : image
  ImageResult : image
  ImageCache : get()
  ImageCache : set()
  ImageCacheValue : image
  TaskOutcome : images
  TaskContext --> ImageListItem : reads and gives
  TaskContext ..> ImageResult : fn gives
  TaskContext --> ImageCache : one for each task process
  ImageCache "1" o-- "0..4096" ImageCacheValue
  TaskContext ..> TaskOutcome : counts
```

## Sequence

```mermaid
sequenceDiagram
  participant TR as task runner (hub process)
  participant P as parent of the task process
  participant TP as task process (runTask, cache)
  participant BS as byte store and index
  TR->>P: run task (mark of Snap)
  P->>TP: run
  loop each item, in order
    alt item has note dropped
      TP->>TP: keep the item, no count
    else cache hit
      TP->>P: bytes-put (cached bytes), only with a new image
      P->>BS: store, add the entry when missing
    else miss
      TP->>P: bytes-get (input hash)
      P-->>TP: bytes, or none: reject
      TP->>TP: fn(bytes); TypeError on a bad result
      TP->>P: bytes-put (new bytes), only with a new image
    end
  end
  TP->>P: done { result, images: { run, cached } }
  P->>TR: outcome
  TR->>TR: tasks/result; line "ended (eachImage: ...)"
```

A rejection (an error of `fn`, a bad result, a failed get or put, a stop) sends `done` with `{ error }`. The task is `failed`, and no write applies.

## Examples

The terminal of the workbench for the chain of D8, after the change:

```text
wishem: the task generate of c_97500000-0000-4000-8000-000000000001 started
wishem: the task generate of c_97500000-0000-4000-8000-000000000001 ended
wishem: the task changed of c_97500000-0000-4000-8000-000000000002 started
wishem: the task changed of c_97500000-0000-4000-8000-000000000002 ended (eachImage: 2 run, 2 from the cache)
wishem: the task changed of c_97500000-0000-4000-8000-000000000004 failed: No image to select: the list has no image that is not dropped.
```

## Failure Modes

| Failure                                             | Behavior                                                        | Recovery                                     |
| --------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------- |
| `eachImage` rejects (D1)                            | the task is `failed` with the text; no write                    | correct the script, or push the list again   |
| A stop, the time limit, or a rewind during the loop | rejects before the next item; the outcome of #949 applies       | none needed                                  |
| The task process ends                               | the open task fails (#949); the next process has an empty cache | none needed                                  |
| A hit after a rewind removed the byte index entry   | the put of the cached bytes adds the entry again                | none needed                                  |
| A cache limit is passed                             | the least recent values go; later items run `fn`                | none needed                                  |
| `fn` reads a value outside the key (D2)             | a hit gives an old result                                       | the topic forbids it; change an option field |
| A malformed `images` in `done`                      | the parent drops `images`; the line has no counts               | none needed                                  |

`eachImage` is idempotent for the model: the same items, options, and code give the same list. A put of the same bytes gives the same hash and at most one `bytes/add`. A repeated write of an equal list gives no write.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                       |
| -------------------------------------- | -------------------- | ----- | ----------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private              | minor | the types of `eachImage` and `TaskContext.eachImage`                                      |
| `@thrashplay/wishem-update`            | private              | minor | `eachImage` in `runTask`, `createImageCache`, the counts in the line                      |
| `@thrashplay/wishem-construct-manager` | private              | minor | the task process keeps the cache and passes the counts                                    |
| `@thrashplay/wishem-agent`             | private              | minor | the topic `image-filters`, the pointers, the tests; devDependency `fast-png`              |
| `@thrashplay/wishem-workbench-app`     | private              | patch | depends on the changed packages; the fixture and the chain test; devDependency `fast-png` |
| the other dependents (see below)       | private              | patch | they depend on `scripts`, `update`, `construct-manager`, or `agent`                       |

The other dependents: `@thrashplay/wishem`, `wishem-bench`, `wishem-command`, `wishem-docs-check`, `wishem-pixi-page`, `wishem-product-build`, `wishem-renderer-godot`, `wishem-renderer-react`, `wishem-sample-product`, `wishem-three-renderers`, and `wishem-workbench`.

Changesets: `975-01` scripts minor (the types); `975-02` update minor (`eachImage` and its cache); `975-03` update minor (the counts in the line); `975-04` construct-manager minor (the cache of the task process); `975-05` agent minor (the topic `image-filters`); `975-06` agent patch (the pointers of `tasks` and of the system prompt); `975-07` patch of `workbench-app` and the other dependents. No published package changes. `fast-png` is added to the catalog of `pnpm-workspace.yaml`. No import between Wishem packages changes, so `render.mjs` gives the same files.

## The test guide

The expected results of step 1 and the start lines of step 3 come from a real run on the base commit. Each other expected result is the result after the change. `<SOURCE>`, `<SNAP>`, `<FILL>`, `<BEST>`, and `<SPRITE>` are the component IDs of D8. `<H0>` and `<H1>` are `FAKE_PNG_HASHES[0]` and `FAKE_PNG_HASHES[1]` of the fake image service (a blue and a red square). Run each command from the root of the repository. The folder `/tmp/t975` must not exist at the start.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Run `mkdir -p /tmp/t975`. In a second terminal, run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --sequence --log /tmp/t975/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`.
2. Run `cp -r nodejs/wishem/workbench-app/tests/fixtures/image-filters /tmp/t975/project`. Copy the three `ts` blocks of `nodejs/wishem/agent/guide/image-filters.md`, with no first line, to `/tmp/t975/project/workbench/scripts/Snap.ts`, `Fill.ts`, and `Best.ts`. Run `pnpm install --dir /tmp/t975/project`. `/tmp/t975/project/workbench/node_modules/fast-png` exists.
3. Run `cp -r nodejs/wishem/sample-product/model /tmp/t975/product`. The page shows the product panel only with a product. Run `WISHEM_SECRETS_FILE=/tmp/t975/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t975/project/workbench/model --scripts /tmp/t975/project/workbench/scripts --views /tmp/t975/project/workbench/views --product /tmp/t975/product --port 0 --hub-port 0`. It prints `wishem: link at ws://127.0.0.1:<port>/link` and `wishem: workbench at http://127.0.0.1:<port>/`, and no line of a failed load. Open the page, and select `Workbench` in `Model`. Select the entity `Source`, open the panel of the type `Source`, type `fake-key-5f2c` in `Key of fake-image`, and save it. Go back to the product panel, and set `service` of `Source` to `http://127.0.0.1:<port of step 1>/v2/create-image-pixen`.
4. Click `Generate` in the view of `Source`. The terminal shows `the task changed of <SNAP> ended (eachImage: 2 run, 0 from the cache)`, the same counts for `<FILL>`, and `the task changed of <BEST> ended`. The row `images` of `Best` shows 2 images with the notes `fill 25` and `snapped 0`. `image` of `Sprite` is `<H0>`. `/tmp/t975/fake.log` has 2 lines.
5. Click `Generate` again. The terminal shows `the task changed of <SNAP> ended (eachImage: 2 run, 2 from the cache)` and `the task changed of <FILL> ended (eachImage: 2 run, 2 from the cache)`. The row `images` of `Best` shows 4 images. The notes `snapped` are 0, 0, 256, and 256. `image` of `Sprite` is still `<H0>`. `/tmp/t975/fake.log` has 4 lines.
6. Set `palette` of `Snap` to `#ef4444 #22c55e`. The terminal shows `the task changed of <SNAP> ended (eachImage: 4 run, 0 from the cache)`, then `the task changed of <FILL> ended (eachImage: 2 run, 2 from the cache)` and `the task changed of <BEST> ended`. The notes `snapped` of `Best` are 256, 0, 0, and 256. `image` of `Sprite` is `<H1>`. `/tmp/t975/fake.log` has 4 lines.
7. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <SNAP> --url <the URL of the line "wishem: link at">`. It prints `rewound to ...` and `replayed to ...`, and exits with 0. The terminal of the workbench shows no new line `the task ... started`. `image` of `Sprite` is `<H1>`. `/tmp/t975/fake.log` has 4 lines.
8. Set `minFill` of `Fill` to `0.6`. The terminal shows `the task changed of <FILL> ended (eachImage: 4 run, 0 from the cache)` and `the task changed of <BEST> failed: No image to select: the list has no image that is not dropped.` Each of the 4 images of `Best` has the note `dropped` `fill 25 % is below 60 %`. `image` of `Sprite` is still `<H1>`.
9. Stop the workbench with Ctrl+C, and run the command of step 3 again. Open the page of the new line `wishem: workbench at`. No line `the task ... started` shows. `image` of `Sprite` is `<H1>`. Set `minFill` of `Fill` to `0.2`. The terminal shows `the task changed of <FILL> ended (eachImage: 4 run, 0 from the cache)`, because the new task process has an empty cache, and `the task changed of <BEST> ended`. `image` of `Sprite` is `<H1>`. `/tmp/t975/fake.log` has 4 lines.

Automated tests: `src/start.image-filters.guide.test.ts` of `workbench-app` does steps 3 to 9 at the data level (D8). It replaces the page actions with link inputs and the key entry with a write of the secret store. `guide-check.test.ts` of `agent` covers the type check of step 2. Unit tests of `update` and `construct-manager` cover D1, D2, D3, and D5.

## Other work and open bugs

- #1358 (PR #1418, open). The change that merges second keeps the text of both, and does these actions:
  - `agent/prompt/system.md`: this change adds a line after the line of the topic `tasks`, and #1418 rewrites the next line (secrets). The two hunks conflict. Keep both lines.
  - `agent/guide/tasks.md`: this change adds an item at the end of the context list, and #1418 rewrites the last item (`secrets`) and other parts of the topic. Keep the `secrets` item of #1418, then the `eachImage` item.
  - `agent/src/guide-check.test.ts`: #1418 changes the `describe.each` to a form with `name`. The new `describe` of this change follows the form on `main`.
  - `guide-topics.test.ts`, `system-prompt.test.ts`, and `guide-pixellab.test.ts`: keep the checks of both.
  - `workbench-app/README.md`: each change adds a section (#1418 before "Start the style guide"). Keep both.
  - The spec: #1418 modifies the requirement "The topic tasks gives a task handler and its context" with a list of the context members that has no `eachImage`. Add `eachImage` to that list. When this change is second, its delta spec modifies that requirement from the text of `main`.
  - The topic `tasks` says that a task can read the clock and `Math.random`. The rule for `fn` names this difference and its reason (D6 item 5).
- #1258 (open, no pull request): adds the topic `generators` and its example. It meets this change at the topic lists of `guide-topics.test.ts` and of `guide-pixellab.test.ts`, at the system prompt, and at `guide-check.test.ts`. The topic `image-filters` names the generator of Image generation and not the topic `generators`. #1258 can add a link to `image-filters`.
- #974 (open): the batch size and the list setting of a generator. The fixture `Source` of D8 has its own list setting **all**, so the chain test does not need #974.
- Bug #1058 (a list value with `toJSON` or a Proxy in the result of a handler ends the process): it is about the result of a pure handler. `eachImage` builds new plain items, and a task result still passes the JSON check of `runTask`. This change does not fix #1058 and does not make it worse.
