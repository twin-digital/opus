T3-M1 | M | HEALTH.wait 300 s was 3.2x the worst measured step | fixed | limits raised to timeout 450000 and wait 390000 in cli.health.test.ts
T3-M2 | M | the comment said 57 s; the step takes 80-93 s | fixed | comment now gives 80 s plain, 93 s under load, with the new limits
