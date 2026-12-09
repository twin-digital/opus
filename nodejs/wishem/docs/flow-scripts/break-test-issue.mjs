// Usage: node break-test-issue.mjs --change --pr <pull request number> [--dry]
// Run it after the merge of a change. It reads the merged pull request and its changed files from GitHub.
// A library package is a package of nodejs/wishem/ that a different package has in `dependencies` (read from origin/main).
// For each library package whose source files the pull request changed, it keeps at most one break-test issue that waits
// (board status Todo): it appends a block for the pull request to that issue, or it creates the issue.
// An issue that is In Progress, Blocked, or Done does not wait, so the script creates a new one.
// The issue has the title "Break-test: <package>", the type Review, the label app:wishem, the milestone 33 (`[WSH] Break-tests`), and the project 6.
// It reads and writes the board with REST projectsV2 calls (no GraphQL).
// A rerun for the same pull request appends nothing. It repairs the type, the project 6, and a missing status of an open issue.
// With --dry, the script prints what it would do and writes nothing. Exit code: 0 done, 1 an error or an unmerged pull request, 2 usage.
import { execFileSync } from 'node:child_process'
import { isMain } from './main-guard.mjs'
import { parseArgs } from 'node:util'
import { execGh } from './rate-limit.mjs'

const REPO = 'twin-digital/opus'
const MILESTONE = 33
const ORG = 'twin-digital'
const PROJECT = 6
const STATUS_FIELD = 451429469
const STATUS_OPTIONS = { Todo: 'd9fe5c0f', 'In Progress': 'f04b0216', Blocked: '6e1cb228', Done: 'f27ade21' }
const STATUS_NAMES = Object.fromEntries(Object.entries(STATUS_OPTIONS).map(([name, id]) => [id, name]))
const WISHEM = 'nodejs/wishem/'
const USAGE = 'usage: node break-test-issue.mjs --change --pr <pull request number> [--dry]'
const KNOWN_STATUS = new Set(['Todo', 'In Progress', 'Blocked', 'Done'])
const CODE_FILE = /\.(?:[cm]?[jt]sx?|gd|cs)$/
const SKIPPED_FILE = /\.(?:test|spec|gen|e2e)\.[^/]+$|\.config\.[^/]+$|^test-support|test-support\./
const SKIPPED_FOLDERS = new Set(['test', 'tests', '__tests__', '__mocks__', 'e2e', 'docs'])
const SKIPPED_FOLDER = /\.config\.d$|test-support|fixture/

export const titleOf = (pkg) => `Break-test: ${pkg}`

/** Returns the set of package folders that a different package of the list has in `dependencies`. */
export const libraryPackages = (manifests) => {
  const dirOfName = new Map(manifests.map(({ dir, json }) => [json.name, dir]))
  const libraries = new Set()
  for (const { dir, json } of manifests) {
    for (const name of Object.keys(json.dependencies ?? {})) {
      const target = dirOfName.get(name)
      if (target !== undefined && target !== dir) libraries.add(target)
    }
  }
  return libraries
}

/** True for a code file of a package that is not a test, a fixture, generated, a document, or tool config (the path is relative to the package folder). */
export const isSourceFile = (path) => {
  const folders = path.split('/').slice(0, -1)
  return (
    CODE_FILE.test(path) &&
    !SKIPPED_FILE.test(path.split('/').at(-1)) &&
    !folders.some((folder) => SKIPPED_FOLDERS.has(folder) || SKIPPED_FOLDER.test(folder))
  )
}

/** Returns a Map of package folder to its sorted source files, for library packages only. */
export const sourceFilesByPackage = (files, libraries) => {
  const found = new Map()
  for (const file of files) {
    if (!file.startsWith(WISHEM)) continue
    const rest = file.slice(WISHEM.length)
    const slash = rest.indexOf('/')
    const pkg = rest.slice(0, slash)
    if (slash < 0 || !libraries.has(pkg) || !isSourceFile(rest.slice(slash + 1))) continue
    found.set(pkg, [...(found.get(pkg) ?? []), file])
  }
  return new Map([...found].map(([pkg, list]) => [pkg, list.toSorted()]).toSorted(([a], [b]) => a.localeCompare(b)))
}

const DOCS = 'https://github.com/twin-digital/opus/blob/main/nodejs/wishem/docs'

/** Returns the block for one pull request: the heading, the marker, the range, and the files. */
export const renderBlock = (pr, range, files) =>
  [
    `## Added by #${pr}`,
    `<!-- break-test-pr:${pr} -->`,
    `Range: \`${range}\``,
    `Source files:\n${[...new Set(files)]
      .toSorted()
      .map((file) => `- \`${file}\``)
      .join('\n')}`,
  ].join('\n\n')

/** Returns the body of a new break-test issue. */
export const renderBody = (
  pkg,
  pr,
  range,
  files,
) => `A break-test of the library package \`${pkg}\`. The rules are in [\`flow/break-tests.md\`](${DOCS}/flow/break-tests.md) and in [\`break-test-rules.md\`](${DOCS}/break-test-rules.md).

## Result

- One pull request that changes tests only, with the totals of the two passes in its description.
- One issue of the type \`Bug\` for each fault of the source that the break-test finds, in the milestone that the lead agent chooses.

## Scope

The scope is the current code of the source files in the blocks below. The pull requests show where to look first.

${renderBlock(pr, range, files)}`

/** Returns the body with the block of the pull request at its end. The old text stays as it is. */
export const appendBlock = (body, pr, range, files) => {
  const eol = (body ?? '').includes('\r\n') ? '\r\n' : '\n'
  const block = renderBlock(pr, range, files).replaceAll('\n', eol)
  const old = (body ?? '').trimEnd()
  return old === '' ? block : `${old}${eol}${eol}${block}`
}

/** True when the body lists the pull request: the marker of a block, or a list line `- #<n>:`. */
export const listsPr = (body, pr) =>
  (body ?? '').includes(`<!-- break-test-pr:${pr} -->`) || new RegExp(`^[ \\t]*- #${pr}:`, 'm').test(body ?? '')

/**
 * Decides what to do for one package. `issues` hold `number`, `title`, `state`, `status`, and `body`.
 * Returns `{ action: 'create' }`, `{ action: 'add', issue }`, or `{ action: 'none', issue }`.
 */
export const decide = (pkg, pr, issues) => {
  const mine = issues.filter((issue) => issue.title === titleOf(pkg))
  const listing = mine.find((issue) => listsPr(issue.body, pr))
  if (listing) return { action: 'none', issue: listing }
  for (const issue of mine) {
    if (issue.state === 'open' && issue.status !== undefined && !KNOWN_STATUS.has(issue.status)) {
      throw new Error(`#${issue.number} has the board status ${issue.status}: it is not read as Todo`)
    }
  }
  const waiting = mine
    .filter((issue) => issue.state === 'open' && (issue.status === 'Todo' || issue.status === undefined))
    .toSorted((a, b) => a.number - b.number)[0]
  return waiting ? { action: 'add', issue: waiting } : { action: 'create' }
}

/** Sets the type, the project 6, and a missing status of an issue. Returns the names of the repairs. */
const repair = (issue, deps, dry) => {
  const done = []
  if (issue.type !== 'Review') {
    if (!dry) deps.setType(issue.number)
    done.push('type')
  }
  let item = issue.item6
  if (item === undefined) {
    if (!dry) item = deps.addItem('6', issue.number)
    done.push('project 6')
  }
  if (issue.status === undefined) {
    if (!dry) deps.setTodo(item)
    done.push('status Todo')
  }
  return done
}

const repairNote = (done, dry) =>
  done.length === 0 ? '' : ` (${dry ? 'would repair' : 'repaired'}: ${done.join(', ')})`

/** Runs the mode `--change`. Returns `{ output, code }`. The deps read and write GitHub. */
export const changeMode = async ({ pr, dry }, deps) => {
  const pull = deps.readPull(pr)
  if (pull.merged !== true) return { output: `break-test-issue: pull request ${pr} is not merged`, code: 1 }
  const manifests = deps.readManifests()
  if (manifests.length === 0) throw new Error('no package manifest found on origin/main')
  const byPackage = sourceFilesByPackage(deps.readFiles(pr), libraryPackages(manifests))
  if (byPackage.size === 0) {
    return { output: `pull request ${pr}: no source file of a library package changed`, code: 0 }
  }
  let issues
  try {
    issues = deps.readIssues([...byPackage.keys()].map(titleOf))
  } catch (error) {
    return {
      output: `break-test-issue: cannot read the issues or their board status: ${String(error.stderr ?? error.message).trim()}`,
      code: 1,
    }
  }
  const range = `${pull.merge_commit_sha}^..${pull.merge_commit_sha}`
  const out = []
  let code = 0
  for (const [pkg, files] of byPackage) {
    try {
      const plan = decide(pkg, pr, issues)
      if (plan.action === 'none') {
        const done = plan.issue.state === 'open' ? repair(plan.issue, deps, dry) : []
        out.push(`${pkg}: #${plan.issue.number} already lists #${pr}${repairNote(done, dry)}`)
      } else if (plan.action === 'add') {
        const body = appendBlock(plan.issue.body, pr, range, files)
        const done = repair(plan.issue, deps, dry)
        if (!dry) deps.updateBody(plan.issue.number, body)
        out.push(
          dry ?
            `${pkg}: would add #${pr} to #${plan.issue.number}${repairNote(done, dry)}\n\n${renderBlock(pr, range, files)}\n`
          : `${pkg}: #${pr} added to #${plan.issue.number}${repairNote(done, dry)}`,
        )
      } else {
        const body = renderBody(pkg, pr, range, files)
        if (dry) out.push(`${pkg}: would create "${titleOf(pkg)}"\n\n${body}\n`)
        else {
          const created = deps.createIssue(titleOf(pkg), body)
          repair(created, deps, dry)
          out.push(`${pkg}: created #${created.number}`)
        }
      }
    } catch (error) {
      out.push(`${pkg}: error: ${String(error.message).replaceAll(/\s+/g, ' ')}`)
      code = 1
    }
  }
  return { output: out.join('\n'), code }
}

/** Returns the deps of `changeMode`. `exec` and `root` are replaceable for tests. */
export const defaults = ({
  exec = execFileSync,
  root = exec('git', ['rev-parse', '--show-toplevel'], { cwd: process.cwd(), encoding: 'utf8' }).trim(),
} = {}) => {
  const env = { ...process.env, GH_ORG: 'twin-digital' }
  const gh = (args, input) => execGh(args, { env, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, exec).trim()
  const git = (...args) =>
    exec('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const api = (method, path, body) =>
    JSON.parse(gh(['api', '--method', method, `repos/${REPO}/${path}`, '--input', '-'], JSON.stringify(body ?? {})))
  return {
    readPull: (pr) => JSON.parse(gh(['api', `repos/${REPO}/pulls/${pr}`])),
    readFiles: (pr) =>
      gh([
        'api',
        '--paginate',
        `repos/${REPO}/pulls/${pr}/files?per_page=100`,
        '--jq',
        '.[] | select(.status != "removed") | .filename',
      ])
        .split('\n')
        .filter((line) => line !== ''),
    readManifests: () => {
      git('fetch', '-q', 'origin', 'main')
      const dirs = git('ls-tree', 'origin/main', WISHEM)
        .split('\n')
        .filter((line) => /^\d+ tree /.test(line))
        .map((line) => line.split('\t')[1])
      const manifests = []
      for (const dir of dirs) {
        const file = `${dir}/package.json`
        if (git('ls-tree', '--name-only', 'origin/main', file) === '') continue
        manifests.push({ dir: dir.slice(WISHEM.length), json: JSON.parse(git('show', `origin/main:${file}`)) })
      }
      if (manifests.length === 0) throw new Error('no package manifest found on origin/main')
      return manifests
    },
    readIssues: (titles) => {
      const lines = gh([
        'api',
        '--paginate',
        `repos/${REPO}/issues?state=all&milestone=${MILESTONE}&per_page=100`,
        '--jq',
        '.[] | select(.pull_request == null) | {number, title, body, state, url: .html_url, type: .type.name} | @json',
      ])
      const issues = lines === '' ? [] : lines.split('\n').map((line) => JSON.parse(line))
      // Only an open issue of a changed package needs its item.
      const needed = issues.filter((issue) => issue.state === 'open' && titles.includes(issue.title))
      const items = new Map()
      if (needed.length > 0) {
        const read = gh([
          'api',
          '--paginate',
          '-X',
          'GET',
          `orgs/${ORG}/projectsV2/${PROJECT}/items?per_page=100&fields[]=${STATUS_FIELD}`,
          '--jq',
          `.[] | select(.content.html_url // "" | test("/issues/")) | select(.content.repository_url | endswith("/opus")) | {id, number: .content.number, option: ([.fields[] | select(.id == ${STATUS_FIELD}) | .value.id] | first)} | @json`,
        ])
        for (const line of read.split('\n').filter(Boolean)) {
          const item = JSON.parse(line)
          items.set(item.number, item)
        }
      }
      return issues.map((issue) => {
        const item = needed.includes(issue) ? items.get(issue.number) : undefined
        return {
          ...issue,
          type: issue.type ?? undefined,
          status: item?.option == null ? undefined : (STATUS_NAMES[item.option] ?? String(item.option)),
          item6: item === undefined ? undefined : String(item.id),
        }
      })
    },
    createIssue: (title, body) => {
      const issue = api('POST', 'issues', { title, labels: ['app:wishem'], milestone: MILESTONE, body })
      return { number: issue.number, url: issue.html_url }
    },
    updateBody: (number, body) => {
      api('PATCH', `issues/${number}`, { body })
    },
    setType: (number) => {
      api('PATCH', `issues/${number}`, { type: 'Review' })
    },
    addItem: (_project, number) =>
      String(
        JSON.parse(
          gh(
            ['api', '--method', 'POST', `orgs/${ORG}/projectsV2/${PROJECT}/items`, '--input', '-'],
            JSON.stringify({ type: 'Issue', owner: ORG, repo: 'opus', number }),
          ),
        ).id,
      ),
    setTodo: (id) => {
      gh(
        ['api', '--method', 'PATCH', `orgs/${ORG}/projectsV2/${PROJECT}/items/${id}`, '--input', '-'],
        JSON.stringify({ fields: [{ id: STATUS_FIELD, value: STATUS_OPTIONS.Todo }] }),
      )
    },
  }
}

if (isMain(import.meta.url)) {
  let values
  try {
    ;({ values } = parseArgs({
      args: process.argv.slice(2),
      options: { change: { type: 'boolean' }, pr: { type: 'string' }, dry: { type: 'boolean', default: false } },
    }))
  } catch {
    console.error(USAGE)
    process.exit(2)
  }
  if (!values.change || !/^\d+$/.test(values.pr ?? '')) {
    console.error(USAGE)
    process.exit(2)
  }
  try {
    const { output, code } = await changeMode({ pr: Number(values.pr), dry: values.dry }, defaults())
    console.log(output)
    process.exit(code)
  } catch (error) {
    console.error(`break-test-issue: ${String(error.stderr ?? error.message).trim()}`)
    process.exit(1)
  }
}
