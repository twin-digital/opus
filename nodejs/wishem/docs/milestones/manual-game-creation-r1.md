# Test guide: Manual game creation R1

This guide is the test plan of the milestone Manual game creation R1.

## What you need

Node.js 26, pnpm, and a web browser. A text editor is optional: the section "The problems panel" changes model files with shell commands. Run each command from the root of the repository.

```bash
pnpm install
pnpm exec turbo run build --filter './nodejs/wishem/*'
```

Port 4797 is an example. Use a free port.

## The stage is a closed area

The top left corner of the picture is the origin of each positioned element of a view. The stage clips each view.

1. Make copies of the folders, and write two views with positioned elements:

   ```bash
   D=$(mktemp -d)
   S=nodejs/wishem/sample-product
   cp -r "$S/model" "$D/model"
   cp -r "$S/scripts" "$D/scripts"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   mkdir "$D/views"
   cp "$S"/views/react/{ClearColor,Count,Sprite}.view.json "$S/views/react/Sprite.tsx" "$D/views/"
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => <div style={{ position: 'absolute', left: 200, top: 120 }}>At 200, 120</div>
   export default Count
   EOF
   cat > "$D/views/ClearColor.tsx" <<'EOF'
   const ClearColor = () => <div style={{ position: 'fixed', left: 0, top: 0 }}>At 0, 0</div>
   export default ClearColor
   EOF
   ```

2. Start the workbench:

   ```bash
   node nodejs/wishem/workbench-app/scripts/start.ts --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Result: a line is `wishem: workbench at http://127.0.0.1:4797/`.

3. Open that address, and press **Run**. Result: `At 0, 0` is at the top left corner of the stage. `At 200, 120` is in the stage, to the right of and below that corner. No text of a view is on the entity list.

4. In a second terminal, set `D` to the folder of step 1. Then write a view that covers a large area:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => (
     <div style={{ position: 'fixed', left: -2000, top: -2000, width: 6000, height: 6000, zIndex: 9999, background: '#a00' }} />
   )
   export default Count
   EOF
   ```

   Result: the red area fills only the stage. The app bar, the run controls, and the wish dock are in view, and their controls work.

5. Write a view with an element at 3000, 3000:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => <div style={{ position: 'absolute', left: 3000, top: 3000 }}>Far</div>
   export default Count
   EOF
   ```

   Result: the page does not get a new scroll bar. The stage shows the picture at half size, and you scroll the stage to `Far`.

Stop the workbench with Ctrl+C.

## The same steps as a program

6. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-fit
   ```

   Result: `8 passed`.

## The limits of the closed area

- An element that a view puts outside its own tree is not in the stage, for example with `createPortal` to `document.body`.
- A modal `dialog`, a `popover`, and a full screen element show above the page.
- The global CSS of a view, for example a `style` element, can change the workbench.
- An element left of or above the origin is clipped, and the stage does not scroll to it.
- The units `vw` and `vh` give the size of the window, not of the stage.

## The problems panel

The tab `Problems` of the dock shows each problem of the model files of the product, with the file, the line, and the thing. The count of the errors and of the warnings shows on the tab. The terminal shows the same problems as before.

7. Make copies of the fixture and of the workbench model, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/problems/model
   cp -r "$F" "$D/product"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/product" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Result: the terminal shows `wishem: product: 2 component types, 2 entities` and `wishem: workbench at http://127.0.0.1:4797/`.

8. Open that address. Result: the dock is below the main area. It has the tabs `Wishes` and `Problems`, and `Wishes` is selected. The tab `Problems` shows `0 ERRORS` and `0 WARNINGS`.

9. Press Tab until the tab `Wishes` has the focus (8 presses), and then press Right. Result: the tab `Problems` is selected, and its panel shows `No problems.` and no table.

10. Select `Wishes`. Type `draft` in the prompt box, but do not press Enter. Select `Problems`, and then select `Wishes`. Result: the prompt box holds `draft`. Select `Problems` again.

11. In a second terminal, set `D` and `F` to the values of step 7. Then remove the comma after the first entity of `state.json`:

    ```bash
    sed -i '0,/^    },$/s//    }/' "$D/product/state.json"
    ```

    Result: in 5 seconds, with no reload, the panel shows two rows. The first row is `ERROR`, `the text is not valid JSON`, `state.json`, and `18:5`. The second row is `MESSAGE` and `The last correct model stays.` The tab shows `1 ERROR` and `0 WARNINGS`. The first terminal shows `wishem: problem in <folder>/product/state.json: the text is not valid JSON (line 18)` and `wishem: product: the last correct model stays`.

12. Reload the page, and select `Problems`. Result: the panel shows the same two rows, and the tab shows `1 ERROR`.

13. Save a correct `state.json` with the text `"ten"` in the field `Max`, a number field:

    ```bash
    cp "$F/state.json" "$D/product/state.json"
    sed -i 's/"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d": 10/"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d": "ten"/' "$D/product/state.json"
    ```

    Result: the first row is `ERROR`, the message `Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has the value "ten" for the field "Max" of "Health", but the type of the field is "number"`, `state.json`, `12:57`, and the thing `Entity e_1a2b3c4d · Health · Max`. The row `MESSAGE` is below it. The tab shows `1 ERROR`.

14. Save the correct `state.json`, and give the field of `definitions/coin.json` a type that does not exist:

    ```bash
    cp "$F/state.json" "$D/product/state.json"
    sed -i 's/"number"/"money"/' "$D/product/definitions/coin.json"
    ```

    Result: two rows of `ERROR` and the row `MESSAGE`. The first row has the file `definitions/coin.json`, the line `4:92`, and the thing `Coin · Value`. The second row has the file `state.json`, the line `27:57`, and the thing `Entity e_2a2b3c4d · Coin · Value`. The tab shows `2 ERRORS`.

15. Restore the file of the coin, and add a second component type with the label `Health`:

    ```bash
    cp "$F/definitions/coin.json" "$D/product/definitions/coin.json"
    cat > "$D/product/definitions/extra.json" <<'EOF'
    { "id": "ct_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "label": "Health", "fields": [] }
    EOF
    ```

    Result: one row. The row is `WARNING`, the message `Component types ct_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d and ct_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d have the same label "Health"`, `definitions/health.json`, `3:12`, and the thing `Health`. The tab shows `0 ERRORS` and `1 WARNING`. The model is correct, so the page keeps the new model, and there is no row `MESSAGE`.

16. Remove the extra file:

    ```bash
    rm "$D/product/definitions/extra.json"
    ```

    Result: the panel shows `No problems.` and no table. The tab shows `0 ERRORS` and `0 WARNINGS`.

17. Make a problem again, and read the dock:

    ```bash
    sed -i 's/"number"/"money"/' "$D/product/definitions/coin.json"
    ```

    Result: the terminal lines name the full path, for example `$D/product/definitions/coin.json`. No text of the dock holds `$D`: each row names the file with the path in the model folder, for example `definitions/coin.json`. Restore the file with `cp "$F/definitions/coin.json" "$D/product/definitions/coin.json"`.

Stop the workbench with Ctrl+C.

### The problems panel as a program

18. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=problems
    ```

    Result: `1 passed`.

## A script that cannot be loaded

A file of the product scripts with a fault does not stop the workbench. The tab `Problems` shows one row for the file, with the product stopped and with the product running. The terminal shows the problem as before.

19. Make copies of the sample product, put a syntax error in `Count.ts`, and start the workbench on them:

    ```bash
    D=$(mktemp -d)
    S=nodejs/wishem/sample-product
    cp -r "$S/model" "$D/model"
    cp -r "$S/scripts" "$D/scripts"
    echo '}' >> "$D/scripts/Count.ts"
    pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" \
      --no-view-types --port 4797 --hub-port 0
    ```

    Result: the terminal shows `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and `wishem: workbench at http://127.0.0.1:4797/`. The workbench does not stop. Branch result: the three lines showed in this order.

20. Open that address and select `Problems`, before a click on Run. Result: one row `Error`, the message `the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected`, the file `Count.ts`, and the thing `Script Count · Counter`. The tab shows `1 error`. No text holds `$D`. Branch result: the row has these fields (program, and the browser test, step 1).

21. Press Run. Result: the run tool shows `Failed` and the message `Count.ts: the code file cannot be loaded: ...`. Select `Wishes`, then `Problems`: each tab works, and the app bar and the product panel take a click. The row stays. Branch result: `play` was `failed` with that message, the row stayed, and the two tabs worked (browser test, step 2). The browser test also clicked the app bar (the title opens its field and Enter closes it) and the product panel (the first entity becomes the current one).

22. Correct the file in a second terminal, with the same `D`:

    ```bash
    cp "$S/scripts/Count.ts" "$D/scripts/Count.ts"
    ```

    Result: in 5 seconds the panel shows `No problems.`, with no reload of the page (a mark on `window` stays). Press Run: the count advances. Branch result: the rows were empty 0.23 s after the save, and `play` was `running`. The page showed `No problems.` and the count advanced (browser test, step 3).

23. While the product runs, add a syntax error again:

    ```bash
    echo '}' >> "$D/scripts/Count.ts"
    ```

    Result: the panel shows one row for `Count.ts`, and the run tool shows `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ...`. The construct still runs the earlier code. Branch result: one row for `Count.ts` in 0.23 s, `play` stayed `running`, the terminal showed `wishem: construct play: the scripts cannot be loaded again: Count.ts: ...`, and the page showed the line (browser test, step 4).

24. Read the text of the panel. Result: no text holds the folder `$D`. Branch result: no text of the row held the folder of the scripts (program and browser test, step 5).

Stop the workbench with Ctrl+C.

### A script that cannot be loaded as a program

25. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app exec node scripts/browser-server.ts playwright test --project=script-problems
    ```

    Result: `2 passed`.

## What the milestone did not build

- A scene with a position for each entity (issue #484).
- A frame of its own for the product (issue #764).
- A closed area for the page of a build.
