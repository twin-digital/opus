import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { hubInputs, webSocketChannel, type RecordedInput } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const productFolder = join(import.meta.dirname, '..', '.e2e-product')
const statePath = join(productFolder, 'state.json')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')

const LINK_TYPE = 'ct_3a7b9c1d-2e4f-4a6b-8c0d-1e2f3a4b5c6d'
const TARGET_FIELD = 'fld_5d6e7f8a-9b0c-4d1e-8f2a-3b4c5d6e7f8a'
const LINK_ENTITY = 'e_7c1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a'
const LINK_COMPONENT = 'c_7c1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4b'
const linkDefinitionPath = join(productFolder, 'definitions', `${LINK_TYPE}.json`)

const theme = ['light', 'dark'] as const

const stateWithCount = (count: number) =>
  JSON.stringify({
    entities: [
      {
        id: SAMPLE_ENTITY,
        enabled: true,
        components: [
          { id: COUNTER_COMPONENT, type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: count } },
          { id: COLOR_COMPONENT, type: COLOR_TYPE, enabled: true, fields: { [COLOR_FIELD]: '#1d4ed8' } },
        ],
      },
    ],
  })

/**
 * The count in the `state.json` of the product folder.
 */
const countInFile = async (): Promise<unknown> => {
  const state = JSON.parse(await readLive(statePath)) as {
    entities: { components: { type: string; fields: Record<string, unknown> }[] }[]
  }
  return state.entities[0]?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]
}

/**
 * Opens a link whose input port records each input that the hub applies.
 */
const watchLink = async () => {
  const link = await openTestLink(await webSocketChannel(new WebSocket(e2eLink('product'))), [
    { id: 'e2e-watch', kind: 'input' },
  ])
  const port = link.ports['e2e-watch']
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  return { link, port, applied }
}

const clearCount = (page: Page) => page.getByRole('button', { name: 'Clear count', exact: true })

const countField = (page: Page) => page.getByRole('group', { name: 'Counter' }).getByRole('textbox', { name: 'count' })

const selectSample = async (page: Page) => {
  await page.getByRole('button', { name: /^Counter, Color/ }).click()
  await expect(countField(page)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await writeFile(statePath, await readFile(originalPath, 'utf8'))
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Entities' })).toBeVisible()
  // Waits until the hub holds the first count.
  await expect.poll(countInFile).toBe(0)
})

test('the list shows the sample entity, and the inspector shows its fields', async ({ page }) => {
  await expect(page.getByText('Select an entity or an asset to change it.')).toBeVisible()
  await expect(page.getByText('Nothing to show yet.')).toHaveCount(0)
  const item = page.getByRole('button', { name: /^Counter, Color/ })
  await expect(item).toContainText(SAMPLE_ENTITY.slice(0, 10))
  await item.click()
  await expect(item).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('group', { name: 'Color' }).getByRole('textbox', { name: 'color' })).toHaveValue(
    '#1d4ed8',
  )
  await expect(countField(page)).toHaveValue('0')
  await expect(page.getByText(SAMPLE_ENTITY)).toBeVisible()
})

test('the assets section is below the list, 288 pixels wide, and shows the zero state', async ({ page }) => {
  const assets = page.getByRole('region', { name: 'Assets', exact: true })
  await expect(assets).toHaveText('Add image▾AssetsNo assets yet.')
  const list = await page.getByRole('navigation', { name: 'Entities' }).boundingBox()
  const box = await assets.boundingBox()
  expect((await page.getByRole('navigation', { name: 'Entities' }).locator('..').boundingBox())?.width).toBe(288)
  expect(box?.width).toBe(list?.width)
  expect(box?.x).toBe(list?.x)
  expect(box?.y ?? 0).toBeGreaterThanOrEqual((list?.y ?? 0) + (list?.height ?? 0))
})

test('a commit of the count shows in the page, in state.json, and in the record with the source of the page', async ({
  page,
}) => {
  const { link, applied } = await watchLink()
  try {
    await selectSample(page)
    await countField(page).fill('7')
    await countField(page).press('Enter')
    await expect(countField(page)).toHaveValue('7')
    await expect(page.getByText('Saving')).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect.poll(countInFile).toBe(7)
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/set-field')).toBe(true)
    const input = applied.find((recorded) => recorded.type === 'product/set-field')
    expect(input?.source).toMatch(/^page-[0-9a-f]{16}-input$/)
  } finally {
    link.close()
  }
})

test('a hand edit of state.json shows with no reload', async ({ page }) => {
  await selectSample(page)
  await page.evaluate(() => {
    ;(window as unknown as { kept: boolean }).kept = true
  })
  await writeFile(statePath, stateWithCount(5))
  await expect(countField(page)).toHaveValue('5')
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)
})

test('a rewind through a client of the link restores the value and the file', async ({ page }) => {
  const { link, port, applied } = await watchLink()
  try {
    await selectSample(page)
    await countField(page).fill('7')
    await countField(page).press('Enter')
    await expect.poll(countInFile).toBe(7)
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/set-field')).toBe(true)
    const change = applied.find((recorded) => recorded.type === 'product/set-field')
    const result = await within('the result of the rewind', port.submit(hubInputs.rewind((change?.seq ?? 1) - 1)))
    expect(result.ok).toBe(true)
    await expect(countField(page)).toHaveValue('0')
    await expect.poll(countInFile).toBe(0)
  } finally {
    link.close()
  }
})

test('a press of Clear count clears the value in the page, in state.json, and in the record', async ({ page }) => {
  const { link, applied } = await watchLink()
  try {
    await selectSample(page)
    await clearCount(page).click()
    await expect(countField(page)).toHaveValue('')
    await expect(page.getByText('no value')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect.poll(countInFile).toBeUndefined()
    await expect.poll(() => applied.filter((recorded) => recorded.type === 'product/clear-field').length).toBe(1)
    const input = applied.find((recorded) => recorded.type === 'product/clear-field')
    expect(input?.source).toMatch(/^page-[0-9a-f]{16}-input$/)
    await expect(clearCount(page)).toHaveAttribute('aria-disabled', 'true')
    await expect(clearCount(page)).toBeFocused()
    await clearCount(page).click({ force: true })
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await page.waitForTimeout(500)
    expect(applied.filter((recorded) => recorded.type === 'product/clear-field')).toHaveLength(1)
  } finally {
    link.close()
  }
})

test('a rewind through a client of the link restores a cleared value and the file', async ({ page }) => {
  const { link, port, applied } = await watchLink()
  try {
    await selectSample(page)
    await clearCount(page).click()
    await expect.poll(countInFile).toBeUndefined()
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/clear-field')).toBe(true)
    const change = applied.find((recorded) => recorded.type === 'product/clear-field')
    const result = await within('the result of the rewind', port.submit(hubInputs.rewind((change?.seq ?? 1) - 1)))
    expect(result.ok).toBe(true)
    await expect(countField(page)).toHaveValue('0')
    await expect(page.getByText('no value')).toHaveCount(0)
    await expect.poll(countInFile).toBe(0)
  } finally {
    link.close()
  }
})

test('a reference blocks the removal of its entity until Clear target removes the reference', async ({ page }) => {
  const { link, port } = await watchLink()
  try {
    await writeFile(
      linkDefinitionPath,
      JSON.stringify({
        id: LINK_TYPE,
        label: 'Link',
        fields: [{ id: TARGET_FIELD, label: 'target', type: 'reference' }],
      }),
    )
    const state = JSON.parse(await readLive(statePath)) as { entities: unknown[] }
    state.entities.push({
      id: LINK_ENTITY,
      enabled: true,
      components: [{ id: LINK_COMPONENT, type: LINK_TYPE, enabled: true, fields: { [TARGET_FIELD]: SAMPLE_ENTITY } }],
    })
    await writeFile(statePath, JSON.stringify(state))
    await page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /^Link/ }).click()
    await expect(page.getByRole('combobox', { name: 'target' })).toBeVisible()
    const removal = { type: 'product/remove-entity', payload: { entity: SAMPLE_ENTITY } }
    const refused = await port.submit(removal)
    expect(refused.ok).toBe(false)
    await page.getByRole('button', { name: 'Clear target', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'target' })).toContainText('No value')
    await expect(page.getByRole('button', { name: 'Clear target', exact: true })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    const accepted = await port.submit(removal)
    expect(accepted.ok).toBe(true)
    await expect(page.getByRole('button', { name: /^Counter, Color/ })).toHaveCount(0)
  } finally {
    link.close()
    await writeFile(statePath, await readFile(originalPath, 'utf8'))
    await rm(linkDefinitionPath, { force: true })
  }
})

test('text that is not a number gives an alert and sends no input', async ({ page }) => {
  const { link, applied } = await watchLink()
  try {
    await selectSample(page)
    await countField(page).fill('ten')
    await countField(page).press('Enter')
    await expect(page.getByRole('alert')).toContainText('Type a number.')
    await expect(countField(page)).toHaveValue('ten')
    await countField(page).blur()
    await expect(countField(page)).toHaveValue('0')
    await expect(page.getByRole('alert')).toHaveText('"ten" is not saved. Type a number.')
    // Waits so that a wrong input has time to arrive.
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await page.waitForTimeout(500)
    expect(applied.filter((recorded) => recorded.type === 'product/set-field')).toEqual([])
    expect(await countInFile()).toBe(0)
  } finally {
    link.close()
  }
})

/**
 * The flags of the components in the `state.json` of the product folder, in order.
 */
const flagsInFile = async (): Promise<boolean[]> => {
  const state = JSON.parse(await readLive(statePath)) as {
    entities: { enabled: boolean; components: { enabled: boolean }[] }[]
  }
  return state.entities[0]?.components.map((component) => component.enabled) ?? []
}

/**
 * Gives a promise its own time limit, below the test timeout.
 */
const within = async <T>(name: string, promise: Promise<T>, ms = 15_000) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout of ${ms} ms while waiting for: ${name}`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

const colorBox = (page: Page) => page.getByRole('checkbox', { name: `Color ${COLOR_COMPONENT.slice(0, 10)} enabled` })

test('a check box sets the flag enabled in the page, in state.json, and in the record with the source of the page', async ({
  page,
}) => {
  const { link, applied } = await watchLink()
  try {
    await selectSample(page)
    await expect(colorBox(page)).toBeChecked()
    await colorBox(page).click()
    await expect(colorBox(page)).not.toBeChecked()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect.poll(flagsInFile).toEqual([true, false])
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/set-component-enabled')).toBe(true)
    const input = applied.find((recorded) => recorded.type === 'product/set-component-enabled')
    expect(input?.source).toMatch(/^page-[0-9a-f]{16}-input$/)
    expect(input?.payload).toEqual({ component: COLOR_COMPONENT, enabled: false })

    await page.getByRole('checkbox', { name: 'Entity enabled' }).click()
    await expect(page.getByRole('button', { name: /^Counter, Color/ })).toContainText('Disabled')
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/set-entity-enabled')).toBe(true)
  } finally {
    link.close()
  }
})

test('a hand edit of the flag shows with no reload', async ({ page }) => {
  await selectSample(page)
  await page.evaluate(() => {
    ;(window as unknown as { kept: boolean }).kept = true
  })
  const counterBox = page.getByRole('checkbox', { name: `Counter ${COUNTER_COMPONENT.slice(0, 10)} enabled` })
  await expect(counterBox).toBeChecked()
  const state = JSON.parse(await readLive(statePath)) as { entities: { components: { enabled: boolean }[] }[] }
  state.entities[0].components[0].enabled = false
  await writeFile(statePath, JSON.stringify(state))
  await expect(counterBox).not.toBeChecked()
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)
})

test('a rewind of the workbench is an undo of a change of a flag', async ({ page }) => {
  const { link, port, applied } = await watchLink()
  try {
    await selectSample(page)
    await colorBox(page).click()
    await expect.poll(flagsInFile).toEqual([true, false])
    await expect.poll(() => applied.some((recorded) => recorded.type === 'product/set-component-enabled')).toBe(true)
    const change = applied.find((recorded) => recorded.type === 'product/set-component-enabled')
    const result = await within('the result of the rewind', port.submit(hubInputs.rewind((change?.seq ?? 1) - 1)))
    expect(result.ok).toBe(true)
    await expect(colorBox(page)).toBeChecked()
    await expect.poll(flagsInFile).toEqual([true, true])
  } finally {
    link.close()
  }
})

test('the select Model shows Game above the list, in a viewport 1280 and 390 pixels wide', async ({ page }) => {
  const model = page.getByRole('combobox', { name: 'Model' })
  await expect(model).toHaveText('Game')
  const list = page.getByRole('navigation', { name: 'Entities' })
  expect((await model.boundingBox())?.y ?? 0).toBeLessThan((await list.boundingBox())?.y ?? 0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect((await model.boundingBox())?.y ?? 0).toBeLessThan((await list.boundingBox())?.y ?? 0)
  expect((await model.boundingBox())?.width ?? 0).toBeGreaterThan(300)
})

test('after a reload, the select Model shows Game and the panel shows no callout', async ({ page }) => {
  const model = page.getByRole('combobox', { name: 'Model' })
  const callout = page.getByText('These are the entities of the workbench itself.')
  await model.click()
  await page.getByRole('option', { name: 'Workbench (tools)', exact: true }).click()
  await expect(callout).toBeVisible()
  await page.reload()
  await expect(model).toHaveText('Game')
  await expect(callout).toHaveCount(0)
})

test('at 1280 by 720 the region Wishes is at most 360 pixels high and the product panel is in view', async ({
  page,
}) => {
  const dock = page.getByRole('complementary', { name: 'Wishes' })
  await expect(dock).toBeVisible()
  expect((await dock.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(360)
  await expect(page.getByRole('navigation', { name: 'Entities' })).toBeInViewport()
  await expect(page.getByRole('combobox', { name: 'Model' })).toBeInViewport()
  const group = dock.getByRole('group', { name: 'Wish' })
  await expect(group).toBeInViewport({ ratio: 1 })
  await expect(group).toHaveCSS('--min-lines', '2')
})

test('at 320 pixels wide the dock shows the full prompt box with one line and no clipped control', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const dock = page.getByRole('complementary', { name: 'Wishes' })
  await expect(dock).toBeVisible()
  const group = dock.getByRole('group', { name: 'Wish' })
  await expect(group).toHaveCSS('--min-lines', '1')
  const dockBox = await dock.boundingBox()
  expect(dockBox?.height ?? Infinity).toBeLessThanOrEqual(0.5 * 640)
  for (const control of [
    group,
    group.getByRole('textbox', { name: 'Wish' }),
    group.getByRole('button', { name: 'Make a wish' }),
    dock.getByRole('button', { name: 'Undo last wish' }),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 })
    const box = await control.boundingBox()
    expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320)
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('a viewport 390 pixels wide has no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await selectSample(page)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

for (const colorScheme of theme) {
  test(`the page with the sample entity selected in ${colorScheme} mode: screenshot`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await selectSample(page)
    await page.evaluate(async () => document.fonts.ready)
    // The pointer stays over the item and would show its hover state.
    await page.mouse.move(0, 0)
    await expect(page).toHaveScreenshot(`product-${colorScheme}.png`)
  })

  test(`the page with the sample entity selected in ${colorScheme} mode: accessibility`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await selectSample(page)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  })
}
