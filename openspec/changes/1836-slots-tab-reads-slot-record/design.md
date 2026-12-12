# Design

## Context

See proposal.md "Why". The current state:

- `work-lib.mjs` `buildSnapshot` folds the events, runs the reconcile (`reconcile.mjs`), and writes the section `slots` (`slots.mjs` `buildSlots`) to `work/state.json`.
- `slots.kinds` has the kinds `implementation`, `fable`, `milestone`, and `total`. Each kind is `{ held, cap, free, freeSince, freeMin, milestones }`. `milestones` maps a milestone number (or `"none"`) to a list of entries `{ id, issue, role, slot, parent, session, since, verdict }`. `verdict` is `live` or `unread`.
- `capacity.mjs` `capacity(limits, claims)` gives the counts. The total counts each claim that is not of the milestone slot. A claim with the slot `none` counts only in the total. `role.mjs` `slotKind` gives `none` to each claim with a parent and to each delegation.
- `dispatch-check.mjs` counts with `capacity(limits, liveClaims(openClaims(), { current: currentSession() }))`.
- `claim-check.mjs` `logFacts(id)` gives `{ found, session, mtimeMs, ended, unread }` from the log of an agent. The reconcile uses it. It is the one liveness reader of the repository.
- The snapshot has the issues in `milestones[].issues`, `current`, and `closed`. Each issue has `number`, `title`, and `url`. Each milestone has `number`, `title`, and `url`.
- The control page is `<state>/tools/control-ui.mjs`. It imports scripts of the repository through `flow-main` (for example `control-lib.mjs` and `work-lib.mjs`). Its slots tab now uses `scanAgents`, `linkAgents`, and `slotView` of `<state>/tools/agents-lib.mjs`. These read the descriptions with a regex and scan the sublead logs.

## Goals / Non-Goals

**Goals:**

- One pure function in the repository that makes all the data of the slots tab from a snapshot.
- The same held counts as `dispatch-check.mjs` for the same events.

**Non-Goals:**

- No edit of a file in the state folder (`control-ui.mjs`, `control-ui.html`, `agents-lib.mjs`, `tools.test.mjs`). See D5.
- No change to the slot record, to `buildSlots`, or to the events.
- No change to `lead-slot-hook.mjs`. It still loads `slotView` of `agents-lib.mjs`. The follow-up issue #2130 changes it.
- No reader of the current tool call in the repository. It stays in `agents-lib.mjs` (issue #1836 item 2).

## Decisions

### D1: One pure function over the snapshot

`slot-tab.mjs` exports `slotTab(snapshot, deps)`. It reads `snapshot.slots` and the issues and milestones of the same snapshot. It reads no file itself. The log facts and the current tool call come in through `deps`.

- Alternative: read the events and call `capacity` again in the tab. Rejected: the issue asks for the `slots` section, and the snapshot already has the result of the reconcile.

### D2: Groups and rows

- The groups are `implementation`, `fable`, `milestone`, and `other`, in this order.
- The first three groups take `held`, `cap`, and `free` from `slots.kinds[kind]`. Their claims are the entries of `slots.kinds[kind].milestones`, all milestones together.
- The group `other` has the entries of `slots.kinds.total.milestones` whose slot is `none`, null, or missing. Its `held` is the count of its top rows. Its `cap` and `free` are `null`.
- The result also has `total: { held, cap, free }` from `slots.kinds.total`.
- The key of a claim is its `id`. An entry with no `id` is always a top row and has no children.
- A child is an entry whose `parent` is the `id` of another entry of the record. It goes into `children` of the row of that parent, in any group. It is not a top row. An entry whose `parent` is not an `id` of the record is a top row.
- One entry can be in two kinds (for example `implementation` and `total`). The function makes one row for each `id`: the slot group wins over `other`.
- The top rows of each group are in the order of `since` (oldest first). Each top row has `number` 1 to n. Each child has `number: null` and the same order.
- `issue` is `{ number, title, url }`. The title comes from the snapshot, else `null`. The URL is `https://github.com/twin-digital/opus/issues/<n>`. An entry with no issue gives `issue: null`.
- `milestone` is `{ number, title, url }` in the same way, with the URL `.../milestone/<n>`. The key `"none"` gives `milestone: null`.

### D3: Status and the log facts

- `verdict: 'unread'` gives the status `unread`.
- Else `factsOf(id)` gives the facts. `now` defaults to `Date.now()`. `lastMs` is `facts.mtimeMs`, or `null`. `status` is `silent` when `now - mtimeMs > 20 * 60_000`, else `running`.
- An entry with no `id`, a fact with `found: false` or no `mtimeMs`, or a `factsOf` that throws, gives `running` and `lastMs: null`.
- The default `factsOf` is `logFacts` of `claim-check.mjs`. The test gives a stub.

### D4: The current tool call

`nowOf(id)` gives a short text or `null`. The default is no function: each row has `now: null`. A throw gives `now: null`. The page passes the reader of `agents-lib.mjs`.

### D5: The state folder is out of the scope

The rules of the flow permit changes only in the repository paths (R-003). The control page, `agents-lib.mjs`, and `tools.test.mjs` are in the state folder. The plan does not change them. After the merge, the owner of those files does these steps:

1. `control-ui.mjs` imports `slotTab` from `flow-main/nodejs/wishem/docs/flow-scripts/slot-tab.mjs`, and `/api/agents` returns `slotTab(readSnapshot(), { nowOf })`.
2. `agents-lib.mjs` keeps the reader of the current tool call and the parent scan of `scanAgents`, because `lead-slot-hook.mjs` uses `slotView`. It loses `refsOf` and `linkAgents`. The follow-up issue #2130 moves `lead-slot-hook.mjs` to the slot record. The parent scan goes after that issue.
3. The test `agents:` of `tools.test.mjs` tests the page with no description regex.

`slotTab` gives open claims only. The ended list and the status `shell` stay with `agents-lib.mjs`, or the page drops them: the owner decides.

The final report of the change names these steps.

## Interfaces

Owner: `nodejs/wishem/docs/flow-scripts/slot-tab.mjs` (no package).

```ts
type Kind = 'implementation' | 'fable' | 'milestone' | 'other'

interface Ref {
  number: number
  title: string | null
  url: string
}

interface Row {
  number: number | null // 1..n for a top row, null for a child
  id: string | null
  role: string
  slot: 'implementation' | 'fable' | 'milestone' | 'none' | null
  issue: Ref | null
  milestone: Ref | null
  parent: string | null
  session: string | null
  since: string // ISO time
  verdict: 'live' | 'unread'
  status: 'running' | 'silent' | 'unread'
  lastMs: number | null
  now: string | null
  children: Row[]
}

interface Group {
  kind: Kind
  held: number
  cap: number | null
  free: number | null
  rows: Row[]
}

interface SlotTab {
  at: number // the `at` of the snapshot, or 0
  error: string | null // 'slots: not built' when the snapshot has no slots section
  total: { held: number; cap: number | null; free: number | null } | null
  groups: Group[] // [] with an error
}

export const SILENT_MS: number // 20 * 60_000

export function slotTab(
  snapshot: object | null,
  deps?: {
    factsOf?: (id: string) => { found: boolean; mtimeMs: number | null }
    nowOf?: ((id: string) => string | null) | null
    now?: number
  },
): SlotTab
```

## Examples

Input (part of a snapshot; `now` is 2026-12-12T12:00:00Z):

```json
{
  "at": 1797076800000,
  "milestones": [
    {
      "number": 45,
      "title": "[WSH] Work status tracking improvements",
      "url": "https://github.com/twin-digital/opus/milestone/45",
      "issues": [
        {
          "number": 1836,
          "title": "Tools: the slots tab ...",
          "url": "https://github.com/twin-digital/opus/issues/1836"
        }
      ]
    }
  ],
  "slots": {
    "kinds": {
      "implementation": {
        "held": 1,
        "cap": 3,
        "free": 2,
        "milestones": {
          "45": [
            {
              "id": "a1",
              "issue": 1836,
              "role": "sublead",
              "slot": "implementation",
              "parent": null,
              "session": "S1",
              "since": "2026-12-12T11:00:00Z",
              "verdict": "live"
            }
          ]
        }
      },
      "fable": { "held": 0, "cap": 2, "free": 2, "milestones": {} },
      "milestone": {
        "held": 1,
        "cap": 1,
        "free": 0,
        "milestones": {
          "45": [
            {
              "id": "m1",
              "issue": 1836,
              "role": "planner",
              "slot": "milestone",
              "parent": null,
              "session": "S1",
              "since": "2026-12-12T11:30:00Z",
              "verdict": "live"
            }
          ]
        }
      },
      "total": {
        "held": 2,
        "cap": 9,
        "free": 7,
        "milestones": {
          "45": [
            {
              "id": "a1",
              "issue": 1836,
              "role": "sublead",
              "slot": "implementation",
              "parent": null,
              "session": "S1",
              "since": "2026-12-12T11:00:00Z",
              "verdict": "live"
            },
            {
              "id": "c1",
              "issue": 1836,
              "role": "implementer",
              "slot": "none",
              "parent": "a1",
              "session": "S1",
              "since": "2026-12-12T11:10:00Z",
              "verdict": "live"
            }
          ]
        }
      }
    }
  }
}
```

With `factsOf` that gives `mtimeMs` 25 minutes before now for `c1`, and 1 minute before now for the others, the implementation group is:

```json
{
  "kind": "implementation",
  "held": 1,
  "cap": 3,
  "free": 2,
  "rows": [
    {
      "number": 1,
      "id": "a1",
      "role": "sublead",
      "slot": "implementation",
      "issue": {
        "number": 1836,
        "title": "Tools: the slots tab ...",
        "url": "https://github.com/twin-digital/opus/issues/1836"
      },
      "milestone": {
        "number": 45,
        "title": "[WSH] Work status tracking improvements",
        "url": "https://github.com/twin-digital/opus/milestone/45"
      },
      "parent": null,
      "session": "S1",
      "since": "2026-12-12T11:00:00Z",
      "verdict": "live",
      "status": "running",
      "lastMs": 1797076740000,
      "now": null,
      "children": [{ "number": null, "id": "c1", "role": "implementer", "status": "silent", "...": "..." }]
    }
  ]
}
```

The milestone group has one row (`m1`, number 1). The group `other` has no rows: `c1` is a child of `a1`.

A snapshot with no `slots` gives `{ "at": 1797076800000, "error": "slots: not built", "total": null, "groups": [] }`.

## Failure Modes

| Failure                                    | Behavior                                       | Recovery                            |
| ------------------------------------------ | ---------------------------------------------- | ----------------------------------- |
| Snapshot is `null` or has no `slots`       | `error: 'slots: not built'`, no groups         | The next snapshot build adds it     |
| A kind is missing in `slots.kinds`         | That group has `held: 0`, `cap: null`, no rows | None needed                         |
| `factsOf` throws or the log is missing     | Status `running`, `lastMs: null`               | The reconcile releases a dead claim |
| `nowOf` throws                             | `now: null`                                    | None needed                         |
| The parent of a child is not in the record | The child is a top row of its own slot group   | None needed                         |

The function is pure and idempotent. It writes nothing.

## Tests and fixtures

`slot-tab.test.mjs` runs with `node --test`. It reads no real state folder and no `~/.claude`.

- Unit tests with a hand-made snapshot (as in "Examples"): each scenario of the spec `wishem/flow/slot-tab`, the order and numbers, one row for an entry in two kinds, an entry with no `id`, an issue and a milestone that the snapshot does not know, each row of "Failure Modes".
- A test that no agent description is read: the entries have no `description` field, and the result is complete.
- The parity test: a temporary `work` folder with `dispatched` and `returned` events (`appendEventTo` of `work-events.mjs`): three open claims of the session `S1`, one of them older than 10 minutes with a log fact `ended: true`. Run `buildSnapshot({ dir, repoDir, fetchGithub, facts, limits: () => ({ limits: DEFAULT_LIMITS, faults: [] }) })` with a stub GitHub fetch and stub facts (`limits` of `buildSnapshot` is a loader function). Assert that `snapshot.slots.error` is null. Compute the capacity count `capacity(DEFAULT_LIMITS, liveClaims(openClaims(dir), { facts, current: 'S1' }))` before `buildSnapshot` and again after it. Assert that both counts and the `slotTab(snapshot, { factsOf: facts })` held count are 2 for the total, and compare each kind. Set `WISHEM_PROC_DIR` to an empty temporary folder, as `capacity.test.mjs` does.

## Risks / Trade-offs

- [The snapshot is older than the events] → The tab can lag the dispatch check by one build. The page already starts a build when the snapshot is old. The parity is for the same events.
- [The page stays on `agents-lib.mjs` until the state-folder edit] → The final report names the steps of D5.
- [`reconcile.mjs` uses only `state.leadSession` as the current session, but `dispatch-check.mjs` uses `currentSession()`, which holds the drain session too] → Outside this change. The follow-up issue #2131 covers it.

## Migration Plan

Merge adds a new script only. No reader uses it until the page imports it (D5). Rollback: revert the commit.

## Package Impact

| Package | Published or private | Bump | Why                                                                      |
| ------- | -------------------- | ---- | ------------------------------------------------------------------------ |
| none    | -                    | -    | The flow scripts are not in a package. An empty changeset is the record. |
