# Discovery issues and notices

Read this file before you ask the owner a question, create a discovery issue, send a notice to the phone of the owner, or handle a stall of the credentials.

## The channel of a question

The owner talks with the concierge (see [concierge](concierge.md)). The kind of a question gives its channel.

| Question                                                                                                                                          | Channel                                                                                                              | Record                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Operation: the caps, the pace, the usage percent, the resources of the host, a restart, the decision of an experiment, a stall of the credentials | A `question` mail to the concierge. The mail sends the notice to the phone, in the limit of "When to send a notice". | The change log of the control folder, and a note on Process notes. No issue. |
| Product or design: the three conditions of [When to ask the owner](../autonomous-flow.md#when-to-ask-the-owner)                                   | A `Question` issue, and one `question` mail that names the issue.                                                    | The issue.                                                                   |
| A path outside [Where a change is permitted](../autonomous-flow.md#where-a-change-is-permitted), or a release to npm                              | A `Question` issue, and one `question` mail that names the issue.                                                    | The issue.                                                                   |
| The review of a milestone                                                                                                                         | A `Review` issue (see [milestone-complete](milestone-complete.md)).                                                  | The issue.                                                                   |

### An operation question

1. Send one mail: `mail.mjs send --from lead --to concierge --kind question [--priority now] "<text>"`. The text has at most 15 lines. Give the context, the options, the option that the lead agent recommends, and the work that waits.
2. Create no issue. Put no local path, no host name, and no IP address in an issue.
3. Send no second notice. The mail sends a notice to the phone, in the limit of "When to send a notice".
4. Continue with the work that does not need the answer.
5. The answer comes as an `answer` mail, or as a `rule` or a `limit` mail. Apply it, then ack it (see [The ack rule](concierge.md#the-ack-rule)). The concierge records the answer in the change log of the control folder and in a note on Process notes.

## Discovery issues

A discovery issue holds the product questions of one topic. An operation question gets no issue. Put related questions in one issue. Do not make one issue for each question.

For each question, give:

1. The context that the owner needs to answer with no other document.
2. The options, and what a user of Wishem sees with each one.
3. The option that the lead agent recommends, with the reason.
4. The tasks that wait for the answer.

Then:

- Give the issue the type `Question`. Put it in the milestone `[WSH] Discovery`, add it to the project, and assign it to the owner.
- Send one `question` mail to the concierge that names the issue: `mail.mjs send --from lead --to concierge --kind question --ref "#<number>" "<one line>"`. The mail sends the notice to the phone of the owner, in the limit of "When to send a notice". Send no second notice for the issue.
- Set the status of each task that waits to `Blocked`.
- Continue with a task that is not blocked. Keep one subagent at work when such a task exists.
- When no task can start after the task in progress, see "A notice to the phone of the owner".
- The owner answers in a comment on the issue, or in the conversation with the concierge. For an answer in the conversation, the concierge posts the words of the owner on the issue. The concierge sends an `answer` mail that names the issue. The owner does not close the issue.
- The lead agent records the answer in the OpenSpec change that uses it. If that change does not exist, the lead agent records the answer in a comment on the issue of each task that waited. Then the lead agent sets the tasks that waited to `Todo` and closes the discovery issue.
- An answer that changes a limit of the owner also changes `autonomous-flow.md`, in a pull request.

## A notice to the phone of the owner

The Pushover credentials are in the file `<notice-keys>`. The file has two lines of the form `NAME=value`, with the names `PUSHOVER_API_TOKEN` and `PUSHOVER_USER_KEY`. Do the steps of this section only if that file exists. If it does not exist, ignore this section.

Do not print the credentials. Do not write them in a file of the repository, in an issue, or in a brief.

A notice to the phone tells the owner that a question or a milestone waits for the owner, or that the work stops or is about to stop. The owner decided on 2026-12-01 that each question and each complete milestone gets a notice. On 2026-12-09 the owner limited the mail notice to one for each `notify.minIntervalMinutes` (see "When to send a notice").

### When to send a notice

- **A question for the owner.** A mail to the concierge can send a notice: `mail.mjs` runs `notify.mjs` of the state folder, with the kind, the sender, and the text of each new mail, and the count of the messages that wait. The title is "Wishem: <kind> from <sender>", or "Wishem: <count> mails" for two or more mails. The mail script sends at most one such notice for each `notify.minIntervalMinutes` of `limits.json`. A mail with the priority `now` does not wait for this limit when `notify.urgentBypass` is `true`. Each notice that goes out starts a new interval. The notice lists each mail to the concierge since the last notice. A mail inside the interval starts a timer that sends the notice at the end of the interval. Use `--priority now` for a question that must reach the owner at once. The limit does not apply to the direct notices below. The mail notice applies to an operation question and to the mail that names a `Question` issue. Send the mail when the question exists, also when the question blocks no task. Do not run the command of "How to send a notice" for a mail.
- **Work of R1 Tech Debt starts.** No feature work can start, so the lead agent starts work of R1 Tech Debt that is not a `Bug` issue. Send one notice each time this occurs.
- **A milestone is complete.** The lead agent creates the review issue of the milestone and assigns it to the owner. Send the notice then. A break-test issue also has the type `Review`, but it is not for the owner and gets no notice.
- **The work is about to stop.** No task with the status `Todo` can start, and at least one task is `Blocked` by a discovery issue. Send the notice when this condition becomes true, also when an agent still works on a task. Reason: the owner can answer before that agent completes its task, and then the work does not stop.
- **The work stopped.** Each case of [When to stop](../autonomous-flow.md#when-to-stop): a milestone fails its final review two times, or the checks on `main` stay red after one attempt to correct them.
- **A usage limit stopped a subagent.** A subagent reports that it stopped because of a usage limit of its model. The owner can reset the limit. Send one notice for each such event. The lead agent cannot read the usage, so it cannot send a notice before the limit. When the limit stops the lead agent, no notice is possible.

Send one mail for each `Question` issue, and one notice for each complete milestone. When the lead agent assigns more than one `Question` issue at the same time, one mail names all of them. When a new issue also makes the work about to stop, one notice covers both events. Send one notice for each set of open discovery issues that is about to stop the work. Send a new one only when the set changes.

### What a notice holds

- A title that says what the owner must do. Examples: "Wishem: answer 2 questions to keep the work going", "Wishem: a question for you", "Wishem: a milestone is complete, please review".
- The number and the link of each `Question` issue, the number and the link of the review issue, or the cause of the stop.
- No secret, no code, and no text of an issue.

### How to send a notice

```bash
set -a; . <notice-keys>; set +a
curl --silent --fail --output /dev/null https://api.pushover.net/1/messages.json \
  --form-string "token=$PUSHOVER_API_TOKEN" --form-string "user=$PUSHOVER_USER_KEY" \
  --form-string "title=<title>" --form-string "message=<message>" \
  --form-string "url=<link to the first issue>"
```

A notice that Pushover accepts gives exit code 0.

If the request fails, add a note to **Process notes** and continue. A notice that fails does not stop the work.

## A stall of the credentials

- A stall is a matter of operation. Send one `notice` mail to the concierge with the state word of `<creds-status>/`. The mail sends a notice of the stall, in the limit of "When to send a notice". `mail.mjs` needs no access to GitHub.
- Report the stall one time: one `notice` mail, and no second mail for the same stall.
- Do all work that needs no GitHub: local builds, tests, local reviews, and plans. Try no other way to get access.
- Queue each GitHub step (a push, a pull request, a merge, an issue, the board). Write each queued step in the lead sheet.
- Check `<creds-status>/` every 15 to 30 minutes.
- When the credentials work again, run the queue in order.
- On 2026-11-28 the credentials stalled from about 07:29 UTC. The lead agent sent one notice and finished the apply of #607 and three break-tests while it waited for the owner.
