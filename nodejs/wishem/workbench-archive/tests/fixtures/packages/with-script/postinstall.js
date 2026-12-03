import { writeFileSync } from 'node:fs'

// The path comes from the test. With no path, the file goes in the folder of the package.
writeFileSync(process.env.WISHEM_RAN_FILE ?? 'ran.txt', 'ran\n')
