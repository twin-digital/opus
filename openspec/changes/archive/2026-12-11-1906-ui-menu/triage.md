T1-I1 | I | Menu reads the target ref in render, so open has no anchor | fixed | target element kept in state; test added; re-review clean
T1-M1 | M | ArrowUp from the popup skips to the second-to-last item | fixed | goes to the last enabled item; test added
T1-M2 | M | Menu.test.tsx lacks keyboard choice, Home, End, type-ahead, Escape after pointer open | Home/End fixed in the final fix wave; type-ahead in the follow-up issue of R4 | Task 2 browser tests cover the keyboard choice and Escape
T1-M3 | M | Type-ahead can land on a disabled item | deferred | follow-up: the spec requires only that arrows skip it
T2-I1 | I | click outside test clicks the line that the menu covers | fixed | clicks the menu-open box; re-review clean
T2-I2 | I | bottom-edge test leaves no room above the target | fixed | viewport and scroll corrected; not run: UI run
T2-I3 | I | no failing run, 5 runs, or probe for the browser tests | escalated | needs the one UI run, held by another agent; the gate runner runs it
T2-M1 | M | no test of a pointer choice or a second right click while open | deferred | follow-up: low risk
T2-M2 | M | spec says two open menus, specimens have three | fixed in the final fix wave | spec wording
T2-M3 | M | menu-key test dispatches by hand before the probe | deferred | follow-up: switch after the probe
T2-M4 | M | the guard checks do not catch a clamped scroll | deferred | follow-up: the menu assertions fail then
