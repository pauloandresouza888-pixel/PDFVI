#!/bin/sh
# perfil passo-a-passo de uma passada: CASE=stock|gt25|pro  LC=off  DUMP=1.2
cd "$(dirname "$0")/.."
CASE=${CASE:-pro} LC=${LC:-on} DUMP=${DUMP:-1.2} node -e "
require('esbuild').build({entryPoints:['test/diag.ts'],bundle:true,outfile:'test/diag.mjs',format:'esm',platform:'node',alias:{'@':'./src'}})
 .then(()=>require('child_process').execSync('node test/diag.mjs',{stdio:'inherit'}))
 .catch(e=>{console.log('build fail');process.exit(1)})"
