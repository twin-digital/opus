import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { toNodeHandler } from '@modelcontextprotocol/node'
import type { Hub } from '@thrashplay/wishem-hub'
import type { StageType } from '@thrashplay/wishem-image-pipeline'
import type { PipelineHistory } from '@thrashplay/wishem-image-pipeline/node'
import { PACKAGES_ID } from '@thrashplay/wishem-core'
import { checkAccess } from './access.js'
import { createCodeChecker } from './check/checker.js'
import type { CodeCheckerOptions } from './check/checker.js'
import { GUIDE_FOLDER } from './guide.js'
import { createMcpServer } from './mcp.js'
import { createSessionRegistry } from './sessions.js'
import { addProps, CODE_NEW_SOURCE, newCode } from './tools/new-code.js'
import type { AddPropsArgs, AddPropsOutcome, NewCodeArgs, NewCodeOutcome } from './tools/new-code.js'
import { CODE_EDITOR_SOURCE, saveCode } from './tools/save-code.js'
import type { SaveCodeArgs, SaveCodeOutcome } from './tools/save-code.js'
import { closePlayTest, createPlayTestRunner } from './tools/play-test.js'
import type { WishSession } from './sessions.js'
import type {
  ByteWriter,
  GameReader,
  ImageCall,
  PackageView,
  PlayTestOptions,
  ProjectFolder,
  Target,
  TargetFolders,
} from './tools/types.js'

export { WishSessionError } from './sessions.js'
export type { WishSession } from './sessions.js'

export interface ToolServerOptions {
  hub: Hub
  /**
   * The store of each target. Default: `{ workbench: 'store', product: 'product' }`.
   */
  stores?: Readonly<Record<Target, string>>
  folders: Readonly<Partial<Record<Target, TargetFolders>>>
  /**
   * The byte storage of each target. A target with no entry has no byte storage.
   */
  bytes?: Readonly<Partial<Record<Target, ByteWriter>>>
  /**
   * The part of the byte index of each target. Default: `{ workbench: 'bytes', product: 'product-bytes' }`.
   */
  byteIndexes?: Readonly<Record<Target, string>>
  /**
   * The code part of each target. Default: `{ workbench: 'code', product: 'product-code' }`.
   */
  codeParts?: Readonly<Record<Target, string>>
  /**
   * Default 0: the system selects a port.
   */
  port?: number
  /**
   * Default: `guide/` of the package.
   */
  guideFolder?: string
  /**
   * The packages of the project. Default: none.
   */
  packages?: PackageView
  /**
   * The project folder of an installed workbench. Default: none, and the project file tools give an error.
   */
  project?: ProjectFolder
  /**
   * The launcher of the play-tests. Default: none, and `playTest` gives an error.
   */
  playTest?: PlayTestOptions
  /**
   * The reader of `play`. Default: none, and `readGame` gives an error.
   */
  game?: GameReader
  /**
   * The stage types of the workbench now, for the pipeline tools. Default: none.
   */
  stageTypes?: () => readonly StageType[]
  /**
   * The earlier states of the image assets, for the history tools. Default: none.
   */
  history?: PipelineHistory
  /**
   * For tests only: the limit of one install, in ms from `packages/add`. Default 360000.
   */
  installLimitMs?: number
  /**
   * For tests only: the limit of one call of `addPackage`, in ms. Default 240000.
   */
  callLimitMs?: number
  /**
   * For tests only: the options of the code checker.
   */
  checker?: CodeCheckerOptions
  /**
   * For tests only: a call waits for this promise before it sends its input.
   */
  holdBeforeSubmit?: (tool: string) => Promise<void>
  /**
   * Called after a tool keeps an image in a byte storage. Default: none.
   */
  onImageCall?: (call: ImageCall) => void
}

export interface ToolServer {
  /**
   * For example `http://127.0.0.1:40123/mcp`.
   */
  readonly url: string
  /**
   * Throws `WishSessionError` for a wish ID that is not correct, a wish ID that an open session has, or a closed server.
   */
  openSession(wish: string): WishSession
  /**
   * Writes the code file of a script or a view for a person, after a check. See `saveCode`.
   */
  saveCode(args: SaveCodeArgs): Promise<SaveCodeOutcome>
  /**
   * Writes a new script or view of a product type, with its sidecar. See `newCode`.
   */
  newCode(args: NewCodeArgs): Promise<NewCodeOutcome>
  /**
   * Adds the props of fields to a sidecar of the product. See `addProps`.
   */
  addProps(args: AddPropsArgs): Promise<AddPropsOutcome>
  /**
   * Closes each session, stops to listen, and releases the port. Gives the same promise on each call.
   */
  close(): Promise<void>
}

const DEFAULT_STORES = { workbench: 'store', product: 'product' } as const
const DEFAULT_BYTE_INDEXES = { workbench: 'bytes', product: 'product-bytes' } as const
const DEFAULT_CODE_PARTS = { workbench: 'code', product: 'product-code' } as const

/**
 * Rejects when the server cannot listen.
 */
export const startToolServer = async (options: ToolServerOptions): Promise<ToolServer> => {
  const stores = options.stores ?? DEFAULT_STORES
  const byteIndexes = options.byteIndexes ?? DEFAULT_BYTE_INDEXES
  const codeParts = options.codeParts ?? DEFAULT_CODE_PARTS
  const guideFolder = options.guideFolder ?? GUIDE_FOLDER
  let url = ''
  const checker = createCodeChecker(options.checker)
  const playTests = options.playTest === undefined ? undefined : createPlayTestRunner(options.playTest)
  const editorPort = options.hub.attach({ id: CODE_EDITOR_SOURCE, kind: 'input' })
  const newCodePort = options.hub.attach({ id: CODE_NEW_SOURCE, kind: 'input' })
  let open = true
  const sessions = createSessionRegistry(options.hub, () => url, { stores, codeParts, folders: options.folders })

  const handler = createMcpHandler(
    (context) => {
      const wish = context.authInfo?.extra?.wish
      const session = typeof wish === 'string' ? sessions.get(wish) : undefined
      if (session === undefined) {
        throw new Error('The wish session is closed.')
      }
      return createMcpServer({
        port: session.port,
        wish: session.wish,
        setAnswer: (answer) => {
          session.setAnswer(answer, options.hub.record().at(-1)?.seq ?? 0)
        },
        stores,
        folders: options.folders,
        bytes: options.bytes ?? {},
        byteIndexes,
        codeParts,
        guideFolder,
        ...(options.packages === undefined ? {} : { packages: options.packages }),
        ...(options.project === undefined ? {} : { project: options.project }),
        packagesPart: PACKAGES_ID,
        ...(playTests === undefined ? {} : { playTest: playTests }),
        ...(options.game === undefined ? {} : { game: options.game }),
        ...(options.stageTypes === undefined ? {} : { stageTypes: options.stageTypes }),
        ...(options.history === undefined ? {} : { history: options.history }),
        checker,
        whenClosed: session.whenClosed,
        session: session.state,
        ...(options.installLimitMs === undefined ? {} : { installLimitMs: options.installLimitMs }),
        ...(options.callLimitMs === undefined ? {} : { callLimitMs: options.callLimitMs }),
        isOpen: session.isOpen,
        onCall: session.addCall,
        record: () => options.hub.record(),
        ...(options.holdBeforeSubmit === undefined ? {} : { holdBeforeSubmit: options.holdBeforeSubmit }),
        ...(options.onImageCall === undefined ? {} : { onImageCall: options.onImageCall }),
      })
    },
    { legacy: 'stateless', onerror: () => undefined },
  )
  const handle = toNodeHandler(handler, { onerror: () => undefined })

  const server = createServer((req, res) => {
    if (checkAccess(sessions, (server.address() as AddressInfo).port, req, res) === undefined) {
      return
    }
    if (new URL(req.url ?? '/', 'http://127.0.0.1').pathname !== '/mcp') {
      res.writeHead(404).end()
      return
    }
    void handle(req, res)
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`

  let closing: Promise<void> | undefined
  const close = () => {
    closing ??= (async () => {
      open = false
      editorPort.close()
      newCodePort.close()
      let checkerError: unknown
      let hasCheckerError = false
      await sessions.closeAll()
      if (playTests !== undefined) {
        await closePlayTest(playTests)
      }
      try {
        await checker.close()
      } catch (error) {
        checkerError = error
        hasCheckerError = true
      }
      await handler.close()
      server.closeAllConnections()
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve()
        })
      })
      if (hasCheckerError) {
        throw checkerError
      }
    })()
    return closing
  }

  const codeContext = (port: typeof editorPort) => ({
    port,
    stores,
    folders: options.folders,
    codeParts,
    session: {},
    checker,
    isOpen: () => open,
    ...(options.holdBeforeSubmit === undefined ? {} : { holdBeforeSubmit: options.holdBeforeSubmit }),
  })

  return {
    url,
    openSession: (wish) => sessions.open(wish),
    saveCode: (args) => saveCode(codeContext(editorPort), args),
    newCode: (args) => newCode(codeContext(newCodePort), args),
    addProps: (args) => addProps(codeContext(newCodePort), args),
    close,
  }
}
