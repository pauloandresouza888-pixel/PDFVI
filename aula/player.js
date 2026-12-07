import { slides } from './slides-parte1.js';
import { slides2 } from './slides-parte2.js';
import { slides3 } from './slides-parte3.js';
import { wireQuizzes } from './slides-parte1.js';

/* Player enxuto: uma cena = um capítulo. Usado para gravar o vídeo e para
   assistir a aula em tela cheia sem painel nem navegação. */
const ALL = [...slides(), ...slides2(), ...slides3()];
const deck = document.getElementById('deck');
const headNum = document.getElementById('head-num');
const headTitle = document.getElementById('head-title');
const headSub = document.getElementById('head-sub');
const chip = document.getElementById('chap-chip');
const vfill = document.getElementById('vfill');
const vtime = document.getElementById('vtime');
const vchap = document.getElementById('vchap');
const wrap = document.getElementById('deckWrap');
const stage = document.getElementById('aula');

function render(i) {
  const s = ALL[i];
  headNum.textContent = s.num;
  headTitle.textContent = s.titulo;
  headSub.textContent = s.sub || '';
  chip.textContent = `Capítulo ${i + 1} de ${ALL.length}`;
  vchap.innerHTML = `Prótese Total — Abeno p. 11–60 · <b>${String(i + 1).padStart(2, '0')} ${s.titulo}</b>`;
  // 1920px é largo demais para o layout: centraliza o conteúdo em 1340px
  deck.innerHTML = `<div class="pv-inner">${s.html}</div>`;
  wireQuizzes(deck);
  deck.querySelectorAll('.acc > b').forEach(b => {
    if (!b.dataset.wired) { b.dataset.wired = '1'; b.onclick = () => b.parentElement.classList.toggle('open'); }
  });
  if (s.mount) s.mount(deck);
  deck.scrollTop = 0;
}

window.PT = {
  count: () => ALL.length,
  show: render,
  /* topo do deck rolado até certo ponto (para "acompanhar" o texto) */
  scrollTo: (y, smooth = false) => {
    deck.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
  },
  maxScroll: () => Math.max(0, deck.scrollHeight - deck.clientHeight),
  height: () => deck.scrollHeight,
  hideShell: () => { stage.style.display = 'none'; },
  stageBox: () => wrap.getBoundingClientRect().toJSON(),
  ready: () => document.fonts.ready.then(() => true),
  bar: (elapsed, total) => {
    const f = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    vfill.style.width = Math.min(100, (elapsed / total) * 100).toFixed(2) + '%';
    vtime.textContent = `${f(elapsed)} / ${f(total)}`;
  },
};
render(0);
