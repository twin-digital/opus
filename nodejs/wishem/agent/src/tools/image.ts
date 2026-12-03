import { encodePng } from './png.js'

export interface PixelsArgs {
  palette: Record<string, string>
  rows: string[]
  scale?: number
}

export type ImageBytes =
  { ok: true; data: Uint8Array; mediaType: 'image/png' | 'image/svg+xml' } | { ok: false; text: string }

const MAX_PALETTE = 64
const MAX_SIDE_CELLS = 128
const MAX_SCALE = 16
const MAX_PNG_SIDE = 1024
const MAX_SVG_BYTES = 262144
const START_TAG_BYTES = 1000

const refuse = (text: string): { ok: false; text: string } => ({ ok: false, text })

const parseColor = (color: string): [number, number, number, number] | undefined => {
  if (color === 'transparent') {
    return [0, 0, 0, 0]
  }
  const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color)
  const digits = match?.[1]
  if (digits === undefined) {
    return undefined
  }
  const full = digits.length <= 4 ? Array.from(digits, (digit) => digit + digit).join('') : digits
  const byte = (index: number) => Number.parseInt(full.slice(index * 2, index * 2 + 2), 16)
  return [byte(0), byte(1), byte(2), full.length === 8 ? byte(3) : 255]
}

/**
 * Makes a PNG of 8-bit RGBA from a palette and rows of characters, each pixel repeated `scale` times on each side.
 * A refusal names the argument, and for a pixel its row and column, which count from 1.
 */
export const pixelsToPng = ({ palette, rows, scale = 1 }: PixelsArgs): ImageBytes => {
  const entries = Object.entries(palette)
  if (entries.length < 1 || entries.length > MAX_PALETTE) {
    return refuse(`pixels.palette must have 1 to ${String(MAX_PALETTE)} keys. It has ${String(entries.length)}.`)
  }

  const colors = new Map<string, [number, number, number, number]>()
  for (const [key, color] of entries) {
    if (Array.from(key).length !== 1 || /\s/u.test(key)) {
      return refuse(`pixels.palette key ${JSON.stringify(key)} must be one character that is not white space.`)
    }
    const parsed = parseColor(color)
    if (parsed === undefined) {
      return refuse(
        `pixels.palette color ${JSON.stringify(color)} of key "${key}" is not valid. Use #rgb, #rgba, #rrggbb, #rrggbbaa, or transparent.`,
      )
    }
    colors.set(key, parsed)
  }

  if (rows.length < 1 || rows.length > MAX_SIDE_CELLS) {
    return refuse(`pixels.rows must have 1 to ${String(MAX_SIDE_CELLS)} rows. It has ${String(rows.length)}.`)
  }
  const grid = rows.map((row) => Array.from(row))
  const width = grid[0]?.length ?? 0
  if (width < 1 || width > MAX_SIDE_CELLS) {
    return refuse(`pixels.rows: row 1 must have 1 to ${String(MAX_SIDE_CELLS)} characters. It has ${String(width)}.`)
  }
  for (const [index, row] of grid.entries()) {
    if (row.length !== width) {
      return refuse(
        `pixels.rows: row ${String(index + 1)} has ${String(row.length)} characters, and row 1 has ${String(width)}. Each row must have the same length.`,
      )
    }
  }

  if (!Number.isInteger(scale) || scale < 1 || scale > MAX_SCALE) {
    return refuse(`pixels.scale must be an integer from 1 to ${String(MAX_SCALE)}.`)
  }
  if (width * scale > MAX_PNG_SIDE || grid.length * scale > MAX_PNG_SIDE) {
    return refuse(
      `pixels.scale ${String(scale)} gives a side of more than ${String(MAX_PNG_SIDE)} pixels. The image is ${String(width * scale)} by ${String(grid.length * scale)}.`,
    )
  }

  const side = width * scale
  const rgba = new Uint8Array(side * grid.length * scale * 4)
  for (const [rowIndex, row] of grid.entries()) {
    for (const [columnIndex, character] of row.entries()) {
      const color = colors.get(character)
      if (color === undefined) {
        return refuse(
          `pixels.rows: row ${String(rowIndex + 1)}, column ${String(columnIndex + 1)} has the character "${character}". The palette does not have it.`,
        )
      }
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          rgba.set(color, ((rowIndex * scale + y) * side + columnIndex * scale + x) * 4)
        }
      }
    }
  }

  return { ok: true, data: encodePng(side, grid.length * scale, rgba), mediaType: 'image/png' }
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'

const ELEMENTS = new Set([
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
])

const ATTRIBUTES = new Set([
  'id',
  'x',
  'y',
  'width',
  'height',
  'viewBox',
  'preserveAspectRatio',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'transform',
  'offset',
  'opacity',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'clip-path',
  'mask',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'patternUnits',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dx',
  'dy',
  'version',
  'xmlns',
  'xmlns:xlink',
  'href',
  'xlink:href',
])

const NAMED_REFERENCES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
])

const NAME = '[A-Za-z_][A-Za-z0-9_.-]*'
const QNAME = `${NAME}(?::${NAME})?`
const XML_DECLARATION =
  /^<\?xml\s+version\s*=\s*(["'])1\.[01]\1(?:\s+encoding\s*=\s*(["'])utf-8\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\3)?\s*\?>/i
const START_TAG = new RegExp(`^<(${QNAME})`)
const END_TAG = new RegExp(`^</(${QNAME})[ \\t\\r\\n]*>`)
const ATTRIBUTE = new RegExp(`^[ \\t\\r\\n]+(${QNAME})[ \\t\\r\\n]*=[ \\t\\r\\n]*("[^"]*"|'[^']*')`)
const ID_REFERENCE = /^#[A-Za-z0-9_.:-]+$/
const URL_REFERENCE = /url\(\s*#[A-Za-z0-9_.:-]+\s*\)/gi

const NOT_XML_CHARACTER =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

class SvgRefusal extends Error {}

const fail = (message: string): never => {
  throw new SvgRefusal(`svg: ${message}`)
}

const isXmlCharacter = (code: number) =>
  code === 0x9 ||
  code === 0xa ||
  code === 0xd ||
  (code >= 0x20 && code <= 0xd7ff) ||
  (code >= 0xe000 && code <= 0xfffd && code !== 0xfffe) ||
  (code >= 0x10000 && code <= 0x10ffff)

/**
 * Decodes the character references of a text.
 * Only the five named references and number references are allowed.
 */
const decodeReferences = (text: string, where: string): string =>
  text.replace(/&([^;&\s<]*);?/g, (whole, name: string) => {
    if (!whole.endsWith(';')) {
      return fail(`${where} is not well formed. It has a "&" that does not start a reference.`)
    }
    const named = NAMED_REFERENCES.get(name)
    if (named !== undefined) {
      return named
    }
    const hex = /^#x([0-9a-fA-F]+)$/.exec(name)
    const decimal = /^#([0-9]+)$/.exec(name)
    if (hex === null && decimal === null) {
      return fail(`${where} has the reference "&${name};". Only amp, lt, gt, quot, and apos are allowed.`)
    }
    const code = hex === null ? Number.parseInt(decimal?.[1] ?? '', 10) : Number.parseInt(hex[1], 16)
    if (!isXmlCharacter(code)) {
      return fail(`${where} has the reference "&${name};" to a character that XML does not allow.`)
    }
    return String.fromCodePoint(code)
  })

const checkValue = (name: string, value: string) => {
  const quoted = `The attribute "${name}"`
  if (name === 'href' || name === 'xlink:href') {
    if (!ID_REFERENCE.test(value)) {
      fail(`${quoted} must hold only #<id>. It holds ${JSON.stringify(value)}.`)
    }
    return
  }
  if (value.includes('\\')) {
    fail(`${quoted} has a backslash, which is not allowed. It holds ${JSON.stringify(value)}.`)
  }
  if (value.includes('/*')) {
    fail(`${quoted} has "/*", which is not allowed. It holds ${JSON.stringify(value)}.`)
  }
  if (/@import/i.test(value)) {
    fail(`${quoted} has "@import", which is not allowed.`)
  }
  if (/url\s*\(/i.test(value.replace(URL_REFERENCE, ''))) {
    fail(`${quoted} has a "url(" that is not url(#<id>). It holds ${JSON.stringify(value)}.`)
  }
}

interface Scope {
  readonly defaultNamespace: string | undefined
  readonly prefixes: ReadonlyMap<string, string>
}

const checkSvgText = (svg: string): void => {
  if (svg.length < 1 || Buffer.byteLength(svg) > MAX_SVG_BYTES) {
    fail(`the text must have 1 to ${String(MAX_SVG_BYTES)} bytes of UTF-8.`)
  }

  if (NOT_XML_CHARACTER.test(svg)) {
    fail('the text has a character that XML 1.0 does not allow.')
  }

  let position = 0
  const rest = () => svg.slice(position)
  const skip = (pattern: RegExp) => {
    position += pattern.exec(rest())?.[0].length ?? 0
  }

  skip(/^[ \t\r\n]*/)
  if (rest().startsWith('<?xml') && /^<\?xml\s/.test(rest())) {
    const declaration = XML_DECLARATION.exec(rest())
    if (declaration === null) {
      fail('the XML declaration is not valid. Use version 1.0 and the encoding UTF-8.')
    }
    position += declaration?.[0].length ?? 0
    skip(/^[ \t\r\n]*/)
  }
  if (!/^<svg[ \t\r\n]/.test(rest())) {
    if (/^<!DOCTYPE/i.test(rest())) {
      fail('a DOCTYPE is not allowed.')
    }
    fail('the text must start with an <svg start tag, after white space and an optional XML declaration.')
  }

  const stack: { name: string; scope: Scope }[] = []
  let scope: Scope = { defaultNamespace: undefined, prefixes: new Map() }
  let rootSeen = false
  let rootClosed = false

  while (position < svg.length) {
    const text = rest()
    if (rootClosed) {
      if (!/^[ \t\r\n]*$/.test(text)) {
        fail('the text has content after the end tag of the root element.')
      }
      break
    }

    if (!text.startsWith('<')) {
      const end = text.indexOf('<')
      const run = end === -1 ? text : text.slice(0, end)
      if (run.includes(']]>')) {
        fail('a text must not hold "]]>".')
      }
      decodeReferences(run, 'a text')
      position += end === -1 ? text.length : end
      continue
    }
    if (text.startsWith('<!--')) {
      const end = text.indexOf('-->', 4)
      if (end === -1) {
        fail('a comment does not end.')
      }
      const body = text.slice(4, end)
      if (body.includes('--') || body.endsWith('-')) {
        fail('a comment must not hold "--".')
      }
      position += end + 3
      continue
    }
    if (text.startsWith('<![CDATA[')) {
      fail('a CDATA section is not allowed.')
    }
    if (/^<!DOCTYPE/i.test(text)) {
      fail('a DOCTYPE is not allowed.')
    }
    if (text.startsWith('<!ENTITY') || text.startsWith('<!')) {
      fail('a declaration (DOCTYPE or ENTITY) is not allowed.')
    }
    if (text.startsWith('<?')) {
      fail('a processing instruction is not allowed.')
    }

    const endTag = END_TAG.exec(text)
    if (endTag !== null) {
      const open = stack.pop()
      if (open?.name !== endTag[1]) {
        fail(`the end tag "</${endTag[1]}>" does not match its start tag.`)
      }
      scope = stack.at(-1)?.scope ?? { defaultNamespace: undefined, prefixes: new Map() }
      position += endTag[0].length
      if (stack.length === 0) {
        rootClosed = true
      }
      continue
    }

    const startMatch = START_TAG.exec(text)
    if (startMatch === null) {
      fail('the text is not well formed. A "<" does not start a tag.')
    }
    const rawName = startMatch?.[1] ?? ''
    position += startMatch?.[0].length ?? 0

    const attributes = new Map<string, string>()
    for (;;) {
      const attribute = ATTRIBUTE.exec(rest())
      if (attribute === null) {
        break
      }
      const attributeName = attribute[1]
      const raw = attribute[2].slice(1, -1)
      if (attributes.has(attributeName)) {
        fail(`the attribute "${attributeName}" is repeated.`)
      }
      if (raw.includes('<')) {
        fail(`the attribute "${attributeName}" has a "<" in its value.`)
      }
      attributes.set(attributeName, decodeReferences(raw, `the attribute "${attributeName}"`))
      position += attribute[0].length
    }
    skip(/^[ \t\r\n]*/)
    const selfClosing = rest().startsWith('/>')
    if (!selfClosing && !rest().startsWith('>')) {
      fail(`the start tag of "${rawName}" is not well formed.`)
    }
    position += selfClosing ? 2 : 1

    if (!rootSeen) {
      const tagBytes = Buffer.byteLength(svg.slice(0, position))
      if (tagBytes > START_TAG_BYTES) {
        fail(
          `the <svg start tag must end in the first ${String(START_TAG_BYTES)} bytes. It ends at byte ${String(tagBytes)}.`,
        )
      }
    }

    // Namespace declarations first, then the names that use them.
    let defaultNamespace = scope.defaultNamespace
    const prefixes = new Map(scope.prefixes)
    for (const [attributeName, value] of attributes) {
      if (attributeName === 'xmlns') {
        if (value !== SVG_NS) {
          fail(`the namespace of "xmlns" must be ${SVG_NS}. It holds ${JSON.stringify(value)}.`)
        }
        defaultNamespace = value
      } else if (attributeName === 'xmlns:xlink') {
        if (value !== XLINK_NS) {
          fail(`the namespace of "xmlns:xlink" must be ${XLINK_NS}. It holds ${JSON.stringify(value)}.`)
        }
        prefixes.set('xlink', value)
      } else if (attributeName.startsWith('xmlns:')) {
        prefixes.set(attributeName.slice(6), value)
      }
    }
    const elementScope: Scope = { defaultNamespace, prefixes }

    const [prefix, local] = rawName.includes(':') ? (rawName.split(':') as [string, string]) : [undefined, rawName]
    const namespace = prefix === undefined ? defaultNamespace : prefixes.get(prefix)
    if (prefix !== undefined && namespace === undefined) {
      fail(`the prefix "${prefix}" of the element "${rawName}" has no namespace.`)
    }
    if (!rootSeen && namespace !== SVG_NS) {
      fail(`the <svg element must have the namespace ${SVG_NS}.`)
    }
    if (namespace !== SVG_NS) {
      fail(`the element "${rawName}" is not in the SVG namespace.`)
    }
    if (!ELEMENTS.has(local)) {
      fail(`the element "${local}" is not allowed.`)
    }

    for (const [attributeName, value] of attributes) {
      if (!ATTRIBUTES.has(attributeName)) {
        fail(`the ${/^on/i.test(attributeName) ? 'event ' : ''}attribute "${attributeName}" is not allowed.`)
      }
      if (attributeName === 'xlink:href' && !prefixes.has('xlink')) {
        fail('the prefix "xlink" has no namespace.')
      }
      checkValue(attributeName, value)
    }

    if (!rootSeen) {
      rootSeen = true
      if (!attributes.has('viewBox') && !(attributes.has('width') && attributes.has('height'))) {
        fail('the <svg element must have viewBox, or both width and height.')
      }
    }

    if (selfClosing) {
      if (stack.length === 0) {
        rootClosed = true
      }
    } else {
      stack.push({ name: rawName, scope: elementScope })
      scope = elementScope
    }
  }

  if (!rootClosed) {
    fail('the text is not well formed. An element does not end.')
  }
}

/**
 * Checks SVG text against the allow list, and gives its UTF-8 bytes.
 * The parse is namespace aware. A refusal names `svg` and the item.
 */
export const checkSvg = (svg: string): ImageBytes => {
  try {
    checkSvgText(svg)
  } catch (error) {
    if (error instanceof SvgRefusal) {
      return refuse(error.message)
    }
    throw error
  }
  return { ok: true, data: new Uint8Array(Buffer.from(svg, 'utf8')), mediaType: 'image/svg+xml' }
}
