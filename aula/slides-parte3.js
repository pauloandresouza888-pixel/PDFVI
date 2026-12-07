import { curvasWidget, cuspidesWidget, regrasWidget, palatogramaWidget, checklistWidget, corWidget, sorrisoWidget } from './widgets.js';
import { Audio, Quiz, wireQuizzes } from './slides-parte1.js';

export function slides3() {
  return [
  /* ---------------------------- 9. SELEÇÃO DOS DENTES ---------------------------- */
  {
    id: 'c09', curto: 'Seleção', num: '09', titulo: 'Seleção dos dentes', sub: 'Cor, forma, tamanho, material e provas',
    html: `
      ${Audio('audio/s09.mp3', 'Seleção dos dentes — 1 min 30 s', 'c09')}
      <span class="tag">Capítulo 4 · Seleção dos dentes</span>
      <h3 class="title">Dentes que combinam com a face — e com a função</h3>
      <p class="lead">Dentes bonitos e com aparência saudável transmitem jovialidade, feminilidade e virilidade. Por isso a seleção tem forte impacto psicológico: não é processo mecânico, exige experiência, observação e conhecimento de cor, estética dentária e harmonia dentofacial. <b>Pode determinar o êxito ou o fracasso da prótese.</b></p>
      <div class="cols">
        <div>
          <div class="card tint"><h4 class="violet">Anteriores — cor</h4>
            <div class="grid2" style="gap:8px">
              <div><p class="mini" style="margin:0"><b>Fatores:</b> cor da pele · ambiente neutro · idade (mais amarelados) · sexo (mulheres mais claros e brilhantes) · luminosidade.</p></div>
              <div><p class="mini" style="margin:0"><b>Cuidados:</b> luz natural indireta, 9–15 h · evitar luz direta · umedecer a escala · vários ângulos · alertar sobre maquiagem.</p></div>
            </div>
            <p class="mini" style="margin:8px 0 0"><b>Métodos:</b> intraoral (dentes sob o lábio superior, em repouso e sorrindo) ou <b>cor sobre a pele</b> — a cor que “desaparece” primeiro é a escolhida.</p>
          </div>
          <div class="widge" id="w-cor" style="margin-top:10px"></div>
          <div class="widge" id="w-sor" style="margin-top:10px"></div>
          <div class="card" style="margin-top:10px"><h4>Forma e tamanho</h4>
            <p class="mini" style="margin:0"><b>Williams (1914):</b> faces ovoide, quadrada e triangular → forma do incisivo central. Régua nas laterais da face: paralelas = quadrada; convergentes ao mento = triangular; convergentes à fronte = ovoide.</p>
            <p class="mini" style="margin:6px 0 0"><b>Largura</b> do central = 1/16 da distância bizigomática · largura dos anterossuperiores pelas <b>linhas comissurais</b> ou pela <b>papila incisiva</b> · <b>altura</b> pela linha do sorriso (linha alta).</p>
          </div>
          <div class="card red" style="margin-top:10px"><h4>Posteriores</h4>
            <p class="mini" style="margin:0"><b>Mesiodistal:</b> espaço disponível do canino ao início da tuberosidade/papila retromolar. <b>Oclusocervical:</b> espaço inter-rebordo. <b>Vestibulolingual:</b> condição do rebordo — reduza para preservar.</p>
          </div>
        </div>
        <div>
          <div class="card"><h4 class="teal">Material</h4>
            <table class="tb">
              <thead><tr><th>Porcelana</th><th>Resina acrílica</th></tr></thead>
              <tbody>
                <tr><td>Resiste à abrasão, cor estável, impermeável, DV estável</td><td>Mais usada, universalmente aceita, fácil ajuste e mudança de cor</td></tr>
                <tr><td>Ruidosa, não absorve choques, frágil, difícil de ajustar, sem união química</td><td>Absorve choques, sem ruído, mais resistente a fratura, união química, aceita correções</td></tr>
                <tr><td>Rebordos bons e espaço inter-rebordo alto</td><td>Quase todos os casos, sobretudo espaço inter-rebordo baixo</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card red" style="margin-top:10px"><h4>Superfície oclusal</h4>
            <p class="mini" style="margin:0"><b>Anatômica:</b> sulcos, fossas e cristas marginais; cúspides 10°, 20°, 25°, 33°. Favorece oclusão bilateral, estética e reduz movimentos excêntricos. Cúspides altas → <b>braço de alavanca</b>.<br><b>Não anatômica (funcional):</b> sem cúspides, sem alavanca, pouco estética — idosos com precário controle neuromuscular e relação inter-rebordo cruzada.</p>
          </div>
          <div class="ok" style="margin-top:10px"><b>Provas funcionais:</b> RC coincidente, DV, oclusão (central, lateralidade, protrusão), estética e fonética. Nunca iniciar provas com bases incompletas.</div>
        </div>
      </div>
      ${Quiz({ q: 'Pela técnica da distância bizigomática, a largura do incisivo central superior corresponde a:', a: ['1/8 da largura da face', '1/10 da altura da face', '1/16 da largura da face', '1/3 da distância interpupilar'], c: 2, w: '1/16 da largura da face — número clássico de prova. Complemente sempre com as linhas comissurais e a linha do sorriso.' })}`,
    mount(r) { corWidget(r.querySelector('#w-cor')); sorrisoWidget(r.querySelector('#w-sor')); wireQuizzes(r); }
  },

  /* ---------------------------- 10. AJUSTE OCLUSAL ---------------------------- */
  {
    id: 'c10', curto: 'Ajuste oclusal', num: '10', titulo: 'Ajuste oclusal', sub: 'Desgaste seletivo, BULL e protrusão',
    html: `
      ${Audio(['audio/s10a.mp3', 'audio/s10b.mp3'], 'Ajuste oclusal — 2 partes', 'c10')}
      <span class="tag">Capítulo 5 · Ajuste oclusal</span>
      <h3 class="title">Refinar o encaixe até ficar estável</h3>
      <p class="lead">Refinamento da oclusão para eliminar interferências causadas por mudanças de posição dos dentes — muitas vezes aparecem na polimerização da resina, que altera oclusão e DV. Contatos prematuros são lesivos: movimentam a prótese, deformam a fibromucosa, causam trauma, inflamação, dor e reabsorção. Como todos os dentes estão numa <b>base única</b>, busca-se <b>oclusão bilateral em equilíbrio</b>.</p>
      <div class="cols">
        <div>
          <div class="warn"><b>Método mais seguro:</b> remontagem da prótese no <b>articulador</b> antes da instalação. No paciente é problemático: saliva, movimentação, difícil visualização e resiliência da mucosa.</div>
          <div class="grid2" style="margin-top:10px;gap:10px">
            <div class="card"><h4>Materiais</h4><p class="mini" style="margin:0">Papel celofane colorido em tiras · papel de articulação duplo (menor espessura) · pontas montadas esféricas, cilíndricas, cônico-invertidas e em roda. Próteses fixadas com cianoacrilato.</p></div>
            <div class="card red"><h4>Sequência</h4><p class="mini" style="margin:0">1. RC: travar esferas condilares<br>2. Conferir pino × mesa incisiva<br>3. Celofane dente a dente<br>4. Papel de articulação → anel com centro branco<br>5. Desgastar só a marca</p></div>
          </div>
          <div class="widge" id="w-csp" style="margin-top:12px"></div>
        </div>
        <div>
          <div class="widge" id="w-curv" style="margin-bottom:12px"></div>
          <div class="widge" id="w-reg"></div>
          <div class="ok" style="margin-top:10px"><b>Critério de alta:</b> todos os suportes ocluem simultaneamente, lateralidade e protrusão sem interferência e o <b>pino volta a tocar a mesa incisiva</b>.</div>
        </div>
      </div>
      ${Quiz({ q: 'No contato entre cúspide de suporte e vertente, o desgaste deve ser feito…', a: ['Na ponta da cúspide de suporte, sempre', 'Na vertente', 'Nas duas superfícies ao mesmo tempo', 'Somente na cúspide de não contenção'], c: 1, w: 'Cúspide × fossa → ajusta a fossa; cúspide × vertente → ajusta a vertente; cúspide × crista → ajusta a crista. Preserva-se a cúspide de suporte.' })}`,
    mount(r) { curvasWidget(r.querySelector('#w-curv')); cuspidesWidget(r.querySelector('#w-csp')); regrasWidget(r.querySelector('#w-reg')); wireQuizzes(r); }
  },

  /* ---------------------------- 11. INSTALAÇÃO ---------------------------- */
  {
    id: 'c11', curto: 'Instalação', num: '11', titulo: 'Instalação', sub: 'Exames, testes e orientações',
    html: `
      ${Audio('audio/s11.mp3', 'Instalação — 1 min 30 s', 'c11')}
      <span class="tag">Capítulo 5 · Instalação</span>
      <h3 class="title">O tratamento começa aqui</h3>
      <p class="lead">A instalação é a fase de <b>adaptação</b> da prótese sobre os tecidos vivos e se prolonga por todo o período de adaptação. O paciente fica em repouso <b>20–30 minutos</b> para perceber a prótese. Esse período é crítico: pode determinar a <b>aceitação ou rejeição</b>.</p>
      <div class="cols">
        <div>
          <div class="card tint"><h4 class="violet">Cuidados prévios</h4>
            <p class="mini" style="margin:0"><b>1. Manutenção:</b> prótese chegou em recipiente com água.<br><b>2. Exame da base:</b> cristas, arestas afiadas, nódulos de resina, resíduos de gesso.<br><b>3. Exame das bordas:</b> adaptação no fundo do sulco, sobre/infraextensão, alívios de frênulos. Corrija <b>mais na altura</b> para não reduzir a área de suporte.</p>
          </div>
          <div class="card" style="margin-top:10px"><h4>Exame da adaptação (pasta evidenciadora)</h4>
            <p class="mini" style="margin:0">Pincele em <b>uma única direção</b> → adapte → comprima nos pré-molares → remova:<br>· pincel <b>intacto</b> = não houve adaptação<br>· pincel <b>borrado</b> / resina aparecendo = <b>compressão → aliviar</b></p>
          </div>
          <div class="ok" style="margin-top:10px"><b>Orientações por escrito:</b> retornar em 24 h; depois 1, 2 e 3 semanas conforme o caso (em média 4 retornos).</div>
        </div>
        <div>
          <div class="widge" id="w-ck2"></div>
          <div class="card red" style="margin-top:10px"><h4>Problemas que podem surgir</h4><p class="mini" style="margin:0">Perda de retenção · hipersalivação · saliva nos cantos · dor no rebordo · lesões · dificuldade de mastigar e engolir · sensação de boca seca · náusea · perda de paladar · alimento sob a prótese · dor no ouvido/ATM · sabores · fratura · mordida de bochecha e lábios. <b>Aliviar nos retornos.</b></p></div>
        </div>
      </div>
      <div class="card" style="margin-top:12px"><h4 class="teal">Higiene e uso — instruções</h4>
        <div class="grid3" style="gap:8px">
          <p class="mini" style="margin:0">Escova macia + sabão ou sabonete de glicerina, após cada refeição. <b>Nunca água quente.</b></p>
          <p class="mini" style="margin:0">Forro macio: limpar só com haste flexível + água corrente.</p>
          <p class="mini" style="margin:0">Fora da boca: imersa em água filtrada.</p>
          <p class="mini" style="margin:0">Dormir sem a prótese nos primeiros dias; se usar à noite, descansar algumas horas.</p>
          <p class="mini" style="margin:0">Mastigar bilateralmente nos posteriores. Massagear gengivas.</p>
          <p class="mini" style="margin:0">Escovar dentro de pia com água ou toalha no fundo — evita fratura.</p>
        </div>
        <p class="mini" style="margin:8px 0 0"><b>Higienização química:</b> água + 1 colher de água de lavadeira · digluconato de clorexidina 2% por 15 min · pastilhas efervescentes 8 h · vinagre branco 5% · água corrente. <b>Nunca água quente.</b></p>
      </div>
      ${Quiz({ q: 'No exame da adaptação, o pincel de pasta evidenciadora ficou BORRADO numa área. Isso significa que:', a: ['Não houve contato — falta material', 'Houve compressão — a área deve ser aliviada', 'A prótese está perfeita', 'A pasta estava vencida'], c: 1, w: 'Borrou = houve contato/compressão → aliviar. Intacto = não houve adaptação naquela área.' })}`,
    mount(r) {
      checklistWidget(r.querySelector('#w-ck2'), [
        'Repouso 20–30 min após instalar',
        'Manutenção: recipiente com água',
        'Exame da base e das bordas',
        'Pasta evidenciadora (direção única)',
        'Testes de retenção: global, lateral, posterior',
        'Testes de estabilidade e suporte',
        'Oclusão: fechamento, lateralidade, protrusão',
        'Fonético (palatograma) e estético (espelho 50–60 cm)',
        'Orientações por escrito + retorno 24 h'
      ], 'Protocolo de instalação');
      wireQuizzes(r);
    }
  },

  /* ---------------------------- 12. RESUMO ---------------------------- */
  {
    id: 'c12', curto: 'Resumo', num: '12', titulo: 'Resumo de bolso', sub: 'Os números que caem em prova',
    html: `
      ${Audio('audio/s12.mp3', 'Encerramento — revise em 3 minutos', 'c12')}
      <span class="tag">Fechamento</span>
      <h3 class="title">Tudo o que você não pode esquecer</h3>
      <div class="grid3" style="margin:14px 0">
        <div class="stat"><span class="big">2–3 mm</span><span>faixa do selado periférico e recorte aquém do sulco</span></div>
        <div class="stat"><span class="big">5–6×</span><span>força de mordida menor na mucossuportada</span></div>
        <div class="stat"><span class="big">4×</span><span>reabsorção maior na mandíbula</span></div>
        <div class="stat"><span class="big">1–10 mm</span><span>espaço funcional livre (média 2–4)</span></div>
        <div class="stat"><span class="big">90%</span><span>das falhas envolvem erro de RC</span></div>
        <div class="stat"><span class="big">20–30 min</span><span>repouso na instalação</span></div>
      </div>
      <div class="cols">
        <div>
          <div class="card tint"><h4 class="violet">Trilha completa</h4>
            <div class="flow">
              <i>Exame</i><em>→</em><i>Preparo</i><em>→</em><i>Preliminar</i><em>→</em><i>Moldeira individual</i><em>→</em><i>Funcional</i><em>→</em><i>Bases de prova</i><em>→</em><i>DV</i><em>→</em><i>RC</i><em>→</em><i>Montagem</i><em>→</em><i>Provas</i><em>→</em><i>Processamento</i><em>→</em><i>Ajuste</i><em>→</em><i>Instalação</i>
            </div>
          </div>
          <div class="card red" style="margin-top:10px"><h4>Frases que resumem</h4>
            <ul style="margin-top:4px">
              <li>Prótese total <b>não substitui</b> dente natural.</li>
              <li>Saúde bucal e geral são <b>inseparáveis</b>.</li>
              <li>Só se molda sobre <b>tecidos sadios</b>.</li>
              <li>Nenhum método de DV ou RC é infalível: <b>combine 2–3</b>.</li>
              <li>Preserve a <b>cúspide de suporte</b>; desgaste a fossa/vertente.</li>
              <li>Após confeccionada, a prótese <b>não pode ser modificada</b>.</li>
            </ul>
          </div>
        </div>
        <div>
          <div class="widge">
            <div id="ck-final"></div>
            <p class="mini" style="margin:6px 0 0">Marque o que você já consegue explicar em voz alta sem olhar.</p>
          </div>
        </div>
      </div>
      <div class="ok" style="margin-top:14px"><b>Fim da aula.</b> Volte aos capítulos pelas abas do painel acima ou use as setas ← → do teclado para navegar. Bons estudos e boa clínica!</div>`,
    mount(r) {
      checklistWidget(r.querySelector('#ck-final'), [
        'Classificar as 5 próteses quanto a retenção/suporte',
        'Citar as 5 zonas da área de suporte e as áreas de alívio',
        'Diferenciar moldagem preliminar de funcional',
        'Explicar DVR, DVO e espaço funcional livre',
        'Definir relação central sem olhar',
        'Aplicar a regra BULL no ajuste',
        'Listar os testes de instalação'
      ], 'Meu checklist final');
    }
  }
  ];
}
