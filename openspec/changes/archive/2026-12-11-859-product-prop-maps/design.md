# Design

## Context

- `generateViewTypes` of `@thrashplay/wishem-renderer-react/view-types` (`renderer-react/src/view-types.ts`) reads each `*.view.json` of one folder. It writes the prop map of a sidecar with no `props` (#842), and it writes, changes, and removes the `*.view.gen.ts` files.
- `keepViewTypesCurrent` of `workbench-app/scripts/start.ts` runs the generator on the workbench views. It reads the definitions of the part `store` through an output port of the hub. It runs at the start, after each change of the definitions, and after each change of a sidecar (the Vite watcher and one `fs.watch`). `viewTypes: false` and `--no-view-types` turn it off.
- With `--product` and `--product-views`, the hub holds the product model in the part `product`. No keeper runs for the product views folder.
- `wishem workbench` (`workbench-archive/src/launcher/workbench.ts`) calls `runWorkbench` with `productViews` (`product/views/react` of the project), `viewTypes: false`, and `writeViews: false`. `viewTypes: false` keeps the installed workbench views unchanged.
- A product views folder has no `.view.gen.ts` file. The sample product has none, and a project cannot import a generated type (#733).
- Open bug #1761: the lint of `workbench-archive` fails before its own build. Task 3 runs the build before the lint. This change does not correct #1761.
- Open bug #1850: the installed workbench gives the agent no folder for workbench views. This change does not change that behavior.

## Goals / Non-Goals

**Goals:**

- While the workbench runs, each product sidecar with no prop map gets its prop map, with `start --product-views` and with `wishem workbench`.
- No person writes a prop map by hand. The designer guide says so.

**Non-Goals:**

- `.view.gen.ts` files of the product views (#733).
- The prop maps of product scripts.
- An option that turns off the keeper of the product views.

## Decisions

### D1: The generator option `types`

`ViewTypesOptions` gets `types?: boolean`, default `true`. With `types: false`:

- The generator writes the prop map of each sidecar with no `props` whose component type has a definition, as it does now (for each kind).
- It writes no `.view.gen.ts` file, changes none, and removes none. A `.view.gen.ts` file in the folder stays as it is.
- A React sidecar whose component type has no definition gives the warning `<sidecar>: the component type <id> has no definition, so the prop map is not written` when it has no `props`, and no warning when it has `props`. This is the rule of the other kinds now.
- With `check: true`, a sidecar with no `props` is not current, no `.view.gen.ts` file is not current, and no file changes.
- Each other warning and error is the same as with `types: true`.
- `command` stays required. No file names it.

Reason: one generator keeps one rule for a new map. The keeper of the product does not write files that no project can use.

### D2: One keeper function for two folders

`keepViewTypesCurrent` gets two more options: `part: 'store' | 'product'` and `types: boolean`. It reads the definitions from `port.read()[part]`. When that part has no `definitions` array, the run is skipped and prints nothing. The keeper of the workbench views uses `part: 'store'` and `types: true`, and stays as it is.

`startWorkbench` starts a second keeper when `product` and `productViews` are both set: `part: 'product'`, `types: false`, `views: resolve(productViews)`, and `log: productLog`. So each line starts with `wishem: product: `. `viewTypes` does not turn it off. The two keepers have their own output port (`view-types` and `product-view-types`). `close()` stops both, before the agent closes.

### D3: The installed workbench needs no new code

`wishem workbench` already gives `productViews`. D2 starts the keeper of the product for it. `viewTypes: false` still keeps the installed workbench views unchanged. The change in `workbench-archive` is a guide test and the designer guide.

### D4: The designer guide

In "Where each part of your product goes" of `nodejs/wishem/docs/designer-guide.md`:

- Replace ``A sidecar with no `props` entry gives an error.`` with: "While the workbench runs, it writes the prop map of each sidecar that has no `props` entry. It makes one name for each field, from the label of the field. It does not change a map that exists."
- Remove the sentence `The installed \`wishem\` command has no generator for the map. Write the map by hand until issue #733.`
- Keep the sentence about #733 and the types of the props.

## Interfaces

Package `@thrashplay/wishem-renderer-react`, entry `view-types`:

```ts
export interface ViewTypesOptions {
  definitions: readonly ComponentTypeDefinition[]
  views: string
  command: string
  check?: boolean
  /**
   * Write the `.view.gen.ts` files. `false`: write only the prop maps of the sidecars. Default `true`.
   */
  types?: boolean
  beforeSidecarWrite?: (file: string) => void | Promise<void>
}
```

Package `@thrashplay/wishem-workbench-app`, `scripts/start.ts` (not exported):

```ts
interface KeeperOptions {
  hub: Hub
  server: ViteDevServer
  views: string
  log: (line: string) => void
  part: 'store' | 'product'
  types: boolean
}
```

## Failure modes

| Failure                                                                    | Behavior                                                                                                   | Recovery                                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| The product model has no definition of the component type of a new sidecar | Warning line `wishem: product: warning: <sidecar>: ... so the prop map is not written`. The sidecar stays. | The keeper runs again when the definitions change, and then writes the map. |
| Two labels give one name                                                   | Error line of the generator. The workbench keeps running.                                                  | The person changes a label. The next run writes the map.                    |
| The sidecar changes during the run                                         | Error line `... the file changed while the generator ran, so the prop map is not written`.                 | The change of the sidecar starts one more run.                              |
| The sidecar is not valid JSON                                              | Error line of the generator.                                                                               | The next save of the sidecar starts a run.                                  |

Each run is idempotent: a sidecar with `props` is not changed. One run is active at a time, and a request during a run starts one more run (the rule of the keeper now).

## Examples

A person adds `Hero.view.json` with `{ "kind": "react", "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d" }` while the `start` script runs with the sample product (Step 2 of the test guide), and the type `Counter` has the field `count`:

```
wishem: product: changed Hero.view.json: added count
```

The same sidecar with a component type that the product does not define:

```
wishem: product: warning: Hero.view.json: the component type ct_00000000-0000-4000-8000-000000000000 has no definition, so the prop map is not written
```

## Package Impact

| Package                                    | Published | Bump  | Why                                                                                    |
| ------------------------------------------ | --------- | ----- | -------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-renderer-react`        | published | minor | New option `types` of `ViewTypesOptions`. Not breaking.                                |
| `@thrashplay/wishem-workbench-app`         | private   | minor | The keeper of the product views.                                                       |
| `@thrashplay/wishem` (`workbench-archive`) | private   | patch | The guide test, and the designer guide in the archive. Depends on both packages above. |

## Rules of the tests

- Write each test first, and show the failing run.
- A test with real processes has its own limit for each wait, at least 3 times the expected time, and below the test limit. It leaves no process and no temporary folder.
- A test that adds a sidecar uses a copy of the product views folder, never the folder of `sample-product`.
- Five runs of each new test with real processes before the review: 3 plain runs and 2 with `under-load.mjs`. The report gives each result line.

## The test guide

The expected results are the results after the change.

### Step 1: the generator option

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-renderer-react exec vitest run src/view-types.test.ts -t "types false"`. Result: the tests of `types: false` pass. Automated in `renderer-react/src/view-types.test.ts`.

### Step 2: the start script with --product-views

Run from the root of the repository:

```bash
D=$(mktemp -d) && cp -r nodejs/wishem/sample-product/{model,scripts,views} "$D"/
pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views/react" --port 0 --hub-port 0
```

2. Write `{ "kind": "react", "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d" }` (the type `Counter`) to `$D/views/react/Hero.view.json`. Result: the terminal shows `wishem: product: changed Hero.view.json: added count`. The file holds the prop map of the field `count`, with an indent of two spaces. `ls "$D/views/react"` shows no `.view.gen.ts` file.
3. Write a sidecar `Ghost.view.json` with the component type `ct_00000000-0000-4000-8000-000000000000`. Result: the warning line of D1 with the prefix `wishem: product: `, and the file does not change.
4. Copy the definition file of `Counter` (`ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json`) to `$D/model/definitions/ct_00000000-0000-4000-8000-000000000000.json`, with that ID as its `id`, a new field ID, and the label `Ghost`. Result: `Ghost.view.json` gets its prop map with no restart.
5. Stop with Ctrl+C and start again. Result: no line names `Hero.view.json` or `Ghost.view.json`, and the files do not change.

Automated in `workbench-app/src/start.test.ts` ("the prop maps of the product views").

### Step 3: the installed workbench

6. Make a project with `wishem new` and start it with `wishem workbench --port 0 --hub-port 0`. Write `product/views/react/Picture.view.json` with the kind `react` and the component type `Image` of the project, with no `props`. Result: the terminal shows `wishem: product: changed Picture.view.json` with the props of the fields of `Image`, the file holds the prop map, and no file in the folder of the installed workbench changed. Automated in `workbench-archive/tests/project.guide.test.ts` (a new step).

## Risks / Trade-offs

- The keeper writes a file that the code storage of the part `product-code` also follows. The write is the same as a hand edit of the sidecar. The keeper of the workbench views works the same way.
- There is no option to turn off the keeper of the product. A test with a fixture sidecar with no `props` gets a written map. The fixtures of the tests are copies, so no file of the repository changes.
