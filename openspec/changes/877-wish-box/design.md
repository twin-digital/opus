# Design

## Context

See `proposal.md` for the reason. #870 gives the decisions of the owner. On `main` (c400c48d), #876 gives:

- `agent/src/wishes/` (subpath `@thrashplay/wishem-agent/wishes`, no Node.js API): `createWishList`, `agentInputs`, `AgentPart`, `WishEntry` (`wish`, `text`, `place`, `seq`, `status`, `tools`, `changes`, `reply?`, `problem?`, `undone?`), `UndoEntry` (`later`, `laterSeqs` on a refusal), `WishPayload` (`selection?: string[]`, `turns?: WishTurn[]`, at most 20).
- `agent/src/runner/attach.ts`: each tool event gives a `WishReport` with the tool names; the end report; `wishKey` compares the state after a rewind (D6 of #876). `runner/undo.ts`: `liveInputs`, `planUndo`, the refusal texts.
- `agent/src/sessions.ts` (`OpenSession`: `wish`, `port`, `isOpen`), `tool-server.ts` (`WishSession`: `wish`, `url`, `token`, `close`), `mcp.ts` (`TOOLS`, `TOOL_NAMES`), `tools/change.ts` (`submit`), `tools/types.ts` (`ToolContext` with `stores`, `codeParts`, `record`).
- `agent/src/adapters/prompt.ts` (`wishPrompt`: the lines `The place of the wish:`, `The selection:`, `The last turns:`, `The wish:`).
- `workbench-app/src/Page.tsx` (main area: `ProductTool` and the aside `Run`), `components/PromptBox.tsx` (W1: `working`, `onStop`, `disabled`, `disabledReason`), `MakerLine`, `SpiritLine`, `Badge`, `Callout`, `Button` (`loading`, variants `neutral`, `danger`), `tools/use-part.ts`, `tools/ProductTool.tsx` (local state `selected`, `source`), `outcome-text.ts`, `style-guide/sections/components/*`, `tests/style-guide.spec.ts`, `scripts/e2e-server.ts`, `tests/start-fake.ts`, `src/test/code-guide.ts`.

`design-record.md` has the alternatives, the reconciliation with #876, and the decisions that a user sees.

## Goals / Non-Goals

Goals: the items of the scope of #877, and steps 1, 2, and 6 of the Result of #870 through the page.

Non-goals: the component type panel and the place `component-type` (#878), a wish while the product construct is paused (#870 question 2), a store of the conversation on the disk, Markdown in a reply.

## Decisions

### D1. The tool `reply` gives the structured answer

The tags and the assumptions come from structured data, not from the reply text. The new tool `reply` (last in `TOOLS`, `readOnly: true`) takes `{ text, changes: [{ target, text }], assumptions }` (limits in the spec `wishem/agent/tool-server`; Zod schema `replySchema` in `tools/schemas.ts`). It sends no input.

The check (`tools/reply.ts`): `liveInputs(context.record())` filtered by `source === <wish>`. The target of an input: the type starts with `<stores.product>/` or `<codeParts.product>/` → `product`; `<stores.workbench>/` or `<codeParts.workbench>/` → `workbench`; each other type has no target. The two error texts of the spec, the first problem only. On a pass, `context.setAnswer(answer)` and the result `{ ok: true, value: { answer } }`.

The session (`sessions.ts`) keeps `answer` and its `seq` mark: the last `seq` of the record at the call. `WishSession.answer()` gives the answer when no live input of the wish has a `seq` after the mark, else `undefined` (the spec "A change after the reply removes the answer"). The check is in `answer()`, so no change tool needs a hook. The wish ID is the port ID of the session.

### D2. The answer in the entry

`WishReport.answer?` and `WishEntry.answer?` (type `WishAnswer`). `parseWishReport` checks the shape and the limits of D1 (one shared `isWishAnswer` in `src/wishes/answer.ts`), else `The report is not correct.`. `setEntry` copies it. In `attach.ts`, the end report and each report of a stopped, failed, or timed-out run read `session.answer()` before `session.close()` (the session keeps the answer after the close, so the order is safe; read it first all the same). `reportOf` and `wishKey` include `answer`, so the truth after a rewind (D6 of #876) keeps it. A tool event report carries no answer.

### D3. The last turns (question 4 of #870)

`lastTurns(part)` and `turnReply(entry)` in `src/wishes/turns.ts`, exported from `./wishes`. Constants `TURN_COUNT = 6` and `TURN_TEXT_LIMIT = 2000`. The rules and texts are in the spec `wishem/agent/wish-list`. `cut(text)` gives `text` when it has at most 2000 characters, else the first 1999 characters and `…` (count UTF-16 code units, as `String.prototype.length` does; a cut does not split a surrogate pair: when the character at 1998 is a high surrogate, cut at 1998). Lines join with `\n`. The page calls `lastTurns` at the send, so the record holds the turns of each wish (replay gives the same prompt).

Reason for 6: the turns go to the standard input of `claude -p` for each wish; 6 turns of at most 4000 characters are at most about 24000 characters, and the agent reads the model again with `query`. The constant is one place to change.

### D4. The selection and the place

`ProductTool` gets `onSelection?: (selection: readonly string[]) => void`. It calls it on each change of `selected` or `source` with `[]` or `["<source>:<id>"]` (`source` is `product` or `workbench`). `Page` keeps the value in state and gives it to the wish tool. The place is always `{ kind: 'wish-box' }`. `wishPrompt` does not change: it prints the items as they are. The guide topic gives the form.

### D5. Plain text

Each text of the model and of the designer goes into React as a string child: no `dangerouslySetInnerHTML`, no Markdown library, no `href`, no `style` from a text. Line breaks show with `whitespace-pre-wrap break-words`. React escapes `<`, `&`, and quotes. Tests: the unit test of `WishTurn` (Task 3) and the Playwright step 6 (Task 5), with the reply of the spec scenario "A reply with HTML". A test in Task 3 also reads each new `.tsx` file of the wish box and fails when it has `dangerouslySetInnerHTML`.

### D6. The wish tool

`tools/WishTool.tsx` reads `usePart(port, 'agent')` and gives props to the pure `WishDock`. State of the page only: the text of a refusal line, the open undo check (`{ seq, items, laterSeqs }`), and the busy flag of `Undo last wish`.

- **Send:** `wish = 'wish-' + crypto.randomUUID()`; `sendInput(input, agentInputs.wish({ wish, text, place, selection, turns: lastTurns(part) }))`. Not ok: `Not sent. ` + `outcomeText(outcome, 'the wishes')`.
- **Working:** the last entry has `running` or `stopping`. `PromptBox` gets `working`. `Stop` sends `agentInputs.stop(last.wish)`. A refusal of the stop (the wish ended first) shows nothing.
- **Undo:** enabled per the spec (a target exists: `findLast(changes >= 1 && undone === undefined)`, no entry runs, `part.undo?.status !== 'pending'`). Send `agentInputs.undo()`; the result is `part.undo` with `seq` equal to the `seq` of the outcome. `refused` with `laterSeqs` (non-empty): open the check with `later` and `laterSeqs`. `refused` with no `laterSeqs`: `Not undone. ` + the problem. `Undo all`: `agentInputs.undo({ includeLater: laterSeqs })`; a new refusal with a list replaces the items of the check. `done`: close the check.
- The copy note of the check uses the rule of the spec of the catalog on the items (a path item starts with `workbench: ` or `product: `).

### D7. The place in the shell

`Page` renders `<WishTool>` after `Content`, in the column of the page, only with a port and a part `agent`. The dock does not scroll with the main area. On a wide page and a narrow page the dock is the same: full width at the bottom. See "UI".

### D8. The conversation lasts for the run

The part `agent` is the conversation. The construct writes no part `agent` to the disk, and the record that an undo needs is also not on the disk. So a new start shows no turn, and a page reload shows the same turns.

### D9. Test adapters

- Playwright (Task 5): `e2e-server.ts --wish-box` (port 4198) mounts a copy of the sample product, as `--agent-ring` does, with new folders from `mkdtemp` for the model, the product, the scripts, and the views, and removes them when it stops. Its adapter is `tests/wish-box-agent.ts` (test code): a map from the wish text to an `AgentScript` of `tests/fixtures/wish-box/scripts.json`, run with `createScriptedAdapter`. An unknown text gives the reply `No script for this wish.` with no call. It keeps each `WishRequest` with no `tools` field, and the server gives the list at `/__wish-requests`.
- The fake Claude command (Task 6): new fake scripts `agent/tests/fake/reply.json` (calls `setField` and `reply`, fixture `html-reply`) and `agent/tests/claude-stream/html-reply.ndjson` (its `result` holds the HTML text of the spec).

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
  items: readonly string[]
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

New: `WishAnswer`. Modified: `WishEntry`, `WishReport`, `OpenSession`, `WishSession`. The lifecycle of a wish does not change. The undo check of the page is new state.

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
  check --> idle : Cancel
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
  P->>H: agent/undo
  alt later changes
    R->>H: agent/report undo refused, laterSeqs
    P->>P: undo check
    P->>H: agent/undo {includeLater}
  end
  R->>H: hub/rewind, agent/report undo done
```

## C4 diagrams

No change of the context level or the container level. The page already reads the hub through the link and `workbench-app` already depends on `agent`. The final review runs `render.mjs --check`.

## UI

Option chosen: **a dock at the bottom of the page, full width** (see `design-record.md` for the two other options). Reason: the dock is in view with the stage and the product panel, a long reply has the full width, and the layout of the main area does not change.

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
│ query · writeScript                                                    │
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
- `WishDock` (new): `<aside aria-label="Wishes">` with `border-t border-line bg-surface p-4 grid gap-3`; header row; the conversation `<div role="log" aria-label="Conversation" tabIndex={0}>` with `max-h-[min(20rem,35vh)] overflow-y-auto`; `PromptBox` (`label 'Wish'`, `minLines 2`, `maxLines 6`); the lines `Not sent.`/`Not undone.` in `text-small text-danger-text`.
- No new token. Reused: `PromptBox`, `MakerLine`, `SpiritLine`, `Badge`, `Callout`, `Button`.

States: each specimen of the spec of the catalog, in light and in dark. Loading: `Undo last wish` and `Undo all` with `loading`. Empty: `No wishes yet. Type a wish below.` Error: failed turn, `Not sent.`, `Not undone.` Disabled: `Not connected` (no input port), `An undo runs.` (undo pending).

Narrow viewport (below 1200 px): the same dock; the conversation height is `min(20rem, 35vh)`; the header wraps; the check buttons wrap. The specimen "Wish dock, narrow" is 320 px wide.

Keyboard and focus: the order of the spec "The wish dock with a keyboard". The log has `tabIndex={0}` so a keyboard can scroll it. When the check opens, focus goes to `Cancel`; when it closes, to `Undo last wish`. The focus rules of `PromptBox` (W1) stay. The log scrolls to the end with `scrollTop = scrollHeight` in a layout effect when the number of turns or the last turn changes.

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

The hub answers `{ "ok": true, "seq": 57 }`, or for a second wish `{ "ok": false, "reason": "invalid", "problems": [{ "message": "A wish runs. Stop it or wait for its reply." }] }`.

The agent calls `reply`:

```json
{
  "text": "The color fill flickers.",
  "changes": [{ "target": "product", "text": "The script Color picks a warm color two times a second." }],
  "assumptions": ["Two times a second."]
}
```

Result: `{ "answer": { … } }`. Error (the wish wrote `AppBar.ts` of the workbench too): `The wish changed the target workbench, but the reply tags no change "workbench".`

## Security

- D5: no text of the model becomes markup. The answer has limits (D1), so the part stays small.
- The tool `reply` changes nothing and reads only the record. A client without the token of the open session cannot call it (#874).
- `crypto.randomUUID()` needs a secure context; the page is on `http://127.0.0.1`, which is one.

## Failure Modes

| Failure                                        | Behavior                                                                                 | Recovery                                          |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| The agent does not call `reply`                | The turn shows the reply and `The agent did not tag its changes.`                        | None needed. The system prompt asks for the call. |
| `reply` before the last change                 | `answer()` gives `undefined` (D1)                                                        | As above.                                         |
| `reply` with a wrong tag                       | The tool gives the error text; the agent corrects it                                     | The agent calls `reply` again.                    |
| The link ends during a send                    | `Not sent. The connection ended before an answer. Look at the wishes after it connects.` | The part shows the truth after the link connects. |
| A second page sends a wish                     | This page shows the working state from the part                                          | None.                                             |
| A hand edit between the refusal and `Undo all` | The undo is refused again; the check shows the new list                                  | The designer presses `Undo all` again.            |
| The workbench restarts                         | The conversation is empty (D8)                                                           | None.                                             |

Each send is one input; a page sends a wish only from a click or Enter, and `PromptBox` locks at once, so no duplicate wish comes from one press.

## Risks / Trade-offs

- [A model ignores `reply`] → the fallback line makes it visible; the guide example and the system prompt ask for it.
- [Turn text is cut] → the agent loses the end of a long reply; it can read the model again.
- [The tags of `reply` are checked by target, not by each change] → a wrong text of a change with a right target passes. Only the agent knows what each change means.

## Migration Plan

None. The new field `answer` is optional. A part of an earlier run is not on the disk.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                      |
| ---------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | The tool `reply`, `WishAnswer`, `WishSession.answer()`, `lastTurns`, the system prompt, the guide topic. |
| `@thrashplay/wishem-workbench-app` | private   | minor | The wish box, the selection, the style guide, the e2e mode.                                              |
| `@thrashplay/wishem`               | private   | patch | Dependent: the installed workbench has the wish box.                                                     |

Changesets: `877-01-reply-tool.md` (agent minor, wishem patch), `877-02-wish-box.md` (workbench-app minor, wishem patch).

## Open work in the same files

- #970 (branch `970-product-packages`, apply running) changes `nodejs/wishem/CLAUDE.md` and `nodejs/wishem/docs/designer-guide.md`. This change also changes them (the line of `workbench-app`, the new section "Make a wish"). The second change to merge rebases and keeps both texts. No other file is in both changes: this change does not touch `product-build`, `scripts`, `construct-manager`, `render.mjs`, or the architecture documents.
- #911 (deferred, PR #961): no shared file.

## Issues of the same files

- #1201 (two start guide tests fail under load): not fixed. The new guide test of Task 6 uses its own limits; a flake of the two named tests is not a finding of this change.
- #1196, #1065: the undo check shows the texts of #876 for copies; the storage faults stay.
- #1063, #1039 (servers that a cut run leaves): the new mode stops with the other servers; not fixed here.
- #901 T6-M1 and #1015 F-M3 (`.e2e-*` folders left): the mode `--wish-box` removes its own folders when it stops.

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Start: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --wish-box`, and open `http://127.0.0.1:4198/`. `REQ` is `curl -s http://127.0.0.1:4198/__wish-requests`. The results are the results after the change.

1. Look at the region `Wishes`. Result: `No wishes yet. Type a wish below.`, the empty prompt box, and the disabled `Undo last wish`.
2. Select the entity Color in the product panel. Type `make the color fill flicker` and press Enter. Result: the box shows `Stop` for a short time; the turn shows the tool names; then the turn shows `The color fill flickers.`, the badge `GAME` with its change, and `Assumptions` with `Two times a second.` The stage shows the new color. The last item of `REQ` has the place `wish-box`, the selection `product:<ID of Color>`, and no turn.
3. Type `wait` and press Enter. Result: the turn shows `writeScript`, and the box shows `Stop`. The last item of `REQ` has one turn: the first wish and its reply with `[game]`. Press `Stop`. Result: `Stopped`, `1 change stays. Undo removes it.`, and the scripts copy has `Count.ts` with `+ 10`.
4. Press `Undo last wish`. Result: `Count.ts` has its first text, and the turn of `wait` shows `Undone`. Press it again. Result: the color has its first value, `Hold.ts` does not exist, and the first turn shows `Undone`.
5. Send `make the color fill flicker` again. Edit `Count.ts` of the scripts copy by hand. Press `Undo last wish`. Result: the undo check names `product: scripts/Count.ts` with the copy note, and no file changes. Edit `Count.ts` again, and press `Undo all`. Result: the check names the list again. Press `Undo all`. Result: `Count.ts` has its first text, both hand edits are in `.wishem/replaced/`, and the turn shows `Undone`.
6. Send `show html`. Result: the turn shows the reply of the spec scenario "A reply with HTML" with each character, the page has no new image and no link, and the console has no error.
7. Send `no tags`. Result: `Done.` and `The agent did not tag its changes.`
8. Stop the server. Start the workbench as step 6 of the test guide of #876 does (`openspec/changes/archive/2026-12-03-876-agent-subsystem/design.md`: the normal start, a `PATH` with no `claude`). Open the page, and send a wish. Result: the turn shows `The wish failed` and the text of `not-installed`.
9. Send `make me an iron ring sprite` (mode `--wish-box`). Result: the calls of #901 run, the turn shows the tags, and the stage shows the ring. Press `Undo last wish`. Result: the asset is gone.
10. The owner only, with approval (a real call of Anthropic): `wishem workbench` in a project of the sample product. Send `make the color fill flicker`, then `make me an iron ring sprite`. Result: the color changes, the reply tags each change and states its assumptions, the ring is on the stage, and one undo of each wish removes its changes. Then stop a wish while it runs: the changes stay, and one undo removes them.

Automated forms: steps 1 to 7 and 9 in `workbench-app/tests/wish-box.guide.spec.ts` (Task 5). Step 8: the page part in `src/tools/WishTool.test.tsx` (a failed report, Task 4); the start with no `claude` is step 6 of #876 (`start.agent.guide.test.ts`). The Claude adapter path of the answer and the turns: `workbench-app/src/start.wish-box.guide.test.ts` (Task 6, the fake command). Hold points: the tool names in the page (the part `agent`), the `applied` events, `onCodeSync`, the line `fake: waiting`. No test starts the real `claude`.
