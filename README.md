# PDFVI — Carros 3D brasileiros para o Roblox

18 carros brasileiros convertidos para importar no **Roblox Studio**, mais um
visualizador 3D e um joguinho de navegador que usam os mesmos modelos.

Modelos vindos de [pedrosoandre/carros](https://github.com/pedrosoandre/carros),
biblioteca aberta com 530 carros vendidos no Brasil. **Licença CC BY**: os modelos
individuais exigem crédito aos autores originais (vindos do Sketchfab).

---

## O que tem aqui

| Caminho | O que é |
|---|---|
| `roblox-carros/*.obj` | 18 carros prontos para o 3D Importer do Roblox Studio |
| `roblox-carros/CarroDirigivel.server.lua` | script que monta o carro e o torna dirigível |
| `roblox-carros/LEIA-ME.md` | **guia de importação passo a passo** |
| `roblox-carros/relatorio.json` | métricas por carro (peças, triângulos, orientação) |
| `modelos-3d-carros/` | os `.glb` originais + visualizador e jogo em Three.js |
| `convert-roblox.mjs` | conversor `.glb` → `.obj` |
| `validate-roblox.mjs` | relê os `.obj` e confere limites e dimensões |
| `validate-strict.mjs` | validação estrita no nível do texto (índices de face, vértices órfãos, normais) |
| `server.py` | servidor do preview (serve a raiz, bloqueia dotfiles) |

## Começando

```bash
npm install
npm run preview          # sobe o servidor na raiz, porta 8000
npm run convert          # gera os .obj em roblox-carros/
npm run check            # as duas validações (recomendado)
npm run validate         # relê os .obj com o parser e confere geometria
npm run validate:strict  # confere o texto: índices de face, vértices órfãos, normais
```

Com o preview no ar:

| Endereço | O que é |
|---|---|
| `http://localhost:8000/modelos-3d-carros/` | visualizador 3D dos modelos |
| `http://localhost:8000/modelos-3d-carros/jogo.html` | joguinho de navegador |
| `http://localhost:8000/roblox-carros/` | **download dos `.obj` + script para o Roblox** |

O servidor bloqueia `.git` e qualquer dotfile (responde `403`).

Para levar ao Roblox, siga o `roblox-carros/LEIA-ME.md`. O resumo: importe o `.obj`
pela aba **Model → Import 3D**, renomeie o `Model`, cole o script em
**ServerScriptService** e ajuste `NOME_MODELO`.

## Estado dos 18 carros

- **1.353.242 triângulos** no total; **maior peça: 18.000** — todas abaixo do limite
  do Roblox (20.000 por `MeshPart`).
- Cada carro tem **6 studs de comprimento**, base em `y=0`, centrado em X/Z.
- **Frente verificada em 8 dos 18** pelas peças nomeadas dos modelos; **5 desses
  estavam de ré** e foram girados 180°. Os outros 10 não têm nomes úteis nas peças
  (`Object_7`, `Material2_3`…) e estão marcados como *não verificados* no cabeçalho
  de cada `.obj` — se o carro andar de ré, é uma linha: `GIRAR_180 = true`.

### Verificado e não verificado

Os `.obj` passam por duas validações reais: `validate-roblox.mjs` relê cada arquivo
com um parser de OBJ e confere triângulos por peça, dimensões, base no chão e
ausência de `NaN`; `validate-strict.mjs` lê o texto e pega o que o parser tolera
(índice de face fora do alcance, vértice órfão, normal de comprimento ≠ 1).
**Todos os 18 passam nas duas** — 1.349.320 triângulos, maior peça 18.000.

O **script Luau não foi executado** — não há Roblox Studio neste ambiente. Dele foi
verificada apenas a sintaxe. Os valores de torque e a posição das rodas provavelmente
vão precisar de ajuste no seu jogo.

## Como a conversão funciona

Os `.glb` da fonte usam `EXT_meshopt_compression` + `KHR_mesh_quantization`, então
nada disso abre em ferramenta comum sem decodificar antes. O conversor:

1. **Desquantiza** — as posições vêm em `Int16`/`Int8` normalizadas; lê via
   `getX/getY/getZ`, que aplicam a normalização.
2. **Assa o `matrixWorld`** de cada peça e **inverte o winding** quando o determinante
   é negativo (escala espelhada), senão as faces entram invertidas.
3. **Solda vértices** coincidentes — sem isso quase toda aresta vira borda e o
   simplificador não consegue colapsar nada.
4. **Mede a bbox pelos vértices reais.** `Box3.setFromObject` não serve: tira a AABB
   da AABB já rotacionada, superestima e desloca a base do carro.
5. **Remove plano de chão** — peça plana *e* com nome de chão. As duas condições:
   77 peças dos modelos são planas e legítimas (emblemas, logotipos, ponteiros do
   painel, vidros, forros de porta).
6. **Normaliza** para 6 studs, base no chão, centrado.
7. **Verifica a frente** pelas peças nomeadas e gira 180° quando preciso.
8. **Decima** só as peças acima de 18.000 triângulos.
9. **Compacta e escreve as normais** (`vn`), descartando vértices órfãos,
   triângulos de área zero e normais nulas — sem `vn` o importador usa `[0,1,0]`
   e o carro entra sombreado errado.
10. **Rejeita** modelos cujas proporções não batem com um carro.

Os carros saem **divididos em partes** em vez de fundidos num mesh só: o limite do
Roblox é por mesh, então aproveitar a divisão original evita decimação agressiva e
ainda deixa carroceria, rodas e vidros editáveis separadamente.

### Modelos rejeitados na fonte

`chevrolet-opala`, `chevrolet-caravan` e `volkswagen-variant` vieram achatados
(altura ~0,02 stud), `chevrolet-monza` veio com as peças espalhadas (modelo
"explodido"), `ford-maverick` com o eixo errado e um mesh de chão, e
`volkswagen-karmann-ghia` com largura de 0,83× o comprimento. O arquivo do Opala foi
conferido byte a byte contra o repositório (1.029.156 bytes, idêntico) — o defeito é
da fonte, não do download.

## Duas pegadinhas do meshoptimizer

Valem o registro porque custaram tempo e não estão na documentação de forma óbvia:

- **`target_error = 0` não significa "sem limite"**: na prática trava a simplificação.
  O Chevette caía de 235.673 para 196.470 triângulos e parava. Com `0,1`, chega ao alvo.
- **`target_index_count` maior que o tamanho atual faz o WASM abortar** com
  `Assertion failed`. Precisa de `min(alvo, índices existentes)`.

## Créditos

Modelos: [pedrosoandre/carros](https://github.com/pedrosoandre/carros) (CC BY, autores
originais no Sketchfab). Código e metadados daquele repositório: MIT.
