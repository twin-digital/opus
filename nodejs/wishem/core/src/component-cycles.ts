import type { Id } from './model.js'

/**
 * A component and the IDs that its `component` fields hold, in the order of the fields.
 */
export interface ComponentRefs {
  id: Id
  refs: readonly Id[]
}

/**
 * A cycle of component references. `start` is the first component of its group in the model order, and `via` is the
 * first value of its `component` fields that is in the group. `ids` starts and ends with `start`.
 */
export interface ComponentCycle {
  start: Id
  via: Id
  ids: Id[]
}

const MAX_LISTED = 6
const HEAD = 5

/**
 * Gives the text of a cycle: the IDs with ` -> ` between them. A list of more than 6 IDs shows the first 5 IDs, the
 * number of distinct components, and the last ID.
 */
export const describeComponentCycle = (ids: readonly Id[]): string => {
  if (ids.length <= MAX_LISTED) {
    return ids.join(' -> ')
  }
  const count = new Set(ids).size
  return [...ids.slice(0, HEAD), `... (${count} components)`, ids[ids.length - 1]].join(' -> ')
}

/**
 * Gives, for each node, the indexes of the nodes that it refers to. A reference to an ID that is not a node is no edge.
 */
const buildEdges = (nodes: readonly ComponentRefs[]): number[][] => {
  const indexById = new Map<Id, number>()
  nodes.forEach((node, index) => {
    if (!indexById.has(node.id)) {
      indexById.set(node.id, index)
    }
  })
  return nodes.map((node) => {
    const targets: number[] = []
    for (const ref of node.refs) {
      const target = indexById.get(ref)
      if (target !== undefined) {
        targets.push(target)
      }
    }
    return targets
  })
}

/**
 * Gives the strongly connected components (iterative Tarjan): the group number of each node, and the group sizes.
 */
const findGroups = (edges: readonly number[][]): { group: Int32Array; sizes: number[] } => {
  const count = edges.length
  const order = new Int32Array(count).fill(-1)
  const low = new Int32Array(count)
  const onStack = new Uint8Array(count)
  const group = new Int32Array(count).fill(-1)
  const sizes: number[] = []
  const stack: number[] = []
  const work: number[] = []
  const next = new Int32Array(count)
  let counter = 0

  for (let root = 0; root < count; root++) {
    if (order[root] !== -1) {
      continue
    }
    work.push(root)
    while (work.length > 0) {
      const node = work[work.length - 1]
      if (next[node] === 0 && order[node] === -1) {
        order[node] = low[node] = counter++
        stack.push(node)
        onStack[node] = 1
      }
      const targets = edges[node]
      if (next[node] < targets.length) {
        const target = targets[next[node]++]
        if (order[target] === -1) {
          work.push(target)
        } else if (onStack[target] === 1) {
          low[node] = Math.min(low[node], order[target])
        }
        continue
      }
      work.pop()
      if (low[node] === order[node]) {
        let size = 0
        let member: number
        do {
          member = stack.pop() as number
          onStack[member] = 0
          group[member] = sizes.length
          size++
        } while (member !== node)
        sizes.push(size)
      }
      if (work.length > 0) {
        const parent = work[work.length - 1]
        low[parent] = Math.min(low[parent], low[node])
      }
    }
  }
  return { group, sizes }
}

/**
 * Finds each group of components that refer to each other in a cycle, also a component that refers to itself. Each
 * group gives the shortest cycle from its first component, in the order of `nodes`. The result is in the same order.
 * The search uses an explicit stack, so the length of a chain does not limit it.
 */
export const findComponentCycles = (nodes: readonly ComponentRefs[]): ComponentCycle[] => {
  const edges = buildEdges(nodes)
  const { group, sizes } = findGroups(edges)
  const firstOfGroup = new Int32Array(sizes.length).fill(-1)
  nodes.forEach((_, index) => {
    const number = group[index]
    if (firstOfGroup[number] === -1) {
      firstOfGroup[number] = index
    }
  })

  const parent = new Int32Array(nodes.length).fill(-1)
  const cycles: ComponentCycle[] = []
  for (const start of [...firstOfGroup].sort((a, b) => a - b)) {
    const number = group[start]
    const targets = edges[start]
    const via = targets.find((target) => group[target] === number)
    if (via === undefined) {
      continue
    }
    const path = [via]
    if (via !== start) {
      // Breadth-first search from `via` back to `start`, inside the group.
      const queue = [via]
      parent[via] = via
      for (let head = 0; head < queue.length && parent[start] === -1; head++) {
        for (const target of edges[queue[head]]) {
          if (group[target] === number && parent[target] === -1) {
            parent[target] = queue[head]
            queue.push(target)
          }
        }
      }
      path.length = 0
      for (let at = start; at !== via; at = parent[at]) {
        path.push(at)
      }
      path.push(via)
      path.reverse()
    }
    cycles.push({
      start: nodes[start].id,
      via: nodes[via].id,
      ids: [nodes[start].id, ...path.map((index) => nodes[index].id)],
    })
  }
  return cycles
}
