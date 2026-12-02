# Test guide: milestone W2 "Scripts"

This guide is the test plan of the milestone W2 (`[WSH] Scripts`, milestone 24, marker issue #839). It lists each new feature. It shows each feature in steps that one person does alone.

The milestone W2 delivered the scripts of Wishem. A behavior is a script with event handlers. A script runs in the product construct and in the workbench construct. Entities and components have an order and a flag `enabled`. It has these features:

1. Start the workbench with the scripts of a product and of the workbench.
2. The scripts of the product construct: handlers at each tick.
3. A rewind undoes the writes of the handlers.
4. The flag `enabled` of a component and of an entity.
5. The order of entities and components, and the order of the handlers (a program).
6. The scripts of the workbench construct: the event `changed` and a custom event.
7. A reload of a script while the construct runs.
8. A fault of a script, the held time, and `update/resume`.
9. The agent tools `checkScript` and `checkView`, and the prop names of a view (a program).
10. Node.js 26 as the minimum version.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer of this guide did each step on the branch `839-test-guide-scripts` (at `main` commit `fa5d6573`) with real processes. The writer copied the results from the real output.
- The writer used the folder `.superpowers/` of the worktree in place of `/tmp` for the copies. A path in a result starts with `.` in place of the folder of the checkout. The steps below use `/tmp`.
- The writer cannot open a web browser, and did not do the steps that need one (see "What the writer did not do"). Each step of this guide uses the program `nodejs/wishem/docs/milestones/w2-scripts/link-client.mjs`. It connects to the link of the running workbench and does the same inputs as the page does. A person can also use the page `http://127.0.0.1:5173/` for sections 2, 3, 6, and 8.
- The writer used the default ports: 5173 (the page) and 4747 (the link). A product construct uses a port that the system selects. The numbers of a process and of a port differ on each run.
- "Terminal 1" runs a long process. "Terminal 2" runs the other commands.
- Run each command from the root of the repository, unless the guide says other.
- The workbench writes `state.json` of its model folder and of the product folder at each change. Do each step with copies of the folders. A run on the real folders changes files of the repository.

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

Result: the build ends with `Tasks:    24 successful, 24 total`. It took less than 1 second for the writer, with a warm cache. A build with an empty cache takes longer.

### The copies

```sh
rm -rf /tmp/w2-product /tmp/w2-model /tmp/w2-pscripts /tmp/w2-wscripts
cp -r nodejs/wishem/sample-product/model /tmp/w2-product
cp -r nodejs/wishem/workbench/model /tmp/w2-model
cp -r nodejs/wishem/sample-product/scripts /tmp/w2-pscripts
cp -r nodejs/wishem/workbench/scripts /tmp/w2-wscripts
```

Result: no output. `/tmp/w2-product` has `state.json` and `definitions/`. `/tmp/w2-pscripts` has the scripts `Count` and `Color`. `/tmp/w2-wscripts` has the script `AppBar`. To put the copies back, run the commands again. Stop the workbench first.

### The client of the link

In this guide, `STEPS` stands for the steps that a section gives:

```sh
node nodejs/wishem/docs/milestones/w2-scripts/link-client.mjs STEPS
```

The header of `link-client.mjs` lists the steps. The step `print` writes the state of the workbench construct and of the product construct `play`. A step that fails prints a line that starts with `refused:`.

## 1. Start the workbench with the scripts

Terminal 1:

```sh
pnpm --filter @thrashplay/wishem-workbench-app start --model /tmp/w2-model --scripts /tmp/w2-wscripts --product /tmp/w2-product --product-scripts /tmp/w2-pscripts
```

Result:

```text
$ exec node scripts/start.ts --model /tmp/w2-model --scripts /tmp/w2-wscripts --product /tmp/w2-product --product-scripts /tmp/w2-pscripts
wishem: model /tmp/w2-model
wishem: scripts /tmp/w2-wscripts
wishem: product /tmp/w2-product
wishem: product scripts /tmp/w2-pscripts
wishem: workbench scripts run in the process 2214963
wishem: product: 4 component types, 1 entity
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:34711/mcp
wishem: workbench at http://127.0.0.1:5173/
```

The line `workbench scripts run in the process <number>` shows that the scripts of the workbench run in their own process. The writer did the steps with this command, with the paths `.superpowers/w2-*` (the line for `--product-scripts` was in the output of the runs that used it).

Terminal 2: `print`. Result:

```text
workbench: AppBar[title="Wishem"]
update: version 1, fault none, reload error none
play: not started
```

Keep the workbench running for the sections 2 to 8. Press Ctrl+C in terminal 1 to stop it.

## 2. The scripts of the product construct

The sample product has two scripts. `Count` adds 1 to the count at each tick. `Color` sets the next of four colors (`#1d4ed8`, `#b91c1c`, `#15803d`, `#a16207`) at each tick.

1. Terminal 2: `start print`. The step `start` starts the construct `play` with its time paused.

   Result:

   ```text
   start ok
   workbench: AppBar[title="Wishem"]
   update: version 1, fault none, reload error none
   play: running, time paused
   product: Counter[count=0] Color[color="#1d4ed8"]
   update: version 1, fault none, reload error none
   ```

   The first `update:` line is the workbench. The second one is the product construct. Terminal 1 adds these lines:

   ```text
   wishem: construct play runs in the process 2204275
   wishem: construct play: (node:2204275) ExperimentalWarning: The flag --allow-net is under experimental phase.
   wishem: construct play: (Use `node --trace-warnings ...` to show where the warning was created)
   wishem: construct play runs, link at ws://127.0.0.1:36745/link
   ```

   The warning comes from Node.js 26. The product construct process gets `--allow-net` because it serves its link.

2. Terminal 2: `tick:3 print`. Each `tick` is one input `time/advance` of 50 ms.

   Result:

   ```text
   tick 1 ok, result ok
   tick 2 ok, result ok
   tick 3 ok, result ok
   workbench: AppBar[title="Wishem"]
   update: version 1, fault none, reload error none
   play: running, time paused
   product: Counter[count=3] Color[color="#a16207"]
   update: version 1, fault none, reload error none
   ```

   The count is 3, and the color is the fourth color.

## 3. A rewind undoes the writes of the handlers

Continue after section 2.

1. Terminal 2: `rewind:2 print`.

   Result:

   ```text
   rewind:2 ok
   ...
   product: Counter[count=1] Color[color="#b91c1c"]
   update: version 1, fault none, reload error none
   ```

   The two last ticks, with the writes of their handlers, are undone.

2. Terminal 2: `tick:1 print`.

   Result: `tick 1 ok, result ok`, and `product: Counter[count=2] Color[color="#15803d"]`.

3. Terminal 2: `stop print`.

   Result: `stop ok`, and the line `play: stopped`. Terminal 1 adds `wishem: construct play stopped`.

## 4. The flag `enabled` of a component and of an entity

A disabled component gets no event. A disabled entity gets no event for any of its components. Stop the workbench, put the copies back (see "The copies"), and start the workbench as in section 1. Then start the product construct, and do a tick:

```sh
node nodejs/wishem/docs/milestones/w2-scripts/link-client.mjs start tick:1 print
```

Result: `product: Counter[count=1] Color[color="#b91c1c"]`.

1. Disable the component `Counter`: `toggle-component:Counter:off tick:1 print`.

   Result:

   ```text
   toggle-component:Counter:off ok, result ok
   tick 1 ok, result ok
   ...
   product: Counter (disabled)[count=1] Color[color="#15803d"]
   ```

   The count stays at 1. The color goes on.

2. Enable the component, and disable the entity: `toggle-component:Counter:on toggle-entity:off tick:1 print`.

   Result:

   ```text
   toggle-component:Counter:on ok, result ok
   toggle-entity:off ok, result ok
   tick 1 ok, result ok
   ...
   product: (disabled) Counter[count=1] Color[color="#15803d"]
   ```

   Nothing changes: no component of the disabled entity gets the tick.

3. Enable the entity: `toggle-entity:on tick:1 print`.

   Result: `product: Counter[count=2] Color[color="#1d4ed8"]`. Both scripts run again.

Stop the construct: `stop`.

## 5. The order of entities and components (a program)

Handlers run in the model order: the order of the entities, and in an entity the order of the components. A handler reads the writes of the handlers before it. The program uses the script `Rank` in `nodejs/wishem/docs/milestones/w2-scripts/rank-scripts/`. At the first tick, each `Rank` takes the next number after the numbers that earlier handlers wrote. It needs only the built packages.

```sh
node nodejs/wishem/docs/milestones/w2-scripts/order-enabled.mjs
```

Result:

```text
1. order A, B, C: A=1 B=2 C=3
2. entity 2 first: C=1 A=2 B=3
3. component B first: B=1 A=2 C=3
4. component B disabled: A=1 B=- C=2
5. entity 1 disabled: A=- B=- C=1
```

- Line 1: entity 1 has the components A and B, and entity 2 has the component C. The numbers follow the model order.
- Lines 2 and 3: the numbers follow a new order of the entities, and a new order of the components.
- Lines 4 and 5: a disabled component or entity gets no number (`-`), and the next handler takes the next free number.

## 6. The scripts of the workbench construct

The workbench has the script `AppBar`. When the title changes, its handler of `changed` adds 1 to the field `renames`. It also has a custom handler `reset-title`, that sets the title to `Wishem`. Use a workbench that started with the copies of section 1 and that has run no input of the workbench (put the copies back and start it again, if needed). Terminal 2:

1. `title:Hello print`.

   Result:

   ```text
   title:Hello ok
   workbench: AppBar[title="Hello" renames=1]
   ```

   Terminal 1 adds `wishem: the script AppBar set renames of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 2, store/set-field)`. The terminal shows each write of a script and the script that made it. The number of the input differs when the workbench ran other inputs before.

2. `send:reset-title print`. This sends a custom event to the component `AppBar` (the input `update/send`).

   Result:

   ```text
   send:reset-title ok
   workbench: AppBar[title="Wishem" renames=1]
   ```

   The title is `Wishem` again. The count does not change, because a write of a script does not send the event `changed`. Terminal 1 adds `wishem: the script AppBar set title of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 3, update/send)`.

3. A start with no scripts. Stop the workbench, and start it with `--no-scripts` in place of `--scripts`:

   ```sh
   pnpm --filter @thrashplay/wishem-workbench-app start --model /tmp/w2-model --product /tmp/w2-product --no-scripts
   ```

   Terminal 2: `title:Other print`.

   Result: the output has `workbench: AppBar[title="Other" renames=1]`, `update: no part`, and `play: not started`. The count `renames` keeps the value that the model file holds, and the title change adds nothing. The line `wishem: scripts ...` is not in the start output.

## 7. A reload of a script while the construct runs

Put the copies back, and start the workbench again, as in section 1. The construct reloads a script when its file changes.

1. Terminal 2: `start tick:1 print`. Result: `product: Counter[count=1] Color[color="#b91c1c"]`.

2. Change the script `Count` of the copy so that it adds 10:

   ```sh
   sed -i 's/count + 1/count + 10/' /tmp/w2-pscripts/Count.ts
   ```

   Result: no output. Terminal 1 adds `wishem: construct play: the scripts are loaded again (version 2): Count`.

3. Terminal 2: `wait:1500 tick:1 print`.

   Result: `product: Counter[count=11] Color[color="#15803d"]`. The second `update:` line (the product) says `update: version 2, fault none, reload error none`. The construct keeps its count and runs the new code.

4. The same for the workbench. Terminal 2: `title:Hello print`. Result: `workbench: AppBar[title="Hello" renames=1]`. Then change the script `AppBar` of the copy so that it adds 10:

   ```sh
   sed -i 's/renames ?? 0) + 1/renames ?? 0) + 10/' /tmp/w2-wscripts/AppBar.ts
   ```

   Result: terminal 1 adds `wishem: the scripts are loaded again (version 2): AppBar`. Terminal 2: `wait:1500 title:Again print`. Result: `workbench: AppBar[title="Again" renames=11]`.

Put the copies back before section 8 (see "The copies"), and start the workbench again.

## 8. A fault of a script

1. Terminal 2: `start tick:1 print`. Result: `product: Counter[count=1] Color[color="#b91c1c"]`.

2. Make the handler of `Count` throw:

   ```sh
   sed -i 's/count + 1/(() => { throw new Error("boom") })()/' /tmp/w2-pscripts/Count.ts
   ```

   Result: terminal 1 adds `wishem: construct play: the scripts are loaded again (version 2): Count`.

3. Terminal 2: `wait:1500 tick:2 print`.

   Result:

   ```text
   tick 1 ok, result ok
   tick 2 refused: invalid
   ...
   product: Counter[count=1] Color[color="#b91c1c"]
   update: version 2, fault "boom", reload error none
   ```

   The first tick runs the handler, and the handler fails. The input keeps no write of a handler, so the count and the color stay. The fault holds the time: the next tick is refused. Terminal 1 adds `wishem: construct play: the script Count failed at the event time/advance: boom`.

4. Write the correct code again:

   ```sh
   cp nodejs/wishem/sample-product/scripts/Count.ts /tmp/w2-pscripts/Count.ts
   ```

   Terminal 2: `wait:1500 print`. Result: the product `update:` line says `update: version 3, fault "boom", reload error none`. The new code is loaded, and the fault stays until a person clears it.

5. Terminal 2: `resume print tick:1 print`.

   Result:

   ```text
   resume ok, result ok
   ...
   product: Counter[count=1] Color[color="#b91c1c"]
   update: version 3, fault none, reload error none
   tick 1 ok, result ok
   ...
   product: Counter[count=2] Color[color="#a16207"]
   update: version 3, fault none, reload error none
   ```

   The input `update/resume` clears the fault. The next tick runs the scripts.

Stop the workbench and the product construct.

## 9. The agent tools `checkScript` and `checkView` (a program)

The agent tools `checkScript` and `checkView` check the code of a script or a view with the TypeScript compiler API, in a child process. They run no code of the designer. The program calls the check that the tools use. It needs only the built packages.

```sh
node nodejs/wishem/docs/milestones/w2-scripts/agent-check.mjs
```

Result:

```text
1. the script Count of the sample product: passes true
2. a handler that returns a prop that the map does not hold: passes false
  problem: The handler "time/advance" returns the prop "total", which the prop map of Count.script.json does not hold.
3. a handler that returns the prop count: passes true
4. the view Count of the sample product, with the prop name total in its sidecar: passes false
  problem: Cannot find module './Count.tsx' or its corresponding type declarations.
```

- Lines 1 to 3 show the check of a script. A handler that returns a prop that is not in the prop map of the sidecar fails the check.
- Line 4 should pass. The view uses a prop name (`total`) that its sidecar maps to the field `count`. This is the prop map of a view sidecar. The result is a fault: **Bug #1139**. The check also reports `Cannot find module` for the code `export default { 'time/advance': () => ({ count: 1 }) }` of a script that has no import, and a handler that returns an unknown prop passes when the code has `satisfies Handlers`. Do not use line 4 as a proof that the prop maps of views work.

## 10. Node.js 26 as the minimum version

```sh
cat .nvmrc
grep -n '"node"' nodejs/wishem/hub/package.json
```

Result: `lts/lithium`, and `56:    "node": "26.x",`. The packages of Wishem need Node.js 26.

## Observed faults

- Bug #1139 (milestone `[WSH] R1 Tech Debt`): the code checker reports `Cannot find module` for correct script and view code, and it accepts a handler with an unknown prop in some forms of code (section 9).
- Observation, not a fault: a start of the workbench with `--model` and no `--scripts` runs no workbench script (`update: no part`). The start with the default model runs the script `AppBar`.
- Observation, not a fault: the workbench writes its own model folder (`state.json`) when its scripts or a person change it. A run with the model of the repository changes the file. Use a copy.

## What the writer did not do

- The steps on the page of the workbench in a web browser: the display of a fault of a workbench script, the stage of a product with scripts, and the buttons of the run bar. The writer cannot open a web browser, and had no Playwright script for the page in this milestone. The link client does the same inputs.
- The check of the permission model of the script processes (a script that reads a file, starts a process, or reads a secret). Only the tests of the packages `scripts`, `update`, and `host-nodejs` check it.
- The writes of a script through a reference (`through`), and the context lookups `ref`, `component`, and `entitiesWith` in a real product. Only `entitiesWith` is in section 5. The tests of the package `update` check the others.
- The break-tests and the unit tests of the packages. They ran in the milestone.

## What the milestone did not build

- Script isolation: a script is trusted code, and the permission model of Node.js gives no security against code that is written to attack. A script can use the network on Node.js 25 and later, because the process serves the link. Issue #911 in the held milestone 31 holds the isolation.
- A script has no handler for an asynchronous operation. A handler is synchronous.
- The workbench has no panel that lists the scripts, shows their faults with a history, or edits their code. The agent writes the code, and a person can edit the files.
- The input `store/...` that changes the order of entities or components does not exist. The order is the order of the model: the arrays of `state.json`, and `add-entity` with an index.
- The page does not edit the flag `enabled`. The inputs `set-entity-enabled` and `set-component-enabled` exist in the store (section 4 uses them through the link).
- A product build with scripts: this guide does not run a product build.
