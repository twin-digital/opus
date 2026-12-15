import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isEqual } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { hubInputs, webSocketChannel, type Input, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import {
  COLOR_FIELD,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'
import { readLive } from './read-live.js'

const productFolder = join(import.meta.dirname, '..', '.e2e-run-product')
const statePath = join(productFolder, 'state.json')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const LINK = e2eLink('run')
const LINK_TYPE = 'ct_0b7e4c1a-3d52-4f86-9a1c-5e8d2f6b7a30'
const LINK_FIELD = 'fld_9c3d5e7f-1a2b-4c4d-8e6f-0a1b2c3d4e5f'
const NEW_ENTITY = /^e_[0-9a-f-]{36}$/
const NEW_COMPONENT = /^c_[0-9a-f-]{36}$/

/**
 * The limit of each wait (6 seconds, 3 times the expected time of under 1 second), and of the start of a run
 * (10 seconds, 5 times the expected 2 seconds). The test has 120 waits in sequence at most (720 seconds).
 * Its limit is 900 seconds (the sum plus 25 percent).
 */
const WAIT = { timeout: 6_000 }
const WAIT_MS = 6_000
const RUN_WAIT = { timeout: 10_000 }
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
test.setTimeout(900_000)

interface StateFile {
  entities: {
    id: string
    components: { id: string; type: string; fields: Record<string, unknown> }[]
  }[]
}

const poll = async (name: string, check: () => boolean) => {
  await expect.poll(check, { message: name, timeout: WAIT_MS, intervals: [25] }).toBe(true)
}

/**
 * Gives a promise its own time limit, below the test timeout.
 */
const within = async <T>(name: string, promise: Promise<T>) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout of ${String(WAIT_MS)} ms while waiting for: ${name}`))
    }, WAIT_MS)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * A link client of the workbench, with an input port.
 */
const workbenchLink = async () => {
  const link = await within(
    'the link to the workbench',
    openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'duplicate-guide', kind: 'input' }]),
  )
  const port: Port = link.ports['duplicate-guide']
  const submit = (input: Input) => within(`the result of the input ${input.type}`, port.submit(input))
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  return { link, port, entry, submit }
}

const readText = async () => readLive(statePath)
const readState = async () => JSON.parse(await readText()) as StateFile

/**
 * Stops `play` and writes the original `state.json` again.
 */
const reset = async () => {
  const { link, port, entry, submit } = await workbenchLink()
  try {
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await submit(constructInputs.stop('play'))
      await poll('the construct play is stopped', () => entry()?.status === 'stopped')
    }
    const original = await readFile(originalPath, 'utf8')
    await writeFile(statePath, original)
    // The host reads the file by a watcher: wait until the hub holds the original entities.
    const { entities } = JSON.parse(original) as StateFile
    await poll('the product store of the hub holds the original entities', () =>
      isEqual((port.read().product as { entities: unknown } | undefined)?.entities, entities),
    )
  } finally {
    link.close()
  }
}

const parts = (page: Page) => {
  const area = page.getByRole('complementary', { name: 'Run' })
  return {
    stage: area.getByRole('region', { name: 'Stage' }),
    status: area.getByRole('status', { name: 'Run state' }),
    control: (name: string) =>
      area.getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true }),
  }
}

/**
 * The numbers of the lines `Count <n>` of the stage, in the order of the lines.
 */
const counts = async (stage: Locator) =>
  [...((await stage.textContent()) ?? '').matchAll(/Count:? (\d+)/g)].map((match) => Number(match[1]))

const list = (page: Page) => page.getByRole('navigation', { name: 'Entities' })
const rows = (page: Page) => list(page).locator('[data-entity-row]')
const createEntity = (page: Page) => page.getByRole('button', { name: 'Create entity', exact: true })
const typeSelect = (page: Page) => page.getByRole('combobox', { name: 'Component type' })
const addComponent = (page: Page) => page.getByRole('button', { name: 'Add component', exact: true })
const groups = (page: Page) => page.getByRole('group', { name: /^(Counter|Color|Link) c_/ })
const countField = (page: Page) =>
  page.getByRole('group', { name: /^Counter c_/ }).getByRole('textbox', { name: 'count' })
const colorField = (page: Page) =>
  page.getByRole('group', { name: /^Color c_/ }).getByRole('textbox', { name: 'color' })
const menuItem = (page: Page, name: string) => page.getByRole('menuitem', { name: new RegExp(`^${name}`) })
const cancel = (page: Page) => page.getByRole('button', { name: 'Cancel' })
const confirmRemove = (page: Page) => page.getByRole('button', { name: 'Remove', exact: true })
const impact = (page: Page) => page.getByText(/^It loses \d+ values?\.$/)

/**
 * Waits for the selection (`aria-current`) of a row, then for its focus.
 */
const selectedAndFocused = async (page: Page, index: number) => {
  await expect(rows(page).nth(index)).toHaveAttribute('aria-current', 'true', WAIT)
  await expect(rows(page).nth(index)).toBeFocused(WAIT)
}

/**
 * Opens the select `Component type` with the keyboard and selects an option.
 */
const selectType = async (page: Page, label: string) => {
  await typeSelect(page).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('option', { name: label, exact: true }).click()
  await expect(typeSelect(page)).toHaveText(label, WAIT)
}

/**
 * Selects and focuses the row with a click, and waits for the selection and the focus.
 */
const clickRow = async (page: Page, index: number) => {
  await rows(page).nth(index).click()
  await selectedAndFocused(page, index)
}

test.beforeEach(async () => {
  await reset()
})

test('steps 1 to 8: duplicate, the menu, the keys, a run, and a rewind', async ({ page }) => {
  const { stage, status, control } = parts(page)
  const { link, port, entry, submit } = await workbenchLink()
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  const removals = () => applied.filter((input) => input.type === 'product/remove-entity').length
  const original = await readFile(originalPath, 'utf8')
  const originalEntity = (JSON.parse(original) as StateFile).entities[0]
  try {
    // Step 1: the menu of the row, and Escape.
    await page.goto('/')
    await expect(rows(page)).toHaveCount(1, WAIT)
    await expect(rows(page).first()).toContainText('Counter, Color', WAIT)
    await rows(page).first().click({ button: 'right' })
    await expect(page.getByRole('menu', { name: /^Actions of Counter, Color / })).toBeVisible(WAIT)
    await expect(page.getByRole('menuitem')).toHaveCount(3, WAIT)
    await expect(menuItem(page, 'Duplicate')).toBeVisible(WAIT)
    await expect(menuItem(page, 'Remove')).toBeVisible(WAIT)
    await expect(menuItem(page, 'Add component')).toBeVisible(WAIT)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0, WAIT)
    await selectedAndFocused(page, 0)
    const stateBefore = await readText()

    // Step 2: Duplicate in the menu.
    await rows(page).first().click({ button: 'right' })
    await menuItem(page, 'Duplicate').click()
    await expect(rows(page)).toHaveCount(2, WAIT)
    await expect(rows(page).nth(1)).toContainText('Counter, Color', WAIT)
    await selectedAndFocused(page, 1)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(2)
    const add = applied.find((input) => input.type === 'product/add-entity')
    expect(add).toBeDefined()
    const before = (add?.seq ?? 1) - 1
    const copy = (await readState()).entities[1]
    expect(copy.id).toMatch(NEW_ENTITY)
    expect(copy.id).not.toBe(SAMPLE_ENTITY)
    expect(copy.components.map((component) => component.type)).toEqual(originalEntity.components.map((c) => c.type))
    expect(copy.components.map((component) => component.fields)).toEqual(
      originalEntity.components.map((component) => component.fields),
    )
    for (const [index, component] of copy.components.entries()) {
      expect(component.id).toMatch(NEW_COMPONENT)
      expect(component.id).not.toBe(originalEntity.components[index].id)
    }
    expect((await readState()).entities[0]).toEqual(originalEntity)
    expect(stateBefore).toBe(original)

    // Step 3: a change of the copy leaves the original.
    await countField(page).fill('7')
    await countField(page).press('Enter')
    await expect.poll(async () => (await readState()).entities[1].components[0].fields[COUNT_FIELD], WAIT).toBe(7)
    expect((await readState()).entities[0].components[0].fields[COUNT_FIELD]).toBe(0)

    // Step 4: a link inside the entity names the Counter of the copy.
    expect(
      await submit({
        type: 'product/add-component-type',
        payload: {
          componentType: { id: LINK_TYPE, label: 'Link', fields: [{ id: LINK_FIELD, label: 'to', type: 'component' }] },
        },
      }),
    ).toMatchObject({ ok: true })
    await rows(page).first().click({ button: 'right' })
    await menuItem(page, 'Add component').click()
    await expect(rows(page).first()).toHaveAttribute('aria-current', 'true', WAIT)
    await expect(typeSelect(page)).toBeFocused(WAIT)
    await selectType(page, 'Link')
    await addComponent(page).click()
    await expect(groups(page)).toHaveCount(3, WAIT)
    await page.getByRole('combobox', { name: 'to' }).selectOption(COUNTER_COMPONENT)
    await expect(page.getByRole('combobox', { name: 'to' })).toHaveValue(COUNTER_COMPONENT, WAIT)
    await expect
      .poll(async () => (await readState()).entities[0].components[2]?.fields[LINK_FIELD], WAIT)
      .toBe(COUNTER_COMPONENT)
    await rows(page).first().click({ button: 'right' })
    await menuItem(page, 'Duplicate').click()
    await expect(rows(page)).toHaveCount(3, WAIT)
    await selectedAndFocused(page, 1)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(3)
    const linked = (await readState()).entities[1]
    expect(linked.components[2].type).toBe(LINK_TYPE)
    expect(linked.components[2].fields[LINK_FIELD]).toBe(linked.components[0].id)
    expect(linked.components[0].id).not.toBe(COUNTER_COMPONENT)
    expect((await readState()).entities[0].components[2].fields[LINK_FIELD]).toBe(COUNTER_COMPONENT)

    // Step 5: the arrow keys, Home, End, Ctrl+D, and Delete.
    await clickRow(page, 0)
    await page.keyboard.press('ArrowDown')
    await selectedAndFocused(page, 1)
    await page.keyboard.press('ArrowUp')
    await selectedAndFocused(page, 0)
    await page.keyboard.press('End')
    await selectedAndFocused(page, 2)
    await page.keyboard.press('Home')
    await selectedAndFocused(page, 0)
    await page.keyboard.press('Control+d')
    await expect(rows(page)).toHaveCount(4, WAIT)
    await selectedAndFocused(page, 1)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(4)
    // The copy holds values: Delete opens the check, and Escape returns the focus to the row.
    await page.keyboard.press('Delete')
    await expect(impact(page)).toBeVisible(WAIT)
    await expect(cancel(page)).toBeFocused(WAIT)
    await page.keyboard.press('Escape')
    await expect(cancel(page)).toHaveCount(0, WAIT)
    await selectedAndFocused(page, 1)
    await page.keyboard.press('Delete')
    await expect(cancel(page)).toBeFocused(WAIT)
    await confirmRemove(page).click()
    await expect(rows(page)).toHaveCount(3, WAIT)
    await selectedAndFocused(page, 1)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(3)
    // An entity with no component loses no value: Delete removes it with no check.
    await createEntity(page).click()
    await expect(rows(page)).toHaveCount(4, WAIT)
    await expect(rows(page).nth(3)).toContainText('No components', WAIT)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(4)
    await clickRow(page, 3)
    const removed = removals()
    await page.keyboard.press('Delete')
    await expect(rows(page)).toHaveCount(3, WAIT)
    await expect(cancel(page)).toHaveCount(0, WAIT)
    await selectedAndFocused(page, 2)
    await expect.poll(() => removals(), WAIT).toBe(removed + 1)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(3)

    // Step 6: Delete in a string field of the inspector removes one character and no entity.
    await clickRow(page, 0)
    await expect(colorField(page)).toBeVisible(WAIT)
    const color = await colorField(page).inputValue()
    const removedBefore = removals()
    await colorField(page).focus()
    await page.keyboard.press('Home')
    await page.keyboard.press('Delete')
    await expect(colorField(page)).toHaveValue(color.slice(1), WAIT)
    await expect(colorField(page)).toBeFocused(WAIT)
    await expect(rows(page)).toHaveCount(3, WAIT)
    expect(removals()).toBe(removedBefore)
    await colorField(page).fill(color)
    await colorField(page).press('Enter')
    await expect.poll(async () => (await readState()).entities[0].components[1].fields[COLOR_FIELD], WAIT).toBe(color)
    expect((await readState()).entities).toHaveLength(3)

    // Step 7: a duplicate during a run.
    const views = (await readState()).entities.filter((entity) =>
      entity.components.some((component) => component.type === COUNTER_TYPE),
    ).length
    await control('Run').click()
    await expect(status).toHaveText('Running', RUN_WAIT)
    await expect.poll(async () => (await counts(stage)).length, RUN_WAIT).toBe(views)
    await clickRow(page, 0)
    await page.keyboard.press('Control+d')
    await expect(rows(page)).toHaveCount(4, WAIT)
    await selectedAndFocused(page, 1)
    await expect.poll(async () => (await counts(stage)).length, WAIT).toBe(views + 1)
    await expect(status).toHaveText('Running', WAIT)
    expect(entry()?.status).toBe('running')
    await control('Stop').click()
    await expect(status).toHaveText('Stopped', WAIT)

    // Step 8: a rewind of one input restores the list and keeps the count 5 of the original.
    const n = (await readState()).entities.length
    expect(n).toBe(4)
    await clickRow(page, 0)
    await countField(page).fill('5')
    await countField(page).press('Enter')
    await expect.poll(async () => (await readState()).entities[0].components[0].fields[COUNT_FIELD], WAIT).toBe(5)
    await clickRow(page, 0)
    const appliedBefore = applied.length
    await page.keyboard.press('Control+d')
    await expect(rows(page)).toHaveCount(n + 1, WAIT)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(n + 1)
    const last = applied.slice(appliedBefore).find((input) => input.type === 'product/add-entity')
    expect(last).toBeDefined()
    const copyId = (await readState()).entities[1].id
    expect(await submit(hubInputs.rewind((last?.seq ?? 1) - 1))).toMatchObject({ ok: true })
    await expect(rows(page)).toHaveCount(n, WAIT)
    await expect.poll(async () => (await readState()).entities.some((entity) => entity.id === copyId), WAIT).toBe(false)
    expect((await readState()).entities[0].components[0].fields[COUNT_FIELD]).toBe(5)
    await clickRow(page, 0)
    await expect(countField(page)).toHaveValue('5', WAIT)
    // Delete on the last entity of the list returns the focus to `Create entity`.
    for (let left = n; left > 0; left -= 1) {
      await clickRow(page, 0)
      await page.keyboard.press('Delete')
      await expect(cancel(page)).toBeFocused(WAIT)
      await confirmRemove(page).click()
      await expect(rows(page)).toHaveCount(left - 1, WAIT)
      if (left > 1) {
        await selectedAndFocused(page, 0)
      }
    }
    await expect(page.getByText('No entities yet.')).toBeVisible(WAIT)
    await expect(createEntity(page)).toBeFocused(WAIT)
    await expect.poll(async () => (await readState()).entities, WAIT).toEqual([])
  } finally {
    try {
      const first = applied.find((input) => input.type === 'product/add-entity')
      if (first !== undefined) {
        await submit(hubInputs.rewind(first.seq - 1))
      }
      if (entry() !== undefined && entry()?.status !== 'stopped') {
        await submit(constructInputs.stop('play'))
        await poll('the construct play is stopped', () => entry()?.status === 'stopped')
      }
    } finally {
      link.close()
      await writeFile(statePath, original)
    }
  }
})
