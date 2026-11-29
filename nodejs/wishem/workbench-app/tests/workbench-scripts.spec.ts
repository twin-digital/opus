import { expect, test } from '@playwright/test'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'

test('the page loads from the workbench that runs the scripts of the base workbench', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Wishem' })).toBeVisible()
})

test('the link of the workbench with scripts has the part update and no part time', async () => {
  const link = await openLink(await webSocketChannel(new WebSocket('ws://127.0.0.1:4189/link')), [
    { id: 'e2e-read', kind: 'output' },
  ])
  try {
    const parts = Object.keys(link.ports['e2e-read'].read())

    expect(parts).toContain('update')
    expect(parts).toContain('store')
    expect(parts).not.toContain('time')
  } finally {
    link.close()
  }
})
