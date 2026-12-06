T1-I1 | I | refused-hello mutant survives, no clock ID case | fixed | test added; mutant now fails (re-review T1-rereview)
T1-M1 | M | four tests use expect.poll | fixed | event-based untilCalls helper with own limit
T2-I1 | I | held-start tests pass without holdScriptsStart passed | fixed | tests check starts and ticks are 0 before release
T2-I2 | I | PAGE_VIEW_ID regex mutant survives | fixed | new test for the hex rule and the view+input pair
T2-I3 | I | pause check at attach differs from D3 in one edge case | fixed | createPageTracker pauses only when count is 0 now; deviation reported to lead
T2-M1 | M | close() test cannot fail | fixed | new test with holdScriptsStart and a page close during close()
T2-M2 | M | no test for pause only when running | fixed | new test with a non-page pause before the page close
T2-M3 | M | docs name Start and Resume, Task 3 must match | rejected | no fault; note carried to the Task 3 brief
T3-M1 | M | no test for the focus outline | fixed | outline assertion added; mutant fails
T3-M2 | M | no browser test for new-link-first reload | fixed | test added; game-over case stays in jsdom only
T3-M3 | M | single-line doc comments | fixed | 32 comments made multi-line, comments only
