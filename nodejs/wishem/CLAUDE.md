# Wishem

Wishem is a just-in-time game development environment, assembled by an agent that lives inside your game and makes what you describe. The designer talks to the agent while the product runs. The agent builds and changes the product through the model of the product.

The `docs/` folder holds the blueprint.

## Packages

- `core` (`@thrashplay/wishem-core`): the model types, the validation, `isEqual`, the store, the byte index, the code part (the text of the code files), and the part `packages` (the package files, the install state, and the rules of a package name and range). `core` uses no Node.js API. `pnpm build --filter @thrashplay/wishem-core` fails when a source file of `core` uses one.
- `hub` (`@thrashplay/wishem-hub`): the hub, the ports, the record, and the link. It uses no Node.js API.
- `clock` (`@thrashplay/wishem-clock`): the `time` subsystem and the clock. It uses no Node.js API.
- `update` (`@thrashplay/wishem-update`): the update subsystem. It runs the handlers of the scripts of a product. It uses no Node.js API. It is private.
- `scripts` (`@thrashplay/wishem-scripts`): the contract of a script: the types, `parseScriptSidecar`, `checkScripts`, the lookups, `random`, and `errorText`. It also holds the stored wish of a script (`StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`). The root entry uses no Node.js API. It is private.
- `sample-product` (`@thrashplay/wishem-sample-product`): the sample product. It holds a model folder with a color and a count, the scripts `Count` and `Color` in `scripts/` (`Count` adds 1 to the count at each tick, and `Color` sets the next of four colors and has a stored wish), React views of the color, the count, and an image in `views/react/`, and the PixiJS view of an image in `views/pixi/`. The root entry uses no Node.js API and no view.
- `host-nodejs` (`@thrashplay/wishem-host-nodejs`): runs a construct in a Node.js process, serves the link (`startConstruct` and `serveHub`), writes the definition files and `state.json`, keeps the bytes of the assets (the asset files, the map `asset-files.json`, and the hidden store `.wishem/blobs/`), and keeps the code files of the scripts and views folders in the parts `code` and `product-code` (the code storage, `repairCodeFolders`, and the files that a write replaces in `.wishem/replaced/`), and keeps the package files in the part `packages` (the package storage and its install queue). The subpath `secret-store` holds the secret store: one file of the user with the values of the secrets (`createSecretStore`, `secretStoreFile`).
- `agent` (`@thrashplay/wishem-agent`): the tool server of the agent (`startToolServer`: an MCP endpoint on `127.0.0.1` with a token for each wish session), the asset tools (`putImage`, `addAsset`, `removeAsset`), the code tools (`readScript`, `readView`, `writeScript`, `writeView`: they read and write the code in the state, and a write is one checked input of the wish; `writeScript` sets the stored wish and the code mark of a script, and a wish from a component type panel stores the wish of the designer before the agent starts), the guide folder (`guide/`), the code checker (`createCodeChecker`, `checkScript`, `checkView`): a child process that checks the code of a script or of a React view with the TypeScript compiler API and runs no code of the designer, the wish list (`createWishList`: the model subsystem `agent`), the agent subsystem (`attachAgent`: it runs each wish with an adapter and one undo removes the changes of a wish), the Claude adapter (`createClaudeAdapter`: it runs the Claude command `claude -p` in its own process group, with a reaper) and the scripted adapter (`createScriptedAdapter`, for tests). It runs in Node.js. It is private.
- `command` (`@thrashplay/wishem-command`): the `wishem` command (bin `wishem`, `src/cli.ts`). It starts a construct for a model folder with `startConstruct` (`wishem start`), and writes a product build (`wishem build`). It has no public API of code (`exports` has only the entries that `pnpm sync` writes). It is private.
- `product-build` (`@thrashplay/wishem-product-build`): the product process of a product build (`src/run/`): `node run.mjs` starts the construct process (`construct.mjs`), which runs the product construct with the scripts under the permission model and serves the page and the link on one port (default 4770). It gives the entries of `bytes.json` to the product construct. It also holds the product page (`src/page/`) and the builder (`buildProduct`) that `wishem build` calls. The builder bundles the product packages that the product scripts import into `construct.mjs` and stops when a package of `dependencies` is not installed. The builder copies the asset files, writes `bytes.json`, and writes `bytes/<hash>` for each hash that no asset file of the copy gives (from an asset file of the product or from the hidden store). It is private.
- `construct-manager` (`@thrashplay/wishem-construct-manager`): the construct list (the model subsystem `constructs`) and `productChanges`. The entry `node` holds the construct manager, the launchers (`childProcessLauncher` starts each product construct in a product construct process, `inProcessLauncher` is for tests), `checkProductScripts`, the product construct, and the script host (`startScriptHost` and `attachScriptHost`: the workbench script process, the update proxy, and the bridge). The root entry uses no Node.js API. It is private.
- `workbench` (`@thrashplay/wishem-workbench`): the base workbench. It holds the first model, the script `AppBar` in `scripts/` (`scriptsFolder`), and a `start` script.
- `renderer-react` (`@thrashplay/wishem-renderer-react`): the React renderer. It draws React views from a port of the hub. It writes the prop maps of new sidecars and the types of the props of the views. The root entry runs in a web browser. The entry `view-types` runs in Node.js.
- `renderer-pixi` (`@thrashplay/wishem-renderer-pixi`): the PixiJS renderer. It draws PixiJS views from a port. It uses no Node.js API.
- `browser-server` (`@thrashplay/wishem-browser-server`): the browser server (`runBrowserServer`: starts the pinned browser image in Docker and runs a test command) and the page server of a page that connects through the link (`startLinkPage`, `runLinkPage`, `quietLinkErrors`). `pixi-page`, `three-renderers`, and `workbench-app` use it in their scripts. It is private.
- `pixi-page` (`@thrashplay/wishem-pixi-page`): a page that draws the sample construct through the link, and a `start` script that serves the page and passes its link to the sample construct. It holds no construct. It is private.
- `renderer-godot` (`@thrashplay/wishem-renderer-godot`): the Godot renderer. It holds the remote port in GDScript, the renderer, the Godot application that draws the sample construct, the Godot runner, and the export of the Godot pack of a product build (`exportGodotPack`). It holds no construct. Its GDScript tests and its screenshot test need Docker. It is private.
- `three-renderers` (`@thrashplay/wishem-three-renderers`): the sample construct, a product construct of the sample product in a Node.js process, and its command `construct`, and the React page with its page server and its command `react-page`. It is private.
- `workbench-app` (`@thrashplay/wishem-workbench-app`): the browser application of the workbench. It holds the page, the client of the hub, the views, the run controls and the stage for the product construct, the `start` script of the workbench (it starts the workbench script process, with the options `--scripts` and `--no-scripts`, the tool server of the agent, and the agent subsystem with the options `agent` and `claudeCommand`, which only a test sets), the wish box (the dock with the conversation, the prompt box, and the undo check), the component type panel (the fields, the script status, the views, and the tabs `Wish` and `Code` of one component type), the panel `Packages` (the packages of each side, the remove check, and the install state), the routes `/@wishem/secrets` of the secret store (`scripts/secret-routes.ts`: the names, a set, and a remove, never a value), and the style guide with its screenshot tests, which need Docker.
- `workbench-archive` (`@thrashplay/wishem`): the archive writer (`writeWorkbenchArchive`, `scripts/write-archive.ts`) that writes `wishem-workbench-<version>.tgz`, the `wishem` launcher (`bin/wishem.js`) of an installed workbench (`wishem new` writes a project as a pnpm workspace, and `wishem workbench` installs its packages with the pinned `pnpm` that the package depends on, and gives the workbench the option `packages` for the installs while it runs), and the script `release-assets` that writes the files of the release `@thrashplay/wishem@<version>`. It depends on each Wishem package except `docs-check`, and the archive holds only the closure of the launcher packages. It is private.
- `fake-image-service` (`@thrashplay/wishem-fake-image-service`): the fake image service (`startFakeImageService`: a local HTTP service that stands in for PixelLab in tests; it needs a key, gives the known PNG `FAKE_PNG`, and logs each request) and the bin `wishem-fake-image-service`. It is private.
- `docs-check` (`@thrashplay/wishem-docs-check`): tests that the architecture document agrees with the packages. They run `docs/architecture/render.mjs --check`. It is private.

## Read before you design or build

1. `docs/README.md`: the status labels and what to read for each task.
2. `docs/rules.md`: the rules that every part of Wishem obeys, with the reason for each rule and the alternatives that were rejected.
3. `docs/glossary.md`: the exact terms to use.
4. `docs/brand.md`: before you design a user interface or write what the agent says to the designer.

## Rules for each agent

These rules apply to each agent, and also to a subagent that has only a brief.

- Change files only in `nodejs/wishem/`, `openspec/changes/`, `openspec/specs/wishem/`, `.changeset/`, `pnpm-lock.yaml`, the catalog in `pnpm-workspace.yaml`, and the Wishem entries of `.repo-kit.yml`. A change in a different place needs the permission of the owner.
- Run lint, a type check, a test, or a build only when your brief tells you to. These commands use much memory, so they run in a small number of slots. Run each one from the root of your worktree in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. If the script gives up with exit code 75 (each slot is busy), try the same command again, at most 40 times. Each other exit code is the result of the command. If the command ends with exit code 124, or you do not get the lock in 40 tries, stop and report it with the output of `lslocks`.
- Run them only for the packages that you changed, with a turbo filter.
- Do no background work: no command in the background, no monitor, and no wait for a later event. Run a long job in the foreground, in parts that each end in less than 150 seconds. The sublead is the one exception: it ends its turn while a child works. See `docs/flow/sublead.md`.
- Start no subagent. The sublead is the one exception. Its children start no subagent.
- Write no file to a place that other agents share, such as the scratchpad of the session or `/tmp`. Write your scripts and your results in `.superpowers/` of your own worktree. Give a report file the extension `.txt`. A scout agent is the exception: it writes only the files that its prompt, its brief, or its batch file names, in its run folder `/workspace/.agent/wishem/scout/<run>/` (see `docs/flow/scout.md`).
- For a break-test, follow `docs/break-test-rules.md`.
- Do not run the pre-commit hook or the pre-push hook. Commit and push with `--no-verify`.
- Each new package is private. Do not publish to npm.
- A report of a subagent to the lead agent has at most about 15 lines. Put the detail in the report file. A report of a sublead has at most 15 lines plus its triage lines.

## Autonomous work

When the owner tells you to work with little help, you are the lead agent. Read `docs/autonomous-flow.md` before you do anything else. That file replaces two items of "How to work": you do not confirm a **Proposed** item with the owner, and you can change a rule in `docs/rules.md`. It tells you when to ask the owner. It names the files of `docs/flow/` that you read at an event.

Work only on a milestone whose issue has the label `autonomous:ready`. Only the owner sets or removes that label. R1 Tech Debt, break-tests, CI faults, and flow changes need no label. See "When a milestone is ready" in `docs/autonomous-flow.md`.

## How to work

- Plan each change as an OpenSpec change. Start from the GitHub issue of the change. `docs/roadmap.md` gives the milestones and their issues.
- Record each thing that is not settled in the GitHub issue of its topic. If the topic has no issue, create one with the label `app:wishem`. The blueprint has no list of open questions. To find the issues, use the label `app:wishem` or the [Wishem project](https://github.com/orgs/twin-digital/projects/5).
- A specification in `openspec/specs/wishem/` overrides the blueprint on the same topic.
- Only text marked **Agreed** is settled. Text with no label has no status. Do not treat an item marked **Proposed** as a requirement. Confirm it with the owner in the change that depends on it.
- When a change settles a **Proposed** or **Open** item, update the blueprint in the same change.
- A design that breaks a rule in `docs/rules.md` needs the agreement of the owner and a change to the rule first.
- Before you propose a change, read the lines that start with "Rejected:" in `docs/rules.md`.
- A block quote that starts with `**Wishem:**` is an aside. It is never a requirement. To write one, follow `docs/README.md` and `docs/brand.md`.
