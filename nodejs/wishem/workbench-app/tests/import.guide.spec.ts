import type { Model } from '@thrashplay/wishem-core'
import { hubInputs, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import {
  H1,
  H2,
  IMPORT_ASSETS,
  RING,
  RING2,
  STAMP,
  WAIT_MS,
  assetCount,
  assetFileOf,
  assetFiles,
  assetIds,
  dropFiles,
  importSeq,
  openImportWorkbench,
  ownPng,
  saveAssetFile,
  showAllAssets,
  until,
  within,
} from './import-support.js'

/**
 * Steps 3, 3a, 3b, 3c, 3d, 4, and 4a of "The test guide", and the import with the model Workbench, on the server
 * `--import`. The expected time of a wait is less than 1 second. Each wait has its own limit: WAIT_MS (10 seconds).
 * Each wait counts: `page.goto`, `page.evaluate`, `context.newPage`, each action and `expect`, and the link.
 *
 * Test 1 (steps 3 to 3d): 36 waits, 360 seconds. Test 2 (steps 4 and 4a): 31 waits of 10 seconds and 3 groups with
 * one deadline each (20, 30, and 20 seconds): 380 seconds. Test 3 (same bytes): 21 waits, 210 seconds. Test 4
 * (model Workbench): 19 waits, 190 seconds. Test 5 (a long label at 240 pixels and the open list): 18 waits and the drag group of one
 * deadline (60 seconds): 240 seconds. Test 6 (a hand edit of `state.json`): 17 waits, 170 seconds. The limit of a
 * test is the sum of its waits plus 20 percent: 432, 456, 252, 228, 288, and 204 seconds.
 */
const WAIT = { timeout: WAIT_MS }

/**
 * One deadline for a group of waits that follow one event. The limit of each wait is the rest of the deadline, so the
 * sum of the waits of the group is at most `ms`.
 */
const deadline = (ms: number) => {
  const end = Date.now() + ms
  return () => ({ timeout: Math.max(end - Date.now(), 1) })
}
const itemOf = (page: Page, assetId: string) =>
  page.locator('[data-assets] li').filter({ hasText: assetId.slice(0, 10) })
const lines = (page: Page) => page.locator('[data-assets] [role="status"]:not(.sr-only) li')
const hashOfAsset = (port: Port, assetId: string) =>
  (port.read().product as Model).assets.find((asset) => asset.id === assetId)?.components[0]?.fields[IMAGE_BYTES_FIELD]

/**
 * Opens a page of the context, shows each asset, and gives the number of assets.
 */
const openPage = async (context: BrowserContext) => {
  const page = await context.newPage()
  await page.goto('/', { timeout: WAIT_MS })
  await expect(page.getByRole('button', { name: 'Add image' })).toBeEnabled(WAIT)
  await showAllAssets(page)
  return { page, count: await assetCount(page) }
}

const IMAGE_FIELD = 'fld_f2d89e57-4d4d-40a1-83b6-872b605cb182'
const STATE_FILE = resolve(IMPORT_ASSETS, '..', 'state.json')
const closedText = (page: Page) =>
  page.getByRole('combobox', { name: 'image' }).locator('xpath=..').locator('[data-closed-text]')
const nameOf = (layer: Locator) => layer.locator(':scope > span').nth(0)
const shortOf = (layer: Locator) => layer.locator(':scope > span').nth(1)

/**
 * The `image` value of the `Sprite` component of the first entity, in the part `product`.
 */
const spriteImage = (port: Port): string | undefined => {
  const component = ((port.read().product as Model).entities[0]?.components ?? []).find(
    (each) => IMAGE_FIELD in each.fields,
  )
  const value = component?.fields[IMAGE_FIELD]
  return typeof value === 'string' ? value : undefined
}

/**
 * Writes `state.json` in one step, with the `image` value of the `Sprite` component of the first entity set to `value`.
 */
const setSpriteImage = (value: string) => {
  const state = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as {
    entities: { components: { fields: Record<string, unknown> }[] }[]
  }
  for (const component of state.entities[0]?.components ?? []) {
    if (IMAGE_FIELD in component.fields) {
      component.fields[IMAGE_FIELD] = value
    }
  }
  const partial = resolve(IMPORT_ASSETS, '..', '.save-state.json')
  writeFileSync(partial, `${JSON.stringify(state, null, 2)}\n`)
  renameSync(partial, STATE_FILE)
}

/**
 * Rewinds to `seq` and waits until the assets of the part `product` are those that `ids` gives.
 */
const rewindTo = async (port: Port, seq: number, ids: string[]) => {
  await within('the rewind', port.submit(hubInputs.rewind(seq)))
  await until(port, 'the assets of the start', () => assetIds(port).join() === ids.join())
}

test.describe('the import of a file, with two pages', () => {
  test('steps 3 to 3d: the drop, the hand edit, and the selection', async ({ context }) => {
    test.setTimeout(432_000)
    const { link, port } = await openImportWorkbench()
    const bytes = ownPng('coin')
    const name = `Coin ${STAMP}`
    const file = `coin-${STAMP}.png`
    const startIds = assetIds(port)
    const seq = await importSeq()
    const applied: RecordedInput[] = []
    port.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
    })
    try {
      const one = await openPage(context)
      const two = await openPage(context)
      expect(two.count).toBe(one.count)
      const before = one.count

      await dropFiles(one.page, [{ name: `${name}.png`, type: 'image/png', bytes }])
      await expect(lines(one.page)).toHaveText([`${name}.pngImported`], WAIT)
      await expect.poll(() => assetCount(one.page), WAIT).toBe(before + 1)
      await expect.poll(() => assetCount(two.page), WAIT).toBe(before + 1)
      const added = assetIds(port).find((id) => !startIds.includes(id))
      expect(added).toBeDefined()
      const id = added ?? ''
      // The page sends `product/add-asset` from its input subsystem.
      expect(applied.filter((input) => input.type === 'product/add-asset').map((input) => input.source)).toEqual([
        expect.stringMatching(/^page/),
      ])
      for (const { page } of [one, two]) {
        await expect(itemOf(page, id).locator('img')).toHaveJSProperty('naturalWidth', 3, WAIT)
      }
      // The import result is in page 1, and page 2 has the asset and its image: page 2 has no line.
      await expect(lines(two.page)).toHaveCount(0, WAIT)
      await expect.poll(() => assetFiles(`coin-${STAMP}`), WAIT).toEqual([file])

      // A hand edit: the file of the asset gets `RING`.
      const edited = until(port, 'H1 in the imported asset', () => hashOfAsset(port, id) === H1)
      saveAssetFile(file, RING)
      await edited
      for (const { page } of [one, two]) {
        await expect(itemOf(page, id).locator('img')).toHaveJSProperty('naturalWidth', 2, WAIT)
      }

      // The selection in the `Sprite` row.
      await one.page.getByRole('button', { name: /^Counter, Color/ }).click(WAIT)
      await one.page.getByRole('combobox', { name: 'image' }).selectOption(id, WAIT)
      const layer = closedText(one.page)
      await expect(layer).toBeVisible(WAIT)
      // The label is the name of the asset: the option and the layer give the same one.
      const optionText =
        (await one.page.getByRole('combobox', { name: 'image' }).locator('option:checked').textContent(WAIT)) ?? ''
      await expect(nameOf(layer)).toHaveText(optionText.split(' · ')[0] ?? '', WAIT)
      await expect(shortOf(layer)).toHaveText(id.slice(0, 10), WAIT)
      await expect(shortOf(layer)).toBeVisible(WAIT)
      for (const { page } of [one, two]) {
        await expect(itemOf(page, id).locator('[data-asset-uses]')).toHaveText('1 use', WAIT)
      }
      await showAllAssets(one.page)
      await expect(itemOf(one.page, startIds[0] ?? '').locator('[data-asset-uses]')).toHaveText('0 uses', WAIT)
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })

  test('steps 4 and 4a: the rewind restores the start asset and removes the file, and a new drop', async ({
    context,
  }) => {
    test.setTimeout(456_000)
    const { link, port } = await openImportWorkbench()
    const bytes = ownPng('coin-rewind')
    const name = `Coin rewind ${STAMP}`
    const file = `coin-rewind-${STAMP}.png`
    const startIds = assetIds(port)
    const start = startIds[0] ?? ''
    const seq = await importSeq()
    try {
      const one = await openPage(context)
      const two = await openPage(context)
      const before = one.count

      // The setup: a drop, and the selection of the imported asset in the `Sprite` row.
      const imported = until(port, 'a new asset', () => assetIds(port).length === startIds.length + 1)
      await dropFiles(one.page, [{ name: `${name}.png`, type: 'image/png', bytes }])
      await imported
      await expect.poll(() => assetCount(two.page), WAIT).toBe(before + 1)
      const id = assetIds(port).find((added) => !startIds.includes(added)) ?? ''
      await expect.poll(() => assetFiles(`coin-rewind-${STAMP}`), WAIT).toEqual([file])
      const selected = deadline(20_000)
      await one.page.getByRole('button', { name: /^Counter, Color/ }).click(selected())
      await one.page.getByRole('combobox', { name: 'image' }).selectOption(id, selected())
      await showAllAssets(one.page)
      await expect(itemOf(one.page, start).locator('[data-asset-uses]')).toHaveText('0 uses', selected())

      // A hand edit of the file of the imported asset: the rewind removes the edited file.
      const editedNew = until(port, 'H1 in the imported asset', () => hashOfAsset(port, id) === H1)
      saveAssetFile(file, RING)
      await editedNew

      // A hand edit of the file of the start asset: the rewind restores the image `RING`.
      const swapped = until(port, 'H2 in the start asset', () => hashOfAsset(port, start) === H2)
      saveAssetFile(assetFileOf(start), RING2)
      await swapped
      for (const { page } of [one, two]) {
        await showAllAssets(page)
        await expect(itemOf(page, start).locator('img')).toHaveJSProperty('naturalWidth', 3, WAIT)
      }

      // The rewind to before the drop: the waits of the pages follow this one event.
      await rewindTo(port, seq, startIds)
      const rewound = deadline(30_000)
      for (const { page } of [one, two]) {
        await expect.poll(() => assetCount(page), rewound()).toBe(before)
        await showAllAssets(page)
        await expect(itemOf(page, start).locator('img')).toHaveJSProperty('naturalWidth', 2, rewound())
        await expect(itemOf(page, start).locator('[data-asset-uses]')).toHaveText('1 use', rewound())
      }
      await expect.poll(() => assetFiles(`coin-rewind-${STAMP}`), WAIT).toEqual([])

      // A new drop of the same file: the waits of the result follow this one event.
      await dropFiles(one.page, [{ name: `${name}.png`, type: 'image/png', bytes }])
      const dropped = deadline(20_000)
      await expect.poll(() => assetCount(one.page), dropped()).toBe(before + 1)
      await expect.poll(() => assetCount(two.page), dropped()).toBe(before + 1)
      await expect.poll(() => assetFiles(`coin-rewind-${STAMP}`), dropped()).toEqual([file])
      await expect(lines(one.page)).toHaveText([`${name}.pngImported`], dropped())
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })

  test('the same bytes dropped on two pages at the same time give two assets and two files', async ({ context }) => {
    test.setTimeout(252_000)
    const { link, port } = await openImportWorkbench()
    const seq = await importSeq()
    const startIds = assetIds(port)
    try {
      const one = await openPage(context)
      const two = await openPage(context)
      const before = one.count
      const file = { name: `Twin ${STAMP}.png`, type: 'image/png', bytes: ownPng('twin') }
      await Promise.all([dropFiles(one.page, [file]), dropFiles(two.page, [file])])
      await expect(lines(one.page)).toHaveText([`${file.name}Imported`], WAIT)
      await expect(lines(two.page)).toHaveText([`${file.name}Imported`], WAIT)
      await expect.poll(() => assetCount(one.page), WAIT).toBe(before + 2)
      await expect.poll(() => assetCount(two.page), WAIT).toBe(before + 2)
      expect(assetIds(port).filter((id) => !startIds.includes(id))).toHaveLength(2)
      const files = [`twin-${STAMP}.png`, `twin-${STAMP}-2.png`]
      await expect.poll(() => assetFiles(`twin-${STAMP}`).sort(), WAIT).toEqual(files.sort())
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })

  test('an import with the model Workbench keeps the component field and adds the asset', async ({ context }) => {
    test.setTimeout(228_000)
    const { link, port } = await openImportWorkbench()
    const seq = await importSeq()
    const startIds = assetIds(port)
    try {
      const { page } = await openPage(context)
      await page.getByRole('combobox', { name: 'Model' }).click(WAIT)
      await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click(WAIT)
      await page
        .getByRole('navigation', { name: 'Entities' })
        .getByRole('button', { name: /^Generator/ })
        .click(WAIT)
      const target = page.getByRole('combobox', { name: 'target' })
      await expect(target).toBeVisible(WAIT)
      const shown = await target.locator('option:checked').textContent()
      const imported = until(port, 'a new asset', () => assetIds(port).length === startIds.length + 1)
      await dropFiles(page, [{ name: `Bench ${STAMP}.png`, type: 'image/png', bytes: ownPng('bench') }])
      await imported
      await expect(page.locator('[data-assets] [role="status"]:not(.sr-only) li')).toHaveText(
        [`Bench ${STAMP}.pngImported`],
        WAIT,
      )
      await expect(target.locator('option:checked')).toHaveText(shown ?? '', WAIT)
      await expect(page.getByText('An import adds an asset to the product.')).toBeVisible(WAIT)
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })

  test('a long label at 240 pixels cuts the label and keeps the short ID', async ({ context }) => {
    test.setTimeout(288_000)
    const { link, port } = await openImportWorkbench()
    const seq = await importSeq()
    const startIds = assetIds(port)
    try {
      const { page } = await openPage(context)
      const imported = until(port, 'a new asset', () => assetIds(port).length === startIds.length + 1)
      await dropFiles(page, [
        {
          name: `portrait-of-the-old-king-of-the-northern-ring-${STAMP}.png`,
          type: 'image/png',
          bytes: ownPng('portrait'),
        },
      ])
      await imported
      const id = assetIds(port).find((added) => !startIds.includes(added)) ?? ''
      await page.getByRole('button', { name: /^Counter, Color/ }).click(WAIT)
      const select = page.getByRole('combobox', { name: 'image' })
      await select.selectOption(id, WAIT)

      // The splitter moves until the select is 240 pixels wide, plus or minus 12.
      const moved = deadline(60_000)
      const separator = page.getByRole('separator', { name: 'Panel width' })
      let width = 0
      for (let move = 0; move < 20; move += 1) {
        width = (await select.boundingBox(moved()))?.width ?? 0
        if (Math.abs(width - 240) <= 12) {
          break
        }
        const handle = await separator.boundingBox(moved())
        const x = (handle?.x ?? 0) + (handle?.width ?? 0) / 2
        const y = (handle?.y ?? 0) + (handle?.height ?? 0) / 2
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 240 - width, y, { steps: 5 })
        await page.mouse.up()
      }
      expect(Math.abs(width - 240)).toBeLessThanOrEqual(12)

      const layer = closedText(page)
      await expect(layer).toBeVisible(WAIT)
      await expect(shortOf(layer)).toHaveText(id.slice(0, 10), WAIT)
      expect(await nameOf(layer).evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true)
      expect(await shortOf(layer).evaluate((e) => e.scrollWidth === e.clientWidth)).toBe(true)
      const box = await select.boundingBox(WAIT)
      const shortBox = await shortOf(layer).boundingBox(WAIT)
      expect(shortBox?.x ?? 0).toBeGreaterThanOrEqual(box?.x ?? 0)
      expect((shortBox?.x ?? 0) + (shortBox?.width ?? 0)).toBeLessThanOrEqual((box?.x ?? 0) + (box?.width ?? 0))

      // Each option keeps its full text, and Escape keeps the focus on the select.
      const texts = await select.locator('option').evaluateAll((options) => options.map((option) => option.textContent))
      expect(texts.length).toBeGreaterThan(0)
      for (const text of texts) {
        expect(text).toMatch(/^\S.* · a_[0-9a-f]{8}$/i)
      }
      await select.focus(WAIT)
      await page.keyboard.press('Escape')
      await expect(select).toBeFocused(WAIT)
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })

  test('a hand edit of state.json changes the closed text with no reload', async ({ context }) => {
    test.setTimeout(204_000)
    const { link, port } = await openImportWorkbench()
    const seq = await importSeq()
    const startIds = assetIds(port)
    const start = spriteImage(port) ?? ''
    try {
      const { page } = await openPage(context)
      const imported = until(port, 'a new asset', () => assetIds(port).length === startIds.length + 1)
      await dropFiles(page, [{ name: `Edit ${STAMP}.png`, type: 'image/png', bytes: ownPng('edit') }])
      await imported
      const id = assetIds(port).find((added) => !startIds.includes(added)) ?? ''
      await page.getByRole('button', { name: /^Counter, Color/ }).click(WAIT)
      await expect(page.getByRole('combobox', { name: 'image' })).toHaveValue(start, WAIT)
      // The file of the model has the new asset before the edit sets the value.
      await expect.poll(() => readFileSync(STATE_FILE, 'utf8').includes(id), WAIT).toBe(true)
      await page.evaluate(() => {
        ;(window as unknown as { kept: boolean }).kept = true
      })
      try {
        const edited = until(port, 'the edited image value', () => spriteImage(port) === id)
        setSpriteImage(id)
        await edited
        const layer = closedText(page)
        await expect(nameOf(layer)).toHaveText(`edit-${STAMP}`, WAIT)
        await expect(shortOf(layer)).toHaveText(id.slice(0, 10), WAIT)
        expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)
      } finally {
        const restored = until(port, 'the start image value', () => spriteImage(port) === start)
        setSpriteImage(start)
        await restored
      }
    } finally {
      try {
        await rewindTo(port, seq, startIds)
      } finally {
        link.close()
      }
    }
  })
})
