const RANK = 'ct_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

// At the first tick, each handler takes the next number after the numbers that earlier handlers wrote.
export default {
  'time/advance': (_props: unknown, { event, entitiesWith }: any) => {
    if (event.ticks !== 1) {
      return undefined
    }
    const ranks = entitiesWith(RANK)
      .flatMap((entity: any) => entity.components)
      .filter((component: any) => component.componentType === RANK)
      .map((component: any) => component.props.rank)
      .filter((rank: unknown) => rank !== undefined)
    return { rank: ranks.length + 1 }
  },
}
