/**
 * Provider registry, verified frontier & free-tier models (Nov 2026), smart routing rules,
 * and request payload builders for OpenAI, Anthropic, Google Gemini, OpenRouter,
 * Groq, GitHub Models, Chrome Built-in AI, and OpenAI-compatible custom endpoints.
 */

export const PROVIDER_IDS = Object.freeze({
  OPENAI: 'openai',
  ANTHROPIC: 'anthropic',
  GEMINI: 'gemini',
  OPENROUTER: 'openrouter',
  GROQ: 'groq',
  GITHUB: 'github',
  CHROME_AI: 'chrome_ai',
  CUSTOM: 'custom',
});

export const INTELLIGENCE_MODES = Object.freeze({
  INSTANT: 'instant',     // Lowest latency ("Na hora")
  AUTO: 'auto',           // Auto-routes fast vs frontier by complexity
  SMART: 'smart',         // Frontier deep reasoning ("Mais esperta")
  CONSENSUS: 'consensus', // Runs multiple top AIs in parallel & synthesizes
});

export const PROVIDERS = Object.freeze({
  openai: {
    id: 'openai',
    name: 'OpenAI (GPT-6)',
    shortName: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    docsUrl: 'https://platform.openai.com/api-keys',
    supportsModelDiscovery: true,
    defaultFastModel: 'gpt-6.1-terra',
    defaultSmartModel: 'gpt-6-astra',
    models: [
      {
        id: 'gpt-6-astra',
        label: 'GPT-6 Astra — Fronteira Máxima',
        tier: 'smart',
        vision: true,
        badge: 'Mais Esperta',
        description: 'Modelo principal da OpenAI para raciocínio complexo, código, matemática e visão.',
      },
      {
        id: 'gpt-6.1-sol',
        label: 'GPT-6.1 Sol — Alta Inteligência',
        tier: 'smart',
        vision: true,
        badge: 'Equilibrada',
        description: 'Excelente profundidade analítica com ótimo tempo de resposta.',
      },
      {
        id: 'gpt-6.1-terra',
        label: 'GPT-6.1 Terra — Rápida + Visão',
        tier: 'fast',
        vision: true,
        badge: 'Na Hora',
        description: 'Otimizada para leitura visual de tela e respostas rápidas.',
      },
      {
        id: 'gpt-5.6-sol',
        label: 'GPT-5.6 Sol — Estável',
        tier: 'balanced',
        vision: true,
        badge: 'Alternativa',
        description: 'Modelo anterior confiável para uso geral e visão.',
      },
    ],
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic (Claude 5.5 / Fable)',
    shortName: 'Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    keyPlaceholder: 'sk-ant-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    supportsModelDiscovery: true,
    defaultFastModel: 'claude-sonnet-5-5',
    defaultSmartModel: 'claude-opus-5-5',
    models: [
      {
        id: 'claude-fable-5-2',
        label: 'Claude Fable 5.2 — Fronteira Extrema',
        tier: 'smart',
        vision: true,
        badge: 'Fronteira',
        description: 'Maior capacidade de raciocínio e síntese disponível na Anthropic.',
      },
      {
        id: 'claude-opus-5-5',
        label: 'Claude Opus 5.5 — Mais Inteligente',
        tier: 'smart',
        vision: true,
        badge: 'Mais Esperta',
        description: 'Excelência em compreensão de texto, lógica, provas e visão.',
      },
      {
        id: 'claude-sonnet-5-5',
        label: 'Claude Sonnet 5.5 — Rápida & Precisa',
        tier: 'fast',
        vision: true,
        badge: 'Na Hora',
        description: 'Alta inteligência com resposta rápida em tempo real.',
      },
      {
        id: 'claude-haiku-5-5',
        label: 'Claude Haiku 5.5 — Ultrarrápida',
        tier: 'fast',
        vision: true,
        badge: 'Velocidade',
        description: 'Latência mínima para monitoramento contínuo ao vivo.',
      },
    ],
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini (4 / Free Tier)',
    shortName: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza...',
    docsUrl: 'https://aistudio.google.com/apikey',
    supportsModelDiscovery: true,
    defaultFastModel: 'gemini-4-hydrogen',
    defaultSmartModel: 'gemini-4-carbon',
    freeFallbackModels: ['gemini-4-hydrogen', 'gemini-3.8-flash'],
    models: [
      {
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen — Grátis & Rápida (AI Studio)',
        tier: 'fast',
        vision: true,
        badge: 'Grátis',
        description: 'Primeiro Gemini 4 com cota gratuita no Google AI Studio + visão.',
      },
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash — Grátis & Tempo Real',
        tier: 'fast',
        vision: true,
        badge: 'Grátis/Veloz',
        description: 'Latência baixíssima e cota gratuita generosa para leitura contínua.',
      },
      {
        id: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon — Fronteira Mais Recente (Pago)',
        tier: 'smart',
        vision: true,
        badge: 'Mais Esperta',
        description: 'Raciocínio multimodal avançado para PDFs, gráficos, código e quizzes.',
      },
      {
        id: 'gemini-4-argon',
        label: 'Gemini 4 Argon — Fronteira Raciocínio (Pago)',
        tier: 'smart',
        vision: true,
        badge: 'Raciocínio',
        description: 'Especializada em ciência, matemática, lógica e documentos longos.',
      },
      {
        id: 'gemini-4-neon',
        label: 'Gemini 4 Neon — Intermediária (Pago)',
        tier: 'balanced',
        vision: true,
        badge: 'Equilibrada',
        description: 'Equilíbrio de velocidade e precisão visual em contas faturadas.',
      },
    ],
  },
  groq: {
    id: 'groq',
    name: 'Groq (Grátis · Ultrarrápida)',
    shortName: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: 'gsk_...',
    docsUrl: 'https://console.groq.com/keys',
    supportsModelDiscovery: true,
    defaultFastModel: 'qwen/qwen3.6-27b',
    defaultSmartModel: 'qwen/qwen3.6-27b',
    freeFallbackModels: ['qwen/qwen3.6-27b', 'openai/gpt-oss-120b'],
    models: [
      {
        id: 'qwen/qwen3.6-27b',
        label: 'Qwen 3.6 27B — Visão + Raciocínio (Grátis)',
        tier: 'smart',
        vision: true,
        badge: 'Grátis + Visão',
        description: 'Lê imagens/prints da tela no plano gratuito do Groq (até ~1.000 req/dia).',
      },
      {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B — Texto & Código (Grátis)',
        tier: 'smart',
        vision: false,
        badge: 'Grátis/Texto',
        description: 'Modelo forte para perguntas em texto quando a visão não for necessária.',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B — Texto Rápido (Grátis)',
        tier: 'fast',
        vision: false,
        badge: 'Grátis/Texto',
        description: 'Ótima opção leve para modo somente texto.',
      },
    ],
  },
  github: {
    id: 'github',
    name: 'GitHub Models (Grátis c/ Token GitHub)',
    shortName: 'GitHub',
    baseUrl: 'https://models.github.ai/inference',
    keyPlaceholder: 'ghp_... ou github_pat_...',
    docsUrl: 'https://github.com/settings/tokens',
    supportsModelDiscovery: false,
    defaultFastModel: 'openai/gpt-4o-mini',
    defaultSmartModel: 'openai/gpt-4o',
    freeFallbackModels: ['openai/gpt-4o-mini'],
    models: [
      {
        id: 'openai/gpt-4o',
        label: 'OpenAI GPT-4o (via GitHub Models Grátis)',
        tier: 'smart',
        vision: true,
        badge: 'Grátis/50 dia',
        description: 'Requer GitHub PAT com permissão models:read.',
      },
      {
        id: 'openai/gpt-4o-mini',
        label: 'OpenAI GPT-4o Mini (via GitHub Models Grátis)',
        tier: 'fast',
        vision: true,
        badge: 'Grátis/150 dia',
        description: 'Maior cota diária gratuita no GitHub Models com suporte a visão.',
      },
    ],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter (Todas as IAs em 1 Chave)',
    shortName: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-v1-...',
    docsUrl: 'https://openrouter.ai/keys',
    supportsModelDiscovery: true,
    defaultFastModel: 'google/gemini-4-neon',
    defaultSmartModel: 'openai/gpt-6-astra',
    freeFallbackModels: ['openrouter/free'],
    models: [
      {
        id: 'openai/gpt-6-astra',
        label: 'OpenAI GPT-6 Astra (via OpenRouter)',
        tier: 'smart',
        vision: true,
        badge: 'Mais Esperta',
        description: 'Flagship da OpenAI acessível com chave única.',
      },
      {
        id: 'anthropic/claude-opus-5.5',
        label: 'Claude Opus 5.5 (via OpenRouter)',
        tier: 'smart',
        vision: true,
        badge: 'Mais Esperta',
        description: 'Flagship de raciocínio e interpretação da Anthropic.',
      },
      {
        id: 'anthropic/claude-fable-5.2',
        label: 'Claude Fable 5.2 (via OpenRouter)',
        tier: 'smart',
        vision: true,
        badge: 'Fronteira',
        description: 'Tier máximo da Anthropic via OpenRouter.',
      },
      {
        id: 'google/gemini-4-carbon',
        label: 'Gemini 4 Carbon (via OpenRouter)',
        tier: 'smart',
        vision: true,
        badge: 'Multimodal',
        description: 'Flagship multimodal do Google.',
      },
      {
        id: 'google/gemini-4-argon',
        label: 'Gemini 4 Argon (via OpenRouter)',
        tier: 'smart',
        vision: true,
        badge: 'STEM/Código',
        description: 'Especialista em exatas, código e PDFs.',
      },
      {
        id: 'openai/gpt-6.1-terra',
        label: 'GPT-6.1 Terra (via OpenRouter)',
        tier: 'fast',
        vision: true,
        badge: 'Na Hora',
        description: 'Visão rápida e precisa para leitura instantânea.',
      },
      {
        id: 'anthropic/claude-sonnet-5.5',
        label: 'Claude Sonnet 5.5 (via OpenRouter)',
        tier: 'fast',
        vision: true,
        badge: 'Na Hora',
        description: 'Respostas rápidas com excelente clareza.',
      },
      {
        id: 'google/gemini-4-neon',
        label: 'Gemini 4 Neon (via OpenRouter)',
        tier: 'fast',
        vision: true,
        badge: 'Tempo Real',
        description: 'Ótima opção para modo ao vivo com visão.',
      },
      {
        id: 'openrouter/free',
        label: 'OpenRouter Free Router (:free · Sem custo)',
        tier: 'fast',
        vision: false,
        badge: 'Grátis',
        description: 'Seleciona automaticamente modelos gratuitos disponíveis no OpenRouter.',
      },
    ],
  },
  chrome_ai: {
    id: 'chrome_ai',
    name: 'Chrome IA Local (Sem API Key · Gemini Nano)',
    shortName: 'Chrome IA',
    baseUrl: '',
    keyPlaceholder: 'Não precisa de chave!',
    docsUrl: 'https://developer.chrome.com/docs/ai/prompt-api',
    supportsModelDiscovery: false,
    noApiKey: true,
    defaultFastModel: 'gemini-nano',
    defaultSmartModel: 'gemini-nano',
    models: [
      {
        id: 'gemini-nano',
        label: 'Gemini Nano (Integrado no Chrome · Sem Limites)',
        tier: 'fast',
        vision: true,
        badge: 'Sem API Key',
        description: 'Roda 100% no seu navegador sem chave e sem limite de cota (Chrome 138+).',
      },
    ],
  },
  custom: {
    id: 'custom',
    name: 'Ollama Local / Compatível com OpenAI',
    shortName: 'Custom',
    baseUrl: 'http://localhost:11434/v1',
    keyPlaceholder: 'Opcional para Ollama / chave da API',
    docsUrl: '',
    supportsModelDiscovery: true,
    noApiKey: true,
    defaultFastModel: 'qwen2.5-vl:7b',
    defaultSmartModel: 'qwen2.5-vl:32b',
    models: [
      {
        id: 'qwen2.5-vl:7b',
        label: 'Ollama Local Qwen 2.5 VL 7B (Grátis/Offline)',
        tier: 'fast',
        vision: true,
        badge: 'Local/Visão',
        description: 'Roda offline localmente via Ollama sem limites de API.',
      },
      {
        id: 'qwen2.5-vl:32b',
        label: 'Ollama Local Qwen 2.5 VL 32B (Local Forte)',
        tier: 'smart',
        vision: true,
        badge: 'Local/Forte',
        description: 'Modelo local robusto com visão.',
      },
      {
        id: 'grok-4',
        label: 'xAI Grok (https://api.x.ai/v1)',
        tier: 'smart',
        vision: true,
        badge: 'xAI',
        description: 'Use Base URL https://api.x.ai/v1 com sua chave xAI.',
      },
    ],
  },
});

export function getProviderMeta(providerId) {
  return PROVIDERS[providerId] || PROVIDERS.openai;
}

export function isProviderKeyless(providerId) {
  return Boolean(getProviderMeta(providerId).noApiKey);
}

export function getFallbackModelsForProvider(providerId, failedModel) {
  const list = getProviderMeta(providerId).freeFallbackModels || [];
  return list.filter((m) => m && m !== failedModel);
}

export function isOpenAIReasoningModel(modelId) {
  return /^(openai\/)?(gpt-5|gpt-6|o1|o3|o4)\b/i.test(String(modelId || '').trim());
}

export function isClaudeAdaptiveModel(modelId) {
  return /^(anthropic\/)?claude-.*(5|fable|mythos)/i.test(String(modelId || '').trim());
}

export function isGemini4Model(modelId) {
  return /^(google\/)?gemini-4/i.test(String(modelId || '').trim());
}

/**
 * Splits a base64 data URL ("data:image/jpeg;base64,...") into { mimeType, data }.
 */
export function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return null;
  return {
    mimeType: match[1],
    data: match[2],
  };
}

/**
 * Classifies whether visible screen text looks complex (math, code, multi-question, long academic/legal prompt)
 * so AUTO mode can route between fast ("Na Hora") and frontier ("Mais Esperta") models.
 */
export function classifyComplexity({ pageText = '', hasImage = false, userFollowUp = '' } = {}) {
  const combined = `${pageText}\n${userFollowUp}`.trim();
  const len = combined.length;

  const hardSignals = [
    /```|function\s+\w+|const\s+\w+\s*=|def\s+\w+|class\s+\w+|SELECT\s+.+\s+FROM|import\s+\w+/i,
    /∫|∑|∏|√|≤|≥|≠|≈|∞|∂|∇|\\frac|\\int|\\sum|\^2|\^3|log\(|sin\(|cos\(/,
    /\b(demonstr[ea]|prove|derive|calcule|complexidade|algoritmo|equação|integral|probabilidade|jurisprudência|interpretação|analise)\b/i,
    /\b(questão\s*[1-9]|pergunta\s*[1-9]|a\)|b\)|c\)|d\))/i,
  ];

  let score = 0;
  if (len > 1400) score += 2;
  else if (len > 550) score += 1;
  if (hasImage && len < 80) score += 1; // Visual-heavy (PDF scan, diagram, equation image)

  for (const rx of hardSignals) {
    if (rx.test(combined)) score += 1;
  }

  return score >= 2 ? 'smart' : 'fast';
}

/**
 * Resolves the concrete model + reasoning effort for a provider given intelligenceMode.
 */
export function resolveProviderExecution(providerConfig, {
  intelligenceMode = INTELLIGENCE_MODES.AUTO,
  complexity = 'fast',
} = {}) {
  const meta = getProviderMeta(providerConfig.providerId);
  const fastModel = providerConfig.fastModel || providerConfig.model || meta.defaultFastModel;
  const smartModel = providerConfig.smartModel || providerConfig.model || meta.defaultSmartModel;

  let tier = 'fast';
  let effort = 'low';

  if (intelligenceMode === INTELLIGENCE_MODES.SMART || intelligenceMode === INTELLIGENCE_MODES.CONSENSUS) {
    tier = 'smart';
    effort = 'high';
  } else if (intelligenceMode === INTELLIGENCE_MODES.INSTANT) {
    tier = 'fast';
    effort = 'low';
  } else {
    // AUTO
    tier = complexity === 'smart' ? 'smart' : 'fast';
    effort = complexity === 'smart' ? 'medium' : 'low';
  }

  const chosenModel = tier === 'smart' ? smartModel : fastModel;
  return {
    providerId: providerConfig.providerId,
    model: chosenModel,
    tier,
    effort,
    apiKey: providerConfig.apiKey || '',
    baseUrl: (providerConfig.baseUrl || meta.baseUrl).replace(/\/+$/, ''),
    imageDetail: providerConfig.imageDetail || (tier === 'smart' ? 'high' : 'auto'),
  };
}

/**
 * Builds the fetch request spec (url, headers, body, format) for any supported provider.
 */
export function buildProviderRequest({
  providerId,
  baseUrl,
  apiKey,
  model,
  systemPrompt,
  messages = [], // [{ role: 'user'|'assistant', text: string, imageDataUrl?: string }]
  effort = 'medium',
  stream = true,
  maxTokens = 4096,
  imageDetail = 'auto',
}) {
  const meta = getProviderMeta(providerId);
  const resolvedBaseUrl = (baseUrl || meta.baseUrl).replace(/\/+$/, '');

  if (providerId === PROVIDER_IDS.ANTHROPIC) {
    const mappedEffort = ['low', 'medium', 'high'].includes(effort) ? effort : 'medium';
    const adaptive = isClaudeAdaptiveModel(model);
    const effectiveMaxTokens = adaptive ? Math.max(maxTokens, 8192) : maxTokens;

    const anthropicMessages = messages.map((msg) => {
      if (msg.role === 'assistant') {
        return { role: 'assistant', content: msg.text || '' };
      }
      const parts = [];
      if (msg.imageDataUrl) {
        const parsed = parseDataUrl(msg.imageDataUrl);
        if (parsed) {
          parts.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: parsed.mimeType,
              data: parsed.data,
            },
          });
        }
      }
      parts.push({ type: 'text', text: msg.text || '' });
      return { role: 'user', content: parts };
    });

    const body = {
      model,
      max_tokens: effectiveMaxTokens,
      system: systemPrompt,
      messages: anthropicMessages,
      stream,
    };

    if (adaptive) {
      // Claude 5.x / Fable models use adaptive thinking + output_config.effort.
      // Passing thinking.disabled/enabled or temperature causes HTTP 400 on Opus 5.5 / Fable 5.2.
      body.output_config = { effort: mappedEffort };
    } else {
      body.temperature = 0.2;
    }

    return {
      format: 'anthropic',
      url: `${resolvedBaseUrl}/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body,
    };
  }

  if (providerId === PROVIDER_IDS.GEMINI) {
    const geminiLevel = effort === 'high' ? 'HIGH' : effort === 'low' ? 'LOW' : 'MEDIUM';
    const contents = messages.map((msg) => {
      const role = msg.role === 'assistant' ? 'model' : 'user';
      const parts = [];
      if (msg.imageDataUrl && role === 'user') {
        const parsed = parseDataUrl(msg.imageDataUrl);
        if (parsed) {
          parts.push({
            inlineData: {
              mimeType: parsed.mimeType,
              data: parsed.data,
            },
          });
        }
      }
      parts.push({ text: msg.text || '' });
      return { role, parts };
    });

    const generationConfig = {
      maxOutputTokens: Math.max(maxTokens, 4096),
    };

    if (isGemini4Model(model)) {
      generationConfig.thinkingConfig = {
        thinkingLevel: geminiLevel,
      };
    } else {
      generationConfig.temperature = 0.2;
    }

    const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    return {
      format: 'gemini',
      url: `${resolvedBaseUrl}/models/${encodeURIComponent(model)}:${action}`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig,
      },
    };
  }

  // OpenAI, OpenRouter, Groq, GitHub Models, Custom OpenAI-compatible
  const openAIMessages = [];
  if (systemPrompt) {
    openAIMessages.push({ role: 'system', content: systemPrompt });
  }
  for (const msg of messages) {
    if (msg.role === 'assistant') {
      openAIMessages.push({ role: 'assistant', content: msg.text || '' });
      continue;
    }
    if (msg.imageDataUrl) {
      openAIMessages.push({
        role: 'user',
        content: [
          { type: 'text', text: msg.text || '' },
          {
            type: 'image_url',
            image_url: {
              url: msg.imageDataUrl,
              detail: imageDetail,
            },
          },
        ],
      });
    } else {
      openAIMessages.push({ role: 'user', content: msg.text || '' });
    }
  }

  const body = {
    model,
    messages: openAIMessages,
    stream,
  };

  const isNativeOpenAIReasoning = providerId === PROVIDER_IDS.OPENAI && isOpenAIReasoningModel(model);

  if (isNativeOpenAIReasoning) {
    // OpenAI GPT-5/GPT-6/o* models require max_completion_tokens and reject max_tokens.
    body.max_completion_tokens = Math.max(maxTokens, 4096);
    if (['low', 'medium', 'high'].includes(effort)) {
      body.reasoning_effort = effort;
    }
  } else {
    body.max_tokens = maxTokens;
    body.temperature = 0.2;
  }

  const headers = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (providerId === PROVIDER_IDS.OPENROUTER) {
    headers['HTTP-Referer'] = 'https://github.com/pauloandresouza888-pixel/PDFVI';
    headers['X-Title'] = 'TelaIA Chrome Extension';
  }

  return {
    format: 'openai',
    url: `${resolvedBaseUrl}/chat/completions`,
    headers,
    body,
  };
}

/**
 * Fetches live available models from the provider API (for model discovery in Settings).
 */
export async function fetchAvailableModels(providerId, { apiKey = '', baseUrl = '' } = {}) {
  const meta = getProviderMeta(providerId);
  const resolvedBase = (baseUrl || meta.baseUrl).replace(/\/+$/, '');

  if (providerId === PROVIDER_IDS.CHROME_AI) {
    return meta.models;
  }

  if (providerId === PROVIDER_IDS.GEMINI) {
    const res = await fetch(`${resolvedBase}/models`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        label: m.displayName || m.name.replace(/^models\//, ''),
      }));
  }

  if (providerId === PROVIDER_IDS.ANTHROPIC) {
    const res = await fetch(`${resolvedBase}/models`, {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.data || []).map((m) => ({
      id: m.id,
      label: m.display_name || m.id,
    }));
  }

  const headers = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const res = await fetch(`${resolvedBase}/models`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.data || [])
    .map((m) => ({
      id: m.id,
      label: m.name || m.id,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
