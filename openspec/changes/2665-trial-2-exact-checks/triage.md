T1-M1 | M | two fail branches of seams and contrast have no test | deferred | follow-up, logged by the reviewer
T1-M2 | M | no seams test for an inner step under 1 | deferred | follow-up, logged by the reviewer
T2-M1 | M | JSDoc of ENEMY_A_ANIMATIONS sits after JSDoc of writePipelineCopy | deferred | follow-up, logged by the reviewer
T3-M1 | M | not-in-run test uses on enemy-c, not the spec scenario | deferred | follow-up, logged by the reviewer
T3-M2 | M | two of four new tests passed in the red run | deferred | follow-up, logged by the reviewer
T4-I1 | I | no test tells ceil from round for an upper limit | fixed | the fixture gives a good high value of 20.31 (proposed 20.4); calibrate.test.ts fails with Math.round, passes with Math.ceil
T4-M1 | M | finalCheckGates runs before the judge calls, D10 says after | deferred | follow-up, logged by the reviewer
FINAL-I1 | I | a good picture can fail the proposed gate (raw value compared, two-decimal measure proposed) | fixed | image-checks.ts compares percent(value); growthSteps uses floor on integer areas; tests in image-checks.test.ts and calibrate.test.ts
FINAL-I2 | I | baseline arm asks transparent floor tiles | deferred | goes to #2667 (ruling R2)
FINAL-M1 | M | tasks.md names step 6 of the test guide | fixed | tasks.md names the owner step
