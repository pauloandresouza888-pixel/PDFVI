import { moldagemWidget, dvWidget, metodosDVWidget, rcWidget, curvasWidget } from './widgets.js';
import { Audio, Quiz, wireQuizzes } from './slides-parte1.js';

export function slides2() {
  return [
  /* ---------------------------- 5. MOLDAGENS ---------------------------- */
  {
    id: 'c05', curto: 'Moldagens', num: '05', titulo: 'Moldagens', sub: 'Preliminar, funcional, godiva × alginato',
    html: `
      ${Audio('audio/s05.mp3', 'Moldagens — 1 min 30 s', 'c05')}
      <span class="tag">Capítulo 2 · Moldagens</span>
      <h3 class="title">Do alginato à moldagem funcional</h3>
      <p class="lead">Classificação quanto à sequência: <b>preliminar</b> e <b>funcional</b>. A preliminar reproduz os detalhes anatômicos (geralmente sobre-estendida) e serve para o <b>modelo de estudo</b>, planejamento de cirurgias e confecção da moldeira individual. A funcional usa <b>moldeira individual</b> ajustada, com limites determinados funcionalmente — é dela que nasce o <b>modelo funcional</b> e as bases de prova.</p>
      <div class="cols">
        <div>
          <div class="widge" id="w-mold"></div>
          <table class="tb" style="margin-top:12px">
            <thead><tr><th></th><th>Godiva</th><th>Alginato</th></tr></thead>
            <tbody>
              <tr><td><b>Propriedade</b></td><td>Rígida, compressiva</td><td>Elástica, menos compressiva</td></tr>
              <tr><td><b>Indicação</b></td><td>Rebordos com pouca retenção, fibromucosa firme e aderida</td><td>Qualquer rebordo e fibromucosa</td></tr>
              <tr><td><b>Cuidado</b></td><td>Moldeira lisa, plastificar a 55 °C, flambar</td><td>Moldeira com retenções + cera em bastão na borda</td></tr>
            </tbody>
          </table>
          <div class="grid2" style="margin-top:12px">
            <div class="card"><h4>Técnicas por compressão</h4><p class="mini" style="margin:0"><b>Compressiva</b> — godiva/cera, rebordos favoráveis.<br><b>Mínima compressão</b> — moldeira aliviada + furos, material leve.<br><b>Seletiva</b> — moldeira parcialmente aliviada; material denso na borda e leve no corpo.</p></div>
            <div class="card red"><h4>Exame do molde</h4><p class="mini" style="margin:0">Rugas, bolhas, falta de material, distribuição incorreta, descentralização, assentamento desigual, moldeira visível, basculação, fratura. A maioria exige <b>nova moldagem</b>.</p></div>
          </div>
        </div>
        <div>
          <div class="card tint"><h4 class="violet">Ajuste da moldeira individual</h4>
            <ol style="margin:2px 0 0;padding-left:18px;font-size:13.6px">
              <li>Verificar adaptação e conforto</li>
              <li>Aliviar <b>frênulos</b></li>
              <li>Movimentar lábio → recortar sobrextensão do sulco labial</li>
              <li>Movimentar bochecha (bucinador) → sulco vestibular</li>
              <li>Aliviar região zigomática e contornar a <b>tubérosidade</b></li>
              <li>“Ah” para a linha vibrátil (palato duro × mole)</li>
              <li>Bordas 2–3 mm aquém do fundo do sulco, arredondadas</li>
            </ol>
          </div>
          <div class="warn" style="margin-top:10px"><b>Na mandíbula, teste com a língua:</b> tocar o cabo da moldeira (distolingual), tocar a comissura oposta (soalho da boca) e a papila incisiva (lingual anterior). Se deslocou, recorta.</div>
          <div class="ok" style="margin-top:10px"><b>Testes finais:</b> retenção global (tração vertical), estabilidade (toques laterais) e suporte (compressão — sem basculação).</div>
        </div>
      </div>
      ${Quiz({ q: 'A moldagem preliminar com godiva é indicada principalmente para…', a: ['Rebordos flácidos e fibromucosa delicada', 'Rebordos com pouca retenção e fibromucosa firme', 'Qualquer tipo de rebordo', 'Somente pacientes com implantes'], c: 1, w: 'Godiva é rígida e compressiva → exige fibromucosa firme e aderida. Para rebordos flácidos, prefira alginato ou técnicas de mínima compressão.' })}`,
    mount(r) { moldagemWidget(r.querySelector('#w-mold')); wireQuizzes(r); }
  },

  /* ---------------------------- 6. BASES DE PROVA ---------------------------- */
  {
    id: 'c06', curto: 'Bases de prova', num: '06', titulo: 'Bases de prova', sub: 'Plano de orientação e montagem',
    html: `
      ${Audio('audio/s06.mp3', 'Bases de prova — 1 min 37 s', 'c06')}
      <span class="tag">Capítulo 3 · Relações intermaxilares</span>
      <h3 class="title">Três fatores, um objetivo</h3>
      <p class="lead">Relações intermaxilares = todo o relacionamento <b>estático e dinâmico</b> entre maxila e mandíbula, nos sentidos vertical e horizontal. São três fatores: <b>bases de prova + plano de orientação</b>; <b>dimensão vertical</b> (plano vertical); e <b>relação central</b> (plano horizontal).</p>
      <div class="cols">
        <div>
          <div class="card tint"><h4 class="violet">Base de prova</h4>
            <p style="margin:0">Base provisória que serve de <b>matriz da futura prótese</b>, apoiada em tecidos moles. Geralmente resina acrílica ativada quimicamente + plano de cera. Precisa ser <b>estável, rígida, lisa e polida</b>.</p>
            <ul style="margin-top:6px">
              <li>Dar contorno, forma, extensão, altura e espessura ao plano de cera</li>
              <li>Suportar lábios e tecidos vestibulares → corredor bucal</li>
              <li>Determinar o plano de orientação</li>
              <li>Permitir montagem dos dentes</li>
              <li>Permitir a confecção laboratorial</li>
            </ul>
          </div>
          <div class="grid2" style="margin-top:10px">
            <div class="card"><h4>Superior</h4><p class="mini" style="margin:0">Contorno e forma do maxilar; largura respeitando espaços vestibular e lingual; suporte ao lábio (ângulo nasolabial ~90°). Na frente: <b>1–3 mm abaixo do lábio em repouso</b>; no idoso, no nível do lábio.</p></div>
            <div class="card"><h4 class="teal">Inferior</h4><p class="mini" style="margin:0">Recorte com contorno e forma do arco; suporte ao lábio inferior e bochechas; na região posterior a superfície oclusal acompanha a <b>crista do rebordo</b>.</p></div>
          </div>
        </div>
        <div>
          <div class="card red"><h4>Plano de orientação</h4><p style="margin:0">É o <b>substituto do plano oclusal</b>: superfície para registrar as relações intermaxilares e orientar a montagem dos dentes.</p>
            <table class="tb" style="margin-top:8px">
              <tr><td><b>Anterior</b></td><td>paralelo à linha <b>bipupilar</b></td></tr>
              <tr><td><b>Posterior</b></td><td>paralelo à linha <b>trago–asa do nariz</b> (plano de Camper)</td></tr>
              <tr><td><b>Inferior</b></td><td>comissuras labiais · fibras médias do bucinador · abaixo do dorso da língua · terço médio da papila retromolar</td></tr>
            </table>
            <p class="mini" style="margin:8px 0 0">A <b>régua/plano de Fox</b> e a <b>placa de Camper</b> ajudam; o arco facial individualiza a montagem.</p>
          </div>
          <div class="warn" style="margin-top:10px"><b>Atenção:</b> montagens arbitrárias, sem referência, devem ser evitadas.</div>
        </div>
      </div>
      ${Quiz({ q: 'Na região posterior, o plano de orientação superior deve ficar paralelo a qual referência?', a: ['Linha bipupilar', 'Linha do sorriso', 'Linha trago–asa do nariz (plano de Camper)', 'Linha mediana da face'], c: 2, w: 'Anterior → bipupilar; posterior → trago–asa do nariz (Camper). A linha do sorriso serve para selecionar a altura do incisivo central!' })}`,
  },

  /* ---------------------------- 7. DIMENSÃO VERTICAL ---------------------------- */
  {
    id: 'c07', curto: 'Dimensão vertical', num: '07', titulo: 'Dimensão vertical', sub: 'Repouso, oclusão e espaço funcional livre',
    html: `
      ${Audio('audio/s07.mp3', 'Dimensão vertical — 1 min 35 s', 'c07')}
      <span class="tag">Capítulo 3 · Plano vertical</span>
      <h3 class="title">A altura que decide tudo</h3>
      <p class="lead">Distância vertical entre maxila e mandíbula, entre <b>dois pontos arbitrários</b>, um acima e outro abaixo da boca, na linha mediana. Relaciona-se a eficiência funcional, estética, posições condilares, fonação e deglutição.</p>
      <div class="cols">
        <div>
          <div class="widge" id="w-dv"></div>
          <div class="grid3" style="margin-top:12px;gap:8px">
            <div class="card" style="padding:12px"><h4>DVR</h4><p class="mini" style="margin:0">Repouso: oscilante, depende da musculatura.</p></div>
            <div class="card" style="padding:12px"><h4>DVO</h4><p class="mini" style="margin:0">Com dentes/planos em contato → vai para o articulador.</p></div>
            <div class="card red" style="padding:12px"><h4>EFL</h4><p class="mini" style="margin:0">1–10 mm (média 2–4). Nunca suprimir.</p></div>
          </div>
          <div class="grid2" style="margin-top:12px">
            <div class="card"><h4>Aumento da DVO</h4><p class="mini" style="margin:0">Suprime o EFL: dor muscular, contatos prematuros, reabsorção, desgaste dos dentes, dificuldade mastigatória/fonética, sorriso permanente, fadiga.</p></div>
            <div class="card tint"><h4 class="violet">Redução da DVO</h4><p class="mini" style="margin:0">Grande EFL: velhice prematura, sulcos e rugas, lábios invaginados, queilite comissural, dor nas ATMs, hipotonia, falso perfil prognático.</p></div>
          </div>
          <div class="ok" style="margin-top:10px"><b>Regra de ouro:</b> use <b>2 a 3 métodos conjugados</b>. Nenhum método é infalível — todos são válidos quando bem indicados e executados.</div>
        </div>
        <div>
          <div class="widge" id="w-mdv"></div>
          <div class="warn" style="margin-top:12px"><b>Com registros prévios</b> (antes das extrações): máscaras faciais, perfil, fotos, modelos dentados — você “recupera” a DV original.</div>
          <div class="card" style="margin-top:10px"><h4 class="teal">Dica clínica</h4><p class="mini" style="margin:0">Medir a DVO em três tempos e comparar; depois testar dinamicamente pela deglutição e pela fonação. A posição de repouso pode variar com sono, dor, febre, psiquismo e postura da cabeça.</p></div>
        </div>
      </div>
      ${Quiz({ q: 'A diferença entre a DV de repouso e a DV de oclusão é chamada de…', a: ['Dimensão vertical total', 'Espaço funcional livre', 'Espaço inter-rebordo', 'Menor espaço fonético'], c: 1, w: 'Espaço funcional livre = DVR − DVO: 1–10 mm, média 2–4 mm. O menor espaço fonético (≥1 mm) é outra coisa — cuidado para não confundir!' })}`,
    mount(r) { dvWidget(r.querySelector('#w-dv')); metodosDVWidget(r.querySelector('#w-mdv')); wireQuizzes(r); }
  },

  /* ---------------------------- 8. RELAÇÃO CENTRAL ---------------------------- */
  {
    id: 'c08', curto: 'Relação central', num: '08', titulo: 'Relação central', sub: 'O plano horizontal e o registro',
    html: `
      ${Audio('audio/s08.mp3', 'Relação central — 1 min 29 s', 'c08')}
      <span class="tag">Capítulo 3 · Plano horizontal</span>
      <h3 class="title">Voltar o côndilo para casa</h3>
      <p class="lead">Posição definida entre <b>côndilos e base do crânio</b> — relação <b>osso a osso</b>, referência horizontal para relacionar mandíbula e maxila. É a relação mais retruída, <b>não forçada</b>; a posição mais anterior e superior do complexo disco-côndilo contra a eminência (ou superior/posterior na fossa glenoide).</p>
      <div class="cols">
        <div>
          <div class="widge" id="w-rc"></div>
          <div class="warn" style="margin-top:10px"><b>Por que 90% das falhas passam por aqui?</b> Registro incorreto → erros oclusais, perda de retenção e estabilidade, trauma no rebordo, mastigação deficiente, reabsorção, movimento da prótese e desconforto.</div>
          <div class="grid2" style="margin-top:10px">
            <div class="card"><h4>Requisitos</h4><p class="mini" style="margin:0">Bases bem adaptadas e estáveis · DVO determinada · paciente confortável, calmo e relaxado · bem esclarecido.</p></div>
            <div class="card"><h4 class="teal">O que atrapalha</h4><p class="mini" style="margin:0">Ansiedade, estresse, base instável, DV excessiva, força de mordida, saliva, aparelhos deficientes, dor e espasmos.</p></div>
          </div>
        </div>
        <div>
          <div class="card tint"><h4 class="violet">Métodos de registro</h4>
            <table class="tb">
              <tr><td><b>Gráficos</b></td><td>Extraoral (Gysi/Balkwill) e intraoral: ponta registradora desenha na plataforma; imobiliza no vértice.</td></tr>
              <tr><td><b>Fisiológicos</b></td><td>Retrusão da língua (referência em cera no palato) · inclinação da cabeça para trás · deglutição (cones de cera).</td></tr>
              <tr><td><b>Guiado</b></td><td>CD sobre o mento, abertura/fechamento suaves, guia sem pressão.</td></tr>
              <tr><td><b>Cefalométrico</b></td><td>Por traçados e linhas do perfil.</td></tr>
              <tr><td><b>Eixo de rotação</b></td><td>Registro pelo movimento puro de abertura.</td></tr>
            </table>
          </div>
          <div class="ok" style="margin-top:10px"><b>Confirme sempre com um segundo método.</b> O resultado esperado: dentes montados na RC → oclusão cêntrica, bilateral e equilibrada.</div>
        </div>
      </div>
      ${Quiz({ q: 'A relação central depende dos dentes para existir?', a: ['Sim, sem dentes não existe', 'Não — é uma posição fisiológica bilateral independente dos dentes', 'Só depende em pacientes com PPR', 'Depende apenas no lado direito'], c: 1, w: 'RC é posição óssea/muscular, reproduzível e independente de contatos dentais. É justamente por isso que serve de referência para o edentado total.' })}`,
    mount(r) { rcWidget(r.querySelector('#w-rc')); wireQuizzes(r); }
  }
  ];
}
