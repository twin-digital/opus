# Test guide: Play-test

The milestone [Play-test](https://github.com/twin-digital/opus/milestone/36) gives the agent the tool `playTest`. The tool runs steps in a new product construct with no clock, and gives the values of components.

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

## What the milestone did not build

- A tool that reads the live values of the running game.
- A kept play-test, and a command that runs each kept play-test.
- A guide topic for the agent about a play-test.
- A task in a play-test. A step that starts a task records it in `tasks`, and the task does not run.
- A play-test with a renderer or a screenshot.
