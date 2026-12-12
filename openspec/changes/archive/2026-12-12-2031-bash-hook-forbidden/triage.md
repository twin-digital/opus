T1-I1 | I | a ")" in a heredoc body ends the substitution | fixed | test added, skipBodies in shell-words.mjs
T1-I2 | I | a quoted ")" in a substitution hides a command | fixed | findEnd tracks quotes, test added
T1-M1 | M | no handling of # comments and $((...)) | deferred | follow-up: low risk, logged by the reviewer
T1-M2 | M | an unquoted heredoc body skips the $(...) in it | deferred | follow-up: low risk, logged by the reviewer
T1-M3 | M | ANSI-C quote with an escaped single quote not handled | deferred | follow-up: rare form, logged by the reviewer
T2-I1 | I | gh --repo=x and -Rx forms hide a forbidden command | fixed | refusesGh skips each option word, tests added
T2-I2 | I | node --import x --test passes the heavy check | fixed | option values skipped, tests added
T2-I3 | I | pnpm exec tsc --version refused against the spec | fixed | rawFrom sees program arguments, tests added
T2-M1 | M | turbo run --filter x build passes | deferred | follow-up: logged by the reviewer
T2-M2 | M | npm -w x test and run-script pass | deferred | follow-up: logged by the reviewer
T2-M3 | M | npx -p foo vitest gives null | deferred | follow-up: logged by the reviewer
T2-M4 | M | fix report lacks failing line of each test | deferred | follow-up: report text only
T3-I1 | I | process tests lack the 10 s spawn timeout | fixed | call() uses spawnSync with timeout 10000
