# Ledger of #1572

Plan review of 7a1d433a8 (2026-12-08): approve after one fix round. One plan fix commit. No second plan review.

- Ruling: R3. I1, I2, and I3 are accepted. The delta modifies "The stage keeps the full game reachable". The e2e mode `--input-map` uses the scripted adapter. The test guide joins an agent write, a hand edit, and a stop and a start. The design names #1602 and #1603. Task 4 merges `main` first.
- Ruling: R4. M1 to M8 are accepted. M3: the MODIFIED "The stage frame" holds the full text of the frame that takes the keys. M5: `state.json` of a model folder holds no time, so D12 gives the step and the `running` value as values of the product construct.
- Ruling: R5. The names are neutral (`PlayerInputOptions`, `attachPlayerInput`, `usePlayerInput`, `src/player-input.ts`, "player input subsystem"). `actionValues` takes an `InputState`.
