import type { SaveCodeArgs, SaveCodeOutcome } from '@thrashplay/wishem-agent'

export const CODE_SAVE_ROUTE = '/@wishem/code/save'

const NO_ANSWER: SaveCodeOutcome = { status: 'refused', text: 'The workbench did not answer.' }

/**
 * Posts the code of a save to the route of the workbench process and gives the outcome.
 * A network fault, a status that is not 200, and an answer that is not JSON give `refused`.
 */
export const saveCode = async (args: SaveCodeArgs, fetcher: typeof fetch = fetch): Promise<SaveCodeOutcome> => {
  try {
    const response = await fetcher(CODE_SAVE_ROUTE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
    if (response.status !== 200) {
      return NO_ANSWER
    }
    return (await response.json()) as SaveCodeOutcome
  } catch {
    return NO_ANSWER
  }
}
