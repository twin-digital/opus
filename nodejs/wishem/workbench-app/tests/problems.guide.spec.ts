// Runs the steps 1 to 9 of step 3 of the test guide of the change 1636-problems-panel on the server `--problems`.
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { e2eUrl } from './e2e-urls.js'

const root = join(import.meta.dirname, '..')

const VALUE = 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const MAX = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const HEALTH_LABEL_TYPE = 'ct_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

/**
 * The limits: each wait for the panel is 5 seconds (expected about 1 second), and the test is 60 seconds.
 */
const WAIT = 5_000
const TEST_MS = 60_000
test.setTimeout(TEST_MS)
const expect = baseExpect.configure({ timeout: WAIT })

const FILES = ['state.json', 'definitions/health.json', 'definitions/coin.json'] as const
const EXTRA = 'definitions/extra.json'

const tab = (page: Page, name: 'Wishes' | 'Problems') => page.getByRole('tab', { name: new RegExp(`^${name}`) })
const panel = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ })
const table = (page: Page) => panel(page).getByRole('grid', { name: 'Problems' })
const rows = (page: Page) => table(page).locator('tbody tr')
const cells = (row: Locator) => row.getByRole('gridcell')

const open = async (page: Page, name: 'Wishes' | 'Problems') => {
  await tab(page, name).click({ timeout: WAIT })
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
}

test('steps 1 to 9: the tab Problems follows the model files of the product', async ({ page }) => {
  const answer = await fetch(`${e2eUrl('problems')}/__problems-folders`, { signal: AbortSignal.timeout(WAIT) })
  const { product } = (await answer.json()) as { product: string }
  const originals = new Map<string, string>()
  for (const name of FILES) {
    originals.set(name, await readFile(join(product, name), 'utf8'))
  }
  const state = JSON.parse(originals.get('state.json') ?? '') as unknown
  const coin = JSON.parse(originals.get('definitions/coin.json') ?? '') as Record<string, unknown>
  const edits = await mkdtemp(join(root, '.e2e-problems-edit-'))

  /**
   * Saves a file in one step: a temporary file outside the model folder, and a rename.
   */
  const save = async (name: string, text: string) => {
    const temporary = join(edits, 'file.edit')
    await writeFile(temporary, text)
    await mkdir(dirname(join(product, name)), { recursive: true })
    await rename(temporary, join(product, name))
  }
  const pretty = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`
  /**
   * Saves each fixture file again, and removes the extra definition.
   */
  const restore = async () => {
    await rm(join(product, EXTRA), { force: true })
    for (const [name, text] of originals) {
      await save(name, text)
    }
  }
  const stateWith = (max: unknown) => {
    const copy = JSON.parse(JSON.stringify(state)) as {
      entities: { components: { fields: Record<string, unknown> }[] }[]
    }
    copy.entities[0].components[0].fields[MAX] = max
    return copy
  }
  const empty = async () => {
    await expect(tab(page, 'Problems')).toContainText('0 errors')
    await expect(tab(page, 'Problems')).toContainText('0 warnings')
  }
  /**
   * A step: runs the body, and saves the fixture files again at the end, also when the body fails.
   */
  const step = async (body: () => Promise<void>) => {
    try {
      await body()
    } finally {
      await restore()
    }
  }

  try {
    await page.goto('/', { timeout: WAIT })

    // Step 1: no problem, and the keyboard.
    await step(async () => {
      await expect(tab(page, 'Problems')).toContainText('0 errors')
      await expect(tab(page, 'Problems')).toContainText('0 warnings')
      await expect(tab(page, 'Wishes')).toHaveAttribute('aria-selected', 'true')
      for (let presses = 0; presses < 40; presses++) {
        if (await tab(page, 'Wishes').evaluate((element) => element === document.activeElement)) {
          break
        }
        await page.keyboard.press('Tab')
      }
      await expect(tab(page, 'Wishes')).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(tab(page, 'Problems')).toHaveAttribute('aria-selected', 'true')
      await expect(panel(page).getByText('No problems.')).toBeVisible()
      await expect(table(page)).toHaveCount(0)
    })

    // Step 2: the draft stays.
    await step(async () => {
      await open(page, 'Wishes')
      const box = page.getByRole('textbox', { name: 'Wish' })
      await box.fill('draft')
      await open(page, 'Problems')
      await open(page, 'Wishes')
      await expect(box).toHaveValue('draft')
    })

    // Steps 3 and 4: a state.json that is not JSON, and a reload.
    await step(async () => {
      const text = pretty(state)
      const broken = text.replace('},\n    {\n      "id": "e_2', '}\n    {\n      "id": "e_2')
      expect(broken).not.toBe(text)
      const line = broken.split('\n').findIndex((entry) => entry.includes('e_2a2b3c4d'))
      await save('state.json', broken)
      await open(page, 'Problems')
      const check = async () => {
        await expect(rows(page)).toHaveCount(2)
        await expect(cells(rows(page).nth(0))).toHaveText([
          'Error',
          'the text is not valid JSON',
          'state.json',
          `${String(line)}:5`,
          '',
        ])
        await expect(cells(rows(page).nth(1))).toHaveText(['Message', 'The last correct model stays.', '', '', ''])
        await expect(tab(page, 'Problems')).toContainText('1 error')
        await expect(tab(page, 'Problems')).toContainText('0 warnings')
      }
      await check()
      await page.reload({ timeout: WAIT })
      await open(page, 'Problems')
      await check()
    })

    // Step 5: text in a number field.
    await step(async () => {
      await empty()
      await save('state.json', pretty(stateWith('ten')))
      await open(page, 'Problems')
      await expect(rows(page).filter({ hasText: 'Entity e_1a2b3c4d · Health · Max' })).toHaveCount(1)
      const row = rows(page).filter({ hasText: 'Entity e_1a2b3c4d · Health · Max' })
      await expect(cells(row).nth(0)).toHaveText('Error')
      await expect(cells(row).nth(2)).toHaveText('state.json')
      await expect(cells(row).nth(4)).toHaveText('Entity e_1a2b3c4d · Health · Max')
    })

    // Step 6: a field type that does not exist.
    await step(async () => {
      await empty()
      await save('definitions/coin.json', pretty({ ...coin, fields: [{ id: VALUE, label: 'Value', type: 'money' }] }))
      await expect(rows(page).filter({ hasText: 'definitions/coin.json' })).toHaveCount(1)
      const row = rows(page).filter({ hasText: 'definitions/coin.json' })
      await expect(cells(row).nth(0)).toHaveText('Error')
      await expect(cells(row).nth(2)).toHaveText('definitions/coin.json')
      await expect(cells(row).nth(4)).toContainText('Coin')
    })

    // Steps 7 and 8: a warning, and the correct fixture.
    await step(async () => {
      await empty()
      await save(EXTRA, pretty({ id: HEALTH_LABEL_TYPE, label: 'Health', fields: [] }))
      await expect(rows(page)).toHaveCount(1)
      await expect(cells(rows(page).nth(0)).nth(0)).toHaveText('Warning')
      await expect(tab(page, 'Problems')).toContainText('0 errors')
      await expect(tab(page, 'Problems')).toContainText('1 warning')
      await restore()
      await expect(panel(page).getByText('No problems.')).toBeVisible()
      await expect(table(page)).toHaveCount(0)
      await empty()
    })

    // Step 9: no text of the panel holds the folder of the fixture.
    await step(async () => {
      await save('state.json', pretty(stateWith('ten')))
      await expect(rows(page)).toHaveCount(2)
      const dock = page.getByRole('tablist', { name: 'Dock' }).locator('..')
      const text = (await dock.innerText()) + (await dock.innerHTML())
      expect(text).not.toContain(product)
      expect(text).not.toContain(dirname(product))
      expect(text).not.toContain(root)
    })
    await empty()
  } finally {
    await restore().catch(() => undefined)
    await rm(edits, { recursive: true, force: true })
  }
})
