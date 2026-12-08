import { connectLink } from '@thrashplay/wishem-hub'
import { storeInputs } from '@thrashplay/wishem-core'
import { fullSizeIds } from '@thrashplay/wishem-bench'
import { startBenchConstruct } from '@thrashplay/wishem-bench/construct'

const construct = await startBenchConstruct({ stepMs: 50, running: false })
const [hero] = fullSizeIds.movers
const { x, y } = fullSizeIds.fields.mover
const ready = Promise.withResolvers()
const link = connectLink({
  url: construct.linkUrl,
  createSocket: (url) => new WebSocket(url),
  subsystems: [{ prefix: 'guide', kind: 'input' }],
  onLink: ([port]) => ready.resolve(port),
  onRefused: ready.reject,
})
const timer = setTimeout(() => ready.reject(new Error('no link in 10 s')), 10_000)
try {
  const port = await ready.promise
  const hero$ = () =>
    construct.hub
      .read()
      .store.entities.flatMap((e) => e.components)
      .find((c) => c.id === hero).fields
  const set = (field, value) => ({ type: 'set-field', payload: { component: hero, field, value } })
  const good = await port.submit(storeInputs().writeFields({ writes: [set(x, 12), set(y, 34)] }))
  console.log('good', good.ok, hero$()[x], hero$()[y])
  const bad = await port.submit(storeInputs().writeFields({ writes: [set(x, 56), set(y, 'far')] }))
  console.log('bad', bad.ok, JSON.stringify(bad.problems?.[0]?.path), hero$()[x], hero$()[y])
  console.log('record', construct.hub.record().filter((i) => i.type === 'store/write-fields').length)
} finally {
  clearTimeout(timer)
  link.close()
  await construct.close()
}
