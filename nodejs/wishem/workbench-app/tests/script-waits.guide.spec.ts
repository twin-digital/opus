import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
  colorOf,
  COLOR_SIDECAR_PATH,
  countOf,
  ORIGINAL_COLOR_SIDECAR,
  parts,
  RELOAD,
  reset,
  WAIT,
} from './reload-support.js'
import { writeOnce } from './write-script.js'

// Step 3 of "The test guide" of the change 1567-script-waits-for-missing-field.
test.use({ actionTimeout: 3_000, navigationTimeout: 4_000 })

const MISSING_FIELD = 'fld_22222222-2222-4222-8222-222222222222'
const TEXT = `The script Color waits for the field ${MISSING_FIELD} of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.`

test.beforeEach(async () => {
  await reset()
})

test.afterEach(async () => {
  await reset()
})

// Limits in seconds: goto 4, 2 reloads of 10, 9 other waits and reads of 3, beforeEach 8: 59.
test('step 3: a script that waits for a field shows on its entity and component until the field comes back', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const original = await readFile(ORIGINAL_COLOR_SIDECAR, 'utf8')
  const sidecar = JSON.parse(original) as { props: Record<string, string> }
  const withPhase = JSON.stringify({ ...sidecar, props: { ...sidecar.props, phase: MISSING_FIELD } }, null, 2)
  try {
    await page.goto('/')
    const { stage, status, control, line } = parts(page)
    const item = page.getByRole('navigation', { name: 'Entities' }).getByRole('button', { name: /Counter, Color/ })
    const inspector = page.getByRole('region', { name: 'Counter, Color' })
    const group = inspector.getByRole('group').filter({ hasText: /^Color/ })
    await control('Run').click()
    await expect.poll(() => countOf(stage), WAIT).toBeGreaterThanOrEqual(3)

    await writeOnce(COLOR_SIDECAR_PATH, withPhase)
    await expect(item).toHaveAccessibleName(/Script waits/, RELOAD)
    await item.click()
    await expect(group).toContainText(`Script waits${TEXT}`, WAIT)

    const color = await colorOf(page)
    const count = await countOf(stage)
    const colors = new Set([color])
    // The time runs, no fault holds the construct, and the script writes no color.
    await expect
      .poll(async () => {
        colors.add(await colorOf(page))
        return {
          grown: (await countOf(stage)) >= count + 3,
          faults: await line.count(),
          status: await status.textContent(),
        }
      }, WAIT)
      .toEqual({ grown: true, faults: 0, status: 'Running' })
    expect([...colors]).toEqual([color])

    await writeOnce(COLOR_SIDECAR_PATH, original)
    await expect(item).not.toHaveAccessibleName(/Script waits/, RELOAD)
    await expect(inspector.getByText('Script waits', { exact: true })).toHaveCount(0, WAIT)
    await expect.poll(() => colorOf(page), WAIT).not.toBe(color)
  } finally {
    await writeOnce(COLOR_SIDECAR_PATH, original)
  }
})
