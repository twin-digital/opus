# Design

## Context

The workbench construct has two byte indexes in one hub: `bytes` (the workbench store) and `product-bytes` (the store `product`). Each store refuses an input whose `bytes` value or item image has no entry in its own index (`checkBytes` in `core/src/store.ts`, `bytesProblems` in `core/src/byte-index.ts`). A byte index only grows in a session.

- A task put (`taskBytesOf` in `workbench-app/scripts/start.ts`) goes to each byte storage of the construct. So a task can write its hash into a product asset.
- `putImage` (`agent/src/tools/image-tool.ts`) goes to `context.bytes[target]` only. So a hash of `putImage` for the workbench is not in `product-bytes`.
- A pure handler of the workbench can write through a ref into the store `product`. When the hash is not in `product-bytes`, the store refuses the write, and the update subsystem holds a fault in the part `update` (`fault`, with `seq`). The fault stays until `update/resume`. A reload of the scripts does not clear it.
- A change tool calls `submit` in `agent/src/tools/change.ts`. Its result does not read the part `update`. `reply` does not read it.

The trace of trial run `r01-20261212T1500Z` is in the comment on #2234.

## Goals / Non-Goals

**Goals:**

- A hash of `putImage` for the workbench can go into a product asset from a pure handler, with no fault.
- The agent gets each held fault in the result of the tool call after which the fault is held, and in the result of `reply`.

**Non-Goals:**

- A tool of the agent that resumes a script.
- A copy of bytes by the hub from `bytes` into `product-bytes` for each write into the product. The bytes are files of the storage of each model folder, and the hub does not copy files.
- A change of the fault text of the store.

## Decisions

### D1: putImage for the workbench keeps the bytes in each byte storage

When the target is `workbench` and `context.bytes.product` exists, `putImage` calls `put` on the workbench writer, then on the product writer, with the same data, media type, and `name`. This is the rule of a task put. The result gives the hash and the entry of the workbench put.

- When the second put refuses or throws, the result is the error result of that put, as for the first put. The bytes of the first put stay. An unused byte entry is harmless, as for a task put that fails at its second store.
- When the two hashes are not equal, the result is the error result `The byte storages gave different hashes for the same image.` (A guard: the two storages use the same hash function.)
- `onImageCall` is called one time, after the two puts.
- With the target `product`, or with no product, `putImage` is as before.

Alternative: put into the product only when a later write needs it. The tool cannot know this. Rejected.

### D2: Each result of `submit` holds the fault that the part `update` holds

After an accepted input, `submit` reads the part `update` of the hub. When `fault` is not `null`, the result holds:

```ts
fault: {
  script: string
  event: string
  entity: string
  component: string
  message: string
  seq: number
}
```

`seq` is the input that caused the fault. It can be earlier than the `seq` of the result. So after a reload that keeps the fault, the result of `writeScript` names it. This is the case of the trial: four reloads had no effect, and no result said so.

Draft PR #2252 gives `fault` only when its `seq` is the `seq` of the input. This design gives it for each held fault. Task 2 takes the code and the test of #2252 and changes this rule.

An entity or a component that the fault does not have is the empty string, as in the part `update` (a fault of `update/start` has no entity and no component).

### D3: The result of `reply` holds the held fault

`reply` keeps the answer as before. When the part `update` holds a fault, the result is `{ answer, fault }` with the keys of D2. The tool description of `reply` says: when the result holds `fault`, a script is stopped; correct the script if the wish caused it, call `reply` again, and name the fault and the button Resume in the text.

The result is not an error, because the designer can resume and the answer is still correct.

### D4: The guide

- Topic `assets`, section "The tool putImage": with the target `workbench`, the bytes also go into the byte storage of the product, so a workbench script can write the hash into a product asset.
- Topic `script-api`, section of the fault: a tool result with `fault` means that a script is stopped. A reload does not clear a fault. Only the designer resumes it with Resume.
- The tool descriptions of `putImage` and `reply` in `src/mcp.ts` say the same in one sentence each.

## Interfaces

Package `@thrashplay/wishem-agent`, `src/tools/change.ts`:

```ts
/** A fault that the part `update` holds. */
export interface HeldFault {
  readonly script: string
  readonly event: string
  readonly entity: string
  readonly component: string
  readonly message: string
  readonly seq: number
}

/** The fault that the part `update` of the hub holds, or `undefined`. */
export const heldFault: (port: ToolContext['port']) => HeldFault | undefined
```

The value of an accepted `submit` result gets the optional key `fault: HeldFault`. The value of a `reply` result gets the optional key `fault: HeldFault`.

## Examples

The result of `setField` after a pure handler faulted at that input:

```json
{
  "ok": true,
  "seq": 88,
  "fault": {
    "script": "ArtGenerator",
    "event": "changed",
    "entity": "e_4c1d6a50-2b6e-4f1a-9a57-0d3c9e1f7a21",
    "component": "c_27a3bee6-48d5-4d70-811e-4d3f90bc32ea",
    "message": "Asset a_67b9b1ac-58d2-497b-8e53-4675050626e4 has the value \"sha256-27f7…\" for the field \"bytes\" of \"Image\", and the byte index \"product-bytes\" has no bytes with that hash",
    "seq": 88
  }
}
```

The result of `writeScript` that reloads the script while the fault stays: the same `fault`, with `"seq": 88`, and the result `seq` is 95.

## Failure Modes

| Failure                                                                    | Result                                                      | Recovery                                                                                            |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The product put of D1 refuses (for example the hub stops)                  | Error result of the product put; the workbench bytes stay   | The agent calls `putImage` again. A put is idempotent: the same bytes give the same hash and entry. |
| The product put of D1 throws                                               | Error result `The byte storage could not keep the image: …` | As above.                                                                                           |
| The two puts give different hashes                                         | Error result of D1                                          | None needed: a guard for a fault of the storage.                                                    |
| The part `update` is not in the joined state (a construct with no scripts) | No `fault` key                                              | None.                                                                                               |
| A rewind removes the fault after the result                                | The result named a fault that is gone                       | The next result has no `fault`.                                                                     |

Both puts are idempotent. `submit` and `reply` read the state only.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                                                                                                                 |
| ---------------------------------- | --------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | `putImage` for the workbench keeps the bytes in the product (changeset `2234-01`); `fault` in each result of `submit` (`2234-02`); `fault` in the result of `reply` and the guide text (`2234-03`). |
| `@thrashplay/wishem-workbench-app` | private   | patch | It runs the tool server of the agent, so its agent gets the new results (changeset `2234-04`, the dependent bump). Its new test and fixture change no code of `src/`.                               |

## Owner decisions

Each decision is open. The plan uses the recommendation.

- **O1: Done item 2 of #2234.** It says "The removal of an asset does not stop a script that reads the images of other assets". The trace shows that the removal is not the cause. Recommendation: change item 2 to "A pure handler of the workbench writes the hash of a `putImage` for the workbench into a product asset, and the script does not stop." Task 1 also keeps a test of the words of the current item 2, so the item as written is checked too.
- **O2: A tool of the agent that resumes a script.** Recommendation: not in this change. With D2 and D3 the agent knows of the fault and tells the designer. Open a follow-up only when a trial shows that the designer loses time at Resume.
- **O3: A hint in the fault text of the store** when the hash is in the other byte index of the construct. Recommendation: not in this change. D1 closes the path of the trial, and a hint needs a new option of the store.
- **O4: Draft PR #2252.** Recommendation: close it when the PR of this change opens. Task 2 takes its code.

## Risks / Trade-offs

- D1 puts bytes into the product that no product asset may use. A task put does this already. The asset files of the product are made only for a value of an asset, so the product folder gets no new asset file from an unused put.
- D2 gives the same fault in many results until the designer resumes. This is intended: each test of the agent has no effect while the fault is held.
