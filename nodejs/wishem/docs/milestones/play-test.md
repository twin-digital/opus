# Test guide: Play-test

The milestone [Play-test](https://github.com/twin-digital/opus/milestone/36) gives the agent the tool `playTest`. The tool runs steps in a new product construct with no clock, and gives the values of components. The agent also has the tool `readGame`, which reads the game that the designer plays.

## What you need

Node.js 26 and pnpm. Run each command from the root of the repository, in one shell.

```bash
pnpm install
pnpm exec turbo run build --filter './nodejs/wishem/*'
F=$(mktemp -d)
cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/
C=c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73
list() { (cd "$F" && find . -type f -not -path '*/.wishem/*' -not -name '*.json.calls' | sort | xargs sha256sum); }
play() {
  node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" \
    --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$1"
}
```

The command of `play` stays active after the calls. Press Ctrl+C when it prints `wishem: the calls are done`.

## A run of steps

1. Write the calls, make a list of the files, and run them:

   ```bash
   cat > "$F/advance.json.calls" <<EOF
   [
     {"tool":"playTest","arguments":{"steps":[{"advance":{"ticks":3}}],"read":["$C"]}},
     {"tool":"playTest","arguments":{"steps":[{"advance":{"ticks":3}}],"read":["$C"]}},
     {"tool":"playTest","arguments":{"steps":[{"send":{"component":"$C","name":"fly"}}],"read":[]}}
   ]
   EOF
   list > "$F.before"
   play "$F/advance.json.calls"
   ```

   Result: calls 1 and 2 give `count` `0` in `start` and `3` after step 1. Call 3 gives `stopped` with the reason `refused` and the message `The script Count has no handler "fly".`

2. Run `list | diff "$F.before" -`. Result: no difference. A play-test changes no file of the product.

## A value in a play-test

3. Give the script `Count` a handler that reads a value:

   ```bash
   cat > "$F/scripts/Count.ts" <<'EOF'
   import type { Handlers } from './Count.script.gen.js'

   export default {
     'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
     add: ({ count }, { event }) => {
       const by = event.values.by
       return typeof count === 'number' && typeof by === 'number' ? { count: count + by } : undefined
     },
   } satisfies Handlers<'add'>
   EOF
   ```

4. Send an event with a value, then send a value that is an object:

   ```bash
   cat > "$F/values.json.calls" <<EOF
   [
     {"tool":"playTest","arguments":{"steps":[{"send":{"component":"$C","name":"add","values":{"by":5}}},{"advance":{"ticks":1}}],"read":["$C"]}},
     {"tool":"playTest","arguments":{"steps":[{"send":{"component":"$C","name":"add","values":{"by":{"n":5}}}}],"read":["$C"]}}
   ]
   EOF
   play "$F/values.json.calls"
   ```

   Result: call 1 gives `count` `6` after step 2. Call 2 gives `stopped` with the reason `refused` and the message `The value "by" of the event is not a number, a text, or a boolean.`

## A fight and a random value

5. Run the tests of the tool with real processes:

   ```bash
   pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/play-test.process.test.ts
   ```

   Result: each test passes. The tests include a sword that defeats a creature, and two equal runs of a script that uses `random()`.

## The live game

The tool `readGame` reads the product construct `play`, which is the game that the designer plays. The items `input` of a calls file start, advance, and stop `play`. Press Ctrl+C after each `wishem: the calls are done`.

6. Prepare a new copy of the product. The steps of this section use this `$F`, not the `$F` of the earlier sections.

   ```bash
   pnpm exec turbo run build --filter './nodejs/wishem/*'
   F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/
   C=c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73; FLD=fld_ef085a2e-22ef-4409-bac4-9cd5648d0705
   NONE=c_00000000-0000-4000-8000-000000000000
   SET='{"tool":"setField","arguments":{"target":"product","component":"'$C'","field":"'$FLD'","value":5}}'
   START='{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}'
   RUN='{"input":{"type":"constructs/start","payload":{"construct":"play","running":true}}}'
   STOP='{"input":{"type":"constructs/stop","payload":{"construct":"play"}}}'
   ADV='{"input":{"type":"constructs/send","payload":{"construct":"play","input":{"type":"time/advance","payload":{"ms":50}}}}}'
   READ='{"tool":"readGame","arguments":{"read":["'$C'"]}}'
   BAD='{"tool":"readGame","arguments":{"read":["'$NONE'"]}}'
   EMPTY='{"tool":"readGame","arguments":{"read":[]}}'
   QUERY='{"tool":"query","arguments":{"target":"product"}}'
   play() {
     node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" \
       --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$1"
   }
   ```

7. Read the live values and the authored values:

   ```bash
   { echo '['; echo "$SET,$START,"; for i in $(seq 35); do echo "$ADV,"; done; echo "$READ,$QUERY,$READ,$BAD"; echo ']'; } > "$F/live.json"
   play "$F/live.json"
   ```

   Result: each `input` line is `ok`. The first two `readGame` lines are equal. Each one has `"construct":"play"`, `"ticks":35`, `"now":1750`, `"running":false`, `"fault":null`, `"waiting":[]`, and the `count` `40`. The `query` line has the `count` `5`. The last line is `wishem: call 41 readGame: error: The game has no component of an entity with the ID c_00000000-0000-4000-8000-000000000000.`

8. Read while `play` runs:

   ```bash
   echo "[$SET,$RUN,$ADV,$READ,$READ,$READ,$READ,$READ]" > "$F/run.json"
   play "$F/run.json"
   ```

   Result: each `input` line is `ok`. Each `readGame` line has `"running":true`, its `ticks` is greater than `0`, and its `count` equals `5` plus its `ticks`.

9. Read a held fault:

   ```bash
   cat > "$F/scripts/Count.ts" <<'EOF'
   import type { Handlers } from './Count.script.gen.js'

   export default {
     'time/advance': ({ count }) => {
       if (count === 6) throw new Error('count is 6')
       return typeof count === 'number' ? { count: count + 1 } : undefined
     },
   } satisfies Handlers
   EOF
   echo "[$SET,$START,$ADV,$ADV,$READ]" > "$F/fault.json"
   play "$F/fault.json"
   ```

   Result: the `readGame` line has `"fault":{"script":"Count","event":"time/advance","entity":"e_99969ed3-f499-4dbb-bf6d-958db4542884","component":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","message":"count is 6"}` and the `count` `6`.

10. Read when `play` does not run:

    ```bash
    echo "[$READ,$START,$STOP,$READ]" > "$F/stopped.json"
    play "$F/stopped.json"
    ```

    Result: lines 1 and 4 are `error: The game does not run. Ask the designer to press Run, and then call readGame again.` The terminal prints `wishem: construct play stopped` once, and prints no other construct start.

11. Read with no product:

    ```bash
    echo "[$EMPTY]" > "$F/none.json"
    node nodejs/wishem/workbench-app/scripts/call-tools.ts --port 0 --hub-port 0 --no-view-types --calls "$F/none.json"
    ```

    Result: `wishem: call 1 readGame: error: This workbench cannot read the game.`

## Kept play-tests

A kept play-test is a file `<name>.playtest.json` in a tests folder. The command `wishem test` runs each one. This section runs the command from the build of the repository, with a copy of the sample product. The steps use a new `$F`.

12. Prepare a copy of the product with an empty tests folder, and run the command with no kept play-test:

    ```bash
    pnpm exec turbo run build --filter './nodejs/wishem/*'
    F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,scripts} "$F"/; mkdir "$F/tests"
    C=c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73; FLD=fld_ef085a2e-22ef-4409-bac4-9cd5648d0705
    t() { node nodejs/wishem/command/dist/cli.js test --product "$F/model" --product-scripts "$F/scripts" --tests "$F/tests"; echo "exit $?"; }
    t
    ```

    Result: `wishem: no kept play-test in <$F>/tests` and `exit 0`.

13. Write one kept play-test and run it:

    ```bash
    cat > "$F/tests/count-adds-three.playtest.json" <<EOF
    {
      "rule": "3 ticks add 3 to count",
      "steps": [{ "advance": { "ticks": 3 } }],
      "expect": [{ "step": 1, "component": "$C", "field": "$FLD", "value": 3 }]
    }
    EOF
    t
    ```

    Result: `wishem: 1 kept play-test in <$F>/tests`, `pass count-adds-three`, `wishem: 1 passed, 0 failed`, and `exit 0`.

14. Change the script `Count` to add 2, and run again:

    ```bash
    cat > "$F/scripts/Count.ts" <<'EOF'
    import type { Handlers } from './Count.script.gen.js'

    export default {
      'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 2 } : undefined),
    } satisfies Handlers
    EOF
    t
    ```

    Result: the line `FAIL count-adds-three: step 1: Counter (c_3b9f1d2e-…) field count (fld_ef085a2e-…): expected 3, got 6` (with the full IDs), `wishem: 0 passed, 1 failed`, and `exit 1`.

15. Restore the script, add a file that is not JSON, and run again:

    ```bash
    cp nodejs/wishem/sample-product/scripts/Count.ts "$F/scripts/Count.ts"
    echo 'not json' > "$F/tests/broken.playtest.json"
    t
    ```

    Result: `wishem: 2 kept play-tests in <$F>/tests`, a line that starts with `FAIL broken.playtest.json: The file is not JSON:`, `pass count-adds-three`, `wishem: 1 passed, 1 failed`, and `exit 1`.

16. Remove the tests folder and run again, and then run the command with no `--product`:

    ```bash
    rm -r "$F/tests"
    t
    node nodejs/wishem/command/dist/cli.js test --tests t; echo "exit $?"
    ```

    Result: `wishem: no kept play-test in <$F>/tests` and `exit 0`. The second command prints `wishem: a test needs --product`, the usage text with the line `wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]`, and `exit 2`.

In an installed workbench and a project, `wishem test` takes the folder of the project and uses `product/model`, `product/scripts`, and `product/tests` (see "Keep a play-test" in the designer guide).

## What the milestone did not build

- A guide topic for the agent about a play-test.
- A task in a play-test. A step that starts a task records it in `tasks`, and the task does not run.
- A play-test with a renderer or a screenshot.
