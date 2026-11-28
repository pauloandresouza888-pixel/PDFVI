#!/bin/sh
cd /home/user/PDFVI
node -e "
const es=require('esbuild');
const EX=['react','react-dom','react-dom/server','react/jsx-runtime','react/jsx-dev-runtime','three','zustand','zustand/middleware','@react-three/fiber','@react-three/drei','@react-three/postprocessing','maath','three-stdlib'];
const b=(e,o,x)=>es.build({entryPoints:[e],bundle:true,outfile:o,format:'esm',platform:'node',alias:{'@':'./src'},jsx:'automatic',...(x?{external:EX,banner:{js:\"import{createRequire as __cr}from'module';const require=__cr(import.meta.url);\"}}:{})});
const run=f=>new Promise((res,rej)=>{try{require('child_process').execSync(f,{stdio:'inherit'});res()}catch(e){rej(e)}});
Promise.all([b('test/simcheck.ts','test/out.mjs'),b('test/storecheck.ts','test/store.mjs'),b('test/uicheck.tsx','test/ui.mjs',1)])
 .then(()=>run('node test/out.mjs'))
 .then(()=>run('node test/store.mjs'))
 .then(()=>run('node test/ui.mjs'))
 .then(()=>console.log('\n>>> SUÍTE COMPLETA OK'))
 .catch(e=>{console.log('FAIL');process.exit(1)});
"
