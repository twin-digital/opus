import { useSyncExternalStore } from 'react'

export type SecretsStatus = 'loading' | 'ready' | 'error'

export type SecretOutcome = { ok: true } | { ok: false; error: string }

interface SecretsState {
  status: SecretsStatus
  /**
   * The path of the store file.
   */
  file: string | undefined
  /**
   * The names of the stored secrets. Never a value.
   */
  names: readonly string[]
  error: string | undefined
}

export interface SecretsApi extends SecretsState {
  save: (name: string, value: string) => Promise<SecretOutcome>
  remove: (name: string) => Promise<SecretOutcome>
}

const ROUTE = '/@wishem/secrets'
const UNREACHABLE = 'The secret store cannot be reached.'

const LOADING: SecretsState = { status: 'loading', file: undefined, names: [], error: undefined }

let state: SecretsState = LOADING
let snapshot: SecretsApi
let users = 0
let sequence = 0
const listeners = new Set<() => void>()

const set = (next: SecretsState) => {
  state = next
  snapshot = { ...state, save, remove }
  for (const listener of listeners) {
    listener()
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const namesOf = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((name) => typeof name === 'string') ? value : undefined

const bodyOf = async (response: Response): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await response.json()
    return isRecord(body) ? body : {}
  } catch {
    return {}
  }
}

const errorOf = (body: Record<string, unknown>): string => (typeof body.error === 'string' ? body.error : UNREACHABLE)

/**
 * Reads the names. A late answer of an older read is dropped.
 */
const read = async (): Promise<void> => {
  const mine = ++sequence
  try {
    const response = await fetch(ROUTE, { cache: 'no-store' })
    const body = await bodyOf(response)
    if (mine !== sequence) {
      return
    }
    const names = namesOf(body.names)
    if (response.ok && names !== undefined && typeof body.file === 'string') {
      set({ status: 'ready', file: body.file, names, error: undefined })
    } else {
      set({ status: 'error', file: undefined, names: [], error: errorOf(body) })
    }
  } catch {
    if (mine === sequence) {
      set({ status: 'error', file: undefined, names: [], error: UNREACHABLE })
    }
  }
}

/**
 * Sends one change. It keeps no value after the request.
 */
const change = async (name: string, init: RequestInit): Promise<SecretOutcome> => {
  try {
    const response = await fetch(`${ROUTE}/${encodeURIComponent(name)}`, init)
    const body = await bodyOf(response)
    const names = namesOf(body.names)
    if (!response.ok || names === undefined) {
      return { ok: false, error: errorOf(body) }
    }
    sequence++
    set({ ...state, status: 'ready', names, error: undefined })
    void read()
    return { ok: true }
  } catch {
    return { ok: false, error: UNREACHABLE }
  }
}

const save = (name: string, value: string): Promise<SecretOutcome> =>
  change(name, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  })

const remove = (name: string): Promise<SecretOutcome> => change(name, { method: 'DELETE' })

const onFocus = () => {
  void read()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (users++ === 0) {
    set(LOADING)
    window.addEventListener('focus', onFocus)
    void read()
  }
  return () => {
    listeners.delete(listener)
    if (--users === 0) {
      sequence++
      window.removeEventListener('focus', onFocus)
      set(LOADING)
    }
  }
}

snapshot = { ...state, save, remove }

/**
 * The shared secret store of the page: the file, the names, and the state of the read. It reads at the first use, on
 * the `focus` event of the window, and after each change. It never holds a value.
 */
export const useSecrets = (): SecretsApi => useSyncExternalStore(subscribe, () => snapshot)
