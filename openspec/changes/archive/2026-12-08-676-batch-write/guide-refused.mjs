import { createStore } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import { attachScripts, createUpdate } from '@thrashplay/wishem-update'
import { fullSizeIds, fullSizeModel, moverScript } from '@thrashplay/wishem-bench'

const mover = moverScript()
const far = {
  ...mover,
  handlers: { 'time/advance': (props) => (props.x > 300 ? { x: 'far' } : { x: props.x + 1 }) },
}
const hub = createHub({
  subsystems: [createTime(), ...createUpdate({ store: createStore({ model: fullSizeModel() }), scripts: [far] })],
})
const input = hub.attach({ id: 'guide', kind: 'input' })
hub.start()
const scripts = attachScripts(hub)
const x = () =>
  hub
    .read()
    .store.entities.flatMap((e) => e.components)
    .filter((c) => fullSizeIds.movers.includes(c.id))
    .map((c) => c.fields[fullSizeIds.fields.mover.x])
const before = x()
const result = await input.submit(timeInputs.advance(50))
console.log('result', result.ok)
console.log('fault', hub.read().update.fault?.script, hub.read().update.fault?.message)
console.log('x unchanged', JSON.stringify(before) === JSON.stringify(x()))
scripts.close()
