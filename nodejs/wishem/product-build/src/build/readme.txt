This folder is a product build of Wishem.

Requirement: Node.js 24 or later. No other program and no install step.

Run the product:

  node run.mjs

Then open http://127.0.0.1:4770/ in a web browser. Press Ctrl+C to stop.

Options:

  --port <number>   Listen on this port. Default 4770. Use 0 to let the system select a port.
  --paused          Start with the time stopped.
  --godot <path>    Start the Godot application of this build with the Godot program at <path>.
                    The build needs Godot 4.7.2 and the file godot/product.pck.
                    Arguments after -- go to Godot.

Files:

  run.mjs                    The product process.
  model/                     The model of the product.
  product.json               The name and the step of the clock.
  page/                      The page of the product (present when the build has a page).
  godot/product.pck          The Godot pack (present when the build has Godot views).
  NOTICE.txt                 The notice of the product.
  THIRD-PARTY-NOTICES.txt    The licences of the packages in this build.
