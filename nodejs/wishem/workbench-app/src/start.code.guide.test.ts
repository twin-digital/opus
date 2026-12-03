// @vitest-environment node
// The steps 1 to 6 of the test guide of the code in the state (#1013): the workbench with a product, real files, real
// processes, and clients of the link at the address of the page. The page itself is in `tests/code.guide.spec.ts`.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { CodePart } from '@thrashplay/wishem-core'
import { codeDigests } from '@thrashplay/wishem-scripts/node'
import type { UpdatePart } from '@thrashplay/wishem-update'
import {
  RENAMES,
  TITLE,
  APP_BAR_COMPONENT,
  codeOf,
  countOf,
  differences,
  fieldOf,
  leftovers,
  makeGuideFolders,
  mark,
  read,
  removeGuideFolders,
  rewindInput,
  save,
  untilNoProcess,
  startGuide,
  type Client,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const TEST_LIMIT_MS = 140_000
const EVIL = { type: 'product-code/set-files', payload: { files: { 'scripts/Evil.ts': 'x' } } }
const PARTS = ['bytes', 'code', 'constructs', 'product', 'product-bytes', 'product-code', 'store', 'update']

describe('the code in the state: the guide steps 1 to 6', () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      await guide?.close()
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const appBarText = (original: string, number: number, withReload = false) => {
    const changed = original.replace('+ 1 }', `+ ${String(number)} }`)
    return withReload ?
        changed.replace(
          "'reset-title':",
          "reload: ({ renames }) => ({ renames: (renames ?? 0) + 100 }),\n  'reset-title':",
        )
      : changed
  }

  it(
    'keeps the code of the workbench and of the product through edits and rewinds',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const started = await startGuide(folders)
      guide = started
      const { lines, syncs, until } = started
      const appBar = join(folders.wbs, 'AppBar.ts')
      const countTs = join(folders.scripts, 'Count.ts')
      const countTsx = join(folders.views, 'Count.tsx')
      const firstAppBar = read(appBar)
      const firstCount = read(countTs)
      const firstCountView = read(countTsx)
      expect(firstAppBar).toContain('+ 1 }')
      expect(firstCount).toContain('count + 1 }')

      // Step 1: the parts, the product construct, and the position P.
      const workbench = await started.connect(started.pageLink, 'guide')
      expect(Object.keys(workbench.output.read()).sort()).toEqual(PARTS)
      expect(Object.keys(codeOf(workbench) as CodePart)).toEqual(
        expect.arrayContaining(['scripts/AppBar.ts', 'views/AppBar.tsx']),
      )
      expect(Object.keys(codeOf(workbench, 'product-code') as CodePart).sort()).toEqual(
        expect.arrayContaining(['scripts/Count.ts', 'views/Count.tsx']),
      )
      expect(await workbench.input.submit(constructInputs.start('play', { running: false }))).toMatchObject({
        ok: true,
      })
      await until(() => lines.some((line) => line.includes('construct play runs, link at')), 'the line of play')
      const play = await started.connect(started.playLink('play'), 'guide-play')
      const advance = async () => {
        const before = countOf(play)
        const result = await workbench.input.submit(
          constructInputs.send('play', { type: 'time/advance', payload: { ms: 50 } }),
        )
        expect(result).toMatchObject({ ok: true })
        await until(() => countOf(play) !== before, 'the change of the count')
        return countOf(play) - before
      }
      const renamesOf = () => Number(fieldOf(workbench, RENAMES) ?? 0)
      const rename = async (value: string) => {
        const before = renamesOf()
        const result = await workbench.input.submit({
          type: 'store/set-field',
          payload: { component: APP_BAR_COMPONENT, field: TITLE, value },
        })
        expect(result).toMatchObject({ ok: true })
        await until(() => renamesOf() !== before, 'the change of the renames')
        return renamesOf() - before
      }
      expect(await advance()).toBe(1)
      const P = await mark(workbench)

      // Step 2: no client can send set-files, at the page, at the hub, and at the link of play.
      const hubAddress = started.workbench.linkUrl
      for (const [address, id] of [
        [started.pageLink, 'page-input'],
        [hubAddress, 'hub-input'],
        [started.pageLink, 'wish-session-1'],
      ] as const) {
        const client = await started.connect(address, id)
        const refused = await client.input.submit(EVIL)
        expect(refused).toMatchObject({ ok: false, reason: 'not-permitted' })
        client.close()
      }
      expect(await play.input.submit(EVIL as never)).toMatchObject({ ok: false })
      expect(existsSync(join(folders.scripts, 'Evil.ts'))).toBe(false)
      await expect(started.connect(started.pageLink, 'product-code-files')).rejects.toThrow()

      // Step 3: a hand edit of each file gives a new version.
      const loadedAgain = (pattern: RegExp) => lines.filter((line) => pattern.test(line)).length
      const playReloads = () => loadedAgain(/^wishem: construct play: the scripts are loaded again/)
      const barReloads = () => loadedAgain(/^wishem: (?:scripts: )?the scripts are loaded again .*: AppBar$/)
      const playBefore = playReloads()
      const editedCount = firstCount.replace('count + 1 }', 'count + 10 }')
      save(countTs, editedCount)
      await until(() => playReloads() > playBefore, 'the reload of play')
      expect(await advance()).toBe(10)
      const editedCountView = firstCountView.replace('Count {count}', 'Counter {count}')
      save(countTsx, editedCountView)
      await until(
        () => codeOf(workbench, 'product-code')?.['views/Count.tsx'] === editedCountView,
        'the view in the part',
      )
      const barBefore = barReloads()
      save(appBar, appBarText(firstAppBar, 10))
      await until(() => barReloads() > barBefore, 'the reload of the workbench script')
      expect(await rename('Renamed')).toBe(10)

      // Step 4: a burst of 20 saves, and then a syntax error.
      const digestOfCode = () => codeDigests(codeOf(workbench) as CodePart).digest
      const updatePart = () => workbench.output.read().update as UpdatePart
      for (let number = 11; number <= 30; number += 1) {
        save(appBar, appBarText(firstAppBar, number, true))
      }
      const lastGood = appBarText(firstAppBar, 30, true)
      await until(
        () =>
          codeOf(workbench)?.['scripts/AppBar.ts'] === lastGood &&
          updatePart().digest === digestOfCode() &&
          updatePart().reloadError === null,
        'the load of the last save',
      )
      const broken = `${lastGood}}\n`
      save(appBar, broken)
      await until(
        () => lines.some((line) => line.includes('the scripts cannot be loaded again: AppBar.ts')),
        'the line of the syntax error',
      )
      await until(
        () => codeOf(workbench)?.['scripts/AppBar.ts'] === broken && updatePart().reloadError !== null,
        'the fault',
      )
      expect(read(appBar)).toBe(broken)
      const Q = await mark(workbench)
      const renamesAtQ = renamesOf()

      // The replaced file of a line has the text that the rewind took from the disk.
      const replacedOf = (path: string, product: boolean) => {
        const prefix = product ? 'wishem: product: ' : 'wishem: '
        const line = lines.findLast((entry) => entry.startsWith(`${prefix}wrote ${path} (the file before it: `))
        expect(line, `the line of ${path}`).toBeDefined()
        return /\(the file before it: (.*)\)$/.exec(line ?? '')?.[1] ?? ''
      }
      const handLine = (product: boolean) =>
        lines.findLast((entry) =>
          entry.startsWith(`${product ? 'wishem: product: ' : 'wishem: '}the rewind replaced hand edits of `),
        )
      const rewound = (client: Client) => client.applied.findLast((input) => input.type === 'hub/rewind')
      const wroteAfter = (from: number, store: string, name: string) =>
        syncs.slice(from).some((sync) => sync.store === store && sync.written.includes(name))

      // Step 5: a rewind to P restores each file, and play keeps running.
      const countBeforeRewind = countOf(play)
      const syncsBefore = syncs.length
      const playBeforeRewind = playReloads()
      const barBeforeRewind = barReloads()
      expect(await workbench.input.submit(rewindInput(P))).toMatchObject({ ok: true })
      const first = rewound(workbench)
      expect(first).toBeDefined()
      await until(
        () =>
          wroteAfter(syncsBefore, 'store', 'scripts/AppBar.ts') &&
          wroteAfter(syncsBefore, 'product', 'scripts/Count.ts') &&
          wroteAfter(syncsBefore, 'product', 'views/Count.tsx') &&
          playReloads() > playBeforeRewind &&
          barReloads() > barBeforeRewind,
        'the writes and the reloads of the rewind to P',
      )
      expect(differences(folders)).toEqual([])
      expect(read(appBar)).toBe(firstAppBar)
      expect(read(countTs)).toBe(firstCount)
      expect(read(countTsx)).toBe(firstCountView)
      expect(read(replacedOf(appBar, false))).toBe(broken)
      expect(read(replacedOf(countTs, true))).toBe(editedCount)
      expect(read(replacedOf(countTsx, true))).toBe(editedCountView)
      const rewindSeq = (first?.seq ?? 0) - 1
      const workbenchLine = handLine(false) ?? ''
      expect(workbenchLine).toMatch(/hand edits of scripts\/AppBar\.ts\. They are in /)
      expect(workbenchLine).toContain(join(folders.wb, '.wishem', 'replaced'))
      expect(workbenchLine.endsWith(`A rewind to ${String(rewindSeq)} restores them.`)).toBe(true)
      const productLine = handLine(true) ?? ''
      expect(productLine).toMatch(/hand edits of scripts\/Count\.ts, views\/Count\.tsx\. They are in /)
      expect(productLine).toContain(join(folders.model, '.wishem', 'replaced'))
      expect(productLine.endsWith(`A rewind to ${String(rewindSeq)} restores them.`)).toBe(true)
      expect(rewindSeq).toBe(Q)
      expect(entryStatus(workbench)).toBe('running')
      expect(countOf(play)).toBe(countBeforeRewind)
      expect(await advance()).toBe(1)
      expect(await rename('Again')).toBe(1)

      // Step 6: a rewind to Q gives the edits and the error again, with the last good code of the workbench script.
      const errorLines = () =>
        lines.filter((line) => line.includes('the scripts cannot be loaded again: AppBar.ts')).length
      const errorsBefore = errorLines()
      const syncsAtQ = syncs.length
      const playAtQ = playReloads()
      expect(await workbench.input.submit(rewindInput(Q))).toMatchObject({ ok: true })
      await until(
        () =>
          wroteAfter(syncsAtQ, 'store', 'scripts/AppBar.ts') &&
          wroteAfter(syncsAtQ, 'product', 'scripts/Count.ts') &&
          wroteAfter(syncsAtQ, 'product', 'views/Count.tsx') &&
          playReloads() > playAtQ &&
          errorLines() > errorsBefore &&
          updatePart().reloadError !== null,
        'the writes, the reload of play, and the error of the rewind to Q',
      )
      expect(read(appBar)).toBe(broken)
      expect(read(countTs)).toBe(editedCount)
      expect(read(countTsx)).toBe(editedCountView)
      expect(renamesOf()).toBe(renamesAtQ)
      expect(await advance()).toBe(10)
      expect(await rename('Last good')).toBe(30)
      expect(renamesOf()).toBe(renamesAtQ + 30)

      // Then a rewind to P again.
      const syncsAtP = syncs.length
      expect(await workbench.input.submit(rewindInput(P))).toMatchObject({ ok: true })
      await until(
        () =>
          wroteAfter(syncsAtP, 'store', 'scripts/AppBar.ts') &&
          wroteAfter(syncsAtP, 'product', 'scripts/Count.ts') &&
          wroteAfter(syncsAtP, 'product', 'views/Count.tsx'),
        'the writes of the second rewind to P',
      )
      expect(differences(folders)).toEqual([])
      expect(leftovers(folders.root)).toEqual([])
    },
  )

  const entryStatus = (client: Client) =>
    (client.output.read().constructs as { constructs: Record<string, { status: string } | undefined> }).constructs.play
      ?.status
})
