// @vitest-environment node
// The steps 7, 8, and 10 of the test guide of the code in the state (#1013): a definition with its code, files that are
// not state, a hand edit during a write, a product construct that fails to start, and a rewind with a stop.
import { existsSync, lstatSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { codeDigests } from '@thrashplay/wishem-scripts/node'
import type { UpdatePart } from '@thrashplay/wishem-update'
import {
  codeOf,
  countOf,
  drive,
  leftovers,
  makeGuideFolders,
  mark,
  read,
  removeGuideFolders,
  rewindInput,
  save,
  startGuide,
  untilNoProcess,
  type Client,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const TEST_LIMIT_MS = 140_000
const COUNTER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const RATE = 'fld_7d2e9a41-3b5c-4f68-9a1d-2c8e4b6f0a73'

interface Gate {
  reached: Promise<{ store: string; paths: readonly string[] }>
  release: () => void
}

describe('the code in the state: the guide steps 7, 8, and 10', () => {
  let folders: GuideFolders
  let guide: Guide | undefined
  let armed: { onReach: (value: { store: string; paths: readonly string[] }) => void; wait: Promise<void> } | undefined

  /**
   * The next job of a code storage that has paths to write waits at this gate, until `release`.
   */
  const arm = (): Gate => {
    let release: () => void = () => undefined
    const wait = new Promise<void>((resolve) => {
      release = resolve
    })
    let onReach: (value: { store: string; paths: readonly string[] }) => void = () => undefined
    const reached = new Promise<{ store: string; paths: readonly string[] }>((resolve) => {
      onReach = resolve
    })
    armed = { onReach, wait }
    return { reached, release }
  }

  const start = async () => {
    guide = await startGuide(folders, {
      holdCodeWrite: (store, paths) => {
        const gate = armed
        armed = undefined
        if (gate === undefined) {
          return Promise.resolve()
        }
        gate.onReach({ store, paths })
        return gate.wait
      },
    })
    return guide
  }

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    armed?.onReach({ store: '', paths: [] })
    try {
      await guide?.close()
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  const wroteAfter = (started: Guide, from: number, store: string, name: string) =>
    started.syncs.slice(from).some((sync) => sync.store === store && sync.written.includes(name))

  it('step 7: a definition and the code that uses it go back together', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const { until, lines } = started
    const driven = await drive(started)
    const { workbench, play } = driven
    const definition = join(folders.model, 'definitions', `${COUNTER_TYPE}.json`)
    const countTs = join(folders.scripts, 'Count.ts')
    const sidecar = join(folders.scripts, 'Count.script.json')
    const firstCount = read(countTs)
    const firstSidecar = read(sidecar)
    const hasRate = (model: unknown) =>
      (model as Model).definitions.some((entry) => entry.fields.some((field) => field.id === RATE))
    const M = await mark(workbench)

    const added = JSON.parse(read(definition)) as { fields: object[] }
    added.fields.push({ id: RATE, label: 'rate', type: 'number' })
    save(definition, JSON.stringify(added))
    await until(() => hasRate(workbench.output.read().product), 'the field in the product')
    const sidecarText = JSON.stringify({ ...JSON.parse(firstSidecar), props: { count: 'x', rate: RATE } }).replace(
      '"x"',
      `"${(JSON.parse(firstSidecar) as { props: { count: string } }).props.count}"`,
    )
    save(sidecar, sidecarText)
    const edited = firstCount
      .replace('({ count })', '({ count, rate })')
      .replace('count + 1 }', 'count + (rate ?? 1) }')
    save(countTs, edited)
    await until(
      () =>
        codeOf(workbench, 'product-code')?.['scripts/Count.ts'] === edited &&
        codeOf(workbench, 'product-code')?.['scripts/Count.script.json'] === sidecarText,
      'the code in the part',
    )
    const loaded = () =>
      (play.output.read().update as UpdatePart).digest ===
      codeDigests(codeOf(workbench, 'product-code') as CodePart).digest
    await until(
      () => loaded() && (play.output.read().update as UpdatePart).reloadError === null,
      'the load of the edit',
    )
    const syncsBefore = started.syncs.length
    const playReloads = () =>
      lines.filter((line) => line.startsWith('wishem: construct play: the scripts are loaded again')).length
    const reloadsBefore = playReloads()

    expect(await workbench.input.submit(rewindInput(M))).toMatchObject({ ok: true })
    await until(
      () =>
        wroteAfter(started, syncsBefore, 'product', 'scripts/Count.ts') &&
        wroteAfter(started, syncsBefore, 'product', 'scripts/Count.script.json') &&
        !hasRate(workbench.output.read().product) &&
        !(JSON.parse(read(definition)) as { fields: { id: string }[] }).fields.some((field) => field.id === RATE) &&
        !hasRate(play.output.read().store) &&
        playReloads() > reloadsBefore,
      'the definition and the code of the rewind',
    )
    expect(read(countTs)).toBe(firstCount)
    expect(read(sidecar)).toBe(firstSidecar)
    expect(codeOf(workbench, 'product-code')?.['scripts/Count.ts']).toBe(firstCount)
    expect((play.output.read().update as UpdatePart).fault).toBeNull()
    expect(driven.status()).toBe('running')
    expect(lines.filter((line) => /construct play (failed|fault)/i.test(line))).toEqual([])
    await until(() => (play.output.read().update as UpdatePart).fault === null, 'no fault')
    expect(await driven.advance()).toBe(1)
  })

  it(
    'step 8: a link, a link in place of a file, and a file that was not state',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const started = await start()
      const { until, lines, syncs } = started
      const driven = await drive(started)
      const { workbench } = driven
      const countTs = join(folders.scripts, 'Count.ts')
      const leak = join(folders.scripts, 'Leak.ts')
      const firstCount = read(countTs)
      const P = await mark(workbench)

      symlinkSync('/etc/hostname', leak)
      await until(
        () => lines.includes(`wishem: product: ${leak} is not kept in the state: it is not a regular file`),
        'the line of the link',
      )
      expect(codeOf(workbench, 'product-code')).not.toHaveProperty(['scripts/Leak.ts'])

      const edited = firstCount.replace('count + 1 }', 'count + 10 }')
      save(countTs, edited)
      await until(() => codeOf(workbench, 'product-code')?.['scripts/Count.ts'] === edited, 'the edit in the part')
      rmSync(countTs)
      symlinkSync('/etc/hostname', countTs)
      await until(
        () => lines.includes(`wishem: product: ${countTs} is not kept in the state: it is not a regular file`),
        'the line that Count.ts is not kept',
      )
      const syncsBefore = syncs.length
      expect(await workbench.input.submit(rewindInput(P))).toMatchObject({ ok: true })
      await until(
        () => lines.includes(`wishem: product: ${countTs} is not written: it is not a regular file`),
        'the line that the link is not written',
      )
      expect(lstatSync(countTs).isSymbolicLink()).toBe(true)
      expect(syncs.slice(syncsBefore).some((sync) => sync.written.includes('scripts/Count.ts'))).toBe(false)

      rmSync(countTs)
      save(countTs, firstCount)
      rmSync(leak)
      const afterLink = syncs.length
      save(leak, 'export const leak = 1\n')
      await until(
        () =>
          codeOf(workbench, 'product-code')?.['scripts/Leak.ts'] === 'export const leak = 1\n' &&
          syncs.slice(afterLink).some((sync) => sync.taken.includes('scripts/Leak.ts')),
        'the file Leak.ts in the part',
      )
      expect(await workbench.input.submit(rewindInput(P))).toMatchObject({ ok: true })
      await until(
        () => lines.includes(`wishem: product: ${leak} is not removed: it was not state at that position`),
        'the line that Leak.ts is not removed',
      )
      expect(read(leak)).toBe('export const leak = 1\n')
      rmSync(leak)
      await until(() => !('scripts/Leak.ts' in (codeOf(workbench, 'product-code') as CodePart)), 'the end of Leak.ts')
    },
  )

  it('a hand edit at the hold of a write of a rewind stays', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const { until, lines } = started
    const driven = await drive(started)
    const { workbench } = driven
    const countTs = join(folders.scripts, 'Count.ts')
    const countTsx = join(folders.views, 'Count.tsx')
    const firstCount = read(countTs)
    const firstView = read(countTsx)
    const M = await mark(workbench)
    save(countTs, firstCount.replace('count + 1 }', 'count + 10 }'))
    save(countTsx, firstView.replace('Count {count}', 'Counter {count}'))
    await until(
      () =>
        codeOf(workbench, 'product-code')?.['scripts/Count.ts'] !== firstCount &&
        codeOf(workbench, 'product-code')?.['views/Count.tsx'] !== firstView,
      'both edits in the part',
    )
    const gate = arm()
    const rewound = workbench.input.submit(rewindInput(M))
    const held = await gate.reached
    expect(held.store).toBe('product')
    expect([...held.paths].sort()).toEqual(['scripts/Count.ts', 'views/Count.tsx'])
    const handEdit = firstView.replace('Count {count}', 'By hand {count}')
    save(countTsx, handEdit)
    gate.release()
    expect(await rewound).toMatchObject({ ok: true })
    await until(
      () =>
        read(countTs) === firstCount &&
        lines.some((line) => line.includes('was edited by hand at the same time, so the edit stays')) &&
        codeOf(workbench, 'product-code')?.['views/Count.tsx'] === handEdit,
      'the restored script and the hand edit of the view',
    )
    expect(read(countTsx)).toBe(handEdit)
  })

  it(
    'a product construct that failed with the edited code starts with the restored code after a press of Run',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const started = await start()
      const { until, lines } = started
      const driven = await drive(started)
      const { workbench } = driven
      const countTs = join(folders.scripts, 'Count.ts')
      const firstCount = read(countTs)
      const ran = await mark(workbench)
      expect(await workbench.input.submit(constructInputs.stop('play'))).toMatchObject({ ok: true })
      await until(() => lines.some((line) => line.includes('construct play stopped')), 'the stop of play')
      save(countTs, 'export default {\n')
      await until(() => codeOf(workbench, 'product-code')?.['scripts/Count.ts'] === 'export default {\n', 'the edit')
      expect(await workbench.input.submit(constructInputs.start('play', { running: false }))).toMatchObject({
        ok: true,
      })
      await until(() => driven.status() === 'failed', 'the failed start')

      const gate = arm()
      const rewound = workbench.input.submit(rewindInput(ran))
      await gate.reached
      // The start of play comes before the write and reads the edited code.
      await until(() => driven.status() === 'failed', 'the status failed at the hold')
      expect(read(countTs)).toBe('export default {\n')
      gate.release()
      expect(await rewound).toMatchObject({ ok: true })
      await until(() => read(countTs) === firstCount, 'the restored file')
      expect(driven.status()).toBe('failed')

      // A press of Run on a failed construct sends a stop and then a start.
      expect(await workbench.input.submit(constructInputs.stop('play'))).toMatchObject({ ok: true })
      expect(await workbench.input.submit(constructInputs.start('play', { running: false }))).toMatchObject({
        ok: true,
      })
      await until(() => driven.status() === 'running', 'the run with the restored code')
      const play: Client = await started.connect(started.playLink('play'), 'guide-again')
      const before = countOf(play)
      expect(
        await workbench.input.submit(constructInputs.send('play', { type: 'time/advance', payload: { ms: 50 } })),
      ).toMatchObject({ ok: true })
      await until(() => countOf(play) !== before, 'the change of the count')
      expect(countOf(play) - before).toBe(1)
    },
  )

  it(
    'step 10: a rewind and a close at once end with the restored file and no process',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const started = await start()
      const driven = await drive(started)
      const { workbench } = driven
      const countTs = join(folders.scripts, 'Count.ts')
      const firstCount = read(countTs)
      const M = await mark(workbench)
      const edited = firstCount.replace('count + 1 }', 'count + 10 }')
      save(countTs, edited)
      await started.until(() => codeOf(workbench, 'product-code')?.['scripts/Count.ts'] === edited, 'the edit')
      const gate = arm()
      const rewound = workbench.input.submit(rewindInput(M))
      await gate.reached
      const closing = started.close()
      gate.release()
      await rewound.catch(() => undefined)
      await closing
      guide = undefined
      expect(read(countTs)).toBe(firstCount)
      expect(await untilNoProcess(folders.root)).toEqual([])
      expect(leftovers(folders.root)).toEqual([])
      expect(existsSync(join(folders.scripts, '.Count.ts.tmp'))).toBe(false)
      expect(readFileSync(countTs, 'utf8')).toBe(firstCount)
    },
  )
})
