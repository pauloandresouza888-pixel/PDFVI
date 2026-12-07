# Videoaula interativa — Prótese Total e PPR (Abeno, p. 11–60)

Baseada nas páginas 11 a 60 do capítulo de **Prótese Total** do livro
*Prótese Total e Prótese Parcial Removível* (Sérgio Russi e João Neudenir Arioli Filho).

## Como assistir

O jeito mais simples: abra `index.html` direto no navegador (duplo clique).
Para que o áudio permita avançar/retroceder a faixa, sirva a pasta com um servidor local:

```bash
node serve.mjs          # abre em http://localhost:8000
```

ou

```bash
python3 -m http.server 8000
```

## O que tem dentro

| Bloco | Tema | Recurso interativo |
|---|---|---|
| 00 | Boas-vindas | trilha animada do tratamento |
| 01 | Sistema estomatognático e classificação | roda das 8 funções + 5 tipos de prótese animados |
| 02 | Finalidades, limitações e demanda | painel de números-chave |
| 03 | Exame clínico | checklist de protocolo + acordeões |
| 04 | Área de suporte e 5 zonas | mapa oclusal interativo |
| 05 | Moldagens | animação em 5 etapas da moldagem funcional |
| 06 | Bases de prova e plano de orientação | tabela de referências |
| 07 | Dimensão vertical | régua animada repouso ↔ oclusão + espaço funcional livre |
| 08 | Relação central | côndilo em movimento (excêntrica → RC) |
| 09 | Seleção de dentes | método da cor sobre a pele + linha do sorriso |
| 10 | Ajuste oclusal | cúspides clicáveis, curvas de Spee/Wilson e regras BULL |
| 11 | Instalação | protocolo de testes + pasta evidenciadora |
| 12 | Resumo de bolso | números de prova + autoavaliação (com encerramento narrado) |

- **Narração em áudio completa:** 15 faixas, **20 minutos**, em todos os 13 capítulos (o 3 e o 10 têm duas partes). Transcrição de cada capítulo no botão “T”.
- **Modo cinema:** toca a narração e avança sozinho para o próximo capítulo.
- **Quiz em quase todo capítulo**, com feedback explicando o erro.
- Atalhos: `←` `→` navegam, `Esc` sai do modo cinema. O progresso fica salvo no navegador.

## Arquivos

```
aula/
├── index.html          página da aula
├── style.css           identidade visual
├── app.js              navegação, progresso, modo cinema
├── widgets.js          animações SVG interativas
├── slides-parte1/2/3.js conteúdo dos 13 capítulos
├── roteiro.js          índice dos capítulos + transcrições
├── audio/              narração em MP3 (s00…s08, s03a/s03b)
├── assets/capa.jpg     imagem de capa
└── serve.mjs           servidor local com suporte a Range
```

## Vídeo e versão de arquivo único

| Arquivo | O que é |
|---|---|
| `video/videoaula-protese-total.mp4` | vídeo de 20 min, 1080p, narração + animações rolando (modo cinema) |
| `videoaula-interativa.html` | arquivo único autocontido (13 MB): CSS, JS, fontes e os 15 áudios embutidos — abre com duplo clique, funciona offline |
| `player.html` / `player.js` | player usado para gravar o vídeo (tela cheia, sem painel) |
| `fonts/` | Inter e Fraunces em woff2 (para o vídeo ter a tipografia certa) |

### Como o vídeo é gerado

```bash
node tools/render-video.mjs   # grava a tela do player (20 min)
node tools/mux-video.mjs      # corta por capítulo e sincroniza com o áudio
node tools/bundle.mjs         # gera o HTML único
```

Os áudios ficam em `audio/` (s0x.mp3), e o mapa em `audio/manifest.md`.
