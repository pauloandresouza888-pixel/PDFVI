import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeTextSimilarity,
  computeVisualSignatureFromRGBA,
  filterNewParsedQuestions,
  hasSignificantVisualChange,
  isDuplicateQuestion,
} from '../extension/shared/dedupe.js';

test('dedupe detects similar Portuguese questions regardless of accents and punctuation', () => {
  const a = 'Qual é a complexidade de tempo da busca binária?';
  const b = 'qual e a complexidade de tempo da busca binaria';
  assert.equal(computeTextSimilarity(a, b), 1);
  assert.equal(isDuplicateQuestion(b, [a]), true);

  const c = 'Qual será a saída do código Python abaixo?';
  assert.equal(isDuplicateQuestion(c, [a]), false);
});

test('filterNewParsedQuestions strips already-answered items in live mode', () => {
  const recent = ['Qual a capital do Brasil?'];
  const incoming = [
    { index: 1, question: 'Qual a capital do Brasil', directAnswer: 'Brasília' },
    { index: 2, question: 'Quanto é 15 * 8?', directAnswer: '120' },
  ];
  const fresh = filterNewParsedQuestions(incoming, recent);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].directAnswer, '120');
});

test('visual frame signature distinguishes static vs changed screens', () => {
  const frameA = new Uint8Array(9 * 8 * 4).fill(20);
  const frameA2 = new Uint8Array(9 * 8 * 4).fill(21); // tiny 1-luma noise
  const frameB = new Uint8Array(9 * 8 * 4);
  for (let i = 0; i < frameB.length; i += 4) {
    frameB[i] = (i % 250);
    frameB[i + 1] = 180;
    frameB[i + 2] = 220;
    frameB[i + 3] = 255;
  }

  const sigA = computeVisualSignatureFromRGBA(frameA);
  const sigA2 = computeVisualSignatureFromRGBA(frameA2);
  const sigB = computeVisualSignatureFromRGBA(frameB);

  assert.equal(hasSignificantVisualChange(sigA, sigA2), false);
  assert.equal(hasSignificantVisualChange(sigA, sigB), true);
});
