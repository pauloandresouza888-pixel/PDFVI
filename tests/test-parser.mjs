import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseStructuredResponse,
  renderSafeMarkdown,
} from '../extension/shared/response-parser.js';

test('parseStructuredResponse parses multiple questions accurately including mid-stream output', () => {
  const sample = `### PERGUNTA 1
**Pergunta identificada:** Qual a complexidade da busca binária?
**Tipo:** Múltipla Escolha
**Resposta Direta:** Alternativa A — O(log n)
**Confiança:** Alta
**Explicação:** A cada passo o espaço de busca cai pela metade.

### PERGUNTA 2
**Pergunta identificada:** Qual a saída do código?
**Tipo:** Código
**Resposta Direta:** [2, 6]
**Confiança:** Alta
**Explicação:** \`[1,2,3].map((n,i) => n*i)\` gera \`[0, 2, 6]\`, e \`filter(Boolean)\` remove \`0\`.`;

  const parsed = parseStructuredResponse(sample);
  assert.equal(parsed.status, 'questions');
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.questions[0].index, 1);
  assert.equal(parsed.questions[0].type, 'Múltipla Escolha');
  assert.equal(parsed.questions[0].directAnswer, 'Alternativa A — O(log n)');
  assert.equal(parsed.questions[0].confidence, 'Alta');
  assert.equal(parsed.questions[1].index, 2);
  assert.equal(parsed.questions[1].directAnswer, '[2, 6]');
});

test('parseStructuredResponse detects NO_NEW_QUESTION and NO_QUESTION_FOUND', () => {
  assert.equal(parseStructuredResponse('NO_NEW_QUESTION').status, 'no_new_question');

  const noQ = parseStructuredResponse('NO_QUESTION_FOUND\nA tela mostra um artigo sobre arquitetura de software.');
  assert.equal(noQ.status, 'no_question_found');
  assert.match(noQ.summary, /artigo sobre arquitetura/);
});

test('renderSafeMarkdown prevents XSS while rendering code blocks and links safely', () => {
  const md = `Texto com <script>alert(1)</script> e **negrito** e [link](https://example.com) e [bad](javascript:alert(1)).

\`\`\`js
const x = "<span>";
\`\`\``;

  const html = renderSafeMarkdown(md);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('<strong>negrito</strong>'));
  assert.ok(html.includes('href="https://example.com"'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(html.includes('class="md-code-wrap"'));
});
