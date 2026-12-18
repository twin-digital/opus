// Starts the workbench for the browser tests, on a copy of the model folder in `.e2e-model/`.
// Usage: node e2e-server.ts [--product | --run | --list | --refs | --refs-write | --scripts | --stage-send | --bytes | --import | --agent-ring | --write-tools | --wish-box | --type-panel | --asset-list | --image-list | --stage-fit | --type-edit | --code-edit | --new-code | --input-map | --run-keys | --stage-keys | --stage-select | --packages | --agent-packages | --session-errors | --secrets | --project-views | --tasks | --task-wish | --names | --problems | --bad-model | --problem-selection | --problem-filters | --view-problems | --run-problems | --code-check | --tool-tabs | --project-build | --guide-walk] [--port <number>] [--model-copy <folder>] [--tasks-root <folder>] [--tasks-fixture tasks-status|tasks-milestone|motion|run-asset] [--names-root <folder>] [--build-root <folder>] [--hold-build <file>] [--hold-code-check] [--service <URL>]
// With `--product`, the workbench mounts a copy of the sample product from `.e2e-product/`, and its model is in
// `.e2e-product-model/`.
// With `--list`, the workbench mounts a copy of the fixture product `tests/fixtures/list-product` (a deck of cards) from
// `.e2e-list-product/`, and its model is in `.e2e-list-model/`.
// With `--refs`, the workbench model is the base model with the fixture `tests/fixtures/refs/model` in `.e2e-refs-model/`,
// and the product is the sample product with the fixture `tests/fixtures/refs/product` in `.e2e-refs-product/`.
// With `--refs-write`, the workbench model is the base model with the fixture `tests/fixtures/refs-write/model` in
// `.e2e-refs-write-model/`. The workbench scripts are the fixture `scripts` in `.e2e-refs-write-scripts/`. The product
// is the sample product with the fixture `product` in `.e2e-refs-write-product/`, its scripts with the fixture
// `product-scripts` are in `.e2e-refs-write-product-scripts/`, and its views with the fixture `product-views` are in
// `.e2e-refs-write-views/`.
// With `--bytes`, the workbench mounts the fixture product `tests/fixtures/bytes/product` (PNG and SVG assets) from
// `.e2e-bytes-product/`, and its model is in `.e2e-bytes-model/`. The scripts of the sample product are copied to
// `.e2e-bytes-scripts/` and its view files (no test file) to `.e2e-bytes-views/`, as for `--run`. The path
// `/__bytes-requests` answers the number of requests that reached the server for `/bytes/` and
// `/constructs/<id>/bytes/`.
// With `--import`, the workbench is the base model with the fixture `tests/fixtures/import/model` in `.e2e-import-model/`,
// and the product is the sample product with the fixture `tests/fixtures/import/product` (a type `Sound`, a `Sprite`,
// and the asset of `RING`) in `.e2e-import-product/`. The scripts and the views of the sample product are copied to
// `.e2e-import-scripts/` and `.e2e-import-views/`, as for `--bytes`.
// With `--agent-ring`, the workbench mounts a copy of the sample product in a new folder `.e2e-agent-ring-product-<id>/`, and its
// model is in `.e2e-agent-ring-model/`. The scripts and the views of the sample product are copied to
// `.e2e-agent-ring-scripts/` and `.e2e-agent-ring-views/`, as for `--bytes`. After the start, the server sends the calls of
// `tests/fixtures/asset-calls.json` through a client of the tool server, in its own process. The path `/__agent-ring-seqs`
// waits for the last call and answers the `seq` of calls 4 and 10, the hashes of calls 2 and 9, and the product folder.
// With `--write-tools`, the workbench is the base model in `.e2e-write-tools-model/`, and the product is a copy of the sample
// product in a new folder `.e2e-write-tools-product-<id>/`. The scripts and the views of the sample product (no test file) are
// copied to new folders `.e2e-write-tools-scripts-<id>/` and `.e2e-write-tools-views-<id>/`. After the start, the server sends
// the calls of `tests/fixtures/write-tools/write.json` through a client of the tool server, in its own process. The path
// `/__write-tools-seqs` waits for the last call and answers the `seq` of call 1.
// With `--wish-box`, the workbench is the base model in a new folder `.e2e-wish-box-model-<id>/`, and the product is a copy of
// the sample product in `.e2e-wish-box-product-<id>/`. The scripts and the views of the sample product (no test file) are
// copied to `.e2e-wish-box-scripts-<id>/` and `.e2e-wish-box-views-<id>/`. The agent is `createWishBoxAdapter` with the
// scripts of `tests/fixtures/wish-box/scripts.json`. The path `/__wish-requests` answers `{ folders, requests }`: the four
// folders and each request that the adapter got, with no `tools` field. The path `/__wish-box-syncs?path=<path>&count=<n>`
// answers when `n` code syncs took the path.
// With `--problems`, the workbench model is the base model in `.e2e-problems-model-<id>/`, and the product model is the
// fixture `tests/fixtures/problems/model` (the types `Health` and `Coin`, and two entities) in
// `.e2e-problems-product-<id>/`. The route `/__problems-folders` gives the folder of the product.
// With `--type-panel`, the server is `--wish-box` with its own folders `.e2e-type-panel-{model,product,scripts,views}-<id>/`
// and the scripts of `tests/fixtures/type-panel/scripts.json`. The model of the product gets the entity of
// `tests/fixtures/type-panel/entity.json` (a Sprite component with no value). It has the same two routes.
// With `--bad-model`, the workbench model is the base model in `.e2e-bad-model-model-<id>/`, and the product model is the
// fixture `tests/fixtures/problems/model` with the comma of line 17 of `state.json` removed (the problem is at 18:5) in
// `.e2e-bad-model-product-<id>/`. The route `/__bad-model-folders` gives the folder of the product.
// With `--problem-selection`, the workbench mounts a copy of the sample product (model, scripts, and React views) in
// the folders `.e2e-problem-selection-{model,product,scripts,views}-<id>/`. The product gets the definition and the
// entity of `tests/fixtures/problem-selection/additions.json`. After the start, the server sets the rows of
// `tests/fixtures/problem-selection/problems.json` under the key `fixture` of the problem list. The path
// `/__problem-selection-clear` sets the rows of the key to `[]`.
// With `--problem-filters`, the setup is the same, with the folders `.e2e-problem-filters-{model,product,scripts,views}-<id>/`
// and the files in `tests/fixtures/problem-filters/`. It has no clear path.
// With `--asset-list`, the workbench model is the base model with the fixture `tests/fixtures/asset-list/model` (the types
// `Image` and `Generator`, a `Generator` entity whose `outputs` holds `first` and `second`, and three image assets with
// their asset files) in a new folder `.e2e-asset-list-model-<id>/`. The product is a copy of the sample product in a new
// folder `.e2e-asset-list-product-<id>/`.
// With `--image-list`, the workbench model is the base model with the fixture `tests/fixtures/image-list/model` (the types
// `Image`, `Still`, and `Step`, the entities `still`, `snap`, and `select`, and two image assets with their asset files)
// in a new folder `.e2e-image-list-model-<id>/`. The product is a copy of the sample product in a new folder
// `.e2e-image-list-product-<id>/`.
// With `--stage-fit`, the server is `--wish-box` with its own folders `.e2e-stage-fit-{model,product,scripts,views}-<id>/`
// and the scripts of `tests/fixtures/wish-box/scripts.json`. It has the same two routes.
// With `--tool-tabs`, the server is `--wish-box` with its own folders `.e2e-tool-tabs-{model,product,scripts,views}-<id>/`
// and the scripts of `tests/fixtures/tool-tabs/scripts.json`. The workbench model is the base model with the fixture
// `tests/fixtures/tool-tabs/model` (one entity for each tool), and the workbench views are the fixture `views` in
// `.e2e-tool-tabs-wb-views/`. It has the same two routes.
// With `--type-edit`, the server is `--wish-box` with its own folders `.e2e-type-edit-{model,product,scripts,views}-<id>/`
// and the scripts of `tests/fixtures/wish-box/scripts.json`. It has the same two routes.
// With `--code-edit`, the server is `--type-edit` with its own folders `.e2e-code-edit-{model,product,scripts,views}-<id>/`.
// With `--new-code`, the server is `--type-edit` with its own folders `.e2e-new-code-{model,product,scripts,views}-<id>/`. The
// product is the fixture `tests/fixtures/new-code/model` (the types `Player`, `Health bar`, and `Health-bar`, and two
// entities with `Player`). The folders of the scripts and the views are empty.
// With `--input-map`, the server is `--wish-box` with its own folders `.e2e-input-map-{model,product,scripts,views}-<id>/`
// and the scripts of `tests/fixtures/input-map/scripts.json`. The product is a copy of the fixture `input-map` of the
// sample product, with no `Runner.input.json`. It has the same two routes.
// With `--run-keys`, the server is `--input-map` with its own folders `.e2e-run-keys-{model,product,scripts,views}-<id>/`.
// With `--stage-keys`, the server is `--input-map` with its own folders `.e2e-stage-keys-{model,product,scripts,views}-<id>/`.
// The view `Runner.tsx` is `tests/fixtures/stage-keys/RunnerA.tsx` (a button `Move` that reads the keys, and a button `Jump`).
// The product has no input map.
// With `--stage-select`, the server is `--input-map` with its own folders `.e2e-stage-select-{model,product,scripts,views}-<id>/`.
// The product model, the scripts, and the views are the fixture `tests/fixtures/stage-select/` (the entity Player with two views,
// and the entity Coin at 200, 120). The scripts of the adapter are those of the fixture `input-map`.
// With `--packages`, the workbench is the base model in a new folder `.e2e-packages-model-<id>/`, and the product is a copy of
// the sample product in `.e2e-packages-product-<id>/`. The scripts and the views of the sample product (no test file) are
// copied to `.e2e-packages-scripts-<id>/` and `.e2e-packages-views-<id>/`. The project of the packages (the two
// `package.json` files, the lockfile, and `node_modules`) is in `.e2e-packages-project-<id>/`. The install is a fake: it
// reads the two `package.json` files, links each package that they list in `node_modules` with the version of the range
// (`latest` gives 1.0.0), writes `pnpm-lock.yaml`, and fails for the name `missing`. The path `/__packages-hold` makes each
// next install wait, and `/__packages-release` ends the wait. The path `/__packages-info` answers `{ folders, installs }`:
// the folders and the `force` flag of each install.
// With `--agent-packages`, the server is `--packages` with its own folders `.e2e-agent-packages-{model,product,views,project}-<id>/`,
// the product scripts in `product/scripts/` of the project folder, the scripted adapter of the wish box with the scripts of `tests/fixtures/agent-packages/scripts.json`, and a fake `view`
// of the registry (`typed`, `with-script`, and `noise`; each other name gives a failed view). The fake install also writes
// `index.d.ts` for each package. It has the routes of `--packages`.
// Each server sets the start option `sessions` to a new folder `.e2e-<mode>-sessions-<id>/`, which the server removes at
// its end, so that the route of the shown errors answers. With `--session-errors`, the server is `--packages`. The path `/@wishem/e2e/session-log` answers
// `{ file, lines }`: the file of the session log of this run and its lines, parsed. Only this server serves the path.
// With `--secrets`, the workbench is the base model with the fixture `tests/fixtures/secrets/workbench/model` in
// `.e2e-secrets-model/`, and its scripts are the fixture `scripts` in `.e2e-secrets-scripts/`. The product is a copy of the
// sample product in `.e2e-secrets-product/`, so that the page shows the product panel with the select Model. The path
// `/__secrets-info` answers `{ file }`, the secret store of the server.
// With `--project-views`, the workbench model is the fixture `tests/fixtures/project-views/model` in
// `.e2e-project-views-model/`, and the project views are the fixture `views` in `.e2e-project-views-views/`. Each start
// removes both folders and makes them again. No scripts run. `.e2e-project-views-wb-views/` stays empty.
// With `--tasks`, the workbench runs a project (a workbench and a product with their models, scripts, and views) in the
// folder of `--tasks-root`, or in a new folder `.e2e-tasks-<id>/`. `--tasks-fixture` selects the fixture of the folder
// `tests/fixtures/`: `tasks-status` (default), `tasks-milestone`, which uses the product of `tasks-status`, or `motion`, which has its own
// product (a moving ball), or `run-asset`, which has its own product (a task that adds an asset) and the workbench of
// `tasks-status`. The server
// copies the fixture only when the folder has no `workbench/model/state.json`, and overwrites no file.
// The secret store is `store/secrets.json` of that folder. The server does not remove the folder of `--tasks-root`.
// `playwright.config.ts` starts no server of this mode: each spec starts its own.
// With `--task-wish`, the workbench model is the fixture `tests/fixtures/task-wish/wb` (no definition) in a new folder
// `.e2e-task-wish-model-<id>/`, its scripts and views are in the empty folders `.e2e-task-wish-scripts-<id>/` and
// `.e2e-task-wish-views-<id>/`, and the product is a copy of the model of the sample product in
// `.e2e-task-wish-product-<id>/`. The agent is `createWishBoxAdapter` with `tests/fixtures/task-wish/wishes.json`, with
// the URL of `--service` (an image service, necessary) in place of `<SERVICE>`. It has the routes of `--wish-box`.
// `playwright.config.ts` starts no server of this mode: its spec starts its own.
// With `--names`, the workbench model is `workbench/model` and the product model is `product/model` of the folder of
// `--names-root`, or of a new folder `.e2e-names-<id>/`. The server copies the fixture `tests/fixtures/names` only when
// the folder has no `product/model/state.json`, and overwrites no file. It does not remove the folder of
// `--names-root`. No product scripts and no product views run. `playwright.config.ts` starts no server of this mode:
// its spec starts its own.
// With `--project-build`, the workbench runs the project `my-game` in `<root>/my-game`, with `<root>` the folder of
// `--build-root`, or a new folder `.e2e-project-build-<id>/`. The server copies the fixture `tests/fixtures/project-build/my-game`
// when the folder has no `product/model/state.json`, and the model of the base workbench to `workbench/model` when it
// has no `state.json`. It overwrites no file and does not remove the folder of `--build-root`. The product has its
// scripts and its views, the workbench runs no script, and the page has the part `build`. With `--hold-build <file>`,
// each build waits until the file exists before it starts. An export uses a fake Electron release and a cache of its own,
// in a new folder `.e2e-project-build-electron-<id>/`. `playwright.config.ts` starts no server of this mode: each spec
// starts its own.
// With `--guide-walk`, the workbench runs a new project `my-game` in `<root>/my-game`, with `<root>` a new folder
// `.e2e-guide-walk-<id>/`. The server copies the fixture `tests/fixtures/guide-walk/my-game` (the product model that
// `wishem new` writes, with no entity), makes the folders `product/scripts` and `product/views/react`, and copies the
// model of the base workbench to `workbench/model`. The workbench runs no script. `playwright.config.ts` starts no server
// of this mode: `tests/guide-walk.guide.spec.ts` starts its own.
// Each other mode has its own secret store in a new folder `.e2e-<mode>-secrets-<id>/`.
// Each mode has its own Vite cache in a new folder `.e2e-<mode>-vite-cache-<id>/`.
// A folder with `<id>` in its name is new for each start. The server removes it when it ends, also when the start fails
// or SIGINT or SIGTERM arrives during the start. It prints `e2e-server: new folder <path>` for each one.
// With `--run`, the workbench mounts a copy of the sample product from `.e2e-run-product/`, with the scripts of the
// sample product copied to `.e2e-run-scripts/` and its view files (no test file) copied to `.e2e-run-views/`, which
// ESLint ignores, and its model is in `.e2e-run-model/`.
// With `--view-problems`, the workbench mounts a copy of the sample product (as `--run`) from the folders
// `.e2e-view-problems-{product,scripts,views,model}/`. Each start makes them again, and the server removes them when it stops.
// With `--code-check`, the workbench mounts the fixture `tests/fixtures/code-check/` (the scripts `Color` and `Count`,
// the views `Count` and `ClearColor`) from the folders `.e2e-code-check-{model,product,scripts,views}/`. Each start makes
// them again, and the server removes them when it stops. With `--hold-code-check`, the first `checkCode` of the code check
// source waits until a request of `/__code-check-release`.
// With `--scripts`, the workbench runs the scripts of the base workbench from a copy in `.e2e-scripts/`, and its model is
// in `.e2e-scripts-model/`.
// With `--run-problems`, the workbench mounts the product of the fixture `tests/fixtures/run-problems/` (the types `Bomb`,
// `Job`, and `Wait`) from the new folders `.e2e-run-problems-{model,product,scripts,views}-<id>/`. The route
// `/__run-problems-folders` answers the four folders.
// Each server has its own folder of workbench views, empty except with `--tool-tabs`, in `.e2e-<mode>-wb-views/` (the page draws the built-in views
// of `src/views/` itself), made new at each start, with the mode `base`,
// `product`, `list`, `refs`, `refs-write`, `scripts`, `stage`, `bytes`, `import`, `agent-ring`, `write-tools`, `wish-box`, `type-panel`, `stage-fit`, `type-edit`, `code-edit`, `new-code`, `input-map`, `run-keys`, `stage-keys`, `stage-select`, `asset-list`, `image-list`, `packages`, `agent-packages`, `secrets`, `project-views`, `tasks`, `task-wish`, `names`, `problems`, `bad-model`, `problem-selection`, `problem-filters`, `view-problems`, `run-problems`, `tool-tabs`, `project-build`, `guide-walk`, or `run`.
// The server stops when the process of `WISHEM_E2E_RUNNER_PID` (the test runner) ends.
// With `--stage-send`, the workbench mounts a copy of the sample product from `.e2e-stage-product/`, with the scripts
// and the views of the sample product copied to `.e2e-stage-scripts/` and `.e2e-stage-views/`, and the fixture files of
// `tests/fixtures/stage-send/` (a handler `reset` and a view with a button) copied over `Count.ts` and `Count.tsx`. Its
// model is in `.e2e-stage-model/`.
import type { Plugin } from 'vite'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { createCodeChecker, type CodeChecker } from '@thrashplay/wishem-agent'
import type { ProductProblem } from '@thrashplay/wishem-core'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import type { CodeSync } from '@thrashplay/wishem-host-nodejs'
import { ensurePackageFolders } from '@thrashplay/wishem-scripts/node'
import { FOLDER_LINE } from '../tests/server-cleanup.ts'
import { createWishBoxAdapter, type KeptRequest, type WishBoxScripts } from '../tests/wish-box-agent.ts'
import { addPackage, makeLayout } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { callThroughClient, parseCalls } from './call-tools.ts'
import { watchRunner } from './runner-watch.ts'

const { values } = parseArgs({
  options: {
    product: { type: 'boolean' },
    run: { type: 'boolean' },
    list: { type: 'boolean' },
    refs: { type: 'boolean' },
    'refs-write': { type: 'boolean' },
    scripts: { type: 'boolean' },
    'stage-send': { type: 'boolean' },
    bytes: { type: 'boolean' },
    import: { type: 'boolean' },
    'agent-ring': { type: 'boolean' },
    'write-tools': { type: 'boolean' },
    'wish-box': { type: 'boolean' },
    'type-panel': { type: 'boolean' },
    'asset-list': { type: 'boolean' },
    'image-list': { type: 'boolean' },
    'stage-fit': { type: 'boolean' },
    'type-edit': { type: 'boolean' },
    'code-edit': { type: 'boolean' },
    'new-code': { type: 'boolean' },
    'tool-tabs': { type: 'boolean' },
    'input-map': { type: 'boolean' },
    'run-keys': { type: 'boolean' },
    'stage-keys': { type: 'boolean' },
    'stage-select': { type: 'boolean' },
    packages: { type: 'boolean' },
    'agent-packages': { type: 'boolean' },
    'session-errors': { type: 'boolean' },
    secrets: { type: 'boolean' },
    'project-views': { type: 'boolean' },
    'view-problems': { type: 'boolean' },
    'run-problems': { type: 'boolean' },
    'code-check': { type: 'boolean' },
    'hold-code-check': { type: 'boolean' },
    tasks: { type: 'boolean' },
    'tasks-root': { type: 'string' },
    'tasks-fixture': { type: 'string' },
    'task-wish': { type: 'boolean' },
    service: { type: 'string' },
    names: { type: 'boolean' },
    problems: { type: 'boolean' },
    'bad-model': { type: 'boolean' },
    'problem-selection': { type: 'boolean' },
    'problem-filters': { type: 'boolean' },
    'names-root': { type: 'string' },
    'project-build': { type: 'boolean' },
    'guide-walk': { type: 'boolean' },
    'build-root': { type: 'string' },
    'hold-build': { type: 'string' },
    port: { type: 'string' },
    'model-copy': { type: 'string' },
  },
})
const withStageSend = values['stage-send'] === true
const withRefsWrite = values['refs-write'] === true
const withBytes = values.bytes === true
const withImport = values.import === true
const withAgentRing = values['agent-ring'] === true
const withWriteTools = values['write-tools'] === true
const withWishBox = values['wish-box'] === true
const withTypePanel = values['type-panel'] === true
const withAssetList = values['asset-list'] === true
const withImageList = values['image-list'] === true
const withStageFit = values['stage-fit'] === true
const withTypeEdit = values['type-edit'] === true
const withCodeEdit = values['code-edit'] === true
const withNewCode = values['new-code'] === true
const withToolTabs = values['tool-tabs'] === true
const withInputMap = values['input-map'] === true
const withRunKeys = values['run-keys'] === true
const withStageKeys = values['stage-keys'] === true
const withStageSelect = values['stage-select'] === true
/**
 * The modes with the product of the fixture `input-map`.
 */
const withInputMapFixture = withInputMap || withRunKeys || withStageKeys || withStageSelect
const withSessionErrors = values['session-errors'] === true
const withPackages = values.packages === true || withSessionErrors
const withAgentPackages = values['agent-packages'] === true
const withSecrets = values.secrets === true
const withProjectViews = values['project-views'] === true
const withViewProblems = values['view-problems'] === true
const withRunProblems = values['run-problems'] === true
const withCodeCheck = values['code-check'] === true
const withTasks = values.tasks === true
const withTaskWish = values['task-wish'] === true
const withNames = values.names === true
const withProblems = values.problems === true
const withBadModel = values['bad-model'] === true
const withProblemSelection = values['problem-selection'] === true
const withProblemFilters = values['problem-filters'] === true
const withProjectBuild = values['project-build'] === true
const withGuideWalk = values['guide-walk'] === true
const refuse = (line: string): never => {
  console.log(line)
  process.exit(2)
}
const tasksFixture = values['tasks-fixture'] ?? 'tasks-status'
if (!['tasks-status', 'tasks-milestone', 'motion', 'run-asset'].includes(tasksFixture)) {
  refuse('e2e-server: --tasks-fixture must be tasks-status, tasks-milestone, motion, or run-asset')
}
if (values['tasks-fixture'] !== undefined && !withTasks) {
  refuse('e2e-server: --tasks-fixture needs --tasks')
}
if (withTaskWish && values.service === undefined) {
  refuse('e2e-server: --task-wish needs --service')
}
/**
 * The modes with the fake install of the packages.
 */
const withPackageProject = withPackages || withAgentPackages
/**
 * The modes that run the adapter of the wish box on the sample product and its code.
 */
const withProductAdapter =
  withWishBox || withTypePanel || withStageFit || withTypeEdit || withCodeEdit || withNewCode || withToolTabs
/**
 * The modes that run the adapter of the wish box with its routes.
 */
const withWishAdapter = withProductAdapter || withTaskWish || withInputMapFixture
const withRun = values.run === true || withStageSend || withRefsWrite || withViewProblems
const withProductCode =
  withRun ||
  withBytes ||
  withImport ||
  withAgentRing ||
  withWriteTools ||
  withProductAdapter ||
  withPackageProject ||
  withInputMapFixture ||
  withProblemSelection ||
  withProblemFilters ||
  withRunProblems ||
  withCodeCheck
/**
 * The fixture `input-map` of the sample product.
 */
const inputMapFixture = resolve(import.meta.dirname, '..', '..', 'sample-product', 'fixtures', 'input-map')
const withList = values.list === true
const withRefs = values.refs === true
const withScripts = values.scripts === true
const withProduct =
  values.product === true ||
  withRun ||
  withList ||
  withRefs ||
  withBytes ||
  withImport ||
  withAgentRing ||
  withWriteTools ||
  withWishAdapter ||
  withAssetList ||
  withProblems ||
  withBadModel ||
  withProblemSelection ||
  withProblemFilters ||
  withSecrets ||
  withImageList ||
  withPackageProject ||
  withRunProblems ||
  withCodeCheck

/**
 * The port of the page. `playwright.config.ts` gives it with `--port`. Default: the system selects a port.
 */
const PAGE_PORT = Number(values.port ?? 0)
const root = resolve(import.meta.dirname, '..')
// A signal during the setup or the start stops the workbench when the start ends.
const state: { requested: boolean; run?: () => void } = { requested: false }
const stop = () => {
  if (state.requested) {
    return
  }
  process.exitCode = 0 // Vite keeps an exit code that is set
  state.requested = true
  state.run?.()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
watchRunner(Number(process.env.WISHEM_E2E_RUNNER_PID))
// The new folders of this start. The server removes them when it ends, also when the start fails.
const newFolders: string[] = []
process.on('exit', () => {
  for (const folder of newFolders) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})
const owned = (folder: string) => {
  newFolders.push(folder)
  console.log(`${FOLDER_LINE}${folder}`)
  return folder
}
// The folder of the project of `--tasks`, with the folders of its two sides.
const tasksRoot =
  !withTasks ? ''
  : values['tasks-root'] !== undefined ? resolve(values['tasks-root'])
  : owned(await mkdtemp(resolve(root, '.e2e-tasks-')))
const tasksFolders = {
  model: resolve(tasksRoot, 'workbench', 'model'),
  scripts: resolve(tasksRoot, 'workbench', 'scripts'),
  views: resolve(tasksRoot, 'workbench', 'views'),
  product: resolve(tasksRoot, 'product', 'model'),
  productScripts: resolve(tasksRoot, 'product', 'scripts'),
  productViews: resolve(tasksRoot, 'product', 'views'),
}
// The folder of the project of `--names`, with the model folders of its two sides.
const namesRoot =
  !withNames ? ''
  : values['names-root'] !== undefined ? resolve(values['names-root'])
  : owned(await mkdtemp(resolve(root, '.e2e-names-')))
const namesFolders = {
  model: resolve(namesRoot, 'workbench', 'model'),
  product: resolve(namesRoot, 'product', 'model'),
}
// The folder of the project `my-game` of `--project-build`.
const projectBuildRoot =
  !withProjectBuild ? '' : (
    resolve(
      values['build-root'] !== undefined ?
        resolve(values['build-root'])
      : owned(await mkdtemp(resolve(root, '.e2e-project-build-'))),
      'my-game',
    )
  )
const projectBuildFolders = {
  model: resolve(projectBuildRoot, 'workbench', 'model'),
  product: resolve(projectBuildRoot, 'product', 'model'),
  productScripts: resolve(projectBuildRoot, 'product', 'scripts'),
  productViews: resolve(projectBuildRoot, 'product', 'views', 'react'),
}
// The folder of the project `my-game` of `--guide-walk`.
const guideWalkRoot = !withGuideWalk ? '' : resolve(owned(await mkdtemp(resolve(root, '.e2e-guide-walk-'))), 'my-game')
const guideWalkFolders = {
  model: resolve(guideWalkRoot, 'workbench', 'model'),
  product: resolve(guideWalkRoot, 'product', 'model'),
  productScripts: resolve(guideWalkRoot, 'product', 'scripts'),
  productViews: resolve(guideWalkRoot, 'product', 'views', 'react'),
}
// The export of `--project-build` uses a fake release and its own cache, so that no test downloads Electron.
if (withProjectBuild) {
  const folder = owned(await mkdtemp(resolve(root, '.e2e-project-build-electron-')))
  const { writeFakeRelease } = await import('@thrashplay/wishem-windows-export/testing')
  const file = resolve(folder, 'release.json')
  await writeFile(file, JSON.stringify(await writeFakeRelease(folder)))
  process.env.WISHEM_TEST_ELECTRON_RELEASE = file
  process.env.WISHEM_ELECTRON_CACHE = resolve(folder, 'cache')
}
const wishBoxFolders = {
  model: withWishBox ? owned(await mkdtemp(resolve(root, '.e2e-wish-box-model-'))) : '',
  product: withWishBox ? owned(await mkdtemp(resolve(root, '.e2e-wish-box-product-'))) : '',
  scripts: withWishBox ? owned(await mkdtemp(resolve(root, '.e2e-wish-box-scripts-'))) : '',
  views: withWishBox ? owned(await mkdtemp(resolve(root, '.e2e-wish-box-views-'))) : '',
}
const typePanelFolders = {
  model: withTypePanel ? owned(await mkdtemp(resolve(root, '.e2e-type-panel-model-'))) : '',
  product: withTypePanel ? owned(await mkdtemp(resolve(root, '.e2e-type-panel-product-'))) : '',
  scripts: withTypePanel ? owned(await mkdtemp(resolve(root, '.e2e-type-panel-scripts-'))) : '',
  views: withTypePanel ? owned(await mkdtemp(resolve(root, '.e2e-type-panel-views-'))) : '',
}
const assetListFolders = {
  model: withAssetList ? owned(await mkdtemp(resolve(root, '.e2e-asset-list-model-'))) : '',
  product: withAssetList ? owned(await mkdtemp(resolve(root, '.e2e-asset-list-product-'))) : '',
}
const problemsFolders = {
  model: withProblems ? owned(await mkdtemp(resolve(root, '.e2e-problems-model-'))) : '',
  product: withProblems ? owned(await mkdtemp(resolve(root, '.e2e-problems-product-'))) : '',
}
const badModelFolders = {
  model: withBadModel ? owned(await mkdtemp(resolve(root, '.e2e-bad-model-model-'))) : '',
  product: withBadModel ? owned(await mkdtemp(resolve(root, '.e2e-bad-model-product-'))) : '',
}
const problemSelectionFolders = {
  model: withProblemSelection ? owned(await mkdtemp(resolve(root, '.e2e-problem-selection-model-'))) : '',
  product: withProblemSelection ? owned(await mkdtemp(resolve(root, '.e2e-problem-selection-product-'))) : '',
  scripts: withProblemSelection ? owned(await mkdtemp(resolve(root, '.e2e-problem-selection-scripts-'))) : '',
  views: withProblemSelection ? owned(await mkdtemp(resolve(root, '.e2e-problem-selection-views-'))) : '',
}
const problemFiltersFolders = {
  model: withProblemFilters ? owned(await mkdtemp(resolve(root, '.e2e-problem-filters-model-'))) : '',
  product: withProblemFilters ? owned(await mkdtemp(resolve(root, '.e2e-problem-filters-product-'))) : '',
  scripts: withProblemFilters ? owned(await mkdtemp(resolve(root, '.e2e-problem-filters-scripts-'))) : '',
  views: withProblemFilters ? owned(await mkdtemp(resolve(root, '.e2e-problem-filters-views-'))) : '',
}
// The folders of `--view-problems`: made again at each start, removed at the stop.
const viewProblemsFolders = {
  model: withViewProblems ? owned(resolve(root, '.e2e-view-problems-model')) : '',
  product: withViewProblems ? owned(resolve(root, '.e2e-view-problems-product')) : '',
  scripts: withViewProblems ? owned(resolve(root, '.e2e-view-problems-scripts')) : '',
  views: withViewProblems ? owned(resolve(root, '.e2e-view-problems-views')) : '',
}
// The folders of `--code-check`: made again at each start, removed at the stop.
const codeCheckFolders = {
  model: withCodeCheck ? owned(resolve(root, '.e2e-code-check-model')) : '',
  product: withCodeCheck ? owned(resolve(root, '.e2e-code-check-product')) : '',
  scripts: withCodeCheck ? owned(resolve(root, '.e2e-code-check-scripts')) : '',
  views: withCodeCheck ? owned(resolve(root, '.e2e-code-check-views')) : '',
}
const runProblemsFolders = {
  model: withRunProblems ? owned(await mkdtemp(resolve(root, '.e2e-run-problems-model-'))) : '',
  product: withRunProblems ? owned(await mkdtemp(resolve(root, '.e2e-run-problems-product-'))) : '',
  scripts: withRunProblems ? owned(await mkdtemp(resolve(root, '.e2e-run-problems-scripts-'))) : '',
  views: withRunProblems ? owned(await mkdtemp(resolve(root, '.e2e-run-problems-views-'))) : '',
}
const imageListFolders = {
  model: withImageList ? owned(await mkdtemp(resolve(root, '.e2e-image-list-model-'))) : '',
  product: withImageList ? owned(await mkdtemp(resolve(root, '.e2e-image-list-product-'))) : '',
}
const stageFitFolders = {
  model: withStageFit ? owned(await mkdtemp(resolve(root, '.e2e-stage-fit-model-'))) : '',
  product: withStageFit ? owned(await mkdtemp(resolve(root, '.e2e-stage-fit-product-'))) : '',
  scripts: withStageFit ? owned(await mkdtemp(resolve(root, '.e2e-stage-fit-scripts-'))) : '',
  views: withStageFit ? owned(await mkdtemp(resolve(root, '.e2e-stage-fit-views-'))) : '',
}
if (withStageFit) {
  await mkdir(resolve(stageFitFolders.product, 'definitions'))
}
const typeEditFolders = {
  model: withTypeEdit ? owned(await mkdtemp(resolve(root, '.e2e-type-edit-model-'))) : '',
  product: withTypeEdit ? owned(await mkdtemp(resolve(root, '.e2e-type-edit-product-'))) : '',
  scripts: withTypeEdit ? owned(await mkdtemp(resolve(root, '.e2e-type-edit-scripts-'))) : '',
  views: withTypeEdit ? owned(await mkdtemp(resolve(root, '.e2e-type-edit-views-'))) : '',
}
const codeEditFolders = {
  model: withCodeEdit ? owned(await mkdtemp(resolve(root, '.e2e-code-edit-model-'))) : '',
  product: withCodeEdit ? owned(await mkdtemp(resolve(root, '.e2e-code-edit-product-'))) : '',
  scripts: withCodeEdit ? owned(await mkdtemp(resolve(root, '.e2e-code-edit-scripts-'))) : '',
  views: withCodeEdit ? owned(await mkdtemp(resolve(root, '.e2e-code-edit-views-'))) : '',
}
const newCodeFolders = {
  model: withNewCode ? owned(await mkdtemp(resolve(root, '.e2e-new-code-model-'))) : '',
  product: withNewCode ? owned(await mkdtemp(resolve(root, '.e2e-new-code-product-'))) : '',
  scripts: withNewCode ? owned(await mkdtemp(resolve(root, '.e2e-new-code-scripts-'))) : '',
  views: withNewCode ? owned(await mkdtemp(resolve(root, '.e2e-new-code-views-'))) : '',
}
const toolTabsFolders = {
  model: withToolTabs ? owned(await mkdtemp(resolve(root, '.e2e-tool-tabs-model-'))) : '',
  product: withToolTabs ? owned(await mkdtemp(resolve(root, '.e2e-tool-tabs-product-'))) : '',
  scripts: withToolTabs ? owned(await mkdtemp(resolve(root, '.e2e-tool-tabs-scripts-'))) : '',
  views: withToolTabs ? owned(await mkdtemp(resolve(root, '.e2e-tool-tabs-views-'))) : '',
}
const runKeysFolders = {
  model: withRunKeys ? owned(await mkdtemp(resolve(root, '.e2e-run-keys-model-'))) : '',
  product: withRunKeys ? owned(await mkdtemp(resolve(root, '.e2e-run-keys-product-'))) : '',
  scripts: withRunKeys ? owned(await mkdtemp(resolve(root, '.e2e-run-keys-scripts-'))) : '',
  views: withRunKeys ? owned(await mkdtemp(resolve(root, '.e2e-run-keys-views-'))) : '',
}
const stageKeysFolders = {
  model: withStageKeys ? owned(await mkdtemp(resolve(root, '.e2e-stage-keys-model-'))) : '',
  product: withStageKeys ? owned(await mkdtemp(resolve(root, '.e2e-stage-keys-product-'))) : '',
  scripts: withStageKeys ? owned(await mkdtemp(resolve(root, '.e2e-stage-keys-scripts-'))) : '',
  views: withStageKeys ? owned(await mkdtemp(resolve(root, '.e2e-stage-keys-views-'))) : '',
}
const stageSelectFolders = {
  model: withStageSelect ? owned(await mkdtemp(resolve(root, '.e2e-stage-select-model-'))) : '',
  product: withStageSelect ? owned(await mkdtemp(resolve(root, '.e2e-stage-select-product-'))) : '',
  scripts: withStageSelect ? owned(await mkdtemp(resolve(root, '.e2e-stage-select-scripts-'))) : '',
  views: withStageSelect ? owned(await mkdtemp(resolve(root, '.e2e-stage-select-views-'))) : '',
}
const inputMapFolders = {
  model: withInputMap ? owned(await mkdtemp(resolve(root, '.e2e-input-map-model-'))) : '',
  product: withInputMap ? owned(await mkdtemp(resolve(root, '.e2e-input-map-product-'))) : '',
  scripts: withInputMap ? owned(await mkdtemp(resolve(root, '.e2e-input-map-scripts-'))) : '',
  views: withInputMap ? owned(await mkdtemp(resolve(root, '.e2e-input-map-views-'))) : '',
}
const taskWishFolders = {
  model: withTaskWish ? owned(await mkdtemp(resolve(root, '.e2e-task-wish-model-'))) : '',
  product: withTaskWish ? owned(await mkdtemp(resolve(root, '.e2e-task-wish-product-'))) : '',
  scripts: withTaskWish ? owned(await mkdtemp(resolve(root, '.e2e-task-wish-scripts-'))) : '',
  views: withTaskWish ? owned(await mkdtemp(resolve(root, '.e2e-task-wish-views-'))) : '',
}
const packagesFolders = {
  model: withPackages ? owned(await mkdtemp(resolve(root, '.e2e-packages-model-'))) : '',
  product: withPackages ? owned(await mkdtemp(resolve(root, '.e2e-packages-product-'))) : '',
  scripts: withPackages ? owned(await mkdtemp(resolve(root, '.e2e-packages-scripts-'))) : '',
  views: withPackages ? owned(await mkdtemp(resolve(root, '.e2e-packages-views-'))) : '',
  project: withPackages ? owned(await mkdtemp(resolve(root, '.e2e-packages-project-'))) : '',
}
const agentPackagesFolders = {
  model: withAgentPackages ? owned(await mkdtemp(resolve(root, '.e2e-agent-packages-model-'))) : '',
  product: withAgentPackages ? owned(await mkdtemp(resolve(root, '.e2e-agent-packages-product-'))) : '',
  views: withAgentPackages ? owned(await mkdtemp(resolve(root, '.e2e-agent-packages-views-'))) : '',
  project: withAgentPackages ? owned(await mkdtemp(resolve(root, '.e2e-agent-packages-project-'))) : '',
}
/**
 * The folders of the mode with the fake install.
 */
const projectFolders = withAgentPackages ? agentPackagesFolders : packagesFolders
/**
 * The folders of the mode of the adapter.
 */
const adapterFolders =
  withTaskWish ? taskWishFolders
  : withStageFit ? stageFitFolders
  : withTypeEdit ? typeEditFolders
  : withCodeEdit ? codeEditFolders
  : withNewCode ? newCodeFolders
  : withToolTabs ? toolTabsFolders
  : withInputMap ? inputMapFolders
  : withRunKeys ? runKeysFolders
  : withStageKeys ? stageKeysFolders
  : withStageSelect ? stageSelectFolders
  : withTypePanel ? typePanelFolders
  : wishBoxFolders
const copy = resolve(
  root,
  values['model-copy'] !== undefined ? resolve(values['model-copy'])
  : withTasks ? tasksFolders.model
  : withNames ? namesFolders.model
  : withProjectBuild ? projectBuildFolders.model
  : withGuideWalk ? guideWalkFolders.model
  : withPackageProject ? projectFolders.model
  : withProjectViews ? '.e2e-project-views-model'
  : withViewProblems ? viewProblemsFolders.model
  : withRunProblems ? runProblemsFolders.model
  : withCodeCheck ? codeCheckFolders.model
  : withSecrets ? '.e2e-secrets-model'
  : withWishAdapter ? adapterFolders.model
  : withAssetList ? assetListFolders.model
  : withProblems ? problemsFolders.model
  : withBadModel ? badModelFolders.model
  : withProblemSelection ? problemSelectionFolders.model
  : withProblemFilters ? problemFiltersFolders.model
  : withImageList ? imageListFolders.model
  : withWriteTools ? '.e2e-write-tools-model'
  : withAgentRing ? '.e2e-agent-ring-model'
  : withImport ? '.e2e-import-model'
  : withBytes ? '.e2e-bytes-model'
  : withStageSend ? '.e2e-stage-model'
  : withRefsWrite ? '.e2e-refs-write-model'
  : withScripts ? '.e2e-scripts-model'
  : withList ? '.e2e-list-model'
  : withRefs ? '.e2e-refs-model'
  : withRun ? '.e2e-run-model'
  : withProduct ? '.e2e-product-model'
  : '.e2e-model',
)
// A new folder for each start: the rewinds of the test leave asset files.
const productCopy =
  withPackageProject ? projectFolders.product
  : withWishAdapter ? adapterFolders.product
  : withAssetList ? assetListFolders.product
  : withProblems ? problemsFolders.product
  : withBadModel ? badModelFolders.product
  : withProblemSelection ? problemSelectionFolders.product
  : withProblemFilters ? problemFiltersFolders.product
  : withViewProblems ? viewProblemsFolders.product
  : withRunProblems ? runProblemsFolders.product
  : withCodeCheck ? codeCheckFolders.product
  : withImageList ? imageListFolders.product
  : withAgentRing ? owned(await mkdtemp(resolve(root, '.e2e-agent-ring-product-')))
  : withWriteTools ? owned(await mkdtemp(resolve(root, '.e2e-write-tools-product-')))
  : resolve(
      root,
      withSecrets ? '.e2e-secrets-product'
      : withList ? '.e2e-list-product'
      : withRefs ? '.e2e-refs-product'
      : withRefsWrite ? '.e2e-refs-write-product'
      : withImport ? '.e2e-import-product'
      : withBytes ? '.e2e-bytes-product'
      : withStageSend ? '.e2e-stage-product'
      : withRun ? '.e2e-run-product'
      : '.e2e-product',
    )
// The writes and the rewinds change the script and view files: a new folder for each start.
const writeToolsViews = withWriteTools ? owned(await mkdtemp(resolve(root, '.e2e-write-tools-views-'))) : ''
const writeToolsScripts = withWriteTools ? owned(await mkdtemp(resolve(root, '.e2e-write-tools-scripts-'))) : ''
const viewsCopy = resolve(
  root,
  withPackageProject ? projectFolders.views
  : withWishAdapter ? adapterFolders.views
  : withViewProblems ? viewProblemsFolders.views
  : withRunProblems ? runProblemsFolders.views
  : withCodeCheck ? codeCheckFolders.views
  : withProblemSelection ? problemSelectionFolders.views
  : withProblemFilters ? problemFiltersFolders.views
  : withStageSend ? '.e2e-stage-views'
  : withWriteTools ? writeToolsViews
  : withAgentRing ? '.e2e-agent-ring-views'
  : withRefsWrite ? '.e2e-refs-write-views'
  : withImport ? '.e2e-import-views'
  : withBytes ? '.e2e-bytes-views'
  : '.e2e-run-views',
)
const scriptsCopy = resolve(
  root,
  withAgentPackages ? resolve(agentPackagesFolders.project, 'product', 'scripts')
  : withPackages ? packagesFolders.scripts
  : withWishAdapter ? adapterFolders.scripts
  : withViewProblems ? viewProblemsFolders.scripts
  : withRunProblems ? runProblemsFolders.scripts
  : withCodeCheck ? codeCheckFolders.scripts
  : withProblemSelection ? problemSelectionFolders.scripts
  : withProblemFilters ? problemFiltersFolders.scripts
  : withStageSend ? '.e2e-stage-scripts'
  : withWriteTools ? writeToolsScripts
  : withAgentRing ? '.e2e-agent-ring-scripts'
  : withRefsWrite ? '.e2e-refs-write-product-scripts'
  : withImport ? '.e2e-import-scripts'
  : withBytes ? '.e2e-bytes-scripts'
  : '.e2e-run-scripts',
)
// The views of the workbench: an empty folder for each mode, so that no rewind writes a file of `src/views/`.
const modeName =
  withTasks ? 'tasks'
  : withNames ? 'names'
  : withProjectBuild ? 'project-build'
  : withGuideWalk ? 'guide-walk'
  : withTaskWish ? 'task-wish'
  : withAgentPackages ? 'agent-packages'
  : withProjectViews ? 'project-views'
  : withViewProblems ? 'view-problems'
  : withRunProblems ? 'run-problems'
  : withCodeCheck ? 'code-check'
  : withSecrets ? 'secrets'
  : withAssetList ? 'asset-list'
  : withProblems ? 'problems'
  : withBadModel ? 'bad-model'
  : withProblemSelection ? 'problem-selection'
  : withProblemFilters ? 'problem-filters'
  : withImageList ? 'image-list'
  : withStageFit ? 'stage-fit'
  : withTypeEdit ? 'type-edit'
  : withCodeEdit ? 'code-edit'
  : withNewCode ? 'new-code'
  : withToolTabs ? 'tool-tabs'
  : withInputMap ? 'input-map'
  : withRunKeys ? 'run-keys'
  : withStageKeys ? 'stage-keys'
  : withStageSelect ? 'stage-select'
  : withSessionErrors ? 'session-errors'
  : withPackages ? 'packages'
  : withTypePanel ? 'type-panel'
  : withWishBox ? 'wish-box'
  : withWriteTools ? 'write-tools'
  : withAgentRing ? 'agent-ring'
  : withImport ? 'import'
  : withBytes ? 'bytes'
  : withStageSend ? 'stage'
  : withRefsWrite ? 'refs-write'
  : withScripts ? 'scripts'
  : withList ? 'list'
  : withRefs ? 'refs'
  : withRun ? 'run'
  : withProduct ? 'product'
  : 'base'
const workbenchViewsCopy = resolve(root, `.e2e-${modeName}-wb-views`)
// The project views of `--project-views`: made again from the fixture at each start.
const projectModelCopy = resolve(root, '.e2e-project-views-model')
const projectViewsCopy = resolve(root, '.e2e-project-views-views')
// The secret store of the mode is never the store of the user. `--tasks` keeps it in the folder of the project.
const secretsFolder =
  withTasks ? resolve(tasksRoot, 'store') : owned(await mkdtemp(resolve(root, `.e2e-${modeName}-secrets-`)))
if (withTasks) {
  await mkdir(secretsFolder, { recursive: true, mode: 0o700 })
}
const secretsFile = resolve(secretsFolder, 'secrets.json')
const sessionsFolder = owned(await mkdtemp(resolve(root, `.e2e-${modeName}-sessions-`)))
// Each server has its own Vite cache folder. Servers and test tasks that run at the same time do not share `node_modules/.vite`.
const viteCacheFolder = owned(await mkdtemp(resolve(root, `.e2e-${modeName}-vite-cache-`)))
const secretsScriptsCopy = resolve(root, '.e2e-secrets-scripts')
const refsWriteScriptsCopy = resolve(root, '.e2e-refs-write-scripts')
const workbenchScriptsCopy = resolve(root, '.e2e-scripts')

// Overwrites files. Deletes only the folder of the workbench views, which each start makes again empty, and the two
// folders of `--project-views`.
if (withViewProblems) {
  for (const folder of Object.values(viewProblemsFolders)) {
    await rm(folder, { recursive: true, force: true })
  }
}
if (withCodeCheck) {
  for (const folder of Object.values(codeCheckFolders)) {
    await rm(folder, { recursive: true, force: true })
  }
}
if (withProjectViews) {
  await rm(projectModelCopy, { recursive: true, force: true })
  await rm(projectViewsCopy, { recursive: true, force: true })
}
if (withTaskWish) {
  await cp(resolve(root, 'tests', 'fixtures', 'task-wish', 'wb'), copy, { recursive: true })
} else if (withNames) {
  if (!existsSync(resolve(namesFolders.product, 'state.json'))) {
    await cp(resolve(root, 'tests', 'fixtures', 'names'), namesRoot, { recursive: true, force: false })
  }
} else if (withProjectBuild) {
  if (!existsSync(resolve(projectBuildFolders.product, 'state.json'))) {
    await cp(resolve(root, 'tests', 'fixtures', 'project-build', 'my-game'), projectBuildRoot, {
      recursive: true,
      force: false,
    })
  }
  if (!existsSync(resolve(projectBuildFolders.model, 'state.json'))) {
    await cp(modelFolder, projectBuildFolders.model, { recursive: true, force: false })
  }
} else if (withGuideWalk) {
  await cp(resolve(root, 'tests', 'fixtures', 'guide-walk', 'my-game'), guideWalkRoot, { recursive: true })
  await mkdir(guideWalkFolders.productScripts, { recursive: true })
  await mkdir(guideWalkFolders.productViews, { recursive: true })
  await cp(modelFolder, guideWalkFolders.model, { recursive: true })
} else if (!withTasks) {
  await cp(modelFolder, copy, { recursive: true })
} else if (!existsSync(resolve(tasksFolders.model, 'state.json'))) {
  const fixture = resolve(root, 'tests', 'fixtures', tasksFixture)
  const ownProduct = resolve(fixture, 'product')
  const product = existsSync(ownProduct) ? ownProduct : resolve(root, 'tests', 'fixtures', 'tasks-status', 'product')
  const options = { recursive: true, force: false }
  const ownWorkbench = resolve(fixture, 'workbench')
  const workbench =
    existsSync(ownWorkbench) ? ownWorkbench : resolve(root, 'tests', 'fixtures', 'tasks-status', 'workbench')
  await cp(workbench, resolve(tasksRoot, 'workbench'), options)
  await cp(product, resolve(tasksRoot, 'product'), options)
}
await rm(workbenchViewsCopy, { recursive: true, force: true })
await mkdir(workbenchViewsCopy, { recursive: true })
if (withProjectViews) {
  const fixture = resolve(root, 'tests', 'fixtures', 'project-views')
  await cp(resolve(fixture, 'model'), projectModelCopy, { recursive: true })
  await cp(resolve(fixture, 'views'), projectViewsCopy, { recursive: true })
}
if (withToolTabs) {
  await cp(resolve(root, 'tests', 'fixtures', 'tool-tabs', 'model'), copy, { recursive: true })
  await cp(resolve(root, 'tests', 'fixtures', 'tool-tabs', 'views'), workbenchViewsCopy, { recursive: true })
}
if (withAssetList) {
  await cp(resolve(root, 'tests', 'fixtures', 'asset-list', 'model'), copy, { recursive: true })
}
if (withImageList) {
  await cp(resolve(root, 'tests', 'fixtures', 'image-list', 'model'), copy, { recursive: true })
}
if (withRefsWrite) {
  const fixture = resolve(root, 'tests', 'fixtures', 'refs-write')
  await cp(resolve(fixture, 'model'), copy, { recursive: true })
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
  await cp(resolve(fixture, 'product'), productCopy, { recursive: true })
  await cp(resolve(fixture, 'scripts'), refsWriteScriptsCopy, { recursive: true })
} else if (withImport) {
  const fixture = resolve(root, 'tests', 'fixtures', 'import')
  await cp(resolve(fixture, 'model'), copy, { recursive: true })
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
  await cp(resolve(fixture, 'product'), productCopy, { recursive: true })
} else if (withBytes) {
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
  await cp(resolve(root, 'tests', 'fixtures', 'bytes', 'product'), productCopy, { recursive: true })
} else if (withRefs) {
  await cp(resolve(root, 'tests', 'fixtures', 'refs', 'model'), copy, { recursive: true })
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
  await cp(resolve(root, 'tests', 'fixtures', 'refs', 'product'), productCopy, { recursive: true })
} else if (withNewCode) {
  await cp(resolve(root, 'tests', 'fixtures', 'new-code', 'model'), productCopy, { recursive: true })
} else if (withStageSelect) {
  await cp(resolve(root, 'tests', 'fixtures', 'stage-select', 'model'), productCopy, { recursive: true })
} else if (withInputMapFixture) {
  await cp(resolve(inputMapFixture, 'model'), productCopy, { recursive: true })
} else if (withProblems) {
  await cp(resolve(root, 'tests', 'fixtures', 'problems', 'model'), productCopy, { recursive: true })
} else if (withBadModel) {
  await cp(resolve(root, 'tests', 'fixtures', 'problems', 'model'), productCopy, { recursive: true })
  // Removes the comma of line 17: the text is not valid JSON at 18:5.
  const file = resolve(productCopy, 'state.json')
  const lines = readFileSync(file, 'utf8').split('\n')
  lines[16] = lines[16].replace(/,$/, '')
  await writeFile(file, lines.join('\n'))
} else if (withRunProblems) {
  await cp(resolve(root, 'tests', 'fixtures', 'run-problems', 'model'), productCopy, { recursive: true })
} else if (withCodeCheck) {
  await cp(resolve(root, 'tests', 'fixtures', 'code-check', 'model'), productCopy, { recursive: true })
} else if (withList) {
  await cp(resolve(root, 'tests', 'fixtures', 'list-product'), productCopy, { recursive: true })
} else if (withProduct) {
  await cp(resolve(root, '..', 'sample-product', 'model'), productCopy, { recursive: true })
}
if (withTypePanel) {
  // The entity with a Sprite component and no value joins the model of the product.
  const file = resolve(productCopy, 'state.json')
  const state = JSON.parse(readFileSync(file, 'utf8')) as { entities: unknown[] }
  const entity = JSON.parse(
    readFileSync(resolve(root, 'tests', 'fixtures', 'type-panel', 'entity.json'), 'utf8'),
  ) as unknown
  await writeFile(file, `${JSON.stringify({ ...state, entities: [...state.entities, entity] }, null, 2)}\n`)
}
if (withProblemSelection) {
  // The definition of a type that no entity uses, and one more entity, join the product.
  const additions = JSON.parse(
    readFileSync(resolve(root, 'tests', 'fixtures', 'problem-selection', 'additions.json'), 'utf8'),
  ) as { definitions: { id: string }[]; entities: unknown[] }
  for (const definition of additions.definitions) {
    await writeFile(resolve(productCopy, 'definitions', `${definition.id}.json`), JSON.stringify(definition, null, 2))
  }
  const file = resolve(productCopy, 'state.json')
  const state = JSON.parse(readFileSync(file, 'utf8')) as { entities: unknown[] }
  await writeFile(
    file,
    `${JSON.stringify({ ...state, entities: [...state.entities, ...additions.entities] }, null, 2)}\n`,
  )
}
if (withProblemFilters) {
  // One more entity with no component joins the product.
  const additions = JSON.parse(
    readFileSync(resolve(root, 'tests', 'fixtures', 'problem-filters', 'additions.json'), 'utf8'),
  ) as { entities: unknown[] }
  const file = resolve(productCopy, 'state.json')
  const state = JSON.parse(readFileSync(file, 'utf8')) as { entities: unknown[] }
  await writeFile(
    file,
    `${JSON.stringify({ ...state, entities: [...state.entities, ...additions.entities] }, null, 2)}\n`,
  )
}
if (withSecrets) {
  const fixture = resolve(root, 'tests', 'fixtures', 'secrets', 'workbench')
  await cp(resolve(fixture, 'model'), copy, { recursive: true })
  await cp(resolve(fixture, 'scripts'), secretsScriptsCopy, { recursive: true })
}
if (withScripts) {
  await cp(scriptsFolder, workbenchScriptsCopy, { recursive: true })
}
if (withStageSelect) {
  const fixture = resolve(root, 'tests', 'fixtures', 'stage-select')
  await cp(resolve(fixture, 'scripts'), scriptsCopy, { recursive: true })
  await cp(resolve(fixture, 'views'), viewsCopy, { recursive: true })
} else if (withInputMapFixture) {
  await cp(resolve(inputMapFixture, 'scripts'), scriptsCopy, { recursive: true })
  // The first wish of the guide writes the input map.
  await cp(resolve(inputMapFixture, 'views'), viewsCopy, {
    recursive: true,
    filter: (source) => !source.endsWith('.input.json'),
  })
  if (withStageKeys) {
    await cp(resolve(root, 'tests', 'fixtures', 'stage-keys', 'RunnerA.tsx'), resolve(viewsCopy, 'Runner.tsx'))
  }
} else if (withCodeCheck) {
  const fixture = resolve(root, 'tests', 'fixtures', 'code-check')
  await cp(resolve(fixture, 'scripts'), scriptsCopy, { recursive: true })
  await cp(resolve(fixture, 'views'), viewsCopy, { recursive: true })
} else if (withRunProblems) {
  const fixture = resolve(root, 'tests', 'fixtures', 'run-problems')
  await cp(resolve(fixture, 'scripts'), scriptsCopy, { recursive: true })
  await cp(resolve(fixture, 'views'), viewsCopy, { recursive: true })
} else if (withProductCode && !withNewCode) {
  await cp(resolve(root, '..', 'sample-product', 'scripts'), scriptsCopy, { recursive: true })
  // The views need the `node_modules` of the package, so the copy stays here. It holds no test file.
  await cp(resolve(root, '..', 'sample-product', 'views', 'react'), viewsCopy, {
    recursive: true,
    filter: (source) => !/\.test\.tsx?$/.test(source),
  })
}
if (withRefsWrite) {
  const fixture = resolve(root, 'tests', 'fixtures', 'refs-write')
  await cp(resolve(fixture, 'product-scripts'), scriptsCopy, { recursive: true })
  await cp(resolve(fixture, 'product-views'), viewsCopy, { recursive: true })
}
if (withStageSend) {
  const fixtures = resolve(root, 'tests', 'fixtures', 'stage-send')
  await cp(resolve(fixtures, 'scripts', 'Count.ts'), resolve(scriptsCopy, 'Count.ts'))
  await cp(resolve(fixtures, 'views', 'Count.tsx'), resolve(viewsCopy, 'Count.tsx'))
}

// Node.js needs the `.ts` extension. TypeScript reads the types through `.js`.
const startModule = './start.ts'
const { startWorkbench } = (await import(startModule)) as typeof import('./start.js')
type StartOptions = import('./start.js').WorkbenchOptions

// Counts the requests for bytes, and answers the count.
const bytesRequests = { count: 0 }
const countBytes: Plugin = {
  name: 'e2e-count-bytes',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?')[0] ?? ''
      if (path === '/__bytes-requests') {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        response.end(JSON.stringify(bytesRequests))
        return
      }
      if (/^\/(?:constructs\/[^/]+\/)?bytes\//.test(path)) {
        bytesRequests.count += 1
      }
      next()
    })
  },
}

// Answers the secret store of the server, for the tests that edit the file by hand.
const secretsInfo: Plugin = {
  name: 'e2e-secrets-info',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__secrets-info') {
        next()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify({ file: secretsFile }))
    })
  },
}

// Answers the lines of the session log of `--session-errors`.
const sessionLogRoute: Plugin = {
  name: 'e2e-session-log',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/@wishem/e2e/session-log') {
        next()
        return
      }
      const name = readdirSync(sessionsFolder).find((entry) => entry.endsWith('.jsonl'))
      const file = name === undefined ? undefined : resolve(sessionsFolder, name)
      const lines =
        file === undefined ?
          []
        : readFileSync(file, 'utf8')
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => JSON.parse(line) as unknown)
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify({ file, lines }))
    })
  },
}

// Answers the result of the calls of `--agent-ring` when the last call is done.
const agentRing: { done: Promise<unknown>; resolve: (value: unknown) => void; reject: (error: unknown) => void } = {
  done: Promise.resolve(),
  resolve: () => undefined,
  reject: () => undefined,
}
agentRing.done = new Promise((resolvePromise, rejectPromise) => {
  agentRing.resolve = resolvePromise
  agentRing.reject = rejectPromise
})
agentRing.done.catch(() => undefined)
const agentRingRoute: Plugin = {
  name: 'e2e-agent-ring-seqs',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__agent-ring-seqs') {
        next()
        return
      }
      agentRing.done.then(
        (value) => {
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          response.end(JSON.stringify(value))
        },
        (error: unknown) => {
          response.writeHead(500, { 'Content-Type': 'text/plain' })
          response.end(error instanceof Error ? error.message : String(error))
        },
      )
    })
  },
}

// Answers the `seq` of call 1 of `--write-tools` when the last call is done.
const writeTools: { done: Promise<unknown>; resolve: (value: unknown) => void; reject: (error: unknown) => void } = {
  done: Promise.resolve(),
  resolve: () => undefined,
  reject: () => undefined,
}
writeTools.done = new Promise((resolvePromise, rejectPromise) => {
  writeTools.resolve = resolvePromise
  writeTools.reject = rejectPromise
})
writeTools.done.catch(() => undefined)
const writeToolsRoute: Plugin = {
  name: 'e2e-write-tools-seqs',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__write-tools-seqs') {
        next()
        return
      }
      writeTools.done.then(
        (value) => {
          response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          response.end(JSON.stringify(value))
        },
        (error: unknown) => {
          response.writeHead(500, { 'Content-Type': 'text/plain' })
          response.end(error instanceof Error ? error.message : String(error))
        },
      )
    })
  },
}

// The requests of the adapter and the code syncs of `--wish-box`, with the waiters of the sync route.
const wishRequests: KeptRequest[] = []
const syncCounts = new Map<string, number>()
const syncWaiters: { path: string; count: number; done: () => void }[] = []
const countSync = (_store: 'store' | 'product', sync: CodeSync) => {
  for (const path of sync.taken) {
    syncCounts.set(path, (syncCounts.get(path) ?? 0) + 1)
  }
  for (const waiter of syncWaiters.splice(0)) {
    if ((syncCounts.get(waiter.path) ?? 0) >= waiter.count) {
      waiter.done()
    } else {
      syncWaiters.push(waiter)
    }
  }
}
// Answers the folder of the product of `--problems`.
const problemsRoute: Plugin = {
  name: 'e2e-problems-route',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__problems-folders') {
        next()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify({ product: productCopy }))
    })
  },
}
// Answers the folder of the product of `--bad-model`.
const badModelRoute: Plugin = {
  name: 'e2e-bad-model-route',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__bad-model-folders') {
        next()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify({ product: productCopy }))
    })
  },
}
// With `--hold-code-check`, the first check waits for `/__code-check-release`.
const codeCheckHold = Promise.withResolvers<undefined>()
const codeCheckRoute: Plugin = {
  name: 'e2e-code-check-route',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__code-check-release') {
        next()
        return
      }
      codeCheckHold.resolve(undefined)
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end('{}')
    })
  },
}
// The checker of `--code-check`: the real checker, with the first `checkCode` held with `--hold-code-check`.
const holdingChecker = (): CodeChecker => {
  const checker = createCodeChecker()
  let held = values['hold-code-check'] === true
  return {
    checkCode: async (...args) => {
      if (held) {
        held = false
        await codeCheckHold.promise
      }
      return checker.checkCode(...args)
    },
    resolvePackage: (files, specifiers) => checker.resolvePackage(files, specifiers),
    close: () => checker.close(),
  }
}
// Answers the four folders of `--run-problems`.
const runProblemsRoute: Plugin = {
  name: 'e2e-run-problems-route',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__run-problems-folders') {
        next()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(runProblemsFolders))
    })
  },
}
// `/__problem-selection-clear` sets the rows of the key `fixture` to `[]`.
const problemSelectionRoute: Plugin = {
  name: 'e2e-problem-selection-route',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      if ((request.url ?? '').split('?')[0] !== '/__problem-selection-clear') {
        next()
        return
      }
      const done = () => {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        response.end('{}')
      }
      const failed = (error: unknown) => {
        response.writeHead(500, { 'Content-Type': 'text/plain' })
        response.end(error instanceof Error ? error.message : String(error))
      }
      workbench.problems?.set('fixture', []).then(done, failed)
    })
  },
}
const wishBoxRoutes: Plugin = {
  name: 'e2e-wish-box-routes',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const url = new URL(request.url ?? '', 'http://localhost')
      if (url.pathname === '/__wish-requests') {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        response.end(JSON.stringify({ folders: adapterFolders, requests: wishRequests }))
        return
      }
      if (url.pathname !== '/__wish-box-syncs') {
        next()
        return
      }
      const path = url.searchParams.get('path') ?? ''
      const count = Number(url.searchParams.get('count') ?? '0')
      const answer = () => {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        response.end(JSON.stringify({ path, count: syncCounts.get(path) ?? 0 }))
      }
      if ((syncCounts.get(path) ?? 0) >= count) {
        answer()
      } else {
        syncWaiters.push({ path, count, done: answer })
      }
    })
  },
}
/**
 * The text of the scripts of the adapter. `--task-wish` puts the URL of its image service in the calls.
 */
const adapterScripts = (): string => {
  if (withTaskWish) {
    const file = resolve(root, 'tests', 'fixtures', 'task-wish', 'wishes.json')
    return readFileSync(file, 'utf8').replaceAll('<SERVICE>', values.service ?? '')
  }
  const wishFolder = withTypePanel ? 'type-panel' : 'wish-box'
  const mapFolder = withInputMapFixture ? 'input-map' : wishFolder
  const folder = withToolTabs ? 'tool-tabs' : mapFolder
  return readFileSync(resolve(root, 'tests', 'fixtures', folder, 'scripts.json'), 'utf8')
}
const wishBoxScripts = withWishAdapter ? (JSON.parse(adapterScripts()) as WishBoxScripts) : {}

// The fake install of `--packages`: the packages that the manifests list, linked as pnpm links them.
const packagesState = { held: false, installs: [] as { force: boolean }[], waiters: [] as (() => void)[] }
const packagesHold: Plugin = {
  name: 'e2e-packages-hold',
  configureServer: (server) => {
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?')[0] ?? ''
      if (path === '/__packages-hold') {
        packagesState.held = true
      } else if (path === '/__packages-release') {
        packagesState.held = false
        for (const waiter of packagesState.waiters.splice(0)) {
          waiter()
        }
      } else if (path !== '/__packages-info') {
        next()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify({ folders: projectFolders, installs: packagesState.installs }))
    })
  },
}
const PACKAGE_SIDES = ['workbench', 'product'] as const
const versionOfRange = (range: string): string => {
  const digits = /\d+(?:\.\d+){0,2}/.exec(range)?.[0]
  return digits === undefined ? '1.0.0' : [...digits.split('.'), '0', '0'].slice(0, 3).join('.')
}
const FAKE_CODE = 'export const step = () => 2\n'
const FAKE_TYPES = 'export declare function step(): number\n'
/**
 * The fake registry of `--agent-packages`.
 */
const fakeView = ({ name }: { name: string }) => {
  const sizes = new Map([
    ['typed', 20_000],
    ['with-script', 3000],
    ['noise', 5000],
  ])
  const size = sizes.get(name)
  return Promise.resolve(
    size === undefined ?
      { ok: false as const, reason: `The fake registry has no package ${name}.` }
    : {
        ok: true as const,
        version: '1.0.0',
        size,
        dependencies: 0,
        installScript: name === 'with-script',
        published: '2020-01-01T00:00:00.000Z',
      },
  )
}
const agentPackagesScripts =
  withAgentPackages ?
    (JSON.parse(
      readFileSync(resolve(root, 'tests', 'fixtures', 'agent-packages', 'scripts.json'), 'utf8'),
    ) as WishBoxScripts)
  : {}
const fakeInstall = async (force: boolean) => {
  packagesState.installs.push({ force })
  if (packagesState.held) {
    await new Promise<void>((done) => packagesState.waiters.push(done))
  }
  const listed: { name: string; side: (typeof PACKAGE_SIDES)[number]; version: string }[] = []
  for (const side of PACKAGE_SIDES) {
    const manifest = JSON.parse(await readFile(resolve(projectFolders.project, side, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
    }
    for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
      listed.push({ name, side, version: versionOfRange(range) })
    }
  }
  const missing = listed.find((entry) => entry.name === 'missing')
  if (missing !== undefined) {
    return {
      ok: false as const,
      message: 'pnpm ended with the exit code 1.',
      lines: [`ERR_PNPM_NO_MATCHING_VERSION No matching version found for ${missing.name}`],
    }
  }
  for (const side of PACKAGE_SIDES) {
    await rm(resolve(projectFolders.project, side, 'node_modules'), { recursive: true, force: true })
  }
  for (const entry of listed) {
    await addPackage(projectFolders.project, { ...entry, code: withAgentPackages ? FAKE_CODE : 'export default 1\n' })
    if (withAgentPackages) {
      await writeFile(resolve(projectFolders.project, entry.side, 'node_modules', entry.name, 'index.d.ts'), FAKE_TYPES)
    }
  }
  const lock = listed.map((entry) => `  ${entry.name}@${entry.version}: {}`).join('\n')
  await writeFile(resolve(projectFolders.project, 'pnpm-lock.yaml'), `lockfileVersion: '9.0'\npackages:\n${lock}\n`)
  return { ok: true as const }
}
if (withPackageProject) {
  await makeLayout(projectFolders.project, [])
  // As `wishem workbench` does before it starts the workbench.
  ensurePackageFolders(projectFolders.project)
}

/**
 * The build of `--project-build` that waits until the file `release` exists.
 */
const holdBuild =
  (release: string): NonNullable<StartOptions['build']> =>
  async (options) => {
    while (!existsSync(release)) {
      await new Promise((done) => setTimeout(done, 50))
    }
    const { buildProductInChild } = await import('@thrashplay/wishem-product-build')
    return buildProductInChild(options)
  }

// The generator stays off so that the tests change no file of the repository.
const workbench = await startWorkbench({
  model: copy,
  views: withProjectViews ? projectViewsCopy : workbenchViewsCopy,
  ...(withScripts ? { scripts: workbenchScriptsCopy } : {}),
  ...(withSecrets ? { scripts: secretsScriptsCopy, plugins: [secretsInfo] } : {}),
  secretsFile,
  cacheDir: viteCacheFolder,
  ...(withRefsWrite ? { scripts: refsWriteScriptsCopy } : {}),
  product: withProduct ? productCopy : undefined,
  productScripts: withProductCode ? scriptsCopy : undefined,
  productViews: withProductCode ? viewsCopy : undefined,
  ...(withTasks ?
    {
      views: tasksFolders.views,
      scripts: tasksFolders.scripts,
      product: tasksFolders.product,
      productScripts: tasksFolders.productScripts,
      productViews: tasksFolders.productViews,
    }
  : {}),
  ...(withNames ? { product: namesFolders.product } : {}),
  ...(withProjectBuild ?
    {
      noScripts: true,
      product: projectBuildFolders.product,
      productScripts: projectBuildFolders.productScripts,
      productViews: projectBuildFolders.productViews,
      project: { root: projectBuildRoot },
      ...(values['hold-build'] === undefined ? {} : { build: holdBuild(resolve(values['hold-build'])) }),
    }
  : {}),
  ...(withGuideWalk ?
    {
      noScripts: true,
      product: guideWalkFolders.product,
      productScripts: guideWalkFolders.productScripts,
      productViews: guideWalkFolders.productViews,
      project: { root: guideWalkRoot },
    }
  : {}),
  ...(withTaskWish ? { views: taskWishFolders.views, scripts: taskWishFolders.scripts } : {}),
  sessions: sessionsFolder,
  port: PAGE_PORT,
  hubPort: 0,
  viewTypes: false,
  ...(withBytes ? { plugins: [countBytes] } : {}),
  ...(withProblems ? { plugins: [problemsRoute] } : {}),
  ...(withBadModel ? { plugins: [badModelRoute] } : {}),
  ...(withRunProblems ? { plugins: [runProblemsRoute] } : {}),
  ...(withCodeCheck ? { plugins: [codeCheckRoute], codeCheck: { checker: holdingChecker() } } : {}),
  ...(withProblemSelection ? { plugins: [problemSelectionRoute] } : {}),
  ...(withAgentRing ? { plugins: [agentRingRoute] } : {}),
  ...(withWriteTools ? { plugins: [writeToolsRoute] } : {}),
  ...(withPackageProject ?
    {
      plugins: [packagesHold, ...(withSessionErrors ? [sessionLogRoute] : [])],
      packages: {
        root: projectFolders.project,
        workspaceText: 'packages:\n  - workbench\n  - product\n',
        npmrcText: undefined,
        first: { ok: true as const },
        install: ({ force }: { force: boolean }) => fakeInstall(force),
        view:
          withAgentPackages ? fakeView : (
            () => Promise.resolve({ ok: false as const, reason: 'The e2e server has no registry.' })
          ),
      },
      ...(withAgentPackages ? { agent: createWishBoxAdapter(agentPackagesScripts) } : {}),
    }
  : {}),
  ...(withWishAdapter ?
    {
      plugins: [wishBoxRoutes],
      agent: createWishBoxAdapter(wishBoxScripts, { onRequest: (kept) => wishRequests.push(kept) }),
      onCodeSync: countSync,
    }
  : {}),
})

state.run = () => {
  workbench.close().then(
    () => process.exit(0),
    () => process.exit(1),
  )
}
if (state.requested) {
  state.run()
}

if (withProblemFilters) {
  const file = resolve(root, 'tests', 'fixtures', 'problem-filters', 'problems.json')
  await workbench.problems?.set('fixture', JSON.parse(readFileSync(file, 'utf8')) as ProductProblem[])
}

if (withProblemSelection) {
  const file = resolve(root, 'tests', 'fixtures', 'problem-selection', 'problems.json')
  await workbench.problems?.set('fixture', JSON.parse(readFileSync(file, 'utf8')) as ProductProblem[])
}

if (withAgentRing) {
  const file = resolve(root, 'tests', 'fixtures', 'asset-calls.json')
  const lines: string[] = []
  callThroughClient(workbench, parseCalls(readFileSync(file, 'utf8'), file), (line) => lines.push(line)).then(
    (code) => {
      const value = (call: number, name: string) => {
        const line = lines.find((entry) => entry.startsWith(`wishem: call ${String(call)} `)) ?? ''
        const result = JSON.parse(line.slice(line.indexOf(' ok ') + 4) || 'null') as Record<string, unknown> | null
        return result?.[name]
      }
      if (code !== 0 || lines.some((line) => /^wishem: call (?:1|2|3|4|5|9|10) \w+: error/.test(line))) {
        agentRing.reject(new Error(lines.join('\n')))
        return
      }
      agentRing.resolve({
        s4: value(4, 'seq'),
        s10: value(10, 'seq'),
        png: value(2, 'hash'),
        svg: value(9, 'hash'),
        product: productCopy,
      })
    },
    agentRing.reject,
  )
}

if (withWriteTools) {
  const file = resolve(root, 'tests', 'fixtures', 'write-tools', 'write.json')
  const lines: string[] = []
  callThroughClient(workbench, parseCalls(readFileSync(file, 'utf8'), file), (line) => lines.push(line)).then(
    (code) => {
      const failed = (call: number) =>
        lines.some((line) => line.startsWith(`wishem: call ${String(call)} `) && line.includes(': error'))
      // Call 2 is the script that does not pass the check.
      if (code !== 0 || [1, 3, 4, 5].some(failed) || !failed(2)) {
        writeTools.reject(new Error(lines.join('\n')))
        return
      }
      const line = lines.find((entry) => entry.startsWith('wishem: call 1 ')) ?? ''
      const result = JSON.parse(line.slice(line.indexOf(' ok ') + 4)) as { seq: number }
      writeTools.resolve({ s1: result.seq })
    },
    writeTools.reject,
  )
}
