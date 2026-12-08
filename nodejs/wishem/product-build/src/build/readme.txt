This folder is a product build of Wishem.

Requirement: Node.js 24 or later. No other program and no install step.

Run the product:

  node run.mjs

Then open http://127.0.0.1:4770/ in a web browser. Press Ctrl+C to stop.

How the time starts:

  A build with a page waits for the player. The terminal shows "wishem: the game waits for Start on the page".
  Press Start on the page. The time then runs.
  construct.mjs pauses the time when the last page closes. A new page shows Resume.
  With --godot, or with no page, the time runs at once, and construct.mjs does not pause it.

Options:

  --port <number>   Listen on this port. Default 4770. Use 0 to let the system select a port.
  --paused          Start with the time stopped. A build with a page waits for Start on the page.
                    A build with no page, or with --godot, waits for a client of the link to start the time.
  --godot <path> [-- <godot argument>...]
                    Start the Godot application of this build with the Godot program at <path>.
                    The build needs Godot 4.7.2 and the file godot/product.pck.
                    Arguments after -- go to Godot.

Files:

  run.mjs                    The product process. It starts construct.mjs and the Godot application.
  construct.mjs              The construct process. It runs the product and its scripts, and serves the page, the bytes, and the link.
  model/                     The model of the product.
  bytes.json                 The description of each file of bytes of the product (present when the product has bytes).
  bytes/                     The bytes that no asset file of model/ holds (present when the product has such bytes).
  product.json               The name and the step of the clock.
  page/                      The page of the product (present when the build has a page).
  godot/product.pck          The Godot pack (present when the build has Godot views).
  NOTICE.txt                 The notice of the product.
  THIRD-PARTY-NOTICES.txt    The licences of the packages in this build.

Stop:

  Press Ctrl+C, or send SIGINT or SIGTERM to run.mjs. run.mjs stops construct.mjs and the Godot application.
  If construct.mjs does not end in 5 seconds, run.mjs kills it, prints a line, and ends with exit code 1.
  If construct.mjs does not start in 20 seconds, run.mjs kills it, prints a line, and ends with exit code 1.
  If run.mjs ends in any way, construct.mjs ends too.

Secrets:

  A task of this build can declare a secret, for example the key of a service.
  A task of this build reads the store of the user who runs it. The build holds no secret.
  The store is the file that WISHEM_SECRETS_FILE names. WISHEM_SECRETS_FILE must be an absolute path.
  With no WISHEM_SECRETS_FILE, the store is one of these files:

    Windows        %APPDATA%\wishem\secrets.json
    Other systems  $XDG_CONFIG_HOME/wishem/secrets.json, or ~/.config/wishem/secrets.json

  When the store does not hold a secret, the task fails with: The secret "<name>" is not in the secret store.
  When the store has an error, the task fails. The error shows the path of the store file in the task status.
  A script of this build can get each secret of your store by its name. Run only builds that you trust.

What a script can reach:

  A script is trusted code. The scripts of this build run in construct.mjs.
  run.mjs starts construct.mjs with the Node.js permission model:

    --permission              Denies each action that no flag allows.
    --allow-fs-read=<folder>  Allows the read of this folder of the build only.
    --allow-net               Added on Node.js 25 or later. The link needs it.

  A script cannot read a file outside this folder, write a file, start a process or a worker thread,
  or read an environment variable of your shell. An action that is denied fails with ERR_ACCESS_DENIED.
  The network is not limited. Node.js 24 has no permission for it, and Node.js 25 or later gets --allow-net.
  The permission model does not stop code that is written to attack. Run only builds that you trust.
