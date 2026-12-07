# Discovery issues and notices

Read this file before you create a discovery issue, send a notice to the phone of the owner, or handle a stall of the credentials.

## Discovery issues

A discovery issue holds the questions of one topic. Put related questions in one issue. Do not make one issue for each question.

For each question, give:

1. The context that the owner needs to answer with no other document.
2. The options, and what a user of Wishem sees with each one.
3. The option that the lead agent recommends, with the reason.
4. The tasks that wait for the answer.

Then:

- Give the issue the type `Question`. Put it in the milestone `[WSH] Discovery`, add it to the project, and assign it to the owner.
- Send a notice. See "A notice to the phone of the owner".
- Set the status of each task that waits to `Blocked`.
- Continue with a task that is not blocked. Keep one subagent at work when such a task exists.
- When no task can start after the task in progress, see "A notice to the phone of the owner".
- The owner answers in a comment on the issue and tells the lead agent. The owner does not close the issue.
- The lead agent records the answer in the OpenSpec change that uses it. If that change does not exist, the lead agent records the answer in a comment on the issue of each task that waited. Then the lead agent sets the tasks that waited to `Todo` and closes the discovery issue.
- An answer that changes a limit of the owner also changes `autonomous-flow.md`, in a pull request.

## A notice to the phone of the owner

The Pushover credentials are in the file `~/.pushover.env`. The file has two lines of the form `NAME=value`, with the names `PUSHOVER_API_TOKEN` and `PUSHOVER_USER_KEY`. Do the steps of this section only if that file exists. If it does not exist, ignore this section.

Do not print the credentials. Do not write them in a file of the repository, in an issue, or in a brief.

A notice to the phone tells the owner that a question or a milestone waits for the owner, or that the work stops or is about to stop. The owner decided on 2026-12-01 that each question and each complete milestone gets a notice.

### When to send a notice

- **A question for the owner.** The lead agent assigns an issue of the type `Question` to the owner. Send the notice when the issue is assigned, also when the question blocks no task.
- **Work of R1 Tech Debt starts.** No feature work can start, so the lead agent starts work of R1 Tech Debt that is not a `Bug` issue. Send one notice each time this occurs.
- **A milestone is complete.** The lead agent creates the review issue of the milestone and assigns it to the owner. Send the notice then. A break-test issue also has the type `Review`, but it is not for the owner and gets no notice.
- **The work is about to stop.** No task with the status `Todo` can start, and at least one task is `Blocked` by a discovery issue. Send the notice when this condition becomes true, also when an agent still works on a task. Reason: the owner can answer before that agent completes its task, and then the work does not stop.
- **The work stopped.** Each case of [When to stop](../autonomous-flow.md#when-to-stop): a milestone fails its final review two times, the checks on `main` stay red, or the credentials do not work.
- **A usage limit stopped a subagent.** A subagent reports that it stopped because of a usage limit of its model. The owner can reset the limit. Send one notice for each such event. The lead agent cannot read the usage, so it cannot send a notice before the limit. When the limit stops the lead agent, no notice is possible.

Send one notice for each `Question` issue and for each complete milestone. When the lead agent assigns more than one `Question` issue at the same time, one notice names all of them. When a new issue also makes the work about to stop, one notice covers both events. Send one notice for each set of open discovery issues that is about to stop the work. Send a new one only when the set changes.

### What a notice holds

- A title that says what the owner must do. Examples: "Wishem: answer 2 questions to keep the work going", "Wishem: a question for you", "Wishem: a milestone is complete, please review".
- The number and the link of each `Question` issue, the number and the link of the review issue, or the cause of the stop.
- No secret, no code, and no text of an issue.

### How to send a notice

```bash
set -a; . ~/.pushover.env; set +a
curl --silent --fail --output /dev/null https://api.pushover.net/1/messages.json \
  --form-string "token=$PUSHOVER_API_TOKEN" --form-string "user=$PUSHOVER_USER_KEY" \
  --form-string "title=<title>" --form-string "message=<message>" \
  --form-string "url=<link to the first issue>"
```

A notice that Pushover accepts gives exit code 0.

If the request fails, add a note to **Process notes** and continue. A notice that fails does not stop the work.

## A stall of the credentials

- On 2026-11-28 the credentials stalled from about 07:29 UTC. The lead agent sent one notice and finished the apply of #607 and three break-tests while it waited for the owner.
