// Prints the port of the running product construct of a workbench.
// Usage: node play-port.mjs [<link of the workbench>]
// The file uses '@thrashplay/wishem-hub', after its build.
import { openLink, webSocketChannel } from '../../../hub/dist/index.js'

const socket = new WebSocket(process.argv[2] ?? 'ws://127.0.0.1:4747/link')
const id = `play-port-${process.pid}`
const link = await openLink(await webSocketChannel(socket), [{ id, kind: 'input' }])
const play = link.ports[id].read().constructs.constructs.play
console.log(play?.link === undefined ? 'the product does not run' : new URL(play.link).port)
link.close()
socket.close()
