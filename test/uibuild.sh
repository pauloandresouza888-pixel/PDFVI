#!/bin/sh
cd /home/user/PDFVI
node -e "
require('esbuild').build({
  entryPoints:['test/uicheck.tsx'],bundle:true,outfile:'test/ui.mjs',format:'esm',platform:'node',
  jsx:'automatic',alias:{'@':'./src'},
  external:['react','react-dom','react-dom/server','react/jsx-runtime','react/jsx-dev-runtime','three','zustand','zustand/middleware','@react-three/fiber','@react-three/drei','@react-three/postprocessing','maath','three-stdlib'],
}).then(()=>require('child_process').execSync('node test/ui.mjs',{stdio:'inherit'})).catch(e=>{console.log('BUILD/RUN FAIL');process.exit(1)})
"
