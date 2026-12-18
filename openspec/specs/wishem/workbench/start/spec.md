# wishem/workbench/start Specification

## Purpose

Defines the one command that starts the workbench for a person: it starts the construct of the workbench and the page that draws it, prints where each one is, and stops them together.

## Requirements

### Requirement: One command starts the construct and the page

The package of the workbench page SHALL have a `start` script. The script SHALL start one construct for a model folder and SHALL serve the page of the workbench. The script SHALL print the address of the link and the address of the page. The default model folder SHALL be the model folder of the base workbench.

#### Scenario: Start the workbench

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench-app start`
- **THEN** the command prints the model folder, the address of the link, and the address of the page, and a web browser that opens the address of the page shows the app bar with the title `Wishem`

#### Scenario: A different model folder

- **WHEN** a person runs the script with `--model ./my-model`
- **THEN** the page draws the model of that folder

### Requirement: The construct and the page stop together

When the command gets an interrupt signal, it SHALL stop the page server and the construct, and it SHALL stop with exit code 0. When the construct cannot start, the command SHALL NOT serve the page.

#### Scenario: The person stops the command

- **WHEN** the person sends an interrupt signal to the running command
- **THEN** the address of the page and the address of the link accept no connection, and the command stops with exit code 0

#### Scenario: The model is not correct at the start

- **WHEN** a person runs the script and `state.json` is not valid JSON
- **THEN** the command prints a problem that names `state.json`, serves no page, and stops with a non-zero exit code

### Requirement: The ports can be selected

The option `--port <number>` SHALL select the port of the page. The option `--hub-port <number>` SHALL select the port of the server of the construct. The value 0 SHALL let the system select a port, and the command SHALL print the port that the system selected. When a port is in use, the command SHALL print which port is in use, SHALL stop each part that it started, and SHALL stop with a non-zero exit code.

#### Scenario: The default ports

- **WHEN** a person runs the script with no option
- **THEN** the command prints the page address with port 5173 and the link address with port 4747

#### Scenario: The port of the page is in use

- **WHEN** a different process uses the port of the page
- **THEN** the command prints that the port is in use, the port of the hub is free again, and the command stops with a non-zero exit code

### Requirement: The page is local

The page server SHALL listen only on the loopback address `127.0.0.1`. A program on a different computer SHALL NOT be able to connect to the page or, through the page, to the link.

#### Scenario: A request from a different computer

- **WHEN** the workbench runs and a program connects to the port of the page on a network address of the computer that is not the loopback address
- **THEN** the connection is refused

### Requirement: An edit to a view shows with no restart

While the command runs, a saved change to a view file SHALL show in the open page. The person SHALL NOT need to start the command again or to reload the page by hand.

#### Scenario: A person edits the view of the app bar

- **WHEN** the workbench runs, the page is open, and a person saves a change to the view file of the app bar
- **THEN** the page shows the change

### Requirement: The page address also carries the link

The address that serves the page SHALL pass a WebSocket at the path `/link` and the HTTP requests whose path starts with `/bytes/` to the server of the construct. The page server SHALL pass no other path to the server of the construct.

#### Scenario: A link through the address of the page

- **WHEN** the workbench runs and a client opens a link at `/link` of the address of the page
- **THEN** the client gets the `welcome` message of the hub, and an input that the client sends changes `state.json`

#### Scenario: A path that only starts with /link

- **WHEN** the workbench runs and a client asks for `/linkx` at the address of the page
- **THEN** the server of the construct does not get the request

#### Scenario: A path that starts with /bytes and not with /bytes/

- **WHEN** the workbench runs and a client asks for `/bytesx` at the address of the page
- **THEN** the server of the construct does not get the request

### Requirement: The start script mounts a product

The option `--product <folder>` of the `start` script of the workbench page SHALL mount the model of that folder in the construct of the workbench. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print the absolute path of the product folder after the line of the model folder. With no option, the script SHALL mount no product.

#### Scenario: Start the workbench with the sample product

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model` from the root of the repository
- **THEN** the command prints `wishem: model <path>`, `wishem: product <absolute path of nodejs/wishem/sample-product/model>`, the address of the link, and the address of the page, and a client of the link at the address of the page gets a `welcome` message with the parts `store` and `product`

#### Scenario: The page with a mounted product

- **WHEN** the workbench runs with a mounted product, and a web browser opens the address of the page
- **THEN** the page shows the app bar and the product panel with the entities of the product

#### Scenario: A product that is not correct

- **WHEN** a person runs the script with `--product` and a product folder whose `state.json` is not valid JSON
- **THEN** the command prints a problem that names the absolute path of that `state.json`, then `wishem: product: the model is not correct, so the product is empty until its files are correct`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`; the part `product` holds an empty model, and the part `product-load` is `{ "loaded": false }`

#### Scenario: A definition file that is not correct

- **WHEN** a person runs the script with `--product` and a product folder in which a definition file has a field type that does not exist
- **THEN** the command prints the problem with the absolute path of that definition file and the same two lines, and serves the page

#### Scenario: A product folder that does not exist

- **WHEN** a person runs the script with `--product ./missing`
- **THEN** the command prints the problem of the folder and `wishem: the model is not correct, so the workbench did not start`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: The workbench model is not correct

- **WHEN** a person runs the script with `--product` and a correct product folder, and `state.json` of the model folder of the workbench is not valid JSON
- **THEN** the command prints the problem and `wishem: the model is not correct, so the workbench did not start`, serves no page, and stops with a non-zero exit code

### Requirement: The start script runs the construct manager with a mounted product

When the `start` script of the workbench page mounts a product, it SHALL add the construct list to the workbench construct and SHALL attach the construct manager. When the script stops, it SHALL stop the construct manager before the construct of the workbench. With no product, the script SHALL attach no construct manager.

#### Scenario: Start with a product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model`
- **THEN** a client of the link gets a `welcome` message with the parts `store`, `product`, and `constructs`

#### Scenario: Start with no product

- **WHEN** a person runs the script with no option
- **THEN** the `welcome` message has no part `constructs`

### Requirement: The page address carries the link of each product construct

The page server SHALL pass a WebSocket at the path `/constructs/<id>/link` to the link of the product construct `<id>` that runs. For an ID with no running product construct, the page server SHALL answer with the status 404 and close the connection. A link through this path SHALL end when the product construct stops.

#### Scenario: A link through the address of the page

- **WHEN** the workbench runs with a product, `play` runs, and a client opens a link at `/constructs/play/link` of the address of the page
- **THEN** the client gets the `welcome` message of `play`, with the parts `time` and `store`

#### Scenario: A construct that does not run

- **WHEN** the workbench runs with a product, and a client asks for `/constructs/other/link` at the address of the page
- **THEN** the answer has the status 404, and no link opens

#### Scenario: A stop of the construct

- **WHEN** a client has a link at `/constructs/play/link`, and an input subsystem sends `constructs/stop` with `play`
- **THEN** the client gets the `stopping` event, and the connection closes

#### Scenario: The link of the workbench

- **WHEN** a client has a link at `/constructs/play/link`
- **THEN** a link at `/link` of the same address still gets the `welcome` message of the workbench construct

### Requirement: The option --product-views names the React views of the product

The option `--product-views <folder>` SHALL name a folder of React views and sidecars of the product. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print the line `wishem: product views <absolute path>` after the line of the product scripts, or after the line of the product folder. The page server SHALL give the page the pairs of a sidecar and a view file of that folder. With no option, the page SHALL get no view of the product.

#### Scenario: The views of the sample product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts --product-views nodejs/wishem/sample-product/views/react` from the root of the repository
- **THEN** the command prints `wishem: product views <absolute path of nodejs/wishem/sample-product/views/react>` after the line of the product scripts, and the page gets the views `ClearColor`, `Count`, and `Sprite`

#### Scenario: A folder that does not exist

- **WHEN** a person runs the script with `--product` and `--product-views ./missing`
- **THEN** the command prints `wishem: the product views folder <absolute path> does not exist`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: Product views with no product

- **WHEN** a person runs the script with `--product-views` and no `--product`
- **THEN** the command prints `wishem: --product-views needs --product`, serves no page, and stops with a non-zero exit code

#### Scenario: A new view file

- **WHEN** the workbench runs with `--product-views`, the page is open, and a person adds a sidecar and its view file to the folder
- **THEN** the page loads again and gets the new view

### Requirement: The option --product-scripts names the scripts of the product

The option `--product-scripts <folder>` SHALL name the folder of the scripts of a product. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print `wishem: product scripts <absolute path>` after the line of the product folder. With no option, a product construct SHALL have the update subsystem with no script.

#### Scenario: The scripts of the sample product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts` from the root of the repository
- **THEN** the command prints `wishem: product scripts <absolute path of nodejs/wishem/sample-product/scripts>` after the line of the product folder, and the count of a product construct advances with its clock

#### Scenario: A folder that does not exist

- **WHEN** a person runs the script with `--product` and `--product-scripts ./missing`
- **THEN** the command prints `wishem: the product scripts folder <absolute path> does not exist`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: Scripts that are not correct

- **WHEN** a person runs the script with `--product-scripts` and a folder in which two scripts have one component type
- **THEN** the command prints `wishem: the product scripts are not correct: ` and the error that names the two sidecars, then `wishem: the workbench starts with this problem; the problems panel shows it`, and serves the page

#### Scenario: Product scripts with no product

- **WHEN** a person runs the script with `--product-scripts` and no `--product`
- **THEN** the command prints `wishem: --product-scripts needs --product`, serves no page, and stops with a non-zero exit code

### Requirement: The start script checks the product scripts in a child process

The `start` script SHALL load and check the scripts of `--product-scripts` in a child process before the construct of the workbench starts. The process of the script SHALL NOT load a script. The script SHALL print each line that the child process writes to its standard output or its standard error, after the text `wishem: check: `. A check SHALL fail when the child process does not start to load the scripts in 20 seconds, or gives no answer in 5 seconds after it starts to load them. The child process of a failed check SHALL end.

#### Scenario: The script does not load a script

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that writes `pid <process.pid>` with `console.log` when it loads
- **THEN** before the line `wishem: workbench at <address>`, the terminal shows one line `wishem: check: pid <pid>`, `<pid>` is not the ID of the process of the script, and the process `<pid>` ended

#### Scenario: A script that does not end at the check

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that does not end when it loads
- **THEN** at most 7 seconds after the check starts to load the scripts, the command prints `wishem: the product scripts <absolute path> cannot be loaded: The check did not end in 5 seconds.`, then `wishem: the workbench starts with this problem; the problems panel shows it`, serves the page, and the part `problems` holds the row `The check did not end in 5 seconds.`

#### Scenario: A script with a syntax error

- **WHEN** a person runs the script with `--product-scripts` and a folder in which `Count.ts` has a syntax error
- **THEN** the command prints `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ` and the error, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`

### Requirement: The start script serves the tool server

The `start` script SHALL start the tool server of `wishem/agent/tool-server` after the construct of the workbench starts and before it prints the address of the page. It SHALL print the line `wishem: tool server at http://127.0.0.1:<port>/mcp`. The tool server SHALL get the views folder and the scripts folder of the workbench, and, with `--product`, the product views folder and the product scripts folder of the options. The stop of the command SHALL stop the tool server.

#### Scenario: The address of the tool server

- **WHEN** a person runs the `start` script
- **THEN** the command prints the line `wishem: tool server at http://127.0.0.1:<port>/mcp` before the line of the address of the page

#### Scenario: The tool server stops with the command

- **WHEN** the person sends an interrupt signal to the running command
- **THEN** the port of the tool server accepts no connection, and the command stops with exit code 0

#### Scenario: The tool server cannot start

- **WHEN** the tool server cannot listen
- **THEN** the command prints a line that names the tool server and the reason, stops each part that it started, and stops with a non-zero exit code

### Requirement: The script call-tools sends tool calls through the tool server

The package of the workbench page SHALL have the dev script `scripts/call-tools.ts`. It SHALL take the options of the `start` script and `--calls <file>`, a JSON list of tool calls. It SHALL start the workbench, open one wish session, send each call through the tool server with an MCP client, print one line for each result, print `wishem: the calls are done`, and keep the workbench until an interrupt signal.

#### Scenario: A list of calls

- **WHEN** a person runs `call-tools.ts` with the sample product and a file with a call of `query` and a call of `setField`
- **THEN** the command prints the line of each result in the order of the calls, and then `wishem: the calls are done`, and the page shows the new value

#### Scenario: A call that the store refuses

- **WHEN** the file holds a call of `setField` with a value that the store refuses
- **THEN** the line of that result starts with `wishem: call 2 setField: error:` and holds the problem of the store, and the next calls are sent

#### Scenario: A file that is not a list of calls

- **WHEN** the file is not valid JSON, or is not a list of objects with `tool` and `arguments`
- **THEN** the command prints a line that names the file, starts no workbench, and stops with exit code 1

### Requirement: A call of call-tools can refer to the result of an earlier call

A string in the `arguments` of a call SHALL be able to refer to a field of the result of an earlier call with the form `$<n>.<path>`, where `<n>` is the number of the call. A part `{{$<n>.<path>}}` inside a longer string SHALL give the text of that field in its place. A reference that does not resolve SHALL give an error line that names the call and the field. The script SHALL send no call for that line and SHALL continue with the next call.

#### Scenario: A reference to the result of an earlier call

- **WHEN** call 5 is `addComponentType` and its result has the key `componentType`, and call 6 is `addEntity` with the component `type` `"$5.componentType"`
- **THEN** call 6 gets the ID that call 5 made, and its line is `ok`

#### Scenario: A reference inside a text

- **WHEN** call 6 is `writeScript` with a `code` that holds `const IMAGE = '{{$5.componentType}}'`
- **THEN** the code that the tool server gets holds the ID that call 5 made in place of the reference

#### Scenario: A reference that does not resolve

- **WHEN** a call has the argument `"$5.missing"` and the result of call 5 has no key `missing`, or has the argument `"$9.id"` and call 9 did not run, or has a text with `{{$5.missing}}`
- **THEN** the line of that call is an error that names the call number and the field (`call 5 has no field "missing"`, `call 9 has no result`), the script sends no call for it, and the next calls are sent

### Requirement: The option --scripts names the scripts of the workbench

The option `--scripts <folder>` of the `start` script SHALL name the folder of the scripts of the workbench construct, relative to the folder of the person. The script SHALL print `wishem: scripts <absolute path>` after the line of the model folder. With no option and no `--model`, the folder SHALL be `scripts/` of `@thrashplay/wishem-workbench`. With `--model` and no `--scripts`, or with `--no-scripts`, the workbench SHALL have no scripts. The script SHALL refuse both options together.

#### Scenario: The base workbench

- **WHEN** a person runs the `start` script with no option
- **THEN** the terminal shows `wishem: scripts <absolute path of nodejs/wishem/workbench/scripts>`, and a client of the link gets a `welcome` message with the part `update`

#### Scenario: A model with no scripts

- **WHEN** a person runs the `start` script with `--model <folder>` and no `--scripts`
- **THEN** the terminal shows no line `wishem: scripts`, and the `welcome` message has no part `update`

#### Scenario: A copy of the scripts

- **WHEN** a person runs the `start` script with `--model <copy of the model>` and `--scripts <copy of the scripts>`
- **THEN** the terminal shows the absolute path of the copy of the scripts, and the scripts of the copy run

#### Scenario: No scripts for the base workbench

- **WHEN** a person runs the `start` script with `--no-scripts`
- **THEN** no script process starts, and the `welcome` message has no part `update`

#### Scenario: Both options

- **WHEN** a person runs the `start` script with `--scripts ./s --no-scripts`
- **THEN** the terminal shows `wishem: --scripts and --no-scripts cannot be used together`, and the command ends with a non-zero exit code

#### Scenario: A folder that does not exist

- **WHEN** a person runs the `start` script with `--scripts ./missing`
- **THEN** the terminal shows `wishem: the scripts folder <absolute path> does not exist`, the command serves no page, and ends with a non-zero exit code

### Requirement: The start script loads the workbench scripts before it starts the construct

The `start` script SHALL start the workbench script process and wait until it has loaded and checked the scripts, before it starts the construct of the workbench. A load that fails SHALL print `wishem: the workbench scripts are not correct: <message>`, serve no page, free the ports, leave no process, and end with a non-zero exit code. A load that does not end in 20 seconds SHALL give the same line with the message `the script process did not start in 20 seconds`.

#### Scenario: A sidecar with no prop map

- **WHEN** a person runs the `start` script with a scripts folder whose sidecar has no prop map
- **THEN** the terminal shows `wishem: the workbench scripts are not correct: AppBar.script.json: the sidecar has no prop map. Run the generator to write it.`, and no process is left

#### Scenario: A code file that does not end when it loads

- **WHEN** a script has `while (true) {}` at the top level, and the limit of the start is 2 seconds
- **THEN** the terminal shows `wishem: the workbench scripts are not correct: the script process did not start in 2 seconds`, the command ends with a non-zero exit code, and no process is left

#### Scenario: Scripts and no model that has their component type

- **WHEN** the scripts folder has a script whose component type the model does not define
- **THEN** the workbench starts, and that script never gets an event

### Requirement: The folders of the workbench that the tool server gets

The scripts folder of the workbench that the tool server gets SHALL be the folder of `--scripts`, or the scripts of the base workbench when no `--model` and no `--no-scripts` is given. With no scripts of the workbench, the tool server SHALL get no such folder. For the default views folder, the tool server SHALL also get the source folder of the page, which the views of the workbench import. It SHALL also get the folder of `@thrashplay/wishem-ui` that the page uses.

#### Scenario: The scripts of the workbench

- **WHEN** a person runs the `start` script with `--scripts` and a folder that holds the script `AppBar`, and a client calls `query` for the target `workbench`
- **THEN** the component type of the sidecar `AppBar.script.json` names the script `AppBar`

#### Scenario: No scripts of the workbench

- **WHEN** a person runs the `start` script with `--no-scripts`, and a client calls `checkScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`

#### Scenario: The toolkit in a view of a project

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/views`, and a client calls `writeView` for the target `workbench` with the name `Note` and code that imports `Badge` from `@thrashplay/wishem-ui`
- **THEN** the result holds `ok: true`

### Requirement: The tool server gets the views of the installed workbench as only read

When the code storage only reads the views folder of the workbench (`writeViews: false`), the `start` script SHALL give that folder to the tool server as only read.

#### Scenario: The views of the installed workbench

- **WHEN** the workbench starts with `writeViews: false`, and a client calls `writeView` for the target `workbench` with the name `AppBar` and correct code
- **THEN** the result is the error result of a views folder that is only read, the record holds no new input, and `AppBar.tsx` does not change

#### Scenario: The views of the base workbench

- **WHEN** the workbench starts with no option, and a client calls `writeView` for the target `workbench` with the name `AppBar` and correct code
- **THEN** the result holds `ok: true`, and the views folder of the workbench has the new code

### Requirement: The start script runs the wish list and the agent subsystem

The workbench construct SHALL have the model subsystem `agent`, also with no product. After the tool server starts, the `start` script SHALL start the agent subsystem with the tool server and the Claude adapter, or with the adapter of the option `agent`, which only a test sets. The stop of the command SHALL stop the agent subsystem before the tool server. A failure of the start after the agent subsystem attached SHALL close it.

#### Scenario: A wish through the link

- **WHEN** a person runs the `start` script with `--product`, and a link client sends `agent/wish`
- **THEN** the input is accepted, the entry of the wish is in the part `agent`, and the terminal shows the line `wishem: agent: wish <id> started`

#### Scenario: A stop of the command during a wish

- **WHEN** a wish runs, and the person sends an interrupt signal to the command
- **THEN** the command stops with exit code 0, and no process of the agent is left

#### Scenario: A failed start after the agent attached

- **WHEN** the start fails after the agent subsystem attached
- **THEN** the agent subsystem closes, and no process of the agent is left

#### Scenario: The Claude command is not installed

- **WHEN** no command `claude` is in the path, and a link client sends `agent/wish`
- **THEN** the workbench keeps running, and the entry has the status `failed` and the text of the problem `not-installed`

### Requirement: The page server gives the list of the workbench views of a project

When `--views` names a folder that is not `src/views/` of the page package, the page server SHALL answer `GET /@wishem/workbench-views.json` with one entry for each usable sidecar of that folder: the address of the sidecar, the address of its view file or `null`, and the reason when the view file is missing or refused. With no such folder, or a folder that does not exist, the list SHALL be empty. The page server SHALL serve the files of that folder.

#### Scenario: A folder of a project

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/views`, and the folder holds `Note.view.json` and `Note.tsx`
- **THEN** the list holds one entry with the addresses of `Note.view.json` and `Note.tsx`, and a `GET` of each address gives the file

#### Scenario: No option

- **WHEN** a person runs the `start` script with no `--views`
- **THEN** the list is empty, and the page draws the views of `src/views/` as before

#### Scenario: A sidecar with no view file

- **WHEN** the folder of `--views` holds `Lamp.view.json` and no `Lamp.tsx`
- **THEN** the entry of `Lamp.view.json` has the view `null` and a reason that names `Lamp.tsx`

#### Scenario: A folder that does not exist

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/none` and the folder does not exist
- **THEN** the start succeeds, the list is empty, and the terminal shows `wishem: the workbench views folder /tmp/t1275/none does not exist`

### Requirement: The start script prints the folder of the workbench views

When `--views` names a folder that is not `src/views/` of the page package, the `start` script SHALL print `wishem: workbench views <absolute path>` after the line `wishem: scripts <path>`, or after the line of the model when no workbench scripts run.

#### Scenario: The line of the folder

- **WHEN** a person runs the `start` script with `--model /tmp/t1275/model --no-scripts --views /tmp/t1275/views`
- **THEN** the terminal shows `wishem: workbench views /tmp/t1275/views` after the line `wishem: model /tmp/t1275/model`

### Requirement: A change to a workbench view of a project shows with no restart

While the command runs, a saved change to a view file of the folder of `--views` SHALL show on the open page with no restart and no reload by hand. A sidecar that is added, changed, or removed, a view file that is added or removed, and a view file that the page server cannot transform SHALL make the page load again. The next correct save of such a file SHALL make the page load again.

#### Scenario: An edit of a view of the project

- **WHEN** the page shows the view `Note` of the folder of `--views`, and a person saves a change to the text of `Note.tsx`
- **THEN** the page shows the new text, and the page does not load again

#### Scenario: A new view of the project

- **WHEN** a person adds `Lamp.view.json` and `Lamp.tsx` for a component type that has a component
- **THEN** the page loads again and draws the view `Lamp`

#### Scenario: A broken file that a person corrects

- **WHEN** `Note.tsx` cannot be transformed when the page first loads, and a person then saves a correct `Note.tsx`
- **THEN** the page loads again and draws the view `Note`

#### Scenario: A syntax error in a view

- **WHEN** a person saves a `Note.tsx` with a syntax error while the start has a project views folder
- **THEN** the page shows the error state of `Note.tsx` and the app bar, and the overlay of Vite does not show

#### Scenario: A rewind of a view of the project

- **WHEN** a client of the link takes a `MARK` while `Note.tsx` draws `Note:`, a person changes `Note:` to `Memo:` in it, and the client rewinds to the `MARK`
- **THEN** `Note.tsx` has its first bytes, and the page shows `Note: First note` with no action of a person

### Requirement: The tool server of the start script runs play-tests

With `--product`, the `start` script SHALL give the tool server the launcher of the construct manager, so that `playTest` starts each play-test construct in a product construct process with the product scripts folder of the options. Each output line of a play-test construct SHALL go to the terminal with the prefix `wishem: construct play-test-<n>: `. Without `--product`, the tool server SHALL have no launcher.

#### Scenario: A play-test through call-tools

- **WHEN** a person runs `call-tools.ts` with the sample product and a call of `playTest` with one `advance` with `ticks` `3` and the component of `Count` to read
- **THEN** the line of the call starts with `wishem: call 1 playTest: ok` and holds `"construct":"play-test-1"` and the `count` value `3`

#### Scenario: No product

- **WHEN** a person runs `call-tools.ts` with no `--product` and a call of `playTest`
- **THEN** the line of the call is `wishem: call 1 playTest: error: This workbench cannot run a play-test.`

### Requirement: The tool server of the start script reads the game

With `--product`, the `start` script SHALL give the tool server a reader of the state of the product construct `play`, from the construct manager. The reader SHALL give the state only while the construct manager has `play` live. Without `--product`, the tool server SHALL have no reader.

#### Scenario: A read of the game through call-tools

- **WHEN** a person runs `call-tools.ts` with the sample product and a calls file that starts `play` paused, sends 35 ticks to it, and calls `readGame` with the component of `Count`
- **THEN** the line of `readGame` starts with `wishem: call <n> readGame: ok` and holds `"construct":"play"`, `"ticks":35`, and the `count` value `35`

#### Scenario: No product

- **WHEN** a person runs `call-tools.ts` with no `--product` and a call of `readGame` with `read` `[]`
- **THEN** the line of the call is `wishem: call 1 readGame: error: This workbench cannot read the game.`

### Requirement: An item of call-tools can send an input to the workbench

An item of the calls file of `call-tools.ts` SHALL be a tool call or `{ "input": <input> }`. An item `input` SHALL submit the input to the workbench construct through its own input port, and SHALL print `wishem: call <n> input: ok {"seq":<seq>}`, or an error line with the problems.

#### Scenario: An input that the hub refuses

- **WHEN** an item `input` holds an input of a type that the workbench construct does not have
- **THEN** the line of the item starts with `wishem: call <n> input: error:` and holds the problem, and the next items are sent

### Requirement: An item input of call-tools waits for the construct

For `constructs/start`, an item `input` SHALL wait until the entry has `startSeq` equal to the `seq` and the status `running` or `failed` (`failed` gives an error line with the message); when the applied entry has a different `startSeq`, the line is at once `error: The construct play already runs.` For `constructs/stop`, it SHALL wait until the status is `stopped` or `failed`. Each wait SHALL have a limit of 40 seconds.

#### Scenario: A construct that does not start in time

- **WHEN** the entry of `play` does not have the status `running` or `failed` 40 seconds after an item `constructs/start`
- **THEN** the line of the item is an error that names the construct, and the next items are sent

#### Scenario: A stop waits for the construct

- **WHEN** the calls file holds the item `constructs/start` of `play`, the item `constructs/stop` of `play`, and a call of `readGame`
- **THEN** the line of `readGame` is the error `The game does not run. Ask the designer to press Run, and then call readGame again.`

### Requirement: An item input of call-tools waits for the send

For `constructs/send`, an item `input` SHALL wait for the `lastSend` of that input, and print an error line when its result is not `ok`. The wait SHALL have a limit of 40 seconds.

#### Scenario: A start, ticks, and a pause

- **WHEN** the calls file holds `{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}` and then three items `constructs/send` with `time/advance`
- **THEN** each line is `ok`, and after the last line the state of `play` has `ticks` `3`

#### Scenario: A send that the construct refuses

- **WHEN** an item `constructs/send` holds an input that `play` refuses
- **THEN** the line of the item starts with `wishem: call <n> input: error:` and holds the problem, and the next items are sent

### Requirement: The start script keeps the time record of each wish

The start script SHALL write the time record of each wish to `.wishem/wish-times/<wish>.json` of the workbench model folder, as JSON with `version` 1. It SHALL write a temporary file and rename it. After each write, it SHALL remove the oldest files by modification time until the folder holds at most 200 record files.

#### Scenario: A wish ends

- **WHEN** a wish of the scripted adapter ends with 3 tool calls
- **THEN** the file `.wishem/wish-times/<wish>.json` of the model folder holds `version` 1, the wish ID, the totals, and 3 call rows

#### Scenario: The folder holds 200 records

- **WHEN** the folder holds 200 record files, and one more wish ends
- **THEN** the folder holds 200 record files, and the oldest file is gone

### Requirement: A failed write of a time record does not stop the workbench

When the write of a time record fails, the start script SHALL write the line `wishem: .wishem/wish-times/<wish>.json cannot be written: <message>`, and the workbench SHALL go on. The next wish SHALL try to write again.

#### Scenario: The folder cannot be made

- **WHEN** `.wishem/wish-times` of the model folder is a file and not a folder, and a wish ends
- **THEN** the terminal gets the line `wishem: .wishem/wish-times/<wish>.json cannot be written: <message>`, and the wish entry has its end status

### Requirement: The option --project names the project root

The start script SHALL take the option `--project <folder>` (`project: { root }` of `WorkbenchOptions`). The option SHALL need `--product`. With it, the start script SHALL add the part `build` with the name of the folder, and SHALL attach the build runner. Without it, the start script SHALL add no part `build` and no build runner.

#### Scenario: A project

- **WHEN** the start script runs with `--product my-game/product/model --project my-game`
- **THEN** the part `build` has the project `my-game`

#### Scenario: A project with no product

- **WHEN** the start script runs with `--project my-game` and no `--product`
- **THEN** it prints `wishem: --project needs --product`, serves no page, and stops with a non-zero exit code

### Requirement: A failed check of the product scripts does not stop the start

When the check of `--product-scripts` fails, the start script SHALL print the line of the problem, then `wishem: the workbench starts with this problem; the problems panel shows it`, and SHALL start the workbench. A fault of the workbench scripts (`--scripts`) SHALL still stop the start.

#### Scenario: A sidecar with no prop map

- **WHEN** a person runs the script with `--product-scripts` and a folder in which `Count.script.json` has no prop map
- **THEN** the command prints `wishem: the product scripts are not correct: Count.script.json: the sidecar has no prop map. Run the generator to write it.`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`

### Requirement: A product model that is not correct does not stop the start

When the product model is not correct at the start, the script SHALL print each problem, then `wishem: product: the model is not correct, so the product is empty until its files are correct`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and SHALL serve the page. A product folder that does not exist, and a workbench model that is not correct, SHALL stop the start.

#### Scenario: The lines of the start

- **WHEN** a person runs the script with `--product` and a product folder whose `state.json` is not valid JSON
- **THEN** the line `wishem: the workbench starts with this problem; the problems panel shows it` comes after the problem and before `wishem: workbench at <address>`

### Requirement: The product loads after a repair with no restart

While the workbench runs with a product model that is not correct, a save that makes the product model folder correct SHALL load the model in 5 seconds, with no restart and no reload of the page. The script SHALL print `wishem: product: the model is correct: <counts>`. The run of the product SHALL then work.

#### Scenario: A repair of state.json

- **WHEN** the workbench started with a `state.json` of the product that is not valid JSON, and the person saves a correct `state.json`
- **THEN** in 5 seconds the part `product` holds the entities of the file, the part `product-load` is `{ "loaded": true }`, the part `problems` has no key `model`, and `constructs/start` with `play` gives a running product construct

### Requirement: A wish cannot change a product that is not loaded

While the part `product-load` is `{ "loaded": false }`, a tool call of the agent that changes the product model SHALL get an error whose text starts with `The store refused the change.` and holds `The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.` No file of the product model folder SHALL change.

#### Scenario: addEntity with call-tools

- **WHEN** a person runs `call-tools.ts` with a product whose `state.json` is not valid JSON and a file with one call of `addEntity` with the target `product`
- **THEN** the line of the result starts with `wishem: call 1 addEntity: error: The store refused the change.` and holds that text, and the bytes of each file of the product model folder are the same as before the start

#### Scenario: A play test of a held product

- **WHEN** the part `product-load` is `{ "loaded": false }` and the agent calls `playTest`, `keepPlayTest`, or `runPlayTests`
- **THEN** the result is an error with the text `The model of the product on the disk is not correct. Repair the file, then press Run.`, no construct starts, and no file of the product model folder changes

### Requirement: The start script starts the code check of the product after the page

With a product, the start script SHALL start the code check of the product scripts and views (`wishem/workbench/code-check-problems`) after the page server listens, and SHALL print `wishem: workbench at <address>` before the first check ends. The stop SHALL end the code check before the construct closes. `wishem workbench` SHALL get the same check through `startWorkbench`.

#### Scenario: A product with a type error

- **WHEN** a person runs the script with `--product` and `--product-scripts`, and `Color.ts` has a type error
- **THEN** the command prints `wishem: workbench at <address>`, and in 30 seconds the part `problems` holds the row of `Color.ts` under the key `check`

#### Scenario: No product

- **WHEN** a person runs the script with no `--product`
- **THEN** no code check of the product runs, and the part `problems` has no key `check`

### Requirement: The page server gives the guide of the project

The page server SHALL answer `GET` and `HEAD` of `/@wishem/guide` with the file `PROJECT-GUIDE.md` of the project root of `--project`, as `text/plain; charset=utf-8` with `Cache-Control: no-store`, and read it at each request. With no `--project`, or no such file, it SHALL answer 404 with the text `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.` A different method SHALL get 405. No answer SHALL hold an absolute path.

#### Scenario: The guide of a project

- **WHEN** the workbench runs with `--project my-game`, and `my-game/PROJECT-GUIDE.md` exists, and the page requests `/@wishem/guide`
- **THEN** the answer is 200 with the bytes of `my-game/PROJECT-GUIDE.md` and the type `text/plain; charset=utf-8`

#### Scenario: A changed guide

- **WHEN** a person changes `PROJECT-GUIDE.md` while the workbench runs, and requests `/@wishem/guide` again
- **THEN** the answer holds the new text, with no restart

#### Scenario: A project with no guide

- **WHEN** the workbench runs with no `--project`, or the project root has no `PROJECT-GUIDE.md`
- **THEN** the answer is 404 with the text `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.`

#### Scenario: A different method

- **WHEN** a client sends `POST /@wishem/guide`
- **THEN** the answer is 405, and no file changes
