# Test guide: Player input

The milestone [Player input](https://github.com/twin-digital/opus/milestone/38) lets a custom event carry values. A view sends them with `wishem.send(name, values)`. A script reads them in `context.event.values`.

## What you need

Node.js 26, pnpm, a web browser, and Docker for step 5. Run each command from the root of the repository.

```bash
pnpm install
pnpm exec turbo run build --filter './nodejs/wishem/*'
```

Port 4797 is an example. Use a free port.

## An event with a value on the stage

1. Run this command in terminal 1:

   ```bash
   cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --stage-send --port 4797
   ```

   Result: the last line is `wishem: workbench at http://127.0.0.1:4797/`.

2. Open that address. In the product controls, press **Run**. Result: the stage shows `Count <n>`, and the number increases.
3. Press **Pause**. Read the count. Press **Add 5** on the stage. Result: the stage shows the count plus 5, and no message shows below the stage.
4. Press **Reset count**. Result: the stage shows `Count 0`. An event with no values works.

Stop terminal 1 with Ctrl+C.

## The same steps as a program

5. Run:

   ```bash
   WISHEM_E2E_SERVERS=stage-send pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-send
   ```

   Result: `3 passed`.

## The form of the values

A value is a number, a string, or a boolean. An event has at most 16 values. The step with a value that is an object is in the [test guide of Play-test](play-test.md#a-value-in-a-play-test).

## What the milestone did not build

- An input map for the keyboard.
- The gamepad in an input map.
- Full screen from an action.
- A declared type for the values of an event. A handler must check each value.
