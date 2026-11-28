import type { EngineSpec, PartSlot, ToolKind } from './types';

/* ============================================================
   CATÁLOGO DE PEÇAS + SPEC BASE DO CARRO
   `mods.set` grava um valor, `mods.add` soma no spec base.
   `access` = o que precisa estar desmontado para instalar.
   ============================================================ */

export interface PartDef {
  id: string;
  name: string;
  brand: string;
  slot: PartSlot;
  tier: 0 | 1 | 2 | 3 | 4;
  price: number;
  desc: string;
  massKg: number;
  tool?: ToolKind;
  bolts?: number;
  installMinutes: number;
  access?: string[];
  /** limite de pressão do conjunto (bar). A resistência final do motor = MENOR entre pistão/biela/junta */
  strength?: number;
  mods?: { set?: Record<string, unknown>; add?: Record<string, number> };
  /** id do nó 3D que esta peça controla na garagem */
  mesh?: string;
  color?: string;
  risky?: string;
}

export const CAR_BASE: EngineSpec = {
  displacementCC: 1994, cylinders: 4,
  compressionRatio: 9.6, redline: 6600, idleRpm: 820, blockMassKg: 138,
  camDurationIn: 268, camDurationEx: 272, camLiftMm: 9.2, lsaDeg: 106,
  headFlowPct: 74, vePeak: 0.94, veCenterRpm: 4400, veWidth: 2450,
  maxBoostBar: 0, turboFlowLbMin: 0, turboInertiaKgM2: 0.0025, spoolRpm: 5000,
  intakeRestrictionPct: 0.16, exhaustRestrictionPct: 0.3, intercoolerEff: 0,
  octane: 91, fuelEnergyPct: 100, injectorFlowCcMin: 200, fuelPressureBar: 3.0,
  stoichAfr: 14.7,
  nitrousHp: 0, baseTimingDeg: 26,
  strengthBar: 62, rotatingInertiaKgM2: 0.115,
  gears: [3.42, 2.14, 1.48, 1.03, 0.82], finalDrive: 4.11,
  diffOpenPct: 100, drivetrainEff: 0.88, clutchCapacityNm: 175, shiftTimeS: 0.34,
  hasTransBrake: false,
  massKg: 985, wheelbaseM: 2.35, cgHeightM: 0.52, rearStaticPct: 41.5,
  frontalAreaM2: 1.86, dragCd: 0.36,
  tireRadiusM: 0.292, tireWidthM: 0.185, tireMuPeak: 1.05, tireSlipStiffness: 11,
};

export const CAR_BASE_META = {
  name: 'Corcel GT 2.0',
  year: 1994,
  layout: 'Motor dianteiro transversal, tração dianteira',
  weightLabel: '985 kg em ordem de marcha',
};

/** Pinturas disponíveis na garagem. */
/** giro de largada que o próprio sim recomenda (usado nas dicas da UI) */
export function launchRpmHint(spec: EngineSpec) {
  return spec.turboFlowLbMin > 0
    ? Math.round(Math.max(spec.idleRpm + 900, spec.spoolRpm * 1.02) / 50) * 50
    : Math.round((spec.idleRpm + (spec.redline - spec.idleRpm) * 0.45) / 50) * 50;
}

export const PAINTS = [
  { id: 'azul-metálico', name: 'Azul Boreal metálico', hex: '#1d3f8f', metalness: 0.92, roughness: 0.28 },
  { id: 'vermelho', name: 'Vermelho Escapamento', hex: '#a80f14', metalness: 0.85, roughness: 0.24 },
  { id: 'amarelo', name: 'Amarelo Cana', hex: '#e8b407', metalness: 0.7, roughness: 0.3 },
  { id: 'branco-perola', name: 'Branco Pérola', hex: '#e9ecee', metalness: 0.55, roughness: 0.26 },
  { id: 'preto', name: 'Preto Diamante', hex: '#0e1013', metalness: 0.95, roughness: 0.18 },
  { id: 'verde', name: 'Verde Garagem', hex: '#14623f', metalness: 0.8, roughness: 0.3 },
  { id: 'prata', name: 'Prata Titânio', hex: '#b8bec4', metalness: 1, roughness: 0.22 },
  { id: 'laranja', name: 'Laranja Transbrake', hex: '#e0560a', metalness: 0.75, roughness: 0.28 },
];

export const PARTS: PartDef[] = [
  /* ---------------- INTERNOS DO MOTOR ---------------- */
  {
    id: 'piston-forgery-90', name: 'Pistões forjados 88,7 mm', brand: 'CP-Carraro', slot: 'pistons', tier: 2,
    price: 5400, massKg: -0.24, installMinutes: 190, access: ['engineOnBench', 'deck'],
    tool: '13mm', bolts: 0, mesh: 'pistonSet', color: '#c9ccd2',
    desc: 'Fecho para forjado com saia reduzida. Aguenta muito mais pressão e sobe de giro mais rápido.',
    strength: 132,
    mods: { add: { compressionRatio: 0.4, rotatingInertiaKgM2: -0.006 } },
  },
  {
    id: 'piston-hypereutectic', name: 'Pistões hipereutéticos 88,5 mm', brand: 'Mahle', slot: 'pistons', tier: 1,
    price: 1750, massKg: 0.05, installMinutes: 170, access: ['engineOnBench', 'deck'],
    mesh: 'pistonSet', desc: 'Acima do original, mas ainda sensível a detonação com muito boost.',
    strength: 66,
    mods: { add: { compressionRatio: 0.2 } },
  },
  {
    id: 'rods-hbeam', name: 'Bielas H-beam 138 mm', brand: 'Eagle', slot: 'rods', tier: 2,
    price: 4300, massKg: -0.3, installMinutes: 120, access: ['engineOnBench', 'deck'],
    tool: 'allen', mesh: 'rodSet', color: '#9aa3ad',
    desc: 'Parafuso ARP. Sem elas o motor dobra na segunda passada com 2,4 bar.',
    strength: 145,
    mods: { add: { rotatingInertiaKgM2: -0.009 } },
  },
  {
    id: 'rods-arp-bolts', name: 'Parafusos de biela ARP2001', brand: 'ARP', slot: 'rods', tier: 1,
    price: 890, massKg: 0, installMinutes: 45, access: ['engineOnBench', 'deck'],
    mesh: 'rodSet', desc: 'Reaproveita as bielas de série e segura mais pressão que o parafuso factory.',
    strength: 74,
  },
  {
    id: 'crank-stroker-2200', name: 'Virabrequim stroke 2,2 L', brand: 'Eagle', slot: 'crank', tier: 3,
    price: 9800, massKg: 4.2, installMinutes: 320, access: ['engineOnBench', 'sump'],
    tool: '19mm', mesh: 'crank', color: '#6f7681',
    desc: 'Mais curso = mais cilindrada e mais torque embaixo. Pesa, e demora a girar.',
    mods: { set: { displacementCC: 2205, veCenterRpm: 4700 }, add: { rotatingInertiaKgM2: 0.014 } },
  },
  {
    id: 'crank-lightened', name: 'Virabrequim balanceado e aligeirado', brand: 'Stock Speed', slot: 'crank', tier: 2,
    price: 3100, massKg: -1.6, installMinutes: 240, access: ['engineOnBench', 'flywheelSide'],
    tool: '19mm', mesh: 'crank', desc: 'Contrapesos usinados. Resposta de acelerador e subida de giro.',
    mods: { add: { rotatingInertiaKgM2: -0.028, redline: 400 } },
  },
  {
    id: 'flywheel-light', name: 'Volante leve 5,4 kg', brand: 'Fidanza', slot: 'flywheel', tier: 1,
    price: 1650, massKg: -4.1, installMinutes: 55, access: ['engineOnBench', 'flywheelSide'],
    tool: '12mm', mesh: 'flywheel', desc: 'Menos inércia: o giro voa até o corte, troca mais rápida. Marcha lenta mais bruta.',
    mods: { add: { rotatingInertiaKgM2: -0.052, idleRpm: 60 } },
  },
  {
    id: 'cam-284', name: 'Comando de válvulas 284°', brand: 'Osite', slot: 'cam', tier: 2,
    price: 2200, massKg: 0.1, installMinutes: 110, access: ['cover'],
    tool: '13mm', bolts: 4, mesh: 'camshaft', color: '#5d646e',
    desc: 'Canela brava pro arrancadão: pico de VE lá em cima, vale andar no limitador.',
    mods: { set: { camDurationIn: 288, camDurationEx: 292, camLiftMm: 10.6, lsaDeg: 104, veCenterRpm: 5200 }, add: { redline: 500, idleRpm: 120 } },
  },
  {
    id: 'cam-304-semi', name: 'Comando semirrígido 304°', brand: 'Nordec', slot: 'cam', tier: 3,
    price: 4100, massKg: 0.1, installMinutes: 110, access: ['cover'],
    tool: '13mm', bolts: 4, mesh: 'camshaft', color: '#7b3f00',
    desc: 'Sério: cavalo só em cima, lenta irregular, adora turbo grande.',
    mods: { set: { camDurationIn: 306, camDurationEx: 310, camLiftMm: 11.2, lsaDeg: 102, veCenterRpm: 5850 }, add: { redline: 900, idleRpm: 260, intakeRestrictionPct: 0.02 } },
  },
  {
    id: 'springs-race', name: 'Molas e retentores de Válvula Race', brand: 'Schcer', slot: 'valvesprings', tier: 2,
    price: 1500, massKg: 0, installMinutes: 160, access: ['engineOnBench', 'head'],
    mesh: 'valveSprings', desc: 'Sem flutuação no corte alto — permite limitador mais alto sem quebrar.',
    mods: { add: { redline: 700 } },
  },
  {
    id: 'gasket-ms', name: 'Junta de cabeçote multi-layer .045"', brand: 'Cometic', slot: 'headgasket', tier: 2,
    price: 980, massKg: 0, installMinutes: 30, access: ['engineOnBench', 'head'],
    mesh: 'headGasket', color: '#b7791f', desc: 'Segura a compressão com boost alto e baixa CR um pouco.',
    strength: 118,
    mods: { set: { compressionRatio: 9.2 } },
  },

  /* ---------------- INDUÇÃO / FORÇAMENTO ---------------- */
  {
    id: 'filter-cone', name: 'Filtro cônico esportivo', brand: 'Sprint-booster', slot: 'airfilter', tier: 1,
    price: 380, massKg: -0.4, installMinutes: 12, access: ['hood'],
    tool: '10mm', mesh: 'airFilter', desc: 'Primeiro passo. Menos restrição, mais chiado no acelerador.',
    mods: { add: { intakeRestrictionPct: -0.05 } },
  },
  {
    id: 'intake-63', name: 'Tubo de admissão 63 mm inox', brand: 'Garage Fabrication', slot: 'intake', tier: 1,
    price: 720, massKg: -0.8, installMinutes: 25, access: ['hood'],
    tool: '10mm', mesh: 'intakeTube', color: '#9fb2c8', desc: 'Curvas suaves, sem estreitamento de fábrica.',
    mods: { add: { intakeRestrictionPct: -0.09 } },
  },
  {
    id: 'tb-70', name: 'Corpo de borboleta 70 mm', brand: 'Pedrazzoli', slot: 'throttle', tier: 2,
    price: 1900, massKg: 0.6, installMinutes: 40, access: ['hood'],
    tool: '13mm', bolts: 4, mesh: 'throttleBody', desc: 'Mais área = mais ar em cima. Comanda resposta.',
    mods: { add: { intakeRestrictionPct: -0.07, vePeak: 0.02 }, set: { spoolRpm: -0 } },
  },
  {
    id: 'manifold-std-port', name: 'Coletor de admissão usinado', brand: 'Port Match', slot: 'manifold', tier: 1,
    price: 900, massKg: 0.4, installMinutes: 60, access: ['hood', 'intakeTube'],
    tool: '13mm', bolts: 8, mesh: 'intakeManifold', desc: 'Polimento dos dutos e junta sobremeída.',
    mods: { add: { headFlowPct: 5, vePeak: 0.015 } },
  },
  {
    id: 'turbo-gt25', name: 'Turbo GT2560 (A/R 0,64)', brand: 'Precision', slot: 'turbo', tier: 2,
    price: 4800, massKg: 5.4, installMinutes: 150, access: ['hood', 'header'],
    tool: '17mm', mesh: 'turbo', color: '#8d949d',
    desc: 'O clássico do arrancadão de rua. Enche cedo, morre em cima: teto de ~350 cv pela vazão.',
    mods: { set: { turboFlowLbMin: 33, spoolRpm: 2350, maxBoostBar: 1.6, intercoolerEff: 0.15 }, add: { intakeRestrictionPct: 0.05 } },
  },
  {
    id: 'turbo-gt30', name: 'Turbo GT3071 (A/R 0,82)', brand: 'Precision', slot: 'turbo', tier: 3,
    price: 8600, massKg: 6.6, installMinutes: 150, access: ['hood', 'header'],
    tool: '17mm', mesh: 'turbo', color: '#c08a2e',
    desc: 'Enche tarde, mas sustenta 2,2 bar até o corte com fluxo de 47 lb/min.',
    mods: { set: { turboFlowLbMin: 47, spoolRpm: 3050, maxBoostBar: 2.4, intercoolerEff: 0.18 }, add: { intakeRestrictionPct: 0.07 } },
  },
  {
    id: 'turbo-g35', name: 'Turbo G35-850', brand: 'Garrett', slot: 'turbo', tier: 4,
    price: 21500, massKg: 8.2, installMinutes: 200, access: ['hood', 'header', 'engineOut'],
    tool: '17mm', mesh: 'turbo', color: '#b7c0cc', risky: 'Precisa de motor forjado completo.',
    desc: 'Absurdo. Precisa de giro alto e motor grande pra encher. Sem forja, quebra na primeira passada.',
    mods: { set: { turboFlowLbMin: 74, spoolRpm: 3900, maxBoostBar: 3.4, intercoolerEff: 0.22 }, add: { intakeRestrictionPct: 0.09 } },
  },
  {
    id: 'intercooler-front', name: 'Intercooler frontal 60 mm + tubulação', brand: 'CSF', slot: 'intercooler', tier: 2,
    price: 2700, massKg: 7.8, installMinutes: 110, access: ['bumperF'],
    tool: '10mm', mesh: 'intercooler', desc: 'Ar frio = ar denso. Devolve pressão no fim da pista e protege do pino de detonação.',
    mods: { set: { intercoolerEff: 0.62 }, add: { massKg: 0 } },
  },
  {
    id: 'wg-44mm', name: 'Wastegate externa 44 mm', brand: 'TiAL', slot: 'wastegate', tier: 2,
    price: 1850, massKg: 1.1, installMinutes: 70, access: ['hood', 'header'],
    tool: '13mm', mesh: 'wastegate', desc: 'Controle firme do boost, sem o limitador da gate de série.',
    mods: { add: { maxBoostBar: 0.5 } },
  },
  {
    id: 'header-41', name: 'Coletor escapamento 4-1 inox', brand: 'Fab-exauste', slot: 'header', tier: 2,
    price: 2900, massKg: 2.2, installMinutes: 90, access: ['hood', 'bumperF'],
    tool: '13mm', bolts: 8, mesh: 'exhaustHeader', color: '#b5651d',
    desc: 'Saídas iguais, primários 42,7 mm. Ajuda o motor a respirar e encher o turbo.',
    mods: { add: { exhaustRestrictionPct: -0.2, headFlowPct: 4 } },
  },
  {
    id: 'downpipe-3in', name: 'Downpipe 3" sem catalisador', brand: 'Straight Pipe', slot: 'downpipe', tier: 1,
    price: 650, massKg: -3.2, installMinutes: 35, access: ['hood', 'header'],
    tool: '17mm', mesh: 'downpipe', desc: 'Livre. Barulho de blow-off de graça.',
    mods: { add: { exhaustRestrictionPct: -0.16 } },
  },
  {
    id: 'exhaust-3in', name: 'Escapamento 3" livre', brand: 'Bingo', slot: 'exhaust', tier: 1,
    price: 780, massKg: -6.4, installMinutes: 40, access: ['hood'],
    tool: '17mm', mesh: 'exhaustSystem', desc: 'Saída reta. Menos contrapressão e menos peso atrás.',
    mods: { add: { exhaustRestrictionPct: -0.12, massKg: -4 } },
  },

  /* ---------------- COMBUSTÍVEL / IGNIÇÃO ---------------- */
  {
    id: 'inj-550', name: 'Bicos 550 cc/min', brand: 'ID1000x', slot: 'injectors', tier: 2,
    price: 1450, massKg: 0, installMinutes: 45, access: ['hood', 'intakeManifold'],
    tool: 'allen', mesh: 'injectors', desc: 'Combustível é o limite real do boost. Sem eles, o mapa fica magro e derrete pistão.',
    mods: { set: { injectorFlowCcMin: 550 } },
  },
  {
    id: 'inj-1050', name: 'Bicos 1050 cc/min', brand: 'ID2000', slot: 'injectors', tier: 3,
    price: 3300, massKg: 0, installMinutes: 45, access: ['hood', 'intakeManifold'],
    tool: 'allen', mesh: 'injectors', desc: 'Pra 3,5 bar e etanol puro.',
    mods: { set: { injectorFlowCcMin: 1050 } },
  },
  {
    id: 'pump-340', name: 'Bomba de combustível 340 lph', brand: 'Bosch 044', slot: 'fuelpump', tier: 2,
    price: 1100, massKg: 0.7, installMinutes: 80, access: ['seats'],
    mesh: 'fuelPump', desc: 'Mantém 4 bar de linha no fundo do tanque.',
    mods: { add: { fuelPressureBar: 1.0 } },
  },
  {
    id: 'regulator-fpr', name: 'Regulador de pressão referencia múltipla', brand: 'Aeromotive', slot: 'regulator', tier: 2,
    price: 890, massKg: 0.2, installMinutes: 30, access: ['hood', 'intakeManifold'],
    mesh: 'fuelRail', desc: 'Delta de pressão constante: o turbo não rouba combustível do rail.',
    mods: { add: { fuelPressureBar: 0.6 } },
  },
  {
    id: 'fuel-ethanol', name: 'Tanque etanol (E100)', brand: 'Posto', slot: 'fuel', tier: 1,
    price: 240, massKg: 0, installMinutes: 5, access: [],
    mesh: undefined, desc: 'Octanagem alta e resfriamento de carga. Só que queima volume: precisa de bico.',
    mods: { set: { octane: 108, fuelEnergyPct: 66, stoichAfr: 9.05 } },
  },
  {
    id: 'fuel-podium', name: 'Gasolina premium (RON 102)', brand: 'Posto', slot: 'fuel', tier: 1,
    price: 320, massKg: 0, installMinutes: 5,
    desc: 'Dá pra avançar o ponto sem bater pino.',
    mods: { set: { octane: 100, fuelEnergyPct: 100, stoichAfr: 14.7 } },
  },
  {
    id: 'fuel-race', name: 'Combustível de corrida 100V', brand: 'Sprint', slot: 'fuel', tier: 4,
    price: 2600, massKg: 0, installMinutes: 15,
    desc: 'Caro, ilegal em quase toda categoria, permite tudo.',
    mods: { set: { octane: 112, fuelEnergyPct: 104, stoichAfr: 12.6 } },
  },
  {
    id: 'ecu-standalone', name: 'Injeção programável (stand-alone)', brand: 'Haltech/FTD', slot: 'ecu', tier: 2,
    price: 4200, massKg: 0.4, installMinutes: 260, access: ['hood'],
    tool: '10mm', mesh: 'ecu', risky: 'Exige curva feita no dyno.',
    desc: 'Libera os três dial: boost, ponto e mistura. Sem isso você fica no mapa de fábrica.',
    mods: { add: { baseTimingDeg: 4, redline: 400 } },
  },
  {
    id: 'plugs-race', name: 'Velas frias Iridium', brand: 'NGK', slot: 'plugs', tier: 1,
    price: 520, massKg: 0, installMinutes: 25, access: ['hood', 'cover'],
    tool: '16mm', mesh: 'sparkPlugs', desc: 'Electrodo mais frio: menos pré-ignição em boost alto.',
    mods: { add: { octane: 1.5 } },
  },
  {
    id: 'coil-hot', name: 'Bobina de alta energia', brand: 'MSD', slot: 'coil', tier: 2,
    price: 1250, massKg: 0.3, installMinutes: 30, access: ['hood', 'cover'],
    mesh: 'ignitionCoil', desc: 'Faisca grossa em mistura pobre e RPM alto.',
    mods: { add: { baseTimingDeg: 1.5, headFlowPct: 1 } },
  },
  {
    id: 'nitrous-150', name: 'Kit óxido nitroso 150 cv', brand: 'NX', slot: 'nitrous', tier: 2,
    price: 2400, massKg: 9.6, installMinutes: 90, access: ['seats', 'trunk'],
    tool: '13mm', mesh: 'nitrousBottle', color: '#1c6b3a', risky: 'Com motor fraco, quebra biela.',
    desc: 'Botãozinho. 150 cv extras por 3,5 segundos.',
    mods: { set: { nitrousHp: 150 } },
  },
  {
    id: 'nitrous-250', name: 'Kit óxido nitroso 250 cv', brand: 'NX', slot: 'nitrous', tier: 3,
    price: 3900, massKg: 12.4, installMinutes: 90, access: ['seats', 'trunk'],
    tool: '13mm', mesh: 'nitrousBottle', color: '#8a1f1f', risky: 'Só com forjado e biela H.',
    desc: 'Stage 3. Precisa de linha de combustível e motor forte.',
    mods: { set: { nitrousHp: 250 } },
  },

  /* ---------------- TRANSMISSÃO ---------------- */
  {
    id: 'clutch-stage3', name: 'Embreagem sinterizada 4 molas', brand: 'Yasaka', slot: 'clutch', tier: 2,
    price: 2100, massKg: 1.4, installMinutes: 240, access: ['engineOut'],
    tool: '13mm', mesh: 'clutch', desc: 'Segura 480 N·m sem patinar. Pesada e bruta na rua.',
    mods: { set: { clutchCapacityNm: 480, shiftTimeS: 0.2 } },
  },
  {
    id: 'clutch-single-disc-race', name: 'Embreagem single-plate race', brand: 'Tilton', slot: 'clutch', tier: 3,
    price: 5200, massKg: 0.6, installMinutes: 240, access: ['engineOut'],
    tool: '13mm', mesh: 'clutch', desc: 'Troca instantânea, capacidade de sobra.',
    mods: { set: { clutchCapacityNm: 720, shiftTimeS: 0.11 } },
  },
  {
    id: 'transbrake', name: 'TransBrake + botão', brand: 'TTC', slot: 'transbrake', tier: 3,
    price: 6400, massKg: 3.2, installMinutes: 200, access: ['engineOut'],
    tool: '17mm', mesh: 'transBrake', risky: 'Estressa o cambio: use só para largar.',
    desc: 'Prende o carro em marcha com o motor no ponto de boost. Solta e sai voando, sem patinar.',
    mods: { set: { hasTransBrake: true } },
  },
  {
    id: 'gear-close', name: 'Engrenagens de relação fechada (4 marchas)', brand: 'Gearsandstuff', slot: 'gearset', tier: 3,
    price: 7300, massKg: 1.1, installMinutes: 360, access: ['engineOut'],
    tool: '17mm', mesh: 'gearset', desc: 'Mantém o motor na faixa de potência entre as trocas.',
    mods: { set: { gears: [3.54, 2.24, 1.56, 1.13], finalDrive: 4.11 } },
  },
  {
    id: 'diff-spool', name: 'Diferencial soldados (spool)', brand: 'Fab', slot: 'diff', tier: 2,
    price: 1900, massKg: -1.2, installMinutes: 200, access: ['axlesOut'],
    mesh: 'diff', desc: 'As duas rodas giram juntas: tração plena, sem desperdiçar numa roda só.',
    mods: { set: { diffOpenPct: 0 } },
  },
  {
    id: 'diff-lsd', name: 'Diferencial LSD 1,5 polegada', brand: 'Quaife', slot: 'diff', tier: 1,
    price: 3400, massKg: 0.8, installMinutes: 200, access: ['axlesOut'],
    mesh: 'diff', desc: 'Bom meio termo: transfere torque e ainda faz curva.',
    mods: { set: { diffOpenPct: 28 } },
  },
  {
    id: 'axles-metric', name: 'Semieixos reforçados', brand: 'GKN', slot: 'axles', tier: 2,
    price: 1750, massKg: 1.9, installMinutes: 90, access: ['wheelsR'],
    tool: '19mm', mesh: 'axles', risky: 'Se quebrar, acabou a corrida.',
    desc: 'Os de série torcem e quebram com 350 cv. Limitam sua pressão de verdade.',
    mods: { add: { drivetrainEff: 0.02 } },
  },

  /* ---------------- PNEU / CHASSI ---------------- */
  {
    id: 'wheels-15-slim', name: 'Rodas 15" leves 6,2 kg', brand: 'Repuesto', slot: 'wheels', tier: 1,
    price: 2400, massKg: -9.2, installMinutes: 45, access: ['wheelsR'],
    tool: '19mm', mesh: 'wheels', desc: 'Massa não-suspensa: o mais barato por centésimo ganho.',
    mods: { add: { rotatingInertiaKgM2: -0.012 } },
  },
  {
    id: 'tires-drag-radial', name: 'Pneus drag radial 26x8,5', brand: 'Hoosier', slot: 'tires', tier: 3,
    price: 4600, massKg: 5.2, installMinutes: 45, access: ['wheelsR'],
    tool: '19mm', mesh: 'tires', color: '#15171a', risky: 'Frio, não tem nenhuma aderência: precisa de queima.',
    desc: 'Borracha macia, ombro alto, transferência de peso. O que faz o carro andar.',
    mods: { set: { tireMuPeak: 2.15, tireWidthM: 0.216, tireRadiusM: 0.33, tireSlipStiffness: 8.2 } },
  },
  {
    id: 'tires-slick-r', name: 'Slick dianteiro + drag slick traseiro', brand: 'Mickey Thompson', slot: 'tires', tier: 4,
    price: 9800, massKg: 3.1, installMinutes: 50, access: ['wheelsR', 'wheelsF'],
    tool: '19mm', mesh: 'tires', desc: 'Aderência absurda. Molhou, morreu.',
    mods: { set: { tireMuPeak: 3.15, tireWidthM: 0.254, tireRadiusM: 0.337, tireSlipStiffness: 6.6 } },
  },
  {
    id: 'susp-launch', name: 'Suspensão de arrancada (ajustável)', brand: 'QA1', slot: 'suspension', tier: 2,
    price: 3900, massKg: 2.1, installMinutes: 150, access: ['wheelsR'],
    tool: '17mm', mesh: 'suspension', desc: 'Mola mais macia atrás e amortecedor na extensão: joga peso pra traseira na largada.',
    mods: { add: { rearStaticPct: 3.4 } },
  },
  {
    id: 'weight-strip', name: 'Ensaquecimento total (bancos, forração, vidro)', brand: 'Você mesmo', slot: 'weight', tier: 1,
    price: 0, massKg: -84, installMinutes: 300, access: ['seats', 'trim'],
    tool: '10mm', mesh: 'interiorStripped', desc: 'Tirar coisa é de graça. Rodofofo perde, mas arrancada ganha.',
    mods: { add: { massKg: -84, rearStaticPct: 1.2, dragCd: -0.004 } },
  },
  {
    id: 'wheeliebars', name: 'Wheelie bars + bico leve', brand: 'Weld', slot: 'wheeliebars', tier: 3,
    price: 2800, massKg: 4.6, installMinutes: 80, access: ['bumperF'],
    tool: '13mm', mesh: 'wheelieBars', desc: 'Permite pré-carga agressiva sem capotar.',
    mods: { add: { rearStaticPct: 1.1 } },
  },
  {
    id: 'parachute', name: 'Para-freio (segurança acima de 200 km/h)', brand: 'Simpson', slot: 'parachute', tier: 2,
    price: 2100, massKg: 3.4, installMinutes: 60, access: ['seats', 'trunk'],
    mesh: 'chute', risky: 'Obrigatório pela organização acima de 200 km/h.',
    desc: 'Não melhora o tempo, mas evita que você atravesse o muro na volta.',
    mods: { add: { massKg: 3.4 } },
  },
  {
    id: 'hood-carbon', name: 'Capô de fibra/carbono', brand: 'Fab', slot: 'hood', tier: 2,
    price: 2600, massKg: -8.8, installMinutes: 40,
    tool: '10mm', mesh: 'hoodPanel', desc: 'Tira peso sobre o eixo dianteiro: menos tendência a levantar o bico.',
    mods: { add: { massKg: -8.8, rearStaticPct: 1.6, dragCd: 0.002 } },
  },
  {
    id: 'bumper-delete', name: 'Parachoque traseiro removido', brand: '—', slot: 'bumperF', tier: 0,
    price: 0, massKg: -11.2, installMinutes: 20,
    tool: '10mm', mesh: 'bumperRear', desc: 'Pesava atrás, você não precisa dele. Aumenta a carga na frente.',
    mods: { add: { massKg: -11.2, rearStaticPct: -0.8 } },
  },
  {
    id: 'battery-trunk', name: 'Bateria no porta-malas', brand: '—', slot: 'battery', tier: 1,
    price: 260, massKg: -2.1, installMinutes: 30, access: ['seats', 'trunk'],
    mesh: 'battery', desc: 'Uns quilos atrás do eixo traseiro: é grátis e ajuda a tração.',
    mods: { add: { rearStaticPct: 0.9 } },
  },
];

export const PART_BY_ID = new Map(PARTS.map(p => [p.id, p]));
export const PARTS_BY_SLOT = PARTS.reduce<Record<string, PartDef[]>>((acc, p) => {
  (acc[p.slot] ||= []).push(p);
  return acc;
}, {});

/** Especificação final do carro: base + peças compradas (a melhor de cada slot) + ajustes. */
export function compileSpec(owned: Record<string, string | undefined>): EngineSpec {
  const spec: EngineSpec = { ...CAR_BASE, gears: [...CAR_BASE.gears] };
  const best: Record<string, PartDef> = {};
  for (const p of PARTS) {
    if (owned[p.slot] !== p.id) continue;
    if (!best[p.slot] || (p.mods ? 1 : 0) >= (best[p.slot].mods ? 1 : 0)) best[p.slot] = p;
  }
  let installed = 0;
  for (const p of Object.values(best)) {
    installed += p.massKg;
    const set = p.mods?.set as Record<string, number | number[]> | undefined;
    const add = p.mods?.add as Record<string, number> | undefined;
    if (set) for (const [k, v] of Object.entries(set)) {
      (spec as unknown as Record<string, number | number[]>)[k] = v as number | number[];
    }
    if (add) for (const [k, v] of Object.entries(add)) {
      const cur = (spec as unknown as Record<string, number>)[k];
      if (typeof cur === 'number') (spec as unknown as Record<string, number>)[k] = cur + v;
    }
  }
  // resistência do motor = elo mais fraco entre pistão, biela e junta do cabeçote
  let strength = CAR_BASE.strengthBar;
  for (const slot of ['pistons', 'rods', 'headgasket'] as PartSlot[]) {
    const p = best[slot];
    if (p?.strength) strength = Math.min(strength, p.strength);
  }
  if (owned.plugs) strength += 5;
  if (owned.coil) strength += 2;
  spec.strengthBar = strength;
  spec.massKg = Math.max(680, spec.massKg + installed);
  spec.rearStaticPct = Math.min(62, Math.max(33, spec.rearStaticPct));
  if (spec.turboFlowLbMin <= 0) {
    spec.maxBoostBar = 0;
    spec.intercoolerEff = 0;
  }
  return spec;
}

/** Lista de upgrade de um slot: de série até a melhor comprada. */
export function slotProgress(slot: PartSlot, owned: Record<string, string | undefined>) {
  const cur = owned[slot];
  const list = (PARTS_BY_SLOT[slot] ?? []).slice().sort((a, b) => a.tier - b.tier);
  const idx = list.findIndex(p => p.id === cur);
  return { current: idx >= 0 ? list[idx] : null, next: idx < 0 ? list[0] : list[idx + 1] ?? null, list };
}
