import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportShownError, watchShownErrors } from './shown-errors.js'

describe('watchShownErrors', () => {
  let root: HTMLElement
  let stop: () => void
  let post: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>
  let warn: ReturnType<typeof vi.fn<(message: string) => void>>

  beforeEach(() => {
    root = document.createElement('div')
    document.body.append(root)
    post = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    warn = vi.fn<(message: string) => void>()
    stop = watchShownErrors({ root, post, warn })
  })

  afterEach(() => {
    stop()
    root.remove()
  })

  const show = (html: string) => {
    const holder = document.createElement('div')
    holder.innerHTML = html
    root.append(holder)
    return holder.firstElementChild as HTMLElement
  }
  /**
   * Waits for the observer. A marker element that the observer reports ends the wait, because the batches go in order.
   */
  const settle = async () => {
    const before = post.mock.calls.length
    const marker = show('<p role="alert">marker</p>')
    await vi.waitFor(() => {
      expect(post.mock.calls.length).toBeGreaterThan(before)
    })
    marker.remove()
    post.mockClear()
  }

  it('posts one line for a match inside another match', async () => {
    show('<div role="alert"><div data-shown-error>Script error X</div></div>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Script error X')
    })
    const count = post.mock.calls.length
    await settle()
    expect(count).toBe(1)
  })

  it('posts the text of an alert that shows, one time', async () => {
    show('<p role="alert">The wish failed.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('The wish failed.')
    })
    await settle()
    expect(post).not.toHaveBeenCalled()
  })

  it('posts the text of an element with data-shown-error', async () => {
    show('<p data-shown-error="">The name is not correct.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('The name is not correct.')
    })
  })

  it('posts an alert that was in the root before the start', async () => {
    stop()
    post.mockClear()
    show('<p role="alert">Already here.</p>')
    stop = watchShownErrors({ root, post, warn })
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Already here.')
    })
  })

  it('posts nothing for a second render with the same text', async () => {
    const element = show('<p role="alert">The wish failed.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1)
    })
    element.textContent = 'The wish failed.'
    element.replaceChildren(document.createTextNode('The wish failed.'))
    await settle()
    expect(post).not.toHaveBeenCalled()
  })

  it('posts again for a changed text', async () => {
    const element = show('<p role="alert">First.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('First.')
    })
    element.textContent = 'Second.'
    await vi.waitFor(() => {
      expect(post).toHaveBeenLastCalledWith('Second.')
    })
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('posts a changed text of a text node of an element that shows', async () => {
    const element = show('<p role="alert">First.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1)
    })
    ;(element.firstChild as Text).data = 'Changed.'
    await vi.waitFor(() => {
      expect(post).toHaveBeenLastCalledWith('Changed.')
    })
  })

  it('posts the text of an element that gets the role later', async () => {
    const element = show('<p>Late.</p>')
    await settle()
    expect(post).not.toHaveBeenCalled()
    element.setAttribute('role', 'alert')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Late.')
    })
  })

  it('posts the text of an element that gets data-shown-error later', async () => {
    const element = show('<p>Marked.</p>')
    element.setAttribute('data-shown-error', '')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Marked.')
    })
  })

  it('posts nothing for an empty text, or a text of white space', async () => {
    show('<p role="alert"></p>')
    show('<p role="alert">  \n </p>')
    await settle()
    expect(post).not.toHaveBeenCalled()
  })

  it('posts the text that an empty element gets later', async () => {
    const element = show('<p role="alert"></p>')
    await settle()
    element.textContent = 'Now it shows.'
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Now it shows.')
    })
  })

  it('makes the white space single and trims the text', async () => {
    show('<p role="alert">\n  The   asset is\n not  added. </p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('The asset is not added.')
    })
  })

  it('cuts a text of 600 characters to 500', async () => {
    show(`<p role="alert">${'x'.repeat(600)}</p>`)
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('x'.repeat(500))
    })
  })

  it('posts a mark inside a new subtree', async () => {
    show('<section><div><p data-shown-error="">Deep problem.</p></div></section>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledWith('Deep problem.')
    })
  })

  it('posts nothing for a text that changes and returns in one batch', async () => {
    const element = show('<p role="alert">A.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1)
    })
    element.textContent = ''
    element.textContent = 'A.'
    await settle()
    expect(post).not.toHaveBeenCalled()
  })

  it('posts the same text of two elements two times', async () => {
    show('<p role="alert">Same.</p><p data-shown-error="">Same.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2)
    })
  })

  it('posts a text of an element that is in a subtree that comes back', async () => {
    const element = show('<p role="alert">Back.</p>')
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1)
    })
    const holder = element.parentElement as HTMLElement
    holder.remove()
    root.append(holder)
    await settle()
    expect(post).not.toHaveBeenCalled()
  })

  it('warns one time when a post fails, and does not post that text again', async () => {
    post.mockRejectedValue(new Error('down'))
    const element = show('<p role="alert">First.</p>')
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledTimes(1)
    })
    element.textContent = 'Second.'
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2)
    })
    // The text that failed is not tried again.
    expect(post.mock.calls).toEqual([['First.'], ['Second.']])
    await settle()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain('down')
  })

  it('posts an alert when the global Element is not defined', async () => {
    vi.stubGlobal('Element', undefined)
    try {
      show('<section><p role="alert">No global.</p></section>')
      await vi.waitFor(() => {
        expect(post).toHaveBeenCalledWith('No global.')
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('stops the observer', async () => {
    stop()
    show('<p role="alert">After the stop.</p>')
    // The observer delivers its records in a microtask.
    await Promise.resolve()
    await Promise.resolve()
    expect(post).not.toHaveBeenCalled()
  })
})

describe('reportShownError', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts the text as JSON with keepalive to the route', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchMock)
    await reportShownError('The wish failed.')
    expect(fetchMock).toHaveBeenCalledWith('/@wishem/session/errors', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: '{"text":"The wish failed."}',
    })
  })

  it('throws when the route does not answer 2xx', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))),
    )
    await expect(reportShownError('A.')).rejects.toThrow('the route answered 404')
  })
})
