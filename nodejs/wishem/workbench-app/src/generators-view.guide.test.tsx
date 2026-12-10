import { IDLE_TASK } from '@thrashplay/wishem-core'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { ComponentType } from 'react'
import { act } from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from './test/render.js'

const PACKAGE_FOLDER = resolve(import.meta.dirname, '..')

interface Props {
  prompt: string | undefined
  batch: number | undefined
  outputs: readonly string[] | undefined
  picked: string | undefined
  wishem: unknown
}

const viewBlock = (topic: string): string => {
  const section = topic.split(/^## /m).find((part) => part.startsWith('The view\n')) ?? ''
  const block = /^```tsx[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/m.exec(section)?.[1]
  if (block === undefined) {
    throw new Error('the section "The view" has no tsx block')
  }
  return block
}

// The agent module cannot load in jsdom (Vite rewrites its `new URL(..., import.meta.url)`), so the test reads the file.
const readTopic = (name: string): Promise<string> =>
  readFile(resolve(import.meta.dirname, '..', '..', 'agent', 'guide', `${name}.md`), 'utf8')

const ok = () => Promise.resolve({ ok: true, seq: 1 })

describe('the view of the topic generators', () => {
  let folder = ''
  let Generator: ComponentType<Props>
  const view = useRender()
  const setField = vi.fn(ok)
  const send = vi.fn(ok)
  const wishem = {
    setField,
    send,
    submit: vi.fn(ok),
    assetComponent: () => undefined,
    bytesUrl: () => undefined,
    task: IDLE_TASK,
    stopTask: vi.fn(ok),
    taskOf: () => undefined,
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(PACKAGE_FOLDER, '.guide-view-'))
    const file = join(folder, 'Generator.tsx')
    await writeFile(file, viewBlock(await readTopic('generators')))
    Generator = ((await import(/* @vite-ignore */ file)) as { default: ComponentType<Props> }).default
  }, 20_000)

  afterAll(async () => {
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
    }
  })

  beforeEach(() => {
    setField.mockClear()
    send.mockClear()
  })

  const draw = (batch: number | undefined = 4) => {
    view.draw(
      <Generator prompt='a small red fox' batch={batch} outputs={['a', 'b']} picked={undefined} wishem={wishem} />,
    )
  }
  const control = (label: string) => {
    const name = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === label)
    return name === undefined ? undefined : (
        view.container.querySelector<HTMLInputElement>(`input[id="${name.htmlFor}"]`)
      )
  }
  const blurWith = (value: string) => {
    const input = control('Batch size')
    if (input === null || input === undefined) {
      throw new Error('no Batch size')
    }
    act(() => {
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
      input.blur()
    })
  }

  it('draws the panel, the two labelled fields, the button, the badge, and the count', () => {
    draw()
    expect(view.container.querySelector('h2')?.textContent).toBe('Generator')
    expect(control('Prompt')?.value).toBe('a small red fox')
    expect(control('Batch size')?.value).toBe('4')
    expect(control('Batch size')?.type).toBe('number')
    expect(view.container.textContent).toContain('Generate')
    expect(view.container.textContent).toContain('Idle')
    expect(view.container.textContent).toContain('2 candidates')
  })

  it('sets the batch size on a blur with a new number', () => {
    draw()
    blurWith('1')
    expect(setField.mock.calls).toEqual([['batch', 1]])
  })

  it('sets the prompt on Enter', () => {
    draw()
    const input = control('Prompt')
    if (input === null || input === undefined) {
      throw new Error('no Prompt')
    }
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'a big blue fox')
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(setField.mock.calls).toEqual([['prompt', 'a big blue fox']])
  })

  it('does not set the batch size for no number or the same number', () => {
    draw()
    blurWith('')
    blurWith('4')
    expect(setField).not.toHaveBeenCalled()
  })

  it('sends generate on a click of Generate', () => {
    draw()
    const button = Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === 'Generate')
    act(() => {
      button?.click()
    })
    expect(send.mock.calls).toEqual([['generate']])
  })
})
