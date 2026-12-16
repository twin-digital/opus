import { act } from 'react'
import { vi } from 'vitest'

/**
 * A local storage in memory: jsdom has none here.
 */
export const stubStorage = () => {
  const items = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, text: string) => {
      items.set(key, text)
    },
  })
}

/**
 * The elements of the page of the image tabs, in the container that `get` gives.
 */
export const imagePage = (get: () => HTMLElement) => {
  const tabs = () =>
    Array.from(get().querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Workbench"] [role="tab"]'))
  const tab = (name: string) => tabs().find((candidate) => candidate.textContent === name)
  const panel = () => get().querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])') as HTMLElement
  const button = (name: string, within: () => Element = get) =>
    Array.from(within().querySelectorAll<HTMLButtonElement>('button')).find(
      (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
    )
  const click = async (element: Element | null | undefined) => {
    await act(async () => {
      ;(element as HTMLElement).click()
      await Promise.resolve()
    })
  }
  const asset = (id: string) => get().querySelector<HTMLElement>(`[data-asset-option="${id}"]`)
  return {
    tabs,
    tabNames: () => tabs().map((candidate) => candidate.textContent),
    tab,
    selectedTab: () => tabs().find((candidate) => candidate.getAttribute('aria-selected') === 'true')?.textContent,
    panel,
    button,
    click,
    asset,
    rows: () => Array.from(panel().querySelectorAll<HTMLElement>('[role="option"]')),
    selectedRow: () => panel().querySelector('[role="option"][aria-selected="true"]')?.textContent,
    /**
     * Selects the asset in `Game` and presses `Edit image`.
     */
    edit: async (id: string) => {
      await click(tab('Game'))
      await click(asset(id))
      await click(button('Edit image', panel))
    },
  }
}
