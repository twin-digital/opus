## ADDED Requirements

### Requirement: The clock sends even ticks after a late timer

The clock SHALL send at most one tick in one call of its timer. When more ticks are due after a call, the clock SHALL send each of them at a later call. Two ticks of the clock SHALL be at least half a step length of real time apart. When the clock has sent each due tick, it SHALL send one tick for each step length again, at the times that it had with no late call, when it dropped no real time. A late call SHALL NOT change the count of ticks for an elapsed real time.

#### Scenario: A late timer

- **WHEN** the step length is 50 milliseconds, the last tick is at 0 milliseconds, and the timer is called at 120 milliseconds, and after that each call comes at the time that the clock asks for
- **THEN** the clock sends one tick at 120, at 145, at 170, and at 200 milliseconds, and the count of ticks at 200 milliseconds is the same as with no late call

#### Scenario: A timer that is often late

- **WHEN** the step length is 16 milliseconds, and for 10 seconds of real time each call of the timer comes from 0 to 8 milliseconds after the time that the clock asks for, and one call in 50 comes 40 milliseconds after that time
- **THEN** no call sends more than one tick, each two ticks are at least 8 milliseconds apart, and after the clock catches up the count of ticks is the full step lengths of the elapsed real time

## MODIFIED Requirements

### Requirement: The clock limits the ticks that it sends after a delay

When the timer of the clock is late, the clock SHALL send the ticks that are due, up to a limit of ticks that the clock is behind the real time. The default limit SHALL be 5. The clock SHALL drop the time above the limit.

#### Scenario: A short delay

- **WHEN** the step length is 50 milliseconds and the timer is called 150 milliseconds after the last tick
- **THEN** that call sends one tick, and the clock sends the two other due ticks at its next two calls

#### Scenario: A long delay

- **WHEN** the step length is 50 milliseconds and the timer is called 10 seconds after the last tick
- **THEN** that call sends one tick, the clock drops the real time above five step lengths, and after the clock catches up, the time of the construct is 250 milliseconds more than at the last tick before the delay, plus the full step lengths of real time after the late call
