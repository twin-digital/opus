import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'
import { readLive } from './read-live.js'

const productFolder = join(import.meta.dirname, '..', '.e2e-run-product')
const statePath = join(productFolder, 'state.json')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const LINK = e2eLink('run')

// Each wait has its own limit: at least 3 times the expected time, and less than the test timeout.
const WAIT = { timeout: 10_000 }
const ROW_WAIT = { timeout: 3000 }

// eslint-disable-next-line wishem/no-fixed-wait -- the hub watcher gives no event for the restore
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const poll = async (check: () => boolean, ms = 10_000) => {
  await expect.poll(check, { timeout: ms, intervals: [25] }).toBe(true)
}

/**
 * Stops `play` and restores the model of the product.
 */
const reset = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'guide', kind: 'input' }])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await poll(() => entry()?.status === 'stopped')
    }
    await writeFile(statePath, await readFile(originalPath, 'utf8'))
    await wait(300)
  } finally {
    link.close()
  }
}

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  const group = page.getByRole('group', { name: 'Counter' })
  return {
    stage: area.getByRole('region', { name: 'Stage' }),
    status: area.getByRole('status', { name: 'Run state' }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    count: group.getByRole('textbox', { name: 'count' }),
    color: page.getByRole('group', { name: 'Color' }).getByRole('textbox', { name: 'color' }),
    saved: group.getByText(/^Saved value: /),
    keep: group.getByRole('button', { name: 'Keep live value of count' }),
    mark: (text: string) => page.getByText(`${text}: the inspector shows live values.`),
  }
}

const stageCount = async (stage: Locator) => Number(/Count:? (\d+)/.exec((await stage.textContent()) ?? '')?.[1])
const fieldCount = async (field: Locator) => Number(await field.inputValue())

test.beforeEach(async () => {
  await reset()
})

// Stops `play` also after a failure.
test.afterEach(async () => {
  await reset()
})

test('steps 1 to 7: the live values of the inspector during a run', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  const { stage, status, control, count, color, saved, keep, mark } = parts(page)
  await page.getByRole('button', { name: /^Counter, Color/ }).click()

  // Step 2: the mark, the live count, and the saved count.
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expect(mark('Running')).toBeVisible()
  await expect.poll(async () => fieldCount(count), ROW_WAIT).toBeGreaterThan(0)
  await expect(saved).toHaveText('Saved value: 0', ROW_WAIT)

  // Step 7: the description of the control.
  await expect(count).toHaveAccessibleDescription(/Live value/)
  await expect(count).toHaveAccessibleDescription(/Saved value: 0/)

  // Step 3: pause, step, and step back.
  await expect.poll(async () => stageCount(stage), WAIT).toBeGreaterThan(10)
  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  await expect(mark('Paused')).toBeVisible()
  const pausedCount = await stageCount(stage)
  await expect.poll(async () => fieldCount(count), WAIT).toBe(pausedCount)
  await control('Step').click()
  await expect.poll(async () => fieldCount(count), WAIT).toBe(pausedCount + 1)
  expect(pausedCount).not.toBe(pausedCount + 1)
  await control('Step back').click()
  await expect.poll(async () => fieldCount(count), WAIT).toBe(pausedCount)

  // Step 4: an edit of the color reaches the stage and the saved model.
  await color.fill('#ff0000')
  await color.press('Enter')
  await expect(stage.getByRole('img', { name: /^Color #ff0000/i })).toBeVisible(WAIT)
  await expect.poll(async () => readLive(statePath), WAIT).toContain('#ff0000')

  // Step 5: keep the live count.
  await expect(keep).toBeVisible()
  await keep.click()
  await expect
    .poll(async () => readLive(statePath), WAIT)
    .toMatch(new RegExp(`"${COUNT_FIELD}": *${String(pausedCount)}[,\\s}]`))
  await expect(saved).toHaveCount(0, WAIT)

  // Step 6: after Stop, no mark, the saved count, and the color.
  await control('Stop').click()
  await expect(status).toHaveText('Stopped')
  await expect(page.getByText(/: the inspector shows live values\./)).toHaveCount(0)
  await expect.poll(async () => fieldCount(count), WAIT).toBe(pausedCount)
  await expect(color).toHaveValue('#ff0000')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the page with the run mark in ${colorScheme} mode: accessibility`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    const { status, control, mark, saved } = parts(page)
    await page.getByRole('button', { name: /^Counter, Color/ }).click()
    await control('Run').click()
    await expect(status).toHaveText('Running')
    await expect(mark('Running')).toBeVisible()
    await expect(saved).toBeVisible(ROW_WAIT)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  })
}
