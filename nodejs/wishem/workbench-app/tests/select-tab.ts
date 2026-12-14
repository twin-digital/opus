import { expect, type Page } from '@playwright/test'

// A tab shows after the load of the page and of its views (expected under 3 s).
const TAB_MS = 10_000

/**
 * Selects a tab of the tab list `Workbench`: a click on the tab, or on its item of the menu `More`.
 * `timeout` is the limit of the whole call.
 */
export const selectTab = async (page: Page, name: string, timeout = TAB_MS) => {
  const list = page.getByRole('tablist', { name: 'Workbench' })
  const tab = list.getByRole('tab', { name, exact: true })
  const more = list.locator('xpath=..').getByRole('button', { name: 'More', exact: true })
  const end = Date.now() + timeout
  const left = () => Math.max(1, end - Date.now())
  await expect(tab.or(more).first()).toBeVisible({ timeout: left() })
  if (await tab.isVisible()) {
    await tab.click({ timeout: left() })
  } else {
    await more.click({ timeout: left() })
    await page.getByRole('menuitem', { name, exact: true }).click({ timeout: left() })
  }
  await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: left() })
}

/**
 * The name of the selected tab of the tab list `Workbench`.
 */
export const selectedTab = async (page: Page, timeout = TAB_MS) =>
  (
    await page.getByRole('tablist', { name: 'Workbench' }).getByRole('tab', { selected: true }).innerText({ timeout })
  ).trim()
