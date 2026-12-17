// Runs the commit of `a` and the steps 3 and 4 of the test guide of the change 926-write-through-reference.
// 8 waits (6 s), 8 actions (1 s), and the page load (5 s) are 61 seconds or less. The timeout is 100 seconds.
import { expect, test } from '@playwright/test'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  ACTION,
  H1,
  NOW,
  appliedOf,
  commitPrompt,
  connect,
  imageIn,
  promptBox,
  restore,
  runArea,
  selectModel,
  settled,
  type LinkClient,
} from './refs-support.js'

test.use({ actionTimeout: ACTION, navigationTimeout: 5_000 })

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

test('does the commit of a and the step 3: the stage shows the image that a write gave', async ({ page }) => {
  test.setTimeout(100_000)
  const link = (client = await connect())
  const { stage, control } = runArea(page)

  await page.goto('/')
  await selectModel(page, 'Workbench (tools)')
  await page
    .getByRole('navigation', { name: 'Entities' })
    .getByRole('button', { name: /^Generator/ })
    .click()
  await settled(async () => {
    await expect(promptBox(page)).toHaveValue('', NOW)
  })

  // The commit of a: the part `update` of its input holds the write into the product.
  await commitPrompt(page, 'a')
  await settled(() => {
    const written = appliedOf(link, 'store/set-field')
    expect(written).toHaveLength(1)
    expect(written[0].update?.writes).toMatchObject([{ store: 'product', script: 'Generator', type: 'set-field' }])
    expect(imageIn(link.product())).toBe(H1)
  })

  // Step 3: Run shows the image of a, and the commit of b shows the image of b on the stage.
  await control('Run').click()
  await settled(async () => {
    await expect(stage).toContainText('image sha256-a3239354', NOW)
  })
  await commitPrompt(page, 'b')
  await settled(async () => {
    await expect(stage).toContainText('image sha256-cfe82242', NOW)
    await expect(stage).not.toContainText('image sha256-a3239354', NOW)
  })

  // Step 4: the rewind before the write of b restores H1, and the stage of the running product shows it.
  const second = appliedOf(link, 'store/set-field')[1].input.seq
  expect(typeof second).toBe('number')
  let rewound: unknown
  void link.port.submit(hubInputs.rewind(second - 1)).then((result) => (rewound = result))
  await settled(async () => {
    expect(rewound).toMatchObject({ ok: true })
    await expect(stage).toContainText('image sha256-a3239354', NOW)
    await expect(stage).not.toContainText('image sha256-cfe82242', NOW)
  })
})
