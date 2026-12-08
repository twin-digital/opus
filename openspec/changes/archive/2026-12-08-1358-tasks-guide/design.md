# Design

## Context

See proposal.md for the reason. The plan stands on four changes. The apply starts only when each of them is on `main`:

- #952 (PR #1416) adds the topic `tasks`, the system prompt rules of a task and a secret, `sidecar.secrets` of the script tools, and the guide tests `guide-topics.test.ts`, `guide-check.test.ts` (the case `tasks.md` with `fixtureOf('9', ...)`), and `system-prompt.test.ts`. Its topic says "The text of how a task reads a declared secret comes with #1272 and #1358", and has a short chain text with three faults (see D3).
- #1272 gives `context.secrets` (frozen, exactly the declared names), `Script<Props, Custom, Refs, S>` and the `Handlers` line with `Secrets`, the error `The secret "<name>" is not in the secret store.`, the error `The secret "<name>" has no usable value.`, the guard in the parent of a task process (the refusal of a result, a put, and a get; the mask `[secret <name>]`; the exact, URL-encoded, and JSON-escaped forms), and the store of each place (design D3 to D5 of #1272). A task has the full network; the guard does not check a request (path N of #1272).
- #951 gives `wishem.task`, `wishem.stopTask()`, `wishem.taskOf()`, `IDLE_TASK`, `TaskView` (`status`, `event`, `error`, `progress`, `outOfDate`, `cycle`), `TaskStatus` of `@thrashplay/wishem-ui`, "out of date" with `made` and `.wishem/tasks.json`, the topic text in `view-api` and `renderers`, the e2e mode `--tasks` (port 4208), and `tests/tasks-support.ts` (it starts an e2e server in its own process group and the fake service in the process of the spec).
- #1365 gives `context.fetch` and `TaskFetch`, and the check refuses a global `fetch`. It changes the topic `tasks`: the example uses the `fetch` of the context.
- On `main` now: the chain of #1264 (spec `wishem/update/tasks`, requirements "A task result sends changed to its targets" to "A replay gives the same refusal of a cycle"), and the warning of the validation `<thing> refers to the component "<via>", and the component references make a cycle: <cycle>` (`core/src/validate-model.ts`).
- The topic `pixellab` says in "Where the call runs" that no script can call PixelLab until Wishem has tasks and secrets, and gives no `ts` example.

## Goals / Non-Goals

**Goals:** the topic `tasks` gives each fact of the task platform that the agent needs to write a working task, and a test shows that the code of the topic works in the workbench from the wish box.

**Non-Goals:**

- A change of a package API or of the behavior of a task. This change is text, tests, and one e2e mode.
- An image service, a generator topic (#1258), and the test guide of the milestone (#1268).
- A fix of #1364 (the check accepts APIs that Node.js 24 does not have). The topic keeps the rule to decode with `atob`.

## Decisions

### D1. The example of the topic is the code of the test guide

The `ts` example of the topic `tasks` is the one source of the task code. The fixture of the test guide holds the same text in its call `writeScript`, and a unit test of `workbench-app` compares it with the block that `readGuideTopic('tasks')` gives. So the test guide runs the code that the guide teaches, and a change of one breaks a test until the other follows.

Alternative: a fixture with its own code. Rejected: the guide and the fixture can drift, and the test guide then proves nothing about the guide.

### D2. The example calls PixelLab with the secret `pixellab`

The fake image service has the API of PixelLab (`FAKE_IMAGE_PATH` is `/v2/create-image-pixen`, the response has `image.base64` as a `data:` URL). The example is a call of that endpoint. The field `service` holds the URL of the endpoint, so the same code calls PixelLab or the fake service. The topic `pixellab` points to this example and keeps no `ts` example of its own.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Picture.script.gen.js'

export default {
  generate: task(
    async ({ description, service }, { fetch, secrets, bytes, progress }) => {
      progress('Asking the service')
      const response = await fetch(service ?? '', {
        method: 'POST',
        headers: { authorization: `Bearer ${secrets.pixellab}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          description: description ?? '',
          image_size: { width: 64, height: 64 },
          no_background: true,
        }),
      })
      if (!response.ok) {
        throw new Error(`The service answered ${String(response.status)}.`)
      }
      const { image } = (await response.json()) as { image: { base64: string } }
      const binary = atob(image.base64.slice(image.base64.indexOf(',') + 1))
      const data = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index += 1) {
        data[index] = binary.charCodeAt(index)
      }
      return { image: await bytes.put(data, 'image/png') }
    },
    { timeLimit: 300 },
  ),
} satisfies Handlers<'generate'>
```

The sidecar is `{ "componentType": "<Picture>", "secrets": ["pixellab"] }`. The props are `description` (`string`), `service` (`string`), and `image` (`bytes`). When the check refuses the `satisfies Handlers<'generate'>` form with the secrets of #1272, the implementer uses the form that the topic `script-api` gives for a custom event, and reports it. The example never holds a value of a key.

Alternative: a generic secret name, for example `image-service`. Rejected: the agent then has two names for one service, and the topic `pixellab` cannot point to the example.

### D3. The sections of the topic `tasks`

The topic keeps the sections of #952 and #1365 and changes them as follows. Each new text uses the names of the specs of `main`, and no text says that a part comes later.

1. "The handler" and "The context of a task": the context also names `secrets` (a frozen object with exactly the declared names) and points to "The secrets of a task".
2. "The writes of a task": the differences from the writes of a pure handler are a list with two items: a write `through` sends `changed` to its target, and a write `through` can enter a cycle (see "A chain of tasks"). This corrects fault 3 of the re-review of #952 ("except one").
3. "The run of a task": the statuses and the rules of #952. The paragraph "With a chain of tasks (#1358), three facts differ" moves to "A chain of tasks".
4. New "The status in a view": `wishem.task` (the `TaskView` of the own component), `wishem.stopTask()`, `wishem.taskOf(componentId)`, and `TaskStatus` of `@thrashplay/wishem-ui` for a workbench view. "Out of date": a successful result records the props that it was made from (not the props that it writes on its own component); a change of one makes `outOfDate` `true` until the next successful result; a failed run keeps the mark; the workbench keeps the fact in `.wishem/tasks.json` of its model folder across a restart; a product construct starts with an empty part `tasks`. A link to the topic `view-api` for the fields and an example of a view. No code block.
5. New "A chain of tasks" (the full text, from spec `wishem/update/tasks` of `main`):
   - A write `through` of a task result sends `changed` to each started, enabled target of the own store whose fields it changed, with the names of the changed props. The component of the task gets no `changed` from its own result. A write `through` of a pure handler sends no `changed`. A write of the value that a field holds sends no `changed`.
   - The path: the list of components from the first input to this task. A task of a `changed` from a task result has the path of that result and its own component.
   - A cycle: a write `through` that **changes a field** of a component on the path is refused, with `The write through the reference "<prop>" enters a cycle: <cycle>.` No write of the result applies, the task is `failed`, and `cycle` of its entry is the path and the target. A write of the value that the field holds is not refused. This corrects fault 2.
   - The target of a refused write keeps its status and gets the same `cycle`. A target with no entry gets one with the status `idle` and the event `null`. A view shows `cycle` with `wishem.task.cycle` or `taskOf`.
   - Pending marks: a `changed` from a task result to a task handler of a working component waits as a pending mark. When the task ends with a result, an error, a write problem, or a cycle, the first pending mark starts in the same input, so the entry stays `working` with `error` `null`, and the new task reads the model after that input. A promotion keeps `cycle`. A stop, an interrupt, and a fault that the construct holds when the result comes empty the pending marks, and no task starts. A rewind that ends the run also drops them. A fault that a handler of a target makes in the same input also empties `pending`, and the entry is then `idle`, not `failed`. This corrects fault 1.
   - Two paths to one component run it two times. A chain has no depth limit, because a path never holds a component two times.
   - The validation gives the warning `<thing> refers to the component "<via>", and the component references make a cycle: <cycle>` when `component` references make a cycle. It is not an error, because a reference can be only for reads.
6. "The network": as #1365 leaves it.
7. "The secrets of a task" (replaces "The secrets of a script"): the declaration with `sidecar.secrets` (as #952); `context.secrets` and the `Secrets` type of the generated `Handlers`; `Needs a key` and the field `Key of <name>`; a missing secret fails the task with `The secret "<name>" is not in the secret store.` and calls no handler; a value that is not usable gives `The secret "<name>" has no usable value.`; a store error shows the path of the store file; a result that holds a value is refused with `The task result holds the value of the secret "<name>". The result is refused.`; a put or a get that holds a value is refused (the promise rejects in the task); an error, a progress message, and a line show `[secret <name>]` in place of a value; the guard finds the exact, the URL-encoded, and the JSON-escaped text and no other form (Base64, a split, or a case change pass), so never transform a key into a result; the record, the joined state, and the project files hold no value; the guard does not check a request, so send a key only to its service; the store of each place: the workbench (its store, `WISHEM_SECRETS_FILE`), `wishem start` (the store of the user), and a product build (the store of the user who runs it; see its `README.txt`). The rule: never ask for a value, never write one.
8. "Example": the code of D2, with one line that names the sidecar and the props.

### D4. The topic `pixellab` and the system prompt

`pixellab.md`, section "Where the call runs": only a task calls PixelLab, with the `fetch` of its context. The script declares the secret `pixellab` in `sidecar.secrets`, and the task reads the key from `context.secrets.pixellab`. The designer adds the key in the panel of the component type. The example of the topic `tasks` is a call of this endpoint. A time limit of some minutes (`timeLimit: 300`). The topic still holds no `ts` block, so the test of its blocks does not change.

`prompt/system.md`: the line of #952 that tells the agent to say that the use of a key is not documented goes. A new clause tells the agent to read a key only from `context.secrets`. The other rules of #952 stay.

### D5. The test guide through the wish box, with one file of calls

`workbench-app/tests/fixtures/task-wish/wishes.json` holds one wish, `make a picture maker`, in the form of `WishBoxScripts` (`tests/wish-box-agent.ts`). Its calls, with references `$n.path` (`src/test/call-references.ts`): `guide` `tasks`; `addComponentType` `Picture` (target `workbench`, the fields `description` `string`, `service` `string`, `image` `bytes`); `writeScript` `Picture` with the code of D2 and `sidecar.secrets: ["pixellab"]`; `writeView` `Picture` (target `workbench`): the description, a 64 by 64 thumbnail of `image`, a button `Generate` that calls `wishem.send('generate')`, and `TaskStatus` with `wishem.task` and `onStop={wishem.stopTask}`; `addEntity` with a `Picture` component; `setField` `description` `a slime` and `service` `<SERVICE>/v2/create-image-pixen`; `reply` with the text `The component Picture asks the image service for a picture. Add the key of pixellab in the panel of Picture.` The real-process test (Task 3) and the e2e mode (Task 4) read this one file and put the URL of the fake service in place of `<SERVICE>`. `wb/state.json` is a workbench model with no definition (as `task-tools/wb/`).

The e2e mode `--task-wish` (the port of `--port`; default: the system selects it): new folders `.e2e-task-wish-{model,scripts,views,product}-<id>/` (the views folder is a project views folder, so the page draws the view that the agent writes), the scripted adapter `createWishBoxAdapter` with `wishes.json`, the option `--service <URL>`, its own secret store and Vite cache folders (as each mode), and the route `/__wish-requests` of the adapter modes. It removes its folders when it stops. It has no entry in the web servers of `playwright.config.ts`: the spec starts it with `tests/tasks-support.ts` of #951, which Task 4 extends with the mode and its arguments.

Alternative: an agent with no wish box (`call-tools.ts` only). Rejected: the issue asks for the wish box, and the panel and the view need the page.

### D6. Merge order and other changes

Order: #952, then #1272, then #1365 and #951 (any order), then this change. #1272 Task 5.3 plans to change `agent/guide/pixellab.md` and the topic `tasks` when #952 merged first. This change owns that text (the design of #952 gives it to #1358). The lead tells #1272 to leave `agent/guide/` alone. If #1272 changed the text, Task 1 replaces it.

## Failure Modes

The rows of the task of the example (the test guide shows rows 1 to 3).

| Failure                     | Behavior                                                                  | Recovery                                  |
| --------------------------- | ------------------------------------------------------------------------- | ----------------------------------------- |
| No key in the store         | `failed`: `The secret "pixellab" is not in the secret store.`; no request | Add the key in the panel; send again      |
| A wrong key                 | `failed`: `The service answered 401.`; no write                           | Replace the key in `Settings`; send again |
| The service does not answer | `failed`: `The task did not end in 300 seconds.`; the request aborts      | Send again                                |
| A response with no `image`  | `failed` with the `TypeError` text; no write                              | Correct the service URL                   |
| A stop                      | `failed`: `The task was stopped.`; the request aborts                     | Send again                                |

A request is not idempotent: each `generate` costs one call. A replay sends no request.

## Examples

The terminal of the e2e server after step 4 and step 5 of the test guide:

```text
wishem: the task generate of c_4f1a… started
wishem: the task generate of c_4f1a… failed: The secret "pixellab" is not in the secret store.
wishem: the task generate of c_4f1a… started
wishem: the task generate of c_4f1a… ended
```

The service log after step 5: one line with `"auth":"ok"` and `"status":200`.

## Package Impact

| Package                            | Private | Bump  | Why                                                             |
| ---------------------------------- | ------- | ----- | --------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | yes     | patch | the topics `tasks` and `pixellab`, the system prompt, the tests |
| `@thrashplay/wishem-workbench-app` | yes     | patch | the e2e mode `--task-wish`, the fixture, and the two tests      |
| `@thrashplay/wishem`               | yes     | patch | the installed workbench ships the agent                         |

No published package changes. The gate runner adds each other dependent that `check-change.mjs` names.

## Migration Plan

No migration. No data changes.

## The test guide

The expected results are the results after the change. On `main`, the mode `--task-wish` does not exist. Make one folder with `mktemp -d` and call it `$W`. Run each command from the root of the repository on Node.js 26.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log "$W/service.log"`. It prints `fake-image-service: listening at <URL>`.
2. Run `pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/e2e-server.ts --task-wish --service <URL>`. It prints `wishem: workbench at <page URL>`. Open that URL.
3. In the wish box, type `make a picture maker` and press Enter. The conversation shows the reply of D5. The workbench shows the view of `Picture` with `a slime`, the button `Generate`, and the badge `IDLE`. To open the panel of the component type `Picture`, select `Workbench` in the field `Model`, select the entity `Picture`, and click the type button `Picture`. The panel shows `Needs a key`.
4. Click `Generate`. The view shows `FAILED` and `The secret "pixellab" is not in the secret store.` `$W/service.log` does not exist, because the service got no request.
5. In the panel of `Picture`, type `fake-key-5f2c` in `Key of pixellab` and press `Save key`. `Needs a key` goes. Click `Generate`. The view shows `WORKING` with `Asking the service`, then `IDLE` and the PNG. `$W/service.log` has one line with `"auth":"ok"` and `"status":200`.
6. Click `Back to the product panel`. Change `description` of `Picture` to `a bat` in the inspector. The view shows `OUT OF DATE`.
7. Stop the server with Ctrl+C and the service. Before the stop, `curl -s <page URL>__wish-requests` (the page URL ends with `/`) gives the folders. `grep -r fake-key` of each folder prints nothing.

For the owner (no agent runs this step; it needs the real model): start a workbench with the real model and the fake service of step 1. Wish `make a component type Picture whose task asks the image service at <URL>/v2/create-image-pixen for a picture of its description`. The agent reads the topic `tasks`, declares the secret `pixellab`, asks for no key value, and tells you to add the key in the panel. Add `fake-key-5f2c`, and press the button of the view. The view shows the PNG.

Automated tests (limits in tasks.md):

- `workbench-app/src/start.task-wish.guide.test.ts` (real processes, the in-process fake service, Node.js 24 and 26) does steps 3 to 7 through the tool server and the link with the calls of `wishes.json`.
- `workbench-app/tests/task-wish.guide.spec.ts` (Playwright, mode `--task-wish`) does steps 2 to 7 in the page. It holds the fake service (`hold()`) to see `WORKING`, and calls `release()`.
- `workbench-app/src/task-wish.fixture.test.ts` compares the code of the call `writeScript` with the example of the topic (D1).

## Other work and open bugs

- #952 (PR #1416), #1272, #951, #1365: see Context and D6. Shared files: `agent/guide/tasks.md`, `agent/guide/pixellab.md`, `agent/prompt/system.md`, `agent/src/guide-*.test.ts`, `agent/src/system-prompt.test.ts`, `workbench-app/scripts/e2e-server.ts`, `src/e2e-server.modes.test.ts`, `tests/tasks-support.ts`, `.gitignore`, `docs/flow/ports.md`. Copy the requirements of `wishem/agent/guide` again from `main` before the apply and before the archive.
- #1268 (the test guide of the milestone) and #1258 (the topic of generators) read the topic `tasks`. They do not share files with this change.
- Open bugs: #1364 (`atob` stays the rule; no fix), #1374 (the new mode puts its Vite cache in `.e2e-task-wish-vite-cache-<id>/` and removes it), #1301 (the new spec starts its own server, so a failure of a different server does not stop it). This change fixes none of them.

## Risks / Trade-offs

- [The example is long for a guide] → It is the real call of a service that the agent will make; one example serves the topics `tasks` and `pixellab`.
- [The topic repeats facts of `view-api`] → The section "The status in a view" names the members and links to `view-api` for the fields and the code.
- [The test guide needs four changes on `main`] → The apply waits for them (D6).
