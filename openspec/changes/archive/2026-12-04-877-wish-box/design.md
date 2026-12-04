# Design

## Context

See `proposal.md` for the reason. #870 gives the decisions of the owner. On `main` (c400c48d), #876 gives:

- `agent/src/wishes/` (subpath `@thrashplay/wishem-agent/wishes`, no Node.js API): `createWishList`, `agentInputs`, `AgentPart`, `WishEntry` (with `reply?`, `problem?`, `undone?`), `UndoEntry` (`later`, `laterSeqs` on a refusal), `WishPayload` (`selection?: string[]`, `turns?: WishTurn[]`; the limit of 20 turns becomes 6, D3).
- `agent/src/runner/attach.ts`: each tool event gives a `WishReport` with the tool names; the end report; `wishKey` compares the state after a rewind (D6 of #876). `runner/undo.ts`: `liveInputs`, `planUndo`, the refusal texts.
- `agent/src/sessions.ts` (`OpenSession`), `tool-server.ts` (`WishSession`), `mcp.ts` (`TOOLS`, `TOOL_NAMES`), `tools/change.ts` (`submit`), `tools/types.ts` (`ToolContext`).
- `agent/src/adapters/prompt.ts` (`wishPrompt`: the lines `The place of the wish:`, `The selection:`, `The last turns:`, `The wish:`).
- `workbench-app/src/Page.tsx` (main area: `ProductTool` and the aside `Run`), `components/PromptBox.tsx` (W1: `working`, `onStop`, `disabled`, `disabledReason`), `MakerLine`, `SpiritLine`, `Badge`, `Callout`, `Button`, `tools/use-part.ts`, `tools/ProductTool.tsx` (`selected`, `source`), `outcome-text.ts`, `style-guide/sections/components/*`, `scripts/e2e-server.ts`, `scripts/call-tools.ts`, `tests/start-fake.ts`, `src/test/code-guide.ts`.

`design-record.md` has the alternatives, the reconciliation with #876, the decisions that a user sees, the risks, and the open work.

## Goals / Non-Goals

Goals: the scope of #877, and steps 1, 2, and 6 of the Result of #870 through the page.

Non-goals: the component type panel and the place `component-type` (#878), a wish while the product construct is paused (#870 question 2), a stored conversation, Markdown in a reply.

## Decisions

### D1. The tool `reply` gives the structured answer

The tags and the assumptions come from structured data. The new tool `reply` (last in `TOOLS`, `readOnly: true`) takes `{ text, changes: [{ target, text }], assumptions }` (limits in the spec `wishem/agent/tool-server`; Zod schema `replySchema` in `tools/schemas.ts`). It sends no input.

The check (`tools/reply.ts`): `liveInputs(context.record())` filtered by `source === <wish>`. The target of an input: the type starts with `<stores.product>/` or `<codeParts.product>/` → `product`; `<stores.workbench>/` or `<codeParts.workbench>/` → `workbench`; each other type has no target. The function `answerProblem(context, answer)` gives the two error texts of the spec, the first problem only. The tool gives `SESSION_CLOSED` (`change.ts`) when `!context.isOpen()` and keeps no answer. On a pass, `context.setAnswer(answer)` and the result `{ ok: true, value: { answer } }`.

The session (`sessions.ts`) keeps `answer` and its `seq` mark: the last `seq` of the record at the call. `WishSession.answer()` gives the answer when no live input of the wish has a `seq` after the mark and `answerProblem` still passes on the live inputs of the wish, else `undefined` (the spec "A change after the reply removes the answer"; a rewind that removes a tagged change gives no answer). The check is in `answer()`, so no change tool needs a hook. The wish ID is the port ID of the session.

### D2. The answer in the entry

`WishReport.answer?` and `WishEntry.answer?`. `parseWishReport` checks the shape and the limits of D1 (one shared `isWishAnswer` in `src/wishes/answer.ts`), else `The report is not correct.`. `setEntry` copies it. In `attach.ts`, the end report and each report of a stopped, failed, or timed-out run read `session.answer()` before `session.close()` (the session keeps the answer after the close). `reportOf` and `wishKey` include `answer`, so the truth after a rewind (D6 of #876) keeps it. A tool event report carries no answer.

### D3. The last turns (question 4 of #870)

`lastTurns(part)` and `turnReply(entry)` in `src/wishes/turns.ts`, exported from `./wishes`. Constants `TURN_COUNT = 6` and `TURN_TEXT_LIMIT = 2000`. The rules and texts are in the spec `wishem/agent/wish-list`. `cut(text)` gives `text` when it has at most 2000 characters, else the first 1999 characters and `…` (count UTF-16 code units, as `String.prototype.length` does; a cut does not split a surrogate pair: when the character at 1998 is a high surrogate, cut at 1998). The page calls `lastTurns` at the send, so the record holds the turns of each wish (replay gives the same prompt). The hub also caps what reaches the standard input: `applyWish` refuses more than `TURN_COUNT` turns, a turn text over `TURN_TEXT_LIMIT`, a selected ID over 200 characters, and a `componentType` over 200 characters (spec `wishem/agent/wish-list`; the old limit of 20 turns goes). `wishPrompt` indents each line of a turn text after its first line by 4 spaces (spec `wishem/agent/claude-adapter`; Task 2).

### D4. The selection and the place

`ProductTool` gets `onSelection?: (selection: readonly string[]) => void`. It calls it on each change of `selected` or `source` with `[]` or `["<source>:<id>"]` (`source` is `product` or `workbench`). `Page` keeps the value in state and gives it to the wish tool. `ProductTool` also calls `onSelection([])` when it unmounts (the cleanup of the same effect), so a wish carries no entity of a panel that is gone. The place is always `{ kind: 'wish-box' }`. `wishPrompt` does not change: it prints the items as they are. The guide topic gives the form.

### D5. Plain text

Each text of the model and of the designer goes into React as a string child: no `dangerouslySetInnerHTML`, no Markdown library, no `href`, no `style` from a text. Line breaks show with `whitespace-pre-wrap break-words`. React escapes `<`, `&`, and quotes. Tests: the unit test of `WishTurn` (Task 3) and the Playwright step 6 (Task 5), with the reply of the spec scenario "A reply with HTML". A test in Task 3 also reads each new `.ts` and `.tsx` file of the wish box and fails when it has `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `createContextualFragment`, or `DOMParser`. The unit test and step 6 check that the turn has only the elements of the components (none of `img`, `script`, `a`, `strong`, `em`, `b`) and that its `textContent` holds the text.

### D6. The wish tool

`tools/WishTool.tsx` reads `usePart(port, 'agent')` and gives props to the pure `WishDock`. State of the page only: `sending` (the wish ID of a send in flight), the text of a refusal line, the open undo check (`{ seq, wish, items, laterSeqs }`), `undoSending`, and `box` (`{ key, draft }` of the prompt box).

- **Send:** `wish = 'wish-' + crypto.randomUUID()`; set `sending = wish` at once; `sendInput(input, agentInputs.wish({ wish, text, place, selection, turns: lastTurns(part) }))`. `sending` ends when the part holds an entry with that wish ID, or when the outcome is not ok. Not ok: `Not sent. ` + `outcomeText(outcome, 'the wishes')`, and the box is remounted (`box.key + 1`, `box.draft = text`), so it holds the refused text with no mark of a sent wish (the mark would empty it at the end of a later wish). `WishDock` moves focus to the text after a remount.
- **Working:** `working = sending !== undefined` or the last entry has `running` or `stopping`. `PromptBox` gets `working`, so a second Enter sends nothing. `Stop` sends `agentInputs.stop(sending ?? last.wish)`; the link keeps the order of inputs, and a refusal of the stop (the wish ended first, or was refused) shows nothing.
- **Undo:** the target is `part.wishes.findLast(changes >= 1 && undone === undefined)`. The button is enabled when a target exists, no entry runs, `sending` is unset, `undoSending` is false, and `part.undo?.status !== 'pending'`. Press: `undoSending = true`, send `agentInputs.undo({ wish: target.wish })`; `undoSending` ends at the outcome. The result is `part.undo` with `seq` equal to the `seq` of the outcome. `refused` with `laterSeqs` (non-empty): open the check with `part.undo.wish`, `later`, and `laterSeqs`. `refused` with no `laterSeqs`: `Not undone. ` + the problem. `Undo all`: `undoSending = true`, `agentInputs.undo({ wish: check.wish, includeLater: laterSeqs })`; a new refusal with a list replaces the items of the check. `done`: close the check.
- **The check closes** (and drops `laterSeqs`) when an entry runs or `sending` is set, or when the target is not `check.wish`. The hub also refuses an undo whose `wish` is not the target (spec `wishem/agent/wish-list`).
- **Focus:** `WishDock` moves focus to `Cancel` when `check` changes from unset to set, and, when it changes back, to `Undo last wish` or, when that button is disabled, to the text of the prompt box. A check at the first draw takes no focus.
- **The notes of the check** come from `copyNotes(items)` of `src/wishes/undo-notes.ts` (exported from `./wishes`), which `refusalText` of `runner/undo.ts` also uses. A path item starts with `workbench: ` or `product: `. The check shows each item one time.

### D7. The place in the shell

`Page` renders `<WishTool>` after `Content`, in the column of the page, only with a port and a part `agent`. The dock does not scroll with the main area. The dock is the same on each width: full width at the bottom. The new token `--dock-max-height: min(26rem, 50vh)` is in `styles/tokens.css` and in the tokens section of the style guide (Task 3). The dock is a flex column: header and prompt box never shrink (`shrink-0`), and the conversation takes the rest and scrolls. An open undo check replaces the conversation: the log stays mounted and hidden, and the items of the check scroll in the rest while its title, `Cancel`, and `Undo all` stay in view. On the pages with a baseline, the dock changes the screenshots: Task 4 updates them.

### D8. The conversation lasts for the run

The part `agent` is the conversation. The construct writes no part `agent` to the disk, and the record that an undo needs is not on the disk. So a new start shows no turn, and a page reload shows the same turns.

### D9. Test adapters

- Playwright (Task 5): `e2e-server.ts --wish-box` (port 4198) mounts a copy of the sample product, as `--agent-ring` does, with folders from `mkdtemp` for the model, the product, the scripts, and the views. It removes only these folders when it stops. Its adapter is `createWishBoxAdapter` in `tests/wish-box-agent.ts` (test code): a map from the wish text to a script of `tests/fixtures/wish-box/scripts.json`. An unknown text gives the reply `No script for this wish.` with no call. It keeps each `WishRequest` with no `tools` field, and the server gives the list at `/__wish-requests`.
- References: the calls of `asset-calls.json` use `$n.path` references to earlier results (`$2.hash`, `$3.asset`). The resolver of `scripts/call-tools.ts` moves to `src/test/call-references.ts` (`resolveArguments`, `UnresolvedReference`), and `call-tools.ts` and `createWishBoxAdapter` both use it. The adapter is an `AgentAdapter` of test code that calls each tool through the tool server like `createScriptedAdapter`, with the arguments resolved from the `structuredContent` of the earlier calls. An unresolved reference gives the problem code `failed` and no call. `createScriptedAdapter` does not change.
- Hold point of a hand edit: the server counts `onCodeSync` calls whose `taken` holds a given path. The route `/__wish-box-syncs?path=<path>&count=<n>` answers when the count reaches `n`, from the event (no poll). The test reads the count, edits the file, and waits for `count + 1` before it presses `Undo last wish` or `Undo all`.

## Interfaces

```ts
// agent: src/wishes/answer.ts (exported from ./wishes and the root)
export type AnswerTarget = 'product' | 'workbench'
export interface WishAnswer {
  text: string
  changes: readonly { target: AnswerTarget; text: string }[]
  assumptions: readonly string[]
}
export const ANSWER_LIMITS: { text: 4000; changes: 50; changeText: 500; assumptions: 20; assumptionText: 500 }
export const isWishAnswer: (value: unknown) => value is WishAnswer
export const TAG_OF: Readonly<Record<AnswerTarget, 'game' | 'workbench'>>
// agent: src/wishes/wish-list.ts
interface WishEntry {
  /* … */ answer?: WishAnswer
}
interface WishReport {
  /* … */ answer?: WishAnswer
}
// agent: src/wishes/turns.ts
export const TURN_COUNT = 6
export const TURN_TEXT_LIMIT = 2000
export const lastTurns: (part: AgentPart) => WishTurn[]
export const turnReply: (entry: WishEntry) => string
// agent: src/wishes/undo-notes.ts (exported from ./wishes; used by runner/undo.ts and UndoCheck)
export const copyNotes: (items: readonly string[]) => string[]
// agent: agentInputs.undo
undo: (options?: { wish?: string; includeLater?: readonly number[] }) => Input
// agent: src/sessions.ts, src/tool-server.ts
interface OpenSession {
  /* … */ setAnswer(answer: WishAnswer, mark: number): void
}
interface WishSession {
  /* … */ answer(): WishAnswer | undefined
}
// agent: src/tools/types.ts
interface ToolContext {
  /* … */ readonly wish: string
  readonly setAnswer: (answer: WishAnswer) => void
}
// Each file that builds a ToolContext takes the two fields: src/test-support.ts, src/guide.test.ts,
// src/tools/assets.test.ts, src/tools/write-code.test.ts
// agent: src/tools/reply.ts
export const reply: Tool<z.infer<typeof replySchema>>

// workbench-app: src/components/WishTurn.tsx
export interface WishTurnProps {
  wish: string
  status: WishStatus
  tools: readonly string[]
  changes: number
  reply?: string
  answer?: WishAnswer
  problem?: string
  undone: boolean
}
// workbench-app: src/components/UndoCheck.tsx
export interface UndoCheckProps {
  items: readonly string[] // shown once each
  busy?: boolean
  onUndoAll: () => void
  onCancel: () => void
}
// workbench-app: src/components/WishDock.tsx
export interface WishDockProps {
  turns: readonly (WishTurnProps & { key: string })[]
  working: boolean
  disabledReason?: string // 'Not connected', 'An undo runs.'
  sendLine?: string
  canUndo: boolean
  undoBusy: boolean
  undoLine?: string
  check?: UndoCheckProps
  boxKey: number // a new value remounts the prompt box
  draft: string // the text of a new box
  onSend: (text: string) => void
  onStop: () => void
  onUndo: () => void
}
// workbench-app: src/tools/WishTool.tsx
export interface WishToolProps {
  port: PagePort
  input: InputPort | undefined
  selection: readonly string[]
}
// workbench-app: src/tools/ProductTool.tsx
interface ProductToolProps {
  /* … */ onSelection?: (selection: readonly string[]) => void
}
```

## Data Model

New: `WishAnswer`. Modified: `WishEntry`, `WishReport`, `OpenSession`, `WishSession`. The undo check of the page is new state.

```mermaid
classDiagram
  AgentPart "1" o-- "0..100" WishEntry : wishes
  WishEntry "1" o-- "0..1" WishAnswer : answer
  WishAnswer "1" o-- "0..50" AnswerChange : changes
  WishSession "1" --> "0..1" WishAnswer : answer()
  WishTurn ..> WishEntry : turnReply
```

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> pending : Undo last wish
  pending --> idle : done
  pending --> notUndone : refused, no list
  pending --> check : refused with laterSeqs
  check --> pendingAll : Undo all
  check --> idle : Cancel, a wish starts, or the target changes
  pendingAll --> idle : done
  pendingAll --> check : refused with a new list
  notUndone --> pending : Undo last wish
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (wish tool)
  participant H as Workbench construct
  participant R as Agent subsystem
  participant T as Tool server
  participant A as Adapter (claude -p)
  P->>H: agent/wish {wish, text, place, selection, turns}
  H-->>R: applied
  R->>T: openSession(wish)
  R->>A: run (prompt with place, selection, turns)
  A->>T: setField (Bearer token)
  T->>H: product/set-field, source = wish
  R->>H: agent/report (tools)
  H-->>P: part agent (tools)
  A->>T: reply {text, changes, assumptions}
  T->>T: check targets against live inputs of the wish
  alt a target does not agree
    T-->>A: error text
  end
  A-->>R: result (reply text)
  R->>T: session.answer(), close()
  R->>H: agent/report {status, reply, answer}
  H-->>P: part agent (answer)
  P->>H: agent/undo {wish}
  alt later changes
    R->>H: agent/report undo refused, laterSeqs
    P->>P: undo check
    P->>H: agent/undo {wish, includeLater}
  end
  R->>H: hub/rewind, agent/report undo done
```

## C4 diagrams

No change of the context level or the container level. `workbench-app` already depends on `agent`. The final review runs `render.mjs --check`.

## UI

Option chosen: **a dock at the bottom of the page, full width** (see `design-record.md` for the two other options). Reason: the dock is in view with the stage and the product panel, and a long reply has the full width.

```text
┌ App bar ───────────────────────────────────────────────────────────────┐
├ main: Product panel ─────────────────────┬ Run (672 px) ───────────────┤
│ …                                        │ run bar, stage              │
├ Wishes ────────────────────────────────────────────── [Undo last wish] ┤
│ > make the color fill flicker                                          │
│ The color fill flickers.                                               │
│ [GAME] The script Color picks a warm color two times a second.         │
│ ASSUMPTIONS  Two times a second.                                       │
│ > wait                                                   [STOPPED]     │
│ 1 change stays. Undo removes it.                                       │
│ ┌ The undo also removes later changes ─────────────────────────────┐   │
│ │ product: scripts/Count.ts                                         │   │
│ │ A copy of each code file stays in .wishem/replaced/.              │   │
│ │                                          [Cancel] [Undo all]      │   │
│ └───────────────────────────────────────────────────────────────────┘   │
│ ┌ Wish ─────────────────────────────────────────────────────────────┐   │
│ │ Describe a change to your game or to the workbench.               │   │
│ └ Enter to send · Shift+Enter for a new line            [Make a wish] ┘ │
│ Not sent. …                                                            │
└────────────────────────────────────────────────────────────────────────┘
```

Components (each new one in the style guide in each state of the spec of the catalog):

- `WishTurn` (new): `MakerLine` for the wish; the status badges on the line of the wish (`Badge` `warning` `Stopped`, `neutral` `Undone`); the tool list `<ol aria-label="Tool calls">` as one wrapped line of mono names joined by `·`, `text-small text-fg-muted`, the last name `text-spirit-text` while running; `SpiritLine` for the answer text or the reply; each change as a row `Badge neutral` + text in `text-ui text-fg`; `Assumptions` as `font-mono text-label uppercase text-fg-muted` and each assumption as a `SpiritLine` in a `<ul>`; `The agent did not tag its changes.` and the stop line in `text-small text-fg-muted`; a failure as `Callout danger` with the title `The wish failed`.
- `UndoCheck` (new): `Callout warning` with a `<ul>` of the items in mono, the notes, and `Button neutral Cancel` + `Button danger Undo all` (with `loading`).
- `WishDock` (new): `<aside aria-label="Wishes">` with `flex flex-col max-h-(--dock-max-height) overflow-hidden border-t border-line bg-surface p-4 gap-3`; header row; the conversation `<div role="log" aria-label="Conversation" tabIndex={0}>` with `min-h-12 flex-1 overflow-y-auto` and the attribute `hidden` while the check is open; the undo check in a wrapper with `flex min-h-0 flex-1 flex-col` (the `Callout` has the prop `fill`, and the items scroll in `UndoCheck`); the header and the box have `shrink-0`; `PromptBox` (`label 'Wish'`, `minLines` (prop, default 2), `maxLines 6`); the lines `Not sent.`/`Not undone.` in `text-small text-danger-text`.
- One new token, `--dock-max-height` (D7). Reused: `PromptBox`, `MakerLine`, `SpiritLine`, `Badge`, `Callout`, `Button`.

States: each specimen of the spec of the catalog, in light and dark. Loading: `Undo last wish` and `Undo all` with `loading`. Empty, error, and disabled: see the spec of the catalog and D6.

Narrow viewport (below 1200 px): the same dock and the same maximum height; the header wraps; the check buttons wrap. The specimen "Wish dock, narrow" is 320 px wide and uses `minLines` 1, so the full prompt box shows.

Keyboard and focus: the order of the spec "The wish dock with a keyboard". The log has `tabIndex={0}` so a keyboard can scroll it. While the check is open, the log is hidden and not in the focus order, and the list of the check (a group `Later changes` with `tabIndex={0}`) takes its place before `Cancel`. The focus moves on the transition of `check` only (D6): to `Cancel` at the open, and at the close to `Undo last wish` or, when it is disabled, to the text of the prompt box. The focus rules of `PromptBox` (W1) stay. The log scrolls to the end with `scrollTop = scrollHeight` in a layout effect when the number of turns or the last turn changes.

## Examples

The page sends (through the link):

```json
{
  "type": "agent/wish",
  "payload": {
    "wish": "wish-5d0e8c1a-2b3f-4c4d-9e5f-6a7b8c9d0e1f",
    "text": "now slower",
    "place": { "kind": "wish-box" },
    "selection": ["product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607"],
    "turns": [
      {
        "wish": "make the color fill flicker",
        "reply": "The color fill flickers.\n[game] The script Color picks a warm color two times a second.\nAssumptions: Two times a second."
      }
    ]
  }
}
```

The hub answers `{ "ok": true, "seq": 57 }`, or `{ "ok": false, "reason": "invalid", "problems": [{ "message": "A wish runs. Stop it or wait for its reply." }] }` for a second wish.

The agent calls `reply` with `{ "text": "The color fill flickers.", "changes": [{ "target": "product", "text": "The script Color picks a warm color two times a second." }], "assumptions": ["Two times a second."] }`. Result: `{ "answer": { … } }`. Error (the wish wrote `AppBar.ts` of the workbench too): `The wish changed the target workbench, but the reply tags no change "workbench".`

## Security

- D5: no text of the model becomes markup.
- The tool `reply` changes nothing and reads only the record. A client without the token of the open session cannot call it (#874).

## Failure Modes

| Failure                                             | Behavior                                                                                 | Recovery                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| The agent does not call `reply`                     | The turn shows the reply and `The agent did not tag its changes.`                        | None. The system prompt asks for the call.        |
| `reply` before the last change                      | `answer()` gives `undefined` (D1)                                                        | As above.                                         |
| `reply` with a wrong tag                            | The tool gives the error text                                                            | The agent calls `reply` again.                    |
| `reply` after the session closed, or after a rewind | `SESSION_CLOSED`, or `answer()` is `undefined` (D1)                                      | None.                                             |
| The link ends during a send                         | `Not sent. The connection ended before an answer. Look at the wishes after it connects.` | The part shows the truth after the link connects. |
| A second page sends a wish                          | This page shows the working state from the part                                          | None.                                             |
| A hand edit between the refusal and `Undo all`      | The undo is refused again; the check shows the new list                                  | Press `Undo all` again.                           |
| A wish starts while the check is open               | The check closes (D6); the hub refuses an undo of a wish that is not the target          | Press `Undo last wish` again.                     |
| The workbench restarts                              | The conversation is empty (D8)                                                           | None.                                             |

Each send is one input. `WishTool` sets `sending` before the input leaves, so the box is locked until the part shows the wish or the hub refuses it (D6). A second page can send a wish at the same time; the hub refuses one of them.

## Migration Plan

None. The new field `answer` is optional. A part of an earlier run is not on the disk.

## Package Impact

| Package                            | Published | Bump  | Why                                             |
| ---------------------------------- | --------- | ----- | ----------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | Tool `reply`, answer, turns, caps, undo `wish`. |
| `@thrashplay/wishem-workbench-app` | private   | minor | Wish box, selection, token, e2e mode.           |
| `@thrashplay/wishem`               | private   | patch | Dependent.                                      |

Changesets: `877-01-reply-tool.md` (agent minor, wishem patch), `877-02-wish-box.md` (workbench-app minor, wishem patch).

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Start: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --wish-box`, and open `http://127.0.0.1:4198/`. `REQ` is `curl -s http://127.0.0.1:4198/__wish-requests`. The results are the results after the change.

1. Look at the region `Wishes`. Result: `No wishes yet. Type a wish below.`, the empty prompt box, and the disabled `Undo last wish`.
2. Select the entity Color in the product panel. Type `make the color fill flicker` and press Enter. Result: the box shows `Stop` for a short time; the turn shows the tool names; then the turn shows `The color fill flickers.`, the badge `GAME` with its change, and `Assumptions` with `Two times a second.` The stage shows the new color. The last item of `REQ` has the place `wish-box`, the selection `product:<ID of Color>`, and no turn.
3. Type `wait` and press Enter. Result: the turn shows `writeScript`, and the box shows `Stop`. The last item of `REQ` has one turn: the first wish and its reply with `[game]`. Press `Stop`. Result: `Stopped`, `1 change stays. Undo removes it.`, and the scripts copy has `Count.ts` with `+ 10`.
4. Press `Undo last wish`. Result: `Count.ts` has its first text, and the turn of `wait` shows `Undone`. Press it again. Result: the color has its first value, `Hold.ts` does not exist, and the first turn shows `Undone`. The turn of `wait` stays and shows `Undone`: the agent subsystem reports it again after the rewind. The box stays ready for a new wish.
5. Send `make the color fill flicker` again. Edit `Count.ts` of the scripts copy by hand (hand edit 1), and wait for its sync event (D9). Press `Undo last wish`. Result: the undo check names `product: scripts/Count.ts` one time with the copy note, and no file changes. Edit `Count.ts` again (hand edit 2, which overwrites hand edit 1 on the disk), wait for its sync event, and press `Undo all`. Result: the check names the list again with the new `seq` numbers, and no file changes. Press `Undo all`. Result: `Count.ts` has its first text, `.wishem/replaced/` holds hand edit 2 only (the storage copies a file that it overwrites, and the person overwrote hand edit 1), and the turn shows `Undone`.
6. Send `show html`. Result: the turn shows the reply of the spec scenario "A reply with HTML" with each character, the page has no new image and no link, and the console has no error.
7. Send `no tags`. Result: `Done.` and `The agent did not tag its changes.`
8. Stop the server. Start the workbench as step 6 of the test guide of #876 does (`openspec/changes/archive/2026-12-03-876-agent-subsystem/design.md`: the normal start, a `PATH` with no `claude`). Open the page, and send a wish. Result: the turn shows `The wish failed` and the text of `not-installed`.
9. Send `make me an iron ring sprite` (mode `--wish-box`). Result: the calls of #901 run with their `$n` references resolved from the earlier results, the turn shows the tags, and the stage shows the ring. Press `Undo last wish`. Result: the asset is gone.
10. The owner only, with approval (a real call of Anthropic): `wishem workbench` in a project of the sample product. Send `make the color fill flicker`, then `make me an iron ring sprite`. Result: the color changes, each reply tags its changes and states its assumptions, the ring is on the stage, and one undo of each wish removes its changes. Stop a wish while it runs: the changes stay, and one undo removes them.

Automated forms: steps 1 to 7 and 9 in `workbench-app/tests/wish-box.guide.spec.ts` (Task 5). Step 8: the page part in `src/tools/WishTool.test.tsx` (a failed report, Task 4); the start with no `claude` is step 6 of #876 (`start.agent.guide.test.ts`). The removal of the folders of the mode: `src/e2e-server.wish-box.test.ts` (Task 5). The Claude adapter path of the answer and the turns: `workbench-app/src/start.wish-box.guide.test.ts` (Task 6, the fake command). Hold points: the tool names in the page (the part `agent`), the `applied` events, the `onCodeSync` count of D9 for each hand edit, the line `fake: waiting`. No test starts the real `claude`.
