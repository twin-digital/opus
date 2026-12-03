// A child program of the wait tests. It exits at a point that the options name.
const { exitAt } = JSON.parse(process.argv[2])

if (exitAt === 'before-ready') {
  process.exit(3)
}
process.send({ op: 'ready' })
process.on('message', () => {
  process.exit(4)
})
