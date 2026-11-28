import type { ToolKind } from './types';

/* ============================================================
   GRAFO DE DESMONTAGEM
   Cada operação exige pré-requisitos (outras operações) e liga
   "flags" — que são o que as peças do catálogo cobram para serem
   instaladas (ex.: mexer no pistão exige `engineOnBench` + `deck`).
   ============================================================ */

export interface OpDef {
  id: string;
  label: string;
  target: string;
  group: 'exterior' | 'topend' | 'bottomend' | 'drivetrain' | 'bench' | 'reassembly';
  tool: ToolKind;
  bolts: number;
  minutes: number;
  requires: string[];
  sets?: string[];
  clears?: string[];
  focus: [number, number, number];
  dist?: number;
  hazard?: string;
}

export const OPS: OpDef[] = [
  /* ---------- exterior / acesso ---------- */
  {
    id: 'openHood', label: 'Abrir capô', target: 'hoodPanel', group: 'exterior',
    tool: 'manual', bolts: 0, minutes: 2, requires: [], sets: ['hood'],
    focus: [0.1, 1.05, 1.4], dist: 2.4,
  },
  {
    id: 'rampUp', label: 'Subir no elevador de 2 colunas', target: 'carRoot', group: 'exterior',
    tool: 'manual', bolts: 0, minutes: 6, requires: [], sets: ['onLift'],
    focus: [0, 0.55, 0], dist: 4.6,
  },
  {
    id: 'removeBattery', label: 'Soltar bateria e chicote', target: 'battery', group: 'exterior',
    tool: '10mm', bolts: 2, minutes: 12, requires: ['openHood'], sets: ['wiresOut', 'batteryOut'],
    focus: [0.62, 1.02, 1.18], dist: 1.1, hazard: 'Curto se a pinça viva encostar na carroceria.',
  },
  {
    id: 'removeWheelsR', label: 'Rodas traseiras', target: 'wheelRR', group: 'exterior',
    tool: '19mm', bolts: 8, minutes: 14, requires: ['rampUp'], sets: ['wheelsROut'],
    focus: [1.02, 0.34, 1.42], dist: 1.5,
  },
  {
    id: 'removeWheelsF', label: 'Rodas dianteiras', target: 'wheelFR', group: 'exterior',
    tool: '19mm', bolts: 8, minutes: 14, requires: ['rampUp'], sets: ['wheelsFOut'],
    focus: [1.02, 0.34, -1.42], dist: 1.5,
  },
  {
    id: 'removeBumperRear', label: 'Parachoque traseiro', target: 'bumperRear', group: 'exterior',
    tool: '10mm', bolts: 6, minutes: 20, requires: ['rampUp'], sets: ['trunk', 'rearOut'],
    focus: [0, 0.55, 2.15], dist: 2.0,
  },
  {
    id: 'removeBumperFront', label: 'Parachoque dianteiro', target: 'bumperFront', group: 'exterior',
    tool: '10mm', bolts: 6, minutes: 20, requires: ['openHood'], sets: ['frontOut'],
    focus: [0, 0.5, -2.05], dist: 2.0,
  },
  {
    id: 'removeRadiator', label: 'Radiador e mangueiras', target: 'radiator', group: 'exterior',
    tool: '10mm', bolts: 4, minutes: 35, requires: ['openHood', 'removeBumperFront'], sets: ['radiatorOut'],
    focus: [0, 0.85, -1.72], dist: 1.3, hazard: 'Água quente.',
  },
  {
    id: 'removeSeatsTrim', label: 'Bancos e forração', target: 'interiorStripped', group: 'exterior',
    tool: '13mm', bolts: 8, minutes: 65, requires: [], sets: ['seats', 'cabinOut'],
    focus: [0, 0.9, 0.35], dist: 2.3,
  },
  {
    id: 'removeStrippedInterior', label: 'Arrancar forração, som e vidro traseiro', target: 'interiorStripped', group: 'exterior',
    tool: 'torx', bolts: 22, minutes: 145, requires: ['removeSeatsTrim', 'removeBumperRear'], sets: ['trim'],
    focus: [0, 0.9, 0.4], dist: 2.4,
  },

  /* ---------- parte de cima, motor ainda no carro ---------- */
  {
    id: 'removeAirbox', label: 'Caixa de ar e filtro', target: 'airFilter', group: 'topend',
    tool: '10mm', bolts: 3, minutes: 10, requires: ['openHood'], sets: ['intakeTube'],
    focus: [0.32, 1.12, -0.82], dist: 1.0,
  },
  {
    id: 'removeIntakeTube', label: 'Tubo de admissão e corpo borboleta', target: 'intakeTube', group: 'topend',
    tool: '13mm', bolts: 4, minutes: 22, requires: ['openHood', 'removeAirbox'], sets: ['intakeManifold'],
    focus: [0.28, 1.14, -0.72], dist: 1.0,
  },
  {
    id: 'removeValveCover', label: 'Tampa de válvulas', target: 'valveCover', group: 'topend',
    tool: '13mm', bolts: 5, minutes: 28, requires: ['openHood'], sets: ['cover'],
    focus: [-0.02, 1.2, -0.66], dist: 0.9,
  },
  {
    id: 'removeCamshaft', label: 'Polia, correia dentada e comando', target: 'camshaft', group: 'topend',
    tool: '13mm', bolts: 4, minutes: 70, requires: ['removeValveCover'], sets: ['timingOut'],
    focus: [0.66, 1.12, -0.62], dist: 0.85, hazard: 'Sem marcar a fase, você dobra válvula no pistão.',
  },
  {
    id: 'removeManifoldIntake', label: 'Coletor de admissão e rail', target: 'intakeManifold', group: 'topend',
    tool: '13mm', bolts: 8, minutes: 45, requires: ['openHood', 'removeIntakeTube'], sets: ['manifoldOut'],
    focus: [0.1, 1.12, -0.6], dist: 0.95,
  },
  {
    id: 'removeManifoldExhaust', label: 'Coletor de escapamento', target: 'exhaustHeader', group: 'topend',
    tool: '13mm', bolts: 8, minutes: 55, requires: ['openHood', 'removeManifoldIntake'], sets: ['header'],
    focus: [-0.28, 1.02, -0.55], dist: 1.0, hazard: 'Catalisador a 400 °C.',
  },

  /* ---------- parte de baixo ---------- */
  {
    id: 'drainOil', label: 'Esvaziar cárter', target: 'oilPan', group: 'bottomend',
    tool: '17mm', bolts: 1, minutes: 12, requires: ['rampUp'], sets: ['oilOut'],
    focus: [0, 0.24, -0.55], dist: 1.0,
  },
  {
    id: 'removeOilPan', label: 'Cárter e pescagem', target: 'oilPan', group: 'bottomend',
    tool: '13mm', bolts: 16, minutes: 85, requires: ['rampUp', 'drainOil', 'removeWheelsF'], sets: ['sump'],
    focus: [0, 0.2, -0.5], dist: 1.05,
  },
  {
    id: 'removeHeader', label: 'Descida e flexível', target: 'downpipe', group: 'bottomend',
    tool: '17mm', bolts: 3, minutes: 40, requires: ['rampUp', 'removeManifoldExhaust'], sets: ['downpipeOut'],
    focus: [-0.42, 0.36, -0.35], dist: 1.15,
  },
  {
    id: 'removeAxles', label: 'Semieixos', target: 'axles', group: 'drivetrain',
    tool: '17mm', bolts: 8, minutes: 60, requires: ['rampUp', 'removeWheelsF', 'removeHeader'], sets: ['axlesOut'],
    focus: [0.86, 0.3, -0.35], dist: 1.2, hazard: 'Cuidado com o retentor da caixa.',
  },
  {
    id: 'removeShiftRods', label: 'Comandos e chicote do câmbio', target: 'gearbox', group: 'drivetrain',
    tool: '13mm', bolts: 5, minutes: 45, requires: ['rampUp', 'removeSeatsTrim'], sets: ['shiftOut'],
    focus: [0.15, 0.7, 0.35], dist: 1.3,
  },
  {
    id: 'removeGearbox', label: 'Descer a caixa de marchas', target: 'gearbox', group: 'drivetrain',
    tool: '17mm', bolts: 8, minutes: 115, requires: ['rampUp', 'removeAxles', 'removeShiftRods'], sets: ['gearboxOut'],
    focus: [-0.1, 0.42, 0.2], dist: 1.4, hazard: 'Nunca solte o último parafuso com a caixa apoiada no macaco.',
  },
  {
    id: 'removeDiffs', label: 'Cubos e diferencial', target: 'diff', group: 'drivetrain',
    tool: '19mm', bolts: 10, minutes: 95, requires: ['rampUp', 'removeGearbox'], sets: ['diffOut'],
    focus: [0, 0.4, 0.9], dist: 1.2,
  },

  /* ---------- baixar o motor ---------- */
  {
    id: 'supportEngine', label: 'Berço de motor embaixo', target: 'engineAssy', group: 'bottomend',
    tool: 'manual', bolts: 0, minutes: 18, requires: ['openHood', 'rampUp'], sets: ['supported'],
    focus: [0, 0.6, -0.6], dist: 1.6,
  },
  {
    id: 'unboltMounts', label: 'Calços: 3 parafusos e a bandeja', target: 'engineAssy', group: 'bottomend',
    tool: '17mm', bolts: 5, minutes: 55,
    requires: ['supportEngine', 'removeOilPan', 'removeGearbox', 'removeRadiator'],
    sets: ['mountsOut'], focus: [0.5, 0.55, -0.55], dist: 1.3,
    hazard: 'O motor balança no último parafuso. Não fique embaixo.',
  },
  {
    id: 'engineOut', label: 'Baixar o motor do carro', target: 'engineAssy', group: 'bench',
    tool: 'manual', bolts: 0, minutes: 50, requires: ['unboltMounts'],
    sets: ['engineOut', 'engineOnBench'], focus: [0, 0.75, -0.6], dist: 2.1,
  },

  /* ---------- banco de trabalho: abrir o bloco ---------- */
  {
    id: 'benchDeck', label: 'Virar o bloco e soltar cabeçote', target: 'benchBlock', group: 'bench',
    tool: '13mm', bolts: 10, minutes: 70, requires: ['engineOut'], sets: ['head', 'deck'],
    focus: [0, 0, 0], dist: 0.9,
    hazard: 'Aperte em cruz, 2 estágios. Junta mal esmagada não perdoa.',
  },
  {
    id: 'benchRodCaps', label: 'Tampas de biela e pistões para cima', target: 'benchBlock', group: 'bench',
    tool: 'allen', bolts: 8, minutes: 55, requires: ['benchDeck'], sets: ['pistonsOut'],
    focus: [0, 0, 0], dist: 0.72, hazard: 'Numere as bielas. Biela trocada de lugar = motor batido.',
  },
  {
    id: 'benchMainCaps', label: 'Mancais principais e virabrequim', target: 'benchBlock', group: 'bench',
    tool: '19mm', bolts: 10, minutes: 80, requires: ['benchRodCaps'], sets: ['crankOut', 'flywheelSide'],
    focus: [0, 0, 0], dist: 0.8,
  },
  {
    id: 'benchFlywheel', label: 'Volante e conjunto de embreagem', target: 'flywheel', group: 'bench',
    tool: '12mm', bolts: 8, minutes: 40, requires: ['engineOut'], sets: ['flywheelSide', 'clutchOut'],
    focus: [0, 0, 0], dist: 0.85,
  },
  {
    id: 'benchSump', label: 'Abrir o cárter no banco', target: 'oilPan', group: 'bench',
    tool: '13mm', bolts: 16, minutes: 30, requires: ['engineOut'], sets: ['sump'],
    focus: [0, 0, 0], dist: 0.85,
  },
  {
    id: 'benchHeadStrip', label: 'Desmontar cabeçote (molas, válvulas, retentores)', target: 'headAssy', group: 'bench',
    tool: 'manual', bolts: 16, minutes: 130, requires: ['benchDeck'], sets: ['headWork'],
    focus: [0, 0, 0], dist: 0.6,
  },

  /* ---------- fechamento ---------- */
  {
    id: 'closeBlock', label: 'Fechar bloco no banco (torque em cruz)', target: 'benchBlock', group: 'reassembly',
    tool: 'allen', bolts: 18, minutes: 210, requires: ['benchDeck', 'benchRodCaps', 'benchMainCaps'],
    clears: ['deck', 'pistonsOut', 'crankOut'], sets: ['blockClosed'],
    focus: [0, 0, 0], dist: 0.95,
  },
  {
    id: 'engineBack', label: 'Sentar o motor no cofre', target: 'engineAssy', group: 'reassembly',
    tool: '17mm', bolts: 5, minutes: 130, requires: ['closeBlock', 'engineOut'],
    clears: ['engineOut', 'engineOnBench', 'supported', 'mountsOut', 'flywheelSide', 'clutchOut'],
    sets: ['engineIn'],
    focus: [0, 0.8, -0.6], dist: 2.0,
  },
  {
    id: 'closeTop', label: 'Fechar parte de cima e encher óleo/água', target: 'valveCover', group: 'reassembly',
    tool: '13mm', bolts: 26, minutes: 155, requires: ['engineBack'],
    clears: ['cover', 'manifoldOut', 'header', 'downpipeOut', 'intakeTube', 'intakeManifold', 'oilOut', 'sump',
      'timingOut', 'head', 'deck', 'blockClosed', 'rearOut', 'trunk', 'cabinOut', 'headWork', 'exhaustOut'],
    sets: ['ready'], focus: [0, 1.15, -0.7], dist: 1.4,
  },
  {
    id: 'closeDrivetrain', label: 'Caixa, semieixos, rodas e baixar', target: 'gearbox', group: 'reassembly',
    tool: '19mm', bolts: 42, minutes: 220, requires: ['closeTop'],
    clears: ['axlesOut', 'gearboxOut', 'shiftOut', 'wheelsROut', 'wheelsFOut', 'onLift', 'diffOut'],
    sets: ['drivable'], focus: [0, 0.6, 0], dist: 4.4,
  },
  {
    id: 'bodyBack', label: 'Parachoque, capô e bateria de volta', target: 'bumperFront', group: 'reassembly',
    tool: '10mm', bolts: 20, minutes: 95, requires: ['closeTop'],
    clears: ['hood', 'frontOut', 'rearOut', 'trunk', 'batteryOut', 'wiresOut', 'radiatorOut',
      'seats', 'trim', 'wheelsFOut', 'wheelsROut', 'onLift'],
    sets: ['stock', 'drivable'], focus: [0, 0.7, -1.6], dist: 3.2,
  },
];

export const OP_BY_ID = new Map(OPS.map(o => [o.id, o]));

/** Flags semânticas cobradas por `PartDef.access`. */
export const FLAG_LABELS: Record<string, string> = {
  hood: 'capô aberto', onLift: 'no elevador', engineOnBench: 'motor no banco',
  deck: 'bloco aberto', head: 'cabeçote fora', sump: 'cárter fora',
  cover: 'tampa de válvulas fora', flywheelSide: 'lado do volante',
  engineOut: 'motor fora do carro', seats: 'bancos fora', trunk: 'porta-malas aberto',
  intakeManifold: 'coletor de admissão fora', header: 'coletor de escapamento fora',
  wheelsR: 'rodas traseiras fora', wheelsF: 'rodas dianteiras fora',
  axlesOut: 'semieixos fora', timingOut: 'correia dentada fora',
};

export const laborCost = (minutes: number, selfService: boolean) =>
  Math.round(selfService ? 0 : (minutes / 60) * 195);

export const opDuration = (minutes: number, selfService: boolean) =>
  Math.min(6.5, 0.7 + (minutes / 60) * (selfService ? 1.55 : 1.15));

export const opsByGroup = (g: OpDef['group']) => OPS.filter(o => o.group === g);
