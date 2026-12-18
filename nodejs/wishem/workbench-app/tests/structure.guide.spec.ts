import { expect, test, type Locator, type Page } from '@playwright/test'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { readLive } from './read-live.js'
import { join } from 'node:path'
import { isEqual } from '@thrashplay/wishem-core'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { hubInputs, webSocketChannel, type Input, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { COUNTER_COMPONENT, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { e2eLink } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

const productFolder = join(import.meta.dirname, '..', '.e2e-run-product')
const statePath = join(productFolder, 'state.json')
const definitionsPath = join(productFolder, 'definitions')
const originalPath = join(import.meta.dirname, '..', '..', 'sample-product', 'model', 'state.json')
const LINK = e2eLink('run')
const COUNTER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const LINK_TYPE = 'ct_0b7e4c1a-3d52-4f86-9a1c-5e8d2f6b7a30'
const LINK_FIELD = 'fld_9c3d5e7f-1a2b-4c4d-8e6f-0a1b2c3d4e5f'
const NEW_ENTITY = /^e_[0-9a-f-]{36}$/
const NEW_COMPONENT = /^c_[0-9a-f-]{36}$/

/**
 * The limit of each wait (6 seconds). The expected time of a wait is under 1 second.
 * The test has 100 waits in sequence at most (600 seconds). Its limit is 720 seconds (the sum plus 20 percent).
 */
const WAIT = { timeout: 6_000 }
const WAIT_MS = 6_000
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
test.setTimeout(720_000)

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
    openTestLink(await webSocketChannel(new WebSocket(LINK)), [{ id: 'structure-guide', kind: 'input' }]),
  )
  const port: Port = link.ports['structure-guide']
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
  const stage = area.getByRole('region', { name: 'Stage' })
  return {
    stage,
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
const items = (page: Page) => list(page).locator('li button')
const createEntity = (page: Page) => page.getByRole('button', { name: 'Create entity', exact: true })
const typeSelect = (page: Page) => page.getByRole('combobox', { name: 'Component type' })
const addComponent = (page: Page) => page.getByRole('button', { name: 'Add component', exact: true })
const groups = (page: Page) => page.getByRole('group', { name: /^(Counter|Color|Link) c_/ })
const removeComponent = (page: Page, label: string) =>
  page.getByRole('button', { name: new RegExp(`^Remove the component ${label} c_`) })
const check = (page: Page) => page.getByRole('region').filter({ has: page.getByRole('button', { name: 'Cancel' }) })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

/**
 * Opens the select `Component type` with the keyboard and selects an option. The select gets the focus again in a
 * frame after it shows the option. A key before then goes to the menu that closes.
 */
const selectType = async (page: Page, label: string) => {
  await typeSelect(page).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('option', { name: label, exact: true }).click()
  await expect(typeSelect(page)).toHaveText(label, WAIT)
  await expect(typeSelect(page)).toBeFocused(WAIT)
}

const definitionFiles = async () => readdir(definitionsPath)

test.beforeEach(async () => {
  await reset()
})

test('steps 1 to 8: create an entity, add and remove a component and an entity, and a rewind', async ({ page }) => {
  const { stage, status, control } = parts(page)
  const { link, port, entry, submit } = await workbenchLink()
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  const original = await readFile(originalPath, 'utf8')
  try {
    // Step 1: Create entity.
    await page.goto('/')
    await expect(items(page)).toHaveCount(1, WAIT)
    await expect(items(page).first()).toHaveText(/^Counter, Color/, WAIT)
    await page.getByRole('combobox', { name: 'Model' }).focus()
    await page.keyboard.press('Tab')
    await expect(createEntity(page)).toBeFocused(WAIT)
    await page.keyboard.press('Enter')
    await expect(items(page)).toHaveCount(2, WAIT)
    await expect(items(page).nth(1)).toHaveText(/^No components/, WAIT)
    await expect(items(page).nth(1)).toHaveAttribute('aria-current', 'true', WAIT)
    await expect(heading(page, 'No components')).toBeVisible(WAIT)
    await expect(typeSelect(page)).toBeFocused(WAIT)
    await expect.poll(async () => (await readState()).entities.length, WAIT).toBe(2)
    const created = (await readState()).entities[1]
    expect(created.id).toMatch(NEW_ENTITY)
    expect(created).toMatchObject({ components: [] })
    const add = applied.find((input) => input.type === 'product/add-entity')
    expect(add).toBeDefined()
    const before = (add?.seq ?? 1) - 1

    // Step 2: Add component.
    await selectType(page, 'Counter')
    await page.keyboard.press('Tab')
    await expect(addComponent(page)).toBeFocused(WAIT)
    await page.keyboard.press('Enter')
    await expect(groups(page)).toHaveCount(1, WAIT)
    await expect(groups(page).first()).toContainText('no value', WAIT)
    await expect(heading(page, 'Counter')).toBeVisible(WAIT)
    await expect(addComponent(page)).toBeFocused(WAIT)
    await expect.poll(async () => (await readState()).entities[1].components.length, WAIT).toBe(1)
    const component = (await readState()).entities[1].components[0]
    expect(component.id).toMatch(NEW_COMPONENT)
    expect(component).toMatchObject({ type: COUNTER_TYPE, fields: {} })

    // Step 3: Run, and change the count of the new component.
    await control('Run').click()
    await expect(status).toHaveText('Running', WAIT)
    await expect.poll(async () => (await counts(stage)).length, WAIT).toBe(1)
    const countField = groups(page).first().getByRole('textbox', { name: 'count' })
    await countField.fill('5')
    await countField.press('Enter')
    await expect.poll(async () => (await counts(stage)).length, WAIT).toBe(2)
    await expect.poll(async () => (await counts(stage))[1] ?? 0, WAIT).toBeGreaterThanOrEqual(5)
    const second = (await counts(stage))[1]
    await expect.poll(async () => (await counts(stage))[1] ?? 0, WAIT).toBeGreaterThanOrEqual(second + 3)
    await expect
      .poll(async () => (await readState()).entities[1].components[0].fields, WAIT)
      .toEqual({ [Object.keys(component.fields).at(0) ?? 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705']: 5 })

    // Step 4: the check opens, and Escape closes it.
    const stateBefore = await readText()
    const remove = removeComponent(page, 'Counter')
    await remove.click()
    await expect(page.getByText(/^Remove the component Counter · c_[0-9a-f]{8}\?$/)).toBeVisible(WAIT)
    await expect(page.getByText('It loses 1 value.')).toBeVisible(WAIT)
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused(WAIT)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0, WAIT)
    await expect(remove).toBeFocused(WAIT)
    expect(await readText()).toBe(stateBefore)

    // Step 5: Remove in the check.
    await remove.click()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(groups(page)).toHaveCount(0, WAIT)
    await expect(heading(page, 'No components')).toBeVisible(WAIT)
    await expect(typeSelect(page)).toBeFocused(WAIT)
    await expect.poll(async () => (await counts(stage)).length, WAIT).toBe(1)
    await expect.poll(async () => (await readState()).entities[1].components, WAIT).toEqual([])

    // Step 6: a field that names the entity blocks its removal.
    expect(
      await submit({
        type: 'product/add-component-type',
        payload: {
          componentType: { id: LINK_TYPE, label: 'Link', fields: [{ id: LINK_FIELD, label: 'to', type: 'reference' }] },
        },
      }),
    ).toMatchObject({ ok: true })
    await selectType(page, 'Link')
    await addComponent(page).click()
    await expect(groups(page)).toHaveCount(1, WAIT)
    await page.getByRole('combobox', { name: 'to' }).selectOption(SAMPLE_ENTITY)
    await expect(page.getByRole('combobox', { name: 'to' })).toHaveValue(SAMPLE_ENTITY, WAIT)
    await items(page).first().click()
    await page.getByRole('button', { name: /^Remove entity Counter, Color/ }).click()
    await expect(page.getByText('It loses 2 values.')).toBeVisible(WAIT)
    await expect(page.getByText('These fields name the entity. Clear each one first:')).toBeVisible(WAIT)
    const holder = page.getByRole('button', { name: /^to of Link · e_[0-9a-f]{8}$/ })
    await expect(holder).toBeVisible(WAIT)
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible(WAIT)
    await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0, WAIT)
    await holder.click()
    await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0, WAIT)
    await expect(heading(page, 'Link')).toBeVisible(WAIT)
    await page.getByRole('button', { name: 'Clear to', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Clear to', exact: true })).toBeDisabled(WAIT)
    await expect(groups(page).first()).toContainText('No value', WAIT)

    // Step 7: Remove the entity with a check, then the entity with no check.
    await items(page).first().click()
    await page.getByRole('button', { name: /^Remove entity Counter, Color/ }).click()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(items(page)).toHaveCount(1, WAIT)
    await expect(items(page).first()).toHaveText(/^Link/, WAIT)
    await expect(list(page)).toBeFocused(WAIT)
    await expect.poll(async () => (await counts(stage)).length, WAIT).toBe(0)
    await items(page).first().click()
    await page.getByRole('button', { name: /^Remove entity Link/ }).click()
    await expect(page.getByText('No entities yet.')).toBeVisible(WAIT)
    await expect(createEntity(page)).toBeVisible(WAIT)
    await expect.poll(async () => (await readState()).entities, WAIT).toEqual([])

    // Step 8: Stop, and a rewind to the number before step 1.
    await control('Stop').click()
    await expect(status).toHaveText('Stopped', WAIT)
    expect(await submit(hubInputs.rewind(before))).toMatchObject({ ok: true })
    await expect(items(page)).toHaveCount(1, WAIT)
    await expect(items(page).first()).toHaveText(/^Counter, Color/, WAIT)
    await items(page).first().click()
    await expect(page.getByRole('group', { name: /^Counter/ }).getByRole('textbox', { name: 'count' })).toHaveValue(
      '0',
      WAIT,
    )
    await expect(page.getByRole('group', { name: /^Color/ }).getByRole('textbox')).toHaveValue('#1d4ed8', WAIT)
    await expect.poll(async () => readText(), WAIT).toBe(original)
    await expect.poll(async () => (await definitionFiles()).some((name) => name.includes(LINK_TYPE)), WAIT).toBe(false)
    expect((await readState()).entities[0].components.map((entry) => entry.id)).toContain(COUNTER_COMPONENT)
  } finally {
    try {
      if (applied.length > 0) {
        const first = applied.find((input) => input.type === 'product/add-entity')
        if (first !== undefined) {
          await submit(hubInputs.rewind(first.seq - 1))
        }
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

test('steps 3, 4, and 6 of the name: rename with F2, a double click and Escape, and a clear', async ({ page }) => {
  const { link, port, submit } = await workbenchLink()
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  const original = await readFile(originalPath, 'utf8')
  const nameBox = page.getByRole('textbox', { name: /^Name of / })
  const namesOf = async () =>
    (await readState()).entities.flatMap((entity) =>
      entity.components.flatMap((component) => Object.values(component.fields)),
    )
  try {
    // Make an entity with one `Counter` component.
    await page.goto('/')
    await expect(items(page)).toHaveCount(1, WAIT)
    await createEntity(page).click()
    await expect(items(page)).toHaveCount(2, WAIT)
    await selectType(page, 'Counter')
    await addComponent(page).click()
    await expect(items(page).nth(1)).toHaveText(/^Counter/, WAIT)
    const row = items(page).nth(1)

    // Step 3: F2, a name, and Enter.
    await row.focus()
    await expect(row).toBeFocused(WAIT)
    await page.keyboard.press('F2')
    await expect(nameBox).toBeFocused(WAIT)
    await expect(nameBox).toHaveValue('', WAIT)
    await page.keyboard.type('Gold coin')
    await page.keyboard.press('Enter')
    await expect(nameBox).toHaveCount(0, WAIT)
    await expect(items(page).nth(1)).toHaveText(/^Gold coin/, WAIT)
    await expect(items(page).nth(1)).toBeFocused(WAIT)
    await expect.poll(namesOf, WAIT).toContain('Gold coin')
    const namedState = await readText()
    await expect
      .poll(async () => (await definitionFiles()).length, WAIT)
      .toBe((await readdir(join(originalPath, '..', 'definitions'))).length + 1)

    // Step 4: a double click, a text, and Escape.
    await items(page).nth(1).dblclick()
    await expect(nameBox).toBeFocused(WAIT)
    await expect(nameBox).toHaveValue('Gold coin', WAIT)
    await page.keyboard.type('Silver coin')
    await page.keyboard.press('Escape')
    await expect(nameBox).toHaveCount(0, WAIT)
    await expect(items(page).nth(1)).toHaveText(/^Gold coin/, WAIT)
    await expect(items(page).nth(1)).toBeFocused(WAIT)
    expect(await readText()).toBe(namedState)

    // Step 6: clear the text. The `Name` component stays and keeps its type label.
    await page.keyboard.press('F2')
    await expect(nameBox).toBeFocused(WAIT)
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Delete')
    await page.keyboard.press('Enter')
    await expect(nameBox).toHaveCount(0, WAIT)
    await expect(items(page).nth(1)).toHaveText(/^Counter, Name/, WAIT)
    await expect(items(page).nth(1)).toBeFocused(WAIT)
    await expect.poll(namesOf, WAIT).not.toContain('Gold coin')
  } finally {
    try {
      const first = applied.find((input) => input.type === 'product/add-entity')
      if (first !== undefined) {
        await submit(hubInputs.rewind(first.seq - 1))
      }
    } finally {
      link.close()
      await writeFile(statePath, original)
    }
  }
})
