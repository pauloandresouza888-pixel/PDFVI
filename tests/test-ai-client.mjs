import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeScreen, callModel } from '../extension/shared/ai-client.js';
import { INTELLIGENCE_MODES } from '../extension/shared/providers.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../extension/shared/storage.js';

function createSSEResponse(events) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const evt of events) {
        controller.enqueue(encoder.encode(evt));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

test('callModel streams OpenAI SSE deltas cleanly', async () => {
  const mockFetch = async () => createSSEResponse([
    'data: {"choices":[{"delta":{"content":"### PERGUNTA 1\\n"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"**Resposta Direta:** 42"}}]}\n\n',
    'data: [DONE]\n\n',
  ]);

  const chunks = [];
  const full = await callModel({
    providerId: 'openai',
    apiKey: 'sk-test',
    model: 'gpt-6-astra',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'hi' }],
    onDelta: (d) => chunks.push(d),
    fetchImpl: mockFetch,
  });

  assert.equal(chunks.length, 2);
  assert.equal(full, '### PERGUNTA 1\n**Resposta Direta:** 42');
});

test('callModel ignores Gemini 4 internal thought parts while streaming answer parts', async () => {
  const mockFetch = async () => createSSEResponse([
    'data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"Deixa eu pensar..."}]}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"Alternativa C"}]}}]}\n\n',
  ]);

  const full = await callModel({
    providerId: 'gemini',
    apiKey: 'AIzaTest',
    model: 'gemini-4-argon',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'hi' }],
    fetchImpl: mockFetch,
  });

  assert.equal(full, 'Alternativa C');
});

test('callModel ignores Anthropic thinking_delta and emits only text_delta', async () => {
  const mockFetch = async () => createSSEResponse([
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"hidden"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Resposta final"}}\n\n',
  ]);

  const full = await callModel({
    providerId: 'anthropic',
    apiKey: 'sk-ant',
    model: 'claude-opus-5-5',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'hi' }],
    fetchImpl: mockFetch,
  });

  assert.equal(full, 'Resposta final');
});

test('analyzeScreen Consensus runs multiple frontier AIs in parallel and synthesizes verified answer', async () => {
  const settings = mergeSettings({
    ...DEFAULT_SETTINGS,
    activeProvider: 'openai',
    intelligenceMode: INTELLIGENCE_MODES.CONSENSUS,
    providers: {
      openai: { apiKey: 'sk-oai', smartModel: 'gpt-6-astra', fastModel: 'gpt-6.1-terra' },
      anthropic: { apiKey: 'sk-ant', smartModel: 'claude-opus-5-5', fastModel: 'claude-sonnet-5-5' },
      gemini: { apiKey: 'AIza-gem', smartModel: 'gemini-4-carbon', fastModel: 'gemini-4-neon' },
    },
  });

  let callCount = 0;
  const seenUrls = [];
  const mockFetch = async (url, init) => {
    seenUrls.push(url);
    callCount++;
    const body = JSON.parse(init.body);
    const isSynth = (body.system || body.systemInstruction?.parts?.[0]?.text || body.messages?.[0]?.content || '')
      .includes('Árbitro Consenso');

    if (isSynth) {
      return createSSEResponse([
        'data: {"choices":[{"delta":{"content":"### PERGUNTA 1\\n**Resposta Direta:** 960 requisições\\n**Explicação:** Consenso: 3/3 IAs concordaram."}}]}\n\n',
        'data: [DONE]\n\n',
      ]);
    }
    if (url.includes('openai.com')) {
      return new Response(JSON.stringify({
        choices: [{ message: { content: '### PERGUNTA 1\n**Resposta Direta:** 960 requisições' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('anthropic.com')) {
      return new Response(JSON.stringify({
        content: [{ type: 'text', text: '### PERGUNTA 1\n**Resposta Direta:** 960 requisições' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '### PERGUNTA 1\n**Resposta Direta:** 960 requisições' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  let latestCandidates = [];
  const res = await analyzeScreen({
    settings,
    mode: 'instant',
    captureMode: 'text',
    pageContext: { title: 'Teste', visibleText: '120 req em 15s, quantas em 2 min?' },
    onCandidateProgress: (c) => { latestCandidates = c; },
    fetchImpl: mockFetch,
  });

  assert.equal(callCount, 4); // 3 candidates + 1 synthesis arbiter
  assert.equal(latestCandidates.length, 3);
  assert.ok(latestCandidates.every((c) => c.status === 'done'));
  assert.match(res.text, /960 requisições/);
  assert.equal(res.meta.consensusCount, 3);
  assert.ok(seenUrls.some((u) => u.includes('openai.com')));
  assert.ok(seenUrls.some((u) => u.includes('anthropic.com')));
  assert.ok(seenUrls.some((u) => u.includes('googleapis.com')));
});

test('analyzeScreen returns friendly NO_API_KEY error when key is missing', async () => {
  const settings = mergeSettings({
    activeProvider: 'openai',
    providers: { openai: { apiKey: '' } },
  });

  await assert.rejects(
    () => analyzeScreen({ settings, captureMode: 'text', pageContext: { visibleText: 'Oi?' } }),
    /NO_API_KEY/
  );
});

test('analyzeScreen automatically falls back from paid Gemini 429 to free gemini-4-hydrogen', async () => {
  const settings = mergeSettings({
    activeProvider: 'gemini',
    intelligenceMode: INTELLIGENCE_MODES.SMART,
    providers: {
      gemini: { apiKey: 'AIza-free', smartModel: 'gemini-4-carbon', fastModel: 'gemini-4-hydrogen' },
    },
  });

  const triedUrls = [];
  const mockFetch = async (url) => {
    triedUrls.push(url);
    if (url.includes('gemini-4-carbon')) {
      return new Response(JSON.stringify({ error: { message: 'Quota exceeded for gemini-4-carbon' } }), { status: 429 });
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '### PERGUNTA 1\n**Resposta Direta:** 4' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  const res = await analyzeScreen({
    settings,
    captureMode: 'text',
    pageContext: { visibleText: 'Quanto é 2+2?' },
    fetchImpl: mockFetch,
  });

  assert.equal(triedUrls.length, 2);
  assert.ok(triedUrls[0].includes('gemini-4-carbon'));
  assert.ok(triedUrls[1].includes('gemini-4-hydrogen'));
  assert.equal(res.meta.model, 'gemini-4-hydrogen');
  assert.match(res.text, /4/);
});

test('analyzeScreen falls back across providers on 429 (OpenAI -> Groq)', async () => {
  const settings = mergeSettings({
    activeProvider: 'openai',
    intelligenceMode: INTELLIGENCE_MODES.INSTANT,
    providers: {
      openai: { apiKey: 'sk-empty', fastModel: 'gpt-6.1-terra' },
      groq: { apiKey: 'gsk-free', fastModel: 'qwen/qwen3.6-27b' },
    },
  });

  const triedUrls = [];
  const mockFetch = async (url) => {
    triedUrls.push(url);
    if (url.includes('openai.com')) {
      return new Response(JSON.stringify({ error: { message: 'You exceeded your current quota' } }), { status: 429 });
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: '### PERGUNTA 1\n**Resposta Direta:** Brasília' } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  const res = await analyzeScreen({
    settings,
    captureMode: 'text',
    pageContext: { visibleText: 'Qual a capital do Brasil?' },
    fetchImpl: mockFetch,
  });

  assert.equal(triedUrls.length, 2);
  assert.ok(triedUrls[0].includes('openai.com'));
  assert.ok(triedUrls[1].includes('api.groq.com'));
  assert.equal(res.meta.providerId, 'groq');
  assert.match(res.text, /Brasília/);
});
