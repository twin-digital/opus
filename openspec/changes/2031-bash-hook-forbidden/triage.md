T1-I1 | I | a ")" in a heredoc body ends the substitution | fixed | test added, skipBodies in shell-words.mjs
T1-I2 | I | a quoted ")" in a substitution hides a command | fixed | findEnd tracks quotes, test added
T1-M1 | M | no handling of # comments and $((...)) | deferred | follow-up: low risk, logged by the reviewer
T1-M2 | M | an unquoted heredoc body skips the $(...) in it | deferred | follow-up: low risk, logged by the reviewer
T1-M3 | M | ANSI-C quote with an escaped single quote not handled | deferred | follow-up: rare form, logged by the reviewer
