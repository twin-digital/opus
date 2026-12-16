# Test guide: Player input

The milestone [Player input](https://github.com/twin-digital/opus/milestone/38) lets a custom event carry values. A view sends them with `wishem.send(name, values)`. A script reads them in `context.event.values`. An input map names the keys of a component type. The stage and the page of a product build send the values of those keys as one custom event.

## What you need

Node.js 26, pnpm, a web browser, and Docker for steps 5, 21, and 37. A real controller with the standard mapping is for step 36. Run each command from the root of the repository.

```bash
pnpm install
pnpm exec turbo run build --filter './nodejs/wishem/*'
```

Ports 4797 and 4798 are examples. Use free ports.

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

## An input map on the stage

6. Run this command in terminal 1:

   ```bash
   cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --input-map --port 4797
   ```

   Result: the last line is `wishem: workbench at http://127.0.0.1:4797/`.

7. Open that address. Press **Run**. If the run bar shows that the time is paused, press **Resume**. Result: the stage shows `x 0.0 · move 0,0 · sword false · swings 0`. A click on the stage shows no focus look, because the product has no input map.
8. Type the wish `add the keys of the runner` into the wish box and send it. Result: a scripted agent writes the input map and replies. The stage takes the keys with no reload of the page.
9. Click the stage. Result: the border of the stage shows the focus look.
10. Hold the right arrow key for about one second, then release it. Result: `x` grows by about 70, `move` shows `1,0` while you hold the key and `0,0` after, and the page does not scroll.
11. Hold the up arrow key and the right arrow key together. Result: `move` shows `0.71,-0.71`. Release the up key. Result: `move` shows `1,0`. Release the right key.
12. Press and release Space two times. Result: `swings 2`.
13. Hold the right arrow key, and click the wish box while you hold it. Result: `move` shows `0,0`, and `x` stops. Type `Space and arrows` in the wish box. Result: no value on the stage changes.
14. Press Tab until the stage has the focus, then press Tab again. Result: the focus goes to the stage, then to the next control.
15. In an editor, open `nodejs/wishem/workbench-app/.e2e-input-map-views-<id>/Runner.input.json` (one folder matches). Change `"Space"` to `"Tab"` and save. Result: the note `The input map Runner is not correct: The key "Tab" is not a valid key name.` shows below the stage, and Space changes nothing. Change it to `"KeyJ"` and save. Result: the note goes, and J swings the sword.
16. Press **Stop**, then **Run**. If the run bar shows that the time is paused, press **Resume**. Click the stage, then press and release J. Result: `swings 1`.

Stop terminal 1 with Ctrl+C.

## An input map in a product build

In these steps, `$F` is `$PWD/nodejs/wishem/sample-product/fixtures/input-map`, and `$WORK` is a new empty folder.

```bash
F="$PWD/nodejs/wishem/sample-product/fixtures/input-map"
WORK="$(mktemp -d)"
```

17. Build the product:

    ```bash
    pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$F/model" --product-scripts "$F/scripts" --product-views "$F/views" --name runner --out "$WORK/out/runner"
    ```

    Result: exit code 0, and one line starts with `wishem: build at `.

18. Run `node "$WORK/out/runner/run.mjs" --port 4798`, and open `http://127.0.0.1:4798/`. Press Enter. Result: `Start` goes.
19. Do steps 10 to 12 with no click. Result: the same values as on the stage. Stop the command with Ctrl+C.
20. Make a copy of the product with a wrong key, and build the copy:

    ```bash
    cp -r "$F" "$WORK/bad"
    sed -i.old 's/"Space"/"Tab"/' "$WORK/bad/views/Runner.input.json"
    pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$WORK/bad/model" --product-scripts "$WORK/bad/scripts" --product-views "$WORK/bad/views" --name runner --out "$WORK/out/bad"
    ```

    Result: the line `wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.`, exit code 1, and no folder `$WORK/out/bad`.

## The input map steps as programs

21. Run:

    ```bash
    WISHEM_E2E_SERVERS=input-map pnpm --dir nodejs/wishem/workbench-app run test:ui --project=input-map
    pnpm --dir nodejs/wishem/product-build exec node scripts/browser-server.ts playwright test tests/input-map.page.ui.test.ts
    pnpm exec turbo run test --filter @thrashplay/wishem-sample-product --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-renderer-react
    ```

    Result: each command ends with exit code 0 and no failed test.

## The gamepad on the stage

In these steps, `$FAKE` is the text of `nodejs/wishem/renderer-react/test-support/fake-gamepad.js`. "The console" is the console of the developer tools of the page.

22. Run this command in terminal 1:

    ```bash
    cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --input-map --port 4797
    ```

    Result: the last line is `wishem: workbench at http://127.0.0.1:4797/`.

23. Open that address. Press **Run**. If the run bar shows that the time is paused, press **Resume**. Result: the stage shows `x 0.0 · move 0,0 · sword false · swings 0`.
24. Type the wish `add the gamepad to the runner` into the wish box and send it. Result: the scripted agent writes the input map and replies, with no reload of the page.
25. Click the stage. In the console, paste `$FAKE`, then run `wishemFakeGamepad.connect()`. Result: the stage text ends with `· Controller ready`.
26. Run `wishemFakeGamepad.set({ axes: [0.2, 0, 0, 0] })`. Result: `move 0,0`. Run `wishemFakeGamepad.set({ axes: [0.6, 0, 0, 0] })`. Result: `move 0.5,0`, and `x` grows. Run `wishemFakeGamepad.set({ axes: [1, 0, 0, 0] })`. Result: `move 1,0`.
27. Run `wishemFakeGamepad.set({ pressed: ['DpadLeft'] })`. Result: `move -1,0`. Run `wishemFakeGamepad.set({ pressed: [] })`. Result: `move 1,0`.
28. Run `wishemFakeGamepad.set({ pressed: ['FaceDown'] })`, then `set({ pressed: ['FaceDown', 'FaceLeft'] })`, then `set({ pressed: ['FaceLeft'] })`. Result: `sword true · swings 1` after each of the three. Run `set({ pressed: [] })`. Result: `sword false`.
29. Run `wishemFakeGamepad.disconnect()` while the stick is at 1. Result: `move 0,0`, `Controller ready` goes, and `x` stops.
30. Run `wishemFakeGamepad.connect()` and `set({ axes: [0.6, 0, 0, 0] })`. Click the wish box. Result: `move 0,0` and no `Controller ready`. Click the stage. Result: `move 0.5,0 · … · Controller ready`.
31. In an editor, open `nodejs/wishem/workbench-app/.e2e-input-map-views-<id>/Runner.input.json` (one folder matches). Change `"deadZone": 0.25` to `0.7` and save. Go back to the browser window. Result: `move 0,0`, with no reload. Change it to `2` and save. Result: the note `The input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.` shows below the stage. Change it to `0.25` and save. Result: the note goes, and `move 0.5,0`.
32. Press **Stop**, then **Run**, then **Resume**. Click the stage, and run `wishemFakeGamepad.set({ axes: [1, 0, 0, 0] })`. Result: `move 1,0 · … · Controller ready`.

Stop terminal 1 with Ctrl+C.

## The gamepad in a product build

In these steps, `$F` and `$WORK` are as in the steps 17 to 20.

33. Build the product as in step 17. Result: exit code 0, and one line starts with `wishem: build at `.
34. Run `node "$WORK/out/runner/run.mjs" --port 4798`, and open `http://127.0.0.1:4798/`. In the console, paste `$FAKE`, run `wishemFakeGamepad.connect()` and `set({ axes: [1, 0, 0, 0] })`. Result: the cover stays, and nothing moves. Press Enter on `Start`. Result: `Start` goes, and the text shows `move 1,0` and `Controller ready`. Do steps 26 to 29 in the console. Result: the same text as on the stage. Stop the command with Ctrl+C.
35. Copy the fixture to `$WORK/bad`, put `"deadZone": 2` into `$WORK/bad/views/Runner.input.json`, and build the copy as in step 20 with `--out "$WORK/out/bad"`. Result: the line `wishem: the input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.`, exit code 1, and no folder `$WORK/out/bad`.

## A real controller

36. Connect a controller with the standard mapping (a browser shows a controller to a page only after a button press on it). Do steps 22 to 24 with the controller, and click the stage. Press a button of the controller. Result: the stage text ends with `· Controller ready`. Push the left stick: `move` follows the stick, with `0,0` under the dead zone. Press `DpadLeft`: `move -1,0`. Press a face button: `swings` grows by one for each press. Do the steps 33 and 34 with the controller in place of the console. Result: the same values as with the fake. No `Controller ready`: open the console. A gamepad with no standard mapping is not read.

## The gamepad steps as programs

37. Run:

    ```bash
    WISHEM_E2E_SERVERS=input-map pnpm --dir nodejs/wishem/workbench-app run test:ui --project=input-map
    pnpm --dir nodejs/wishem/product-build exec node scripts/browser-server.ts playwright test tests/gamepad.page.ui.test.ts
    pnpm exec turbo run test --filter @thrashplay/wishem-renderer-react --filter @thrashplay/wishem-sample-product --filter @thrashplay/wishem-agent
    ```

    Result: each command ends with exit code 0 and no failed test.

## What the milestone did not build

- Full screen from an action.
- A declared type for the values of an event. A handler must check each value.
