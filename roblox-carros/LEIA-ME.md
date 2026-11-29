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

| Modelo | Peças | Triângulos | Maior peça | Rodas |
|---|---:|---:|---:|---:|
| chevrolet-celta | 4 | 7.484 | 5.088 | 0 |
| chevrolet-chevette | 84 | 206.771 | 18.000 | 2 |
| chevrolet-corsa | 35 | 48.645 | 5.760 | 2 |
| chevrolet-onix | 126 | 137.579 | 10.815 | 3 |
| chevrolet-s10 | 69 | 261.195 | 17.999 | 4 |
| fiat-147 | 52 | 60.941 | 11.900 | 2 |
| fiat-palio | 50 | 24.324 | 6.874 | 2 |
| fiat-strada | 9 | 4.274 | 1.646 | 1 |
| fiat-toro | 104 | 168.523 | 12.719 | 4 |
| fiat-uno | 50 | 28.254 | 2.112 | 2 |
| ford-corcel | 155 | 17.860 | 1.673 | 4 |
| ford-del-rey | 2 | 18.196 | 17.999 | 1 |
| ford-landau | 14 | 23.178 | 10.409 | 1 |
| volkswagen-apollo | 32 | 29.709 | 9.435 | 3 |
| volkswagen-bus | 8 | 17.705 | 4.029 | 2 |
| volkswagen-fusca | 15 | 13.062 | 2.512 | 2 |
| volkswagen-gol | 186 | 128.917 | 6.756 | 4 |
| volkswagen-saveiro | 24 | 156.627 | 17.999 | 2 |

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
npm install three meshoptimizer
node convert-roblox.mjs      # gera os .obj em roblox-carros/
node validate-roblox.mjs     # relê os .obj e confere limites e dimensões
```

O que `convert-roblox.mjs` faz com cada `.glb`:

1. **Desquantiza** — 9 dos modelos usam `EXT_meshopt_compression` + `KHR_mesh_quantization`,
   com posições em `Int16`/`Int8` normalizadas. Lê via `getX/getY/getZ`, que aplicam a normalização.
2. **Assa o `matrixWorld`** de cada peça e inverte o winding quando o determinante é negativo
   (escala espelhada), senão as faces entram invertidas no Roblox.
3. **Solda vértices** coincidentes.
4. **Mede a bbox pelos vértices reais** — `Box3.setFromObject` não serve aqui, porque tira a
   AABB da AABB já rotacionada e superestima, deslocando a base do carro.
5. **Normaliza**: comprimento = 6 studs, base em `y=0`, centro em X/Z, frente no −Z.
6. **Decima** apenas as peças acima de 18.000 triângulos.
7. **Rejeita** modelos cujas proporções não batem com um carro (altura 20–60% e
   largura 30–65% do comprimento).

### Duas pegadinhas que valem o registro

- **`target_error = 0` no `meshoptimizer` não significa "sem limite"**: na prática trava
  a simplificação (o Chevette caía de 235.673 para 196.470 e parava). Com `0,1`, cai para o alvo.
- **`target_index_count` maior que o tamanho atual faz o WASM abortar** com `Assertion failed`.
  Precisa de `min(alvo, índices existentes)`.
