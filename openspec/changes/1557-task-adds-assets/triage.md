T1-I1 | I | changeset holds several distinct changes in one file | fixed | text-only fix 3cc23f783
T1-M1 | M | new README heading captures unrelated paragraphs | fixed | text-only fix 3cc23f783
T2-M1 | M | list copy test cannot fail without copyOf | deferred | follow-up: hub.submit already copies the payload, test needs another path
T2-M2 | M | add-asset changeset holds two changes | fixed | text-only fix 7240cea55
T2-M3 | M | bench changeset text not true of link-size | fixed | text-only fix 7240cea55
T2-M4 | M | two doc comment lines over wrap width | fixed | text-only fix 7240cea55
T3-I1 | I | annotated pure handler returning newAssets passes the check | escalated | design choice: D8 reads the declared result type
T3-M1 | M | pure handler with only newAssets gets TypeScript error | escalated | design choice: spec wording or check order, same ruling as T3-I1
T3-M2 | M | script-api gives wrong write order with newAssets | fixed | text-only fix 8a3efe64
T3-M3 | M | guide-check fixture gives accept as a list | deferred | follow-up: accept must be one string, cast hides it
