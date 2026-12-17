// Runs the steps 1, 2, and 4 to 7 of the test guide of the change 926-write-through-reference.
// 11 waits (6 s), 17 actions (1 s), and the page load (5 s) are 88 seconds or less. The timeout is 100 seconds.
import { expect, test } from '@playwright/test'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  ACTION,
  C_GENERATOR,
  C_POSTER_SPRITE,
  H1,
  H2,
  NOW,
  appliedOf,
  commitPrompt,
  connect,
  imageIn,
  imageInFile,
  promptBox,
  promptInFile,
  reasonLines,
  restore,
  selectModel,
  settled,
  shownOption,
  targetSelect,
  type LinkClient,
} from './refs-support.js'

test.use({ actionTimeout: ACTION, navigationTimeout: 5_000 })

const SPRITE_OPTION = 'Portrait · c_8e9f0a1b in Portrait, Painter · e_7f8a9b0c'
const MISSING = `no component has the ID ${C_POSTER_SPRITE}`
const TARGET_LINE = `The reference is not valid: ${MISSING}. Select a different component.`
const REFUSED_LINE = `The script Generator cannot write through the reference "target" of the component ${C_GENERATOR}: ${MISSING}.`

let client: LinkClient | undefined

test.afterEach(async () => {
  if (client !== undefined) {
    try {
      await restore(client)
    } finally {
      client.close()
      client = undefined
    }
  }
})

test('does the steps 1, 2, and 4 to 7: a write through a reference, its undo, and a refusal', async ({ page }) => {
  test.setTimeout(100_000)
  const link = (client = await connect())

  // Step 1: the row target shows the Portrait, and the row prompt shows no value.
  await page.goto('/')
  await selectModel(page, 'Workbench (tools)')
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Generator/ })
    .click()
  await settled(async () => {
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
    expect(await reasonLines(page)).toEqual([])
    await expect(promptBox(page)).toHaveValue('', NOW)
  })

  // Step 2: a commit of a writes H1 into the product.
  await commitPrompt(page, 'a')
  await settled(async () => {
    const written = appliedOf(link, 'store/set-field')
    expect(written).toHaveLength(1)
    expect(written[0].update?.writes).toMatchObject([{ store: 'product', script: 'Generator', type: 'set-field' }])
    expect(imageIn(link.product())).toBe(H1)
    expect(await imageInFile()).toBe(H1)
    expect(await promptInFile()).toBe('a')
  })

  // Step 2, the panel of the product: the row image of the Portrait group shows H1.
  await selectModel(page, 'Game')
  await page.getByRole('button', { name: /^Portrait, Painter/ }).click()
  await settled(async () => {
    await expect(page.getByRole('textbox', { name: 'image' })).toHaveValue(H1, NOW)
  })
  await selectModel(page, 'Workbench (tools)')
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Generator/ })
    .click()

  // The write of b gives the value that step 4 undoes.
  await commitPrompt(page, 'b')
  await settled(async () => {
    expect(appliedOf(link, 'store/set-field')).toHaveLength(2)
    expect(imageIn(link.product())).toBe(H2)
    expect(await imageInFile()).toBe(H2)
    expect(await promptInFile()).toBe('b')
  })
  const second = appliedOf(link, 'store/set-field')[1].input.seq

  // Step 4: the rewind before the write of b restores H1, which differs from H2.
  let rewound: unknown
  void link.port.submit(hubInputs.rewind(second - 1)).then((result) => (rewound = result))
  await settled(async () => {
    expect(rewound).toMatchObject({ ok: true })
    await expect(promptBox(page)).toHaveValue('a', NOW)
    expect(imageIn(link.product())).toBe(H1)
    expect(await imageInFile()).toBe(H1)
    expect(await promptInFile()).toBe('a')
  })

  // Step 5: the removal of the target shows the reason on the row target.
  let removed: { ok: boolean; seq?: number } | undefined
  void link.port
    .submit({ type: 'product/remove-component', payload: { component: C_POSTER_SPRITE } })
    .then((result) => (removed = result as { ok: boolean; seq?: number }))
  await settled(async () => {
    expect(removed?.ok).toBe(true)
    expect(await shownOption(page)).toBe('c_8e9f0a1b (not valid)')
    expect(await reasonLines(page)).toEqual([TARGET_LINE])
  })

  // Step 6: the commit of c is refused, and the file keeps a.
  await commitPrompt(page, 'c')
  await settled(async () => {
    await expect(page.getByRole('alert').filter({ hasText: REFUSED_LINE })).toHaveText(
      `The value is not saved. ${REFUSED_LINE}`,
      NOW,
    )
    expect(await reasonLines(page)).toEqual([TARGET_LINE])
    expect(await promptInFile()).toBe('a')
    expect(link.store().entities.length).toBeGreaterThan(0)
  })

  // Step 7: the rewind before the removal repairs the target.
  let repaired: unknown
  void link.port.submit(hubInputs.rewind((removed?.seq ?? 1) - 1)).then((result) => (repaired = result))
  await settled(async () => {
    expect(repaired).toMatchObject({ ok: true })
    expect(await shownOption(page)).toBe(SPRITE_OPTION)
    expect(await reasonLines(page)).not.toContain(TARGET_LINE)
    expect(await imageInFile()).toBe(H1)
  })
  await commitPrompt(page, 'b')
  await settled(async () => {
    expect(await reasonLines(page)).toEqual([])
    expect(await imageInFile()).toBe(H2)
    expect(await promptInFile()).toBe('b')
  })
})
