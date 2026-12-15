import type { Id, StoreInputs } from '@thrashplay/wishem-core'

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
}

/**
 * Copies the bytes of a plan, then sends its inputs in order, and stops at the first input that the hub refuses.
 * The `seq` is that of the last input, or 0 for a plan with no input.
 */
export const runPlan = async (
  plan: Plan,
  host: PipelineHost,
): Promise<{ ok: true; seq: number } | { ok: false; problem: string }> => {
  if (!plan.ok) {
    return plan
  }
  try {
    for (const hash of plan.copy) {
      await host.copyBytes(hash)
    }
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) }
  }
  let seq = 0
  for (const [applied, input] of plan.inputs.entries()) {
    const outcome = await host.submit(input)
    if (!outcome.ok) {
      const problem = outcome.problems[0]?.message ?? `The workbench refused the change: ${outcome.reason}.`
      return {
        ok: false,
        problem: applied === 0 ? problem : `${problem} The number of applied inputs: ${applied}.`,
      }
    }
    seq = outcome.seq
  }
  return { ok: true, seq }
}
