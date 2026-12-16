import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  ASSET_FILES_ID,
  attachProblemList,
  createAssetFilesPart,
  createByteIndex,
  createCode,
  createPackages,
  createProblems,
  createStore,
  ModelError,
  packagesInputs,
  PRODUCT_ASSET_FILES_ID,
  problemsInputs,
  setAssetFilesType,
  setFilesType,
  TASKS_RESTORE,
  validateModel,
} from '@thrashplay/wishem-core'
import type { ByteIndexPart, CodeRole, Model, Problem, ProblemList } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem } from '@thrashplay/wishem-hub'
import { firstAssetPaths } from './asset-files.js'
import { withBytes } from './bytes-handler.js'
import type { BytesSource } from './bytes-handler.js'
import { createByteStore } from './byte-store.js'
import type { StoredBytes } from './byte-store.js'
import { readCodeFolders } from './code-folders.js'
import type { CodeFolders } from './code-folders.js'
import { attachCodeStorage } from './code-storage.js'
import type { CodeStorage, CodeSync } from './code-storage.js'
import { contentHash } from './content-hash.js'
import { formatProblem } from './format.js'
import { LINK_PATH } from './link-server.js'
import { readModelBytes } from './model-bytes.js'
import { attachPackageStorage, readPackageFiles } from './package-storage.js'
import type { ConstructPackages, PackageStorage } from './package-storage.js'
import type { ModelBytes } from './model-bytes.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetScan, AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { locateProblems, readModelFolder, toAbsoluteSources, withSource } from './read-model-folder.js'
import { repairCodeFolders, repairModelFolder } from './repair-code-folders.js'
import { serveHub } from './serve-hub.js'
import type { HubServer } from './serve-hub.js'

export { LINK_PATH }

export const PRODUCT_ID = 'product'
export const PRODUCT_FILES_ID = 'product-files'
export const PRODUCT_FILES_WRITER_ID = 'product-files-writer'
export const CODE_ID = 'code'
export const PRODUCT_CODE_ID = 'product-code'
export const BYTES_ID = 'bytes'
export const PRODUCT_BYTES_ID = 'product-bytes'

export interface ConstructOptions {
  folder: string
  /**
   * The folder of the product model to mount as the store `product`. It must be a different folder from `folder`.
   */
  product?: string
  /**
   * More model subsystems. The hub gets them after the stores. Default: none.
   */
  subsystems?: readonly ModelSubsystem[]
  /**
   * Default 4747. Use 0 to let the system select a port.
   */
  port?: number
  /**
   * Default: write to the terminal.
   */
  log?: (line: string) => void
  /**
   * Called when the watch of the model folder fails.
   */
  onWatchError?: (error: Error) => void
  /**
   * For tests: called when each scan of the asset files ends. `store` is `store` or `product`.
   */
  onAssetScan?: (store: string, scan: AssetScan) => void
  /**
   * For tests: called when each run of the write job of the asset files ends. `store` is `store` or `product`.
   */
  onAssetWrite?: (store: string, write: AssetWrite) => void
  /**
   * Replaces the store `product` of the hub with the result. The result has the ID `product`, and the order of the
   * hub does not change. It is not called when no product is mounted.
   */
  wrapProduct?: (store: ModelSubsystem<Model>) => ModelSubsystem<Model>
  /**
   * For tests: called when the queue of reads and writes of a storage subsystem is empty. `store` is `store` or `product`.
   */
  onStorageIdle?: (store: 'store' | 'product') => void
  /**
   * Replaces the store `store`. The last subsystem of the list has the ID `store`.
   */
  wrapStore?: (store: ModelSubsystem<Model>) => readonly ModelSubsystem[]
  /**
   * The code folders of the model (`store`, the part `code`) and of the product (`product`, the part `product-code`).
   * A folder with no code folder has no code part. `product` needs the option `product`.
   */
  code?: { readonly store?: CodeFolders; readonly product?: CodeFolders }
  /**
   * For tests: called when each job of a code storage ends.
   */
  onCodeSync?: (store: 'store' | 'product', sync: CodeSync) => void
  /**
   * For tests: a job of a code storage waits for it one time, after it prepared its writes and before it writes.
   */
  holdCodeWrite?: (store: 'store' | 'product', paths: readonly string[]) => Promise<void>
  /**
   * Runs in the task of `hub.start()`. When it is given, the link serves and the watch of each storage subsystem
   * start only after it ends. A rejection stops the start.
   */
  onStart?: (hub: Hub) => void | Promise<void>
  /**
   * Mounts the part `packages` and attaches the package storage. The storage reads and writes the package files of
   * the project root and runs the install of each change.
   */
  packages?: ConstructPackages
  /**
   * Mounts the subsystem `problems`, attaches the problem list, and gives it the problems of the storage subsystem of
   * the product under the key `model`. A client of the link cannot send `problems/set`.
   */
  problems?: boolean
}

export interface Construct {
  /**
   * For example `http://127.0.0.1:4747`.
   */
  url: string
  /**
   * For example `ws://127.0.0.1:4747/link`.
   */
  linkUrl: string
  /**
   * The hub of the construct. Its store `store` holds the model. With `product`, its store `product` holds the product model.
   */
  hub: Hub
  /**
   * The bytes API of each store: `store`, and `product` when a product is mounted.
   */
  readonly bytes: Readonly<Record<string, StoredBytes>>
  /**
   * The package storage, with the option `packages`.
   */
  readonly packageStorage?: Pick<PackageStorage, 'loaded'>
  /**
   * The problem list, with the option `problems`.
   */
  readonly problems?: ProblemList
  /**
   * Stops the hub, waits for a running read or write, and closes the servers and the watch. Gives the same promise on each call.
   */
  close(): Promise<void>
}

export const DEFAULT_PORT = 4747

const STORE_ID = 'store'

/**
 * The bytes of a store, with the entries of its byte index part now.
 */
const bytesSource = (hub: Hub, partId: string, stored: StoredBytes): BytesSource => ({
  entries: () => hub.read()[partId] as ByteIndexPart | undefined,
  read: (hash) => stored.read(hash),
})

/**
 * The path of an asset file for a line: absolute for a product, else relative to the model folder.
 */
const displayPath = (folder: string, file: string, absolute: boolean) => (absolute ? path.resolve(folder, file) : file)

/**
 * Writes to the hidden store the bytes of each asset file and of each byte file that it does not have.
 */
const keepFiles = async (folder: string, bytes: ModelBytes) => {
  const hidden = createByteStore({ folder })
  for (const [file, hash] of bytes.files) {
    if (bytes.edits.some((edit) => edit.path === file)) {
      continue
    }
    const data = new Uint8Array(await readFile(path.join(folder, file)))
    if (contentHash(data) === hash) {
      await hidden.write(data)
    }
  }
  for (const [file, hash] of bytes.byteFiles) {
    const data = new Uint8Array(await readFile(path.join(folder, file)))
    if (contentHash(data) === hash) {
      await hidden.write(data)
    }
  }
}

/**
 * Rejects with a `ModelError` when a model is not correct at the start. A problem of the product names the
 * absolute path of its file. Rejects with an `Error` when `product` is the same folder as `folder`.
 */
export const startConstruct = async (options: ConstructOptions): Promise<Construct> => {
  const { folder, port = DEFAULT_PORT } = options
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })

  if (options.product !== undefined && path.resolve(options.product) === path.resolve(folder)) {
    throw new Error('the product folder and the model folder are the same folder')
  }

  /**
   * A line that names a file keeps its text. Each other line names the product.
   */
  const nameProduct = (line: string) =>
    /^wishem: (problem|warning) in /.test(line) ? line : line.replace(/^wishem: /, 'wishem: product: ')

  const hasFolders = (folders: CodeFolders | undefined): folders is CodeFolders =>
    folders?.scripts !== undefined || folders?.views !== undefined || folders?.tests !== undefined
  const storeCode = hasFolders(options.code?.store) ? options.code.store : undefined
  const productCode = hasFolders(options.code?.product) ? options.code.product : undefined
  if (productCode !== undefined && options.product === undefined) {
    throw new Error('the code folders of a product need a product')
  }

  const readValid = async (target: string, absolute: boolean, targets?: readonly Model[]) => {
    const read = await readModelFolder(target)
    const checked = read.data === undefined ? undefined : validateModel(read.data, { targets })
    const named = (problems: Problem[]) => (absolute ? toAbsoluteSources(problems, target) : problems)
    if (checked?.ok !== true) {
      return {
        problems: named(
          checked === undefined ? read.problems : locateProblems(withSource(checked.problems, read), read),
        ),
        warnings: [],
      }
    }
    const bytes = await readModelBytes(target, checked.model)
    return {
      model: checked.model,
      bytes,
      problems: named(bytes.problems),
      warnings: named([...locateProblems(withSource(checked.warnings, read), read), ...bytes.warnings]),
    }
  }

  /**
   * The line for each asset file that changed or is missing at the start.
   */
  const fileLines = (target: string, bytes: ModelBytes, absolute: boolean) => [
    ...bytes.edits.map(
      (edit) => `${displayPath(target, edit.path, absolute)} changed while no construct ran, so its new bytes are sent`,
    ),
    ...bytes.restores.map(
      (entry) =>
        `${displayPath(target, entry.path, absolute)} does not exist, so it is written again from the hidden store`,
    ),
  ]

  const productLog = (line: string) => {
    log(nameProduct(line))
  }
  if (options.product !== undefined) {
    await repairModelFolder({ modelFolder: options.product, log: productLog })
  }
  await repairModelFolder({ modelFolder: folder, log })
  const productInitial = options.product === undefined ? undefined : await readValid(options.product, true)
  const initial = await readValid(
    folder,
    false,
    productInitial?.model === undefined ? undefined : [productInitial.model],
  )
  const problems = [...initial.problems, ...(productInitial?.problems ?? [])]
  if (problems.length > 0 || initial.model === undefined) {
    throw new ModelError(problems)
  }
  initial.warnings.forEach((warning) => {
    log(formatProblem(warning))
  })
  const first = initial.model
  const productFirst = productInitial?.model
  productInitial?.warnings.forEach((warning) => {
    log(nameProduct(formatProblem(warning)))
  })
  fileLines(folder, initial.bytes, false).forEach((line) => {
    log(`wishem: ${line}`)
  })
  if (options.product !== undefined && productInitial?.bytes !== undefined) {
    fileLines(options.product, productInitial.bytes, true).forEach((line) => {
      log(`wishem: ${line}`)
    })
  }
  await keepFiles(folder, initial.bytes)
  if (options.product !== undefined && productInitial?.bytes !== undefined) {
    await keepFiles(options.product, productInitial.bytes)
  }

  const codeTargets = [
    { id: CODE_ID, name: 'store' as const, folders: storeCode, modelFolder: folder, log },
    ...(options.product === undefined ?
      []
    : [
        {
          id: PRODUCT_CODE_ID,
          name: 'product' as const,
          folders: productCode,
          modelFolder: options.product,
          log: productLog,
        },
      ]),
  ].flatMap((target) => (target.folders === undefined ? [] : [{ ...target, folders: target.folders }]))
  const codeReads = new Map<string, Awaited<ReturnType<typeof readCodeFolders>>>()
  for (const target of codeTargets) {
    await repairCodeFolders({ folders: target.folders, modelFolder: target.modelFolder, log: target.log })
    const read = await readCodeFolders(target.folders)
    codeReads.set(target.id, read)
    for (const [key, reason] of read.held) {
      const slash = key.indexOf('/')
      const root = target.folders[key.slice(0, slash) as CodeRole] as string
      target.log(`wishem: ${path.join(root, key.slice(slash + 1))} is not kept in the state: ${reason}`)
    }
    for (const [role, reason] of read.unreadable) {
      target.log(
        `wishem: the folder ${target.folders[role] as string} cannot be read, so its code is not kept: ${reason.reason}`,
      )
    }
  }

  const packagesOptions = options.packages
  const store = createStore({ model: first, byteIndex: BYTES_ID })
  const productStore =
    productFirst === undefined || productInitial?.bytes === undefined ?
      undefined
    : createStore({ id: PRODUCT_ID, model: productFirst, byteIndex: PRODUCT_BYTES_ID })
  const mountedProduct = productStore === undefined ? undefined : (options.wrapProduct?.(productStore) ?? productStore)
  if (mountedProduct !== undefined && mountedProduct.id !== PRODUCT_ID) {
    throw new Error(
      `wrapProduct must give a subsystem with the ID "${PRODUCT_ID}", but it gave the ID "${mountedProduct.id}"`,
    )
  }
  const hub = createHub({
    subsystems: [
      createByteIndex({ id: BYTES_ID, entries: initial.bytes.entries }),
      ...(options.wrapStore?.(store) ?? [store]),
      createAssetFilesPart({ id: ASSET_FILES_ID, paths: firstAssetPaths(first, initial.bytes) }),
      ...(mountedProduct === undefined || productFirst === undefined || productInitial?.bytes === undefined ?
        []
      : [
          createByteIndex({ id: PRODUCT_BYTES_ID, entries: productInitial.bytes.entries }),
          mountedProduct,
          createAssetFilesPart({
            id: PRODUCT_ASSET_FILES_ID,
            paths: firstAssetPaths(productFirst, productInitial.bytes),
          }),
        ]),
      ...codeTargets.map((target) => createCode({ id: target.id, files: codeReads.get(target.id)?.files })),
      ...(packagesOptions === undefined ?
        []
      : [
          createPackages({
            files: readPackageFiles(packagesOptions.root),
            install: packagesOptions.first.install,
            installed: packagesOptions.first.installed,
          }),
        ]),
      ...(options.problems === true ? [createProblems()] : []),
      ...(options.subsystems ?? []),
    ],
    onError: (error) => {
      log(`wishem: a listener failed: ${error instanceof Error ? error.message : String(error)}`)
    },
  })
  const problemList =
    options.problems === true ?
      attachProblemList(hub, {
        onRefused: (key, refused) => {
          log(
            `wishem: the problems panel refused the problems of ${key}: ${refused.map((problem) => problem.message).join('; ')}`,
          )
        },
      })
    : undefined
  const storages: ModelFolderStorage[] = [
    attachModelFolderStorage({
      folder,
      hub,
      first,
      log,
      onWatchError: options.onWatchError,
      targets: options.product === undefined ? undefined : () => [hub.read()[PRODUCT_ID] as Model],
      byteIndex: BYTES_ID,
      firstBytes: initial.bytes,
      assetFilesPart: ASSET_FILES_ID,
      onAssetScan: (scan) => options.onAssetScan?.(STORE_ID, scan),
      onAssetWrite: (write) => options.onAssetWrite?.(STORE_ID, write),
      onIdle: () => options.onStorageIdle?.(STORE_ID),
    }),
  ]
  const codeStorages: CodeStorage[] = []
  const packageStorages: PackageStorage[] = []
  const closeStorages = () =>
    Promise.all([...storages, ...codeStorages, ...packageStorages].map((storage) => storage.close()))
  if (options.product !== undefined && productFirst !== undefined && productInitial?.bytes !== undefined) {
    try {
      storages.push(
        attachModelFolderStorage({
          folder: options.product,
          hub,
          first: productFirst,
          log: (line) => {
            log(nameProduct(line))
          },
          onWatchError: options.onWatchError,
          storeId: PRODUCT_ID,
          subsystemIds: { input: PRODUCT_FILES_ID, output: PRODUCT_FILES_WRITER_ID },
          absoluteSources: true,
          byteIndex: PRODUCT_BYTES_ID,
          firstBytes: productInitial.bytes,
          assetFilesPart: PRODUCT_ASSET_FILES_ID,
          onAssetScan: (scan) => options.onAssetScan?.(PRODUCT_ID, scan),
          onAssetWrite: (write) => options.onAssetWrite?.(PRODUCT_ID, write),
          onIdle: () => options.onStorageIdle?.(PRODUCT_ID),
          ...(problemList === undefined ?
            {}
          : {
              onProblems: (rows) => {
                void problemList.set('model', rows)
              },
            }),
        }),
      )
    } catch (error) {
      await closeStorages()
      throw error
    }
  }

  try {
    for (const target of codeTargets) {
      codeStorages.push(
        attachCodeStorage({
          hub,
          id: target.id,
          folders: target.folders,
          modelFolder: target.modelFolder,
          first: codeReads.get(target.id) as NonNullable<ReturnType<typeof codeReads.get>>,
          log: target.log,
          onSync: (sync) => options.onCodeSync?.(target.name, sync),
          holdWrite:
            options.holdCodeWrite === undefined ?
              undefined
            : (paths) => options.holdCodeWrite?.(target.name, paths) ?? Promise.resolve(),
        }),
      )
    }
  } catch (error) {
    await closeStorages()
    throw error
  }
  if (packagesOptions !== undefined) {
    try {
      packageStorages.push(
        attachPackageStorage({
          hub,
          root: packagesOptions.root,
          modelFolder: folder,
          workspaceText: packagesOptions.workspaceText,
          npmrcText: packagesOptions.npmrcText,
          install: packagesOptions.install,
          holdInstall: packagesOptions.holdInstall,
          onJob: packagesOptions.onJob,
          onSync: packagesOptions.onSync,
          log,
        }),
      )
    } catch (error) {
      await closeStorages()
      throw error
    }
  }
  const refusedInputs = [
    TASKS_RESTORE,
    setAssetFilesType(ASSET_FILES_ID),
    ...(options.product === undefined ? [] : [setAssetFilesType(PRODUCT_ASSET_FILES_ID)]),
    ...codeTargets.map((target) => setFilesType(target.id)),
    ...(problemList === undefined ? [] : [problemsInputs.set({ key: 'model', problems: [] }).type]),
    ...(packagesOptions === undefined ?
      []
    : [
        packagesInputs.setFiles({}).type,
        packagesInputs.lock({ lockfile: null, basis: { workbench: null, product: null } }).type,
        packagesInputs.report({ install: { status: 'needed' }, installed: { workbench: {}, product: {} } }).type,
      ]),
  ]

  const stopHub = () => {
    if (hub.status === 'running') {
      hub.stop()
    }
  }

  const sources: BytesSource[] = storages.flatMap((storage, index) =>
    storage.bytes === undefined ? [] : [bytesSource(hub, index === 0 ? BYTES_ID : PRODUCT_BYTES_ID, storage.bytes)],
  )
  const handleRequest = withBytes(sources)

  let server: HubServer
  if (options.onStart === undefined) {
    try {
      server = await serveHub(hub, { port, handleRequest, refusedInputs })
    } catch (error) {
      await closeStorages()
      throw error
    }
    hub.start()
  } else {
    hub.start()
    try {
      await options.onStart(hub)
      server = await serveHub(hub, { port, handleRequest, refusedInputs })
    } catch (error) {
      stopHub()
      await closeStorages()
      throw error
    }
  }

  try {
    ;[...storages, ...codeStorages, ...packageStorages].forEach((storage) => {
      storage.watch()
    })
  } catch (error) {
    stopHub()
    await closeStorages()
    await server.close()
    throw error
  }

  let closing: Promise<void> | undefined

  return {
    url: server.url,
    linkUrl: server.linkUrl,
    hub,
    ...(packageStorages.length === 0 ? {} : { packageStorage: packageStorages[0] }),
    ...(problemList === undefined ? {} : { problems: problemList }),
    bytes: Object.fromEntries(
      storages.flatMap((storage, index) =>
        storage.bytes === undefined ? [] : [[index === 0 ? STORE_ID : PRODUCT_ID, storage.bytes] as const],
      ),
    ),
    close: () => {
      closing ??= (async () => {
        problemList?.close()
        const storagesClosed = closeStorages()
        if (hub.status === 'running') {
          hub.stop()
        }
        await storagesClosed
        await server.close()
      })()
      return closing
    },
  }
}
