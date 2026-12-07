/* Plano de renderização em canvas: cada "shot" é um trecho de 4–8 s com
   foto + movimento de câmera + tipografia/legenda desenhadas por JS puro.
   Exporta window.SHOTS (calculado) para o renderer. */
(() => {
  const D = window.CINE_DATA;
  const NAMES = { '01': 'consulta', '02': 'mucosa', '03': 'moldagem', '04': 'modelo', '05': 'prova', '06': 'articulador', '07': 'protese', '08': 'sorriso', '09': 'rc' };
  const CH = Object.keys(D.caps);
  const TOTAL = CH.reduce((a, k) => a + Number(D.dur[k]), 0);

  /* --- divide cada capítulo em shots de ~6,5 s --- */
  const shots = [];
  let clock = 0;
  for (const cap of CH) {
    const dur = Number(D.dur[cap]);
    const beats = D.beats[cap];
    const n = Math.max(1, Math.round(dur / 6.5));
    // distribui os beats nas fatias
    const per = dur / n;
    for (let s = 0; s < n; s++) {
      const t0 = clock + s * per, t1 = clock + (s + 1) * per;
      const b = beats[Math.min(beats.length - 1, Math.floor((s / n) * beats.length))];
      shots.push({ cap, idx: s, t0, t1, d: per, beat: b, img: b.img || '01', firstOfChapter: s === 0 });
    }
    clock += dur;
  }

  /* --- legendas por shot: pega as do capítulo que caem na janela --- */
  for (const sh of shots) {
    const rel0 = sh.t0 - startOf(sh.cap), rel1 = sh.t1 - startOf(sh.cap);
    const ls = D.caps[sh.cap].filter(c => c.t + c.d > rel0 && c.t < rel1);
    sh.lines = ls.map(c => ({ a: Math.max(sh.t0, startOf(sh.cap) + c.t), b: Math.min(sh.t1, startOf(sh.cap) + c.t + c.d), s: c.s }));
    // garante pelo menos uma linha visível
    if (!sh.lines.length) {
      const c = D.caps[sh.cap].find(x => x.t + x.d > rel0) || D.caps[sh.cap][0];
      sh.lines = [{ a: sh.t0, b: sh.t1, s: c.s }];
    }
  }
  function startOf(cap) { let a = 0; for (const k of CH) { if (k === cap) return a; a += Number(D.dur[k]); } return 0; }

  /* --- movimento de câmera determinístico por shot --- */
  const MOVES = ['pushIn', 'driftLeft', 'pullOut', 'driftUp', 'pushIn', 'driftRight', 'pullOut', 'driftLeft'];
  shots.forEach((sh, i) => { sh.move = MOVES[i % MOVES.length]; });

  window.SHOTS = shots;
  window.CINE_TOTAL = TOTAL;
  window.CINE_CH = CH;
})();
