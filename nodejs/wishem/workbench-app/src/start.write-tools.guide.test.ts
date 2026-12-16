// @vitest-environment node
// Steps 1, 3, 4, 5, and 6 of the test guide of the change 1015: writeScript and writeView through the tool server of the
// workbench, with real files and real processes. `play` runs before the writes. The page is in `tests/write-tools.guide.spec.ts`.
// Local times (Node.js 24): start 0.41 s, first call 0.49 s, each other wait at most 0.06 s. The limits are 25 s (start), 10 s (call),
// 20 s (reload), and 15 s (other waits). The timeout of a test is above the sum of its limits.
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { wishCodeMark } from '@thrashplay/wishem-scripts'
import { readScriptDigests } from '@thrashplay/wishem-scripts/node'
import { parseCalls, runCalls, type CallResult } from '../scripts/call-tools.js'
import {
  countOf,
  differences,
  makeGuideFolders,
  mark,
  read,
  removeGuideFolders,
  rewindInput,
  save,
  startGuide,
  untilNoProcess,
  codeOf,
  drive,
  type Driven,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const START_MS = 25_000
const CALL_MS = 10_000
const RELOAD_MS = 20_000
const SYNC_MS = 15_000
const TEST_MS = 400_000
const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'
const SPRITE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
const IMAGE_FIELD = 'fld_f2d89e57-4d4d-40a1-83b6-872b605cb182'
const FIXTURES = join(import.meta.dirname, '..', 'tests', 'fixtures', 'write-tools')
const SCRIPT_RELOAD = /^wishem: construct play: the scripts are loaded again \(version \d+\): (.*)$/

const callsOf = (name: string) => {
  const file = join(FIXTURES, name)
  return parseCalls(readFileSync(file, 'utf8'), file)
}

const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

describe('the test guide of the write tools', () => {
  let folders: GuideFolders
  const guides: Guide[] = []
  const clients: Client[] = []

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      for (const client of clients.splice(0)) {
        await client.close().catch(() => undefined)
      }
      for (const guide of guides.splice(0).reverse()) {
        await guide.close()
      }
    } finally {
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const start = async () => {
    const guide = await within(startGuide(folders), START_MS, 'the start of the workbench')
    guides.push(guide)
    return guide
  }

  /**
   * One session of one wish: the source of each input of a tool is the wish ID.
   */
  const openSession = async (guide: Guide) => {
    const wish = newWishId()
    const session = guide.workbench.tools.openSession(wish)
    const client = new Client({ name: 'write-tools-guide', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      CALL_MS,
      'the connect of the client',
    )
    clients.push(client)
    const call = async (tool: string, args: Record<string, unknown>): Promise<CallResult> => {
      const result = await within(client.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent,
      }
    }
    return { wish, call }
  }

  /**
   * Waits until `play` runs the scripts that are in the folder now (a reload of an earlier change does not count).
   */
  const untilLoaded = async (guide: Guide, driven: Driven) => {
    const { digest } = await readScriptDigests(folders.scripts)
    await guide.until(
      () => (driven.play.output.read().update as { digest: string } | undefined)?.digest === digest,
      'the scripts of the folder in play',
      RELOAD_MS,
    )
  }

  const wroteAfter = (guide: Guide, from: number, ...paths: string[]) =>
    paths.every((path) => guide.syncs.slice(from).some((sync) => [...sync.written, ...sync.removed].includes(path)))

  const handEditOf = (driven: Driven, wish: string, text: string) =>
    driven.workbench.applied.find(
      (input) =>
        input.type === 'product-code/set-files' &&
        input.source !== wish &&
        (input.payload as { files: Record<string, string> }).files['scripts/Count.ts'] === text,
    )

  it('steps 1, 3, 4, and 5: the writes, a hand edit, the rewinds, and a restart', { timeout: TEST_MS }, async () => {
    const guide = await start()
    const { until, lines, syncs } = guide
    const driven = await drive(guide)
    const { workbench, play } = driven
    const { wish, call } = await openSession(guide)
    const countTs = join(folders.scripts, 'Count.ts')
    const firstCount = read(countTs)
    const firstColor = read(join(folders.scripts, 'Color.ts'))
    expect(await driven.advance()).toBe(1)
    const P = await mark(workbench)

    // Step 1: the five calls of write.json.
    const results: CallResult[] = []
    const resultLines: string[] = []
    const send = async (tool: string, args: Record<string, unknown>) => {
      const result = await call(tool, args)
      results.push(result)
      return result
    }
    const syncsBefore = syncs.length
    await runCalls(callsOf('write.json'), send, (line) => resultLines.push(line))
    expect(results.map((result) => result.isError)).toEqual([false, true, false, false, false])
    const S = (results[0]?.structured as { seq: number }).seq
    expect(
      workbench.applied.filter((input) => input.seq > P && input.seq < S && input.type !== 'changes/report'),
    ).toEqual([])
    expect(results[0]?.structured).toMatchObject({
      ok: true,
      files: ['scripts/Count.ts'],
    })
    expect(resultLines[1]).toContain(
      'wishem: call 2 writeScript: error: The check found problems, so the script Color was not written. - Color.ts:',
    )
    expect(resultLines[1]).toContain('TS2322')
    expect(results[2]?.structured).toMatchObject({
      ok: true,
      files: ['scripts/Hold.ts', 'scripts/Hold.script.json'],
      props: { image: IMAGE_FIELD },
    })
    expect(results[3]?.structured).toMatchObject({ ok: true, files: ['views/Count.tsx'] })
    expect(results[4]?.structured).toMatchObject({
      ok: true,
      files: ['views/Pulse.tsx', 'views/Pulse.view.json'],
      props: { bytes: BYTES },
    })
    // Only the four writes that passed sent an input, each with the wish as the source.
    const ofWish = () => workbench.applied.filter((input) => input.source === wish)
    await until(() => ofWish().length >= 4, 'the inputs of the wish', SYNC_MS)
    expect(ofWish().map((input) => input.type)).toEqual(Array(4).fill('product-code/set-files') as string[])
    await until(
      () =>
        wroteAfter(guide, syncsBefore, 'scripts/Count.ts', 'scripts/Hold.ts', 'scripts/Hold.script.json') &&
        wroteAfter(guide, syncsBefore, 'views/Count.tsx', 'views/Pulse.tsx', 'views/Pulse.view.json'),
      'the files of the writes',
      SYNC_MS,
    )
    expect(read(join(folders.scripts, 'Color.ts'))).toBe(firstColor)
    expect(JSON.parse(read(join(folders.scripts, 'Hold.script.json')))).toEqual({
      componentType: SPRITE,
      props: { image: IMAGE_FIELD },
      wish: { text: 'The sprite holds still.', by: 'agent' },
      wishCode: wishCodeMark('The sprite holds still.', read(join(folders.scripts, 'Hold.ts'))),
    })
    expect(read(join(folders.views, 'Pulse.view.json'))).toBe(
      `${JSON.stringify({ kind: 'react', componentType: IMAGE, props: { bytes: BYTES } }, null, 2)}\n`,
    )
    expect(read(join(folders.views, 'Pulse.tsx'))).toContain('const Pulse = ')
    expect(read(join(folders.views, 'Count.tsx'))).toContain('Total')

    // Step 2 (by hand): `play` loads the new code of `Count` and counts by 10.
    await untilLoaded(guide, driven)
    expect(await driven.advance()).toBe(10)

    // Step 3: a hand edit, saved by a rename (an editor does the same).
    const edited = read(countTs).replace('count + 10 }', 'count + 100 }')
    expect(edited).not.toBe(read(countTs))
    save(countTs, edited)
    await until(() => handEditOf(driven, wish, edited) !== undefined, 'the hand edit in the record', SYNC_MS)
    await untilLoaded(guide, driven)
    await until(
      () => /\(version \d+\): Count$/.test(lines.filter((line) => SCRIPT_RELOAD.test(line)).at(-1) ?? ''),
      'the line of the reload after the hand edit',
      RELOAD_MS,
    )
    expect(await driven.advance()).toBe(100)
    const H = await mark(workbench)
    const handEdit = handEditOf(driven, wish, edited)
    const afterEdit = await call('readScript', { target: 'product', name: 'Count' })
    expect(afterEdit.structured).toMatchObject({
      code: edited,
      changedBy: 'person',
      warnings: [
        `The script Count has a hand edit (input ${String(handEdit?.seq)}). Keep each hand edit that the wish does not change.`,
      ],
    })

    // Step 4: a rewind to P restores the files, keeps `play`, and a rewind to H gives the edit back.
    const rewindTo = async (seq: number) => {
      const from = syncs.length
      const before = countOf(play)
      expect(await workbench.input.submit(rewindInput(seq))).toMatchObject({ ok: true })
      return { from, before }
    }
    const toP = await rewindTo(P)
    await until(
      () =>
        wroteAfter(
          guide,
          toP.from,
          'scripts/Count.ts',
          'views/Count.tsx',
          'scripts/Hold.ts',
          'scripts/Hold.script.json',
          'views/Pulse.tsx',
          'views/Pulse.view.json',
        ),
      'the files after the rewind to P',
      SYNC_MS,
    )
    expect(differences(folders)).toEqual([])
    expect(read(countTs)).toBe(firstCount)
    expect(
      lines.some((line) => line.startsWith('wishem: product: the rewind replaced hand edits of scripts/Count.ts')),
    ).toBe(true)
    await untilLoaded(guide, driven)
    expect(await driven.advance()).toBe(1)
    expect(countOf(play)).toBe(toP.before + 1)

    const toH = await rewindTo(H)
    await until(
      () => wroteAfter(guide, toH.from, 'scripts/Count.ts', 'scripts/Hold.ts', 'views/Pulse.tsx'),
      'the files after the rewind to H',
      SYNC_MS,
    )
    expect(read(countTs)).toBe(edited)
    expect(existsSync(join(folders.scripts, 'Hold.ts'))).toBe(true)
    expect(read(join(folders.views, 'Count.tsx'))).toContain('Total')
    await untilLoaded(guide, driven)
    expect(await driven.advance()).toBe(100)

    const toPAgain = await rewindTo(P)
    await until(
      () => wroteAfter(guide, toPAgain.from, 'scripts/Count.ts', 'scripts/Hold.ts', 'views/Pulse.tsx'),
      'the files after the second rewind to P',
      SYNC_MS,
    )
    expect(differences(folders)).toEqual([])

    // Step 5: a restart with the same folders. Each file is from the start.
    for (const client of clients.splice(0)) {
      await client.close().catch(() => undefined)
    }
    await guide.close()
    guides.pop()
    const second = await start()
    const session = await openSession(second)
    expect(read(countTs)).toBe(firstCount)
    const readBack = await session.call('readScript', { target: 'product', name: 'Count' })
    expect(readBack.structured).toMatchObject({ code: firstCount, changedBy: 'start', warnings: [] })
    const part = codeOf(await second.connect(second.pageLink, 'guide'), 'product-code')
    expect(part?.['scripts/Count.ts']).toBe(firstCount)
    const query = await session.call('query', { target: 'product' })
    expect(JSON.stringify(query.structured)).not.toContain('"Hold"')
    expect(existsSync(join(folders.scripts, 'Hold.script.json'))).toBe(false)
  })

  it('step 6: a path that was not state', { timeout: TEST_MS }, async () => {
    const guide = await start()
    const { until, syncs } = guide
    const driven = await drive(guide)
    const { workbench } = driven
    const { wish, call } = await openSession(guide)
    const countTs = join(folders.scripts, 'Count.ts')
    const leak = join(folders.scripts, 'Leak.ts')
    const firstCount = read(countTs)
    const P = await mark(workbench)

    // A hand edit gives the rewind a file to restore.
    const edited = firstCount.replace('count + 1 }', 'count + 10 }')
    save(countTs, edited)
    await until(() => handEditOf(driven, wish, edited) !== undefined, 'the hand edit in the record', SYNC_MS)
    const edit = handEditOf(driven, wish, edited)

    // The link: the sync holds it and does not take it.
    const linkFrom = syncs.length
    symlinkSync('/etc/hostname', leak)
    await until(
      () => syncs.slice(linkFrom).some((sync) => sync.held.includes('scripts/Leak.ts')),
      'the sync that holds the link',
      SYNC_MS,
    )
    expect(codeOf(workbench, 'product-code')).not.toHaveProperty(['scripts/Leak.ts'])

    const calls = callsOf('leak.json')
    const lines: string[] = []
    const results: CallResult[] = []
    await runCalls(
      calls,
      async (tool, args) => {
        const result = await call(tool, args)
        results.push(result)
        return result
      },
      (line) => lines.push(line),
    )
    expect(results[0]?.isError).toBe(true)
    expect(results[0]?.text).toBe(
      'The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not written. Remove or rename the file, and write the script again.',
    )
    expect(workbench.applied.filter((input) => input.source === wish)).toEqual([])
    const next = await mark(workbench)
    expect(
      workbench.applied.filter(
        (input) => input.seq > (edit?.seq ?? -1) && input.seq < next && input.type !== 'changes/report',
      ),
    ).toEqual([])

    // The rewind restores the hand edit, and leaves the link.
    const rewindFrom = syncs.length
    expect(await workbench.input.submit(rewindInput(P))).toMatchObject({ ok: true })
    await until(
      () => syncs.slice(rewindFrom).some((sync) => sync.written.includes('scripts/Count.ts')),
      'the sync of the rewind',
      SYNC_MS,
    )
    expect(read(countTs)).toBe(firstCount)
    expect(lstatSync(leak).isSymbolicLink()).toBe(true)
    expect(readlinkSync(leak)).toBe('/etc/hostname')
    expect(codeOf(workbench, 'product-code')).not.toHaveProperty(['scripts/Leak.ts'])
    expect(readdirSync(folders.scripts)).not.toContain('Leak.script.json')
  })
})
