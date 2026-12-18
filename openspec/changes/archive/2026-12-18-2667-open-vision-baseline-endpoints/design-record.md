# Design record

Text that the implementers do not need: rejected alternatives, owner decisions, and two risks.

Rejected: a key `vision: "open"` that names the criteria file as the vision. It ties the text of the designer to the text of the judge. The owner can still give the criteria file as `--vision` (owner decision 1).

Rejected: the endpoint `vfx` for the explosion. The issue names the animate endpoint, and `vfx` answers with download links and a sprite sheet, not frames (owner decision 5).

- [Images 1 to 4 of the animate answer can be 4 new frames after the first picture, not the first picture and 3 frames.] → Both give 4 frames of one motion from one request. Step 7 records which; a change of the frame order is one line.

- [The prices of the new endpoints are not in the price table.] → The price of a line is the highest price of the table (`createPricer` for an unknown endpoint). The cost is `usage.usd` of the service when it gives one.

## Owner decisions (recommendations)

These are open. The plan uses the recommendation of each. The lead records the answer of the owner.

1. **The vision file.** Recommendation: a file of the trial kit given as `--vision`; the owner can give the criteria file, so that the designer, the baseline arm, and the judge read one text. Option: a key of the configuration that makes the criteria file the vision.
2. **A vision above the limit of the plain endpoint.** Recommendation: the arm stops before the first request when a plain prompt is above 2000 characters, so the arm never gets a cut vision. Option: cut the vision at the limit, which breaks "the same full vision".
3. **The action text of an animation.** Recommendation: the description of the first frame slot and the loop text, with no vision text (the first picture carries the look). Option: the vision text in the action, which needs a vision of at most about 900 characters.
4. **`enhance_prompt` of the animate endpoint.** Recommendation: `true`, as the best output of the service, for 0.05 generations more for each request. Option: `false`.
5. **The explosion.** Recommendation: the animate endpoint, as for the enemies. Option: the endpoint `vfx`.
6. **The second base tile and the second patch tile.** Recommendation: the same tile as the first, because the tileset has one tile for each corner pattern. Option: a second tileset request for each option, with the base tile of the second set as `floor-base-2`.
7. **The tileset mode.** Recommendation: `pro` (the richest tiles; the account already uses Pro endpoints). Option: `standard`, which is cheaper and works on each plan.
8. **The pick of an animation and of the floor.** Recommendation: the highest mean picture score of the slots of the unit. Option: the animation score of the judge of #2666, after that change merges.
