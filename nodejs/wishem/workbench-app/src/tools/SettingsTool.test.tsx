import { afterEach, describe, expect, it, vi } from 'vitest'
import { FAKE_FILE, SHORT_VALUE_PROBLEM, stubSecrets } from '../test/fake-secrets.js'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, pageDump, press, pressKey, typeInto } from '../test/secrets-dom.js'
import { SettingsTool } from './SettingsTool.js'

describe('SettingsTool', () => {
  const view = useRender()
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  const text = () => view.container.textContent
  const open = async (initial: Record<string, string> = { 'fake-image': 'fake-key-5f2c', alpha: 'fake-key-9b03' }) => {
    const fake = stubSecrets(initial)
    view.draw(<SettingsTool folded={false} onFold={() => undefined} />)
    await flush()
    return fake
  }

  it('passes folded and onFold to the panel', async () => {
    const onFold = vi.fn()
    stubSecrets({ alpha: 'fake-key-9b03' })
    view.draw(<SettingsTool folded onFold={onFold} />)
    await flush()
    press(view.container, 'Open Settings')
    expect(onFold).toHaveBeenCalledWith(false)
  })

  it('shows Reading the secret store before the first answer', () => {
    const fake = stubSecrets()
    fake.hold = true
    view.draw(<SettingsTool folded={false} onFold={() => undefined} />)
    expect(text()).toContain('Reading the secret store')
    expect(view.container.querySelectorAll('li')).toHaveLength(0)
    fake.release()
  })

  it('shows the file and a row for each name in sorted order', async () => {
    await open()
    expect(text()).toContain(FAKE_FILE)
    expect(
      Array.from(view.container.querySelectorAll('li')).map(
        (li) => li.firstElementChild?.firstElementChild?.textContent,
      ),
    ).toEqual(['alpha', 'fake-image'])
  })

  it('shows the empty text', async () => {
    await open({})
    expect(text()).toContain('No secrets yet.')
  })

  it('shows the error of the store as a callout', async () => {
    const fake = stubSecrets()
    fake.storeError = 'The secret store /x is not correct: the text is not valid JSON.'
    view.draw(<SettingsTool folded={false} onFold={() => undefined} />)
    await flush()
    expect(text()).toContain('The secret store /x is not correct: the text is not valid JSON.')
  })

  it('replaces a key, closes the form, shows the line, focuses Replace, and holds no value', async () => {
    const fake = await open()
    press(view.container, 'Replace fake-image')
    const field = inputOf(view.container, 'New value of fake-image') as HTMLInputElement
    expect(document.activeElement).toBe(field)
    typeInto(field, 'fake-key-7a91')
    press(view.container, 'Save key of fake-image')
    await flush()
    expect(fake.values.get('fake-image')).toBe('fake-key-7a91')
    expect(inputOf(view.container, 'New value of fake-image')).toBeUndefined()
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe('The key of fake-image is saved.')
    expect(document.activeElement).toBe(buttonOf(view.container, 'Replace fake-image'))
    expect(pageDump(view.container)).not.toContain('fake-key')
  })

  it('sends the text as typed, with no trim', async () => {
    const fake = await open()
    press(view.container, 'Replace fake-image')
    typeInto(inputOf(view.container, 'New value of fake-image') as HTMLInputElement, 'fake-key-5f2c ')
    pressKey(inputOf(view.container, 'New value of fake-image') as HTMLInputElement, 'Enter')
    await flush()
    expect(fake.values.get('fake-image')).toBe('fake-key-5f2c ')
  })

  it('shows a refusal under the field and keeps the text', async () => {
    const fake = await open()
    press(view.container, 'Replace fake-image')
    typeInto(inputOf(view.container, 'New value of fake-image') as HTMLInputElement, 'abc')
    press(view.container, 'Save key of fake-image')
    await flush()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe(SHORT_VALUE_PROBLEM)
    expect(inputOf(view.container, 'New value of fake-image')?.value).toBe('abc')
    expect(fake.values.get('fake-image')).toBe('fake-key-5f2c')
  })

  it('closes the form on Cancel and on Escape and clears the text', async () => {
    await open()
    press(view.container, 'Replace fake-image')
    typeInto(inputOf(view.container, 'New value of fake-image') as HTMLInputElement, 'fake-key-5f2c')
    press(view.container, 'Cancel')
    expect(inputOf(view.container, 'New value of fake-image')).toBeUndefined()
    press(view.container, 'Replace fake-image')
    expect(inputOf(view.container, 'New value of fake-image')?.value).toBe('')
    pressKey(inputOf(view.container, 'New value of fake-image') as HTMLInputElement, 'Escape')
    expect(inputOf(view.container, 'New value of fake-image')).toBeUndefined()
  })

  it('asks before a remove, moves the focus to Cancel, and removes', async () => {
    const fake = await open()
    press(view.container, 'Remove fake-image')
    expect(text()).toContain('Remove the secret fake-image?')
    expect(document.activeElement).toBe(buttonOf(view.container, 'Cancel'))
    expect(fake.values.has('fake-image')).toBe(true)
    press(view.container, 'Remove the secret fake-image')
    await flush()
    expect(fake.values.has('fake-image')).toBe(false)
    expect(Array.from(view.container.querySelectorAll('li'))).toHaveLength(1)
    expect(document.activeElement).toBe(view.container.querySelector('h3'))
  })

  it('closes the check on Cancel and gives the focus back to Remove', async () => {
    await open()
    press(view.container, 'Remove fake-image')
    press(view.container, 'Cancel')
    expect(text()).not.toContain('Remove the secret')
    expect(document.activeElement).toBe(buttonOf(view.container, 'Remove fake-image'))
  })

  it('closes the check on Escape', async () => {
    await open()
    press(view.container, 'Remove fake-image')
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(text()).not.toContain('Remove the secret')
  })

  it('shows a refusal of a remove with role alert', async () => {
    const fake = await open()
    press(view.container, 'Remove fake-image')
    fake.values.delete('fake-image')
    press(view.container, 'Remove the secret fake-image')
    await flush()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe(
      'The secret store has no secret "fake-image".',
    )
  })

  it('reads the names again on the focus event', async () => {
    const fake = await open({})
    fake.values.set('retro-diffusion', 'fake-key-9b03')
    window.dispatchEvent(new Event('focus'))
    await flush()
    expect(text()).toContain('retro-diffusion')
  })

  it('shows an error callout of the store as plain text with markup', async () => {
    const fake = stubSecrets()
    fake.storeError = '<img src=x onerror="window.injected=1">'
    view.draw(<SettingsTool folded={false} onFold={() => undefined} />)
    await flush()
    expect(view.container.querySelector('img')).toBeNull()
    expect(text()).toContain('<img src=x onerror="window.injected=1">')
  })
})
