// Selects the UI spec files that a change needs, for each workspace package with the script `test:ui`.
// A package gets `none` or a sorted list of spec files of its `tests/` folder.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'

/** @typedef {'none' | string[]} UiSelection */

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
const allSpecs = (root, dir) => walk(join(root, dir), 'tests', []).filter((file) => SPEC.test(file))

const ownerOf = (packages, file) => {
  let best
  for (const pkg of packages.values()) {
    if (file.startsWith(`${pkg.dir}/`) && (best === undefined || pkg.dir.length > best.dir.length)) best = pkg
  }
  return best
}

/**
 * Selects the UI specs of a change for each package with `test:ui`: each added or changed spec file,
 * each spec that imports a changed file of `tests/`, and each spec of a package for a changed file of its `src/`
 * (a unit test file of `src/` excepted). No other file selects a spec.
 * `files` are the changed paths from the repository root.
 * @returns {Map<string, UiSelection>}
 */
export const selectUi = (packages, files, root) => {
  const chosen = new Map()
  for (const pkg of packages.values()) if (pkg.scripts['test:ui'] !== undefined) chosen.set(pkg.name, new Set())
  for (const file of files) {
    const owner = ownerOf(packages, file)
    const specs = owner && chosen.get(owner.name)
    if (specs === undefined) continue
    const rel = file.slice(owner.dir.length + 1)
    if (rel.startsWith('src/') && !/\.test\.[cm]?[jt]sx?$/.test(rel)) {
      for (const spec of allSpecs(root, owner.dir)) specs.add(spec)
      continue
    }
    if (!rel.startsWith('tests/') || rel.includes('__screenshots__/') || rel.endsWith('.md')) continue
    if (!SPEC.test(rel)) for (const spec of importers(root, owner.dir, rel)) specs.add(spec)
    else if (existsSync(join(root, file))) specs.add(rel)
  }
  return new Map([...chosen].map(([name, specs]) => [name, specs.size === 0 ? 'none' : [...specs].sort()]))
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
