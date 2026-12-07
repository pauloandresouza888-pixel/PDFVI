import { sistemaWidget, classificacaoWidget, zonasWidget, moldagemWidget, dvWidget, metodosDVWidget, rcWidget, cuspidesWidget, curvasWidget, regrasWidget, palatogramaWidget, checklistWidget, trilhaWidget } from './widgets.js';
import { capitulos, transcricoes as TR } from './roteiro.js';

/* ------------------------------------------------------------
   Helpers de UI
------------------------------------------------------------ */
const Audio = (src, titulo, id) => {
  const trHtml = id && TR[id] ? `<div class="acc tr-acc" style="margin-top:8px;background:#fffdfd">
      <b style="padding:9px 12px"><span class="n" style="background:#f1eefc;color:#5d4fb0">T</span><span style="font-size:13px">Transcrição do capítulo</span><span class="ar">›</span></b>
      <div class="body"><div style="padding:0 14px 12px 44px;font-size:13.2px;line-height:1.65;color:#3d3a5c;max-height:210px;overflow:auto">${TR[id]}</div></div>
    </div>` : '';
  if (!src) {
    return `<div class="audiopanel nofile"><div class="ico">✎</div>
      <div style="flex:1"><div class="lab">Roteiro escrito<small>${titulo}</small></div></div>${trHtml}</div>`;
  }
  const list = Array.isArray(src) ? src : [src];
  return `<div class="audiopanel"><div class="ico">▶</div>
    <div style="flex:1;min-width:220px">
      <div class="lab">Narração<small>${titulo}</small></div>
      ${list.map((s, i) => `<audio controls preload="metadata" src="${s}" style="width:100%;margin-top:5px"></audio>`).join('')}
      ${trHtml}
    </div></div>`;
};

const Quiz = (opts) => {
  const q = opts.q, alts = opts.a, ci = opts.c, why = opts.w;
  return `<div class="quiz" data-quiz>
    <div class="q">${q}</div>
    <div class="opts">
      ${alts.map((t, i) => `<button class="opt" data-i="${i}"><span class="k">${String.fromCharCode(65 + i)}</span><span>${t}</span></button>`).join('')}
    </div>
    <div class="feedback"></div>
  </div>`;
};

function wireQuizzes(root) {
  root.querySelectorAll('[data-quiz]').forEach(q => {
    const ci = +q.dataset.c;
    const fb = q.querySelector('.feedback');
    q.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (q.classList.contains('done')) return;
      const i = +b.dataset.i;
      if (i === ci) {
        b.classList.add('good');
        q.classList.add('done');
        fb.className = 'feedback show';
        fb.innerHTML = `<b>Isso! ✓</b> ${q.dataset.w || ''}`;
      } else {
        b.classList.add('bad');
        fb.className = 'feedback show err';
        fb.innerHTML = '<b>Quase.</b> Releia o quadro acima e tente de novo — o erro também ensina.';
        setTimeout(() => b.classList.remove('bad'), 1200);
      }
    });
  });
}

/* ------------------------------------------------------------
   Slides
------------------------------------------------------------ */
export function slides() {
  return [
  /* ---------------------------- 0. CAPA ---------------------------- */
  {
    id: 'c00', curto: 'Boas-vindas', num: '00', titulo: 'Boas-vindas', sub: 'Prótese Total e PPR — Abeno, p. 11–60',
    html: `
      ${Audio('audio/s00.mp3', 'Abertura — 33 s', 'c00')}
      <div class="cols">
        <div>
          <span class="tag">Videoaula interativa · 13 capítulos</span>
          <h3 class="title" style="font-size:27px;line-height:1.12;margin-bottom:8px">Da mucosa ao ajuste oclusal:<br><em style="font-style:normal;color:var(--red)">tudo mastigado</em>.</h3>
          <p class="lead" style="margin-bottom:12px">As páginas 11 a 60 do capítulo de <b>Prótese Total</b> do Abeno, com animações que você controla e uma pergunta de fixação em cada bloco.</p>
          <div class="grid3">
            <div class="card tint"><h4 class="violet">1 · Conceitos</h4><p style="margin:0">Sistema estomatognático, exame clínico</p></div>
            <div class="card tint"><h4 class="violet">2 · Moldagens</h4><p style="margin:0">Área de suporte, preliminar e funcional</p></div>
            <div class="card tint"><h4 class="violet">3 · Relações</h4><p style="margin:0">Bases de prova, DV e relação central</p></div>
            <div class="card tint"><h4 class="violet">4 · Dentes</h4><p style="margin:0">Seleção e provas funcionais</p></div>
            <div class="card tint"><h4 class="violet">5 · Oclusão</h4><p style="margin:0">Ajuste oclusal e instalação</p></div>
            <div class="card red"><h4>Como usar</h4><p style="margin:0">Áudio → slide → interação → quiz</p></div>
          </div>
          <div class="warn" style="margin-top:12px"><b>Fonte:</b> Prótese Total e Prótese Parcial Removível — Sérgio Russi e João Neudenir Arioli Filho (Abeno), p. 11–60.</div>
        </div>
        <div>
          ${trilhaWidgetHTML()}
        </div>
      </div>`,
    mount(r) { trilhaWidget(r.querySelector('#tl-host')); }
  },

  /* ---------------------------- 1. CONCEITOS ---------------------------- */
  {
    id: 'c01', curto: 'Conceitos', num: '01', titulo: 'Conceitos fundamentais', sub: 'Sistema estomatognático · classificação',
    html: `
      ${Audio('audio/s01.mp3', 'Sistema estomatognático — 1 min 15 s', 'c01')}
      <div class="cols">
        <div>
          <span class="tag">Capítulo 1 · Conceitos</span>
          <h3 class="title">O sistema estomatognático</h3>
          <p class="lead">É uma <b>entidade fisiológica funcional</b>, perfeitamente definida e integrada por um conjunto de órgãos cuja biologia e fisiopatologia são interdependentes. Tudo se comunica: morder, falar, respirar e sorrir usam o mesmo conjunto.</p>
          <div class="grid2">
            <div class="card"><h4>Componente anatômico</h4><p style="margin:0">Estruturas duras e moles do crânio, face e pescoço — incluindo <b>clavícula</b> e <b>osso esterno</b>.</p></div>
            <div class="card red"><h4>Componente fisiológico</h4><p style="margin:0">Oclusão dentária, periodonto, ATMs e <b>mecanismo neuromuscular</b>.</p></div>
          </div>
          <div class="warn" style="margin-top:12px"><b>Toda alteração na boca repercute longe:</b> em outras áreas, locais ou à distância, imediatas ou mediatas, favoráveis ou desfavoráveis.</div>
          <h3 class="title" style="font-size:20px;margin-top:18px">Prótese total</h3>
          <p class="lead" style="margin-bottom:10px">Aparelho <b>removível</b> que repõe todos os dentes e estruturas associadas da maxila e da mandíbula, alteradas pela <b>edentação total</b>. Pertence ao grupo das próteses removíveis.</p>
          ${Quiz({ q: 'Qual dos itens abaixo NÃO faz parte do componente fisiológico do sistema estomatognático?', a: ['Oclusão dentária', 'Periodonto', 'Osso esterno e clavícula', 'Mecanismo neuromuscular'], c: 2, w: 'Osso esterno e clavícula integram o componente ANATÔMICO. O fisiológico é oclusão + periodonto + ATMs + mecanismo neuromuscular.' })}
        </div>
        <div>
          <div class="widge" id="w-sist"></div>
          <div class="widge" id="w-cls" style="margin-top:12px"></div>
        </div>
      </div>
      <div class="warn" style="margin-top:14px"><b>Ponto-chave:</b> as próteses totais <b>dentomucossuportada, dento-retida e implanto-retida em mucossuportada</b> também são chamadas de <b>sobredentaduras</b> (overdentures).</div>`,
    mount(r) {
      sistemaWidget(r.querySelector('#w-sist'));
      classificacaoWidget(r.querySelector('#w-cls'));
      fixQuiz(r, 2);
    }
  },

  /* ---------------------------- 2. FINALIDADES ---------------------------- */
  {
    id: 'c02', curto: 'Finalidades', num: '02', titulo: 'Finalidades e limitações', sub: 'Demanda e consequências da edentação',
    html: `
      ${Audio('audio/s02.mp3', 'Finalidades e limitações — 1 min 30 s', 'c02')}
      <span class="tag">Capítulo 1 · Prótese total</span>
      <h3 class="title">Para que serve — e até onde vai</h3>
      <div class="cols" style="margin-top:6px">
        <div>
          <div class="card tint">
            <h4 class="violet">9 finalidades</h4>
            <div class="grid2" style="gap:5px">
              ${['Restaurar mastigação e deglutição', 'Favorecer a fonética', 'Recuperar a estética', 'Melhorar posição dos côndilos (ATMs)', 'Recuperar a dimensão vertical', 'Evitar desconforto físico/psicológico', 'Melhorar musculatura e mímica', 'Qualidade de vida', 'Integração social']
                .map((x, i) => `<div style="display:flex;gap:7px;font-size:13.2px;line-height:1.45"><span style="color:#8f87d6;font-weight:700">${i + 1}.</span><span>${x}</span></div>`).join('')}
            </div>
          </div>
          <div class="card red" style="margin-top:10px">
            <h4>Limitações</h4>
            <ul style="margin-top:4px;font-size:13.2px">
              <li><b>Não substitui o dente natural</b> — ele é insubstituível.</li>
              <li><b>Mastigação:</b> dor no rebordo; nas mucossuportadas a força de mordida é 5 a 6× menor.</li>
              <li><b>Estética:</b> perda de massa muscular, hipotonia e flacidez.</li>
              <li><b>Idade:</b> doenças debilitantes, neurológicas, xerostomia e medicamentos.</li>
            </ul>
          </div>
          <div class="card" style="margin-top:10px">
            <h4>Por que ainda há demanda?</h4>
            <div class="flow" style="margin:2px 0 0"><i><b>1.</b> Longevidade</i><em>+</em><i><b>2.</b> Desdentados totais</i><em>+</em><i><b>3.</b> Conscientização</i></div>
            <p class="mini" style="margin:8px 0 0">Em 20 anos, 30 milhões de idosos no Brasil (13% da população). A busca inicial ainda é por prótese total — sinônimo de “odontologia geriátrica”.</p>
          </div>
        </div>
        <div>
          <div class="stat" style="margin-bottom:9px"><span class="big">5–6×</span><span>menor força de mordida nas mucossuportadas</span></div>
          <div class="stat" style="margin-bottom:9px"><span class="big">4×</span><span>mais reabsorção óssea na mandíbula</span></div>
          <div class="stat" style="margin-bottom:9px"><span class="big">13%</span><span>da população brasileira será idosa em 20 anos</span></div>
          <div class="warn" style="margin-top:10px"><b>Edentação = mutilação.</b> Sequelas funcionais, estéticas, biomecânicas e psicológicas: reabsorção, fala, DV, colapso, velhice prematura, angústia, perda de intimidade e queda de autoestima.</div>
          <div class="ok" style="margin-top:10px"><b>Saída:</b> sobredentaduras com dentes naturais ou implantes minimizam e até superam certas limitações.</div>
        </div>
      </div>
      ${Quiz({ q: 'A reabsorção do rebordo alveolar é aproximadamente quantas vezes maior na mandíbula?', a: ['Mesma proporção', '2 vezes', '4 vezes', '10 vezes'], c: 2, w: 'Quatro vezes maior na mandíbula — e a região anterior é a mais afetada. Guarde esse número!' })}`,
  },

  /* ---------------------------- 3. EXAME ---------------------------- */
  {
    id: 'c03', curto: 'Exame clínico', num: '03', titulo: 'Exame clínico', sub: 'Ficha · entrevista · extra/intraoral · diagnóstico',
    html: `
      ${Audio(['audio/s03a.mp3', 'audio/s03b.mp3'], 'Exame clínico — 2 partes, 2 min 09 s', 'c03')}
      <span class="tag">Capítulo 1 · Exame clínico</span>
      <h3 class="title">O exame que sustenta todo o tratamento</h3>
      <p class="lead">Fase <b>investigativa</b> e <b>pré-operatória</b>: avalia condições existentes e reais necessidades. Exige habilidade, paciência, experiência, observação, autocontrole, conhecimentos básicos de outras áreas — e cooperação do paciente.</p>
      <div class="cols">
        <div>
          <div class="grid2" style="gap:10px">
            <div class="card"><h4>Objetivos</h4><p style="margin:0">Detectar estados mórbidos e moléstias sistêmicas/debilitantes; variações anatomofisiológicas; e determinar diagnóstico, prognóstico, dificuldades e grau de cooperação.</p></div>
            <div class="card red"><h4>Consequências de negligenciar</h4><p style="margin:0"><b>Econômicas</b> (trabalho deficiente, perda de paciente), <b>psicológicas</b> (queda do conceito, desânimo) e <b>éticas</b> (não esclarecer o paciente).</p></div>
          </div>
          <div class="card" style="margin-top:10px">
            <h4>Roteiro do exame</h4>
            <div class="flow">
              <i>Ficha clínica</i><em>→</em><i>1ª entrevista</i><em>→</em><i>Extraoral</i><em>→</em><i>Intraoral</i><em>→</em><i>Radiológico</i><em>→</em><i>Modelos de estudo</i>
            </div>
            <p class="mini" style="margin:8px 0 0">A ficha clínica é <b>objetiva, concisa, clara e rica em detalhes</b>; reflete a filosofia de trabalho e é de fácil manejo. Identificação: nome, contato, profissão, raça e idade.</p>
          </div>
          <div class="acc" style="margin-top:10px"><b><span class="n">+</span><span>Exame extraoral — Quadro 1.2</span><span class="ar">›</span></b>
            <div class="body"><div>Face (tamanho e forma, cor dos olhos, cabelos e dentes) · Pele (cor, rugas, sulcos, flacidez) · Lábios (forma, volume, comprimento, espessura, cor, sorriso, suporte labial) · Perfil (Classe I normal, II retrognata, III prognata) · Linha mediana · Músculos do pescoço · Mastigadores e da mímica · Coordenação muscular · Fonética · ATMs (crepitação, estalos, dor à palpação e ao movimento).</div></div>
          </div>
          <div class="acc"><b><span class="n">+</span><span>Exame intraoral — Quadro 1.3</span><span class="ar">›</span></b>
            <div class="body"><div>Forma e altura do arco e do rebordo · superfície · palato duro e mole · tórus · espaço e relação inter-rebordo (Classe I, II, III) · tuberosidades · forma lateral da garganta · freios e inserções · mucosa (fibromucosa × revestimento) · saliva (quantidade e qualidade) · língua · dentes remanescentes · próteses antigas.</div></div>
          </div>
          <div class="acc"><b><span class="n">+</span><span>Tipos psicológicos</span><span class="ar">›</span></b>
            <div class="body"><div><b>Receptivos</b> — otimistas, calmos, colaboradores. <b>Céticos</b> — descrentes, mal informados, pré-conceitos. <b>Histéricos</b> — tensos, pessimistas, muito críticos. <b>Indiferentes</b> — desmotivados, não valorizam o trabalho.</div></div>
          </div>
        </div>
        <div>
          <div class="card tint"><h4 class="violet">Diagnóstico × Prognóstico</h4>
            <p style="margin:0"><b>Diagnóstico:</b> conhecimento ou determinação de uma doença/estado alterado, pelos sintomas, sinais e exames. É <b>dinâmico</b> e acompanha o tratamento.</p>
            <p style="margin:8px 0 0"><b>Prognóstico:</b> juízo ou previsão sobre evolução, duração e término. Em prótese depende do <b>fator biológico</b>: favorável → prótese indicada; desfavorável → sucesso comprometido.</p>
          </div>
          <div class="card red" style="margin-top:10px">
            <h4>Contraindicações formais</h4>
            <p style="margin:0">Rejeição psicológica · reabsorções alveolares extremas · senilidade avançada · Parkinson grave · demência · áreas bucais irradiadas · câncer em evolução · exigências irreais · falta de confiança no CD · intolerância à prótese · <b>epilepsia</b>.</p>
          </div>
          <div class="warn" style="margin-top:10px"><b>Plano provisório:</b> prepara e condiciona o paciente, evitando a “situação embaraçosa” da edentação total. Com dentes remanescentes: dentaduras imediatas, sobredentaduras ou adicionar dentes na PPR.</div>
          <div class="ok" style="margin-top:10px"><b>Conducta:</b> comunicação objetiva, sincera e honesta para <b>educar e motivar</b>, alertando o paciente sobre sua parcela de responsabilidade.</div>
        </div>
      </div>
      <div style="margin-top:14px">
        <div class="widge" id="w-ck"></div>
      </div>
      ${Quiz({ q: 'O exame clínico em prótese total tem sido negligenciado. Qual alternativa NÃO é uma consequência citada?', a: ['Econômicas: trabalhos deficientes e perda de pacientes', 'Psicológicas: queda no conceito profissional', 'Éticas: não esclarecer o paciente', 'Legais: processos por erro de técnica'], c: 3, w: 'O livro agrupa em econômicas, psicológicas e éticas. O aspecto legal não é mencionado — cuidado com distratores “bonitos”.' })}`,
    mount(r) {
      checklistWidget(r.querySelector('#w-ck'), [
        'Anamnese e ficha clínica (identificação completa)',
        'Primeira entrevista: escutar medos e expectativas',
        'Exame extraoral (face, lábios, perfil, ATMs)',
        'Exame intraoral (rebordo, mucosa, saliva, língua)',
        'Radiológico + modelos de estudo',
        'Classificar tipo psicológico',
        'Diagnóstico e prognóstico (fator biológico)'
      ], 'Sequência do exame — marque o que já domina');
      fixQuiz(r, 3);
    }
  },

  /* ---------------------------- 4. ÁREA DE SUPORTE ---------------------------- */
  {
    id: 'c04', curto: 'Área de suporte', num: '04', titulo: 'Área de suporte', sub: 'Anatomia, mucosa e as 5 zonas',
    html: `
      ${Audio('audio/s04.mp3', 'Área de suporte — 1 min 45 s', 'c04')}
      <span class="tag">Capítulo 2 · Moldagens</span>
      <h3 class="title">Chapeável: o terreno onde a prótese vive</h3>
      <p class="lead">Moldar é <b>reproduzir em negativo</b> toda a superfície da área de suporte e dos tecidos periféricos. A área de suporte (chapeável) é a área da maxila e da mandíbula que será recoberta pela base da prótese — está intimamente relacionada a <b>retenção, estabilidade, suporte e conforto</b>. Toda moldagem deforma um pouco os tecidos moles: essa deformação deve ser <b>mínima</b>, dentro da tolerância fisiológica.</p>
      <div class="cols">
        <div>
          <div class="widge" id="w-zn"></div>
          <div class="grid2" style="margin-top:12px">
            <div class="card"><h4>Maxila</h4><p class="mini" style="margin:0">Apófises alveolares dos maxilares + lâminas horizontais dos palatinos. <b>Forame incisivo, papila incisiva, rugosidades, rafe, forames palatinos, frênulos, tubérosidades, sulco do hâmulo pterigoideo, palato mole, fóveas.</b></p></div>
            <div class="card"><h4 class="teal">Mandíbula</h4><p class="mini" style="margin:0">Rebordo alveolar, forames mentuais, frênulo labial, linha oblíqua externa, linha milo-hioidea, soalho da boca, sulco lingual, glândulas sublinguais, frênulo da língua.</p></div>
          </div>
          <div class="duo" style="margin-top:12px">
            <div class="card tint"><h4 class="violet">Mucosa mastigatória</h4><p style="margin:0">Recobre rebordos e palato duro. <b>Queratinizada, aderida ao osso</b>, espessura e resiliência variáveis.</p></div>
            <div class="card red"><h4>Mucosa de revestimento</h4><p style="margin:0">Vertentes, fundo de sulco, soalho. <b>Fina, vascularizada, móvel</b>, pouco queratinizada.</p></div>
          </div>
        </div>
        <div>
          <div class="card tint"><h4 class="violet">As 5 zonas da área de suporte</h4>
            <table class="tb">
              <tr><td><b>1. Suporte principal</b><br><span class="mini">Crista do rebordo — recebe as cargas</span></td></tr>
              <tr><td><b>2. Suporte secundário</b><br><span class="mini">Laterais do palato duro + vertentes do rebordo</span></td></tr>
              <tr><td><b>3. Selado posterior</b><br><span class="mini">Limite palato mole/duro — vedação</span></td></tr>
              <tr><td><b>4. Selado periférico</b><br><span class="mini">Faixa 2–3 mm no fundo do sulco — borda</span></td></tr>
              <tr><td><b>5. Alívio</b><br><span class="mini">Não podem ser comprimidas</span></td></tr>
            </table>
          </div>
          <div class="warn" style="margin-top:10px"><b>Áreas de alívio:</b> forame incisivo, papila incisiva, rugosidades palatinas, sutura palatina e tórus (maxila); forames mentuais, cristas afiadas, exostoses, tórus, rebordos em faca e flácidos (mandíbula).</div>
          <div class="ok" style="margin-top:10px"><b>Delimitação:</b> 2–3 mm aquém do fundo dos sulcos. Na mandíbula, 3 mm dos sulcos labial/vestibular e 2–3 mm do sulco lingual, contornando papilas retromolares.</div>
        </div>
      </div>
      ${Quiz({ q: 'Qual estrutura NÃO é considerada área de alívio?', a: ['Papila incisiva', 'Sutura palatina', 'Crista do rebordo', 'Tórus mandibular'], c: 2, w: 'A crista do rebordo é a ZONA DE SUPORTE PRINCIPAL — ela deve receber carga. Alívio é tudo que não pode ser comprimido.' })}`,
    mount(r) { zonasWidget(r.querySelector('#w-zn')); fixQuiz(r, 2); }
  }
  ];
}

/* placeholders de wiring */
function trilhaWidgetHTML() { return `<div class="widge" id="tl-host"></div>`; }
function fixQuiz(r, ci) {
  r.querySelectorAll('[data-quiz]').forEach(q => {
    q.dataset.c = ci;
    q.dataset.w = '';
  });
  wireQuizzes(r);
}
export { wireQuizzes, Audio, Quiz };
