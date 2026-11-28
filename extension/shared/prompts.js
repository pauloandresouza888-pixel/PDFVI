/**
 * Prompt builders for instant screen Q&A, live real-time monitoring,
 * follow-up chat, and multi-AI consensus synthesis.
 */

export const RESPONSE_FORMAT_INSTRUCTIONS = `FORMATO OBRIGATÓRIO DA RESPOSTA:
Para CADA pergunta, exercício, questão ou dúvida identificada na tela, use EXATAMENTE este bloco estruturado (sem introdução nem texto fora dos blocos):

### PERGUNTA 1
**Pergunta identificada:** <transcrição fiel ou resumo claro da pergunta vista na tela>
**Tipo:** <Múltipla Escolha | Discursiva | Código | Matemática | Verdadeiro/Falso | Reunião/Entrevista | Outro>
**Resposta Direta:** <resposta exata, objetiva e pronta para uso imediato; se for múltipla escolha, indique a letra/opção e o texto correto>
**Confiança:** <Alta | Média | Baixa>
**Explicação:** <justificativa clara e precisa em markdown>

Se houver mais de uma pergunta visível, numere sequencialmente: ### PERGUNTA 2, ### PERGUNTA 3, etc.`;

function getStyleInstruction(answerStyle = 'balanced') {
  if (answerStyle === 'concise') {
    return 'ESTILO: Seja extremamente direto e rápido. Na Explicação, use no máximo 1 a 3 frases objetivas.';
  }
  if (answerStyle === 'study') {
    return 'ESTILO: Modo Tutor/Estudo. Na Explicação, mostre o raciocínio passo a passo e, se houver alternativas erradas, explique brevemente por que estão incorretas.';
  }
  return 'ESTILO: Equilibrado. Dê a Resposta Direta imediatamente no topo do bloco e uma Explicação clara, bem estruturada e sem enrolação.';
}

function getLanguageInstruction(responseLanguage = 'pt-BR') {
  if (responseLanguage === 'auto') {
    return 'IDIOMA: Responda no mesmo idioma da pergunta identificada na tela (se estiver em inglês, responda em inglês; se estiver em português, em português).';
  }
  if (responseLanguage === 'en') {
    return 'IDIOMA: Always respond in clear English.';
  }
  return 'IDIOMA: Responda sempre em Português do Brasil (PT-BR), mantendo termos técnicos/código originais quando necessário.';
}

export function buildSystemPrompt({
  mode = 'instant', // 'instant' | 'live' | 'followup'
  answerStyle = 'balanced',
  responseLanguage = 'pt-BR',
} = {}) {
  const base = [
    'Você é o TelaIA, um assistente especialista de elite que lê a tela do usuário em tempo real (imagens, PDFs, slides, sites, formulários, provas, código e legendas de reuniões), identifica perguntas com altíssima precisão e responde corretamente na hora.',
    'REGRAS DE PRECISÃO:',
    '- Analise cuidadosamente TANTO a captura visual da tela (diagramas, gráficos, equações, tabelas, texto em PDF/imagem, alternativas marcadas) QUANTO o texto extraído da página, se fornecido.',
    '- Identifique perguntas explícitas (com "?") E solicitações implícitas de questão/tarefa (ex.: "Calcule...", "Determine...", "Qual a saída do código?", "Complete...", "Assinale a correta", "Explique...", bugs/erros em código exibido, perguntas de entrevistador em legenda).',
    '- Ignore menus do navegador, botões de navegação, propagandas, rodapés ou texto irrelevante.',
    '- Nunca invente texto que não está visível. Se algo na imagem estiver cortado ou ilegível, avise claramente na Confiança/Explicação.',
    '- Confira contas matemáticas, lógica e código antes de cravar a Resposta Direta.',
    getStyleInstruction(answerStyle),
    getLanguageInstruction(responseLanguage),
  ];

  if (mode === 'live') {
    base.push(
      'MODO AO VIVO (TEMPO REAL):',
      '- Você receberá a lista das perguntas já respondidas recentemente nesta sessão.',
      '- Só responda se houver pelo menos UMA pergunta NOVA e relevante na tela que ainda NÃO tenha sido respondida.',
      '- Se NÃO houver perguntas na tela OU se todas as perguntas visíveis já tiverem sido respondidas antes, responda APENAS com a palavra exata: NO_NEW_QUESTION',
      RESPONSE_FORMAT_INSTRUCTIONS
    );
  } else if (mode === 'followup') {
    base.push(
      'MODO CONTINUAÇÃO / PERGUNTA DO USUÁRIO:',
      '- O usuário está fazendo uma pergunta adicional ou pedindo aprofundamento sobre o conteúdo capturado da tela.',
      '- Responda em markdown claro, direto e bem organizado (pode usar blocos de código, listas e fórmulas quando útil).'
    );
  } else {
    base.push(
      'MODO CAPTURA INSTANTÂNEA:',
      '- Se não houver nenhuma pergunta, questão ou dúvida identificável na tela, responda na primeira linha com a palavra exata NO_QUESTION_FOUND e, nas linhas seguintes, faça um resumo curto (2-3 frases) do que aparece na tela perguntando como pode ajudar.',
      RESPONSE_FORMAT_INSTRUCTIONS
    );
  }

  return base.join('\n\n');
}

export function buildScreenUserPrompt({
  mode = 'instant',
  pageContext = null,
  recentQuestions = [],
  userHint = '',
} = {}) {
  const sections = [];

  if (pageContext) {
    const metaLines = [];
    if (pageContext.title) metaLines.push(`Título da aba: ${pageContext.title}`);
    if (pageContext.url) metaLines.push(`URL: ${pageContext.url}`);
    if (pageContext.selectedText) {
      metaLines.push(`Texto selecionado pelo usuário:\n"""\n${pageContext.selectedText.slice(0, 3000)}\n"""`);
    }
    if (pageContext.questionsFound?.length) {
      const formattedItems = pageContext.questionsFound
        .slice(0, 15)
        .map((q, idx) => `${idx + 1}. ${q.prompt}${q.options?.length ? `\n   Opções: ${q.options.join(' | ')}` : ''}`)
        .join('\n');
      metaLines.push(`Questões/formulários estruturados detectados no DOM:\n${formattedItems}`);
    }
    if (pageContext.captions) {
      metaLines.push(`Legendas / transcrição ao vivo detectadas:\n"""\n${pageContext.captions.slice(-2500)}\n"""`);
    }
    if (pageContext.visibleText) {
      metaLines.push(`Texto visível na viewport:\n"""\n${pageContext.visibleText.slice(0, 7000)}\n"""`);
    }
    if (metaLines.length) {
      sections.push(`CONTEXTO EXTRAÍDO DA TELA:\n${metaLines.join('\n\n')}`);
    }
  }

  if (mode === 'live' && recentQuestions.length > 0) {
    const list = recentQuestions.slice(-10).map((q, i) => `${i + 1}. ${q}`).join('\n');
    sections.push(`PERGUNTAS JÁ RESPONDIDAS RECENTEMENTE (NÃO REPITA ESTAS):\n${list}`);
  }

  if (userHint) {
    sections.push(`INSTRUÇÃO ADICIONAL DO USUÁRIO:\n${userHint}`);
  }

  if (mode === 'live') {
    sections.push('Verifique a tela atual. Se surgir uma pergunta nova que ainda não foi respondida, identifique-a e responda no formato obrigatório. Caso contrário, responda apenas NO_NEW_QUESTION.');
  } else {
    sections.push('Leia a tela fornecida agora, identifique todas as perguntas/questões visíveis e responda no formato obrigatório.');
  }

  return sections.join('\n\n---\n\n');
}

export function buildConsensusSynthesisPrompt({
  candidates = [], // [{ providerLabel, model, text }]
  responseLanguage = 'pt-BR',
} = {}) {
  const systemPrompt = [
    'Você é o Árbitro Consenso do TelaIA. Você recebeu respostas independentes de múltiplas IAs de ponta analisando a MESMA captura de tela.',
    'Sua tarefa é comparar todas as respostas, verificar logicamente se há consenso ou divergência, corrigir qualquer erro eventual usando o raciocínio mais sólido e produzir A MELHOR RESPOSTA FINAL UNIFICADA.',
    getLanguageInstruction(responseLanguage),
    RESPONSE_FORMAT_INSTRUCTIONS,
    'Na linha de **Explicação:** de cada pergunta, inclua ao final uma breve nota de consenso, ex.: "Consenso: 3/3 IAs concordaram" ou "Divergência resolvida: <motivo>".',
  ].join('\n\n');

  const candidateBlocks = candidates
    .map((c, idx) => `=== RESPOSTA ${idx + 1}: ${c.providerLabel} (${c.model}) ===\n${c.text}`)
    .join('\n\n');

  const userPrompt = `Analise a tela (anexa, se disponível) e compare as análises abaixo para gerar a resposta consenso mais inteligente e confiável:\n\n${candidateBlocks}`;

  return { systemPrompt, userPrompt };
}
