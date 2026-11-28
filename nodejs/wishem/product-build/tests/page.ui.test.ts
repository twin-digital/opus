// Steps 4, 6, and 7 of the test guide: the page of the extracted build in a browser.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import {
  addresses,
  buildSample,
  cleanup,
  extract,
  EDIT_COLOR,
  openClient,
  start,
  tempFolder,
  waitFor,
  within,
} from './support.ts'
import type { Client } from './support.ts'

const COLOR_ID = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const WAIT_MS = 20_000
const SHOW_MS = 30_000

let root = ''

test.beforeAll(async () => {
  test.setTimeout(240_000)
  const out = join(await tempFolder(), 'sample-product')
  const built = await buildSample(out, 'page', 90_000)
  expect(built.code, built.stderr.join('\n')).toBe(0)
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'sample-product')
})

test.afterAll(cleanup)

test('the page shows the picture, the loss of the link, and a new link with no reload', async ({ page }) => {
  test.setTimeout(180_000)
  const clients: Client[] = []
  try {
    // Step 4: a paused start.
    const first = start(process.execPath, ['run.mjs', '--port', '0', '--paused'], root)
    const found = await waitFor('the link line', () => addresses(first.lines), WAIT_MS)
    const port = new URL(found.link).port
    await page.goto(found.page)
    await expect(page.getByRole('img', { name: 'Color #1d4ed8' })).toBeVisible({ timeout: SHOW_MS })
    await expect(page.getByText('Count 0')).toBeVisible({ timeout: SHOW_MS })
    await page.evaluate(() => {
      ;(window as unknown as { reloadMarker: boolean }).reloadMarker = true
    })

    // Step 6: one step of the time changes the picture.
    const client = await within('the link client', openClient(found.link), WAIT_MS)
    clients.push(client)
    expect(await client.advance(500)).toBe(true)
    await expect(page.getByRole('img', { name: 'Color #b91c1c' })).toBeVisible({ timeout: SHOW_MS })
    await expect(page.getByText('Count 1')).toBeVisible({ timeout: SHOW_MS })

    // Step 6: the stop.
    client.close()
    clients.length = 0
    first.kill('SIGINT')
    expect(await within('the stop', first.exit, WAIT_MS)).toBe(0)
    await expect(page.getByRole('status')).toHaveText('No link. The page tries again.', { timeout: SHOW_MS })
    await expect(page.getByRole('img', { name: 'Color #b91c1c' })).toBeVisible()

    // Step 7: an edited state.json and a start on the same port.
    const statePath = join(root, 'model', 'state.json')
    const state = JSON.parse(await readFile(statePath, 'utf8')) as {
      entities: { components: Record<string, Record<string, unknown>> }[]
    }
    for (const fields of Object.values(state.entities[0].components)) {
      if (COLOR_ID in fields) {
        fields[COLOR_ID] = EDIT_COLOR
      }
    }
    await writeFile(statePath, JSON.stringify(state))
    const second = start(process.execPath, ['run.mjs', '--port', port, '--paused'], root)
    await waitFor('the link line', () => addresses(second.lines), WAIT_MS)
    await expect(page.getByRole('img', { name: `Color ${EDIT_COLOR}` })).toBeVisible({ timeout: SHOW_MS })
    await expect(page.getByText('Count 0')).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { reloadMarker?: boolean }).reloadMarker)).toBe(true)
    second.kill('SIGINT')
    expect(await within('the stop', second.exit, WAIT_MS)).toBe(0)
  } finally {
    clients.forEach((c) => {
      c.close()
    })
  }
})
