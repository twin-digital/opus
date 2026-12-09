# Scout

No scout runs before a planner. No other step of the flow starts a scout. A planner finds the places in the code itself.

These scripts are in the repository. No step of the flow runs them:

- [`flow-scripts/scout/`](../flow-scripts/scout/) holds the scout. It finds the places in the repository that answer "where" questions about a piece of work.
- [`scout-ab.mjs`](../flow-scripts/scout-ab.mjs) holds the state of a paired trial of the scout.

[Scripts](scripts.md#the-scripts) gives their commands.

## Reason

The owner chose option B of #1575. The paired trial (#1082) stopped at 6 of 8 runs. It showed no difference in the quality of a plan or in the cost of a planner. The runs with the scout took more time. The numbers are in #1575.
