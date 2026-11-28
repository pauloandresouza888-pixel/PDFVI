/* Builda e roda as suítes headless (ESM no repo → por isso .cjs).
   Uso: node test/build.cjs          → tudo
        node test/build.cjs three   → só uma (sim | store | ui | three)
   Os checks 3D precisam de react/three/drei como `external` pra compartilhar a
   MESMA instância do React (senão o hook dispatcher do test-renderer quebra). */
const es = require('esbuild');
const { execSync } = require('child_process');

const EXTERNAL = [
  'react', 'react-dom', 'react-dom/server', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime',
  'three', 'zustand', 'zustand/middleware', '@react-three/fiber', '@react-three/drei',
  '@react-three/postprocessing', '@react-three/test-renderer', 'maath', 'three-stdlib',
  '@use-gesture/react', 'react-merge-refs', 'detect-gpu', 'three-mesh-bvh',
];
const BANNER = { js: "import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" };

const CHECKS = {
  sim: ['test/simcheck.ts', 'test/out.mjs', false],
  store: ['test/storecheck.ts', 'test/store.mjs', false],
  ui: ['test/uicheck.tsx', 'test/ui.mjs', true],
  three: ['test/threecheck.tsx', 'test/three.mjs', true],
};

const only = process.argv[2];
const names = only ? [only] : Object.keys(CHECKS);
for (const n of names) {
  if (!CHECKS[n]) { console.log(`check desconhecido: ${n}`); process.exit(2); }
}

(async () => {
  await Promise.all(names.map(n => {
    const [entry, outfile, ext] = CHECKS[n];
    return es.build({
      entryPoints: [entry], bundle: true, outfile, format: 'esm', platform: 'node',
      alias: { '@': './src' }, jsx: 'automatic', logLevel: 'warning', supported: { 'top-level-await': true },
      ...(ext ? { external: EXTERNAL, banner: BANNER } : {}),
    });
  }));
  for (const n of names) {
    console.log(`\n──────── ${n}check ────────`);
    execSync(`node ${CHECKS[n][1]}`, { stdio: 'inherit' });
  }
  console.log('\n>>> SUÍTE COMPLETA OK');
})().catch(e => {
  console.log(String(e?.message ?? e).split('\n').slice(0, 14).join('\n'));
  console.log('BUILD/RUN FAIL');
  process.exit(1);
});
