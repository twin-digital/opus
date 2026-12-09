import { expect, test, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { hubInputs, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { FETCH_MS, WAIT_MS, until, within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// Steps 1 and 4 of "The test guide" of the change 1015: the page shows the view that a wish wrote, and after a rewind to the
// position before the wish it shows the first text of the view. The server `--write-tools` sends the calls of
// `fixtures/write-tools/write.json` after its start. The rewind also undoes the run of the product, so the test runs it again.
// The expected time of a wait is less than 1 second. Each wait has its own limit of WAIT_MS (10 seconds) or FETCH_MS (5 seconds).
// The test has 3 waits of the link and the route (25 seconds) and 8 waits of the page (80 seconds), so the limit of the test is 150 seconds.
// The panel Run needs the link to the hub, and the wait for it has the limit READY_MS (40 seconds, expected under 2 seconds), so the limit of the test is 190 seconds.
test.setTimeout(190_000)
const READY_MS = 40_000

const BASE = e2eUrl('write-tools')
const LINK = e2eLink('write-tools')
const STAGE = 'section[aria-label="Stage"]'

const control = (page: Page, name: string) =>
  page
    .getByRole('complementary', { name: 'Run' })
    .getByRole('toolbar', { name: 'Product controls' })
    .getByRole('button', { name, exact: true })

const status = (page: Page) =>
  page.getByRole('complementary', { name: 'Run' }).getByRole('status', { name: 'Run state' })

/**
 * Presses Run, and then Pause.
 */
const runAndPause = async (page: Page) => {
  await control(page, 'Run').click({ timeout: WAIT_MS })
  await expect(status(page)).toHaveText('Running', { timeout: WAIT_MS })
  await control(page, 'Pause').click({ timeout: WAIT_MS })
  await expect(status(page)).toHaveText('Paused', { timeout: WAIT_MS })
}

/**
 * A link to the workbench with an input port.
 */
const openWorkbench = async () => {
  const socket = new WebSocket(LINK)
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }]))
  try {
    const link = await within('open of the workbench', opening)
    const port: Port = link.ports.guide
    return {
      port,
      close: () => {
        link.close()
        socket.close()
      },
    }
  } catch (error) {
    socket.close()
    void opening.then(
      (late) => {
        late.close()
      },
      () => undefined,
    )
    throw error
  }
}

test('steps 1 and 4: the page shows Total after the writes, and the first text after a rewind', async ({ page }) => {
  const { s1 } = (await (
    await within('the seq of call 1', fetch(`${BASE}/__write-tools-seqs`, { signal: AbortSignal.timeout(FETCH_MS) }))
  ).json()) as { s1: number }
  // `P` is the position before call 1.
  const P = s1 - 1
  const { port, close } = await openWorkbench()
  const stage = page.locator(STAGE)
  try {
    // Step 1: the view `Count` of the wish.
    await page.goto('/', { timeout: WAIT_MS })
    await expect(control(page, 'Run')).toBeVisible({ timeout: READY_MS })
    await runAndPause(page)
    await expect(stage).toContainText(/Total \d/, { timeout: WAIT_MS })

    // Step 4: a rewind to `P`. The page shows the first text with no edit of a person.
    expect(await within('the rewind', port.submit(hubInputs.rewind(P)), WAIT_MS)).toMatchObject({ ok: true })
    await expect(status(page)).toHaveText('Stopped', { timeout: WAIT_MS })
    await runAndPause(page)
    await expect(stage).toContainText(/Count \d/, { timeout: WAIT_MS })
    await expect(stage).not.toContainText('Total', { timeout: WAIT_MS })

    // The run ends: the server keeps no running construct.
    const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
    await within('the stop of play', port.submit(constructInputs.stop('play')), WAIT_MS)
    await until(port, 'play stopped', () => entry()?.status === 'stopped', WAIT_MS)
  } finally {
    close()
  }
})
