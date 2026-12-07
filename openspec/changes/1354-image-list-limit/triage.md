# Triage of 1354-image-list-limit

T1-M1 | M | the keys of image and asset items had no test | fixed | 3fd18e5c adds identity tests; re-review saw each key break fail

T1-M2 | M | the 20-item asset specimens had an empty select and disabled Add | fixed | 3fd18e5c gives 22 options; re-review checked the baselines

T2-I1 | I | no test guards the newest last in the view-api line | fixed | 069c31ce adds the assertion; re-review saw the break fail
