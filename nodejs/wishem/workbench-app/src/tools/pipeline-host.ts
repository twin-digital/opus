import { changesInputs } from '@thrashplay/wishem-agent/changes/change-list'
import { runPlan, type PipelineHost, type Plan } from '@thrashplay/wishem-image-pipeline'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'

const ROUTE = '/@wishem/pipeline-bytes'
const NOT_COPIED = 'The picture was not copied.'

/**
 * The text of a refusal of the route.
 */
const refusalOf = async (response: Response): Promise<string> => {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null
  return typeof body?.error === 'string' ? body.error : NOT_COPIED
}

/**
 * The host that `runPlan` uses in the page. It sends each input with the input port, and reaches the bytes of a plan
 * with the route `/@wishem/pipeline-bytes` of the workbench process. `send` is `fetch` by default.
 */
export const pagePipelineHost = (
  input: InputPort | undefined,
  send: typeof fetch = (url, init) => fetch(url, init),
): PipelineHost => {
  const post = async (hash: string, query: string) => {
    let response: Response
    try {
      response = await send(`${ROUTE}?hash=${encodeURIComponent(hash)}${query}`, { method: 'POST' })
    } catch {
      throw new Error(NOT_COPIED)
    }
    if (!response.ok) {
      throw new Error(await refusalOf(response))
    }
  }
  return {
    submit: (message) => sendInput(input, message),
    copyBytes: (hash) => post(hash, ''),
    ensure: (hash) => post(hash, '&ensure=1'),
    copyToProduct: (hash) => post(hash, '&to=product'),
  }
}

/**
 * Runs a plan with `runPlan` and the host of the page. A plan of two inputs or more is one step of undo: the open mark
 * `changes/group` goes before the first input, and the close mark goes after the last input and after a failure. A
 * refused mark does not stop the plan. `label` names the step.
 *
 * ```ts
 * await runGroupedPlan(plan, input, 'remove the picture')
 * ```
 */
export const runGroupedPlan = async (
  plan: Plan,
  input: InputPort | undefined,
  label?: string,
): ReturnType<typeof runPlan> => {
  const host = pagePipelineHost(input)
  if (!plan.ok || plan.inputs.length < 2) {
    return runPlan(plan, host)
  }
  await host.submit(changesInputs.group({ open: true, ...(label === undefined ? {} : { label }) }))
  try {
    return await runPlan(plan, host)
  } finally {
    await host.submit(changesInputs.group({ open: false }))
  }
}
