// A short-lived Node process keeps compiler memory and legacy browser shims out of the extension host.
const { format } = require('node:util');
const reply = process.stdout.write.bind(process.stdout);
console.log = console.info = (...args) => process.stderr.write(format(...args)+'\n');
let input='';
process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{ input+=chunk; if(input.length>32*1024*1024) { process.stderr.write('Propagation request too large'); process.exit(1); } });
process.stdin.on('end',async()=> {
  try {
    const {propagate}=require('./prefab-tools.cjs');
    const result=await propagate(JSON.parse(input));
    reply('__DNTI_RESULT__'+JSON.stringify(result)+'\n');
  } catch(error) {
    reply('__DNTI_RESULT__'+JSON.stringify({error:error.message})+'\n');
    process.exitCode=1;
  }
});
