## Context

See proposal.md, "Why". The owner decision of 2026-12-07 on #1429 and the rulings R1 to R3 settle the approach. This design records them for the implementers.

- `writeLayout` (`nodejs/wishem/workbench-archive/src/launcher/new-project.ts`) makes `product/model/definitions/` as an empty folder.
- `importTarget` (`nodejs/wishem/workbench-app/src/tools/import-type.ts`) takes the first definition with a `bytes` field that accepts `image/png`. A field that accepts `image/*` matches.
- The sample product has the type `Image` in `nodejs/wishem/sample-product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`. The browser import tests of `workbench-app` (`tests/import.guide.spec.ts`, `tests/import-files.guide.spec.ts`) import into this type.
- Commit `1c73d22a` of this branch changed the refusal text in `use-import.ts`, its two tests, and `designer-guide.md`, and edited the main spec `workbench/import` directly. The change folder now holds that spec edit as a delta, and the main spec is equal to `main` again.
- `describeCounts` (`host-nodejs/src/format.ts`) prints `1 component type` in the singular. The ruling text `1 component types` is not the real output.

## Goals / Non-Goals

**Goals:**

- A new project imports PNG files with no wish.
- The refusal text gives the next step for a product with no image type.

**Non-Goals:**

- No migration of a project that exists.
- No type for audio or other formats (#488, #1431).
- No type that the import makes by itself.

## Decisions

### D1. One starter type, written by `wishem new`

`writeLayout` writes one file `product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`. The text of the file is a constant in `new-project.ts`, equal byte for byte to the sample file:

```json
{
  "id": "ct_2835dcbe-2648-4881-90d5-75a8893d41c2",
  "label": "Image",
  "fields": [
    { "id": "fld_88820135-b958-4773-8066-73a2691fafa5", "label": "bytes", "type": "bytes", "accept": ["image/*"] }
  ]
}
```

The archive does not hold `sample-product`, so the launcher cannot copy the sample file at run time. A unit test keeps the constant and the sample file equal.

Rejected: a type built into the platform (it breaks "the kinds of asset are not fixed" of #894, and it is difficult to change later); a type that the first import makes (two inputs with one undo, and no help for an image that the agent makes before an import); a package (packages hold code, and types are model data); text only (the designer still sends one extra wish).

### D2. The IDs of the sample type

The starter type uses the IDs of the sample type `Image`. Reasons:

- The guide tests of `workbench-archive` copy the sample definitions into a new project. The copy replaces the starter file, so the product has no second type `Image`, and their counts stay.
- The browser import tests already import into this exact definition. So they also cover the import into the starter type.

Each project has its own definitions, so the same ID in many projects is correct.

### D3. One data type is not a kit

The #492 line "Wishem ships with no sprite tool, no kit, and no default plugin" is about tools and code. One definition file is data that the designer and the agent can change or remove (rules.md R5, R6). Each game needs images, so R7 permits it. The starter type is an exception to "a new project is empty", and the owner approved it. `wishem workbench` never writes the type again. A product without it gets the refusal text.

### D4. The agent and the designer find the type

- Step 1 of "Make an image and use it" in `agent/guide/assets.md`: use the type `Image` when the product has it. When no type has a `bytes` field that accepts the image, add a type like `Image` (one field `bytes` of the type `bytes` that accepts `["image/*"]`) before `putImage`.
- `designer-guide.md`: the layout line of `product/model/definitions/`, the start lines (`1 component type`), and the import text. The import text says that a new project has the type `Image`, and gives the refusal text for a product without it.
- `workbench-archive/README.md`: the row `new`, the sample session, and the paragraph of the layout.
- `docs/architecture/README.md`: the row "Wishem command process" says "a product model folder with the component type `Image`" in place of "an empty product model folder". No diagram changes.

## Examples

```
$ wishem new my-game
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench
$ cat my-game/product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json
{
  "id": "ct_2835dcbe-2648-4881-90d5-75a8893d41c2",
  "label": "Image",
  ...
$ cd my-game && wishem workbench
...
wishem: product: 1 component type, 0 entities
```

The error case: after the designer removes the type `Image`, an import of `ring.png` shows `ring.png` with `The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.`

## Package Impact

| Package                            | Published | Bump  | Why                                                                  |
| ---------------------------------- | --------- | ----- | -------------------------------------------------------------------- |
| `@thrashplay/wishem`               | private   | minor | `wishem new` writes the type `Image`; README                         |
| `@thrashplay/wishem-agent`         | private   | patch | Guide topic `assets`, step 1                                         |
| `@thrashplay/wishem-workbench-app` | private   | patch | The refusal text (commit `1c73d22a`, its changeset is on the branch) |

The changeset `.changeset/1429-png-import-message.md` of the branch stays. Add one changeset for D1 (`@thrashplay/wishem` minor) and one for the guide text (`@thrashplay/wishem-agent` patch, `@thrashplay/wishem` patch, because the archive holds the guide). No breaking change to a published package. No container, package, or dependency changes, so no diagram changes.

## Open work and issues of the same files

- #1431 (Bug): the agent tells the designer to import an audio file. This change does not fix it. It stays a separate text fix.
- #1430 (Bug): the agent cannot read the file name of an imported asset. Not changed.
- #1434 (Bug): two entities and nine assets show with the same name. Not changed. With the starter type, each imported asset has the label `Image`, as in the sample product.

## The test guide

Each expected result is the result after the change. Setup, from the root of the worktree:

```bash
R=$PWD
G=$(mktemp -d); W=nodejs/wishem
node $W/docs/flow-scripts/heavy.mjs pnpm build --filter "@thrashplay/wishem..."
node $W/workbench-archive/scripts/write-archive.ts --out "$G"
npm install --prefix "$G/install" "$G"/wishem-workbench-*.tgz
export PATH="$G/install/node_modules/.bin:$PATH"
```

Use no port from 4771 to 4773.

1. `cd $G && wishem new my-game`. Expected: exit code 0. `ls my-game/product/model/definitions` prints `ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, and `diff my-game/product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json "$R"/nodejs/wishem/sample-product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json` prints nothing and ends with exit code 0.
2. `cd my-game && wishem workbench --port 0 --hub-port 0`. Expected: the line `wishem: product: 1 component type, 0 entities`.
3. Open the page. Press `Import PNG` and select 9 PNG files. Expected: 9 results `Imported`, and the assets section shows 9 items with the label `Image`. `product/model/state.json` holds 9 assets.
4. Stop the workbench with Ctrl+C. `cd $G && wishem new plain-game && rm plain-game/product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json && cd plain-game && wishem workbench --port 0 --hub-port 0`. Expected: `wishem: product: 0 component types, 0 entities`. Import one PNG file. Expected: the result is `The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.`, and `ls .wishem/blobs 2>/dev/null | wc -l` prints `0`. Stop with Ctrl+C, and start again. Expected: `wishem: product: 0 component types, 0 entities` (the workbench does not write the type again).
5. Stop with Ctrl+C. Expected: exit code 0.

Before the merge (owner decision on #1429). Not a gate step. The lead agent does it after GATE pass, in the project of step 4, with the real `claude` command: in the wish box, send `Add an image type for PNG files`. Expected: the wish ends, and the product has one type with a `bytes` field that accepts `image/png` or `image/*`. Import the PNG file of step 4 again. Expected: `Imported`. The lead agent writes the result (the wish reply, the new definition file, and the import result) in a comment on PR #1462. A failure stops the merge.

Automated tests:

- `new-project.test.ts` (unit): step 1. The definitions folder holds exactly the one file. Its text is equal to the sample file. `validateModel` of `wishem-core` gives no problem for a model with this definition and no entity.
- `tests/project.guide.test.ts` (real processes): step 2. Step 5 of that test expects `wishem: product: 1 component type, 0 entities`, and the part `product` holds the definition `ct_2835dcbe-2648-4881-90d5-75a8893d41c2`. The change of this test keeps its limits, which have the margin of 3 times. The implementer runs it 5 times: 3 plain runs and 2 runs with `under-load.mjs`.
- Step 3: the browser import tests of `workbench-app` import into the same definition (D2). Step 4: `ProductTool.import.test.tsx` "tells the next step for each file of a product with no component type" (commit `1c73d22a`). Step 7 of `tests/project.guide.test.ts` checks that `wishem workbench` does not write the type again.
- The real-model step needs the real model, so no automated test does it.

## Risks / Trade-offs

- [A designer does not want images] → the designer or the agent removes the file. `wishem workbench` does not write it again.
- [The sample type `Image` changes later] → the unit test of D1 fails, and the author changes both files.
- [The wish of the refusal text gives a type that does not accept PNG] → the real-model step of the test guide checks it with the real model before the merge.

## Migration Plan

No migration. A project that exists keeps its definitions. When it has no image type, the import gives the refusal text with the wish.

## Blueprint changes

- The finisher adds one line to #492 under the kit line: ``Exception (owner, 2026-12-07, #1429): `wishem new` writes one editable component type Image. It is data, not a kit.`` docs/concepts.md has no change.
- The finisher adds one line to #488: "When audio import exists, `wishem new` adds a starter type Sound, as #1429 did for Image."
