import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { Markdown } from './Markdown.js'

describe('Markdown', () => {
  const view = useRender()
  const draw = (text: string) => {
    view.draw(<Markdown>{text}</Markdown>)
  }
  const one = (selector: string) => view.container.querySelector(selector)
  const all = (selector: string) => Array.from(view.container.querySelectorAll(selector))

  describe('the elements', () => {
    it('shows two paragraphs', () => {
      draw('First.\n\nSecond.')
      expect(all('p').map((p) => p.textContent)).toEqual(['First.', 'Second.'])
    })

    it('shows emphasis and strong text', () => {
      draw('An *soft* and a **hard** word.')
      expect(one('em')?.textContent).toBe('soft')
      expect(one('strong')?.textContent).toBe('hard')
      expect(view.container.textContent).not.toContain('*')
    })

    it('shows inline code in the mono font', () => {
      draw('Use `board` here.')
      expect(one('code')?.textContent).toBe('board')
      expect(one('code')?.className).toContain('font-mono')
      expect(view.container.textContent).not.toContain('`')
    })

    it('shows a code block that scrolls inside itself and has the keyboard focus', () => {
      draw('```ts\nconst a = 1\nconst b = 2\n```')
      const block = one('pre')
      expect(block?.textContent).toBe('const a = 1\nconst b = 2\n')
      expect(block?.className).toContain('overflow-auto')
      expect(block?.className).toContain('whitespace-pre')
      expect(block?.getAttribute('tabindex')).toBe('0')
      expect(view.container.textContent).not.toContain('```')
    })

    it('shows a list', () => {
      draw('- one\n- two')
      expect(one('ul')?.className).toContain('list-disc')
      expect(all('li').map((li) => li.textContent)).toEqual(['one', 'two'])
      expect(view.container.textContent).not.toContain('- ')
    })

    it('shows a numbered list', () => {
      draw('1. one\n2. two')
      expect(one('ol')?.className).toContain('list-decimal')
      expect(all('ol > li')).toHaveLength(2)
    })

    it('shows a nested list inside the item', () => {
      draw('- one\n  - inner\n- two')
      expect(all('ul ul > li').map((li) => li.textContent)).toEqual(['inner'])
      expect(one('ul > li > ul')).not.toBeNull()
    })

    it.each([1, 2, 3, 4, 5, 6])('shows a heading of level %i at the body scale, as a strong paragraph', (level) => {
      draw(`${'#'.repeat(level)} Title`)
      expect(one('h1, h2, h3, h4, h5, h6')).toBeNull()
      const title = all('p').find((p) => p.textContent === 'Title')
      expect(title?.className).toContain('font-semibold')
      expect(title?.className).not.toMatch(/text-(h\d|lead|body)/)
      expect(view.container.textContent).not.toContain('#')
    })

    it('shows a block quote with the quote component', () => {
      draw('> Said so.')
      expect(one('blockquote')?.textContent).toContain('Said so.')
      expect(one('blockquote')?.className).toContain('border-accent')
    })

    it('shows a rule', () => {
      draw('above\n\n---\n\nbelow')
      expect(one('hr')).not.toBeNull()
    })

    it('shows a single line break inside a paragraph as a br in one paragraph', () => {
      draw('line one\nline two')
      expect(all('p')).toHaveLength(1)
      expect(all('p br')).toHaveLength(1)
    })

    it('shows the text of a table as text', () => {
      draw('| a | b |\n| - | - |\n| 1 | 2 |')
      expect(one('table')).toBeNull()
      expect(view.container.textContent).toContain('| a | b |')
    })
  })

  describe('an incomplete reply', () => {
    it('shows an open code fence as a code block with no error', () => {
      expect(() => {
        draw('Before.\n\n```ts\nconst a = 1\nconst b =')
      }).not.toThrow()
      expect(one('pre')?.textContent).toContain('const b =')
      expect(view.container.textContent).toContain('Before.')
    })

    it.each(['**open', '`open', '[open](http://exa', '- ', '> ', '# ', '```', '1.', '<div', '![x]('])(
      'shows %j with no error',
      (text) => {
        expect(() => {
          draw(text)
        }).not.toThrow()
      },
    )

    it('shows an empty reply with no element', () => {
      draw('')
      expect(view.container.textContent).toBe('')
    })
  })

  describe('the rule: no HTML', () => {
    const HTML = '<img src=x onerror="window.injected=1"><script>window.injected=2</script><b>raw</b>'

    it('shows HTML as text and makes no element from it', () => {
      draw(`Text ${HTML} end`)
      expect(view.container.textContent).toContain(HTML)
      for (const tag of ['img', 'script', 'b']) {
        expect(one(tag), tag).toBeNull()
      }
      expect(Object.hasOwn(window, 'injected')).toBe(false)
    })

    it('shows a block of HTML as text', () => {
      draw('<div onclick="window.injected=3">block</div>\n\nafter')
      expect(all('div')).toHaveLength(1)
      expect(view.container.textContent).toContain('<div onclick="window.injected=3">block</div>')
    })

    it('makes no style or event attribute from HTML', () => {
      draw('<p style="color:red" onclick="x()">x</p>')
      expect(one('[style]')).toBeNull()
      expect(one('[onclick]')).toBeNull()
    })
  })

  describe('the rule: links', () => {
    it.each(['http://example.com/a', 'https://example.com/a?b=1#c'])(
      'opens %s in a new tab with a safe rel',
      (href) => {
        draw(`[site](${href})`)
        const link = one('a')
        expect(link?.getAttribute('href')).toBe(href)
        expect(link?.getAttribute('target')).toBe('_blank')
        expect(link?.getAttribute('rel')).toBe('noopener noreferrer')
        expect(link?.textContent).toBe('site')
      },
    )

    it.each([
      'javascript:window.injected=1',
      'JaVaScRiPt:window.injected=1',
      'data:text/html;base64,AAAA',
      'vbscript:x',
      'mailto:a@example.com',
      'file:///etc/passwd',
      '/relative/path',
      '//example.com/a',
      '#anchor',
    ])('shows the link %s as text, with no link element', (href) => {
      draw(`[site](<${href}>)`)
      expect(one('a')).toBeNull()
      expect(one('[href]')).toBeNull()
      expect(view.container.textContent).toContain('site')
    })

    it('makes a link of an automatic link in angle brackets only for http and https', () => {
      draw('<https://example.com> and <javascript:alert(1)>')
      expect(all('a').map((a) => a.getAttribute('href'))).toEqual(['https://example.com'])
    })

    it('makes no link from a reference to a url with a bad scheme', () => {
      draw('[site][1]\n\n[1]: javascript:alert(1)')
      expect(one('a')).toBeNull()
    })
  })

  describe('the rule: images', () => {
    it('loads no image and shows the alt text', () => {
      draw('![the board](https://example.com/a.png)')
      expect(one('img')).toBeNull()
      expect(one('[src]')).toBeNull()
      expect(view.container.textContent).toContain('the board')
    })

    it('loads no image of a reference or of a data url', () => {
      draw('![a][1] ![b](data:image/png;base64,AAAA)\n\n[1]: https://example.com/a.png')
      expect(one('img')).toBeNull()
      expect(one('[src]')).toBeNull()
    })

    it('shows no element for an image with no alt text', () => {
      draw('![](https://example.com/a.png)')
      expect(one('img')).toBeNull()
      expect(view.container.textContent).toBe('')
    })
  })

  describe('the tone', () => {
    it('shows the text in spirit-text by default', () => {
      draw('A text.')
      expect(view.container.firstElementChild?.className).toContain('text-spirit-text')
    })

    it('shows the text in fg with the tone `plain`', () => {
      view.draw(<Markdown tone='plain'>A text.</Markdown>)
      expect(view.container.firstElementChild?.className).toContain('text-fg')
      expect(view.container.firstElementChild?.className).not.toContain('text-spirit-text')
    })
  })
})
