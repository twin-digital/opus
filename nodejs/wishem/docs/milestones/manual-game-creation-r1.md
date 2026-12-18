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
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-fit stage-fit.guide.spec.ts
   ```

   Result: `33 passed`. The 3 screenshot tests do not run. A run with the variable `CI` runs the 3 screenshot tests too and gives `36 passed`.

   Run on the branch: `33 passed` (5 runs of the project: 3 plain, 2 under load).

## The name and the build in the app bar

This section needs a project that has a React view. Make one as in the designer guide, section "Make a view".

1. Run `wishem new my-game` in a temporary folder. Add a React view. Run `cd my-game && wishem workbench --port 5199 --hub-port 5198`. Open the page.

   Result: the app bar shows `wishem. / my-game`.

2. Press Tab until `Project` has the focus. Press Enter.

   Result: the menu opens with `Build` highlighted. Press Down Arrow, then Up Arrow. Press Escape: the menu closes and `Project` has the focus.

3. Press `Run`. Open `Project` and select `Build`.

   Result: the bar shows `Building`, and `Build` is disabled. The stage still runs.

4. Wait for the end of the build.

   Result: the line under the bar shows `Built: build/my-game`. The folder `build/my-game` and the archive `build/my-game.tar.gz` exist. The stage still runs.

5. Add `product/scripts/broken.ts` with the text `throw new Error('broken at load')`. Build again.

   Result: an alert shows `The build failed.` and lines with `product/scripts/`. No line holds an absolute path.

Stop the workbench with Ctrl+C.

### The build as a program

6. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=project-build
   ```

   The test `tests/project-build.guide.spec.ts` does steps 1 to 5. It also builds the same project with the command `wishem build`, and compares the two folders. The result of this run is not in this guide yet.

## An entity has a position

A component of the type `Position` gives an entity a place in the picture of the stage. This section needs a new project with the type `Coin` and its view. Each Result line below is the result after this change (no run on `main` is possible).

1. Get the type `Coin` and its view. Send the wish `Make a component type Coin with a view of a yellow box of 40 by 40 px`. Or copy `model/definitions/ct_c9d52fe8-2109-4560-9dc8-815d7672417a.json` of `nodejs/wishem/product-build/tests/fixtures/position/` to `product/model/definitions/`, and `views/Coin.tsx` and `views/Coin.view.json` of the same folder to `product/views/react/`.

   Result: the type `Coin` is in the model, and the view draws a box of 40 by 40 px.

2. Add the components `Position` and `Coin` to an entity. Set `x` to 200 and `y` to 120.

   Result: the coin is at 200, 120 from the top left corner of the picture. The code of `Coin.tsx` has no `position` style.

3. Add a second entity with `Position` at 210, 130 and a `Coin`.

   Result: the second coin is at 210, 130 and is on top of the first coin.

4. Add a third entity with a `Coin` and no `Position`.

   Result: the coin of the third entity is in the flow at the top left corner of the picture.

5. Change `x` of the first entity to 260 in the state file.

   Result: the first coin moves to 260, 120 within 2 seconds.

6. Set `x` of the first entity to 1500.

   Result: the stage shows the picture at a smaller size, and a click on the coin reads a position in game pixels.

7. Disable the `Position` component of the second entity.

   Result: the view of the second entity goes to the flow at the top left corner of the picture.

Stop the workbench with Ctrl+C.

### The same steps as a program

8. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-fit position.guide.spec.ts
   pnpm --dir nodejs/wishem/product-build run test:ui position.page.ui.test.ts
   ```

   Result: 4 passed for `position.guide.spec.ts`, and the page test `position.page.ui.test.ts` passed (receipt of the gate run).

## The limits of the closed area

- An element that a view puts outside its own tree is not in the stage, for example with `createPortal` to `document.body`.
- A modal `dialog`, a `popover`, and a full screen element show above the page.
- The styles that the stage does not scope (see "The styles of a view"): a `link` style sheet, the style rules of a sheet that `@import` loads, a `style` element that React puts in the `head` (`precedence` and `href`), a `style` element outside the picture (for example through `createPortal`), and a global at-rule in an `@media` or `@supports` block. An inline `style` attribute applies only to its element.
- The global at-rules of a view keep their names for the whole page. A `@keyframes` rule with a name that the workbench uses, for example `spin`, changes that animation of the workbench.
- An element left of or above the origin is clipped, and the stage does not scroll to it.
- The units `vw` and `vh` give the size of the window, not of the stage.

## The styles of a view

The rules of a `style` element of a view, and of a CSS file in the folder of the product views, apply only to the picture. The rules of the workbench do not apply to the picture. Use the folders `$D` and the start command of "The stage is a closed area" (steps 1 and 2). Write each view in `$D/views/Count.tsx`. The workbench shows the new view when you save it. Press **Run** before each step.

1. Write a view with a rule for each button:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => (
     <div>
       <style>{'button { background: red; font-size: 40px }'}</style>
       <button>View button</button>
     </div>
   )
   export default Count
   EOF
   ```

   Result: the button of the view is red with a 40 px font. The buttons of the run controls do not change.

   Run on the branch: the test `a rule for each button applies to the buttons of the view only` of `tests/stage-styles.guide.spec.ts` passed.

2. Write a view with a rule for the body:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => (
     <div>
       <style>{'body { overflow: hidden }'}</style>
       Body rule
     </div>
   )
   export default Count
   EOF
   ```

   Result: the page keeps its scroll bar and scrolls. No control of the workbench changes its look.

   Run on the branch: the test `a rule for the body keeps the scroll of the page` of `tests/stage-styles.guide.spec.ts` passed.

3. Write a view with a rule for a class name of the workbench:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => (
     <div>
       <style>{'.text-fg { color: red }'}</style>
       <span className='text-fg'>Red text</span>
     </div>
   )
   export default Count
   EOF
   ```

   Result: the element of the view is red. The text of the workbench keeps its color.

   Run on the branch: the test `a class name of a view does not change the workbench` of `tests/stage-styles.guide.spec.ts` passed.

4. Write a view with an element of the class `bg-accent` and no rule of its own:

   ```bash
   cat > "$D/views/Count.tsx" <<'EOF'
   const Count = () => <span className='bg-accent'>No background</span>
   export default Count
   EOF
   ```

   Result: the element has no background color.

   Run on the branch: the test `a class name of the workbench in a view gives no background color` of `tests/stage-styles.guide.spec.ts` passed.

5. Copy a font file, and write a view with a `@font-face` rule and a rule that uses it:

   ```bash
   cp nodejs/wishem/ui/node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2 "$D/views/mono.woff2"
   cat > "$D/views/Count.tsx" <<'EOF'
   import mono from './mono.woff2'
   const css = `@font-face { font-family: 'ViewMono'; src: url(${mono}) } .vm { font-family: 'ViewMono' }`
   const Count = () => (
     <div>
       <style>{css}</style>
       <span className='vm'>The font of the view</span>
     </div>
   )
   export default Count
   EOF
   ```

   Result: the text of the view shows in that font.

   Run on the branch: the test `a font of a view stays global` of `tests/stage-styles.guide.spec.ts` passed.

6. Copy an image, and write a view with a `background-image` rule and an `img` element:

   ```bash
   cp nodejs/wishem/workbench-app/tests/fixtures/bytes/product/assets/ring.png "$D/views/ring.png"
   cat > "$D/views/Count.tsx" <<'EOF'
   import ring from './ring.png'
   const Count = () => (
     <div>
       <style>{`.pic { display: block; width: 64px; height: 64px; background-image: url(${ring}) }`}</style>
       <span className='pic' />
       <img src={ring} alt='Ring' />
     </div>
   )
   export default Count
   EOF
   ```

   Result: the picture shows both images.

   Run on the branch: the test `the images of a view show` of `tests/stage-styles.guide.spec.ts` passed.

7. Write a CSS file and a view that imports it:

   ```bash
   echo 'button { background: red }' > "$D/views/look.css"
   cat > "$D/views/Count.tsx" <<'EOF'
   import './look.css'
   const Count = () => <button>View button</button>
   export default Count
   EOF
   ```

   Result: only the buttons of the views are red. The buttons of the run controls do not change.

   Run on the branch: the test `a CSS file of a view applies to the buttons of the views only` of `tests/stage-styles.guide.spec.ts` passed.

Stop the workbench with Ctrl+C. The step "The same steps as a program" (step 6 of "The stage is a closed area") runs these views as a program.

## The problems panel

The tab `Problems` of the dock shows each problem of the model files of the product, with the file, the line, and the thing. The count of the errors and of the warnings shows on the tab. The terminal shows the same problems, each with the file, the line, and the column.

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

    Result: in 5 seconds, with no reload, the panel shows two rows. The first row is `ERROR`, `the text is not valid JSON`, `state.json`, and `18:5`. The second row is `MESSAGE` and `The last correct model stays.` The tab shows `1 ERROR` and `0 WARNINGS`. The first terminal shows `wishem: problem in <folder>/product/state.json:18:5: the text is not valid JSON` and `wishem: product: the last correct model stays`.

12. Reload the page, and select `Problems`. Result: the panel shows the same two rows, and the tab shows `1 ERROR`.

13. Save a correct `state.json` with the text `"ten"` in the field `Max`, a number field:

    ```bash
    cp "$F/state.json" "$D/product/state.json"
    sed -i 's/"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d": 10/"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d": "ten"/' "$D/product/state.json"
    ```

    Result: the first row is `ERROR`, the message `Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has the value "ten" for the field "Max" of "Health", but the type of the field is "number"`, `state.json`, `12:57`, and the thing `Entity e_1a2b3c4d · Health · Max`. The row `MESSAGE` is below it. The tab shows `1 ERROR`. The first terminal shows `wishem: problem in <folder>/product/state.json:12:57: ` and the message of the row, and then `wishem: product: the last correct model stays`.

14. Save the correct `state.json`, and give the field of `definitions/coin.json` a type that does not exist:

    ```bash
    cp "$F/state.json" "$D/product/state.json"
    sed -i 's/"number"/"money"/' "$D/product/definitions/coin.json"
    ```

    Result: two rows of `ERROR` and the row `MESSAGE`. The first row has the file `definitions/coin.json`, the line `4:92`, and the thing `Coin · Value`. The second row has the file `state.json`, the line `27:57`, and the thing `Entity e_2a2b3c4d · Coin · Value`. The tab shows `2 ERRORS`. The first terminal shows `wishem: problem in <folder>/product/definitions/coin.json:4:92: ` and the message of the first row, `wishem: problem in <folder>/product/state.json:27:57: ` and the message of the second row, and then `wishem: product: the last correct model stays`.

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

17. Give the second entity of `state.json` the ID of the first entity:

    ```bash
    cp "$F/state.json" "$D/product/state.json"
    sed -i 's/"id": "e_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"/"id": "e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"/' "$D/product/state.json"
    ```

    Result: the first row is `ERROR`, the message `Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has an ID that another entity has`, `state.json`, `18:5`, and the thing `Entity e_1a2b3c4d`. Line 18, column 5 is the `{` of the second entity in the fixture. The row `MESSAGE` is below it. The tab shows `1 ERROR`. The first terminal shows `wishem: problem in <folder>/product/state.json:18:5: Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has an ID that another entity has`. Restore the file with `cp "$F/state.json" "$D/product/state.json"`.

18. Make a problem again, and read the dock:

    ```bash
    sed -i 's/"number"/"money"/' "$D/product/definitions/coin.json"
    ```

    Result: the terminal lines name the full path, for example `$D/product/definitions/coin.json`. No text of the dock holds `$D`: each row names the file with the path in the model folder, for example `definitions/coin.json`. Restore the file with `cp "$F/definitions/coin.json" "$D/product/definitions/coin.json"`.

Stop the workbench with Ctrl+C.

### The problems panel as a program

19. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=problems
    ```

    Result: `1 passed`.

20. Run the storage tests of the line, and the timing test with the limit 1.6:

    ```bash
    pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/model-folder-storage.problems.test.ts
    WISHEM_TIMING=1 pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/read-model-folder.timing.test.ts
    ```

    Result: `Tests  18 passed (18)` for the first command, and `Tests  1 passed (1)` for the second command.

## The problems of the views

The tab `Problems` shows each problem of the views of the product with the file in the views folder. The page shows no error overlay for a file of the product views. The stage shows the error state of the view, and the other views draw.

1. Make copies of the sample product, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   S=nodejs/wishem/sample-product
   cp -r "$S/model" "$D/model"
   cp -r "$S/scripts" "$D/scripts"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   mkdir "$D/views"
   cp "$S"/views/react/{ClearColor,Count,Sprite}.{tsx,view.json} "$D/views/"
   cp "$D/views/Count.tsx" "$D/Count.tsx.orig"
   cp "$D/views/Count.view.json" "$D/Count.view.json.orig"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/model" \
     --product-scripts "$D/scripts" --product-views "$D/views" --no-view-types --port 4797 --hub-port 0
   ```

   Result: a line is `wishem: workbench at http://127.0.0.1:4797/`. Open that address, press **Run**, and then **Pause**. The stage shows `Count`. Select the tab `Problems`.

   Run on the branch: not run: UI run.

2. In a second terminal, set `D` to the folder of step 1. Add a symbolic link:

   ```bash
   ln -s "$D/views/Count.tsx" "$D/views/Leak.tsx"
   ```

   Result: the tab shows `1 WARNING`, and the panel has a row `WARNING` with the file `Leak.tsx`. Remove the link with `rm "$D/views/Leak.tsx"`. The row goes away.

   Run on the branch: not run: UI run.

3. Save `Count.view.json` with no `props`:

   ```bash
   node -e 'const f=process.argv[1];const j=JSON.parse(require("fs").readFileSync(f,"utf8"));delete j.props;require("fs").writeFileSync(f,JSON.stringify(j,null,2))' "$D/views/Count.view.json"
   ```

   Result: the stage shows `The views of the product are not correct.` The panel has a row `ERROR` with the file `Count.view.json` and the message `the sidecar Count.view.json has no prop map. Run the generator to write it. No view is drawn.` Restore the file with `cp "$D/Count.view.json.orig" "$D/views/Count.view.json"`.

   Run on the branch: not run: UI run.

4. Save `Count.view.json` with the component type `ct_missing`:

   ```bash
   sed -i 's/"ct_[^"]*"/"ct_missing"/' "$D/views/Count.view.json"
   ```

   Result: the panel has a row `ERROR` with the message `the sidecar Count.view.json names the component type ct_missing, which does not exist.` The views `Sprite` and `ClearColor` draw. Restore the file as in step 3.

   Run on the branch: not run: UI run.

5. Save a `Count.tsx` with a syntax error:

   ```bash
   printf 'const Count = () => {\n  const x = 1\n  return <div>{x</div>\n}\n\nexport default Count\n' > "$D/views/Count.tsx"
   ```

   Result: the panel has a row `ERROR` with the file `Count.tsx`, the message `Unterminated regular expression`, and the line `3:18`. The page has no overlay of Vite. The stage shows `The view Count.tsx cannot be drawn.` The button **Step** works.

   Run on the branch: not run: UI run.

6. Restore the view: `cp "$D/Count.tsx.orig" "$D/views/Count.tsx"`.

   Result: the row goes away, and the stage shows `Count` again. You press no key and reload no page.

   Run on the branch: not run: UI run.

7. Save a `Count.tsx` that reads a property of `undefined`:

   ```bash
   printf 'const Count = (props: { missing?: { value: string } }) => <p>{props.missing!.value}</p>\nexport default Count\n' > "$D/views/Count.tsx"
   ```

   Result: the stage shows the error box `The view Count.tsx cannot be drawn.` The panel has a row `ERROR` with the file `Count.tsx`, the thing `View Count · Counter`, and the message of the error. Restore the view as in step 6. Result: the row goes away when the stage draws `Count`.

   Run on the branch: not run: UI run.

8. Save a `Count.tsx` whose module throws when it loads, and reload the page:

   ```bash
   printf "throw new Error('boom')\nexport default () => null\n" > "$D/views/Count.tsx"
   ```

   Result: after the reload, the panel has a row `ERROR` with the file `Count.tsx` and the message `The view file cannot be loaded: boom`. The stage shows the error box of `Count`, and `Sprite` and `ClearColor` draw. Restore the view as in step 6. Result: the page loads again, the row goes away, and the stage shows `Count`.

   Run on the branch: not run: UI run.

9. Save the syntax error of step 5 again. Result: no text of the dock holds `$D`. The terminal can name the full path. Restore the view as in step 6.

   Run on the branch: not run: UI run.

Stop the workbench with Ctrl+C.

### The views as a program

10. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=view-problems
    ```

    Result: `9 passed`.

    Run on the branch: not run: UI run.

## The problems of the run

The tab `Problems` shows the faults of the scripts while the product runs: a script that throws, a script that waits for a field, and a task that fails. A row leaves when its cause leaves. No row holds a folder, `file://`, or a stack. The callout of the fault and the button **Resume** stay as they are.

1. Make a copy of the fixture of the run problems and of the base model, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   cp -r nodejs/wishem/workbench-app/tests/fixtures/run-problems/. "$D/"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp "$D/scripts/Bomb.ts" "$D/Bomb.ts.orig"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/model" \
     --product-scripts "$D/scripts" --product-views "$D/views" --no-view-types --port 4797 --hub-port 0
   ```

   Result: a line is `wishem: workbench at http://127.0.0.1:4797/`. Open that address, press **Run**, and select the tab `Problems`. The panel has one row `Warning` with the message `The script Wait waits for the field fld_33333333-3333-4333-8333-333333333333 of the prop "missing". ...`, the file `Wait.script.json`, and the thing `Wait`. The tab shows `0 errors` and `1 warning`.

   Run on the branch: the start line is as written. The test `run-problems` does the actions of the page, with the same result.

2. Press **Throw**.

   Result: a row `Error` with the message `The script Bomb failed at the event boom: boom`, the file `Bomb.ts`, the line `4`, and the thing `Entity <short ID> · Bomb`. The tab shows `1 error`.

   Run on the branch: done by the test `run-problems` (steps 1 to 4): passed.

3. In a second terminal, set `D` to the folder of step 1. Save a `Bomb.ts` with no throw, and press **Resume**:

   ```bash
   printf "import type { Script } from '@thrashplay/wishem-scripts'\n\nexport default {\n  boom: () => undefined,\n} satisfies Script<Record<never, never>, 'boom'>\n" > "$D/scripts/Bomb.ts"
   ```

   Result: the row of `Bomb.ts` leaves, and the tab shows `0 errors`.

   Run on the branch: done by the test `run-problems` (steps 1 to 4): passed.

4. Restore `Bomb.ts` with `cp "$D/Bomb.ts.orig" "$D/scripts/Bomb.ts"`. Press **Throw** again. Then press **Stop**.

   Result: after **Throw**, the row of `Bomb.ts` is back with the line `4`. After **Stop**, the row of `Bomb.ts` and the row of `Wait` leave.

   Run on the branch: done by the test `run-problems` (steps 1 to 4): passed.

5. Press **Run**. Add the field `fld_33333333-3333-4333-8333-333333333333` to the definition of `Wait`:

   ```bash
   node -e 'const f=process.argv[1];const j=JSON.parse(require("fs").readFileSync(f,"utf8"));j.fields.push({id:"fld_33333333-3333-4333-8333-333333333333",label:"Missing",type:"string"});require("fs").writeFileSync(f,JSON.stringify(j,null,2))' "$D/model/definitions/wait.json"
   ```

   Result: the row of `Wait` leaves.

   Run on the branch: done by the test `run-problems` (step 5): passed.

6. Press **Fail task**. Then press **Stop**.

   Result: after **Fail task**, a row `Error` with the message `The task of the script Job failed: The task failed on purpose.`, the file `Job.ts`, and the thing `Entity <short ID> · Job`. After **Stop**, the row leaves.

   Run on the branch: done by the test `run-problems` (step 6): passed.

7. In each step, read the text of the panel. Result: no text holds `$D`, `file://`, or `   at`. The terminal can name the full path.

   Run on the branch: done by the test `run-problems` in each step: passed.

Stop the workbench with Ctrl+C. Remove `$D`.

### The run as a program

8. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=run-problems
   ```

   Result: `3 passed`.

   Run on the branch: `3 passed` in 5 runs of 5 (3 plain, 2 under load).

## Keys of the run controls

Start the e2e server on a free port. The server makes its own folders and removes them when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --run-keys --port 4799
```

Open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port.

1. Press Ctrl+P. Result: the status is `Running`. Press Ctrl+P again. Result: the status is `Paused`. No print dialog opens.
2. Press F10. Result: the tick grows by 1, and no menu of the browser opens. Press Ctrl+F10. Result: the tick goes back by 1.
3. Send the wish `add the keys of the runner`. Click the stage, press Ctrl+P, and hold the right arrow key. Result: the status is `Running`, and the runner moves. The stage keeps the focus.
4. Click the wish box. Press Ctrl+P. Result: the status is `Paused`, and the focus stays in the wish box. Press F10. Result: the tick does not change.
5. Click a free place outside the wish box. Press Ctrl+Shift+P. Result: the status is `Stopped`.
6. Hold the pointer on each button of the run bar. Result: the tooltip names its key, for example `Step back (Ctrl+F10)`.

Stop the server with Ctrl+C.

### The keys as a program

7. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=run-keys
   ```

   Result: `2 passed`.

## Make and change a component type

The component type panel makes, changes, and removes component types and their fields. Each step has its result. The automated test is `nodejs/wishem/workbench-app/tests/type-edit.guide.spec.ts`.

1. Make a copy of the sample product, and start the workbench:

   ```bash
   D=$(mktemp -d) && cp -r nodejs/wishem/sample-product/{model,scripts,views} "$D"/
   pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views"
   ```

   Open the page address that the command prints.

2. Press `New component type`, type `Player`, press `Create`. Result: the panel of `Player` shows `No fields` and `No entity`. `ls "$D/model/definitions"` shows a fifth file, and it holds `"label": "Player"`.
3. Press `Add field`, type `x`, select `number`, press `Add`. Add `title` of the type `string`. Result: the rows `x · number` and `title · string`; the definition file holds both fields.
4. Add `target` of the type `reference`, and `sprite` of the type `asset` with the asset type `Image`. Result: two more rows.
5. Add two entities with a `Player` component and the values `x` 10 and 20. Run this command (when the issue #713 is merged, use `Create entity` and `Add component`):

   ```bash
   node -e "const fs=require('fs'),p=process.argv[1],t=fs.readdirSync(p+'/definitions').map(f=>JSON.parse(fs.readFileSync(p+'/definitions/'+f,'utf8'))).find(d=>d.label==='Player'),x=t.fields.find(f=>f.label==='x').id,s=JSON.parse(fs.readFileSync(p+'/state.json','utf8'));for(const n of [1,2])s.entities.push({id:'e_0000000'+n+'-0000-4000-8000-000000000000',enabled:true,components:[{id:'c_0000000'+n+'-0000-4000-8000-000000000000',type:t.id,enabled:true,fields:{[x]:n*10}}]});fs.writeFileSync(p+'/state.json',JSON.stringify(s,null,2))" "$D/model"
   ```

   Result: the entity list has two `Player` entities. Select one: the inspector shows `x` (10), `title`, `target` (a select of the entities), and `sprite` (a select of the image assets only).

6. Press `Player` in the inspector, then press `Remove field x`. Result: the check says `2 entities have a value for x. The values are removed with the field.` Press `Remove`. Result: no row `x` in the panel or in the inspector; the definition file and `state.json` have no `x`.
7. Press `Rename`, type `Hero`, press Enter. Result: the heading, the entity list, and the inspector show `Hero`. The file name of the definition does not change.
8. Press `Remove component type`. Result: `Hero cannot be removed. 2 entities have a Hero component. Remove these components first.` The definition file stays.
9. Press Run. Open the panel of `Color`. Press `Remove field color`, then `Remove` of the check. Result: the run state stays `Running`; the entity of `Color` shows the badge `Script waits`; the page stays usable (`Back to the product panel` responds).
10. While the product runs, make the type `Enemy`, add the field `speed` of the type `number`, then press `Remove component type` and `Remove`. Result: the run state stays `Running`; the panel closes, the focus is on `New component type`, and the definition file of `Enemy` is gone.
11. Make a type with the label `Color2`, then rename it to `Sprite`. Result: `A component type has the label Sprite.` and no change of the file.

Stop the server with Ctrl+C.

### The same steps as a program

12. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=type-edit
    ```

    Result: `10 passed`.

## The list of the component types

The section `Component types` of the product panel shows one row for each component type of the model, and the group `No component type` for the script and view files that name no type. Each step has its result. The automated test is `nodejs/wishem/workbench-app/tests/type-list.guide.spec.ts`.

1. Make copies of the fixture and of the workbench model and its scripts, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/type-list
   cp -r "$F/model" "$D/model" && cp -r "$F/scripts" "$D/scripts"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --no-view-types --hub-port 0
   ```

   Open the page address that the command prints. Result: the section `Component types` shows the count `2` and the rows `Image` and `Position`, each with `0 entities` and no badge. The group `No component type` shows `Coin.ts` with the badge `Script`.

2. Click the row `Image`. Result: the component type panel of `Image` shows `No entity`. Press `Back to the product panel`. Result: the focus is on the row `Image`.
3. Press Shift+Tab. Result: the focus is on the box `Filter component types`. Press Shift+Tab. Result: the focus is on `New component type`. Press Tab two times, then ArrowDown. Result: the focus is on the row `Position`. Press Enter. Result: the panel of `Position` shows. Press `Back to the product panel`. Result: the focus is on the row `Position`. Press Home, then Enter. Result: the panel of `Image` shows. Press `Back to the product panel`.
4. Run `cp "$F/coin.json" "$D/model/definitions/"`. Result: in 5 seconds or less, with no reload, the row `Coin` shows first with the badge `Script`, the count shows `3`, and the group `No component type` is gone.
5. Select `Workbench (tools)` in the select `Model`. Result: the list shows the types of the workbench, and the row `AppBar` has the badge `Script`.

Stop the workbench with Ctrl+C.

### The list as a program

6. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=type-list
   ```

   Result: `1 passed`.

## Change the code of a component type

The tab `Code` of the component type panel is an editor. It changes the script and the view files of a type. The automated test is `nodejs/wishem/workbench-app/tests/code-edit.guide.spec.ts`.

1. Make a copy of the sample product, and start the workbench. `--hub-port` and `--port` are examples. Use free ports.

   ```bash
   D=$(mktemp -d) && cp -r nodejs/wishem/sample-product/{model,scripts,views} "$D"/
   pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" --hub-port 4797 --port 4798
   ```

   Open the page address that the command prints. Select the entity `Counter, Color`, press `Counter`, and select the tab `Code`. Result: the editor shows `scripts/Count.ts` with line numbers. In a window of 1440 by 900 pixels, the editor shows at least 15 lines and is in the window.

2. Change the `1` in `count + 1` to `2`. Result: the badge `Not saved` shows. Press Ctrl+S. Result: the status line is `Saved.`, the badge goes, and `grep "count + 2" "$D/scripts/Count.ts"` finds the line. Press `Run`, then `Pause`, then `Step` two times. Result: the count of the stage grows by 2 at each step.
3. In `File`, select `views/Count.tsx`. Change `Count {count}` to `Total {count}`, and press `Save`. Result: `Saved.`, and the stage shows `Total` with the count.
4. In `File`, select `scripts/Count.ts`. Change line 2 (an empty line) to `const n: number = 'a'`, and press Ctrl+S. Result: the status line is `Saved. The check found 1 problem.`, line 2 has a mark, and the list `Problems of the last save` has `Line 2, column 7: TS2322 Type 'string' is not assignable to type 'number'.`. The file holds the text.
5. Remove the `}` of the last line of the file, and press Ctrl+S. Result: the file holds the text, and a line has a mark. Press `Back to the product panel`. Result: the panel closes, and the page responds. Open the tab `Code` of `Counter` again.
6. Type one character, and press `Back to the product panel`. Result: the check `Leave with text that is not saved?` names `scripts/Count.ts`, and the focus is on `Cancel`. Press `Cancel`. Result: the panel and `Not saved` stay. Press `Back to the product panel` and then `Leave`. Result: the panel closes.
7. Open the tab `Code` again, and type one character. In a second shell, run this command (it adds a line to the file):

   ```bash
   echo '// outside' >> "$D/scripts/Count.ts"
   ```

   Result: the message `scripts/Count.ts changed outside the editor.` shows with `Keep my text` and `Load the file`. Press `Load the file`. Result: the editor shows `// outside`, and `Not saved` goes. Type one character, run the command again, and press `Keep my text`. Press Ctrl+S. Result: the file holds the text of the editor.

8. Send a wish that changes `Count.ts` (this needs the Claude command), and then press `Undo last wish`. Result: the editor shows the text from before the wish.
9. With the keyboard only, press Tab until the focus is in the editor, type, press Ctrl+S, press Esc, and press Tab. Result: the file is saved, and the focus is on `Save`.

Stop the server with Ctrl+C.

### The same steps as a program

10. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=code-edit
    ```

    Result: `9 passed`. The test does the steps 1 to 9. It has no wish of the Claude command: the server `--code-edit` runs a scripted adapter. It also checks that the tab `Code` has no violation of axe.

## Import a JPEG file and a WebP file

The fixtures are in `nodejs/wishem/workbench-app/tests/fixtures/image-types/`.

### Step 1: a JPEG and a WebP file in a new project

1. Run `wishem new` in an empty folder, and start `wishem workbench` in it (see "What you need").
2. Open the page. Drop `gold.jpg` and `gold.webp` on the page.
3. Result: two results `Imported`. The assets section shows two assets with a gold thumbnail. `product/model/assets/` holds `gold.jpg` and `gold.webp`.
4. Copy `gold-2.jpg` (bytes that no earlier step imported) to `/tmp/x.png` and drop `/tmp/x.png`. Result: `Imported`, and the folder holds `assets/x.jpg`.
5. Drop a GIF file (`printf 'GIF89a\001\000\001\000\000\000\000;' > /tmp/ring.gif`). Result: `The product imports only image/png, image/jpeg, and image/webp files.`

### Step 2: a product that accepts only PNG

1. Run `wishem new` in a second empty folder. Before you import a file, change `"accept": ["image/*"]` of the type `Image` to `["image/png"]` and save. Start `wishem workbench` in the folder and open the page.
2. Drop `gold.jpg`. Result: `The product imports only image/png files.`, and `product/model/assets/` and `.wishem/blobs/` have no new file.

### Step 3: the stage and a build

1. Copy `nodejs/wishem/sample-product` to a temporary folder. Add the entity of `nodejs/wishem/workbench-app/tests/fixtures/type-panel/entity.json` (a `Sprite` component with no value) to `entities` of `model/state.json` in the copy, because the sample product has no entity with a `Sprite` component. Start the workbench on the copy.
2. Drop `gold.jpg`. Select the new asset in the field `image` of the `Sprite` component of the new entity in the inspector. Press `Run`. Result: the stage draws a gold square.
3. Build the copy with `wishem build`, run the build, and open its page. Result: the page draws the gold square, and `curl -sI <url of the bytes>` gives `Content-Type: image/jpeg`.

## Rename, replace, and remove an asset

Each step uses the repository root and Node.js 26. The fixtures are in `nodejs/wishem/workbench-app/tests/fixtures/import/drop/`.

1. Copy the sample product to `D=$(mktemp -d)`. Add the entity of `nodejs/wishem/workbench-app/tests/fixtures/type-panel/entity.json` two times to `entities` of `model/state.json` in the copy, with two new entity IDs and component IDs. Start the workbench on the copy (as in "Import a JPEG file and a WebP file", step 3).
2. Drop `hero.png`. Select the new asset in the field `image` of the `Sprite` component of each of the two entities. Result: the row of the asset shows `hero` and `2 uses`.
3. Focus the row `hero` and press F2. Type `Hero` and press Enter. Result: the row shows `Hero`, and the closed select `image` of each entity shows `Hero` and the short ID.
4. Press `Run`. Select the asset `Hero`, press `Replace image`, and select `Gold Ring.png` (a second PNG). Result: the header shows the new picture, and the stage draws the new picture for each of the two entities.
5. Press `Pause`. Focus the row `Hero` and press Delete. Result: the check shows `Remove the asset Hero · <short ID>?`, `It clears 2 uses.`, and two lines. Press `Remove`. Result: the row is gone, and the field `image` of each entity has no value.
6. Press `Undo: remove Hero`. Result: the row `Hero` is back with `2 uses`, and each field `image` names it again.
7. Open the row menu of `Hero` with a right click. Result: the items `Rename`, `Replace image`, and `Remove`. Choose `Rename`. Result: the name form opens. Press Escape.
8. Wish path: run `node nodejs/wishem/workbench-app/scripts/call-tools.ts` with a `setAssetName` call on a copy of the sample product (the form of the test guide of #2049). Result: the line of `setAssetName` is `ok`, and `query` gives the name.

### The same steps as a program

9. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=asset-actions
   ```

   Result: `1 passed`. The test runs the steps 2 to 7. The step 8 is in `nodejs/wishem/agent/src/tools/assets.test.ts`.

## The layout of the page

The page keeps the height of the dock, the fold of the dock, the width of the left column, the state of `Larger stage`, and the folds of `Packages` and `Settings` in the browser, under the key `wishem.workbench.layout`. Each result below names the test of the project `stage-fit` that does the same step. All of them passed in the run on the branch (`33 passed`).

Start the e2e server on a free port, and open it in a window of 1440 by 900 pixels.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --stage-fit --port 4798
```

8. Type `abc` in the prompt box. Press `Fold dock`. Result: the test `step 2: the dock folds, keeps its height, and has handles for the keyboard` of `tests/layout.guide.spec.ts` passed. Expected: the dock is one line with `Wishes` and `Problems`, the button is `Open dock`, no panel of the dock shows, and the main area is higher.
9. Click the tab `Wishes`. Result: the test `step 2: the dock folds, keeps its height, and has handles for the keyboard` of `tests/layout.guide.spec.ts` passed. Expected: the dock is open, `Wishes` is selected, and the prompt box holds `abc`.
10. Drag `Dock height` up by 100 pixels. Then drag it up by 2000 pixels. Then drag it down by 2000 pixels. Then double click it. Result: the test `step 2: the dock folds, keeps its height, and has handles for the keyboard` of `tests/layout.guide.spec.ts` passed. Expected: the dock is 100 pixels higher, then 630 pixels high, then 256 pixels high with the full prompt box in view, then back to its first height.
11. Focus `Dock height` with Tab, and press ArrowUp. Result: the test `step 2: the dock folds, keeps its height, and has handles for the keyboard` of `tests/layout.guide.spec.ts` passed. Expected: `aria-valuenow` grows by 16, and `aria-valuetext` is `<n> pixels`. Tab from the tab list reaches `Fold dock`.
12. Set `Dock height` to 300 (drag), set `Panel width` to 500 (drag), fold `Packages`, fold `Settings`, press `Larger stage`, and fold the dock. Reload the page. Result: the test `step 2: the layout survives a reload` of `tests/layout.guide.spec.ts` passed. Expected: the dock is folded, `Larger stage` is pressed, the dock is 300 pixels high after `Open dock`, and after a second press of `Larger stage` the left column is 500 pixels wide and `Packages` and `Settings` are folded.
13. Open the page in a window of 1920 by 1080 pixels with a product view of 1280 by 720 pixels. Drag `Panel width` to the left by 400 pixels. Result: the test `step 3: the panel width and the larger stage` of `tests/layout.guide.spec.ts` passed. Expected: the run area is 400 pixels wider, and the stage factor grows.
14. Press End on `Panel width`, then Home. Result: the test `step 3: the panel width and the larger stage` of `tests/layout.guide.spec.ts` passed. Expected: the left column is the width of `main` less 360 pixels, then 320 pixels.
15. From the last control of the left column, press Tab. Press ArrowRight. Press Tab. Result: the test `step 3: the panel width and the larger stage` of `tests/layout.guide.spec.ts` passed. Expected: the focus is on `Panel width`, `aria-valuenow` grows by 16, and the focus goes to `Larger stage`.
16. Select an entity. Press `Larger stage`. Fold the dock. Result: the test `step 3: the panel width and the larger stage` of `tests/layout.guide.spec.ts` passed. Expected: the left column is hidden, `aria-pressed` is true, the run area is as wide as `main`, and the stage shows the view at the factor 1 and does not scroll.
17. Press `Larger stage` again. Result: the test `step 3: the panel width and the larger stage` of `tests/layout.guide.spec.ts` passed. Expected: the left column shows with the same entity selected.
18. Set the window to 1024 by 700 pixels. Result: the test `step 4: the entity list and the inspector have room at 1024 by 700 with the dock folded` of `tests/layout.guide.spec.ts` passed. Expected: one column, no `Panel width`, no `Larger stage`, and the product panel shows.
19. At 1024 by 700 pixels with the dock folded and an entity selected, scroll the main area to the entity list. Result: the test `step 4: the entity list and the inspector have room at 1024 by 700 with the dock folded` of `tests/layout.guide.spec.ts` passed. Expected: the entity list and the inspector take at least 400 pixels of the viewport together.

Stop the server with Ctrl+C.

### The page at the sizes of the review

20. At 1024 by 700, 1440 by 900, and 1920 by 1080 pixels, with the dock open and folded, in light and dark mode, compare the page with the baselines `layout-<width>x<height>-<open|folded>-<light|dark>.png`, and run the axe check. Result: the 12 tests `step 4: the page at <width> by <height> with the dock <open|folded> in <light|dark> mode` of `tests/layout.guide.spec.ts` passed. A local run compares no screenshot; the run of CI compares the 12 baselines in `tests/__screenshots__`.

### The layout as a program

21. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-fit
    ```

    Result: `33 passed` in 5 runs (3 plain, 2 under load).

## The stage takes the keys with no input map

Start the e2e server on a free port. The server makes its own folders and removes them when it stops. The product has no input map. Its view has the buttons `Move` and `Jump`.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --stage-keys --port 4799
```

Open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port.

1. Press Run. Click a free place of the stage, inside the border and outside the picture. Press the right arrow key. Result: the button `Move` has the focus, the text shows `move 1,0`, and the stage shows the focus look. The text `x` grows while the key is held.
2. Click the button `Jump`. Click the wish box. Result: the focus look leaves the stage. Click a free place of the stage. Result: the button `Jump` has the focus again, and not the button `Move`.
3. Click the button `Move`. Result: the game gets the event of the click, and the text shows `swings 1`.
4. Press Tab from the run bar until the button `Move` has the focus. Press Tab. Result: the button `Jump` has the focus. Press Tab again. Result: the focus leaves the stage.
5. Find the folder of the views: the route `/__wish-requests` of the server gives it in `folders.views`. Write `nodejs/wishem/workbench-app/tests/fixtures/stage-keys/RunnerB.tsx` over `Runner.tsx` of that folder. Result: the stage shows the text only, and no note. Click the stage. Result: the stage frame has the focus, and the note `No part of the game takes the keys. An input map gives the keys to the game.` shows below the picture. Write `RunnerA.tsx` of the same folder back over `Runner.tsx`.
6. Run the sample product of the e2e server `--input-map` after its step with an input map. Result: the behavior of #1572 stays. 18 ticks of 50 ms with the right arrow key held give `x 63.0`, the value that `tests/input-map.guide.spec.ts` asserts.

Stop the server with Ctrl+C.

### The stage keys as a program

7. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-keys
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=input-map
   ```

   Result: `7 passed` and `3 passed`.

## The filters of the entity list and the asset list

The product panel has a box `Filter entities` above the entity list and a box `Filter assets` above the asset list. A row shows when its name, its ID, a label of its component types, or (for an asset) the file name of one of its paths holds the text. Upper case and lower case are equal.

1. Make copies of the fixture and of the workbench model, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/list-filter/model
   cp -r "$F" "$D/product"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/product" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Open `http://127.0.0.1:4797/`. Type `coin` in `Filter entities`. Result: the list shows 3 rows (`Coin pouch`, `Gold coin`, and `Treasure`, which has a component of the type `Coin`), and the count shows `3 of 30`.

2. Press `Clear filter`. Result: the list shows 30 rows, the count shows `30`, the button goes, and the focus is in the box.

3. Type `iron-gate.png` in `Filter assets`. Result: the list shows the asset `iron-gate`, and the count shows `1 of 3`.

4. Type `zzz` in `Filter assets`. Result: the list shows `No asset matches the filter.`, and no row.

5. Clear both boxes. Select the entity `Oak 1`. Type `coin` in `Filter entities`. Result: the row `Oak 1` goes, and the inspector still shows `Oak 1`.

6. Put the focus on the field `Name` of the inspector, and press Ctrl+F. Result: the focus is in `Filter entities`, and the page does not open the find bar of the browser.

Stop the workbench with Ctrl+C.

### The filters as a program

7. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=list-filter
   ```

   Result: `1 passed`.

## The filter of the list of the component types

The section `Component types` of the product panel has a box `Filter component types` below `New component type`. A row of a type shows when the label of the type holds the text. Upper case and lower case are equal.

1. Start the workbench on copies of the fixture and of the workbench model, as step 1 of "The filters of the entity list and the asset list". Type `co` in `Filter component types`. Result: the list shows only the row `Coin`, and the count shows `1 of 3`.

2. Press `Clear filter`. Result: the list shows the rows `Coin`, `Image`, and `Item`, the count shows `3`, and the focus is in the box.

3. Type `zzz`. Result: the section shows `No component type matches the filter.`, and no row of a type.

4. Press Escape. Result: the box is empty, and the list shows the 3 rows.

5. Type `co`. Open the row `Coin`. Press `Back to the product panel`. Result: the box has the text `co`, and the list shows only `Coin`.

Stop the workbench with Ctrl+C.

### The filter as a program

6. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=list-filter
   ```

   Result: `2 passed` (on main: `1 passed`).

## The live values of the inspector

Start the e2e server on a free port. The server mounts a copy of the sample product and removes it when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --run --port 4799
```

Open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port.

1. Select `Counter, Color`.
2. Press `Run`. Result: the panel shows `Running: the inspector shows live values.`. In one second the row `count` shows a count that goes up, and the text `Saved value: 0`.
3. Press `Pause`. Result: the mark says `Paused`. Press `Step`. Result: the count goes up by 1. Press `Step back`. Result: the count goes down by 1.
4. Set `color` to `#ff0000` and press Enter. Result: the stage shows the new color, and `state.json` holds `#ff0000`.
5. While the product is paused, press `Keep live value of count`. Result: `state.json` holds the live count, and the text `Saved value` goes away.
6. Press `Stop`. Result: the mark goes away. The row `count` shows the saved count, and `color` shows `#ff0000`.
7. With a screen reader, focus the control of `count` during a run. Result: it reads `Live value` and `Saved value: <n>`.

Stop the server with Ctrl+C.

### The live values as a program

8. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=live-values
   ```

   Result: not run: UI run. The project has 3 tests.

## The run-only assets

Product: a copy of `nodejs/wishem/workbench-app/tests/fixtures/run-asset/product`. It has the definitions `Ring`, `Glow` (no fields), and `Maker`. It has one asset `Ring` and one entity with a `Maker` component. The script `Maker` has the task `make`, which adds one asset with a `Glow` component. The view `Maker.tsx` has the button `Make`.

1. Make the copies and start the workbench:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/run-asset/product
   cp -r "$F/model" "$D/model"
   cp -r "$F/scripts" "$D/scripts"
   cp -r "$F/views" "$D/views"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   node nodejs/wishem/workbench-app/scripts/start.ts --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Open `http://127.0.0.1:4797/`. Select the model `Game`. Result: the assets section shows `Ring`, and the header shows `1`. No badge `Added in run` shows.

2. Press `Run`, then `Make` on the stage. Result: the item `Glow` with the badge `Added in run` shows after `Ring`. The header shows `2`. The run mark has the second paragraph `An asset with the badge Added in run is in the running game only. Stop removes it.`

3. Click the item `Glow`, then press Enter and Space on it. Result: the item gets the focus. The selection and the inspector do not change.

4. Press `Pause`. Result: the mark says `Paused`. The item `Glow` and its badge stay.

5. Press `Stop`. Result: the item `Glow` and the second paragraph go away. The header shows `1`. `state.json` of the copy (`$D/model/state.json`) holds the one asset `Ring` only.

6. Press `Run` again, with no `Make`. Result: no item `Glow` and no second paragraph. Press `Make`. Result: one new item `Glow` with the badge, and the header shows `2`.

Stop the workbench with Ctrl+C.

### The run-only assets as a program

7. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=run-assets
   ```

   Result: `1 passed`.

## Give an entity a name

An entity gets a name from the field `Name` of its `Name` component. Steps 3 to 6 use the rename of a row in the entity list (F2 or a double click). The numbers of the steps are the numbers of the test guide of the change 1665-entity-name-rename. The automated tests are `nodejs/wishem/command/src/cli.entity-name.guide.test.ts` (steps 1 and 2), `nodejs/wishem/workbench-app/tests/structure.guide.spec.ts` (steps 3, 4, and 6), `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx` (step 5), and `nodejs/wishem/agent/src/tools/query.test.ts` (step 8). Step 7 is by hand.

1. Copy the sample product and add two entities with one `Counter` component each (the command of the section "Make and change a component type", step 5, with `label==='Counter'` and `label==='count'` in place of `Player` and `x`, and the values 1 and 2). Start the workbench. Result: the entity list shows `Counter, Color`, `Counter`, and `Counter 2`.
2. Stop the workbench. Result: `state.json` has no `Name` component. The older model loaded with no problem.
3. Start the workbench again. Select `Counter`, press F2, type `Gold coin`, and press Enter. Result: the list shows `Gold coin`, and the other added entity now shows `Counter`. `state.json` holds a `Name` component with `Gold coin` in the entity. `definitions/` holds a type with the label `Name`.
4. Double-click `Counter`, type `Silver coin`, and press Escape. Result: the list still shows `Counter`. `state.json` did not change.
5. Select the entity `Counter, Color`. Add a `reference` field to a type, and open its select. Result: the options show `Counter, Color · <short ID>`, `Gold coin · <short ID>`, and `Counter · <short ID>`.
6. Press F2 on `Gold coin`, clear the text, and press Enter. Result: the list shows `Counter, Name` for it (the `Name` component stays, with no value, and keeps its type label), and the other unnamed entity shows `Counter`.
7. Wish (needs the agent): type `Give the second Counter the name Bronze coin`. Result: the list shows `Bronze coin`.
8. The same with the agent tool: `query` gives `name: "Bronze coin"` for that entity.

## A row goes to its thing

A row of the tab `Problems` goes to its thing. A click, or Enter or Space on a row that has the focus, selects the row and shows its place on the page. A line below the table says where. The entity list and the tab `Code` of a component type show a badge for the problems of their thing.

Start the e2e server on a free port. The server mounts a copy of the sample product, adds the component type `Unused` (no entity has it) and the entity `Color` with the ID `e_1a2b3c4d`, and sets nine rows of problems. It removes its folders when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --problem-selection --port 4799
```

Result: the terminal shows `wishem: product: 5 component types, 2 entities` and `wishem: workbench at http://127.0.0.1:4799/`.

Open `http://127.0.0.1:4799/`, and select the tab `Problems` of the dock. Port 4799 is an example. Use a free port. Result: the tab shows `5 ERRORS` and `4 WARNINGS`, and the table has nine rows.

1. Read the entity list. Result: the item `Counter, Color` shows the badge `ERROR` and no badge `WARNING`, and its accessible name holds `Error`. The item `Color` shows `ERROR` too. Select `Counter, Color`, press the name `Counter` in the inspector, and read the tabs. Result: the tab `Code` shows the badge `ERROR` after its label. Press `Back to the product panel`.

2. Click the row `The entity has a fault.` Result: the entity list has `Counter, Color` as the current item, the select `Model` shows `Game`, and the inspector shows the two components. The line below the table says `Shown in the product panel: Entity e_99969ed3`. No field has a mark.

3. Click the row `The field Count is odd.` Result: the row of the field `count` of `Counter` is in view and has a mark. Click the row `The field Color is odd.` Result: only the row of the field `color` of `Color` has the mark. The mark of `count` is gone.

4. Click the row `The handler of Count failed.` (the file `Count.ts`, the line 3). Result: the panel of the component type `Counter` shows the tab `Code` with `scripts/Count.ts`. Line 3, `export default {`, is marked and in view. The line below the table says `Shown in the component type: Entity e_99969ed3 · Counter`.

5. Click the row `The view of Count has a fault.` (the file `Count.tsx`, the line 2, no thing). Result: the select `File` shows `views/Count.tsx`, and line 2 is marked.

6. Click the row `The type Unused has no use.` Result: the panel of the component type `Unused` opens and shows `No entity`.

7. Click the row `The state has a fault with no thing.` (the file `state.json`, the line 3). Result: the line below the table says `This problem has no place on the page.`, and the panel of `Unused` stays. Press `Copy location`. Result: the line says `This problem has no place on the page. Copied state.json:3.`, and the clipboard holds `state.json:3`. No text of the panel holds a folder of the computer.

8. Press `Back to the product panel`. Remove the entity `e_1a2b3c4d` through the link of the server (the line `wishem: link at ws://…/link` of the terminal): send the input `product/remove-entity` with the payload `{ "entity": "e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d" }`. Result: the item `Color` leaves the entity list. Click the row `The removed entity has a fault.` Result: the line below the table says `Entity e_1a2b3c4d is not on the page now.`, and the page shows no error box.

9. Use the keyboard only. Press Tab until a row has the focus. The Tab passes the filter bar and the 5 sort buttons of the header first. Result: the row that you clicked last (`The removed entity has a fault.`) has the focus and is selected. Press Home, then press Down until the row `The field Count is odd.` has the focus, and press Enter. Result: the same result as step 3 for the field `count`, the row stays selected, and the focus stays on the row. Press Tab. Result: the focus is on `Copy location`. Press Tab again. Result: the focus leaves the panel.

10. Set the rows to none. The path `/__problem-selection-clear` of the server does it:

    ```bash
    curl -s http://127.0.0.1:4799/__problem-selection-clear
    ```

    Result: the answer is `{}`, the table is empty, and the line below the table leaves. The badges of the entity list and of the tab `Code` leave.

Stop the server with Ctrl+C.

### The go-to as a program

11. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=problem-selection
    ```

    Result: `1 passed`. The test does steps 1 to 10, with the keys of step 9 and a read of the clipboard in step 7.

## Filters and sort of the problems panel

The tab `Problems` has a filter bar above the table: the buttons `Errors`, `Warnings`, and `Messages` (each shows the number of its problems), the box `Filter problems`, and the button `Selected entity only`. A click on a column header sorts the table. The counts of the tab and of the buttons count each problem, also while a filter hides rows.

Start the e2e server on a free port. The server mounts a copy of the sample product, adds the entity `e_5f0c2b9a` with no component, and sets six rows of problems (`tests/fixtures/problem-filters/problems.json`). It removes its folders when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --problem-filters --port 4799
```

Result: the terminal shows `wishem: product: 4 component types, 2 entities` and `wishem: workbench at http://127.0.0.1:4799/`.

Open `http://127.0.0.1:4799/`, and select the tab `Problems` of the dock. Port 4799 is an example. Use a free port. The six rows, in the order of the load, are: the errors `Count failed in tick: no coin left` (`Count.ts`, line 3) and `the text is not valid JSON` (`state.json`, 3:12), the warnings `the value is not used` (`CoinDrop.ts`), `Two component types have the label Color` (`definitions/coin.json`, 2:5), and `The entity has no component.` (`state.json`, line 9), and the message `The last correct model stays.`

1. Read the bar and the tab. Result: the buttons are `Errors 2`, `Warnings 3`, and `Messages 1`, each pressed. The table has 6 rows and no line `shown`. The tab shows `2 errors` and `3 warnings`.

2. Press `Warnings` and `Messages`. Result: the table has the two errors only, and the line `2 of 6 shown.` shows above it. The tab still shows `2 errors` and `3 warnings`.

3. Click the header `File`, type `coin` in `Filter problems`, select the entity `e_5f0c2b9a`, and press `Selected entity only`. Result: the sort of `File` is `ascending`, and the panel shows `No problem matches the filters.` Press `Clear filters`. Result: the table has 6 rows, each severity button is pressed, the box is empty, `Selected entity only` is not pressed, the header `File` still has the sort `ascending`, the line `shown` leaves, and the focus is in the box `Filter problems`. Click the header `Severity`. Result: its sort is `ascending`.

4. Type `COIN` in `Filter problems`. Result: the table has three rows: `Count failed in tick: no coin left` (the message), `Two component types have the label Color` (the file `definitions/coin.json`), and `the value is not used` (the label of the thing, `Script CoinDrop · Counter`).

5. Clear the box. Select the entity `Counter, Color` in the entity list, and press `Selected entity only`. Result: the table has the three rows of step 4. Select the entity `e_5f0c2b9a`. Result: the table has the one row `The entity has no component.`

6. Type `zzz`. Result: the panel shows `No problem matches the filters.` and the button `Clear filters`. It shows no text `No problems.` and no table. Press `Clear filters`. Result: the table has 6 rows, and `Selected entity only` is not pressed.

7. Click the header `File`. Result: the header has the sort `ascending`, and the first file is `CoinDrop.ts`. Click the header again. Result: the sort is `descending`, the first file is `state.json`, and the last row is `The last correct model stays.` (a row with no file is last in both orders).

8. Use the keyboard only. Press Tab until `Errors` has the focus, and press Space. Result: `Errors` is not pressed, and the errors leave the table. Press Tab until the box has the focus, and type `json`. Result: the table has the rows `Two component types have the label Color` and `The entity has no component.` Press Tab until the header button `Message` has the focus, and press Enter. Result: the header `Message` has the sort `ascending`, and the first message is `The entity has no component.`

9. Press `Messages`, and press `Selected entity only` with the entity `e_5f0c2b9a` selected. Result: the table has the one row `The entity has no component.` Select the tab `Wishes`, then the tab `Problems`. Result: the buttons `Errors` and `Messages` are not pressed, `Selected entity only` is pressed, the box holds `json`, the sort is by `Message`, and the one row stays. Reload the page and select the tab `Problems`. Result: each button is pressed, `Selected entity only` is not pressed, the box is empty, the header `Severity` has the sort `ascending`, and the table has 6 rows.

Stop the server with Ctrl+C.

### The filters as a program

10. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui --project=problem-filters
    ```

    Result: `1 passed`. The test does steps 1 to 9.

## Duplicate an entity, the menu, and the keys

Each row of the entity list has a menu with `Duplicate`, `Remove`, and `Add component`. The keys of the list act when the focus is on a row.

Start the e2e server on a free port. The server mounts a copy of the sample product and removes it when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --run --port 4799
```

Open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port. The list shows one entity, `Counter, Color`.

1. Right-click the row `Counter, Color`. Result: the menu `Actions of Counter, Color <short ID>` shows `Duplicate`, `Remove`, and `Add component`. Press Escape. Result: the menu closes, and the focus is on the row.
2. Right-click the row again and choose `Duplicate`. Result: the list shows a second row `Counter, Color`, the copy is selected, the focus is on its row, and `state.json` holds the copy with a new entity ID, new component IDs, and the same values.
3. Set the field `count` of the copy to 7 and press Enter. Result: `state.json` holds 7 for the copy and 0 for the original.
4. Make a component type `Link` with a field `to` of the type `component`. Right-click the row of the original, choose `Add component`, and choose `Link`. Result: the focus is on the select `Component type`. Press `Add component`, and set `to` to the `Counter` component of the entity. Right-click the row of the original and choose `Duplicate`. Result: in `state.json`, the field `to` of the copy names the `Counter` component of the copy, and the field `to` of the original names its own `Counter` component.
5. Click the row of the original. Press ArrowDown, ArrowUp, End, and Home. Result: the selection and the focus move to the next row, the previous row, the last row, and the first row. Press Ctrl+D. Result: a copy is selected, and the web browser adds no bookmark. Press Delete. Result: the check of the removal opens (the copy holds values), and the focus is on `Cancel`. Press Escape. Result: the check closes, and the focus is on the row. Press Delete and then choose `Remove` in the check. Result: the copy is removed, and the entity at the same place is selected, with the focus on its row. Press `Create entity`, click the new row `No components`, and press Delete. Result: the entity is removed at once with no check, and the previous row is selected.
6. Click the row of the original. In the text box `color`, press Home and then Delete. Result: the text box loses its first character, the focus stays in it, and the list keeps each entity. Write the old value back and press Enter.
7. Press `Run` and wait until the mark says `Running` and the stage shows a view for each entity that has a `Counter`. Click the row of the original and press Ctrl+D. Result: the stage shows one more view, and the mark still says `Running`. Press `Stop`.
8. Note the number n of the entities. Click the row of the original, set `count` to 5, and press Enter. Result: `state.json` holds 5. Press Ctrl+D on the row of the original. Result: the list shows n+1 entities. Rewind the workbench one input. Result: the list shows n entities, `state.json` holds no entity with the ID of the copy, and the original keeps `count` 5. The state after the rewind (no copy, `count` 5) differs from the state before it (a copy) and from the state of a rewind of two inputs (`count` 0). Then click the first row and press Delete, and choose `Remove` in the check, until no entity is left. Result: after each removal the entity at the same place is selected with the focus on its row. After the last removal the list shows `No entities yet.`, and the focus is on `Create entity`.

Stop the server with Ctrl+C.

### The same steps as a program

9. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=duplicate
   ```

   Result: `1 passed`. The test "steps 1 to 8: duplicate, the menu, the keys, a run, and a rewind" is in `tests/duplicate.guide.spec.ts`. In a `finally`, it rewinds the hub, stops `play`, and writes the original `state.json` again.

## Select an entity on the stage

These are the results after change 1670. No run on `main` is possible.

Start the server with the command below and open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port. The product has the entity Player (the views `Player` and `Badge`) and the entity Coin (at 200, 120).

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --stage-select --port 4799
```

1. Press Run. Hold Alt and click the coin. Result: the entity list marks `Coin, Position` (`aria-current`), the inspector shows the coin, and the stage shows one ring around the coin.
2. Click the wish box. Hold Alt and click the button `Jump`. Result: the entity list marks `Player, Badge`, the text stays `Jumps 0`, and the wish box keeps the focus. Click `Jump` with no key. Result: `Jumps 1`, and `Player, Badge` stays marked.
3. Result of step 2: the stage shows two rings, one around the view `Player` and one around the view `Badge`, and no ring around the coin.
4. Select `Coin, Position` in the entity list. Result: one ring around the coin. In the inspector, set `x` of `Position` to 260. Result: the coin and its ring move to the right.
5. Press `Selection outline`. Result: the button is not pressed, and the stage shows no ring. The coin is at the same place, and the picture has the same size. Hold Alt and click the player. Result: the entity list marks `Player, Badge`, and no ring shows. Press Stop, and reload the page. Result: `Selection outline` is not pressed. Press Run. Hold Alt and click the coin. Result: the entity list marks `Coin, Position`, and no ring shows. Press `Selection outline`. Result: the button is pressed, and one ring shows around the coin. Press Stop.
6. Press Run, then Pause. Hold Alt and click the coin. Result: the coin is selected. Click `Jump` with no key. Result: `Jumps 1` (the run began after step 5, so the count starts at 0), and the selection does not change.
7. Select the tab `Packages`. Hold Alt and click the coin. Result: the tab `Game` shows, with the coin in the inspector. Hold Alt and click a free place of the stage. Result: the coin stays selected.

Stop the server with Ctrl+C.

### The selection as a program

8. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-select
   ```

   Result: `5 passed`. Each test starts its own run, so the count of `Jump` starts at 0 in each test.

## A script that cannot be loaded

A file of the product scripts with a fault does not stop the workbench. The tab `Problems` shows one row for the file, with the product stopped and with the product running. The terminal shows the problem as before.

1. Make copies of the sample product, put a syntax error in `Count.ts`, and start the workbench on them:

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

2. Open that address and select `Problems`, before a click on Run. Result: one row `Error`, the message `the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected`, the file `Count.ts`, and the thing `Script Count · Counter`. The tab shows `1 error`. No text holds `$D`. Branch result: the row has these fields (program, and the browser test, step 1).

3. Press Run. Result: the run tool shows `Failed` and the message `Count.ts: the code file cannot be loaded: ...`. Select `Wishes`, then `Problems`: each tab works, and the app bar and the product panel take a click. The row stays. Branch result: `play` was `failed` with that message, the row stayed, and the two tabs worked (browser test, step 2). The browser test also clicked the app bar (the title opens its field and Enter closes it) and the product panel (the first entity becomes the current one).

4. Correct the file in a second terminal, with the same `D`:

   ```bash
   cp "$S/scripts/Count.ts" "$D/scripts/Count.ts"
   ```

   Result: in 5 seconds the row of `Count.ts` leaves, with no reload of the page (a mark on `window` stays), and the panel shows one row: the run state `Failed`, with no file. Press Run: the run tool shows `Running`, the panel shows `No problems.`, the tab shows `0 errors`, and the count advances. Branch result: the row of `Count.ts` left after the save, the row of the run state stayed until Run, and after Run the page showed `No problems.` and the count advanced (browser test, step 3).

5. While the product runs, add a syntax error again:

   ```bash
   echo '}' >> "$D/scripts/Count.ts"
   ```

   Result: the panel shows one row for `Count.ts`, and the run tool shows `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ...`. The construct still runs the earlier code. Branch result: one row for `Count.ts` in 0.23 s, `play` stayed `running`, the terminal showed `wishem: construct play: the scripts cannot be loaded again: Count.ts: ...`, and the page showed the line (browser test, step 4).

6. Read the text of the panel. Result: no text holds the folder `$D`. Branch result: no text of the row held the folder of the scripts (program and browser test, step 5).

Stop the workbench with Ctrl+C.

### A script that cannot be loaded as a program

7. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app exec node scripts/browser-server.ts playwright test --project=script-problems
   ```

   Result: `2 passed`.

## A product model that is not correct at the start

A product model that is not correct does not stop the workbench. The product panel shows a message, the tab `Problems` shows the fault, and `Run` is disabled. A repair of the file loads the model with no restart.

1. Make a copy of the fixture, and remove the comma of line 17 of `state.json`. Start the workbench on it:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/problems/model
   cp -r "$F" "$D/product"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   sed -i '0,/^    },$/s//    }/' "$D/product/state.json"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/product" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Result: the terminal shows `wishem: problem in <folder>/product/state.json:18:5: the text is not valid JSON`, `wishem: product: the model is not correct, so the product is empty until its files are correct`, `wishem: the workbench starts with this problem; the problems panel shows it`, and `wishem: workbench at http://127.0.0.1:4797/`. The workbench does not stop. Branch result: the program test `src/start.bad-model.guide.test.ts` (its step 1) read `wishem: problem in <folder>/product/state.json:18:5: ...`, then the two lines of the product and of the start in this order, then `wishem: workbench at`.

2. Open that address. Result: the product panel shows the select `Model` at `Game`, the callout `The model on the disk is not correct`, and the button `Show problems`. It shows no list of entities. The run bar shows `Stopped`, `Run` is disabled, and the line `Run is not available: the model of the product on the disk is not correct.` shows below the buttons. Branch result: the browser test showed these (steps 1 and 2).

3. Press `Show problems`. Result: the tab `Problems` is selected and has the focus. The panel shows the row `Error`, `the text is not valid JSON`, `state.json`, `18:5`, and a row `Message`. The tab shows `1 error`. Branch result: the browser test showed these (step 3).

4. Select `Workbench (tools)`. Result: the callout of the workbench model and the entities of the workbench show. Select `Game` again: the callout of the product shows. Branch result: the browser test showed these (step 4).

5. In a second terminal, set `D` and `F` to the values of step 1. Copy the fixture file back:

   ```bash
   cp "$F/state.json" "$D/product/state.json"
   ```

   Result: in 5 seconds, with no reload, the entity list shows 2 entities, the rows of the model leave the tab `Problems`, the callout and the line of the reason go, and `Run` is enabled. The terminal shows `wishem: product: the model is correct: 2 component types, 2 entities`. Press `Run`: the status is `Running`. Branch result: the browser test showed these, and a mark on `window` stayed (step 5). The program test `src/start.bad-model.guide.test.ts` (its step 4) read the line `wishem: product: the model is correct: 2 component types, 2 entities`.

6. Read the text of the page. Result: no text holds `$D`. Branch result: the browser test found no folder in the text (step 6).

Stop the workbench with Ctrl+C.

### As a program

7. Run the tests of steps 1 to 5 of the test guide:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app exec vitest run src/start.bad-model.guide.test.ts src/call-tools.bad-model.guide.test.ts
   pnpm --dir nodejs/wishem/workbench-app run test:ui --project=bad-model
   ```

   Result: the first command passes the tests of the start with a model that is not correct (steps 1 to 3 and 5) and of the call tools (step 3). The second command gives `1 passed` (step 4). Branch result: `1 passed (3.5s)` for the project `bad-model` in 5 runs.

## Make a script and a view in the workbench

The tab `Code` of a component type of the product makes the script and the view of the type, and adds the props of new fields to their prop maps. The automated test is `nodejs/wishem/workbench-app/tests/new-code.guide.spec.ts`. The fixture `nodejs/wishem/workbench-app/tests/fixtures/new-code/model` holds the types `Player` (the number fields `x` and `score`), `Health bar`, and `Health-bar` (no field). It also holds two entities. Each entity has a `Player` component (`x` 10 and 20, `score` 3 and 4). The first entity also has a `Health bar` component, and the second has a `Health-bar` component.

1. Make a copy of the fixture with empty folders for the scripts and the views, and start the workbench. `--hub-port` and `--port` are examples. Use free ports.

   ```bash
   D=$(mktemp -d) && mkdir "$D/scripts" "$D/views" && cp -r nodejs/wishem/workbench-app/tests/fixtures/new-code/model "$D"/
   pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" --hub-port 4797 --port 4798
   ```

   Open the page address that the command prints. Select the entity `Player`, press `Player`, and select the tab `Code`. Result: the tab shows `This type has no script and no view.`, the sentence `Select New script or New view to make one, or make a wish in the tab Wish.`, `New script`, and `New view`.

2. Press `New script`. Result: the status line is `Made scripts/Player.ts.`. `ls "$D/scripts"` lists `Player.script.json` and `Player.ts`. The file `Player.script.json` maps `x` and `score` to the IDs of the fields. `File` shows `scripts/Player.ts`, the editor shows the code and has the focus, and `New script` is gone.
3. Press Ctrl+S. Result: the status line of the editor is `Saved.` (the check finds no problem).
   - Type one character in `scripts/Player.ts`, and press `New view` with no save. Result: the status line is `Not made. Save each file first: a new view reloads the page.`, and `ls "$D/views"` lists no file. Press Ctrl+S.
4. Press `New view`. Result: the page reloads. Then the panel of `Player` shows the tab `Code`, `File` shows `views/Player.tsx`, the status line is `Made views/Player.tsx.`. `ls "$D/views"` lists `Player.tsx` and `Player.view.json`, and the sidecar has the props `x` and `score`.
5. Press `Undo: new views/Player.tsx`. Result: the page reloads. `Player.tsx` and `Player.view.json` are gone, `scripts/Player.ts` stays, `New view` shows, and `File` does not name the view. Press `New view` again. Result: the view is back.
6. Press `Back to the product panel`, and press `Run`. Result: the run state is `Running`. Open the panel of `Player`: the script status is `Hand-written`, and no fault shows. The stage shows `Player`, `x: 10`, `score: 3`, `Player`, `x: 20`, and `score: 4`.
7. Press `Add field`, type `lives`, select the type `number`, and press `Add`. Press the tab `Code`, and select `views/Player.tsx` in `File`. Result: the callout says `The prop map of views/Player.view.json has no prop for lives.`. Press `Add to the prop map`. Result: the page reloads, then the status line is `Added to the prop map: lives.`, the sidecar has `lives`, the callout is gone, and the select `File` has the focus. Add the line `<p>{String(props.lives ?? '')}</p>` before the last `</div>` of the view, and press Ctrl+S. Result: `Saved.`.
8. Press `Back to the product panel`. Select the first entity, press `Health bar`, select the tab `Code`, and press `New script`. Result: `Made scripts/HealthBar.ts.`. Press `Back to the product panel`. Select the second entity, press `Health-bar`, select the tab `Code`, and press `New script`. Result: the question shows `The name HealthBar is in use in the scripts folder.` with the focus in `Name`, and no file is written. Type `HealthBar2`, and press `Create`. Result: `Made scripts/HealthBar2.ts.`.
9. Program only: type one character in `scripts/HealthBar2.ts`, and rewind the hub to the input before step 8. Result: the two `HealthBar` scripts are gone, and `Back to the product panel` closes the panel with no check.
10. With the keyboard only, open the tab `Code` of `Player` and select `scripts/Player.ts` (the map of the script has no `lives`). Result: Tab reaches `Add to the prop map`, then `File`, then the editor. Press Enter on `Add to the prop map`. Result: `scripts/Player.script.json` has `lives`. Axe finds no violation in the tab `Code`.
11. Stop the server with Ctrl+C.

### The same steps as a program

12. Run:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=new-code
    ```

    Result: `11 passed`. The test does the step 0 (the stage goes to `New view of Player`, then `Stop` and `Back to the product panel`) and the steps 1 to 10 (step 9 only in the test). The server `--new-code` runs the server `--type-edit` with a copy of the fixture and empty folders for the scripts and the views.

13. Run the style guide test of the panel:

    ```bash
    pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=style-guide --grep "type-panel"
    ```

    Result: `2 passed`. A run on a computer with no `CI` variable compares no screenshot.

## The stage names the next step

When the product has no React view or no component type, the stage shows the next step as a button. The steps use the fixture of "Make a script and a view in the workbench". Each result is the result after the change.

1. Make the copy of the fixture of "Make a script and a view in the workbench", step 1, and start the workbench with it. Select the entity `Player`, and press `Run`. Result: the stage shows `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` and the button `Go to New view of Player`.
2. Press `Go to New view of Player`. Result: the panel of `Player` shows with the tab `Code`, and the focus is on `New view`.
3. Press `New view`. Result: the page reloads. The stage shows the view of each `Player` entity, and the stage button is gone. Stop the server.
4. Run `wishem new no-type` in an empty folder, and remove the files of `no-type/product/model/definitions/`. Start `wishem workbench` in `no-type`, open the page, and press `Run`. Result: the stage shows `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` and the button `Go to New component type`.
5. Press `Go to New component type`. Result: the form of `New component type` is open, and the focus is in `Label`. Type `Player`, and press `Create`. Result: the stage shows the text of step 1 and the button `Go to New view of Player`. Stop the server.

### The same steps as a program

6. Run `pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=new-code`. Result: `11 passed` (the step 0 and the steps 1 to 10 of "Make a script and a view in the workbench").
7. Run `pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=style-guide --grep "components-(run|forms)-"`. Result: `4 passed` (an accessibility test of the groups `run` and `forms`, in each theme). The 4 screenshot tests do not run with no `CI` variable. A run with the variable `CI` runs them too and gives `8 passed`.

## The code check of the scripts and the views

The workbench checks each script and each view of the product with the code check, after the page server starts. A syntax error and a type error show in the tab `Problems` with the file, the line, and the column. The check does not delay the page.

The fixture is `nodejs/wishem/workbench-app/tests/fixtures/code-check/`: the scripts `Color` and `Count`, the views `Count` and `ClearColor`, and a model. Make a copy and start the workbench on it:

```bash
D=$(mktemp -d)
F=nodejs/wishem/workbench-app/tests/fixtures/code-check
cp -r "$F/model" "$F/scripts" "$F/views" "$D"/
pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views"
```

Open the address that the command prints, and select the tab `Problems`. The steps change a file in a second terminal. Save a file in one step (a temporary file outside `$D`, then `mv`), and restore it at the end of each step.

1. Open the page at once after the start. Result: the page draws the product and the controls work. The panel shows the row `The code check of the scripts and the views runs.` with the severity `Message`. The row leaves when the first check ends, and the panel shows `No problems.`. Branch result: the first read of the key `check` held the running row, and the key was empty 1.0 s after the line `wishem: workbench at`. With the first check held (the browser test, step 1), the page drew the stage and Run gave `Running` before the release, and `No problems.` showed after it.
2. Save `$D/scripts/Count.ts` as `export default {`. Result: the panel shows one row: `Error`, a message that starts with `TS1005`, the file `Count.ts`, the line `1:17`, and the thing `Script Count · Counter`. The tab shows `1 error`. The panel shows no second row for the load fault of the file. Branch result: the key `check` held `TS1005 '}' expected.` at `1:17`, the key `scripts` held the row of the loader with no line, and the joined list held only the row of the check (criterion 1). The browser test, step 2, showed one row and `1 error`.
3. Restore `Count.ts`. Result: in 10 seconds the row leaves, with no reload of the page. Branch result: the row left 0.10 s after the save, and the row of the loader left 0.03 s after it.
4. In `Color.ts`, change line 7 to `'time/advance': () => ({ color: 7 }),`. Result: the panel shows one row, `Error`, `TS2322`, `Color.ts`, the line `7:3`, and the thing `Script Color · Color`. Press Run. Result: the product runs. Branch result: the row had `TS2322 Type '() => { color: number; }' is not assignable to type 'Hand...'` at `7:3`, and the construct `play` was `running` (criterion 2). The row left 0.10 s after the restore (criterion 4).
5. In `$D/views/Count.tsx`, add `label: string` to `Props`, and read it in the component (`({ count, label }: Props)`). Result: the panel shows an `Error` row with the file `Count.tsx`, a line, and the thing `View Count · Counter`. Branch result: the row was `TS2322 Type '({ count, label }: Props) => React.JSX.Element | null' is ...` at `11:1`, and it left 0.10 s after the restore (criteria 3 and 4).
6. Remove the field `color` from `$D/model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json` (set `"fields": []`), and clear the value of `color` in the entity of `$D/model/state.json` (the model must stay correct). Result: the panel shows rows for `Color` and `ClearColor`, and no code file changed. Branch result: three rows: a `Warning` of `Color.script.json` and a `Warning` of `ClearColor.view.json` (`the prop "color" names the field ...`), and an `Error` of `ClearColor.tsx` at `24:1` (`TS2322`). The rows left 0.13 s after the restore (criterion 5).
7. Save `Count.ts` with its code and 60 lines `export const aN: number = 'x'` (N from 0 to 59). Result: the panel shows 50 rows of `Count.ts` and one row `10 more problems of Count.ts are not shown.`. Branch result: 51 rows of `Count.ts`: 50 `Error` rows, and the last row was a `Message` with `10 more problems of Count.ts are not shown.` (criterion 6).
8. Save `Count.ts` with types that do not end (`src/test/slow-types.ts` holds the text). Result: after 10 seconds the panel shows one row of the severity `Message` for `Count.ts`: `The check did not end in 10 seconds, so it was stopped. Nothing changed. ...`. The check of the other files goes on. Branch result: the row came 10.1 s after the save, and it left 0.9 s after the restore (criterion 8).
9. Read the text of the panel in each step. Result: no text holds `$D`. Branch result: the key `problems` of the hub held neither the folder nor its real path after steps 2 to 8 (criterion 10).
10. Stop the workbench with Ctrl+C. Result: the process ends, and no code check process stays. Branch result: after the stop of the process group, no process of the check stayed (program, and `start.code-check.guide.test.ts`, step 9).

Criterion 9 (a script of the agent that passes the check gives no row) is the test `src/start.code-check-agent.test.ts`.

### The code check as a program

11. Run, from the root of the repository, one command at a time:

    ```bash
    pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.code-check.guide.test.ts
    pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/code-check-problems.process.test.ts
    pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.code-check-agent.test.ts
    pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=code-check
    ```

    Result: each command passes. The first runs steps 2 to 8 and 10 on a real start. The second runs the time limit with a real checker. The third runs a script of the agent. The fourth runs steps 1 to 3 in the browser, with the first check held until `GET /__code-check-release`. Branch result: `7 passed`, `2 passed`, `2 passed`, and `1 passed (6.0s)`.

## A guide for work by hand

A new project has the file `PROJECT-GUIDE.md`. Part 1 gives the steps of a first game in the page. Part 2 gives the format of each file. Each Result line below is the result after this change (no run on `main` is possible). Run each command from the root of the worktree after a build of `@thrashplay/wishem`.

1. Run `node nodejs/wishem/workbench-archive/bin/wishem.js id entity` two times.

   Result: two different lines that match `^e_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`.

2. Run `node nodejs/wishem/workbench-archive/bin/wishem.js id player; echo $?`.

   Result: the line of the kinds, the usage lines with the line of `wishem id`, and `2`.

3. Run `D=$(mktemp -d) && node nodejs/wishem/workbench-archive/bin/wishem.js new "$D/my-game"`.

   Result: `$D/my-game/PROJECT-GUIDE.md` exists, `cmp nodejs/wishem/agent/project-guide/PROJECT-GUIDE.md "$D/my-game/PROJECT-GUIDE.md"` prints nothing, and `README.txt` names `PROJECT-GUIDE.md` and `wishem id`.

4. Write each block of part 2 that has a `File:` line to its path in `$D/my-game`. Run `node nodejs/wishem/workbench-archive/bin/wishem.js test "$D/my-game"`. Run the `wishem build` command of `README.txt` with the launcher.

   Result: the play-test `coin` passes. The build ends with exit code 0, and `build/my-game` exists.

5. Change one word of the shared part `prop-map` in `nodejs/wishem/agent/guide/sidecars.md`. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-docs-check test`. Undo the change.

   Result: the test fails and names `prop-map`, `sidecars.md`, and `PROJECT-GUIDE.md`.

6. Start the workbench of the project: `pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/my-game/product/model" --project "$D/my-game" --port <free port> --hub-port <free port>`. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Open `http://127.0.0.1:<port>/@wishem/guide`. Then remove `PROJECT-GUIDE.md` and reload. Stop with Ctrl+C.

   Result: the browser shows the text of `PROJECT-GUIDE.md`. After the removal, it shows `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.`

7. In a second new project, do the steps of part 1 of `PROJECT-GUIDE.md` in the page, as a person who did not write the guide. Record each step and its result.

   Result: the stage shows `Score 0`, the player, and the coin. The arrow keys move the player, and `Score` grows by 1 when the player reaches the coin.

### The same steps as a program

8. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=guide-walk
   ```

   Result: `1 passed`. The test `tests/guide-walk.guide.spec.ts` does step 7 in a copy of the layout of a new project (the fixture `tests/fixtures/guide-walk/`, on the server `--guide-walk`). It reads the steps from part 1 and the code of `Player.ts` and `Player.tsx` from part 2. Steps 1 and 2 are `src/launcher/new-id.test.ts`. Steps 3 and 4 are `src/launcher/project-guide.test.ts` of `workbench-archive`. Step 5 is `src/project-guide.test.ts` of `docs-check`. Step 6 is `scripts/guide-routes.test.ts` and `src/start.project.test.ts` of `workbench-app`.

## Undo and redo

The bar `Changes` below the app bar has the buttons `Undo` and `Redo`. Start the e2e server on a free port. The server makes its own folders and removes them when it stops.

```bash
pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --stage-select --port 4799
```

Open `http://127.0.0.1:4799/`. Port 4799 is an example. Use a free port. The server prints its folders. The folder of the product is `.e2e-stage-select-product-<id>/`: its file `state.json` is the file of the steps below.

1. Press `Run`, and select the entity `Coin`. In the box `x` of `Position`, type `10` and press Enter. Type `20` and press Enter. Click a free place outside the box. Result: the bar `Changes` shows `Undo: set x`, and `Redo` is disabled.
2. Press Ctrl+Z. Result: the box `x`, `state.json`, and the coin on the stage show `10`. The bar shows `Undone: set x.` and `Redo: set x`. Press Ctrl+Shift+Z. Result: `x` is `20` in the box, in `state.json`, and on the stage, and the line is `Redone: set x.`. Press Ctrl+Z and then Ctrl+Y. Result: `x` is `20` again. The product runs all the time, and the stage shows each value at once.
3. Press `Create entity`, and click a free place. Press Ctrl+Z. Result: the entity is gone from the list and from `state.json`.
4. Open the panel of the type `Player`, and select the tab `Code`. Type a comment line `// by hand` in `scripts/Player.ts`, and press Ctrl+S. Result: `Saved.`. Click a free place outside the editor, and press `Undo: save scripts/Player.ts`. Result: the file has the text before the save. Press Ctrl+Z with the focus in the editor. Result: only the text of the editor changes.
5. Select the entity `Coin`. Set `x` to `10`, then to `20`, then to `30`. Press Ctrl+Z three times. Result: `x` is `20`, the value from before the first change of this step. Press Ctrl+Shift+Z three times. Result: `x` is `30`.
6. Press Ctrl+Z one time (`x` is `20`). Set `y` to `130`. Result: `Redo` is disabled, and the line does not name a step.
7. Click in the box `x`, type `5` after the value, and press Ctrl+Z. Result: only the text of the box changes. The bar does not change, and `state.json` does not change.
8. Press `Stop`, and then `Run`. Result: `Undo` is disabled, and the line is `Undo stops at the start of the run.`. Both buttons show no step name.

Owner step (this needs the Claude command and the login of the owner): the wish path. Send a wish that changes a field, and wait for `Done`. Result: the button reads `Undo: wish "<text>"`. Press it. Result: the dock shows the wish as `Undone`, and `Redo` names the wish. Press `Redo`. Result: the changes of the wish are back. Press `Undo last wish` in the dock. Result: the wish is undone as before.

Stop the server with Ctrl+C.

### Undo and redo as a program

9. Run:

   ```bash
   pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=undo-keys
   ```

   Result: `2 passed`. The test `tests/undo-keys.guide.spec.ts` does the steps 1, 2, 3, 6, and 7 on the server `--stage-select`. It also reads `x` in the part of the product and the drawn place of the coin.

10. Run each test of the layers below. Each one is an automated test of the same change:

    ```bash
    node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/hub exec vitest run src/hub.rewind.test.ts
    node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/agent exec vitest run src/changes
    node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app exec vitest run src/start.change-undo.guide.test.ts src/tools/undo-keys.test.ts src/tools/ChangeUndoTool.test.tsx src/tools/pipeline-host.test.ts
    node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=style-guide --grep "undo-bar"
    ```

    Result: no test fails. `hub.rewind.test.ts` is the mark of an undo control. The tests in `agent/src/changes/` are the walks, the labels, and the runner (undo, redo, three undos and three redos, a new change that drops `next`, the redo of a wish undo, and each refusal). The steps 4 and 5 and the wish path are in these tests. `start.change-undo.guide.test.ts` runs a real workbench: `x` from 10 to 20 with undo and redo in `state.json` and in the construct `play`, an added entity, a code save through `/@wishem/code/save`, and three changes with three undos and three redos. The run of the style guide compares no screenshot on a computer with no `CI` variable.

## What the milestone did not build

- A scene with a position for each entity (issue #484).
- A frame of its own for the product (issue #764).
- A closed area for the page of a build.
