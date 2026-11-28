import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INTELLIGENCE_MODES,
  PROVIDER_IDS,
  buildProviderRequest,
  classifyComplexity,
  resolveProviderExecution,
} from '../extension/shared/providers.js';

const SAMPLE_IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

test('OpenAI GPT-6 uses max_completion_tokens instead of max_tokens and sets reasoning_effort', () => {
  const req = buildProviderRequest({
    providerId: PROVIDER_IDS.OPENAI,
    apiKey: 'sk-test',
    model: 'gpt-6-astra',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'Qual a resposta?', imageDataUrl: SAMPLE_IMG }],
    effort: 'high',
    stream: true,
    maxTokens: 2048,
  });

  assert.equal(req.format, 'openai');
  assert.equal(req.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(req.headers.Authorization, 'Bearer sk-test');
  assert.equal(req.body.max_tokens, undefined);
  assert.equal(req.body.max_completion_tokens, 4096);
  assert.equal(req.body.reasoning_effort, 'high');
  assert.equal(req.body.temperature, undefined);
  assert.equal(req.body.messages[1].content[1].type, 'image_url');
  assert.equal(req.body.messages[1].content[1].image_url.url, SAMPLE_IMG);
});

test('Anthropic Claude 5.5 / Fable 5.2 sends browser CORS opt-in and output_config.effort without invalid thinking flags', () => {
  const req = buildProviderRequest({
    providerId: PROVIDER_IDS.ANTHROPIC,
    apiKey: 'sk-ant-test',
    model: 'claude-opus-5-5',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'Resolva', imageDataUrl: SAMPLE_IMG }],
    effort: 'high',
    stream: true,
    maxTokens: 2048,
  });

  assert.equal(req.format, 'anthropic');
  assert.equal(req.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(req.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(req.headers['x-api-key'], 'sk-ant-test');
  assert.deepEqual(req.body.output_config, { effort: 'high' });
  assert.equal(req.body.thinking, undefined);
  assert.equal(req.body.temperature, undefined);
  assert.equal(req.body.max_tokens, 8192);
  // Image must come before text
  assert.equal(req.body.messages[0].content[0].type, 'image');
  assert.equal(req.body.messages[0].content[0].source.media_type, 'image/jpeg');
  assert.equal(req.body.messages[0].content[1].type, 'text');
});

test('Google Gemini 4 uses x-goog-api-key and thinkingConfig.thinkingLevel', () => {
  const req = buildProviderRequest({
    providerId: PROVIDER_IDS.GEMINI,
    apiKey: 'AIzaTest',
    model: 'gemini-4-carbon',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'Leia a imagem', imageDataUrl: SAMPLE_IMG }],
    effort: 'low',
    stream: true,
  });

  assert.equal(req.format, 'gemini');
  assert.equal(
    req.url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-carbon:streamGenerateContent?alt=sse'
  );
  assert.equal(req.headers['x-goog-api-key'], 'AIzaTest');
  assert.deepEqual(req.body.generationConfig.thinkingConfig, { thinkingLevel: 'LOW' });
  assert.equal(req.body.contents[0].parts[0].inlineData.mimeType, 'image/jpeg');
  assert.equal(req.body.contents[0].parts[1].text, 'Leia a imagem');
});

test('OpenRouter adds attribution headers and routes frontier model IDs', () => {
  const req = buildProviderRequest({
    providerId: PROVIDER_IDS.OPENROUTER,
    apiKey: 'sk-or-test',
    model: 'anthropic/claude-opus-5.5',
    systemPrompt: 'sys',
    messages: [{ role: 'user', text: 'oi' }],
    stream: false,
  });

  assert.equal(req.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.ok(req.headers['HTTP-Referer']);
  assert.equal(req.headers['X-Title'], 'TelaIA Chrome Extension');
  assert.equal(req.body.max_tokens, 4096);
});

test('classifyComplexity and resolveProviderExecution route simple vs hard screens properly', () => {
  const simple = classifyComplexity({ pageText: 'Qual a capital da França?' });
  const hard = classifyComplexity({
    pageText: 'Calcule a integral ∫ x^2 dx e analise a complexidade do algoritmo:\n```js\nfunction f(n){return n}\n```',
  });

  assert.equal(simple, 'fast');
  assert.equal(hard, 'smart');

  const cfg = {
    providerId: 'openai',
    apiKey: 'sk-1',
    fastModel: 'gpt-6.1-terra',
    smartModel: 'gpt-6-astra',
  };

  const execAutoSimple = resolveProviderExecution(cfg, {
    intelligenceMode: INTELLIGENCE_MODES.AUTO,
    complexity: simple,
  });
  assert.equal(execAutoSimple.model, 'gpt-6.1-terra');
  assert.equal(execAutoSimple.effort, 'low');

  const execAutoHard = resolveProviderExecution(cfg, {
    intelligenceMode: INTELLIGENCE_MODES.AUTO,
    complexity: hard,
  });
  assert.equal(execAutoHard.model, 'gpt-6-astra');
  assert.equal(execAutoHard.effort, 'medium');

  const execSmart = resolveProviderExecution(cfg, {
    intelligenceMode: INTELLIGENCE_MODES.SMART,
    complexity: simple,
  });
  assert.equal(execSmart.model, 'gpt-6-astra');
  assert.equal(execSmart.effort, 'high');
});
