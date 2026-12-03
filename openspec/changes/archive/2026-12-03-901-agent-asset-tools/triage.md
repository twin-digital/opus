T1-I1 | I | checkSvg accepts a CSS escape that hides url( | fixed | backslash and /* refused; re-review clean (4ab2338e)
T1-M1 | M | checkSvg accepts characters that XML 1.0 forbids | fixed | refused in the whole text
T1-M2 | M | single-line doc comment in image.ts | fixed | made multi-line
T2-I1 | I | new diagram label covers the product link line | fixed | label moved and re-rendered; re-review clean (a69a1a8b)
T2-M1 | M | new arrow crosses other lanes | rejected | the task checks labels only; lines crossing is not a label crossing
T2-M2 | M | label box ends 1.35 px from a line | deferred | follow-up #1175
T3-I1 | I | addAsset and removeAsset come before putImage, spec order differs | fixed | order changed; re-review clean (407e0650)
T3-M1 | M | README ID prefix line lacks a_ | fixed | line corrected
T3-M2 | M | README setEnabled paragraph lacks a_ | fixed | paragraph corrected
T4-M1 | M | query gives bytes null for a non-string bytes value | deferred | follow-up #1175
T5-M1 | M | README topic row has no test | deferred | follow-up #1175
T5-M2 | M | implementer claim that call-tools.guide.test needs Docker is wrong | rejected | claim only, no code fault; test passes after build (1 test)
T5-M3 | M | Zod check of json block cannot catch values over D5 limits | deferred | follow-up #1175; spec asks the schema check only
T6-M1 | M | each start of e2e-server --agent-ring leaves a git-ignored product folder | deferred | follow-up #1175
F-I1 | I | --agent-ring mode missing in modeName of #1059 | fixed | modeName has agent-ring, folder .e2e-agent-ring-wb-views ignored in git; e2e-server.modes.test.ts
F-I2 | I | test guide steps 4 and 5 give a result a person does not see | fixed | design.md steps 4 and 5 say "Not running", then Run and Pause; timeout line says 150 s
F-M1 | M | guide topic assets names fields that do not exist | fixed | assets.md names the bytes field of Image and the image field of Sprite; guide-topics.test.ts checks the labels against sample-product
F-M2 | M | checkSvg accepts text that is not well formed | fixed | tag white space is [ \t\r\n]; "--" in a comment and "]]>" in text refused; tests in image.test.ts
F-M3 | M | two refusals of checkSvg have no test | fixed | tests for xlink:href without xmlns:xlink and for a comment that does not end
F-M4 | M | DOCTYPE refusal does not name the DOCTYPE | fixed | refusal text says "a DOCTYPE is not allowed."; test expects "DOCTYPE"
F-M5 | M | putImage schema has no maximum for rows, row length, svg | fixed | schema maximums 128 rows, 256 units per row, 262144 characters of svg; put-image-schema.test.ts tests the edge and one past
