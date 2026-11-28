/**
 * Unified streaming AI client + Smart Router + Multi-AI Consensus Engine.
 */

import {
  INTELLIGENCE_MODES,
  buildProviderRequest,
  classifyComplexity,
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
  if (status === 429) {
    return `${meta.shortName}: Limite de uso/cota atingido (429).${detail ? ` Detalhe: ${detail}` : ''}`;
  }
  if (status >= 500) {
    return `${meta.shortName}: Serviço temporariamente indisponível (${status}). Tente novamente ou troque de provedor.`;
  }
  return `${meta.shortName}: Erro HTTP ${status}.${detail ? ` ${detail}` : ''}`;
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
    throw new Error(formatApiError(response.status, errText, providerId));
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
      if (!slot?.enabled) return false;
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

  // Auto-collect up to 3 active providers with keys configured
  const priorityOrder = ['openai', 'anthropic', 'gemini', 'openrouter', 'custom'];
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

  const messages = [
    {
      role: 'user',
      text: userPrompt,
      imageDataUrl: effectiveImage,
    },
  ];

  // Consensus Multi-AI mode (when enabled and not in silent live polling unless user explicitly requested)
  if (intelligenceMode === INTELLIGENCE_MODES.CONSENSUS && mode !== 'live') {
    const slots = getConfiguredConsensusSlots(settings);
    if (slots.length >= 2) {
      return runConsensusFlow({
        slots,
        settings,
        systemPrompt,
        userPrompt,
        messages,
        imageDataUrl: effectiveImage,
        onMeta,
        onDelta,
        onCandidateProgress,
        signal,
        fetchImpl,
      });
    }
    // Fall back to Smart mode if fewer than 2 AIs are configured
  }

  const activeProviderId = settings?.activeProvider || 'openai';
  const providerCfg = settings?.providers?.[activeProviderId] || { providerId: activeProviderId };
  const hasKey = activeProviderId === 'custom'
    ? Boolean(providerCfg.baseUrl?.trim())
    : Boolean(providerCfg.apiKey?.trim());

  if (!hasKey) {
    throw new Error('NO_API_KEY: Nenhuma chave de API configurada para o provedor selecionado. Abra Configurações e adicione sua chave (OpenAI, Claude, Gemini ou OpenRouter).');
  }

  const complexity = classifyComplexity({
    pageText: `${effectiveContext?.visibleText || ''}\n${effectiveContext?.selectedText || ''}`,
    hasImage: Boolean(effectiveImage),
    userFollowUp: userHint,
  });

  const exec = resolveProviderExecution(
    { ...providerCfg, providerId: activeProviderId },
    { intelligenceMode, complexity }
  );

  if (onMeta) {
    onMeta({
      mode: intelligenceMode,
      providerId: exec.providerId,
      providerLabel: getProviderMeta(exec.providerId).shortName,
      model: exec.model,
      tier: exec.tier,
      effort: exec.effort,
      consensusCount: 1,
    });
  }

  const text = await callModel({
    providerId: exec.providerId,
    baseUrl: exec.baseUrl,
    apiKey: exec.apiKey,
    model: exec.model,
    effort: exec.effort,
    imageDetail: exec.imageDetail,
    systemPrompt,
    messages,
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
      effort: exec.effort,
      consensusCount: 1,
    },
    candidates: [],
  };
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

  // Synthesize via the primary active provider (or first succeeded slot)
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
