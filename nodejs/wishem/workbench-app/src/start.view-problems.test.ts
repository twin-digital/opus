// @vitest-environment node
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductProblem } from '@thrashplay/wishem-core'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const here = import.meta.dirname
const baseModel = join(here, '..', '..', 'workbench', 'model')
const sampleProduct = join(here, '..', '..', 'sample-product', 'model')
const sampleViews = join(here, '..', '..', 'sample-product', 'views', 'react')

const START_MS = 30_000
const REQUEST_MS = 5_000
const PART_MS = 5_000
const SAVE_ATTEMPT_MS = 1_500
const SAVE_ATTEMPTS = 3
const CLOSE_MS = 15_000
const REMOVE_MS = 20_000
const TEST_MS = 60_000

const BROKEN_VIEW = 'export default function A() {\n  const x = 1\n  return <div>{x</div>\n}\n'
const BROKEN_SIDECAR = '{ "a": 1,, }'

interface ListEntry {
  sidecar: string
  view: string
  failed?: true
}

describe('the process source of the views in a real workbench', { timeout: TEST_MS }, () => {
  let folder = ''
  let productViews = ''
  let workbench: Workbench | undefined
  let lines: string[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-view-problems-start-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    cpSync(sampleProduct, join(folder, 'product'), { recursive: true })
    productViews = join(folder, 'product-views')
    cpSync(sampleViews, productViews, { recursive: true })
    lines = []
  })

  afterEach(
    async () => {
      try {
        await workbench?.close()
      } finally {
        workbench = undefined
        const deadline = Date.now() + REMOVE_MS
        // The dependency optimizer can write after the close.
        while (existsSync(folder) && Date.now() < deadline) {
          rmSync(folder, { recursive: true, force: true })
        }
      }
    },
    CLOSE_MS + REMOVE_MS + 5_000,
  )

  const start = async () => {
    workbench = await startWorkbench({
      model: join(folder, 'model'),
      product: join(folder, 'product'),
      productViews,
      noScripts: true,
      port: 0,
      hubPort: 0,
      viewTypes: false,
      cacheDir: join(folder, 'cache'),
      secretsFile: join(folder, 'secrets.json'),
      log: (line) => lines.push(line),
    })
    return workbench
  }

  const viewsPart = (): readonly ProductProblem[] | undefined => {
    const part = workbench?.hub.read().problems as Record<string, readonly ProductProblem[]> | undefined
    return part?.views
  }

  const noFolder = (rows: readonly ProductProblem[] | undefined) => {
    expect(JSON.stringify(rows ?? [])).not.toContain(folder)
  }

  /**
   * Waits for the key `views` to hold rows that `check` accepts.
   */
  const waitForRows = async (check: (rows: readonly ProductProblem[] | undefined) => boolean, ms = PART_MS) => {
    await vi.waitFor(
      () => {
        const rows = viewsPart()
        noFolder(rows)
        if (!check(rows)) {
          throw new Error(`the part is ${JSON.stringify(rows)}`)
        }
      },
      { timeout: ms, interval: 25 },
    )
  }

  /**
   * Saves the file again until the part is as wanted: the watcher drops a change that follows a change within 50 ms.
   */
  const save = async (name: string, text: string, check: (rows: readonly ProductProblem[] | undefined) => boolean) => {
    for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
      writeFileSync(join(productViews, name), text)
      try {
        await waitForRows(check, SAVE_ATTEMPT_MS)
        return
      } catch (error) {
        if (attempt === SAVE_ATTEMPTS) {
          throw error
        }
      }
    }
  }

  const get = (path: string) => fetch(new URL(path, workbench?.pageUrl), { signal: AbortSignal.timeout(REQUEST_MS) })

  const pairs = async () => {
    const response = await get('/@wishem/product-views.json')
    expect(response.status).toBe(200)
    return ((await response.json()) as { views: ListEntry[] }).views
  }

  const pairOf = async (base: string) => {
    const entry = (await pairs()).find((item) => item.view.endsWith(`/${base}.tsx`))
    expect(entry).toBeDefined()
    return entry as ListEntry
  }

  const original = (name: string) => readFileSync(join(sampleViews, name), 'utf8')

  it('reports a refused file and removes the row when the link goes', async () => {
    writeFileSync(join(folder, 'real.tsx'), 'export default 1\n')
    symlinkSync(join(folder, 'real.tsx'), join(productViews, 'Leak.tsx'))
    await start()
    await waitForRows((rows) => rows?.length === 1)
    expect(viewsPart()?.[0]).toMatchObject({ severity: 'warning', source: 'view', file: 'Leak.tsx' })
    expect(lines.some((line) => line.includes('Leak.tsx is refused, so the view does not run'))).toBe(true)

    rmSync(join(productViews, 'Leak.tsx'))
    await waitForRows((rows) => rows === undefined)
  })

  it('reports a view file with a syntax error and marks its pair', async () => {
    await start()
    await waitForRows((rows) => rows === undefined)
    expect((await pairOf('Count')).failed).toBeUndefined()

    await save('Count.tsx', BROKEN_VIEW, (rows) => rows?.length === 1)
    expect(viewsPart()).toEqual([
      {
        severity: 'error',
        message: 'Unterminated regular expression',
        source: 'view',
        file: 'Count.tsx',
        line: 3,
        column: 18,
      },
    ])
    const failed = await pairOf('Count')
    expect(failed.failed).toBe(true)
    expect((await pairOf('Sprite')).failed).toBeUndefined()
    const response = await get(failed.view)
    expect(response.status).toBe(500)
    expect(await response.text()).toBe('The file has an error. See the problems panel.')

    await save('Count.tsx', original('Count.tsx'), (rows) => rows === undefined)
    expect((await pairOf('Count')).failed).toBeUndefined()
    expect((await get(failed.view)).status).toBe(200)
  })

  it('reports a sidecar with a syntax error, and the original files repair both', async () => {
    await start()
    await save('Count.view.json', BROKEN_SIDECAR, (rows) => rows?.length === 1)
    expect(viewsPart()).toMatchObject([
      { severity: 'error', source: 'view', file: 'Count.view.json', line: 1, column: 10 },
    ])
    expect((await pairOf('Count')).failed).toBe(true)

    await save('Count.view.json', original('Count.view.json'), (rows) => rows === undefined)
    expect((await pairOf('Count')).failed).toBeUndefined()
  })

  it('keeps the rows of a view file and of a sidecar together and clears them with the original files', async () => {
    await start()
    await save('Count.tsx', BROKEN_VIEW, (rows) => rows?.length === 1)
    await save('Count.view.json', BROKEN_SIDECAR, (rows) => rows?.length === 2)
    expect(viewsPart()?.map((row) => row.file)).toEqual(['Count.tsx', 'Count.view.json'])
    await save('Count.tsx', original('Count.tsx'), (rows) => rows?.length === 1)
    await save('Count.view.json', original('Count.view.json'), (rows) => rows === undefined)
    expect((await pairs()).some((entry) => entry.failed === true)).toBe(false)
  })

  it('removes the row of a file that leaves the folder', async () => {
    await start()
    await save('Count.tsx', BROKEN_VIEW, (rows) => rows?.length === 1)
    rmSync(join(productViews, 'Count.tsx'))
    await waitForRows((rows) => rows === undefined)
  })

  it('sends no full reload when a file that no module imports changes', async () => {
    writeFileSync(join(productViews, 'Count.input.json'), '{"a":1}\n')
    await start()
    const messages: string[] = []
    const socket = new WebSocket(`ws://${new URL(workbench?.pageUrl ?? '').host}/`, 'vite-hmr')
    socket.addEventListener('message', (event) => {
      messages.push(String(event.data))
    })
    await vi.waitFor(
      () => {
        expect(messages.some((message) => message.includes('connected'))).toBe(true)
      },
      { timeout: PART_MS, interval: 25 },
    )
    const reloaded = new Promise<'reload'>((resolve) => {
      socket.addEventListener('message', (event) => {
        if (String(event.data).includes('full-reload')) {
          resolve('reload')
        }
      })
    })
    try {
      await get('/@wishem/product-views.json')
      for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
        writeFileSync(join(productViews, 'Count.input.json'), `{"a":${attempt + 1}}\n`)
        expect(
          await Promise.race([reloaded, new Promise((resolve) => setTimeout(resolve, SAVE_ATTEMPT_MS, 'none'))]),
        ).toBe('none')
      }
      expect(messages.filter((message) => message.includes('full-reload'))).toEqual([])
    } finally {
      socket.close()
    }
  })
})
