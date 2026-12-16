# Spec Delta

## ADDED Requirements

### Requirement: A fault has the line of the throw

When a handler throws, `fault` of the part `update` SHALL have `line`: the line of the first frame of the stack of the error in the code file `<script>.ts` of the script, from 1. With no such frame, `fault` SHALL have no `line`. The part SHALL NOT hold the text of the stack.

#### Scenario: The line of the throw

- **WHEN** the handler of the custom event `boom` of the script `Bomb` throws `new Error('boom')` at line 4 of `Bomb.ts`
- **THEN** `fault` has the message `boom` and the line 4

#### Scenario: A throw in a helper file

- **WHEN** the handler of `Bomb` calls a function of a helper file at line 7 of `Bomb.ts`, and that function throws
- **THEN** `fault` has the line 7

#### Scenario: A thrown value with no stack

- **WHEN** a handler throws the text `'boom'`
- **THEN** `fault` has the message `boom` and no `line`
