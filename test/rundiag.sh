#!/bin/sh
cd /home/user/PDFVI
node -e "require('esbuild').build({entryPoints:['test/diag.ts'],bundle:true,outfile:'test/diag.mjs',format:'esm',platform:'node',alias:{'@':'./src'}}).then(()=>require('child_process').execSync('node test/diag.mjs',{stdio:'inherit'})).catch(e=>{console.log('BUILD FAIL',e.message);process.exit(1)})"
