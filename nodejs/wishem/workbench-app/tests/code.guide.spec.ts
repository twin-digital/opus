import { expect, test, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_PATH, countOf, ORIGINAL_COUNT, parts, reloadWith, reset, WAIT } from './reload-support.js'
import { writeOnce } from './write-script.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// The product views of the guide of the code in the state (#1013): the page follows edits and rewinds of the code.
// Each wait has its own limit (WAIT: 3 seconds, VIEW: 15 seconds). The timeout of the test is larger than the sum of
// its limits and less than 150 seconds.
test.use({ actionTimeout: 3_000, navigationTimeout: 4_000 })

const root = join(import.meta.dirname, '..')
const viewsFolder = join(root, '.e2e-run-views')
const sampleViews = join(root, '..', 'sample-product', 'views', 'react')
const COUNT_VIEW = join(viewsFolder, 'Count.tsx')
const CLEAR_VIEW = join(viewsFolder, 'ClearColor.tsx')
const CLEAR_SIDECAR = join(viewsFolder, 'ClearColor.view.json')
const SWATCH_VIEW = join(viewsFolder, 'Swatch.tsx')
const SWATCH_SIDECAR = join(viewsFolder, 'Swatch.view.json')
const LINK = e2eLink('run')
const PLAY_LINK = `${e2eUrl('run').replace('http', 'ws')}/constructs/play/link`
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const COLOR_TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
/**
 * The limit of a wait for a view or a count that follows a rewind.
 */
const VIEW = { timeout: 15_000 }

const SWATCH_TEXT = `import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  color: string | undefined
  wishem: ViewTools
}

const Swatch = ({ color }: Props) => (color === undefined ? null : <p>Swatch {color}</p>)

export default Swatch
`
const SWATCH_JSON = `${JSON.stringify({ kind: 'react', componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }, null, 2)}\n`

/**
 * A link client of the workbench with an input port.
 */
const guideLink = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  return {
    close: () => {
      link.close()
    },
    /**
     * `MARK` of the guide: a `set-field` that changes nothing. It gives a position.
     */
    mark: async () => {
      const result = await port.submit({
        type: 'store/set-field',
        payload: { component: APP_BAR_COMPONENT, field: TITLE, value: 'Wishem' },
      })
      if (!result.ok) {
        throw new Error(`MARK failed: ${JSON.stringify(result)}`)
      }
      return (result as { seq: number }).seq
    },
    rewind: async (seq: number) => {
      const result = await port.submit(hubInputs.rewind(seq))
      if (!result.ok) {
        throw new Error(`The rewind to ${String(seq)} failed: ${JSON.stringify(result)}`)
      }
    },
  }
}

/**
 * Resolves when the clock of the construct `play` has at least `ticks` ticks: the event is the part `time` of its link.
 */
const untilTicks = async (ticks: number): Promise<void> => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(PLAY_LINK)), [
    { id: 'guide-time', kind: 'output' },
  ])
  const port: Port = link.ports['guide-time']
  const reached = () => ((port.read().time as { ticks: number } | undefined)?.ticks ?? 0) >= ticks
  let unsubscribe: () => void = () => undefined
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout of ${String(VIEW.timeout)} ms while waiting for ${String(ticks)} ticks`))
      }, VIEW.timeout)
      const check = () => {
        if (reached()) {
          clearTimeout(timer)
          resolve()
        }
      }
      unsubscribe = port.subscribe(check)
      check()
    })
  } finally {
    unsubscribe()
    link.close()
  }
}

/**
 * Pauses the construct, and gives the count of the stage.
 */
const paused = async (page: Page): Promise<number> => {
  const { stage, status, control } = parts(page)
  if ((await status.textContent()) !== 'Paused') {
    await control('Pause').click()
  }
  await expect(status).toHaveText('Paused', WAIT)
  return countOf(stage)
}

/**
 * One step of a paused construct: gives the change of the count.
 */
const stepped = async (page: Page): Promise<number> => {
  const { stage, control } = parts(page)
  const before = await countOf(stage)
  await control('Step').click()
  await expect(stage).not.toHaveText(new RegExp(`Count:? ${String(before)}(?!\\d)`), WAIT)
  return (await countOf(stage)) - before
}

test.afterEach(async () => {
  await reset()
})

// Each wait ends in a few seconds. The sum of the limits is less than the timeout.
test('a rewind loads the restored views and scripts in the page, and the count goes on', async ({ page }) => {
  test.setTimeout(140_000)
  const client = await guideLink()
  const { stage, control } = parts(page)
  const original = await readFile(ORIGINAL_COUNT, 'utf8')
  const originalView = await readFile(join(sampleViews, 'Count.tsx'), 'utf8')
  const editedCount = original.replace('count + 1 }', 'count + 10 }')
  try {
    await page.goto('/')
    await control('Run').click()
    await expect(stage).toContainText('Count ', VIEW)
    await untilTicks(3)
    const start = await client.mark()

    // The edits: a step of 10, a text of the view, and a view with its sidecar for a type that has no view.
    await reloadWith(page, async () => {
      await writeOnce(COUNT_PATH, editedCount)
    })
    await writeOnce(COUNT_VIEW, originalView.replace('Count {count}', 'Count: {count}'))
    await expect(stage).toContainText('Count: ', VIEW)
    await rm(CLEAR_VIEW)
    await rm(CLEAR_SIDECAR)
    await writeOnce(SWATCH_VIEW, SWATCH_TEXT)
    await writeOnce(SWATCH_SIDECAR, SWATCH_JSON)
    await expect(stage).toContainText(/Swatch #[0-9a-f]{6}/, VIEW)
    await paused(page)
    expect(await stepped(page)).toBe(10)
    const edited = await client.mark()
    const before = await countOf(stage)

    // A rewind to `start`: the first views and the first code, and the count does not go back.
    await client.rewind(start)
    await expect(stage).not.toContainText('Swatch', VIEW)
    await expect(stage).toContainText(/Count \d/, VIEW)
    await expect(stage).not.toContainText('Count: ', WAIT)
    expect(existsSync(SWATCH_VIEW)).toBe(false)
    expect(existsSync(SWATCH_SIDECAR)).toBe(false)
    expect(existsSync(CLEAR_VIEW)).toBe(true)
    expect(await readFile(COUNT_VIEW, 'utf8')).toBe(originalView)
    expect(await readFile(COUNT_PATH, 'utf8')).toBe(original)
    expect(await paused(page)).toBeGreaterThanOrEqual(before)
    expect(await stepped(page)).toBe(1)

    // A rewind forward: the edited view and code.
    await client.rewind(edited)
    await expect(stage).toContainText(/Swatch #[0-9a-f]{6}/, VIEW)
    await expect(stage).toContainText('Count: ', VIEW)
    expect(await readFile(COUNT_PATH, 'utf8')).toBe(editedCount)
    await paused(page)
    expect(await stepped(page)).toBe(10)
  } finally {
    client.close()
    await writeOnce(COUNT_VIEW, originalView)
    await writeOnce(CLEAR_VIEW, await readFile(join(sampleViews, 'ClearColor.tsx'), 'utf8'))
    await writeOnce(CLEAR_SIDECAR, await readFile(join(sampleViews, 'ClearColor.view.json'), 'utf8'))
    await rm(SWATCH_VIEW, { force: true })
    await rm(SWATCH_SIDECAR, { force: true })
  }
})
