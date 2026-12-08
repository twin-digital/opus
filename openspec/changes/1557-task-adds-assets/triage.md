T1-I1 | I | changeset holds several distinct changes in one file | fixed | text-only fix 3cc23f783
T1-M1 | M | new README heading captures unrelated paragraphs | fixed | text-only fix 3cc23f783
T2-M1 | M | list copy test cannot fail without copyOf | deferred | follow-up: hub.submit already copies the payload, test needs another path
T2-M2 | M | add-asset changeset holds two changes | fixed | text-only fix 7240cea55
T2-M3 | M | bench changeset text not true of link-size | fixed | text-only fix 7240cea55
T2-M4 | M | two doc comment lines over wrap width | fixed | text-only fix 7240cea55
T3-I1 | I | annotated pure handler returning newAssets passes the check | fixed | ruling R1: the check reads the inferred return types of the object literal
T3-M1 | M | pure handler with only newAssets gets TypeScript error | fixed | ruling R2: spec and D8 wording, no code change
Gap of T3-I1 | the check gives no newAssets problem for some forms of the default export | deferred #1590 | follow-up: ruling R3, the update subsystem refuses the result at run time
T3-M2 | M | script-api gives wrong write order with newAssets | fixed | text-only fix 8a3efe64
T3-M3 | M | guide-check fixture gives accept as a list | deferred | follow-up: accept must be one string, cast hides it
T4-I1 | I | test guide steps give results the product does not show | fixed | text-only fix 9d6a59341
T4-M1 | M | field write into a product asset prints the field ID | deferred | follow-up: labelOf predates the change, workbench-scripts spec asks the label
T4-M2 | M | destructured newId fails the unbound-method lint rule | deferred | follow-up: type of Task 1 and guide example, example runs
T4-M3 | M | untyped two-component asset fails the type check | deferred | follow-up: one guide sentence, outside Task 4
T4-M4 | M | dependents changeset text wrong for two packages | fixed | text-only fix 9d6a59341
