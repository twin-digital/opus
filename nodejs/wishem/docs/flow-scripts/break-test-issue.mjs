// Usage: node break-test-issue.mjs --change --pr <pull request number> [--dry]
// Run it after the merge of a change. It reads the merged pull request and its changed files from GitHub.
// A library package is a package of nodejs/wishem/ that a different package has in `dependencies` (read from origin/main).
// For each library package whose source files the pull request changed, it keeps at most one break-test issue that waits
// (board status Todo): it adds the pull request and the files to that issue, or it creates the issue.
// An issue that is In Progress, Blocked, or Done does not wait, so the script creates a new one.
// The issue has the title "Break-test: `<package>`", the type Review, the label `app:wishem`, the milestone 33 (`[WSH] Break-tests`), and both projects.
// A rerun for the same pull request changes nothing. A status that the script cannot read for an open issue is an error.
// With --dry, the script prints what it would do and writes nothing. Exit code: 0 done, 1 an error or an unmerged pull request, 2 usage.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { setStatus } from './board.mjs'

const REPO = 'twin-digital/opus'
const MILESTONE = 33
const WISHEM = 'nodejs/wishem/'
const USAGE = 'usage: node break-test-issue.mjs --change --pr <pull request number> [--dry]'
const KNOWN_STATUS = new Set(['Todo', 'In Progress', 'Blocked', 'Done'])
const SOURCE_FOLDERS = new Set(['src', 'godot'])
const SOURCE_EXTENSIONS = /\.(?:[cm]?[jt]sx?|gd)$/
const TEST_FILE = /\.(?:test|spec)\.[^/]+$/
const TEST_FOLDERS = new Set(['test', 'tests', '__tests__', '__mocks__'])

export const titleOf = (pkg) => `Break-test: \`${pkg}\``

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

/** True for a source file inside a package (the path is relative to the package folder). */
export const isSourceFile = (path) => {
  const parts = path.split('/')
  return (
    parts.length > 1 &&
    SOURCE_FOLDERS.has(parts[0]) &&
    SOURCE_EXTENSIONS.test(path) &&
    !TEST_FILE.test(path) &&
    !parts.slice(1, -1).some((part) => TEST_FOLDERS.has(part))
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
const PRS_MARK = '- Pull requests:\n'
const FILES_MARK = '- Source files:\n'
const RESULT_MARK = '\n## Result'

/** Returns the body of a break-test issue. */
export const renderBody = (pkg, prs, files) => {
  const sortedPrs = [...new Set(prs)].toSorted((a, b) => a - b)
  const sortedFiles = [...new Set(files)].toSorted()
  return `A break-test of the library package \`${pkg}\`. The rules are in [\`flow/break-tests.md\`](${DOCS}/flow/break-tests.md) and in [\`break-test-rules.md\`](${DOCS}/break-test-rules.md).

## Scope

- The current code of the source files below. The pull requests show where to look first. Skip a line that an earlier break-test covered and that did not change.
${PRS_MARK}${sortedPrs.map((pr) => `  - #${pr}\n`).join('')}${FILES_MARK}${sortedFiles.map((file) => `  - \`${file}\`\n`).join('')}${RESULT_MARK}

- One pull request that changes tests only, with the totals of the two passes in its description.
- One issue of the type \`Bug\`, in the milestone \`[WSH] R1 Tech Debt\`, for each fault of the source that the break-test finds.`
}

/** Returns `{ prs, files }` of the scope of a body, or null when the body has no scope section. */
export const parseBody = (body) => {
  const prsAt = body.indexOf(PRS_MARK)
  const filesAt = body.indexOf(FILES_MARK)
  const resultAt = body.indexOf(RESULT_MARK)
  if (prsAt < 0 || filesAt < prsAt || resultAt < filesAt) return null
  const prs = [...body.slice(prsAt, filesAt).matchAll(/^ {2}- #(\d+)\s*$/gm)].map((match) => Number(match[1]))
  const files = [...body.slice(filesAt, resultAt).matchAll(/^ {2}- `([^`]+)`\s*$/gm)].map((match) => match[1])
  return { prs: prs.toSorted((a, b) => a - b), files: files.toSorted() }
}

/** Returns the body with the pull request and the files added. Throws when the body has no scope section. */
export const mergeBody = (body, pkg, pr, files) => {
  const scope = parseBody(body)
  if (scope === null) throw new Error(`the body has no scope section: ${pkg}`)
  return renderBody(pkg, [...scope.prs, pr], [...scope.files, ...files])
}

/**
 * Decides what to do for one package. `issues` hold `number`, `title`, `state`, `status`, and `body`.
 * Returns `{ action: 'create' }`, `{ action: 'add', number, body }`, or `{ action: 'none', number }`.
 */
export const decide = (pkg, pr, files, issues) => {
  const mine = issues.filter((issue) => issue.title === titleOf(pkg))
  const listing = mine.find((issue) => parseBody(issue.body ?? '')?.prs.includes(pr))
  if (listing) return { action: 'none', number: listing.number }
  for (const issue of mine) {
    if (issue.state === 'open' && !KNOWN_STATUS.has(issue.status)) {
      throw new Error(`#${issue.number} has the board status ${String(issue.status)}: it is not read as Todo`)
    }
  }
  const waiting = mine
    .filter((issue) => issue.state === 'open' && issue.status === 'Todo')
    .toSorted((a, b) => a.number - b.number)[0]
  if (!waiting) return { action: 'create' }
  return { action: 'add', number: waiting.number, body: mergeBody(waiting.body ?? '', pkg, pr, files) }
}

/** Runs the mode `--change`. Returns `{ output, code }`. The deps read and write GitHub. */
export const changeMode = async ({ pr, dry }, deps) => {
  const pull = deps.readPull(pr)
  if (pull.merged !== true) return { output: `break-test-issue: pull request ${pr} is not merged`, code: 1 }
  const libraries = libraryPackages(deps.readManifests())
  const byPackage = sourceFilesByPackage(deps.readFiles(pr), libraries)
  if (byPackage.size === 0) {
    return { output: `pull request ${pr}: no source file of a library package changed`, code: 0 }
  }
  let issues
  try {
    issues = deps.readIssues()
  } catch (error) {
    return {
      output: `break-test-issue: cannot read the issues or their board status: ${String(error.stderr ?? error.message).trim()}`,
      code: 1,
    }
  }
  const out = []
  let code = 0
  for (const [pkg, files] of byPackage) {
    try {
      const plan = decide(pkg, pr, files, issues)
      if (plan.action === 'none') {
        out.push(`${pkg}: #${plan.number} already lists #${pr}`)
      } else if (plan.action === 'add') {
        if (!dry) deps.updateBody(plan.number, plan.body)
        out.push(`${pkg}: #${pr} ${dry ? 'would be added' : 'added'} to #${plan.number}`)
      } else {
        const body = renderBody(pkg, [pr], files)
        if (dry) out.push(`${pkg}: would create "${titleOf(pkg)}"\n\n${body}\n`)
        else out.push(`${pkg}: created #${deps.createIssue(titleOf(pkg), body)}`)
      }
    } catch (error) {
      out.push(`${pkg}: error: ${String(error.message).replaceAll(/\s+/g, ' ')}`)
      code = 1
    }
  }
  return { output: out.join('\n'), code }
}

const defaults = () => {
  const env = { ...process.env, GH_ORG: 'twin-digital' }
  const gh = (args, input) =>
    execFileSync('gh', args, { env, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim()
  const git = (...args) =>
    execFileSync('git', args, {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const api = (method, path, body) =>
    JSON.parse(gh(['api', '--method', method, `repos/${REPO}/${path}`, '--input', '-'], JSON.stringify(body ?? {})))
  const lines = (text) => (text === '' ? [] : text.split('\n').map((line) => JSON.parse(line)))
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
      const dirs = git('ls-tree', '--name-only', 'origin/main', WISHEM).split('\n')
      const manifests = []
      for (const path of dirs) {
        try {
          const json = JSON.parse(git('show', `origin/main:${path}/package.json`))
          manifests.push({ dir: path.slice(WISHEM.length), json })
        } catch {
          // Not a package folder.
        }
      }
      return manifests
    },
    readIssues: () => {
      const issues = lines(
        gh([
          'api',
          '--paginate',
          `repos/${REPO}/issues?state=all&milestone=${MILESTONE}&per_page=100`,
          '--jq',
          '.[] | select(.pull_request == null) | {number, title, body, state} | @json',
        ]),
      )
      const items = JSON.parse(
        gh(['project', 'item-list', '6', '--owner', 'twin-digital', '--format', 'json', '--limit', '2000']),
      ).items
      return issues.map((issue) => ({
        ...issue,
        status: items.find((item) => item.content?.number === issue.number && item.content?.repository === REPO)
          ?.status,
      }))
    },
    createIssue: (title, body) => {
      const issue = api('POST', 'issues', { title, labels: ['app:wishem'], milestone: MILESTONE, body })
      api('PATCH', `issues/${issue.number}`, { type: 'Review' })
      const add = (project) =>
        gh([
          'project',
          'item-add',
          project,
          '--owner',
          'twin-digital',
          '--url',
          issue.html_url,
          '--format',
          'json',
          '--jq',
          '.id',
        ])
      setStatus(add('6'), 'todo')
      add('5')
      return issue.number
    },
    updateBody: (number, body) => {
      api('PATCH', `issues/${number}`, { body })
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
