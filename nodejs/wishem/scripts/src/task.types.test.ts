import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type { EachImage, EachImageOptions, ImageListItem, ImageResult } from './index.js'
import { task, type Task, type TaskBytes, type TaskContext, type TaskFetch, type TaskResponse } from './task.js'
import type { CustomEvent, Script, ScriptEvent } from './types.js'

interface Props {
  readonly title: string | undefined
  readonly image: string | undefined
}

interface Refs {
  readonly target: { readonly name: string | undefined }
}

// The shape of the generated `Handlers` type.
type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>

type KeyedHandlers<Custom extends string = never> = Script<Props, Custom, Refs, 'fake-image'>

describe('the types of a task', () => {
  it('types the props, the event, the refs, and the context', () => {
    const script = {
      generate: task(async (props, context) => {
        expectTypeOf(props).toEqualTypeOf<Readonly<Props>>()
        expectTypeOf(context).toEqualTypeOf<TaskContext<CustomEvent<'generate'>, Refs>>()
        expectTypeOf(context.event.type).toEqualTypeOf<'generate'>()
        expectTypeOf(context.ref('target')).toEqualTypeOf<Readonly<Refs['target']> | undefined>()
        expectTypeOf(context.bytes).toEqualTypeOf<TaskBytes>()
        expectTypeOf(context.signal.aborted).toBeBoolean()
        expectTypeOf(context.progress).toBeFunction()
        return { image: await context.bytes.put(new Uint8Array(), 'image/png') }
      }),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toExtend<Task<Props, CustomEvent<'generate'>, Refs>>()
  })

  it('accepts a task in a Script for an event and for a custom name', () => {
    const script = {
      start: task(() => Promise.resolve(undefined)),
      'time/advance': task((_props, { event }) => {
        expectTypeOf(event).toEqualTypeOf<Extract<ScriptEvent, { type: 'time/advance' }>>()
        return Promise.resolve(undefined)
      }),
      generate: task(() => Promise.resolve({ title: 'made' })),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('rejects a result with a prop that Props does not have', () => {
    const wrong = {
      // @ts-expect-error -- `other` is not a prop
      generate: task(() => Promise.resolve({ other: 1 })),
    } satisfies Handlers<'generate'>
    expectTypeOf(wrong).toBeObject()
  })
})

describe('the declared secrets of a task', () => {
  it('types context.secrets by the declared names', () => {
    const script = {
      generate: task(async (_props, context) => {
        expectTypeOf(context).toEqualTypeOf<TaskContext<CustomEvent<'generate'>, Refs, 'fake-image'>>()
        expectTypeOf(context.secrets).toEqualTypeOf<Readonly<Record<'fake-image', string>>>()
        expectTypeOf(context.secrets['fake-image']).toBeString()
        // @ts-expect-error -- `other` is not a declared secret
        void context.secrets.other
        await Promise.resolve()
        return undefined
      }),
    } satisfies KeyedHandlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('gives a script with no declared secret a context with no key', () => {
    const script = {
      generate: task((_props, context) => {
        expectTypeOf(context.secrets).toEqualTypeOf<Readonly<Record<never, string>>>()
        // @ts-expect-error -- the script declares no secret
        void context.secrets['fake-image']
        return Promise.resolve(undefined)
      }),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('gives a pure handler no secrets', () => {
    const script = {
      generate: (_props, context) => {
        // @ts-expect-error -- ScriptContext has no secrets
        void context.secrets
        return undefined
      },
    } satisfies KeyedHandlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })
})

describe('the new assets of a task', () => {
  it('accepts a task with newId and newAssets', () => {
    const script = {
      generate: task(async (_props, { newId }) => {
        expectTypeOf(newId).toEqualTypeOf<(kind: 'asset' | 'component') => string>()
        const hash = await Promise.resolve('H1')
        return {
          newAssets: [
            { id: newId('asset'), components: [{ id: newId('component'), type: 'ct_1', fields: { fld_1: hash } }] },
          ],
        }
      }),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('accepts new assets beside props and through', () => {
    const script = {
      generate: task((_props, { newId }) => {
        const id = newId('asset')
        return Promise.resolve({
          title: id,
          through: { target: { name: id } },
          newAssets: [{ id, product: true, enabled: false, components: [] }],
        })
      }),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('accepts new assets of a script with untyped props', () => {
    const script: Script = {
      start: task((_props, { newId }) => Promise.resolve({ newAssets: [{ id: newId('asset'), components: [] }] })),
    }
    expectTypeOf(script.start).not.toBeAny()
  })

  it('rejects a new asset with no components', () => {
    const wrong = {
      // @ts-expect-error -- a new asset has `components`
      generate: task(() => Promise.resolve({ newAssets: [{ id: 'a_1' }] })),
    } satisfies Handlers<'generate'>
    expectTypeOf(wrong).toBeObject()
  })

  it('rejects a product that is not a boolean', () => {
    const wrong = {
      // @ts-expect-error -- `product` is a boolean
      generate: task(() => Promise.resolve({ newAssets: [{ id: 'a_1', product: 'yes', components: [] }] })),
    } satisfies Handlers<'generate'>
    expectTypeOf(wrong).toBeObject()
  })

  it('gives a pure handler no newId', () => {
    const script = {
      generate: (_props, context) => {
        // @ts-expect-error -- ScriptContext has no newId
        void context.newId
        return undefined
      },
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })
})

// The shape of a helper file of a script folder.
const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()

describe('the fetch of a task', () => {
  it('gives a task a fetch in its context', () => {
    const script = {
      generate: task(async (_props, { fetch, bytes }) => ({
        image: await bytes.put(new Uint8Array(await (await fetch('a')).arrayBuffer()), 'image/png'),
      })),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('passes to a helper with a TaskFetch parameter', () => {
    const script = {
      generate: task(async (_props, { fetch }) => {
        await download(fetch, 'a')
        return undefined
      }),
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })

  it('accepts the global fetch of Node.js', () => {
    const own: TaskFetch = globalThis.fetch
    expectTypeOf(own).returns.toEqualTypeOf<Promise<TaskResponse>>()
    expectTypeOf<TaskResponse>().toEqualTypeOf<Response>()
  })

  it('gives a pure handler no fetch', () => {
    const script = {
      generate: (_props, context) => {
        // @ts-expect-error -- ScriptContext has no fetch
        void context.fetch
        return undefined
      },
    } satisfies Handlers<'generate'>
    expectTypeOf(script.generate).toBeFunction()
  })
})

// The item type of the generated `Props` of an `image-list` field.
interface Item {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

interface ListProps {
  readonly images: readonly Item[] | undefined
}

interface ListRefs {
  readonly target: { readonly images: readonly Item[] | undefined }
}

type ListHandlers = Script<ListProps, never, ListRefs>

describe('the types of eachImage', () => {
  it('has the item type of the generated Props of an image-list field', () => {
    expectTypeOf<ImageListItem>().toEqualTypeOf<Item>()
    expectTypeOf<TaskContext['eachImage']>().toEqualTypeOf<EachImage>()
    expectTypeOf<Parameters<EachImage>[2]>().toEqualTypeOf<EachImageOptions | undefined>()
    expectTypeOf<ReturnType<Parameters<EachImage>[1]>>().toEqualTypeOf<ImageResult | Promise<ImageResult>>()
  })

  it('accepts a task that pushes a list', () => {
    const script = {
      changed: task(async ({ images }, { eachImage }) => ({
        through: { target: { images: await eachImage(images, () => ({ notes: { seen: true } })) } },
      })),
    } satisfies ListHandlers
    expectTypeOf(script.changed).toBeFunction()
  })

  it('rejects a result with a hash for an image', () => {
    const script = {
      changed: task(async ({ images }, { eachImage }) => {
        // @ts-expect-error -- `image` is bytes, not a hash
        await eachImage(images, () => ({ image: 'H1' }))
        return undefined
      }),
    } satisfies ListHandlers
    expectTypeOf(script.changed).toBeFunction()
  })

  it('gives a pure handler no eachImage', () => {
    const script = {
      changed: (_props, context) => {
        // @ts-expect-error -- ScriptContext has no eachImage
        void context.eachImage
        return undefined
      },
    } satisfies ListHandlers
    expectTypeOf(script.changed).toBeFunction()
  })
})

const fixtureDir = fileURLToPath(new URL('../task-types-fixture/', import.meta.url))
const packageDir = fileURLToPath(new URL('../', import.meta.url))

describe('a project with the DOM library', () => {
  it('gives a task the global AbortSignal and a fetch that gives the global Response', () => {
    const config = ts.getParsedCommandLineOfConfigFile(`${fixtureDir}tsconfig.json`, undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
      },
    })
    if (!config) {
      throw new Error('The fixture config is not readable.')
    }
    const program = ts.createProgram({ rootNames: config.fileNames, options: config.options })
    const errors = ts
      .getPreEmitDiagnostics(program)
      .filter((diagnostic) => diagnostic.file?.fileName.startsWith(packageDir) ?? true)
      .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    expect(errors).toEqual([])
  }, 30_000) // A full program build is slow on a loaded CI runner.
})
