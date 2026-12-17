export const USAGE = [
  'usage: wishem new <folder>',
  '       wishem workbench [<folder>] [--port <number>] [--hub-port <number>]',
  '       wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
  '       wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>] [--replace]',
  '       wishem export --build <folder> --out <file.zip> [--replace]',
  '       wishem test [<folder>]',
  '       wishem actions [<folder>] [--session <id>] [--json]',
  '       wishem id <entity|component|component-type|field|asset>',
].join('\n')
