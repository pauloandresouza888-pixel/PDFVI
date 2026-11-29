# Carros 3D para o Roblox 🏎️

18 carros brasileiros convertidos para importar no **Roblox Studio**, prontos como `.obj`.

Fonte dos modelos: [github.com/pedrosoandre/carros](https://github.com/pedrosoandre/carros) —
biblioteca aberta (530 carros vendidos no Brasil). **Licença CC BY**: os modelos individuais
exigem crédito aos autores originais (vindos do Sketchfab). Código e metadados, MIT.

---

## Como colocar no seu jogo do Roblox

### 1. Importar o carro

1. Abra o **Roblox Studio** e o seu jogo.
2. Aba **Model** → **Import 3D** (ou **File → Import**).
3. Escolha um `.obj` desta pasta (ex.: `chevrolet-chevette.obj`).
4. Na prévia do importador confira:
   - **Scale Unit**: os arquivos já estão em studs — o carro tem **6 studs de comprimento**.
     Se aparecer gigante ou minúsculo, marque a unidade como *Studs*.
   - O carro entra com a **base em y=0** e a **frente apontando para −Z**
     (que é a direção do `LookVector` no Roblox).
5. Confirme. Vira um `Model` com vários `MeshPart` dentro.
6. **Renomeie o Model** para o nome do arquivo, ex.: `chevrolet-chevette`.

### 2. Fazer o carro dirigir

1. No **Explorer**, vá em **ServerScriptService**.
2. Insira um **Script** e cole o conteúdo de `CarroDirigivel.server.lua`.
3. Na linha `NOME_MODELO`, coloque o nome que você deu ao Model.
4. Dê **Play**, clique no banco e dirija com **W / A / S / D**.

> **O que foi e o que não foi verificado aqui**
>
> Os `.obj` foram validados de verdade: um script relê cada arquivo com o mesmo
> parser de OBJ e confere triângulos por peça, dimensões, base no chão e ausência
> de coordenadas inválidas (`npm run validate`).
>
> O **script Luau não foi executado** — não há Roblox Studio neste ambiente. Dele
> foi verificada apenas a **sintaxe** (parseada com `luaparse`). O comportamento em
> execução é baseado no padrão documentado de veículos do Roblox (`VehicleSeat` +
> `HingeConstraint` Motor/Servo dirigidos por `ThrottleFloat`/`SteerFloat`), mas os
> valores de `TORQUE_MOTOR`, `ACELERACAO` e posição das rodas provavelmente vão
> precisar de ajuste no seu jogo — cada chassi tem massa e proporções diferentes.
> Se algo não funcionar de primeira, comece por `TORQUE_MOTOR` (suba se o carro não
> sair do lugar) e por `ENTRE_EIXOS`/`BITOLA` (se a roda estiver fora do lugar).

### 3. Ajustar (se precisar)

No bloco `CONFIG` do script:

| Campo | O que faz |
|---|---|
| `VELOCIDADE` | velocidade máxima em studs/s |
| `TORQUE_MOTOR` | força das rodas — suba se o carro não sair do lugar |
| `ENTRE_EIXOS` | distância frente/trás das rodas, em fração do comprimento |
| `BITOLA` | distância esquerda/direita das rodas, em fração da largura |
| `ALTURA_RODA` | altura das rodas em relação ao chão |

Se a roda ficar fora do lugar, mexa em `ENTRE_EIXOS` e `BITOLA` primeiro.

---

## Por que o script cria rodas próprias

O `VehicleSeat` **não move sozinho** um carro montado com `HingeConstraint` —
ele apenas registra o input em `ThrottleFloat` e `SteerFloat`. Quem aplica a força
é o script.

O script monta um chassi invisível, 4 rodas cilíndricas com `HingeConstraint`
(traseiras como **Motor**, dianteiras com **Servo** para esterço) e solda a
carroceria importada por cima, com `Massless = true` e `CanCollide = false`,
para o visual não brigar com a física.

As peças `wheel_1`…`wheel_4` que aparecem em alguns `.obj` são uma **tentativa
de identificação automática** e não são confiáveis em todos os modelos
(a detecção acertou de 0 a 4 rodas conforme o carro). Use-as só como referência
visual — o script não depende delas.

---

## Os 18 carros

| Modelo | Peças | Triângulos | Maior peça | Frente no −Z |
|---|---:|---:|---:|---|
| chevrolet-celta | 4 | 7,484 | 5,088 | ✅ verificada (girada 180°) |
| chevrolet-chevette | 84 | 206,771 | 18,000 | ⚠️ não verificada |
| chevrolet-corsa | 35 | 48,645 | 5,760 | ⚠️ não verificada |
| chevrolet-onix | 126 | 137,579 | 10,815 | ✅ verificada |
| chevrolet-s10 | 69 | 261,195 | 17,999 | ⚠️ não verificada |
| fiat-147 | 52 | 60,941 | 11,900 | ⚠️ não verificada |
| fiat-palio | 50 | 24,324 | 6,874 | ✅ verificada |
| fiat-strada | 9 | 4,274 | 1,646 | ✅ verificada (girada 180°) |
| fiat-toro | 104 | 168,523 | 12,719 | ⚠️ não verificada |
| fiat-uno | 50 | 28,254 | 2,112 | ✅ verificada (girada 180°) |
| ford-corcel | 155 | 17,860 | 1,673 | ✅ verificada (girada 180°) |
| ford-del-rey | 2 | 18,196 | 17,999 | ⚠️ não verificada |
| ford-landau | 14 | 23,178 | 10,409 | ⚠️ não verificada |
| volkswagen-apollo | 32 | 29,709 | 9,435 | ✅ verificada |
| volkswagen-bus | 8 | 17,705 | 4,029 | ⚠️ não verificada |
| volkswagen-fusca | 15 | 13,062 | 2,512 | ⚠️ não verificada |
| volkswagen-gol | 186 | 128,917 | 6,756 | ✅ verificada (girada 180°) |
| volkswagen-saveiro | 24 | 156,627 | 17,999 | ⚠️ não verificada |

### Sobre a orientação da frente

Alinhar o eixo mais longo ao Z **não diz qual ponta é a frente** — sem checar, o carro
entra no jogo andando de ré. A conversão verifica a frente pelas peças nomeadas dos
modelos (`farol_frontal`, `parachoque_traseiro`, `bonnet`, `boot`, `wheelsFront`,
`C-lanterna`…) e gira o modelo 180° quando necessário.

- **8 de 18 verificados**; destes, **5 estavam de ré** e foram girados:
  chevrolet-celta, fiat-strada, fiat-uno, ford-corcel, volkswagen-gol.
- **10 não puderam ser verificados** porque as peças não têm nome útil
  (`Object_7`, `Material2_3`, `C-Component#4`…):
  chevrolet-chevette, chevrolet-corsa, chevrolet-s10, fiat-147, fiat-toro, ford-del-rey, ford-landau, volkswagen-bus, volkswagen-fusca, volkswagen-saveiro.

Nesses 10, a frente **pode estar invertida**. O cabeçalho de cada `.obj` avisa
caso a caso. Se o carro andar de ré no Studio, é uma linha: deixe `GIRAR_180 = true`
no `CONFIG` do script (ou selecione o Model e gire 180° no eixo Y).

Não tentei adivinhar a frente por heurística geométrica (caimento do para-brisa,
balanço dianteiro) — o sinal é fraco demais e um palpite errado apresentado como
verificação seria pior do que dizer "não verificado".

**Todas as peças estão abaixo do limite do Roblox** (20.000 triângulos por `MeshPart`);
a maior é 18.000. Por isso os carros foram exportados **divididos em partes** em vez de
fundidos num mesh só: o limite do Roblox é por mesh, então aproveitar a divisão original
evita decimação agressiva e ainda deixa carroceria, rodas e vidros editáveis separadamente.

### Ignorados (modelo quebrado na origem)

| Modelo | Motivo verificado |
|---|---|
| chevrolet-opala | bbox 0,16 × **0,02** × 0,15 — achatado; peças com escala 0,029 |
| chevrolet-caravan | bbox 0,14 × **0,02** × 0,13 — achatado |
| chevrolet-monza | peças espalhadas em 11,4 × 10,0 studs — modelo "explodido", não montado |
| ford-maverick | eixo errado (a altura é o maior lado) + mesh de chão `suelo` |
| volkswagen-karmann-ghia | largura = 0,83× o comprimento (esmagado) |
| volkswagen-variant | altura 0,19× e largura 0,33× o comprimento |

O arquivo do Opala foi conferido byte a byte contra o repositório
(1.029.156 bytes, idêntico) — o defeito é da fonte, não do download.

---

## Reproduzindo a conversão

```bash
npm install
npm run convert          # gera os .obj em roblox-carros/
npm run check            # as duas validações
```

As duas validações cobrem coisas diferentes:

- `validate-roblox.mjs` relê cada `.obj` com um parser de OBJ e confere triângulos por
  peça, dimensões, base no chão e ausência de `NaN`.
- `validate-strict.mjs` checa o **texto** diretamente, porque o parser do three.js é
  tolerante e um importador de verdade não é: índice de face apontando além dos
  vértices declarados, índice `0` ou negativo (OBJ é 1-based), face que não é
  triângulo, objeto sem face, vértice nunca referenciado, **normal de comprimento
  diferente de 1** e `v`/`vn` fora do compasso 1:1. Foi esse validador que pegou as
  normais zeradas — o parser do three.js aceitava o arquivo sem reclamar.

Os 18 arquivos passam nas duas: 1.349.320 triângulos, maior peça 18.000,
zero vértices órfãos e zero normais nulas.

O que `convert-roblox.mjs` faz com cada `.glb`:

1. **Desquantiza** — 9 dos modelos usam `EXT_meshopt_compression` + `KHR_mesh_quantization`,
   com posições em `Int16`/`Int8` normalizadas. Lê via `getX/getY/getZ`, que aplicam a normalização.
2. **Assa o `matrixWorld`** de cada peça e inverte o winding quando o determinante é negativo
   (escala espelhada), senão as faces entram invertidas no Roblox.
3. **Solda vértices** coincidentes.
4. **Mede a bbox pelos vértices reais** — `Box3.setFromObject` não serve aqui, porque tira a
   AABB da AABB já rotacionada e superestima, deslocando a base do carro.
5. **Remove plano de chão** — peça plana *e* com nome de chão (`Ground`, `suelo`, `piso`…).
   Exige as duas condições de propósito: 77 peças dos modelos são planas e legítimas
   (emblemas, logotipos, ponteiros do painel, vidros, forros de porta). Só a Kombi tinha
   um plano de chão de verdade, `Plane008_Ground_0`, que entraria como quad solto.
   Feito antes de medir a bbox, senão o plano inflaria as medidas do carro.
6. **Normaliza**: comprimento = 6 studs, base em `y=0`, centro em X/Z.
7. **Verifica a frente** pelas peças nomeadas e gira 180° quando necessário (detalhe abaixo).
8. **Decima** apenas as peças acima de 18.000 triângulos.
9. **Compacta e escreve as normais.** A decimação encurta o índice mas mantém o
   array de posições inteiro, então sobram **vértices que nenhuma face referencia**;
   e o `computeVertexNormals` devolve `(0,0,0)` para eles — e também para os poucos
   vértices cujas faces vizinhas se cancelam exatamente (lâminas de espessura zero,
   como emblemas). Os órfãos e os triângulos de área zero são descartados e as
   normais que sobrarem nulas são substituídas pela normal plana de uma face
   vizinha. Cada `.obj` sai com `v` e `vn` na mesma ordem e faces `f a//a b//b c//c`.
   Sem `vn` o importador cai no fallback `[0,1,0]` e o carro entra sombreado errado
   ou preto. Custou 44.878 vértices órfãos e 14 normais nulas nos 18 carros.
10. **Rejeita** modelos cujas proporções não batem com um carro (altura 20–60% e
   largura 30–65% do comprimento).

### Duas pegadinhas que valem o registro

- **`target_error = 0` no `meshoptimizer` não significa "sem limite"**: na prática trava
  a simplificação (o Chevette caía de 235.673 para 196.470 e parava). Com `0,1`, cai para o alvo.
- **`target_index_count` maior que o tamanho atual faz o WASM abortar** com `Assertion failed`.
  Precisa de `min(alvo, índices existentes)`.
