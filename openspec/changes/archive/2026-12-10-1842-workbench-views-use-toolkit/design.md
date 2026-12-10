# Design

## Context

See proposal.md, "Why". The facts that the design uses:

- The props of each component of the toolkit `@thrashplay/wishem-ui` omit `className` and `style` (`Native<T>` in `ui/src/components/native.ts`).
- `Panel` draws a `surface` box with a heading 2 from `title`. Its body is a grid with a gap, so the children of a panel need no layout of their own.
- `Field` draws a label above one control, and gives the control its `id`. The label names the control, so the control needs no `aria-label`.
- The page builds the CSS of each utility class that a view file of the project uses (`wishem/renderer-html/page`, "A class that only a view of the project uses"). The theme sets `--color-*: initial`, so only the colours of the tokens have classes (`text-fg-muted`, `bg-surface`, `border-line`, `text-danger-text`, and so on).
- The guide tests of `agent` read the blocks of a topic with `blocksOf` (`agent/tests/markdown-blocks.ts`). `guide-examples.test.ts` type-checks each `tsx` block. `guide-check.test.ts` gives the `tsx` block of `generators` to the real check with the toolkit.
- The unit tests of `workbench-app` run in jsdom with React, and draw a component with `createRoot` and `act` (for example `src/components/AddPackageForm.test.tsx`).

## Goals / Non-Goals

Goals: the guide gives the agent each component of the toolkit and the rules of a workbench view, and each workbench example of the guide follows the rules.

Non-Goals:

- No new rule of the code check. A view that does not follow the rules still passes the check (see "Other work and open bugs").
- No new component of the toolkit, no new token, and no change to the page.
- No change to a view of the target `product`.

## Decisions

### D1. The section "The toolkit of a workbench view"

Add the section `## The toolkit of a workbench view` to `agent/guide/view-api.md`, after the section "What a view imports". It has a table with one row for each value export of the toolkit, in the order of `ui/src/index.ts`:

| Component    | Use                                              | Main props                                  |
| ------------ | ------------------------------------------------ | ------------------------------------------- |
| `Panel`      | The root of the view: a box with a heading       | `title`, `headerEnd`, `footer`              |
| `Field`      | A label above one control, and an error below it | `label`, `error`                            |
| `TextInput`  | A line of text. With `type='number'`, a number   | the props of `input`, `invalid`             |
| `TextArea`   | Text of more lines                               | the props of `textarea`, `invalid`          |
| `Select`     | One choice of a list                             | `options`, `value`, `onChange(value)`       |
| `Checkbox`   | A value that is on or off, with its own label    | `checked`, `onChange(checked)`, `children`  |
| `Button`     | An action                                        | `onClick`, `variant`, `loading`, `disabled` |
| `TaskStatus` | The status of a task, with `Stop` while it works | `task`, `onStop`                            |
| `Thumbnail`  | One image from a hash                            | `hash`, `bytesUrl`                          |
| `Badge`      | A short state                                    | `variant`, `children`                       |
| `Callout`    | A message with a status                          | `variant`, `title`, `children`              |
| `Table`      | Rows and columns                                 | `label`, `columns`, `rows`, `empty`         |
| `Tabs`       | Parts of the view, one at a time                 | `label`, `items`, `selected`, `onSelect`    |
| `ZeroState`  | The text of a view with no data                  | `label`, `message`                          |
| `Divider`    | A line between two parts                         | `variant`                                   |
| `Quote`      | Quoted text                                      | `cite`, `children`                          |
| `Spinner`    | Work that continues                              | none                                        |
| `ThemeScope` | Not for a view: the page sets the theme          | `theme`, `children`                         |

The implementer takes the props from the source of each component. When a row and the source are different, the source is correct.

After the table, the section gives the rules of a view of the target `workbench`, as a list:

- The root is one `Panel` with a `title`. The title names the component type or the tool, for example `Generator`.
- Each control with a label is the one child of a `Field` with that `label`. A control in a field has no `aria-label`. A `Checkbox` has its own label in `children` and needs no `Field`.
- Each control is a component of the toolkit. A view has no element `input`, `button`, `select`, `textarea`, or `label`.
- The panel gives the space between its children. For a row, use a `div` with utility classes, for example `className='flex flex-wrap items-center gap-2'`. For text that is less important, use `className='text-small text-fg-muted'`.
- Use only the colour classes of the tokens. A view has no `style` prop and no raw colour (`#…`, `rgb(…)`, or a class such as `bg-[#…]`).
- A view of the target `product` has no toolkit, and these rules do not apply to it.

### D2. The workbench examples of view-api

- The example `TitleBadge` (section "What a view imports") draws `<Panel title='Title'><Badge variant='info'>{title}</Badge></Panel>`.
- The example `EditableTitle` (section "The prop wishem") calls `setField`, so it is a workbench view. It draws a `Panel` with the title `Title` and a `Button` of the toolkit in place of `button`.
- The text before the example `Status` (section "The task of a component") names its target. If it is a workbench view, it draws `<Panel title='Status'>` with `<TaskStatus task={wishem.task} onStop={wishem.stopTask} />`, imports the toolkit, and keeps `taskOf`. If it is a product view, the text says `A view of the target product`.
- The other `tsx` blocks of `view-api` do not import the toolkit and call no `setField`. They do not change.

### D3. The view example of generators

The `tsx` block of the section "The view" of `agent/guide/generators.md` becomes this block. The text before the block names the panel, the two fields, and the button.

```tsx
import { useCallback } from 'react'
import { Button, Field, Panel, TaskStatus, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const IMAGE = 'ct_00000000-0000-4000-8000-000000000002' // componentType of call 2
const IMAGE_BYTES = 'fld_00000000-0000-4000-8000-000000000021' // fields.0 of call 2

interface Values {
  prompt: string
  batch: number
}

interface Props {
  prompt: string | undefined
  batch: number | undefined
  outputs: readonly string[] | undefined
  picked: string | undefined
  wishem: ViewTools<Values>
}

const Generator = ({ prompt, batch, outputs, picked, wishem }: Props) => {
  const hash = wishem.assetComponent(picked, IMAGE)?.fields[IMAGE_BYTES]
  const bytesUrl = useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])
  return (
    <Panel title='Generator'>
      <Field label='Prompt'>
        <TextInput
          key={prompt}
          defaultValue={prompt}
          onBlur={(event) => {
            void wishem.setField('prompt', event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void wishem.setField('prompt', event.currentTarget.value)
            }
          }}
        />
      </Field>
      <Field label='Batch size'>
        <TextInput
          key={batch}
          type='number'
          min={1}
          max={8}
          step={1}
          defaultValue={batch}
          onBlur={(event) => {
            const next = event.currentTarget.valueAsNumber
            if (Number.isFinite(next) && next !== batch) {
              void wishem.setField('batch', next)
            }
          }}
        />
      </Field>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          onClick={() => {
            void wishem.send('generate')
          }}
        >
          Generate
        </Button>
        <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
      </div>
      <Thumbnail hash={typeof hash === 'string' ? hash : undefined} bytesUrl={bytesUrl} />
      <p className='text-small text-fg-muted'>{outputs?.length ?? 0} candidates</p>
    </Panel>
  )
}

export default Generator
```

The `ct_` and `fld_` values and their comments stay as they are in the topic. The block must pass the real check (`guide-check.test.ts`) and the type check (`guide-examples.test.ts`). If the check refuses `key={batch}` because `batch` can be `undefined`, use `key={String(batch)}`.

### D4. The tests

- `agent/src/guide-toolkit.test.ts` (new):
  - It reads the section "The toolkit of a workbench view" of `view-api.md`, and the value exports of `@thrashplay/wishem-ui` (`Object.keys(await import('@thrashplay/wishem-ui'))`, or the export lines of its `src/index.ts`). Each export is named in backticks in the section. Each name in the first column of the table is an export.
  - It parses each `tsx` block of each topic that imports `@thrashplay/wishem-ui` with `ts.createSourceFile` (`ScriptKind.TSX`). The first JSX element of the default-export component is `Panel` with a `title` attribute. No JSX tag name is `input`, `button`, `select`, `textarea`, or `label`. No JSX attribute is `style`. No string of a `className` attribute matches `/#[0-9a-f]{3,8}\b|rgba?\(/i`. A failure names the topic and the line of the block.
  - Each `tsx` block of `view-api.md` that has `wishem.setField` imports `@thrashplay/wishem-ui`.
  - A copy of a passing block with one `<input />`, one with a `style` attribute, and one with a `<div>` root fail the same function. This shows that the checks can fail.
- `agent/src/system-prompt.test.ts`: the system prompt names `@thrashplay/wishem-ui`, `view-api`, and `The toolkit of a workbench view`.
- `workbench-app/src/generators-view.guide.test.tsx` (new): it reads the `tsx` block of the section "The view" of `generators.md` (`readGuideTopic` of `@thrashplay/wishem-agent`, and the same block reader as `topic-calls.ts`). It writes the block to a file in a new temporary folder under the package folder, so that `@thrashplay/wishem-ui` resolves. It imports the file, draws it with `createRoot` and `act` and a fake `ViewTools` (`task` is `IDLE_TASK`, `setField` and `send` are `vi.fn` that give `{ ok: true }`, `assetComponent` gives `undefined`, `bytesUrl` gives `undefined`). It checks the scenarios of "The view of the topic generators uses the toolkit". It removes the folder after each run, also on a failure, because the temporary folder of the run must be empty (`90-tmp-strict.ts`). If Vite cannot import the file, the test transpiles the block with `ts.transpileModule` and imports a `.js` file in the same folder. Add the folder name to the `.gitignore` of the package.

## UI

The change adds no component and no token. It uses `Panel`, `Field`, `TextInput`, `Button`, `TaskStatus`, and `Thumbnail` of the catalog, in the states that the style guide shows. The style guide does not change.

At a narrow width, the panel fills the width and the row of the button wraps. The keyboard order is Prompt, Batch size, Generate, and `Stop` while the task works. A click on a label moves the focus to its control.

## Package Impact

| Package                            | Published | Bump  | Why                                                    |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-agent`         | private   | minor | The guide and the system prompt give the toolkit rules |
| `@thrashplay/wishem-workbench-app` | private   | patch | A test of the view example of `generators` (no code)   |

## The test guide

The results are the results after the change. Use Node.js 26 and the root of the repository.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Exit code 0.
2. Run `W=$(mktemp -d)`, `cp -r nodejs/wishem/workbench-app/tests/fixtures/generators/. "$W"`, `mkdir "$W/wbs" "$W/wbv"`, and `printf '%s' '{"version":1,"secrets":{"pixellab":"fake-key-5f2c"}}' > "$W/secrets.json" && chmod 600 "$W/secrets.json"`.
3. In a second terminal, with the same `W`, run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --port 5383 --log "$W/service.log" --sequence`. The terminal shows `fake-image-service: listening at http://127.0.0.1:5383`.
4. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen --model "$W/wb" --scripts "$W/wbs" --views "$W/wbv" --product "$W/product" --port 5381 --hub-port 5382`. The terminal shows 10 lines with `: ok ` and `wishem: the calls are done`. `grep -c "Panel title='Generator'" "$W/wbv/Generator.tsx"` gives `1`.
5. Open the page at port 5381. The generator is a panel with a border and the heading `Generator`. It shows the label `Prompt` above a text box with `a small red fox`, the label `Batch size` above a number box with `4`, the button `Generate` and the badge `Idle` on one line, and `0 candidates`. A click on the label `Batch size` moves the focus to the number box.
6. Click `Generate`. The generator shows `4 candidates`. `$W/service.log` has 4 lines with 200.
7. Set `Batch size` to `1`, and press Tab. The status shows `Out of date`. `$W/service.log` has 4 lines.
8. Click `Generate`. The generator shows `5 candidates`. `$W/service.log` has 5 lines.
9. Stop the workbench with Ctrl+C. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/start.ts --model "$W/wb" --scripts "$W/wbs" --views "$W/wbv" --product "$W/product" --port 5381 --hub-port 5382`, and load the page again. The panel `Generator` shows `Batch size` `1` and `5 candidates`. The terminal shows no `started` line.
10. Stop both with Ctrl+C. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run src/guide-toolkit.test.ts src/system-prompt.test.ts src/guide-check.test.ts` and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/generators-view.guide.test.tsx src/start.generators.guide.test.ts`. Each run passes.

Automated tests: steps 4 and 5 are `generators-view.guide.test.tsx` (the drawn view, the label of each field, the blur, and the click) and `guide-check.test.ts` (the check of the block). Steps 6 to 9 are `start.generators.guide.test.ts`, which writes the same view and sends the same inputs through the link. Its result does not change: the view is not drawn in that test.

The check of the issue is a real agent wish, as in the #957 proof: the agent writes the generator view with the toolkit. The scripted calls do not show it, because an agent run is not deterministic. The final proof of the change runs one agent wish and records the view that the agent writes.

Limits of `generators-view.guide.test.tsx` (expected time): the test imports the block in `beforeAll` with its own limit of 20 s (2 s, the first transform of Vite), under the hook timeout of 30 s. Each `act` has a limit of 5 s (under 1 s), under the test timeout of 20 s. It starts no process and no server, so it needs no hold point and no run under load.

## Other work and open bugs

- #1843 (Bug, closed by #1882): the prompt saves on Enter and on blur. The view example keeps the save on Enter.
- #1850 (Bug): in a project that `wishem workbench` starts, the agent cannot write a workbench view; this change does not fix #1850.

See `design-record.md`, "Other work and open bugs", for the other items: no new rule of the code check, no new toolkit component, and the place of the views on the page does not change.
