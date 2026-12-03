import { imageSize } from 'image-size'
import { SVG } from 'image-size/types/svg'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { checkSvg, pixelsToPng } from './image.js'
import type { ImageBytes } from './image.js'

const decode = (result: ImageBytes) => {
  if (!result.ok) {
    throw new Error(`not ok: ${result.text}`)
  }
  expect(result.mediaType).toBe('image/png')
  return PNG.sync.read(Buffer.from(result.data))
}

const refusal = (result: ImageBytes): string => {
  if (result.ok) {
    throw new Error('expected a refusal')
  }
  return result.text
}

const pixelsOf = (png: PNG) => {
  const out: number[][] = []
  for (let index = 0; index < png.data.length; index += 4) {
    out.push([...png.data.subarray(index, index + 4)])
  }
  return out
}

const RGB = { '.': 'transparent', a: '#f00', b: '#00ff00', c: '#0000FFcc' }

describe('pixelsToPng', () => {
  it('gives a PNG with the size of the grid, and the colors of the palette', () => {
    const png = decode(pixelsToPng({ palette: RGB, rows: ['ab', 'c.'] }))
    expect(png.width).toBe(2)
    expect(png.height).toBe(2)
    expect(pixelsOf(png)).toEqual([
      [255, 0, 0, 255],
      [0, 255, 0, 255],
      [0, 0, 255, 204],
      [0, 0, 0, 0],
    ])
  })

  it('expands #rgb and #rgba', () => {
    const png = decode(pixelsToPng({ palette: { a: '#1a2', b: '#1a28' }, rows: ['ab'] }))
    expect(pixelsOf(png)).toEqual([
      [0x11, 0xaa, 0x22, 255],
      [0x11, 0xaa, 0x22, 0x88],
    ])
  })

  it('reads a color in any case', () => {
    const png = decode(pixelsToPng({ palette: { a: '#AbCdEf' }, rows: ['a'] }))
    expect(pixelsOf(png)).toEqual([[0xab, 0xcd, 0xef, 255]])
  })

  it('makes a transparent pixel with the alpha value 0', () => {
    const png = decode(pixelsToPng({ palette: { '.': 'transparent' }, rows: ['.'] }))
    expect(pixelsOf(png)[0]?.[3]).toBe(0)
  })

  it('repeats each pixel scale times on each side', () => {
    const png = decode(pixelsToPng({ palette: RGB, rows: ['ab', 'c.'], scale: 2 }))
    expect(png.width).toBe(4)
    expect(png.height).toBe(4)
    const red = [255, 0, 0, 255]
    const green = [0, 255, 0, 255]
    const blue = [0, 0, 255, 204]
    const none = [0, 0, 0, 0]
    expect(pixelsOf(png)).toEqual([
      ...[red, red, green, green],
      ...[red, red, green, green],
      ...[blue, blue, none, none],
      ...[blue, blue, none, none],
    ])
  })

  it('treats a code point of more than one UTF-16 unit as one character', () => {
    const png = decode(pixelsToPng({ palette: { '😀': '#000' }, rows: ['😀😀'] }))
    expect(png.width).toBe(2)
  })

  it('gives equal bytes for equal arguments', () => {
    const one = pixelsToPng({ palette: RGB, rows: ['ab'] })
    const two = pixelsToPng({ palette: RGB, rows: ['ab'] })
    expect(one).toEqual(two)
  })

  describe('limits', () => {
    const keys = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, index) => [String.fromCodePoint(0x4e00 + index), '#000']))

    it('accepts 64 palette keys and refuses 65 and 0', () => {
      expect(pixelsToPng({ palette: keys(64), rows: ['一'] }).ok).toBe(true)
      expect(refusal(pixelsToPng({ palette: keys(65), rows: ['一'] }))).toContain('pixels.palette')
      expect(refusal(pixelsToPng({ palette: {}, rows: ['a'] }))).toContain('pixels.palette')
    })

    it('refuses a key that is not one code point, or is white space', () => {
      expect(refusal(pixelsToPng({ palette: { ab: '#000' }, rows: ['a'] }))).toContain('pixels.palette')
      expect(refusal(pixelsToPng({ palette: { '': '#000' }, rows: ['a'] }))).toContain('pixels.palette')
      expect(refusal(pixelsToPng({ palette: { ' ': '#000' }, rows: [' '] }))).toContain('pixels.palette')
      expect(refusal(pixelsToPng({ palette: { ' ': '#000' }, rows: ['a'] }))).toContain('pixels.palette')
    })

    it.each(['red', '#12', '#12345', '#1234567', '#12345678a', '#ggg', 'Transparent', ''])(
      'refuses the color %j',
      (color) => {
        const text = refusal(pixelsToPng({ palette: { a: color }, rows: ['a'] }))
        expect(text).toContain('pixels.palette')
        expect(text).toContain('"a"')
      },
    )

    it('accepts 128 rows and 128 columns, and refuses one more of each', () => {
      expect(pixelsToPng({ palette: { a: '#000' }, rows: Array<string>(128).fill('a'.repeat(128)) }).ok).toBe(true)
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: Array<string>(129).fill('a') }))).toContain(
        'pixels.rows',
      )
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: ['a'.repeat(129)] }))).toContain('pixels.rows')
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: [] }))).toContain('pixels.rows')
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: [''] }))).toContain('pixels.rows')
    })

    it('accepts the scale 1 and 16, and refuses 0, 17, and 1.5', () => {
      expect(pixelsToPng({ palette: { a: '#000' }, rows: ['a'], scale: 1 }).ok).toBe(true)
      expect(pixelsToPng({ palette: { a: '#000' }, rows: ['a'], scale: 16 }).ok).toBe(true)
      for (const scale of [0, 17, 1.5, -1]) {
        expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: ['a'], scale }))).toContain('pixels.scale')
      }
    })

    it('accepts a side of 1024 and refuses a side of 1025 or more', () => {
      const wide = 'a'.repeat(64)
      expect(decode(pixelsToPng({ palette: { a: '#000' }, rows: [wide], scale: 16 })).width).toBe(1024)
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: ['a'.repeat(65)], scale: 16 }))).toContain(
        'pixels.scale',
      )
      expect(refusal(pixelsToPng({ palette: { a: '#000' }, rows: Array<string>(65).fill('a'), scale: 16 }))).toContain(
        'pixels.scale',
      )
    })

    it('refuses a row of the wrong length and names its row', () => {
      const text = refusal(pixelsToPng({ palette: { a: '#000' }, rows: ['aaa', 'aa', 'aaa'] }))
      expect(text).toContain('pixels.rows')
      expect(text).toContain('row 2')
    })

    it('names the row, the column, and the character that the palette lacks', () => {
      const text = refusal(
        pixelsToPng({ palette: { '.': 'transparent', a: '#000' }, rows: ['.....', 'aaaaa', '....b'] }),
      )
      expect(text).toContain('pixels.rows')
      expect(text).toContain('row 3')
      expect(text).toContain('column 5')
      expect(text).toContain('"b"')
    })

    it('counts a column by code point', () => {
      const text = refusal(pixelsToPng({ palette: { '😀': '#000' }, rows: ['😀😀x'] }))
      expect(text).toContain('column 3')
    })
  })
})

const NS = 'http://www.w3.org/2000/svg'
const RING = `<svg xmlns="${NS}" width="64" height="64"><circle cx="32" cy="32" r="24" fill="none" stroke="#8a8f98" stroke-width="8"/></svg>`

// The same test as describeBytes of host-nodejs: image-size, then its SVG check.
const describedAsSvg = (text: string) => {
  const data = Buffer.from(text)
  try {
    if (imageSize(data).type === 'svg') {
      return true
    }
  } catch {
    // not an image that image-size reads
  }
  try {
    return SVG.validate(data)
  } catch {
    return false
  }
}

const accepted = (svg: string) => {
  const result = checkSvg(svg)
  if (!result.ok) {
    throw new Error(`refused: ${result.text}`)
  }
  expect(result.mediaType).toBe('image/svg+xml')
  expect(Buffer.from(result.data).toString('utf8')).toBe(svg)
  return result
}

const refusedSvg = (svg: string) => {
  const text = refusal(checkSvg(svg))
  expect(text).toContain('svg')
  return text
}

const withBody = (body: string) => `<svg xmlns="${NS}" viewBox="0 0 8 8">${body}</svg>`

describe('checkSvg', () => {
  it('accepts an SVG ring and gives its UTF-8 bytes', () => {
    accepted(RING)
  })

  it('accepts leading white space and an XML declaration', () => {
    accepted(`\n  <?xml version="1.0" encoding="UTF-8"?>\n${RING}\n`)
    accepted(`<?xml version='1.0' standalone='yes'?>${RING}`)
  })

  it('refuses a malformed XML declaration', () => {
    refusedSvg(`<?xml version="2.0"?>${RING}`)
    refusedSvg(`<?xml version="1.0" encoding="UTF-16"?>${RING}`)
  })

  it('accepts a valid ring with url(#g)', () => {
    accepted(
      `<svg xmlns="${NS}" viewBox="0 0 8 8"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><circle cx="4" cy="4" r="3" fill="url(#g)" stroke="url( #g )"/></svg>`,
    )
  })

  it('accepts use with an internal href and the xlink form', () => {
    accepted(
      `<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 8 8"><symbol id="s"><rect width="1" height="1"/></symbol><use href="#s"/><use xlink:href="#s"/></svg>`,
    )
  })

  it('accepts a prefix bound to the SVG namespace on an allowed element', () => {
    accepted(`<svg xmlns="${NS}" viewBox="0 0 8 8"><g xmlns="${NS}"><rect width="1" height="1"/></g></svg>`)
  })

  it('accepts text, comments, and the five named references', () => {
    accepted(
      withBody('<text x="1" y="1">a &amp; b &lt; c &gt; &quot;d&quot; &apos;e&apos; &#65; &#x41;</text><!-- note -->'),
    )
  })

  it('refuses text that does not start with an svg start tag', () => {
    refusedSvg('')
    refusedSvg('hello')
    refusedSvg(`<g xmlns="${NS}"/>`)
    refusedSvg(`<!-- c -->${RING}`)
    refusedSvg(`x${RING}`)
  })

  it('refuses text of more than 262144 bytes, and accepts 262144', () => {
    const open = `<svg xmlns="${NS}" viewBox="0 0 8 8">`
    const close = '</svg>'
    const pad = (size: number) => `${open}<desc>${'a'.repeat(size - open.length - close.length - 13)}</desc>${close}`
    const exact = pad(262144)
    expect(Buffer.byteLength(exact)).toBe(262144)
    accepted(exact)
    const over = pad(262145)
    expect(Buffer.byteLength(over)).toBe(262145)
    expect(refusedSvg(over)).toContain('262144')
  })

  it('refuses a root without the SVG namespace', () => {
    expect(refusedSvg('<svg width="1" height="1"/>')).toContain('namespace')
    expect(refusedSvg('<svg xmlns="http://example.com/x" width="1" height="1"/>')).toContain('namespace')
  })

  it('refuses a root without a size', () => {
    expect(refusedSvg(`<svg xmlns="${NS}"/>`)).toContain('viewBox')
    expect(refusedSvg(`<svg xmlns="${NS}" width="1"/>`)).toContain('viewBox')
    expect(refusedSvg(`<svg xmlns="${NS}" height="1"/>`)).toContain('viewBox')
  })

  it('accepts a root with only a viewBox', () => {
    accepted(`<svg xmlns="${NS}" viewBox="0 0 1 1"/>`)
  })

  describe('start tag limit of 1000 bytes', () => {
    const tagEndingAt = (end: number, filler = 'a') => {
      const head = `<svg xmlns="${NS}" viewBox="0 0 8 8" id="`
      const tail = '"'
      const rest = '></svg>'
      const room = end - Buffer.byteLength(head + tail + '>')
      const fill =
        filler.repeat(Math.floor(room / Buffer.byteLength(filler))) + 'a'.repeat(room % Buffer.byteLength(filler))
      const text = `${head}${fill}${tail}${rest}`
      expect(Buffer.byteLength(text.slice(0, text.indexOf('>') + 1))).toBe(end)
      return text
    }

    it('accepts a start tag that ends at byte 1000, as describeBytes does', () => {
      const text = tagEndingAt(1000)
      accepted(text)
      expect(describedAsSvg(text)).toBe(true)
    })

    it('refuses a start tag that ends at byte 1001, as describeBytes does', () => {
      const text = tagEndingAt(1001)
      expect(refusedSvg(text)).toContain('1000')
      expect(describedAsSvg(text)).toBe(false)
    })

    it('counts bytes and not characters', () => {
      for (const end of [1000, 1001]) {
        const text = tagEndingAt(end, 'é')
        expect(checkSvg(text).ok).toBe(end === 1000)
        expect(describedAsSvg(text)).toBe(end === 1000)
      }
    })

    it('counts the XML declaration and the white space before the tag', () => {
      const declaration = '<?xml version="1.0"?>\n'
      const text = declaration + tagEndingAt(1000 - declaration.length)
      accepted(text)
      expect(describedAsSvg(text)).toBe(true)
      const over = declaration + tagEndingAt(1001 - declaration.length)
      refusedSvg(over)
      expect(describedAsSvg(over)).toBe(false)
    })
  })

  describe('well-formedness', () => {
    it.each([
      ['an unclosed element', `<svg xmlns="${NS}" viewBox="0 0 1 1"><g></svg>`],
      ['a wrong end tag', `<svg xmlns="${NS}" viewBox="0 0 1 1"><g></rect></svg>`],
      ['text after the root', `${RING}x`],
      ['a second root', `${RING}${RING}`],
      ['an attribute without quotes', `<svg xmlns="${NS}" viewBox=0></svg>`],
      ['a repeated attribute', `<svg xmlns="${NS}" viewBox="0 0 1 1" viewBox="0 0 1 1"/>`],
      ['a "<" in a value', `<svg xmlns="${NS}" viewBox="0 <"/>`],
      ['an unbound prefix', withBody('<q:rect width="1"/>')],
      ['a bare ampersand', withBody('<text>a & b</text>')],
      ['an unknown named reference', withBody('<text>&nbsp;</text>')],
      ['a reference to a control character', withBody('<text>&#1;</text>')],
      ['a start tag that does not end', `<svg xmlns="${NS}" viewBox="0 0 1 1"`],
    ])('refuses %s', (_name, text) => {
      refusedSvg(text)
    })
  })

  describe('the allow list', () => {
    it.each([
      'script',
      'style',
      'foreignObject',
      'image',
      'a',
      'animate',
      'set',
      'animateTransform',
      'iframe',
      'filter',
      'marker',
    ])('refuses the element %s and names it', (name) => {
      const text = refusedSvg(withBody(`<${name}/>`))
      expect(text).toContain(`"${name}"`)
    })

    it.each([
      'svg',
      'g',
      'defs',
      'title',
      'desc',
      'path',
      'rect',
      'circle',
      'ellipse',
      'line',
      'polyline',
      'polygon',
      'linearGradient',
      'radialGradient',
      'stop',
      'clipPath',
      'mask',
      'pattern',
      'use',
      'symbol',
      'text',
      'tspan',
    ])('accepts the element %s', (name) => {
      accepted(withBody(`<${name}/>`))
    })

    it.each(['onload', 'onclick', 'style', 'class', 'data-x', 'filter', 'marker-end', 'xml:space', 'src', 'target'])(
      'refuses the attribute %s and names it',
      (name) => {
        const text = refusedSvg(withBody(`<rect ${name}="x"/>`))
        expect(text).toContain(`"${name}"`)
      },
    )

    it('refuses an attribute name in the wrong case', () => {
      refusedSvg(withBody('<rect Width="1"/>'))
      refusedSvg(withBody('<rect viewbox="1"/>'))
    })

    it('refuses a namespace declaration other than the SVG and xlink ones', () => {
      refusedSvg(withBody('<g xmlns:x="http://example.com/x"/>'))
      refusedSvg(withBody('<g xmlns:xlink="http://example.com/x"/>'))
      refusedSvg(withBody('<g xmlns="http://example.com/x"/>'))
    })
  })

  describe('bypasses', () => {
    it('refuses a prefixed script element', () => {
      const text = refusedSvg(withBody(`<x:script xmlns:x="${NS}">alert(1)</x:script>`))
      expect(text).toContain('script')
    })

    it('refuses a prefixed element of another namespace', () => {
      refusedSvg(withBody('<h:script xmlns:h="http://www.w3.org/1999/xhtml">alert(1)</h:script>'))
    })

    it('refuses an element of another default namespace', () => {
      refusedSvg(withBody('<rect xmlns="http://www.w3.org/1999/xhtml"/>'))
    })

    it('refuses an event attribute with white space before the equals sign', () => {
      const text = refusedSvg(withBody('<rect onload ="alert(1)"/>'))
      expect(text).toContain('onload')
      refusedSvg(withBody('<rect onload\n=\t"alert(1)"/>'))
    })

    it('refuses a decoded javascript: href', () => {
      const text = refusedSvg(withBody('<use href="&#106;avascript:alert(1)"/>'))
      expect(text).toContain('href')
      refusedSvg(withBody('<use href="&#x6A;avascript:alert(1)"/>'))
      refusedSvg(withBody('<use href=" javascript:alert(1)"/>'))
    })

    it('refuses an iframe with srcdoc in foreignObject', () => {
      refusedSvg(
        withBody(
          '<foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"/></foreignObject>',
        ),
      )
    })

    it('refuses an animate that sets href', () => {
      refusedSvg(withBody('<a href="#x"><animate attributeName="href" values="javascript:alert(1)"/></a>'))
      refusedSvg(withBody('<use href="#x"><animate attributeName="href" to="javascript:alert(1)"/></use>'))
      refusedSvg(withBody('<use href="#x"><set attributeName="href" to="javascript:alert(1)"/></use>'))
    })

    it('refuses an external image', () => {
      refusedSvg(withBody('<image href="http://example.com/a.png" width="1" height="1"/>'))
      refusedSvg(withBody('<image href="data:image/png;base64,AAAA" width="1" height="1"/>'))
    })

    it('refuses a use with an external href', () => {
      for (const href of [
        'http://example.com/a.svg#x',
        'a.svg#x',
        '//example.com/a.svg#x',
        'data:image/svg+xml,x',
        '#',
      ]) {
        refusedSvg(withBody(`<use href="${href}"/>`))
        refusedSvg(
          `<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1 1"><use xlink:href="${href}"/></svg>`,
        )
      }
    })

    it('refuses a style element', () => {
      refusedSvg(withBody('<style>rect{fill:red}</style>'))
      refusedSvg(withBody('<style>@import url(http://example.com/a.css);</style>'))
    })

    it('refuses url( with an outside argument, in any case, quote, or encoding', () => {
      for (const value of [
        'url(http://example.com/a.png)',
        'url("http://example.com/a.png")',
        'url(  http://example.com/a.png)',
        'URL(http://example.com/a.png)',
        'url(data:image/png;base64,AAAA)',
        'url(&#104;ttp://example.com/a.png)',
        'url(#g) url(http://example.com/a.png)',
        'url(',
        'url(#g',
      ]) {
        refusedSvg(withBody(`<rect fill="${value}"/>`))
      }
    })

    it('refuses a backslash in an attribute value', () => {
      for (const value of ['\\75rl(http://e)', 'url(\\68ttp://e)', 'a\\b', '&#92;75rl(http://e)', '&#x5c;']) {
        for (const attribute of ['fill', 'stroke', 'font-family', 'clip-path']) {
          refusedSvg(withBody(`<rect ${attribute}="${value}"/>`))
        }
      }
    })

    it('refuses a CSS comment marker in an attribute value', () => {
      for (const value of ['u/**/rl(http://e)', 'url(/*x*/http://e)', 'a/*', '/*']) {
        refusedSvg(withBody(`<rect fill="${value}"/>`))
      }
    })

    it('refuses url( with an outside argument in upper, lower, and mixed case and with white space', () => {
      for (const value of [
        'URL(http://e)',
        'Url(http://e)',
        'uRl(http://e)',
        'url(\t\thttp://e)',
        'URL( \n http://e)',
        'url(#a) UrL (http://e)',
      ]) {
        refusedSvg(withBody(`<rect fill="${value}"/>`))
      }
      accepted(withBody('<rect fill="URL(#a)" stroke="Url(\t#a\n)"/>'))
    })

    it('refuses @import in a value', () => {
      refusedSvg(withBody('<rect fill="@import"/>'))
    })

    it('refuses a DOCTYPE and names it', () => {
      expect(
        refusedSvg(
          `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">${RING}`,
        ),
      ).toContain('DOCTYPE')
      expect(refusedSvg(`<!DOCTYPE svg [<!ENTITY x "y">]>${RING}`)).toContain('DOCTYPE')
    })

    it('refuses text that is not well formed XML', () => {
      refusedSvg(withBody('<rect\u00a0width="1"/>'))
      refusedSvg(withBody('<rect width="1"/><g></g\u00a0>'))
      refusedSvg(withBody('<g></g\u2028>'))
      refusedSvg(withBody('<g/><!-- a -- b -->'))
      refusedSvg(withBody('<g/><!-- a --->'))
      refusedSvg(withBody('<g/><!--->'))
      refusedSvg(withBody('<text>a ]]> b</text>'))
      accepted(withBody('<text>a ]] b > c</text><!-- a - b --><!---->'))
    })

    it('refuses an xlink prefix with no xmlns:xlink in scope', () => {
      refusedSvg(`<svg xmlns="${NS}" viewBox="0 0 8 8"><use xlink:href="#a"/></svg>`)
    })

    it('refuses a comment that does not end', () => {
      refusedSvg(withBody('<!-- a'))
      refusedSvg(`<svg xmlns="${NS}" viewBox="0 0 8 8"><!--</svg>`)
    })

    it('refuses an entity declaration and a use of it', () => {
      refusedSvg(`<!DOCTYPE svg [<!ENTITY x "y">]>${RING}`)
      refusedSvg(withBody('<text>&x;</text>'))
      refusedSvg(withBody('<!ENTITY x "y">'))
    })

    it('refuses a CDATA section', () => {
      refusedSvg(withBody('<text><![CDATA[a]]></text>'))
    })

    it('refuses a character that XML 1.0 does not allow', () => {
      const groups: Record<string, string[]> = {
        'U+0000 to U+0008': ['\u0000', '\u0001', '\u0008'],
        'U+000B and U+000C': ['\u000b', '\u000c'],
        'U+000E to U+001F': ['\u000e', '\u001f'],
        'U+FFFE and U+FFFF': ['\ufffe', '\uffff'],
        'a lone surrogate': ['\ud800', '\udbff', '\udc00', '\udfff', 'a\ud83d', '\ude00a'],
      }
      for (const [group, characters] of Object.entries(groups)) {
        for (const character of characters) {
          const where = `${group} U+${(character.codePointAt(0) ?? 0).toString(16)}`
          expect(refusedSvg(withBody(`<text>a${character}b</text>`)), where).toContain('XML')
          expect(checkSvg(withBody(`<text id="a${character}b"/>`)).ok, where).toBe(false)
          expect(checkSvg(withBody(`<!--${character}-->`)).ok, where).toBe(false)
        }
      }
    })

    it('accepts tab, line feed, carriage return, and a pair of surrogates in text', () => {
      accepted(withBody('<text>a\tb\nc\rd \u{1f600} \ue000</text>'))
    })

    it('refuses a processing instruction', () => {
      refusedSvg(withBody('<?xml-stylesheet href="a.css"?>'))
      refusedSvg(`${RING.slice(0, -6)}<?xml version="1.0"?></svg>`)
    })
  })
})
