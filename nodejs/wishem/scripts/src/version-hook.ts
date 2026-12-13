/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { basename, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

let registered = false

type OnRead = (file: string, content: string | Uint8Array) => void

/**
 * The listener of each load, by the query of its addresses.
 */
const listeners = new Map<string, OnRead>()

/**
 * Gives `onRead` the content of each file that the load of `token` reads, until the call of the result.
 */
export const onLoadRead = (token: number, onRead: OnRead): (() => void) => {
  const query = `?load=${String(token)}`
  listeners.set(query, onRead)
  return () => {
    listeners.delete(query)
  }
}

const folderOf = (url: string): string | undefined => {
  try {
    return url.startsWith('file:') ? dirname(fileURLToPath(url)) : undefined
  } catch {
    return undefined
  }
}

/**
 * A `.ts` file of a load under `node_modules`, with its types stripped. Node.js strips no type there.
 */
const strippedLoad = (url: string) => {
  const path = url.startsWith('file:') && url.includes('?load=') ? fileURLToPath(url) : ''
  return path.endsWith('.ts') && path.split(sep).includes('node_modules') ?
      { format: 'module' as const, source: stripTypeScriptTypes(readFileSync(path, 'utf8')), shortCircuit: true }
    : undefined
}

/**
 * Registers, once for the process, a resolve hook that gives a file in the folder of its parent the query `load`
 * of the parent. Thus the helper files of a code file that a load imports are new modules for that load.
 * Its load hook serves `onLoadRead`.
 */
export const registerVersionHook = (): void => {
  if (registered) {
    return
  }
  registered = true
  registerHooks({
    resolve: (specifier, context, next) => {
      const resolved = next(specifier, context)
      const parent = context.parentURL
      if (parent?.includes('?load=') !== true) {
        return resolved
      }
      const query = new URL(parent).search
      if (!/^\?load=\d+$/.test(query) || resolved.url.includes('?') || folderOf(resolved.url) !== folderOf(parent)) {
        return resolved
      }
      return { ...resolved, url: `${resolved.url}${query}` }
    },
    load: (url, context, next) => {
      const loaded = strippedLoad(url) ?? next(url, context)
      const query = url.indexOf('?')
      const onRead = query === -1 ? undefined : listeners.get(url.slice(query))
      const { source } = loaded
      if (onRead !== undefined && source != null && url.startsWith('file:')) {
        const content = typeof source === 'string' || ArrayBuffer.isView(source) ? source : new Uint8Array(source)
        onRead(basename(fileURLToPath(url)), content as string | Uint8Array)
      }
      return loaded
    },
  })
}
