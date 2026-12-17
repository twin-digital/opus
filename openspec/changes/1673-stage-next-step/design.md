# Design

## Context

See proposal.md, "Why". The current state:

- `RunTool` (`workbench-app/src/tools/RunTool.tsx`) picks the stage message. With `productViews.views.size === 0`, it gives `StageFrame` the text `NO_TYPE_MESSAGE` when `product.definitions` is empty, else `NO_VIEWS_MESSAGE`. Both constants are in `StageFrame.tsx`. `StageFrame` shows `ZeroState` of `@thrashplay/wishem-ui` with the label `Stage`. `ZeroState` takes only `label` and `message`.
- `Page.tsx` keeps the open component type panel in the state `open: OpenType` (`target`, `type`, `component`, `origin`). `goTo` (a row of the problems panel) and `onPick` (Alt+click on the stage) are the two places that open or close a panel from outside the product panel. They select the tab `Game`, and they call `closeGuard.current(show)` when a panel is open, so that the check `Leave with text that is not saved?` runs first. After a close, a layout effect moves the focus to the button of the origin.
- `ComponentTypeTool` starts on the tab `Wish`, or on `Code` for a go-to of kind `code` (`reveal`) or a restore after a reload (`restore`). For other opens, the heading takes the focus. The buttons `New script` and `New view` are in `ComponentTypePanel.tsx`.
- `ProductTool` keeps the select `Model` (`source`). A `pick` (`{ n, entity }`) from the page sets the select to `Game` and selects the entity: a new `n` is a new request. `ProductPanel` renders `ComponentTypesSection`, then `ComponentTypeList`, then `NewTypeForm`. `NewTypeForm` keeps its own `open` state and opens only from its button.
- The page selection is a list of strings such as `product:<entity ID>`. `Page` already reads the first item for the outline of the stage.

## Goals / Non-Goals

**Goals:**

- Items 1 and 2 of the issue: the two buttons, the new texts, the style guide states, and the test guide.
- Keep items 3 to 6 true: the first view shows with no reload, and no text says that a wish is the only way.

**Non-Goals:**

- A control that makes the view from the stage with no panel (D2).
- A choice of the type in the stage (D1).
- A change of `New view`, `New component type`, or the check `Leave with text that is not saved?`.

## Decisions

### D1: The type of `Go to New view of <label>`

The type is the type of the first component of the selected product entity whose type is in `product.definitions`. With no such component (no selection, a workbench entity, an entity with no component, or only components of unknown types), it is the first type of the list `Component types`: the order of `typeList` (label, then ID, `localeCompare` with `sensitivity: 'base'`).

**Recommendation to the owner (open decision).** The issue names "a type of the selected entity". The steps of the issue make an entity with no component, so a rule for that case is necessary. Alternatives: no button when the selected entity has no component (rejected: the steps of the issue would show no control); a select of the types in the stage (rejected: a second type list on the page).

### D2: The names of the buttons

`Go to New view of <label>` and `Go to New component type`. The `maker` variant of `Button`, as for `New component type` and `New view`.

**Recommendation to the owner (open decision).** The stage buttons go to the controls, so their names differ from the names of the controls. Two buttons with the name `New component type` on one page would make the locators `getByRole('button', { name: 'New component type', exact: true })` of `type-edit.guide.spec.ts` and `type-list.guide.spec.ts` match two elements, and a screen reader would hear two equal names with different results. Alternative: a stage button that runs `New view` itself (rejected: item 1 says that the control opens the panel; `New view` reloads the page and writes two files with no view of the panel).

### D3: A control also for no component type

Item 2 asks only that the text names `New component type`. The "Expected" part of the issue asks for the next step as a control. The plan gives the text and the button `Go to New component type`.

**Recommendation to the owner (open decision).** The button costs one task (Task 3). Alternative: text only (rejected: the person then looks for the control in a panel that can show the workbench model or a component type panel).

### D4: The texts

- No view: `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.`
- No type: `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.`

The texts name no folder. The folders of a project stay in `docs/designer-guide.md` ("Make a project"). **Recommendation to the owner (open decision).** A third way in one line makes the line long, and the controls are the way for work by hand.

### D5: The action of `ZeroState`

`ZeroState` gets the optional prop `action?: ReactNode`. It shows the action in a `div` below the text, in the center, with a gap of `mt-2`. With no action, the markup is the same as before. `StageFrame` gets the optional prop `action?: ReactNode` and passes it to `ZeroState` only when it has a `message`. Alternative: own markup in `StageFrame` (rejected: a copy of the zero state; the catalog requires reuse).

### D6: The request to open the tab Code

- `RunTool` gets the props `selected?: Id` (the product entity ID of the first item of the selection, with no `outline` toggle), `onGoToView?: (type: Id) => void`, and `onGoToNewType?: () => void`. It computes the type with `viewTypeOf` (D1), and gives `StageFrame` the button as `action`. With no `onGoToView`, or no type, there is no button. The button has `data-stage-next`.
- `Page` adds `onGoToView(type)`. It selects the tab `Game` and increments a counter `codeCount` (a ref, as `revealCount`). Its `show` sets `reveal` to `undefined` and `open` to `{ target: 'product', type, origin: 'stage', code: n }`. When the open panel is the same product type, `show` runs at once and the panel stays mounted (the key does not change). Else, with an open panel, `show` runs through `closeGuard.current(show)`.
- `OpenType` gets `origin: 'stage'` and `code?: number`. `Below` passes `code={open.code}` to `ComponentTypeTool`.
- `ComponentTypeTool` gets `code?: number`. With a `code` at the mount, the tool starts on the tab `Code`, and the heading does not take the focus. At each new value (a `seenCode` state, as `seenReveal`), it selects the tab `Code`. After the render that shows the tab, a layout effect moves the focus to `New view` (`[data-new-view]`, add the attribute in `ComponentTypePanel.tsx` when it is not there), or else to the tab `Code` (`[role="tab"]` with the name `Code`).
- After a close of a panel with the origin `stage`, the focus effect of `Page` moves the focus to `[data-stage-next]`, or to the `nav` when the button is gone.
- `Content` passes `selected`, `onGoToView`, and `onGoToNewType` to `RunTool`.

### D7: The request to open the form of `New component type`

- `Page` adds `onGoToNewType()`. It selects the tab `Game`. Its `show` sets `reveal` and `open` to `undefined` and sets `newTypeRequest` to `{ n }` (a ref counter, as `pickCount`). With an open panel, `show` runs through `closeGuard.current(show)`.
- `Below` passes `newTypeRequest` to `ProductTool`. At a new `n` (a `seenNewType` state, as `seenPick`), `ProductTool` sets the select `Model` to `Game` and passes `openNewType={n}` to `ProductPanel`, then to `ComponentTypesSection`, `ComponentTypeList`, and `NewTypeForm`.
- `NewTypeForm` gets `openRequest?: number`. At a new value (a `seenOpen` state), when `newType` is defined, it does what its button does: clear the text, the problem, and the refusal, open the form, and set `pending.current = 'form'`, so the focus moves to `Label`. A form that is open already only gets the focus.
- `RunTool` disables `Go to New component type` when `input` is `undefined`, the same rule as `New component type`.

## Interfaces

```ts
// @thrashplay/wishem-ui: src/components/ZeroState.tsx
export interface ZeroStateProps {
  label: string
  message: string
  /** A control below the text, such as a button. */
  action?: ReactNode
}

// @thrashplay/wishem-workbench-app: src/components/StageFrame.tsx
export interface StageFrameProps {
  // ...the current props
  /** With `message`, a control below the text of the zero state. */
  action?: ReactNode
}
export const NO_VIEWS_MESSAGE: string // D4
export const NO_TYPE_MESSAGE: string // D4
export const goToViewName: (label: string) => string // `Go to New view of ${label}`
export const GO_TO_NEW_TYPE = 'Go to New component type'

// @thrashplay/wishem-workbench-app: src/tools/stage-next-step.ts (new)
/** D1. `undefined` when the product has no type. */
export const viewTypeOf: (product: Model, entity: Id | undefined) => ComponentTypeDefinition | undefined

// @thrashplay/wishem-workbench-app: src/tools/RunTool.tsx
export interface RunToolProps {
  // ...the current props
  selected?: Id
  onGoToView?: (type: Id) => void
  onGoToNewType?: () => void
}

// @thrashplay/wishem-workbench-app: src/Page.tsx (module scope, not exported)
interface OpenType {
  target: PanelModel
  type: Id
  component?: Id
  origin: 'component' | 'new' | 'problem' | 'list' | 'stage'
  /** A count: each new value selects the tab `Code` and moves the focus to `New view`. */
  code?: number
}

// @thrashplay/wishem-workbench-app: src/tools/ComponentTypeTool.tsx
interface ComponentTypeToolProps {
  // ...the current props
  code?: number
}

// @thrashplay/wishem-workbench-app: src/tools/ProductTool.tsx
interface ProductToolProps {
  // ...the current props
  /** A new `n` sets the select Model to `Game` and opens the form of `New component type`. */
  newTypeRequest?: { n: number }
}

// @thrashplay/wishem-workbench-app: ProductPanel, ComponentTypesSection, ComponentTypeList
//   openNewType?: number
// @thrashplay/wishem-workbench-app: src/components/NewTypeForm.tsx
export interface NewTypeFormProps {
  newType: NewType | undefined
  /** A count: each new value opens the form and moves the focus to `Label`. */
  openRequest?: number
}
```

The caller of each input: `Page` supplies `selected` (from `selection`), `onGoToView`, and `onGoToNewType` through `Content`; `RunTool` supplies the type ID; `Below` supplies `code` and `newTypeRequest`; `ProductTool` supplies `openNewType`.

## UI

**Option chosen (recommendation to the owner, open decision):** option A.

- A. A maker button below the text, in the center of the zero state (chosen). The text stays the one line of the zero state, and the button is the next step.
- B. The control name in the sentence as a link button. Rejected: a link in a muted line is hard to see, and the catalog has no inline link button.
- C. A `Callout` with the text and the button in the stage. Rejected: a callout is for a fault or a note, and the stage is not at fault.

```text
┌ Stage ───────────────────────────────────────────────┐
│                                                      │
│                        STAGE                         │
│  The product has no React views. A view draws a      │
│  component on the stage. Select New view in the tab  │
│  Code of a component type to make one, or make a     │
│  wish in Wishes.                                     │
│               [ Go to New view of Player ]           │
│                                                      │
└──────────────────────────────────────────────────────┘
```

The state for no type has the same layout with its text and `[ Go to New component type ]`.

- **Components and tokens:** no new token. `ZeroState` gets `action` (D5). `Button` with `variant='maker'`.
- **States:** the zero state with an action and with no action; the stage with no view and with no type, each with its button; `Go to New component type` disabled with no input port. The button has no loading state: it sends nothing. Each state in light and dark mode.
- **Style guide:** a new specimen "Zero state, an action" in `AppBarAndZeroState.tsx` (`ZeroState` with the label `Stage`, a text, and a maker button). The specimens "Stage, no views" and "Stage, no component type" of `RunControls.tsx` get their buttons (`Go to New view of Player`, `Go to New component type`), with no handler.
- **Narrow viewport:** the run area is above the panel. The button wraps with the text. After a press, the focus moves into the panel, and the browser scrolls it into view.
- **Keyboard and focus:** the button is in the focus order of the stage region, after the run controls. Enter and Space press it. The focus then goes to `New view` (or the tab `Code`), or to the field `Label` of the form. After `Back to the product panel`, the focus goes back to the stage button.

## Package Impact

| Package                            | Published | Bump  | Why                                                  |
| ---------------------------------- | --------- | ----- | ---------------------------------------------------- |
| `@thrashplay/wishem-ui`            | private   | minor | `ZeroState` takes `action`                           |
| `@thrashplay/wishem-workbench-app` | private   | minor | the two stage buttons, the new texts, the open paths |

No other package changes. The other users of `ZeroState` give no `action` and do not change. Three changesets: `1673-01-zero-state-action.md` (`@thrashplay/wishem-ui` minor), `1673-02-go-to-new-view.md` (`@thrashplay/wishem-workbench-app` minor), `1673-03-go-to-new-type.md` (`@thrashplay/wishem-workbench-app` minor).

## Rules of the tests

- Unit tests (vitest, jsdom) for each task: `ZeroState.test.tsx`, `StageFrame.test.tsx`, `stage-next-step.test.ts`, `RunTool.test.tsx`, `Page.test.tsx` (the open paths, the check, the focus), `NewTypeForm` through `ComponentTypeList.test.tsx` or its own test, and `ProductTool` tests where they exist. Change the expected texts of `RunTool.test.tsx` to D4.
- The browser test is the new first test of `tests/new-code.guide.spec.ts` (project `new-code`), so that it runs before the test makes a view: `step 0: the stage goes to New view of Player`. It selects the entity `Player` (the first entity), presses `Run`, waits for the stage text and the button `Go to New view of Player`, presses it, and checks the region `Component type Player`, the selected tab `Code`, and the focus on `New view`. It then restores the start state of step 1: it presses `Stop`, waits for `Stopped. Press Run to start the product.`, and presses `Back to the product panel`. Each wait and each action has its own limit below the test timeout of the file (90 s). The step 1 of the file then runs as before.
- The style guide test (`tests/style-guide.spec.ts`) covers the groups `run` (`RunControls.tsx`) and `app-bar` (`AppBarAndZeroState.tsx`) with a screenshot test and an axe test in each theme. Only CI compares screenshots; the task takes the baselines of the changed specimens from the CI run of the pull request.
- The UI test run of the change runs the project `new-code` 5 times (3 plain, 2 with `under-load.mjs`), and the project `style-guide` with `--grep "components-(run|app-bar)-"`, and gives the result line of each run.

## The test guide

In `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, after "Make a script and a view in the workbench", a section "The stage names the next step". Each result is the result after the change.

1. Make the copy of the fixture of "Make a script and a view in the workbench", step 1, and start the workbench with it. Select the entity `Player`, and press `Run`. Result: the stage shows `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` and the button `Go to New view of Player`.
2. Press `Go to New view of Player`. Result: the panel of `Player` shows with the tab `Code`, and the focus is on `New view`.
3. Press `New view`. Result: the page reloads. The stage shows the view of each `Player` entity, and the stage button is gone. Stop the server.
4. Run `wishem new no-type` in an empty folder, and remove the files of `no-type/product/model/definitions/`. Start `wishem workbench` in `no-type`, open the page, and press `Run`. Result: the stage shows `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` and the button `Go to New component type`.
5. Press `Go to New component type`. Result: the form of `New component type` is open, and the focus is in `Label`. Type `Player`, and press `Create`. Result: the stage shows the text of step 1 and the button `Go to New view of Player`. Stop the server.

### The same steps as a program

6. Run `pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=new-code`. Result: `11 passed` (the step 0 and the steps 1 to 10 of "Make a script and a view in the workbench"). Change the count `10 passed` of that section to `11 passed`.
7. Run `pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=style-guide --grep "components-(run|app-bar)-"`. Result: `8 passed` (a screenshot test and an accessibility test of the groups `run` and `app-bar`, in each theme). A run on a computer with no `CI` variable compares no screenshot.

## Risks / Trade-offs

- [The step 0 of `new-code` leaves `play` running or the panel open, and step 1 fails] → the step restores the state (Stop, `Back to the product panel`), and its waits check each one.
- [Two requests in one render (a press while a check shows)] → the counter makes each request new; the check runs `show` only after `Leave`.
- [`New view` does not show because the code part holds a view sidecar that the stage does not load] → the focus goes to the tab `Code` (D6).
- [The open pull request #2656 (undo and redo) and the fix #2623 (the Alt pick of the stage frame) change `Page.tsx` or `StageFrame.tsx`] → a merge conflict at most; no change of behavior overlaps.

## Migration Plan

No data. The new texts and buttons apply at the next load of the page.
