T1-I1 | I | Menu reads the target ref in render, so open has no anchor | fixed | target element kept in state; test added; re-review clean
T1-M1 | M | ArrowUp from the popup skips to the second-to-last item | fixed | goes to the last enabled item; test added
T1-M2 | M | Menu.test.tsx lacks keyboard choice, Home, End, type-ahead, Escape after pointer open | deferred | follow-up: Task 2 browser tests cover the keyboard choice and Escape
T1-M3 | M | Type-ahead can land on a disabled item | deferred | follow-up: the spec requires only that arrows skip it
