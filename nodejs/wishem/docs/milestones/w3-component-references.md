# Test guide: milestone W3 "Component references"

This guide is the test plan of the milestone W3 (`[WSH] Component references`, milestone 27, marker issue #924). It lists each new feature. It shows each feature in steps that one person does alone.

The milestone W3 added the field type `component`. The value of a `component` field is the ID of a component. A script can write through such a field. It has these features:

1. The field type `component`, with a requirement of fields (the model and the select of the product panel).
2. A workbench script writes through a reference into the product.
3. A reference that is not valid after a rename of a field: a warning, and a refused write.
4. A reference that is not valid after a removal of the target.
5. A product script writes through a reference: the error pauses the construct, and a repair.
6. A sidecar that arrives while the workbench starts (a program, a fix).

The guide does not repeat the features of W2. See [w2-scripts.md](w2-scripts.md) for the start of the workbench, the commands of the program `link-client.mjs`, and the faults of scripts.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer of this guide did each step on `main` (commit `fa5d6573`) with real processes. The writer copied the results from the real output.
- The writer used the folder `.superpowers/w3` of the worktree in place of `/tmp/w3`. The numbers of a process and of a port differ on each run.
- The writer cannot open a web browser. The steps on the page are marked "not done by the writer" (see "What the writer did not do").
- "Terminal 1" runs a long process. "Terminal 2" runs the other commands.
- Run each command from the root of the repository.
- The workbench writes `state.json` of the model folder and of the product folder at each change. Do each step with the copies of the folders that `prepare.mjs` makes.

## What you need

- A Linux or macOS computer with Node.js 26 and pnpm 11. The file `.nvmrc` of the repository gives the version of Node.js.
- A new checkout of the repository.
- A GNU `sed`. On macOS, write `sed -i ''` in place of `sed -i`.
- A web browser, only for the optional steps on the page.

### Install and build

```sh
pnpm install --frozen-lockfile
pnpm build --filter "@thrashplay/wishem*"
```

Result: the build ends with `Tasks:    24 successful, 24 total`.

### The copies

```sh
node nodejs/wishem/docs/milestones/w3-component-references/prepare.mjs /tmp/w3
```

Result: `prepared /tmp/w3: product, model, pscripts, wscripts`. The command replaces the files of the folder `/tmp/w3`. It makes these things:

- `/tmp/w3/product`: the sample product, and four more types and four more entities:
  - `Picture` has the field `image` (`bytes`, `image/*`). One entity has an empty `Picture`. One entity has a `Picture` that holds a PNG of 1 pixel. The bytes are in `.wishem/blobs`. One entity has an empty `Picture` that is the spare.
  - `Plain` has the field `image` of the type `string`. It does not meet the requirement.
  - `Pointer` has the field `target` (`component`, requirement `image` of the type `bytes` that accepts `image/*`). It refers to the first `Picture`.
- `/tmp/w3/pscripts`: the scripts `Count` and `Color`, and `Pointer.ts`. At each tick, `Pointer` writes the PNG through `target`.
- `/tmp/w3/model`: the workbench model, and the type `Generator`. It has the fields `prompt` and `target` (`component`, the same requirement). `target` refers to the first `Picture` of the product.
- `/tmp/w3/wscripts`: the script `AppBar`, and `Generator.ts`. Its handler `generate` writes the PNG through `target`.

A `bytes` value must name bytes that the product folder holds. Thus the product holds a `Picture` with the PNG from the start.

### The clients

```sh
node nodejs/wishem/docs/milestones/w3-component-references/ref-client.mjs STEPS
node nodejs/wishem/docs/milestones/w2-scripts/link-client.mjs STEPS
```

`ref-client.mjs` connects to the link of the running workbench. The header of the file lists the steps. The step `print` writes the workbench `Generator`, the product `Picture`, `Plain`, `Pointer`, and the spare `Picture`, and the part `update`. A step that fails prints a line that starts with `refused:`. `link-client.mjs` is the client of W2 (`start`, `tick`, `resume`, `print`).

In the results below, an ID is short: `c_1111…` is the first `Picture`, `c_2222…` is the `Plain`.

## 1. The field type component and its requirement

Terminal 1:

```sh
pnpm --filter @thrashplay/wishem-workbench-app start --model /tmp/w3/model --scripts /tmp/w3/wscripts --product /tmp/w3/product --product-scripts /tmp/w3/pscripts
```

Result: the output ends with these lines. There is no warning line.

```text
wishem: workbench scripts run in the process 2259731
wishem: product: 7 component types, 6 entities
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:35699/mcp
wishem: workbench at http://127.0.0.1:5173/
```

The product has 7 component types (the 4 of the sample and the 3 new ones). It has 6 entities (the 3 of the sample and the 3 new ones).

Terminal 2: `ref-client.mjs print`. Result:

```text
workbench: Generator[target="c_1111…"]
product: Picture[]
product: Plain[]
product: Pointer[target="c_1111…"]
product: Picture[]
update: version 1, fault none, reload error none
```

The model loads. The workbench `Generator` refers to a component of the product.

Keep the workbench running for the sections 2 to 5. Press Ctrl+C in terminal 1 to stop it.

### A target that does not meet the requirement

1. Terminal 2: `ref-client.mjs target:plain wait:300 print`. The step `target:plain` sets `target` of the `Generator` to the `Plain` component. It has a field `image` of the wrong type.

   Result:

   ```text
   target:plain ok
   workbench: Generator[target="c_2222…"]
   product: Picture[]
   product: Plain[]
   product: Pointer[target="c_1111…"]
   product: Picture[]
   update: version 1, fault none, reload error none
   ```

   The reference keeps its value. The input is not refused.

2. Terminal 1 shows a warning. It is not an error:

   ```text
   wishem: warning in state.json:<line>:<column>: Entity e_44444444-4444-4444-8444-dddddddddddd has the field "target" of "Generator", which refers to the component "c_2222…" of the type "Plain", which has no field "image" of the type "bytes" that accepts "image/*"
   ```

3. Terminal 2: `ref-client.mjs target:picture`. Result: `target:picture ok`. The reference is valid again.

### The product panel (not done by the writer)

1. Open `http://127.0.0.1:5173/` and select the entity `Generator` in the product panel, model `Workbench (tools)`.
2. Open the select of the row `target`.

Expected: the select lists only components that meet the requirement: the two `Picture` components of the product, and not `Plain`. A reference that is not valid shows the row in an error state. The writer did not do these steps, because the writer has no web browser.

## 2. A workbench script writes through a reference

The handler `generate` of `Generator.ts` returns `{ through: { target: { image: '<hash>' } } }`. The name `image` is the name of the requirement, not an ID of a field.

1. Terminal 2: `ref-client.mjs send:generate wait:300 print`. The step `send` sends the event `generate` to the `Generator`.

   Result:

   ```text
   send:generate ok
   workbench: Generator[target="c_1111…"]
   product: Picture[image="sha256-c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77"]
   product: Plain[]
   product: Pointer[target="c_1111…"]
   product: Picture[]
   update: version 1, fault none, reload error none
   ```

   The field `image` of the first product `Picture` holds the hash of the PNG. The next command shows that the file holds the hash:

   ```sh
   grep -c sha256 /tmp/w3/product/state.json
   ```

   Result: `2` (the lines of the two `Picture` components that hold the PNG).

## 3. A rename of the field of the target

1. Terminal 2: rename the field `image` of the type `Picture` in the product folder.

   ```sh
   sed -i 's/"label": "image"/"label": "picture"/' /tmp/w3/product/definitions/ct_11111111-1111-4111-8111-111111111111.json
   ```

   Result: no output. Wait 2 seconds.

2. `ref-client.mjs print`. Result:

   ```text
   workbench: Generator[target="c_1111…"]
   product: Picture[picture="sha256-c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77"]
   product: Plain[]
   product: Pointer[target="c_1111…"]
   product: Picture[]
   update: version 1, fault none, reload error none
   ```

   The reference keeps its value. The model does not fail.

3. `ref-client.mjs send:generate`. Result:

   ```text
   send:generate refused: invalid The script Generator cannot write through the reference "target" of the component c_44444444-4444-4444-8444-cccccccccccc: the component c_11111111-1111-4111-8111-bbbbbbbbbbbb of the type "Picture" has no field "image" of the type "bytes" that accepts "image/*".
   ```

   The workbench construct refuses the input. It has no fault.

4. Rename the field back:

   ```sh
   sed -i 's/"label": "picture"/"label": "image"/' /tmp/w3/product/definitions/ct_11111111-1111-4111-8111-111111111111.json
   ```

   Wait 2 seconds. Then `ref-client.mjs send:generate print`. Result: `send:generate ok`, and `print` shows `image=` again, with `fault none`.

The page shows the reference in an error state, and shows the error on the component of the script, while the name is wrong (not done by the writer).

## 4. A removal of the target

1. Terminal 2: `ref-client.mjs remove:picture wait:500 send:generate`. The step `remove` sends `product/remove-component` for the first product `Picture`.

   Result:

   ```text
   remove:picture ok
   send:generate refused: invalid The script Generator cannot write through the reference "target" of the component c_44444444-4444-4444-8444-cccccccccccc: no component has the ID c_11111111-1111-4111-8111-bbbbbbbbbbbb.
   ```

2. `ref-client.mjs print` shows `workbench: Generator[target="c_1111…"]` and `product: none`. The reference keeps its value.

## 5. A product script writes through a reference

The script `Pointer.ts` runs at each tick of the product construct. After section 4, its `target` refers to a component that does not exist.

1. Terminal 2: `link-client.mjs start tick:1 print`. Result:

   ```text
   start ok
   tick 1 ok, result ok
   workbench: AppBar[title="Wishem"]
   workbench: Generator[target="c_11111111-1111-4111-8111-bbbbbbbbbbbb"]
   update: version 1, fault none, reload error none
   play: running, time paused
   product: Counter[count=0] Color[color="#1d4ed8"]
   product:
   product: Plain[]
   product: Pointer[target="c_11111111-1111-4111-8111-bbbbbbbbbbbb"]
   product: Picture[image="sha256-c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77"]
   product: Picture[]
   update: version 1, fault "The reference \"target\" is not valid: no component has the ID c_11111111-1111-4111-8111-bbbbbbbbbbbb.", reload error none
   ```

   The last `update:` line is the product construct. It has a fault. The tick did not apply: `count=0`. The construct holds its time.

2. Repair: select a different target, then resume and tick.

   ```sh
   node nodejs/wishem/docs/milestones/w3-component-references/ref-client.mjs pointer:spare wait:300
   node nodejs/wishem/docs/milestones/w2-scripts/link-client.mjs resume tick:1 print
   ```

   Result: `pointer:spare ok`, then:

   ```text
   resume ok, result ok
   tick 1 ok, result ok
   ...
   product: Counter[count=1] Color[color="#15803d"]
   product:
   product: Plain[]
   product: Pointer[target="c_66666666-6666-4666-8666-bbbbbbbbbbbb"]
   product: Picture[image="sha256-c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77"]
   product: Picture[image="sha256-c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77"]
   update: version 1, fault none, reload error none
   ```

   The script wrote the PNG into the spare `Picture` through `Pointer.target`. The fault is gone.

The stage and the renderers show a change of a product component that a script wrote (not done by the writer: they need a browser or a renderer). Stop the workbench with Ctrl+C in terminal 1.

## 6. A sidecar that arrives while the workbench starts

A person that adds a view sidecar during the start of the workbench gets its generated file (issue #1001, fix #1006). Only a test shows a race of this kind. The test is `nodejs/wishem/workbench-app/src/start.test.ts`:

```sh
pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.test.ts
```

The writer did not run this test (not done by the writer: the time of the run is more than the limit of one command).

## What the writer did not do

- The select of the product panel, the error state of a row, and the error on the component of the script (sections 1, 3, 4). They need a web browser.
- The view of a change on the stage or in a renderer (section 5). It needs a browser.
- The test of section 6.
- The start of the workbench scripts with a handler of `start` that writes through a reference that is not valid (issue #934). The specification of the milestone decides that this gives a fault of the workbench scripts. The writer did not do this step.

No step of this guide failed. No Bug issue was created. One first run of section 2 failed because the byte index of the product had no bytes for the hash. This was a fault of the setup, not of the code: `prepare.mjs` now makes a product that holds the bytes.

## What the milestone did not build

- A reference to an entity through the field type `component`. References to entities did not change.
- A reference from the product to the workbench.
- A write to a component that no `component` field of the own component refers to.
- A script that adds bytes to the byte index. A `bytes` value must name bytes that the product already holds.
- The image generator of the Static sprite pipeline (#492). The milestone only gives the push through a reference.
