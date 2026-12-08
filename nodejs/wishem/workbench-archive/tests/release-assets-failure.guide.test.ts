// The failures of the release-assets script and the archive writer: no temporary folder stays, and a package that is not built gives one line.
import assert from 'node:assert/strict'
import { cp, mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { notBuiltLine } from '../scripts/not-built.ts'
import { cleanup, PACKAGE, RELEASE_ASSETS_MS, run, tempFolder } from './support.ts'

// The limit of a script that stops before the writer.
const SCRIPT_MS = 45_000

const SAMPLE = join(PACKAGE, '..', 'sample-product')
const NOT_BUILT = 'wishem: @thrashplay/wishem-hub is not built. Run pnpm build first.'

/**
 * A module that imports a package whose `dist/` does not exist.
 */
const missingEntry = async (): Promise<string> => {
  const root = await tempFolder()
  const hub = join(root, 'node_modules', '@thrashplay', 'wishem-hub')
  await mkdir(hub, { recursive: true })
  await writeFile(
    join(hub, 'package.json'),
    JSON.stringify({ name: '@thrashplay/wishem-hub', type: 'module', exports: './dist/index.js' }),
  )
  const entry = join(root, 'entry.mjs')
  await writeFile(entry, "import '@thrashplay/wishem-hub'\n")
  return entry
}

await test('the failures of the scripts of the package', { timeout: 460_000 }, async (t) => {
  t.after(cleanup)

  await t.test('notBuiltLine names the package of a missing dist', () => {
    const error = Object.assign(
      new Error(
        "Cannot find module '/x/node_modules/@thrashplay/wishem-hub/dist/index.js' imported from /x/dist/index.js",
      ),
      { code: 'ERR_MODULE_NOT_FOUND' },
    )
    assert.equal(notBuiltLine(error), NOT_BUILT)
    assert.equal(notBuiltLine(Object.assign(new Error(error.message), { code: 'OTHER' })), undefined)
    assert.equal(
      notBuiltLine(
        Object.assign(new Error("Cannot find module '/x/node_modules/react/index.js'"), {
          code: 'ERR_MODULE_NOT_FOUND',
        }),
      ),
      undefined,
    )
    assert.equal(notBuiltLine('text'), undefined)
  })

  await t.test(
    'release-assets removes its temporary folder when wishem build fails',
    { timeout: 330_000 },
    async () => {
      const sample = await tempFolder()
      for (const folder of ['model', 'scripts', 'views']) {
        await cp(join(SAMPLE, folder), join(sample, folder), { recursive: true })
      }
      await writeFile(join(sample, 'model', 'state.json'), '{')
      const out = await tempFolder()
      const tmp = await tempFolder()
      const ran = await run(
        'the script',
        process.execPath,
        ['scripts/release-assets.ts', '--out', join(out, 'assets'), '--sample', sample],
        RELEASE_ASSETS_MS,
        PACKAGE,
        { TMPDIR: tmp },
      )
      assert.equal(ran.code, 1, ran.lines.join('\n'))
      assert.equal(ran.lines.at(-1), 'wishem: the build of the sample product failed', ran.lines.join('\n'))
      assert.deepEqual(await readdir(tmp), [])
    },
  )

  for (const script of ['release-assets', 'write-archive']) {
    await t.test(`${script} says that a package is not built`, { timeout: 60_000 }, async () => {
      const out = await tempFolder()
      await mkdir(join(out, 'assets', 'folder'), { recursive: true })
      await writeFile(join(out, 'assets', 'stale.tgz'), 'old')
      const ran = await run(
        'the script',
        process.execPath,
        [`scripts/${script}.ts`, '--out', join(out, 'assets'), '--entry', await missingEntry()],
        SCRIPT_MS,
        PACKAGE,
      )
      assert.equal(ran.code, 1, ran.lines.join('\n'))
      assert.deepEqual(ran.lines, [NOT_BUILT])
      if (script === 'release-assets') {
        assert.deepEqual(await readdir(join(out, 'assets')), [])
      }
    })
  }
})
