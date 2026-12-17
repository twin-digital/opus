// The routes `POST /@wishem/code/save`, `/new`, and `/props` of the workbench process.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  AddPropsArgs,
  AddPropsOutcome,
  NewCodeArgs,
  NewCodeOutcome,
  SaveCodeArgs,
  SaveCodeOutcome,
} from '@thrashplay/wishem-agent'
import type { Plugin } from 'vite'
import { readBody } from './secret-routes.ts'

export const CODE_SAVE_PATH = '/@wishem/code/save'
export const CODE_NEW_PATH = '/@wishem/code/new'
export const CODE_PROPS_PATH = '/@wishem/code/props'

const MAX_BODY_BYTES = 2 * 1024 * 1024
const FOREIGN = 'The request is not from the page of the workbench.'
const NOT_ALLOWED = 'The method is not allowed.'
const MAX_FIELDS = 1000
const NOT_SHAPE = 'The body is not { "target": "product" | "workbench", "path", "code", "base" } with strings.'
const NOT_SHAPE_NEW = 'The body is not { "kind": "script" | "view", "componentType", "name" } with strings.'
const NOT_SHAPE_PROPS = `The body is not { "path": string, "fields": string[] } with at most ${String(MAX_FIELDS)} fields.`

export interface CodeRoutesOptions {
  /**
   * The origin of the page, for example `http://127.0.0.1:5173`. Read at each request.
   */
  pageOrigin: () => string
}

export interface CodeCalls {
  save: (args: SaveCodeArgs) => Promise<SaveCodeOutcome>
  newCode: (args: NewCodeArgs) => Promise<NewCodeOutcome>
  addProps: (args: AddPropsArgs) => Promise<AddPropsOutcome>
}

const answer = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  if (response.destroyed || response.headersSent) {
    return
  }
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...(status === 200 ? {} : { Connection: 'close' }),
    ...headers,
  })
  response.end(JSON.stringify(body))
}

const refuse = (response: ServerResponse, status: number, error: string, headers?: Record<string, string>) => {
  answer(response, status, { error }, headers)
}

const hostOf = (origin: string): string | undefined => {
  try {
    return new URL(origin).host
  } catch {
    return undefined
  }
}

const objectOf = (body: string): Record<string, unknown> | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return undefined
  }
  return parsed as Record<string, unknown>
}

/**
 * Gives the arguments of a save, or `undefined` when the body is not of the shape.
 */
const saveArgsOf = (body: string): SaveCodeArgs | undefined => {
  const { target, path, code, base } = objectOf(body) ?? {}
  if ((target !== 'product' && target !== 'workbench') || typeof path !== 'string') {
    return undefined
  }
  if (typeof code !== 'string' || typeof base !== 'string') {
    return undefined
  }
  return { target, path, code, base }
}

const newArgsOf = (body: string): NewCodeArgs | undefined => {
  const { kind, componentType, name } = objectOf(body) ?? {}
  if ((kind !== 'script' && kind !== 'view') || typeof componentType !== 'string' || typeof name !== 'string') {
    return undefined
  }
  return { kind, componentType, name }
}

const propsArgsOf = (body: string): AddPropsArgs | undefined => {
  const { path, fields } = objectOf(body) ?? {}
  if (typeof path !== 'string' || !Array.isArray(fields) || fields.length > MAX_FIELDS) {
    return undefined
  }
  if (!fields.every((field): field is string => typeof field === 'string')) {
    return undefined
  }
  return { path, fields }
}

interface Route {
  shape: string
  run: (body: string) => Promise<unknown> | undefined
}

/**
 * Makes the handler of the routes `POST /@wishem/code/save`, `/new`, and `/props`. A good body calls the function of the
 * route and gets 200 with the outcome as JSON. The handler gives `false`, and answers nothing, for a different path.
 *
 * Only the exact origin and host of the page can use a route. A refusal writes nothing.
 */
export const createCodeRoutes = (calls: CodeCalls, options: CodeRoutesOptions) => {
  const routes: Record<string, Route> = {
    [CODE_SAVE_PATH]: {
      shape: NOT_SHAPE,
      run: (text) => {
        const args = saveArgsOf(text)
        return args === undefined ? undefined : calls.save(args)
      },
    },
    [CODE_NEW_PATH]: {
      shape: NOT_SHAPE_NEW,
      run: (text) => {
        const args = newArgsOf(text)
        return args === undefined ? undefined : calls.newCode(args)
      },
    },
    [CODE_PROPS_PATH]: {
      shape: NOT_SHAPE_PROPS,
      run: (text) => {
        const args = propsArgsOf(text)
        return args === undefined ? undefined : calls.addProps(args)
      },
    },
  }

  const handle = async (request: IncomingMessage, response: ServerResponse, route: Route) => {
    if ((request.method ?? '') !== 'POST') {
      refuse(response, 405, NOT_ALLOWED, { Allow: 'POST' })
      return
    }
    const pageOrigin = options.pageOrigin()
    if (request.headers.host !== hostOf(pageOrigin) || request.headers.origin !== pageOrigin) {
      refuse(response, 403, FOREIGN)
      return
    }
    const tooLarge = () => {
      refuse(response, 413, `The body has more than ${String(MAX_BODY_BYTES)} bytes.`)
    }
    const length = request.headers['content-length']
    if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
      tooLarge()
      return
    }
    const body = await readBody(request, MAX_BODY_BYTES)
    if (body.kind === 'gone') {
      return
    }
    if (body.kind === 'large') {
      tooLarge()
      return
    }
    const call = route.run(body.text)
    if (call === undefined) {
      refuse(response, 400, route.shape)
      return
    }
    answer(response, 200, await call)
  }

  return async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    let pathname: string
    try {
      pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    } catch {
      return false
    }
    if (!Object.hasOwn(routes, pathname)) {
      return false
    }
    const route = routes[pathname]
    request.on('error', () => undefined)
    response.on('error', () => undefined)
    try {
      await handle(request, response, route)
    } catch {
      if (response.headersSent) {
        response.destroy()
      } else {
        refuse(response, 500, 'The call failed.')
      }
    }
    return true
  }
}

/**
 * A Vite plugin that answers the routes of the code in the page server.
 */
export const codePlugin = (calls: CodeCalls, options: CodeRoutesOptions): Plugin => {
  const handle = createCodeRoutes(calls, options)
  return {
    name: 'wishem-code-save',
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        handle(request, response).then(
          (handled) => {
            if (!handled) {
              next()
            }
          },
          () => {
            response.destroy()
          },
        )
      })
    },
  }
}
