/**
 * Steps 1 to 6 of "The test guide" of the change 1900-run-asset-mark: the assets section shows an asset that a task adds
 * during a run, with the badge `Added in run`, until `Stop`. The server `--tasks` runs a copy of the fixture `run-asset`.
 * Limits (see `tasks-support.ts`): the start 45 s (expected 8 s), the start of `play` 20 s (3 s), each other wait
 * 10 s (under 1 s), each read of the page 3 s (under 1 s). The timeout of the test is 120 s.
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { openTestLink } from './test-link.js'
import { expect, PAGE_MS, PLAY_MS, QUICK_MS, quickExpect, test, type TasksServer } from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

const MARK = 'An asset with the badge Added in run is in the running game only. Stop removes it.'
const RING = 'a_3e7c1b95-4d20-4f8a-b6c3-0a9d5e2f1b78'
const STOP_MS = 15_000

let server: TasksServer | undefined

/**
 * Stops `play` through the link of the workbench, also after a failed test.
 */
const stopPlay = async () => {
  if (server === undefined) {
    return
  }
  const link = await openTestLink(await webSocketChannel(new WebSocket(server.linkUrl())), [
    { id: 'guide', kind: 'input' },
  ])
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await port.submit(constructInputs.stop('play'))
      await expect.poll(() => entry()?.status, { timeout: STOP_MS, intervals: [25] }).toBe('stopped')
    }
  } finally {
    link.close()
  }
}

test.afterEach(async () => {
  try {
    await stopPlay()
  } finally {
    server = undefined
  }
})

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  const assets = page.getByRole('region', { name: 'Assets' })
  return {
    status: area.getByRole('status', { name: 'Run state' }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
    make: area.getByRole('region', { name: 'Stage' }).getByRole('button', { name: 'Make', exact: true }),
    assets,
    ring: assets.getByRole('option', { name: /Ring/ }),
    glow: assets.getByRole('option', { name: /Glow/ }),
    count: assets.locator('[data-assets-header] span').nth(1),
    mark: page.getByText(MARK),
  }
}

test('steps 1 to 6: a run-only asset shows during a run and goes away with Stop', async ({ page, tasks }) => {
  test.setTimeout(120_000)
  server = await tasks.start('run-asset')
  const statePath = join(tasks.folder, 'product', 'model', 'state.json')
  await page.goto('/', { timeout: PAGE_MS })
  const { status, control, make, ring, glow, count, mark, assets } = parts(page)

  // Step 1.
  await page.getByRole('combobox', { name: 'Model' }).click()
  await page.getByRole('option', { name: 'Game', exact: true }).click()
  await expect(ring).toBeVisible()
  await expect(count).toHaveText('1')
  await expect(page.getByText('Added in run', { exact: true })).toHaveCount(0)

  // Step 2.
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expect(make).toBeVisible({ timeout: PLAY_MS })
  await make.click()
  await expect(glow).toHaveCount(1)
  await expect(glow).toContainText('Added in run')
  await expect(assets.getByRole('option')).toHaveText([/Ring/, /Glow/])
  await expect(count).toHaveText('2')
  await expect(mark).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])

  // Step 3.
  await ring.click()
  await expect(ring).toHaveAttribute('aria-selected', 'true')
  // Playwright treats aria-disabled as not enabled.
  await glow.click({ force: true })
  await expect(glow).toBeFocused()
  await glow.press('Enter')
  await glow.press(' ')
  await expect(glow).toBeFocused()
  await expect(glow).toHaveAttribute('aria-disabled', 'true')
  await expect(glow).toHaveAttribute('aria-selected', 'false')
  await expect(ring).toHaveAttribute('aria-selected', 'true')

  // Step 4.
  await control('Pause').click()
  await expect(status).toHaveText('Paused')
  await expect(glow).toContainText('Added in run')
  await expect(count).toHaveText('2')

  // Step 5: the value to restore is in the live view before Stop.
  await expect(glow).toHaveCount(1)
  await control('Stop').click()
  await expect(status).toHaveText('Stopped')
  await expect(glow).toHaveCount(0)
  await expect(mark).toHaveCount(0)
  await expect(count).toHaveText('1')
  const saved = JSON.parse(await readFile(statePath, 'utf8')) as { assets: { id: string }[] }
  expect(saved.assets.map((asset) => asset.id)).toEqual([RING])

  // Step 6.
  await control('Run').click()
  await expect(status).toHaveText('Running')
  await expect(make).toBeVisible({ timeout: PLAY_MS })
  await expect(glow).toHaveCount(0)
  await expect(mark).toHaveCount(0)
  await make.click()
  await expect(glow).toHaveCount(1)
  await expect(glow).toContainText('Added in run')
  await expect(count).toHaveText('2')
  await quickExpect(mark).toBeVisible()
})
