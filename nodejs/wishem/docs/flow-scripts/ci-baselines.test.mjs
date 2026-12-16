// Usage: node --test ci-baselines.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { baselineCopies, downloadArgs, main } from './ci-baselines.mjs'

const REAL = 'playwright-report-style-guide/wishem/workbench-app/test-results/'
const LIGHT = `${REAL}style-guide-components-menu-light-screenshot-style-guide/components-menu-light-actual.png`
const DARK = `${REAL}style-guide-components-menu-dark-screenshot-style-guide/components-menu-dark-actual.png`

test('baselineCopies maps the real layout to the baseline path', () => {
  assert.deepEqual(baselineCopies([LIGHT]), [
    { from: LIGHT, to: 'nodejs/wishem/workbench-app/tests/__screenshots__/components-menu-light.png' },
  ])
})
test('baselineCopies ignores each other file', () => {
  const failed = `${REAL}style-guide-x/test-failed-1.png`
  const diff = `${REAL}style-guide-x/components-menu-light-diff.png`
  const expected = `${REAL}style-guide-x/components-menu-light-expected.png`
  assert.deepEqual(baselineCopies([failed, diff, expected, 'a/b.txt', 'wishem/x/other/y/z-actual.png']), [])
})
test('baselineCopies takes the package of another report', () => {
  const file = 'playwright-report-pixi/wishem/pixi-page/test-results/pixi-page-chromium/tick-0-actual.png'
  assert.equal(baselineCopies([file])[0].to, 'nodejs/wishem/pixi-page/tests/__screenshots__/tick-0.png')
})
test('baselineCopies throws for two files with one target and names both', () => {
  const other = `playwright-report-other/wishem/workbench-app/test-results/x/components-menu-light-actual.png`
  assert.throws(
    () => baselineCopies([LIGHT, other]),
    (error) => error.message.includes(LIGHT) && error.message.includes(other),
  )
})

const setup = (files, { downloadResult = { status: 0, stderr: '' } } = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'ci-baselines-'))
  const lines = []
  const copies = []
  const calls = []
  const deps = {
    root,
    log: (line) => lines.push(line),
    download: (runId, dir) => {
      calls.push({ runId, dir, existedBefore: existsSync(dir) })
      for (const file of files) {
        mkdirSync(dirname(join(dir, file)), { recursive: true })
        writeFileSync(join(dir, file), `image ${file}`)
      }
      return downloadResult
    },
    copy: (from, to) => {
      copies.push({ from, to, content: readFileSync(from, 'utf8') })
      mkdirSync(dirname(to), { recursive: true })
      writeFileSync(to, readFileSync(from))
    },
  }
  return { root, lines, copies, calls, deps, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('main copies each image, prints a line for each and the count', async () => {
  const s = setup([LIGHT, DARK, `${REAL}style-guide-x/test-failed-1.png`])
  try {
    assert.equal(await main(['48484789101'], s.deps), 0)
    assert.deepEqual(s.lines, [
      'workbench-app: tests/__screenshots__/components-menu-dark.png',
      'workbench-app: tests/__screenshots__/components-menu-light.png',
      'ci-baselines: 2 baselines from run 48484789101',
    ])
    assert.equal(s.copies.length, 2)
    assert.ok(existsSync(join(s.root, 'nodejs/wishem/workbench-app/tests/__screenshots__/components-menu-light.png')))
    assert.equal(s.calls[0].dir, join(s.root, '.superpowers/ci-baselines/48484789101'))
    assert.equal(existsSync(s.calls[0].dir), false)
  } finally {
    s.cleanup()
  }
})
test('main removes an old download folder before the download', async () => {
  const s = setup([LIGHT])
  try {
    const dir = join(s.root, '.superpowers/ci-baselines/5')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'old.txt'), 'x')
    await main(['5'], s.deps)
    assert.equal(s.calls[0].existedBefore, false)
  } finally {
    s.cleanup()
  }
})
test('main with --dry-run prints the lines and copies nothing', async () => {
  const s = setup([LIGHT, DARK])
  try {
    assert.equal(await main(['48484789101', '--dry-run'], s.deps), 0)
    assert.equal(s.lines.length, 3)
    assert.equal(s.copies.length, 0)
    assert.equal(existsSync(join(s.root, 'nodejs')), false)
  } finally {
    s.cleanup()
  }
})
test('main says that an empty download has no images', async () => {
  const s = setup([])
  try {
    assert.equal(await main(['48617729332'], s.deps), 0)
    assert.deepEqual(s.lines, ['ci-baselines: run 48617729332 has no images of a failed screenshot'])
  } finally {
    s.cleanup()
  }
})
test('main reads "no valid artifacts found to download" as an empty download', async () => {
  const s = setup([], { downloadResult: { status: 1, stderr: 'no valid artifacts found to download\n' } })
  try {
    assert.equal(await main(['48651727281'], s.deps), 0)
    assert.deepEqual(s.lines, ['ci-baselines: run 48651727281 has no images of a failed screenshot'])
    assert.equal(s.copies.length, 0)
  } finally {
    s.cleanup()
  }
})
test('main exits 2 for a failed download, prints the stderr, and copies nothing', async () => {
  const s = setup([LIGHT], { downloadResult: { status: 1, stderr: 'HTTP 404: Not Found' } })
  try {
    assert.equal(await main(['7'], s.deps), 2)
    assert.ok(s.lines.some((line) => line.includes('HTTP 404: Not Found')))
    assert.equal(s.copies.length, 0)
    assert.equal(existsSync(s.calls[0].dir), false)
  } finally {
    s.cleanup()
  }
})
test('main exits 1 for a conflict, names both files, and copies nothing', async () => {
  const other = 'playwright-report-other/wishem/workbench-app/test-results/x/components-menu-light-actual.png'
  const s = setup([LIGHT, other])
  try {
    assert.equal(await main(['7'], s.deps), 1)
    const text = s.lines.join('\n')
    assert.ok(text.includes(LIGHT) && text.includes(other))
    assert.equal(s.copies.length, 0)
    assert.equal(existsSync(s.calls[0].dir), false)
  } finally {
    s.cleanup()
  }
})
test('main exits 1 with the usage line for a bad run ID and calls no download', async () => {
  for (const argv of [['abc'], [], ['1', '2'], ['--dry-run'], ['1', '--x']]) {
    const s = setup([LIGHT])
    try {
      assert.equal(await main(argv, s.deps), 1)
      assert.deepEqual(s.lines, ['usage: ci-baselines.mjs <run-id> [--dry-run] [--root <folder>]'])
      assert.equal(s.calls.length, 0)
    } finally {
      s.cleanup()
    }
  }
})
test('main is idempotent', async () => {
  const s = setup([LIGHT])
  try {
    await main(['9'], s.deps)
    s.lines.length = 0
    assert.equal(await main(['9'], s.deps), 0)
    assert.equal(s.lines.length, 2)
  } finally {
    s.cleanup()
  }
})

test('baselineCopies refuses `.` and `..` as the package and as the test-results folder', () => {
  const tail = 'x/y-actual.png'
  const files = [
    `r/wishem/../test-results/${tail}`,
    `r/wishem/./test-results/${tail}`,
    `r/wishem/workbench-app/test-results/../${tail}`,
    `r/wishem/workbench-app/test-results/./${tail}`,
  ]
  assert.deepEqual(baselineCopies(files), [])
})
test('main with a doubled --dry-run gives exit code 1 and the usage', async () => {
  const s = setup([LIGHT])
  try {
    assert.equal(await main(['--dry-run', '--dry-run', '5'], s.deps), 1)
    assert.deepEqual(s.lines, ['usage: ci-baselines.mjs <run-id> [--dry-run] [--root <folder>]'])
    assert.equal(s.calls.length, 0)
  } finally {
    s.cleanup()
  }
})
test('downloadArgs gives the exact arguments of gh', () => {
  assert.deepEqual(downloadArgs('7', '/d'), [
    'run',
    'download',
    '7',
    '-R',
    'twin-digital/opus',
    '--pattern',
    'playwright-report-*',
    '--dir',
    '/d',
  ])
})

const gitRepo = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ci-baselines-git-')))
  execFileSync('git', ['init', '-q', dir])
  mkdirSync(join(dir, 'sub/deeper'), { recursive: true })
  return dir
}
const withGit = async (run) => {
  const repo = gitRepo()
  const s = setup([LIGHT])
  delete s.deps.root
  try {
    await run(repo, s)
  } finally {
    s.cleanup()
    rmSync(repo, { recursive: true, force: true })
  }
}
const BASELINE = 'nodejs/wishem/workbench-app/tests/__screenshots__/components-menu-light.png'

test('main writes into the git work tree of the current directory', async () => {
  await withGit(async (repo, s) => {
    s.deps.cwd = join(repo, 'sub/deeper')
    assert.equal(await main(['3'], s.deps), 0)
    assert.ok(existsSync(join(repo, BASELINE)))
    assert.equal(s.calls[0].dir, join(repo, '.superpowers/ci-baselines/3'))
  })
})
test('main with --root writes into that folder and not into the work tree', async () => {
  await withGit(async (repo, s) => {
    const other = mkdtempSync(join(tmpdir(), 'ci-baselines-root-'))
    try {
      s.deps.cwd = repo
      assert.equal(await main(['--root', other, '3'], s.deps), 0)
      assert.ok(existsSync(join(other, BASELINE)))
      assert.equal(existsSync(join(repo, BASELINE)), false)
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  })
})
test('main exits 1 when the current directory has no git work tree and there is no --root', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-baselines-nogit-'))
  const s = setup([LIGHT])
  delete s.deps.root
  try {
    s.deps.cwd = dir
    assert.equal(await main(['3'], s.deps), 1)
    assert.ok(s.lines[0].includes('no git work tree'))
    assert.equal(s.calls.length, 0)
  } finally {
    s.cleanup()
    rmSync(dir, { recursive: true, force: true })
  }
})
test('main exits 1 with the usage for --root with no folder', async () => {
  const s = setup([LIGHT])
  try {
    assert.equal(await main(['3', '--root'], s.deps), 1)
    assert.equal(s.lines[0], 'usage: ci-baselines.mjs <run-id> [--dry-run] [--root <folder>]')
  } finally {
    s.cleanup()
  }
})
test('the script with no injected cwd takes its root from the current directory', () => {
  const bin = mkdtempSync(join(tmpdir(), 'ci-baselines-bin-'))
  const nogit = mkdtempSync(join(tmpdir(), 'ci-baselines-nogit-'))
  try {
    const marker = join(bin, 'called')
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\ntouch '${marker}'\nexit 1\n`)
    chmodSync(join(bin, 'gh'), 0o755)
    const script = fileURLToPath(new URL('./ci-baselines.mjs', import.meta.url))
    const r = spawnSync(process.execPath, [script, '3'], {
      cwd: nogit,
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GIT_CEILING_DIRECTORIES: dirname(nogit) },
    })
    assert.equal(r.status, 1)
    assert.ok(r.stdout.includes('no git work tree'), r.stdout + r.stderr)
    assert.equal(existsSync(marker), false)
  } finally {
    rmSync(bin, { recursive: true, force: true })
    rmSync(nogit, { recursive: true, force: true })
  }
})
