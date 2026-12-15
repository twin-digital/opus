import { storeInputs, type Id, type StoreInputs } from '@thrashplay/wishem-core'
import { PIPELINE_FIELDS } from './ids.js'

const missing = (name: string) => () => Promise.reject(new Error(`The host has no ${name}.`))

export type Input = ReturnType<StoreInputs['removeEntity']>

export type Plan =
  | {
      readonly ok: true
      /**
       * The hashes that the workbench byte storage needs from the product.
       */
      readonly copy: readonly string[]
      /**
       * The hashes that the workbench byte storage must hold in its index, from its hidden store, before the first
       * input.
       */
      readonly ensure?: readonly string[]
      /**
       * The hashes of the workbench byte storage that the product byte storage needs.
       */
      readonly copyToProduct?: readonly string[]
      /**
       * The inputs, in order.
       */
      readonly inputs: readonly Input[]
      /**
       * The IDs that the plan makes, by their kind.
       */
      readonly made: Readonly<Record<string, Id>>
    }
  | { readonly ok: false; readonly problem: string }

export type InputOutcome =
  | { readonly ok: true; readonly seq: number }
  | { readonly ok: false; readonly reason: string; readonly problems: readonly { readonly message: string }[] }

export interface PipelineHost {
  submit(input: Input): Promise<InputOutcome>
  /**
   * Makes the workbench byte storage hold the bytes of a hash of the product.
   */
  copyBytes(hash: string): Promise<void>
  /**
   * Makes the byte index of the workbench hold the entry of a hash that its hidden store has.
   */
  ensure?(hash: string): Promise<void>
  /**
   * Makes the product byte storage hold the bytes of a hash of the workbench byte storage.
   */
  copyToProduct?(hash: string): Promise<void>
}

/**
 * True for the input that sets the hold of a restore.
 */
const isHold = ({ type, payload }: Input): boolean => {
  const { field, value } = (payload ?? {}) as { field?: unknown; value?: unknown }
  return type === 'store/set-field' && field === PIPELINE_FIELDS.hold && value === true
}

/**
 * Calls `ensure` for the hashes of the plan, copies its bytes, then sends its inputs in order, and stops at the first
 * input that the hub refuses. After a refusal, a hold that the plan set is cleared with one input. The `seq` is that of
 * the last input, or 0 for a plan with no input.
 */
export const runPlan = async (
  plan: Plan,
  host: PipelineHost,
): Promise<{ ok: true; seq: number } | { ok: false; problem: string }> => {
  if (!plan.ok) {
    return plan
  }
  try {
    for (const hash of plan.ensure ?? []) {
      await (host.ensure ?? missing('ensure'))(hash)
    }
    for (const hash of plan.copy) {
      await host.copyBytes(hash)
    }
    for (const hash of plan.copyToProduct ?? []) {
      await (host.copyToProduct ?? missing('copyToProduct'))(hash)
    }
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) }
  }
  let seq = 0
  let held: Input | undefined
  for (const [applied, input] of plan.inputs.entries()) {
    const outcome = await host.submit(input)
    if (!outcome.ok) {
      if (held !== undefined) {
        const payload = held.payload as { component: Id; field: Id }
        await host.submit(storeInputs().setField({ ...payload, value: false }))
      }
      const problem = outcome.problems[0]?.message ?? `The workbench refused the change: ${outcome.reason}.`
      return {
        ok: false,
        problem: applied === 0 ? problem : `${problem} The number of applied inputs: ${applied}.`,
      }
    }
    if (isHold(input)) {
      held = input
    }
    seq = outcome.seq
  }
  return { ok: true, seq }
}
