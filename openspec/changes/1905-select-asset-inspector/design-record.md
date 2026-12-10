# Design record

Text that no implementer needs.

## The place of the asset header

The issue settles the parts of the header (larger picture, media type, size in pixels, uses). The planner considered three places for the header:

1. Header above the groups, picture at the start and the facts at its side (chosen): it reads as the identity of the asset, as the heading of an entity does, and it wraps on a narrow column.
2. The facts as one more group (`fieldset`) with read-only rows: a group means a component, so a designer reads it as data that can change.
3. The picture in the column of the list, below the selected row: the column is 288 pixels wide, and the picture would push the other rows down.
