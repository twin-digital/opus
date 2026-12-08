# Test guide: Manual game creation R1

This guide is the test plan of the milestone Manual game creation R1.

## What you need

Node.js 26, pnpm, and a web browser. Run each command from the root of the repository.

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

## What the milestone did not build

- A scene with a position for each entity (issue #484).
- A frame of its own for the product (issue #764).
- A closed area for the page of a build.
