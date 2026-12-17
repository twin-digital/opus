import type {
  AddPropsArgs,
  AddPropsOutcome,
  NewCodeArgs,
  NewCodeOutcome,
  SaveCodeArgs,
  SaveCodeOutcome,
} from '@thrashplay/wishem-agent'

export const CODE_SAVE_ROUTE = '/@wishem/code/save'
export const CODE_NEW_ROUTE = '/@wishem/code/new'
export const CODE_PROPS_ROUTE = '/@wishem/code/props'

const NO_ANSWER = { status: 'refused', text: 'The workbench did not answer.' } as const

const post = async <T>(route: string, args: unknown, fetcher: typeof fetch): Promise<T | typeof NO_ANSWER> => {
  try {
    const response = await fetcher(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
    if (response.status !== 200) {
      return NO_ANSWER
    }
    return (await response.json()) as T
  } catch {
    return NO_ANSWER
  }
}

/**
 * Posts the code of a save to the route of the workbench process and gives the outcome.
 * A network fault, a status that is not 200, and an answer that is not JSON give `refused`.
 */
export const saveCode = (args: SaveCodeArgs, fetcher: typeof fetch = fetch): Promise<SaveCodeOutcome> =>
  post<SaveCodeOutcome>(CODE_SAVE_ROUTE, args, fetcher)

/**
 * Posts a new script or view to the route of the workbench process. A fault gives `refused`, as `saveCode` does.
 */
export const newCode = (args: NewCodeArgs, fetcher: typeof fetch = fetch): Promise<NewCodeOutcome> =>
  post<NewCodeOutcome>(CODE_NEW_ROUTE, args, fetcher)

/**
 * Posts the fields to add to the props of a sidecar. A fault gives `refused`, as `saveCode` does.
 */
export const addProps = (args: AddPropsArgs, fetcher: typeof fetch = fetch): Promise<AddPropsOutcome> =>
  post<AddPropsOutcome>(CODE_PROPS_ROUTE, args, fetcher)
