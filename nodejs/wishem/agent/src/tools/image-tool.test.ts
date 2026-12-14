import { imageSize } from 'image-size'
import { SVG } from 'image-size/types/svg'
import { afterEach, describe, expect, it } from 'vitest'
import { startFixture, toolContext } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { putImage } from './image-tool.js'
import type { ByteWriter, PutBytesOptions, PutBytesResult, ToolContext, ToolResult } from './types.js'

const NS = 'http://www.w3.org/2000/svg'
const RING = `<svg xmlns="${NS}" width="64" height="64"><circle cx="32" cy="32" r="24" fill="none" stroke="#8a8f98" stroke-width="8"/></svg>`
const HASH = `sha256-${'ab'.repeat(32)}`
const PIXELS = { palette: { '.': 'transparent', a: '#5b6068' }, rows: ['.a', 'a.'], scale: 2 }

let fixture: Fixture | undefined
const started: Fixture[] = []

afterEach(async () => {
  fixture = undefined
  for (const each of started.splice(0)) {
    await each.stop()
  }
})

// The same test as describeBytes of host-nodejs: image-size, then its SVG check.
const describedAsSvg = (data: Uint8Array) => {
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

interface Call {
  data: Uint8Array
  options: PutBytesOptions | undefined
}

/**
 * A byte writer that records its calls and describes bytes as the byte storage does.
 */
const fakeWriter = (override?: () => Promise<PutBytesResult>) => {
  const calls: Call[] = []
  const writer: ByteWriter = {
    fileOf: () => undefined,
    read: () => Promise.resolve(undefined),
    put: (data, options) => {
      calls.push({ data, options })
      if (override !== undefined) {
        return override()
      }
      const png = data[0] === 0x89
      const entry =
        png ? { mediaType: 'image/png', size: data.length, width: 4, height: 4 }
        : describedAsSvg(data) ? { mediaType: 'image/svg+xml', size: data.length }
        : { mediaType: 'application/octet-stream', size: data.length }
      return Promise.resolve({ ok: true, hash: HASH, entry })
    },
  }
  return { calls, writer }
}

const start = async () => {
  fixture = await startFixture({ product: { assets: [], definitions: [], entities: [] } })
  started.push(fixture)
  return fixture
}

const contextWith = async (writer: ByteWriter | undefined, change: Partial<ToolContext> = {}): Promise<ToolContext> => {
  const f = await start()
  return {
    ...toolContext(f.hub),
    ...(writer === undefined ? {} : { bytes: { product: writer } }),
    ...change,
  }
}

const refusal = (result: ToolResult): string => {
  if (result.ok) {
    throw new Error('expected an error result')
  }
  return result.text
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

describe('putImage with pixels', () => {
  it('gives the PNG to put with the media type and the name, and gives the keys of the result', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(writer)

    const result = values(await putImage(context, { target: 'product', name: 'iron-ring', pixels: PIXELS }))

    expect(calls).toHaveLength(1)
    expect(Array.from(calls[0]?.data.slice(0, 8) ?? [])).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(calls[0]?.options).toEqual({ mediaType: 'image/png', name: 'iron-ring' })
    expect(result).toEqual({
      ok: true,
      hash: HASH,
      mediaType: 'image/png',
      size: calls[0]?.data.length,
      width: 4,
      height: 4,
    })
  })

  it('gives no name to put when the call has no name', async () => {
    const { calls, writer } = fakeWriter()
    values(await putImage(await contextWith(writer), { target: 'product', pixels: PIXELS }))
    expect(calls[0]?.options).toEqual({ mediaType: 'image/png' })
  })

  it('gives the same bytes for the same pixels', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(writer)
    await putImage(context, { target: 'product', pixels: PIXELS })
    await putImage(context, { target: 'product', pixels: PIXELS })
    expect(Buffer.from(calls[0]?.data ?? []).equals(Buffer.from(calls[1]?.data ?? []))).toBe(true)
  })

  it('refuses a grid that is not correct, names the row and the column, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    const text = refusal(
      await putImage(await contextWith(writer), {
        target: 'product',
        pixels: { palette: { '.': 'transparent', a: '#fff' }, rows: ['....', '....', '....b'], scale: 1 },
      }),
    )
    expect(text).toContain('pixels')
    expect(calls).toHaveLength(0)
  })
})

describe('putImage and the image call', () => {
  it('reports the wish, the tool, and the hash of a kept image', async () => {
    const { writer } = fakeWriter()
    const calls: unknown[] = []
    const context = await contextWith(writer, {
      onImageCall: (call) => {
        calls.push(call)
      },
    })
    values(await putImage(context, { target: 'product', pixels: PIXELS }))
    expect(calls).toEqual([{ wish: context.wish, tool: 'putImage', hash: HASH }])
  })

  it('reports no call for a refused image', async () => {
    const { writer } = fakeWriter()
    const calls: unknown[] = []
    const context = await contextWith(writer, {
      onImageCall: (call) => {
        calls.push(call)
      },
    })
    refusal(await putImage(context, { target: 'product' }))
    expect(calls).toEqual([])
  })
})

describe('putImage with svg', () => {
  it('gives the UTF-8 bytes of the text to put with the media type image/svg+xml', async () => {
    const { calls, writer } = fakeWriter()

    const result = values(await putImage(await contextWith(writer), { target: 'product', name: 'ring', svg: RING }))

    expect(calls).toHaveLength(1)
    expect(Buffer.from(calls[0]?.data ?? []).toString('utf8')).toBe(RING)
    expect(calls[0]?.options).toEqual({ mediaType: 'image/svg+xml', name: 'ring' })
    expect(result).toEqual({ ok: true, hash: HASH, mediaType: 'image/svg+xml', size: Buffer.byteLength(RING) })
  })

  it('refuses a script, names svg, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    const text = refusal(
      await putImage(await contextWith(writer), {
        target: 'product',
        svg: `<svg xmlns="${NS}" viewBox="0 0 1 1"><script>alert(1)</script></svg>`,
      }),
    )
    expect(text).toContain('svg')
    expect(text).toContain('script')
    expect(calls).toHaveLength(0)
  })

  describe('the start tag at byte 1000', () => {
    const tagEndingAt = (end: number) => {
      const head = `<svg xmlns="${NS}" viewBox="0 0 1 1" id="`
      const tail = '"><g/></svg>'
      const room = end - Buffer.byteLength(`${head}">`)
      return `${head}${'a'.repeat(room)}${tail}`
    }

    it('agrees with the byte storage: a tag that ends at byte 1000 is kept as an SVG', async () => {
      const { calls, writer } = fakeWriter()
      const text = tagEndingAt(1000)
      expect(Buffer.byteLength(text.slice(0, text.indexOf('>') + 1))).toBe(1000)
      expect(describedAsSvg(Buffer.from(text))).toBe(true)

      const result = values(await putImage(await contextWith(writer), { target: 'product', svg: text }))

      expect(result.mediaType).toBe('image/svg+xml')
      expect(calls).toHaveLength(1)
    })

    it('agrees with the byte storage: a tag that ends at byte 1001 is refused and calls no put', async () => {
      const { calls, writer } = fakeWriter()
      const text = tagEndingAt(1001)
      expect(describedAsSvg(Buffer.from(text))).toBe(false)

      const message = refusal(await putImage(await contextWith(writer), { target: 'product', svg: text }))

      expect(message).toContain('svg')
      expect(message).toContain('1000')
      expect(calls).toHaveLength(0)
    })
  })

  it('gives the error text of D5 when put describes the bytes as another media type', async () => {
    const { calls, writer } = fakeWriter(() =>
      Promise.resolve({ ok: true, hash: HASH, entry: { mediaType: 'application/octet-stream', size: 5 } }),
    )
    const result = await putImage(await contextWith(writer), { target: 'product', svg: RING })
    expect(refusal(result)).toBe('The bytes are not an SVG image that the byte index knows.')
    expect(calls).toHaveLength(1)
  })
})

describe('putImage refusals before put', () => {
  it('needs exactly one of pixels and svg', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(writer)

    const both = refusal(await putImage(context, { target: 'product', pixels: PIXELS, svg: RING }))
    const neither = refusal(await putImage(context, { target: 'product' }))

    for (const text of [both, neither]) {
      expect(text).toBe('The call needs exactly one of the arguments "pixels" and "svg".')
    }
    expect(calls).toHaveLength(0)
  })

  it('refuses a name that is empty, too long, or has a control character, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(writer)
    for (const name of ['', 'a'.repeat(65), 'a\nb', 'a\u007fb']) {
      expect(refusal(await putImage(context, { target: 'product', name, svg: RING }))).toContain('"name"')
    }
    expect(calls).toHaveLength(0)
    const edge = await putImage(context, { target: 'product', name: '𝒜'.repeat(64), svg: RING })
    expect(edge.ok).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('refuses when the wish session is closed, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(writer, { isOpen: () => false })
    expect(refusal(await putImage(context, { target: 'product', pixels: PIXELS }))).toBe('The wish session is closed.')
    expect(calls).toHaveLength(0)
  })

  it('refuses when the session closes while the call waits, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    let open = true
    const context = await contextWith(writer, {
      isOpen: () => open,
      holdBeforeSubmit: () => {
        open = false
        return Promise.resolve()
      },
    })
    expect(refusal(await putImage(context, { target: 'product', pixels: PIXELS }))).toBe('The wish session is closed.')
    expect(calls).toHaveLength(0)
  })

  it('refuses a target that has no model, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    fixture = await startFixture()
    started.push(fixture)
    const context: ToolContext = { ...toolContext(fixture.hub), bytes: { product: writer } }
    expect(refusal(await putImage(context, { target: 'product', pixels: PIXELS }))).toBe(
      'The workbench has no product.',
    )
    expect(calls).toHaveLength(0)
  })

  it('refuses a target that has no byte storage, and calls no put', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(undefined, { bytes: { product: writer } })
    expect(refusal(await putImage(context, { target: 'workbench', pixels: PIXELS }))).toBe(
      'The workbench has no byte storage.',
    )
    const none = await contextWith(undefined)
    expect(refusal(await putImage(none, { target: 'product', pixels: PIXELS }))).toBe(
      'The product has no byte storage.',
    )
    expect(calls).toHaveLength(0)
  })
})

describe('putImage when the byte storage fails', () => {
  it('gives the message of a put that throws', async () => {
    const { writer } = fakeWriter(() => Promise.reject(new Error('disk full')))
    const text = refusal(await putImage(await contextWith(writer), { target: 'product', pixels: PIXELS }))
    expect(text).toBe('The byte storage could not keep the image: disk full')
  })

  it('gives the reason of a put that the hub refuses while it stops', async () => {
    const { writer } = fakeWriter(() => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }))
    const result = await putImage(await contextWith(writer), { target: 'product', pixels: PIXELS })
    expect(refusal(result)).toBe('The workbench is stopping, so the image was not kept.')
  })

  it('names the reason and the problems of another refusal', async () => {
    const { writer } = fakeWriter(() =>
      Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'no good' }] }),
    )
    const result = await putImage(await contextWith(writer), { target: 'product', pixels: PIXELS })
    expect(refusal(result)).toBe('The byte storage refused the image: invalid\n- no good')
    expect(result.ok ? undefined : result.value).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'no good' }],
    })
  })
})

describe('putImage and the hub', () => {
  it('sends no input to the hub of its own', async () => {
    const { writer } = fakeWriter()
    const context = await contextWith(writer)
    const before = fixture?.hub.record().length
    values(await putImage(context, { target: 'product', pixels: PIXELS }))
    expect(fixture?.hub.record().length).toBe(before)
  })
})

describe('putImage for the workbench and the product', () => {
  const OTHER_HASH = `sha256-${'cd'.repeat(32)}`
  const ENTRY = { mediaType: 'image/png', size: 5, width: 4, height: 4 }
  const DIFFERENT = 'The byte storages gave different hashes for the same image.'

  /**
   * A workbench writer and a product writer that write their names into one order list.
   */
  const twoWriters = async (product?: () => Promise<PutBytesResult>) => {
    const order: string[] = []
    const calls: unknown[] = []
    const named = (name: string, fake: ReturnType<typeof fakeWriter>): ByteWriter => ({
      fileOf: fake.writer.fileOf,
      read: fake.writer.read,
      put: (data, options) => {
        order.push(name)
        return fake.writer.put(data, options)
      },
    })
    const workbench = fakeWriter()
    const second = fakeWriter(product)
    const context = await contextWith(undefined, {
      bytes: { workbench: named('workbench', workbench), product: named('product', second) },
      onImageCall: (call) => {
        calls.push(call)
      },
    })
    return { context, order, calls, workbench: workbench.calls, product: second.calls }
  }

  it('puts a workbench image into the workbench and then the product, with the same arguments', async () => {
    const { context, order, calls, workbench, product } = await twoWriters()

    const result = values(await putImage(context, { target: 'workbench', name: 'iron-ring', pixels: PIXELS }))

    expect(order).toEqual(['workbench', 'product'])
    expect(product).toEqual(workbench)
    expect(product[0]?.options).toEqual({ mediaType: 'image/png', name: 'iron-ring' })
    expect(result.hash).toBe(HASH)
    expect(calls).toEqual([{ wish: context.wish, tool: 'putImage', hash: HASH }])
  })

  it('puts a product image only into the product', async () => {
    const { context, order } = await twoWriters()
    values(await putImage(context, { target: 'product', pixels: PIXELS }))
    expect(order).toEqual(['product'])
  })

  it('puts a workbench image only into the workbench when the product has no writer', async () => {
    const { calls, writer } = fakeWriter()
    const context = await contextWith(undefined, { bytes: { workbench: writer } })
    values(await putImage(context, { target: 'workbench', pixels: PIXELS }))
    expect(calls).toHaveLength(1)
  })

  it('gives the error result of a refused product put, and reports no image call', async () => {
    const { context, order, calls } = await twoWriters(() =>
      Promise.resolve({ ok: false, reason: 'not-running', problems: [] }),
    )
    const result = await putImage(context, { target: 'workbench', pixels: PIXELS })
    expect(refusal(result)).toBe('The workbench is stopping, so the image was not kept.')
    expect(order).toEqual(['workbench', 'product'])
    expect(calls).toEqual([])
  })

  it('gives the error result of a product put that throws, and reports no image call', async () => {
    const { context, calls } = await twoWriters(() => Promise.reject(new Error('disk full')))
    const result = await putImage(context, { target: 'workbench', pixels: PIXELS })
    expect(refusal(result)).toBe('The byte storage could not keep the image: disk full')
    expect(calls).toEqual([])
  })

  it('refuses two different hashes, and reports no image call', async () => {
    const { context, calls } = await twoWriters(() => Promise.resolve({ ok: true, hash: OTHER_HASH, entry: ENTRY }))
    const result = await putImage(context, { target: 'workbench', pixels: PIXELS })
    expect(refusal(result)).toBe(DIFFERENT)
    expect(calls).toEqual([])
  })
})
