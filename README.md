# TelaIA — Extensão Chrome de Leitura e Resposta em Tempo Real

Extensão Manifest V3 para Google Chrome que **lê sua tela na hora** (sites, PDFs, Google Slides, formulários, provas, código e reuniões/legendas), **identifica perguntas automaticamente** e **responde em tempo real** utilizando os modelos de IA mais avançados e inteligentes disponíveis.

## Principais Recursos

- **⚡ Leitura Instantânea (`Alt + Shift + Q`)**: Captura visual da aba (`captureVisibleTab`) + extração inteligente de texto visível, alternativas de quizzes, PDFs e legendas ao vivo.
- **✂️ Recorte de Área (`Alt + Shift + S`)**: Selecione com o mouse exatamente a pergunta, gráfico, fórmula ou trecho de PDF que deseja resolver.
- **🔴 Modo Ao Vivo (`Alt + Shift + L`)**: Monitora mudanças visuais e de texto na tela em tempo real, detectando e respondendo **novas perguntas** automaticamente sem repetir as anteriores.
- **🖥️ Compartilhamento de Janela / Tela Externa**: Leia e monitore qualquer outra janela do computador (Zoom, Teams, PDF externo, apresentações) direto pelo painel lateral via `getDisplayMedia`.
- **🧠 As Melhores e Mais Inteligentes IAs + Modo Consenso**:
  - **OpenAI**: `GPT-6 Astra` (fronteira máxima), `GPT-6.1 Sol`, `GPT-6.1 Terra`
  - **Anthropic Claude**: `Claude Fable 5.2`, `Claude Opus 5.5`, `Claude Sonnet 5.5`, `Claude Haiku 5.5`
  - **Google Gemini**: `Gemini 4 Carbon`, `Gemini 4 Argon`, `Gemini 4 Neon`, `Gemini 3.8 Flash`
  - **OpenRouter**: Acesse todas as IAs acima com **1 única chave**
  - **Compatível com OpenAI / Local**: xAI Grok, Groq, DeepSeek, Ollama (`http://localhost:11434/v1`)
  - **4 Modos de Inteligência**:
    - `⚡ Na Hora` (menor latência com streaming em tempo real)
    - `🤖 Auto` (roteamento automático entre modelo rápido e fronteira pela complexidade da tela)
    - `🧠 Mais Esperta` (raciocínio máximo nos modelos fronteira)
    - `🏆 Consenso` (consulta múltiplas IAs em paralelo e sintetiza a resposta mais confiável)
- **👁️ HUD Flutuante Opcional (`Alt + Shift + H`)**: Barra discreta e arrastável direto na página (isolada em Shadow DOM) além do Side Panel nativo do Chrome.

---

## Como Instalar no Google Chrome

1. Baixe ou clone este repositório.
2. Abra o Chrome e acesse `chrome://extensions/`.
3. Ative o **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** (*Load unpacked*).
5. Selecione a pasta **`extension/`** deste repositório.
6. Fixe o ícone da **TelaIA** na barra do Chrome e clique nele para abrir o painel lateral.
7. Cole sua chave de API (OpenAI, Claude, Gemini ou OpenRouter) no próprio painel ou em **Configurações**.

> **Dica para PDFs locais (`file:///...`)**: em `chrome://extensions/`, clique em **Detalhes** na TelaIA e ative **"Permitir acesso aos URLs de arquivo"**.

---

## Desenvolvimento e Testes

```bash
npm run verify   # Valida manifest.json, sintaxe JS e executa todos os testes
npm run package  # Gera dist/telaia-extension.zip pronto para distribuição
```

Você também pode abrir `tests/demo-quiz.html` no Chrome para testar rapidamente a detecção de questões de múltipla escolha, código e matemática.
