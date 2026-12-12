#!/usr/bin/env node
// The mailbox of the two-agent model. Usage: node mail.mjs <command>
//   send --from <lead|concierge|owner|sweep|outgoing> --to <lead|concierge> --kind <kind> [--priority <now|next|info>]
//        [--ref <rule id, issue, or mail id>] [--owner-said "<exact words>"] <text | ->     (- reads the text from stdin)
//   read --as <lead|concierge>         each message that waits for this reader, in full
//   ack <id> --as <lead|concierge> [--note <text>]   after the message is applied
//   line --as <lead|concierge>         one line when mail waits (for a hook)
//   list                               the mail that waits, in each direction
// Kinds: rule, limit, request, question, answer, notice, hold, release, handover. Only `outgoing` sends `handover`, to `lead`;
//   `outgoing` also sends `notice` to `concierge`. A handover body has the lines Agent:, Result:, Report:, Change:, Next:
//   (or the line `Result: drain done`). A message has at most 15 lines.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { ack, ackRefusal, ageMinutes, mailLine, READERS, send, waiting } from './mail-lib.mjs'

const { values: flag, positionals } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ['from', 'to', 'kind', 'priority', 'ref', 'owner-said', 'as', 'note'].map((name) => [name, { type: 'string' }]),
  ),
})
const [command, ...rest] = positionals
const fail = (text) => {
  console.error(`mail.mjs: ${text}`)
  process.exit(1)
}
const reader = () => (READERS.includes(flag.as) ? flag.as : fail('give --as <lead|concierge>'))
const show = (mail) =>
  `--- ${mail.meta.id} | ${mail.meta.kind} | ${mail.meta.priority} | from ${mail.meta.from} | ${ageMinutes(mail)} min${mail.meta.ref ? ` | ref ${mail.meta.ref}` : ''}\n${mail.meta['owner-said'] ? `The owner said: "${mail.meta['owner-said']}"\n` : ''}${mail.body}`

try {
  if (command === 'send') {
    const body = rest[0] === '-' ? readFileSync(0, 'utf8') : rest.join(' ')
    console.log(
      `sent ${send({ from: flag.from, to: flag.to, kind: flag.kind, priority: flag.priority, ref: flag.ref, ownerSaid: flag['owner-said'], body })}`,
    )
  } else if (command === 'read') {
    const mail = waiting(reader())
    console.log(
      mail.length === 0 ?
        'no mail'
      : `${mail.map(show).join('\n')}\n--- After you apply a message: node mail.mjs ack <id> --as ${flag.as} [--note <text>]`,
    )
  } else if (command === 'ack') {
    const refusal = ackRefusal(flag.note)
    if (refusal) fail(refusal)
    ack(rest[0], reader(), flag.note)
    console.log(`acked ${rest[0]}`)
  } else if (command === 'line') {
    const line = mailLine(reader())
    if (line) console.log(line)
  } else if (command === 'list') {
    for (const name of READERS)
      for (const mail of waiting(name))
        console.log(
          `to ${name}: ${mail.meta.id} ${mail.meta.kind} ${mail.meta.priority} from ${mail.meta.from}, ${ageMinutes(mail)} min: ${mail.body.split('\n')[0].slice(0, 80)}`,
        )
  } else fail('usage: node mail.mjs <send|read|ack|line|list> (see the top of the file)')
} catch (error) {
  fail(error.message)
}
