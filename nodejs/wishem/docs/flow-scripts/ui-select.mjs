// Selects the UI specs that a change needs, for each workspace package with the script `test:ui`.
// A spec-level package (`SPEC_LEVEL`) gets `none`, a sorted list of spec files, or `all`.
// Each other package with `test:ui` gets `none` or `all`.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'

export const SPEC_LEVEL = ['@thrashplay/wishem-workbench-app', '@thrashplay/wishem-pixi-page']

/**
 * @typedef {{ package: string, name: string, sources: string[], specs: string[] }} UiMapEntry
 * @typedef {'none' | 'all' | string[]} UiSelection
 */

const APP = '@thrashplay/wishem-workbench-app'
const PIXI = '@thrashplay/wishem-pixi-page'
const W = 'nodejs/wishem'
const APP_FIXTURES = `${W}/workbench-app/tests/fixtures`
const SAMPLE = `${W}/sample-product/`
const FAKE_IMAGE = `${W}/fake-image-service/`
const HOST = `${W}/host-nodejs/`
const REACT = `${W}/renderer-react/`
const UPDATE = `${W}/update/`
const WORKBENCH = `${W}/workbench/`
const INPUT_MAP = `${W}/sample-product/fixtures/input-map/`

/**
 * One entry for each Playwright project. `sources` are path prefixes from the repository root
 * (a prefix that ends with `/` is a folder). `specs` are paths relative to the package.
 * A source that the specs of the project use through an import or a fixture is listed.
 * A source that is not clear is not listed: a UI package selects all its specs for it.
 * @type {UiMapEntry[]}
 */
export const UI_MAP = [
  {
    package: APP,
    name: 'style-guide',
    sources: [`${W}/workbench-app/src/style-guide/`, `${W}/workbench-app/style-guide.html`],
    specs: ['tests/style-guide.spec.ts'],
  },
  { package: APP, name: 'workbench', sources: [WORKBENCH], specs: ['tests/workbench.spec.ts'] },
  {
    package: APP,
    name: 'workbench-scripts',
    sources: [WORKBENCH, UPDATE],
    specs: ['tests/workbench-scripts.spec.ts', 'tests/workbench-scripts.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'stage-send',
    sources: [SAMPLE, `${APP_FIXTURES}/stage-send/`],
    specs: ['tests/stage-send.guide.spec.ts'],
  },
  { package: APP, name: 'product', sources: [SAMPLE], specs: ['tests/product.spec.ts'] },
  { package: APP, name: 'list', sources: [`${APP_FIXTURES}/list-product/`], specs: ['tests/product-list.spec.ts'] },
  { package: APP, name: 'refs', sources: [`${APP_FIXTURES}/refs/`], specs: ['tests/refs.guide.spec.ts'] },
  {
    package: APP,
    name: 'refs-write',
    sources: [UPDATE, `${APP_FIXTURES}/refs-write/`],
    specs: ['tests/refs-write.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'refs-play',
    sources: [UPDATE, `${APP_FIXTURES}/refs-write/`],
    specs: ['tests/refs-play.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'refs-fault',
    sources: [UPDATE, `${APP_FIXTURES}/refs-write/`],
    specs: ['tests/refs-fault.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'bytes',
    sources: [SAMPLE, `${APP_FIXTURES}/bytes/`],
    specs: ['tests/bytes.guide.spec.ts', 'tests/images.guide.spec.ts', 'tests/assets.spec.ts'],
  },
  {
    package: APP,
    name: 'import',
    sources: [SAMPLE, `${APP_FIXTURES}/import/`],
    specs: ['tests/import-files.guide.spec.ts', 'tests/import.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'agent-ring',
    sources: [SAMPLE, `${APP_FIXTURES}/asset-calls.json`],
    specs: ['tests/agent-ring.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'write-tools',
    sources: [SAMPLE, `${APP_FIXTURES}/write-tools/`],
    specs: ['tests/write-tools.guide.spec.ts'],
  },
  { package: APP, name: 'wish-box', sources: [SAMPLE], specs: ['tests/wish-box.guide.spec.ts'] },
  { package: APP, name: 'type-edit', sources: [SAMPLE], specs: ['tests/type-edit.guide.spec.ts'] },
  {
    package: APP,
    name: 'stage-fit',
    sources: [REACT],
    specs: ['tests/stage-fit.guide.spec.ts', 'tests/layout.guide.spec.ts', 'tests/position.guide.spec.ts'],
  },
  { package: APP, name: 'input-map', sources: [SAMPLE, INPUT_MAP], specs: ['tests/input-map.guide.spec.ts'] },
  {
    package: APP,
    name: 'input-map-gamepad',
    sources: [SAMPLE, INPUT_MAP],
    specs: ['tests/gamepad.guide.spec.ts'],
  },
  { package: APP, name: 'run-keys', sources: [SAMPLE, INPUT_MAP], specs: ['tests/run-keys.guide.spec.ts'] },
  {
    package: APP,
    name: 'stage-keys',
    sources: [SAMPLE, INPUT_MAP, `${APP_FIXTURES}/stage-keys/`],
    specs: ['tests/stage-keys.guide.spec.ts'],
  },
  { package: APP, name: 'problems', sources: [`${APP_FIXTURES}/problems/`], specs: ['tests/problems.guide.spec.ts'] },
  {
    package: APP,
    name: 'type-panel',
    sources: [SAMPLE, `${APP_FIXTURES}/type-panel/`],
    specs: ['tests/type-panel.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'list-filter',
    sources: [`${APP_FIXTURES}/list-filter/`],
    specs: ['tests/list-filter.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'asset-list',
    sources: [`${APP_FIXTURES}/asset-list/`],
    specs: [
      'tests/asset-list.guide.spec.ts',
      'tests/asset-list.limit.guide.spec.ts',
      'tests/assets-section.limit.guide.spec.ts',
    ],
  },
  {
    package: APP,
    name: 'image-list',
    sources: [`${APP_FIXTURES}/image-list/`],
    specs: ['tests/image-list.guide.spec.ts', 'tests/image-list.limit.guide.spec.ts'],
  },
  { package: APP, name: 'packages', sources: [], specs: ['tests/packages.guide.spec.ts'] },
  { package: APP, name: 'session-errors', sources: [], specs: ['tests/session-errors.guide.spec.ts'] },
  {
    package: APP,
    name: 'secrets',
    sources: [`${APP_FIXTURES}/secrets/`],
    specs: ['tests/secrets.guide.spec.ts', 'tests/link-retry.spec.ts'],
  },
  {
    package: APP,
    name: 'agent-packages',
    sources: [`${APP_FIXTURES}/agent-packages/`],
    specs: ['tests/agent-packages.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'project-views',
    sources: [`${APP_FIXTURES}/project-views/`],
    specs: ['tests/project-views.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'view-problems',
    sources: [SAMPLE],
    specs: ['tests/view-problems.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'project-views-files',
    sources: [`${APP_FIXTURES}/project-views/`],
    specs: ['tests/project-views-files.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'tasks',
    sources: [
      FAKE_IMAGE,
      HOST,
      `${APP_FIXTURES}/tasks/`,
      `${APP_FIXTURES}/tasks-milestone/`,
      `${APP_FIXTURES}/tasks-status/`,
      `${APP_FIXTURES}/motion/`,
    ],
    specs: [
      'tests/tasks.cycle.guide.spec.ts',
      'tests/tasks.failed.guide.spec.ts',
      'tests/tasks.invalid.guide.spec.ts',
      'tests/tasks.milestone.guide.spec.ts',
      'tests/tasks.motion.guide.spec.ts',
      'tests/tasks.port.guide.spec.ts',
      'tests/tasks.restart.guide.spec.ts',
      'tests/tasks.stage.guide.spec.ts',
      'tests/tasks.status.guide.spec.ts',
    ],
  },
  {
    package: APP,
    name: 'task-wish',
    sources: [FAKE_IMAGE, HOST, `${APP_FIXTURES}/task-wish/`],
    specs: ['tests/task-wish.guide.spec.ts'],
  },
  { package: APP, name: 'names', sources: [`${APP_FIXTURES}/names/`], specs: ['tests/names.guide.spec.ts'] },
  {
    package: APP,
    name: 'import-types',
    sources: [`${APP_FIXTURES}/image-types/`, `${APP_FIXTURES}/type-panel/`],
    specs: ['tests/import-image-types.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'project-build',
    sources: [`${APP_FIXTURES}/project-build/`, `${W}/product-build/`, `${W}/command/`],
    specs: ['tests/project-build.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'project-export',
    sources: [`${APP_FIXTURES}/project-build/`, `${W}/product-build/`, `${W}/command/`, `${W}/windows-export/`],
    specs: ['tests/project-export.guide.spec.ts'],
  },
  { package: APP, name: 'stage-restart', sources: [SAMPLE], specs: ['tests/stage-restart.guide.spec.ts'] },
  { package: APP, name: 'run', sources: [SAMPLE], specs: ['tests/run.guide.spec.ts'] },
  { package: APP, name: 'live-values', sources: [SAMPLE], specs: ['tests/live-values.guide.spec.ts'] },
  { package: APP, name: 'scripts', sources: [SAMPLE, UPDATE, `${W}/clock/`], specs: ['tests/scripts.guide.spec.ts'] },
  { package: APP, name: 'reload', sources: [], specs: ['tests/reload.guide.spec.ts'] },
  { package: APP, name: 'reload-faults', sources: [], specs: ['tests/reload-faults.guide.spec.ts'] },
  { package: APP, name: 'script-waits', sources: [], specs: ['tests/script-waits.guide.spec.ts'] },
  { package: APP, name: 'code', sources: [REACT], specs: ['tests/code.guide.spec.ts'] },
  { package: APP, name: 'order', sources: [SAMPLE], specs: ['tests/order-enabled.guide.spec.ts'] },
  { package: APP, name: 'structure', sources: [SAMPLE], specs: ['tests/structure.guide.spec.ts'] },
  { package: APP, name: 'asset-select', sources: [], specs: ['tests/asset-select.guide.spec.ts'] },
  {
    package: APP,
    name: 'pixel-view',
    sources: [SAMPLE, `${APP_FIXTURES}/asset-list/`, `${APP_FIXTURES}/pixel-view/`],
    specs: ['tests/pixel-view.guide.spec.ts'],
  },
  {
    package: APP,
    name: 'tool-tabs',
    sources: [
      SAMPLE,
      REACT,
      `${APP_FIXTURES}/tool-tabs/`,
      `${W}/image-pipeline/`,
      `${W}/workbench-archive/src/launcher/`,
      `${APP_FIXTURES}/import/drop/`,
    ],
    specs: ['tests/tabs.guide.spec.ts', 'tests/image-tab.guide.spec.ts'],
  },
  {
    package: PIXI,
    name: 'pixi-page',
    sources: [`${W}/renderer-pixi/`, SAMPLE, HOST, `${W}/scripts/`],
    specs: ['tests/images.guide.spec.ts', 'tests/pixi-page.spec.ts', 'tests/reconnect.spec.ts'],
  },
]

const SPEC = /\.spec\.ts$/
const SKIP = new Set(['node_modules', '__screenshots__'])

const walk = (base, rel, out) => {
  const folder = join(base, rel)
  if (!existsSync(folder)) return out
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const path = posix.join(rel, entry.name)
    if (entry.isDirectory()) walk(base, path, out)
    else out.push(path)
  }
  return out
}

/** Lists the spec files of `<dir>/tests/` (sorted, relative to the package). */
export const specFiles = (root, dir) =>
  walk(join(root, dir), 'tests', [])
    .filter((file) => SPEC.test(file))
    .sort()

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g

/** Gives the paths that a relative import of a file can name (the `.js` form maps to `.ts`). */
const importTargets = (file, text) =>
  [...text.matchAll(IMPORT)].flatMap((match) => {
    const path = posix.join(posix.dirname(file), match[1])
    return [path, path.replace(/\.js$/, '.ts'), path.replace(/\.js$/, '.tsx')]
  })

/** Gives the specs of a package that import `target`, directly or through other files of `tests/`. */
const importers = (root, dir, target) => {
  const files = walk(join(root, dir), 'tests', []).filter((file) => /\.(?:ts|tsx|mts|js|mjs)$/.test(file))
  const edges = new Map(files.map((file) => [file, importTargets(file, readFileSync(join(root, dir, file), 'utf8'))]))
  const reached = new Set([target])
  for (let grew = true; grew;) {
    grew = false
    for (const [file, targets] of edges) {
      if (!reached.has(file) && targets.some((path) => reached.has(path))) {
        reached.add(file)
        grew = true
      }
    }
  }
  return files.filter((file) => SPEC.test(file) && reached.has(file) && file !== target)
}

const isQuiet = (file) =>
  /\.md$/.test(file) || /(^|\/)src\/.*\.test\.[^/]+$/.test(file) || file.includes('__screenshots__/')

const matches = (source, file) => (source.endsWith('/') ? file.startsWith(source) : file === source)

const ownerOf = (packages, file) => {
  let best
  for (const pkg of packages.values()) {
    if (file.startsWith(`${pkg.dir}/`) && (best === undefined || pkg.dir.length > best.dir.length)) best = pkg
  }
  return best
}

const join2 = (current, next) => {
  if (current === 'all' || next === 'all') return 'all'
  if (current === 'none' && next === 'none') return 'none'
  return [...new Set([...(current === 'none' ? [] : current), ...(next === 'none' ? [] : next)])].sort()
}

/**
 * Selects the UI specs of a change for each package with `test:ui`.
 * `files` are the changed paths from the repository root. `map` is the UI map.
 * @returns {Map<string, UiSelection>}
 */
export const selectUi = (packages, files, root, map = UI_MAP) => {
  const result = new Map()
  for (const pkg of packages.values()) if (pkg.scripts['test:ui'] !== undefined) result.set(pkg.name, 'none')
  const add = (name, selection) => {
    if (result.has(name)) result.set(name, join2(result.get(name), selection))
  }
  for (const file of files) {
    if (isQuiet(file)) continue
    const owner = ownerOf(packages, file)
    const rel = owner === undefined ? undefined : file.slice(owner.dir.length + 1)
    const hasUi = owner !== undefined && result.has(owner.name)
    const specLevel = hasUi && SPEC_LEVEL.includes(owner.name)
    if (specLevel && rel.startsWith('tests/')) {
      if (SPEC.test(rel)) {
        if (existsSync(join(root, file))) add(owner.name, [rel])
      } else {
        const mapped = map.filter((entry) => entry.sources.some((source) => matches(source, file)))
        if (mapped.length > 0) {
          for (const entry of mapped) add(entry.package, entry.specs)
        } else {
          const found = importers(root, owner.dir, rel)
          add(owner.name, found.length > 0 ? found : 'all')
        }
      }
      continue
    }
    const entries = map.filter((entry) => entry.sources.some((source) => matches(source, file)))
    if (entries.length > 0) {
      for (const entry of entries) add(entry.package, entry.specs)
    } else if (hasUi) {
      add(owner.name, 'all')
    }
  }
  return result
}
