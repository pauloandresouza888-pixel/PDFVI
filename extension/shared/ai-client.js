/**
 * Unified streaming AI client + Smart Router + Automatic 429 Quota Fallback + Multi-AI Consensus Engine.
 */

import {
  INTELLIGENCE_MODES,
  buildProviderRequest,
  classifyComplexity,
  getFallbackModelsForProvider,
  getProviderMeta,
  resolveProviderExecution,
} from './providers.js';
import {
  buildConsensusSynthesisPrompt,
  buildScreenUserPrompt,
  buildSystemPrompt,
} from './prompts.js';
import {
  extractDeltaFromSSEEvent,
  extractTextFromJSONResponse,
  readSSEStream,
} from './sse.js';

export class ProviderApiError extends Error {
  constructor(message, { status = 0, providerId = '', isQuota = false } = {}) {
    super(message);
    this.name = 'ProviderApiError';
    this.status = status;
    this.providerId = providerId;
    this.isQuota = isQuota;
  }
}

export function isQuotaOrRateError(err, status = 0, rawBody = '') {
  if (err?.isQuota) return true;
  if (status === 429 || status === 402) return true;
  const hay = `${err?.message || ''} ${rawBody || ''}`.toLowerCase();
  return /quota|rate[_\s-]?limit|resource_exhausted|insufficient_quota|too many requests|credit|billing|limit:\s*0/.test(hay);
}

export function formatApiError(status, rawBody, providerId) {
  const meta = getProviderMeta(providerId);
  let detail = '';
  try {
    const json = JSON.parse(rawBody);
    detail = json?.error?.message || json?.message || rawBody;
  } catch {
    detail = rawBody;
  }
  detail = String(detail || '').trim().slice(0, 320);

  if (status === 401 || status === 403) {
    return `${meta.shortName}: Chave de API inválida ou sem permissão (${status}).${detail ? ` Detalhe: ${detail}` : ''}`;
  }
  if (status === 404) {
    return `${meta.shortName}: Modelo ou endpoint não encontrado (404). Verifique o modelo selecionado.${detail ? ` Detalhe: ${detail}` : ''}`;
  }
  if (status === 429 || status === 402) {
    return `${meta.shortName}: Limite de cota/requisições atingido (${status}).${detail ? ` Detalhe: ${detail}` : ''}`;
  }
  if (status >= 500) {
    return `${meta.shortName}: Serviço temporariamente indisponível (${status}). Tente novamente ou troque de provedor.`;
  }
  return `${meta.shortName}: Erro HTTP ${status}.${detail ? ` ${detail}` : ''}`;
}

function modelSupportsVision(providerId, modelId) {
  const meta = getProviderMeta(providerId);
  const found = (meta.models || []).find((m) => m.id === modelId);
  if (found && found.vision === false) return false;
  return true;
}

export async function callModel({
  providerId,
  baseUrl,
  apiKey,
  model,
  effort = 'medium',
  imageDetail = 'auto',
  systemPrompt,
  messages,
  stream = true,
  maxTokens = 4096,
  onDelta,
  signal,
  fetchImpl = globalThis.fetch,
}) {
  const spec = buildProviderRequest({
    providerId,
    baseUrl,
    apiKey,
    model,
    systemPrompt,
    messages,
    effort,
    stream,
    maxTokens,
    imageDetail,
  });

  const response = await fetchImpl(spec.url, {
    method: 'POST',
    headers: spec.headers,
    body: JSON.stringify(spec.body),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new ProviderApiError(formatApiError(response.status, errText, providerId), {
      status: response.status,
      providerId,
      isQuota: isQuotaOrRateError(null, response.status, errText),
    });
  }

  const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
  const isSSE = stream && response.body && (contentType.includes('text/event-stream') || contentType === '');

  if (isSSE) {
    let fullText = '';
    for await (const evt of readSSEStream(response.body)) {
      const delta = extractDeltaFromSSEEvent(spec.format, evt);
      if (delta) {
        fullText += delta;
        if (onDelta) onDelta(delta, fullText);
      }
    }
    return fullText.trim();
  }

  const json = await response.json();
  const text = extractTextFromJSONResponse(spec.format, json).trim();
  if (text && onDelta) onDelta(text, text);
  return text;
}

export function getConfiguredConsensusSlots(settings) {
  const providersMap = settings?.providers || {};
  const explicitSlots = Array.isArray(settings?.consensusSlots) ? settings.consensusSlots : [];

  if (explicitSlots.length > 0) {
    const valid = explicitSlots.filter((slot) => {
      if (!slot?.enabled || slot.providerId === 'chrome_ai') return false;
      const cfg = providersMap[slot.providerId];
      if (!cfg) return false;
      return slot.providerId === 'custom' ? Boolean(cfg.baseUrl) : Boolean(cfg.apiKey?.trim());
    });
    if (valid.length > 0) {
      return valid.map((slot) => {
        const cfg = providersMap[slot.providerId];
        return {
          id: `${slot.providerId}:${slot.model}`,
          providerId: slot.providerId,
          providerLabel: getProviderMeta(slot.providerId).shortName,
          model: slot.model,
          apiKey: cfg.apiKey || '',
          baseUrl: cfg.baseUrl || getProviderMeta(slot.providerId).baseUrl,
        };
      });
    }
  }

  const priorityOrder = ['openai', 'anthropic', 'gemini', 'groq', 'github', 'openrouter', 'custom'];
  const slots = [];
  for (const pid of priorityOrder) {
    const cfg = providersMap[pid];
    if (!cfg) continue;
    const hasAccess = pid === 'custom' ? Boolean(cfg.baseUrl?.trim()) : Boolean(cfg.apiKey?.trim());
    if (!hasAccess) continue;
    const meta = getProviderMeta(pid);
    slots.push({
      id: `${pid}:${cfg.smartModel || meta.defaultSmartModel}`,
      providerId: pid,
      providerLabel: meta.shortName,
      model: cfg.smartModel || meta.defaultSmartModel,
      apiKey: cfg.apiKey || '',
      baseUrl: cfg.baseUrl || meta.baseUrl,
    });
  }
  return slots.slice(0, 3);
}

function buildFallbackExecutionQueue(settings, primaryExec, complexity) {
  const queue = [primaryExec];
  const seen = new Set([`${primaryExec.providerId}:${primaryExec.model}`]);

  // 1) Free/lighter models on the same provider
  for (const fbModel of getFallbackModelsForProvider(primaryExec.providerId, primaryExec.model)) {
    const key = `${primaryExec.providerId}:${fbModel}`;
    if (!seen.has(key)) {
      seen.add(key);
      queue.push({
        ...primaryExec,
        model: fbModel,
        tier: 'fast',
        effort: 'low',
        fallbackReason: `Troca automática para modelo gratuito/leve (${fbModel})`,
      });
    }
  }

  // 2) Other configured cloud providers
  const backupOrder = ['groq', 'gemini', 'github', 'openrouter', 'openai', 'anthropic', 'custom'];
  for (const pid of backupOrder) {
    if (pid === primaryExec.providerId) continue;
    const cfg = settings?.providers?.[pid];
    if (!cfg) continue;
    const hasAccess = pid === 'custom' ? Boolean(cfg.baseUrl?.trim()) : Boolean(cfg.apiKey?.trim());
    if (!hasAccess) continue;

    const exec = resolveProviderExecution(
      { ...cfg, providerId: pid },
      { intelligenceMode: INTELLIGENCE_MODES.AUTO, complexity }
    );
    const key = `${exec.providerId}:${exec.model}`;
    if (!seen.has(key)) {
      seen.add(key);
      queue.push({
        ...exec,
        fallbackReason: `Troca automática para ${getProviderMeta(pid).shortName} após limite de cota`,
      });
    }

    for (const fbModel of getFallbackModelsForProvider(pid, exec.model)) {
      const fbKey = `${pid}:${fbModel}`;
      if (!seen.has(fbKey)) {
        seen.add(fbKey);
        queue.push({
          ...exec,
          model: fbModel,
          tier: 'fast',
          effort: 'low',
          fallbackReason: `Troca automática para ${getProviderMeta(pid).shortName} (${fbModel})`,
        });
      }
    }
  }

  return queue;
}

export async function analyzeScreen({
  settings,
  mode = 'instant', // 'instant' | 'live'
  captureMode = 'hybrid', // 'hybrid' | 'vision' | 'text'
  imageDataUrl = null,
  pageContext = null,
  recentQuestions = [],
  userHint = '',
  intelligenceOverride = null,
  onMeta,
  onDelta,
  onCandidateProgress,
  signal,
  fetchImpl = globalThis.fetch,
}) {
  const intelligenceMode = intelligenceOverride || settings?.intelligenceMode || INTELLIGENCE_MODES.AUTO;
  const effectiveImage = captureMode === 'text' ? null : imageDataUrl;
  const effectiveContext = captureMode === 'vision' ? { title: pageContext?.title, url: pageContext?.url } : pageContext;

  const systemPrompt = buildSystemPrompt({
    mode,
    answerStyle: settings?.answerStyle || 'balanced',
    responseLanguage: settings?.responseLanguage || 'pt-BR',
  });

  const userPrompt = buildScreenUserPrompt({
    mode,
    pageContext: effectiveContext,
    recentQuestions,
    userHint,
  });

  if (intelligenceMode === INTELLIGENCE_MODES.CONSENSUS && mode !== 'live') {
    const slots = getConfiguredConsensusSlots(settings);
    if (slots.length >= 2) {
      return runConsensusFlow({
        slots,
        settings,
        systemPrompt,
        messages: [{ role: 'user', text: userPrompt, imageDataUrl: effectiveImage }],
        imageDataUrl: effectiveImage,
        onMeta,
        onDelta,
        onCandidateProgress,
        signal,
        fetchImpl,
      });
    }
  }

  const activeProviderId = settings?.activeProvider || 'openai';
  const providerCfg = settings?.providers?.[activeProviderId] || { providerId: activeProviderId };
  const hasKey = activeProviderId === 'custom'
    ? Boolean(providerCfg.baseUrl?.trim())
    : Boolean(providerCfg.apiKey?.trim());

  if (!hasKey) {
    throw new Error(
      'NO_API_KEY: Nenhuma chave configurada. Você pode usar grátis sem chave com "Chrome IA Local", ' +
      'ou pegar uma chave gratuita no Google AI Studio (gemini-4-hydrogen) / Groq (console.groq.com).'
    );
  }

  const complexity = classifyComplexity({
    pageText: `${effectiveContext?.visibleText || ''}\n${effectiveContext?.selectedText || ''}`,
    hasImage: Boolean(effectiveImage),
    userFollowUp: userHint,
  });

  const primaryExec = resolveProviderExecution(
    { ...providerCfg, providerId: activeProviderId },
    { intelligenceMode, complexity }
  );

  const candidates = settings?.autoFallbackOn429 === false
    ? [primaryExec]
    : buildFallbackExecutionQueue(settings, primaryExec, complexity);

  let lastQuotaError = null;

  for (let i = 0; i < candidates.length; i++) {
    const exec = candidates[i];
    const supportsVision = modelSupportsVision(exec.providerId, exec.model);
    const imgForAttempt = supportsVision ? effectiveImage : null;
    const messagesForAttempt = [
      {
        role: 'user',
        text: userPrompt,
        imageDataUrl: imgForAttempt,
      },
    ];

    // If falling back to a text-only model when no text was extracted, skip it cleanly
    if (!imgForAttempt && !effectiveContext?.visibleText && !effectiveContext?.selectedText && !userHint) {
      continue;
    }

    const metaPayload = {
      mode: intelligenceMode,
      providerId: exec.providerId,
      providerLabel: getProviderMeta(exec.providerId).shortName,
      model: exec.model,
      tier: exec.tier,
      effort: exec.effort,
      consensusCount: 1,
      fallbackReason: exec.fallbackReason || '',
    };
    if (onMeta) onMeta(metaPayload);

    let emittedAnyDelta = false;
    try {
      const text = await callModel({
        providerId: exec.providerId,
        baseUrl: exec.baseUrl,
        apiKey: exec.apiKey,
        model: exec.model,
        effort: exec.effort,
        imageDetail: exec.imageDetail,
        systemPrompt,
        messages: messagesForAttempt,
        stream: true,
        onDelta: (delta, full) => {
          emittedAnyDelta = true;
          if (onDelta) onDelta(delta, full);
        },
        signal,
        fetchImpl,
      });

      return {
        text,
        meta: metaPayload,
        candidates: [],
      };
    } catch (err) {
      if (err?.name === 'AbortError' || emittedAnyDelta) throw err;
      if (isQuotaOrRateError(err)) {
        lastQuotaError = err;
        continue;
      }
      throw err;
    }
  }

  throw new ProviderApiError(
    `ALL_QUOTAS_EXCEEDED: Todas as APIs configuradas atingiram o limite de cota (429). ` +
    `Ative "Chrome IA Local (Sem API Key)" ou "Groq (Grátis)" / "Gemini 4 Hydrogen" nas configurações. ` +
    `Detalhe: ${lastQuotaError?.message || ''}`,
    { status: 429, providerId: activeProviderId, isQuota: true }
  );
}

async function runConsensusFlow({
  slots,
  settings,
  systemPrompt,
  messages,
  imageDataUrl,
  onMeta,
  onDelta,
  onCandidateProgress,
  signal,
  fetchImpl,
}) {
  if (onMeta) {
    onMeta({
      mode: INTELLIGENCE_MODES.CONSENSUS,
      providerId: 'consensus',
      providerLabel: `Consenso (${slots.length} IAs)`,
      model: slots.map((s) => s.model).join(' + '),
      tier: 'smart',
      effort: 'high',
      consensusCount: slots.length,
      slots: slots.map((s) => ({ id: s.id, providerLabel: s.providerLabel, model: s.model })),
    });
  }

  const candidateStates = slots.map((s) => ({
    id: s.id,
    providerId: s.providerId,
    providerLabel: s.providerLabel,
    model: s.model,
    status: 'running',
    text: '',
    error: null,
  }));

  if (onCandidateProgress) onCandidateProgress([...candidateStates]);

  await Promise.allSettled(
    slots.map(async (slot, idx) => {
      try {
        const text = await callModel({
          providerId: slot.providerId,
          baseUrl: slot.baseUrl,
          apiKey: slot.apiKey,
          model: slot.model,
          effort: 'high',
          imageDetail: 'high',
          systemPrompt,
          messages,
          stream: false,
          signal,
          fetchImpl,
        });
        candidateStates[idx] = {
          ...candidateStates[idx],
          status: 'done',
          text,
        };
      } catch (err) {
        candidateStates[idx] = {
          ...candidateStates[idx],
          status: 'error',
          error: err.message || String(err),
        };
      }
      if (onCandidateProgress) onCandidateProgress([...candidateStates]);
    })
  );

  const succeeded = candidateStates.filter((c) => c.status === 'done' && c.text);
  if (succeeded.length === 0) {
    const errors = candidateStates.map((c) => `${c.providerLabel}: ${c.error}`).join(' | ');
    throw new Error(`Todas as IAs do Consenso falharam: ${errors}`);
  }

  if (succeeded.length === 1) {
    const only = succeeded[0];
    if (onDelta) onDelta(only.text, only.text);
    return {
      text: only.text,
      meta: {
        providerId: only.providerId,
        providerLabel: `${only.providerLabel} (única disponível)`,
        model: only.model,
        tier: 'smart',
        consensusCount: 1,
      },
      candidates: candidateStates,
    };
  }

  const activeId = settings?.activeProvider;
  const arbiterSlot = slots.find((s) => s.providerId === activeId && succeeded.some((c) => c.id === s.id))
    || slots.find((s) => succeeded.some((c) => c.id === s.id));

  const { systemPrompt: synthSystem, userPrompt: synthUser } = buildConsensusSynthesisPrompt({
    candidates: succeeded,
    responseLanguage: settings?.responseLanguage || 'pt-BR',
  });

  const synthMessages = [
    {
      role: 'user',
      text: synthUser,
      imageDataUrl,
    },
  ];

  const finalText = await callModel({
    providerId: arbiterSlot.providerId,
    baseUrl: arbiterSlot.baseUrl,
    apiKey: arbiterSlot.apiKey,
    model: arbiterSlot.model,
    effort: 'high',
    imageDetail: 'high',
    systemPrompt: synthSystem,
    messages: synthMessages,
    stream: true,
    onDelta,
    signal,
    fetchImpl,
  });

  return {
    text: finalText,
    meta: {
      providerId: 'consensus',
      providerLabel: `Consenso (${succeeded.length}/${slots.length} IAs)`,
      model: arbiterSlot.model,
      tier: 'smart',
      consensusCount: succeeded.length,
    },
    candidates: candidateStates,
  };
}

export async function runFollowUpChat({
  settings,
  conversation = [], // [{ role: 'user'|'assistant', text: string, imageDataUrl?: string }]
  onDelta,
  onMeta,
  signal,
  fetchImpl = globalThis.fetch,
}) {
  const activeProviderId = settings?.activeProvider || 'openai';
  const providerCfg = settings?.providers?.[activeProviderId] || { providerId: activeProviderId };
  const hasKey = activeProviderId === 'custom'
    ? Boolean(providerCfg.baseUrl?.trim())
    : Boolean(providerCfg.apiKey?.trim());
  if (!hasKey) {
    throw new Error('NO_API_KEY: Configure uma chave de API nas Configurações primeiro.');
  }

  const lastUserMsg = [...conversation].reverse().find((m) => m.role === 'user');
  const complexity = classifyComplexity({
    userFollowUp: lastUserMsg?.text || '',
    hasImage: Boolean(lastUserMsg?.imageDataUrl),
  });

  const exec = resolveProviderExecution(
    { ...providerCfg, providerId: activeProviderId },
    {
      intelligenceMode: settings?.intelligenceMode === INTELLIGENCE_MODES.CONSENSUS
        ? INTELLIGENCE_MODES.SMART
        : (settings?.intelligenceMode || INTELLIGENCE_MODES.AUTO),
      complexity,
    }
  );

  if (onMeta) {
    onMeta({
      providerId: exec.providerId,
      providerLabel: getProviderMeta(exec.providerId).shortName,
      model: exec.model,
      tier: exec.tier,
    });
  }

  const systemPrompt = buildSystemPrompt({
    mode: 'followup',
    answerStyle: settings?.answerStyle || 'balanced',
    responseLanguage: settings?.responseLanguage || 'pt-BR',
  });

  const text = await callModel({
    providerId: exec.providerId,
    baseUrl: exec.baseUrl,
    apiKey: exec.apiKey,
    model: exec.model,
    effort: exec.effort,
    imageDetail: exec.imageDetail,
    systemPrompt,
    messages: conversation,
    stream: true,
    onDelta,
    signal,
    fetchImpl,
  });

  return {
    text,
    meta: {
      providerId: exec.providerId,
      providerLabel: getProviderMeta(exec.providerId).shortName,
      model: exec.model,
      tier: exec.tier,
    },
  };
}

export async function testProviderConnection({
  providerId,
  apiKey,
  baseUrl,
  model,
  fetchImpl = globalThis.fetch,
}) {
  const start = Date.now();
  const reply = await callModel({
    providerId,
    baseUrl,
    apiKey,
    model,
    effort: 'low',
    systemPrompt: 'Responda apenas OK.',
    messages: [{ role: 'user', text: 'Responda apenas OK.' }],
    stream: false,
    maxTokens: 64,
    fetchImpl,
  });
  return {
    ok: true,
    latencyMs: Date.now() - start,
    reply: reply.slice(0, 80),
  };
}
