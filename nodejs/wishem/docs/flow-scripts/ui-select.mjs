// Selects the UI spec files that a change needs, for each workspace package with the script `test:ui`.
// A package gets `none`, `all`, or a sorted list of spec files of its `tests/` folder.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'

/** @typedef {'none' | 'all' | string[]} UiSelection */

const SPEC = /(\.spec|\.ui\.test|\.guide\.test|\/local-registry\.test)\.ts$/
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

/** Gives each spec file of the `tests/` folder of a package. */
export const allSpecs = (root, dir) => walk(join(root, dir), 'tests', []).filter((file) => SPEC.test(file))

const ownerOf = (packages, file) => {
  let best
  for (const pkg of packages.values()) {
    if (file.startsWith(`${pkg.dir}/`) && (best === undefined || pkg.dir.length > best.dir.length)) best = pkg
  }
  return best
}

const STYLE_GUIDE_SPEC = 'tests/style-guide.spec.ts'
const SOURCE_IMPORT = /\bfrom\s*['"]([^'".][^'"]*)['"]/g

/** True for a changed file of `src/` that can change a page: no unit test file, no `.d.ts` file. */
const isSource = (rel) => rel.startsWith('src/') && !/\.test\.[cm]?[jt]sx?$/.test(rel) && !rel.endsWith('.d.ts')

/** Gives the names of the workspace packages that a file of `src/style-guide/` of a package imports. */
const guideImports = (root, dir, names) => {
  const found = new Set()
  for (const file of walk(join(root, dir), 'src/style-guide', [])) {
    for (const [, name] of readFileSync(join(root, dir, file), 'utf8').matchAll(SOURCE_IMPORT)) {
      const owner = [...names].find((own) => name === own || name.startsWith(`${own}/`))
      if (owner !== undefined) found.add(owner)
    }
  }
  return found
}

/** Gives the names of the packages that depend on `name`, directly or through other packages. */
const dependentsOf = (packages, name) => {
  const found = new Set()
  const queue = [name]
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const pkg of packages.values()) {
      if (pkg.dependencies.includes(next) && !found.has(pkg.name)) {
        found.add(pkg.name)
        queue.push(pkg.name)
      }
    }
  }
  return found
}

/**
 * Selects the UI specs of a change for each package with `test:ui`: `all` for a changed or deleted file of its `src/`
 * (a unit test file and a `.d.ts` file excepted), `all` for a package that depends on a package with a changed or
 * deleted file of `src/` (also through other packages), each added or changed spec file, each spec that imports a changed
 * file of `tests/`, and the style guide spec for a changed file of `src/` of a package that its style guide imports.
 * No other file selects a spec. `files` are the changed paths from the repository root.
 * @returns {Map<string, UiSelection>}
 */
export const selectUi = (packages, files, root) => {
  const chosen = new Map()
  const full = new Set()
  const sources = new Set()
  for (const pkg of packages.values()) if (pkg.scripts['test:ui'] !== undefined) chosen.set(pkg.name, new Set())
  for (const file of files) {
    const owner = ownerOf(packages, file)
    if (owner === undefined) continue
    const rel = file.slice(owner.dir.length + 1)
    if (isSource(rel)) sources.add(owner.name)
    const specs = chosen.get(owner.name)
    if (specs === undefined) continue
    if (isSource(rel)) full.add(owner.name)
    if (!rel.startsWith('tests/') || rel.includes('__screenshots__/') || rel.endsWith('.md')) continue
    if (!SPEC.test(rel)) for (const spec of importers(root, owner.dir, rel)) specs.add(spec)
    else if (existsSync(join(root, file))) specs.add(rel)
  }
  for (const name of sources)
    for (const dependent of dependentsOf(packages, name)) if (chosen.has(dependent)) full.add(dependent)
  const names = new Set([...packages.values()].map((pkg) => pkg.name))
  for (const [name, specs] of chosen) {
    const { dir } = packages.get(name)
    if (full.has(name) || sources.size === 0 || !existsSync(join(root, dir, STYLE_GUIDE_SPEC))) continue
    for (const own of guideImports(root, dir, names)) if (own !== name && sources.has(own)) specs.add(STYLE_GUIDE_SPEC)
  }
  return new Map(
    [...chosen].map(([name, specs]) => [
      name,
      full.has(name) ? 'all'
      : specs.size === 0 ? 'none'
      : [...specs].sort(),
    ]),
  )
}

/** True when `test:ui` runs `node --test`: a file argument after `--` does not narrow such a script. */
export const isDirect = (script) => /(^|\s)--test(-[\w-]+)?(=|\s|$)/.test(script)

const globOf = (word) => new RegExp(`^${word.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`)

/**
 * Gives the commands that run only `files` with a `node --test` script of `test:ui`, as argument lists.
 * A `node --test` step runs the files that its paths name. The Playwright step runs each other file.
 * A step with no file, and a step that is neither, does not run.
 */
export const directSteps = (script, files) => {
  const steps = script.split('&&').map((text) => {
    const words = text
      .trim()
      .split(/\s+/)
      .map((word) => word.replaceAll('"', ''))
    const paths = words.filter((word) => word.startsWith('tests/'))
    return {
      words: words.filter((word) => !word.startsWith('tests/')),
      node: words.includes('--test') || words.some((word) => word.startsWith('--test-')),
      playwright: /\bplaywright test\b/.test(text),
      globs: paths.map(globOf),
    }
  })
  const claimed = (file) => steps.some((step) => step.node && step.globs.some((glob) => glob.test(file)))
  const lost = files.filter((file) => !claimed(file) && !steps.some((step) => step.playwright))
  if (lost.length > 0) throw new Error(`no step of test:ui runs ${lost.join(', ')}`)
  return steps.flatMap((step) => {
    const mine =
      step.node ? files.filter((file) => step.globs.some((glob) => glob.test(file)))
      : step.playwright ? files.filter((file) => !claimed(file))
      : []
    return mine.length > 0 ? [[...step.words, ...mine]] : []
  })
}
