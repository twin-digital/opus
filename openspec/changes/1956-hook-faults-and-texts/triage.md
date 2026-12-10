T1-M1 | M | row glued to a last line with no final newline | deferred | follow-up: the backfilled file ends with a newline; the plan lists no such case
T1-M2 | M | two first writes can both add the header | deferred | follow-up: the plan has one append for the row; a header race is rare
T3-M1 | M | argvFaults refuses lines that the old dispatch accepted | fixed | argvFaults checks those counts only where the line needs them
T3-M2 | M | branch for dispatch exit code 2 in flow-hook is dead | deferred | follow-up: remove the dead branch; no change of a decision
