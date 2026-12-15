// the run fails when a test leaves an entry in its temporary folder
export default { test: { provide: { tmpStrict: true } } }
