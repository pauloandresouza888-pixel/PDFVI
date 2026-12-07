# Videoaula CINEMA — Prótese Total e PPR (Abeno p. 11–60)

Vídeo cinematográfico de **20 minutos** em **Full HD (1920×1080, 25 fps)**,
feito para ser assistido do começo ao fim como um documentário.

## O que tem dentro

- **9 fotografias clínicas realistas** geradas para a aula (consulta, mucosa,
  moldagem, modelo de gesso, prova de base, articulador, próteses, sorriso,
  registro de relação central)
- **Movimento de câmera** em cada plano (Ken Burns: aproximação, afastamento,
  deslocamento lateral e vertical) — nada de slide parado
- **184 planos** com crossfade entre eles, no ritmo de ~6,5 s por plano
- **Legendas sincronizadas** com a narração (215 linhas, tempo calculado pelo
  tamanho de cada frase)
- **Trilha sonora ambiente** (pads harmônicos sintetizados, −25 dB, bem abaixo
  da voz) com fade de entrada e saída
- **HUD de documentário**: capítulo atual, barra de progresso e minutagem
- **13 capítulos** cobrindo p. 11–60: sistema estomatognático, finalidades,
  exame clínico, área de suporte, moldagens, bases de prova, dimensão vertical,
  relação central, seleção dos dentes, ajuste oclusal, instalação e resumo

## Como foi feito

```
node tools/cine-data.mjs     # legendas + plano de cenas (data.js)
node tools/render-cine.mjs   # desenha 30 mil quadros em canvas → ffmpeg
ffmpeg (mix)                 # narração + trilha → AAC, loudness -16 LUFS
```

Os geradores estão em `tools/`; a cena é montada em `aula/cine/`:

| arquivo | função |
|---|---|
| `cine/data.js` | legendas com tempo e plano visual de cada capítulo |
| `cine/shots.js` | divide a aula em 184 planos de ~6,5 s |
| `cine/canvas.js` | desenha cada quadro (foto, câmera, texto, legenda, HUD) |
| `cine/img/*-big.jpg` | fotografias em 1920×1280 para o movimento de câmera |
| `cine/video/` | vídeo renderizado |

## Para regravar

```bash
node aula/serve.mjs &          # servir a pasta aula/
node tools/render-cine.mjs     # ~23 min a 14 fps
```
